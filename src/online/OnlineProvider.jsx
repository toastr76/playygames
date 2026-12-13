/* =====================================================================
   Online · Provider (React)

   Hält die Verbindung zu einem Raum, auch während man kurz auf dem Startbildschirm ist.
   - Host:      führt jede Aktion mit applyAction aus, speichert den Raum (localStorage, übersteht Neuladen)
                und verschickt den neuen Stand. Alle 12 s zusätzlich ein Abgleich-Broadcast.
   - Mitspieler: zeigt eigene Züge sofort an (Vorhersage mit derselben Logik), schickt sie als player_action
                und übernimmt danach den Host-Stand. Abgelehnt oder zu lange unbestätigt -> neu abgleichen.
   - Neuladen:  Raum-Code, Rolle und Identität liegen in localStorage, ?room=CODE steht in der URL.
                Beim Start verbindet sich das Gerät automatisch wieder.
   ===================================================================== */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.ts';
import { createFakeRealtime } from './fakeRealtime.js';
import { safeStorage } from '../store/storage.js';
import { useStore } from '../store/StoreProvider.jsx';
import { uid } from '../lib/utils.js';
import { AVATARS, LIMITS, PLAYER_COLORS } from '../lib/config.js';
import { RoomConnection } from './connection.js';
import { saveMatchResult, flushQueue } from './cloudStats.js';
import {
  acceptIncoming, activeSeats, applyAction, backToGroupLobby, createRoom, isRoomCode, makeRoomCode, normalizeRoomCode,
  restartRoomGame, sanitizeRoom, seatPlayers, selectRoomGame, startRoomGame, updateRoomSetup,
} from './authority.js';


const KEEPALIVE_MS = 12000;

/* Realtime-Transport: Supabase, oder in der Entwicklung (VITE_FAKE_REALTIME=1) die Tab-Attrappe. */
const FAKE = import.meta.env.DEV && import.meta.env.VITE_FAKE_REALTIME === '1' && !supabase;
const realtime = supabase || (FAKE ? createFakeRealtime() : null);

/* Speicher-Schlüssel. Mit der Tab-Attrappe teilen sich alle Tabs localStorage: dort bekommt jeder Tab
   eigene Schlüssel (Kennung in sessionStorage, übersteht Neuladen), damit mehrere "Handys" in einem Browser gehen. */
function tabSuffix() {
  if (!FAKE) return '';
  try {
    let t = window.sessionStorage.getItem('pnp-tab');
    if (!t) { t = Math.random().toString(36).slice(2, 8); window.sessionStorage.setItem('pnp-tab', t); }
    return ':' + t;
  } catch (e) {
    return '';
  }
}
const SUFFIX = tabSuffix();
const KEYS = { active: 'online' + SUFFIX, room: 'online-room' + SUFFIX, identity: 'online-me' + SUFFIX, device: 'device-id' + SUFFIX };
const PENDING_TIMEOUT_MS = 4000;

/* ---------- URL ?room=CODE ---------- */

function readRoomParam() {
  try {
    const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room'));
    return isRoomCode(code) ? code : null;
  } catch (e) {
    return null;
  }
}

function writeRoomParam(code) {
  try {
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    window.history.replaceState(window.history.state, '', url.toString());
  } catch (e) {
    /* nicht kritisch */
  }
}

function roomLink(code) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.toString();
}

/* ---------- Identität ---------- */

function deviceId() {
  let id = safeStorage.get(KEYS.device, null);
  if (typeof id !== 'string' || !/^p_[a-z0-9]+$/.test(id)) {
    id = uid('p').replace(/[^a-z0-9_]/g, '');
    safeStorage.set(KEYS.device, id);
  }
  return id;
}

function sanitizeIdentity(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.nameMax);
  if (!name || typeof raw.id !== 'string' || !raw.id) return null;
  return {
    id: raw.id,
    name,
    colorId: PLAYER_COLORS.some((c) => c.id === raw.colorId) ? raw.colorId : PLAYER_COLORS[0].id,
    avatarId: AVATARS.some((a) => a.id === raw.avatarId) ? raw.avatarId : AVATARS[0].id,
  };
}

function loadActive() {
  const raw = safeStorage.get(KEYS.active, null);
  if (!raw || !isRoomCode(raw.code) || (raw.role !== 'host' && raw.role !== 'guest')) return null;
  const me = sanitizeIdentity(raw.me);
  if (!me) return null;
  return { code: raw.code, role: raw.role, me, joinedAt: typeof raw.joinedAt === 'number' ? raw.joinedAt : Date.now() };
}

function loadHostRoom(active) {
  if (!active || active.role !== 'host') return null;
  const room = sanitizeRoom(safeStorage.get(KEYS.room, null));
  return room && room.code === active.code && room.hostId === active.me.id ? room : null;
}

/* ---------- Provider ---------- */

const OnlineContext = createContext(null);
const useOnline = () => useContext(OnlineContext);

function OnlineProvider({ children }) {
  const { state: storeState, actions: store } = useStore();
  const storeRef = useRef(storeState);
  storeRef.current = storeState;

  const [active, setActive] = useState(() => (realtime ? loadActive() : null));
  const [room, setRoomState] = useState(() => loadHostRoom(active));
  const [members, setMembers] = useState([]);
  const [status, setStatus] = useState('idle');
  const [notice, setNotice] = useState(null);

  const roomRef = useRef(room);
  const membersRef = useRef(members);
  membersRef.current = members;
  const activeRef = useRef(active);
  activeRef.current = active;
  const connRef = useRef(null);
  const pendingRef = useRef(null); /* Mitspieler: { version, at, tries, actions } der eigenen, noch unbestätigten Züge */
  const resyncRef = useRef(false);
  const savedResults = useRef(new Set());

  const setRoom = useCallback((next) => {
    roomRef.current = next;
    setRoomState(next);
  }, []);

  /* Host: neuen Stand übernehmen, speichern, verschicken. */
  const commitHostRoom = useCallback((next) => {
    roomRef.current = next;
    setRoomState(next);
    safeStorage.set(KEYS.room, next);
    if (connRef.current) connRef.current.sendRoom(next);
  }, []);

  const persistActive = (a) => {
    if (a) safeStorage.set(KEYS.active, a);
    else safeStorage.remove(KEYS.active);
  };

  /* Verbindung auf- und abbauen, sobald ein Raum aktiv ist. */
  useEffect(() => {
    if (!active || !realtime) return undefined;
    const isHost = active.role === 'host';
    writeRoomParam(active.code);
    if (isHost && !roomRef.current) {
      const fresh = createRoom(active.code, active.me.id);
      roomRef.current = fresh;
      setRoomState(fresh);
      safeStorage.set(KEYS.room, fresh);
    }
    if (!isHost) { roomRef.current = null; setRoomState(null); }
    pendingRef.current = null;
    resyncRef.current = false;

    const conn = new RoomConnection({
      client: realtime,
      code: active.code,
      me: active.me,
      isHost,
      joinedAt: active.joinedAt,
      handlers: {
        status: setStatus,
        subscribed: () => {
          if (isHost && roomRef.current) conn.sendRoom(roomRef.current);
          if (isHost) flushQueue();
          /* Nach Neuverbindung: unbestätigte eigene Züge erneut senden (Duplikate lehnt der Host als veraltet ab). */
          if (!isHost && pendingRef.current) pendingRef.current.actions.forEach((a) => conn.sendAction(a));
        },
        members: (list) => {
          setMembers(list);
          /* Code schon vergeben (anderer Host im Channel): frisch erstellten Raum mit neuem Code anlegen. */
          const cur = roomRef.current;
          if (isHost && cur && cur.status === 'group_lobby' && cur.version <= 2 && list.some((m) => m.host && m.id !== active.me.id)) {
            const code = makeRoomCode();
            setNotice('Der Code war schon vergeben, neuer Raum: ' + code);
            const next = { ...active, code };
            roomRef.current = null;
            setRoomState(null);
            safeStorage.remove(KEYS.room);
            persistActive(next);
            setActive(next);
          }
        },
        room: (incoming) => {
          if (isHost) return;
          const next = sanitizeRoom(incoming);
          if (!next || next.code !== active.code) return;
          const verdict = acceptIncoming(next, pendingRef.current, resyncRef.current);
          pendingRef.current = verdict.pending;
          if (!verdict.accept) return; /* älter als die eigene Vorhersage */
          resyncRef.current = false;
          setRoom(next);
        },
        action: (action) => {
          if (!isHost || !action || typeof action.from !== 'string') return;
          const cur = roomRef.current;
          const res = applyAction(cur, action, { now: Date.now(), rng: Math.random });
          if (res.ok) commitHostRoom(res.room);
          else {
            conn.sendReject(action.from, action.id, res.reason);
            if (cur) conn.sendRoom(cur);
          }
        },
        hello: () => {
          if (isHost && roomRef.current) conn.sendRoom(roomRef.current);
        },
        reject: () => {
          resyncRef.current = true;
          conn.hello();
        },
      },
    });
    connRef.current = conn;
    conn.connect();

    const nudge = () => conn.nudge(true);
    const onVisible = () => { if (!document.hidden) conn.nudge(); };
    window.addEventListener('online', nudge);
    document.addEventListener('visibilitychange', onVisible);

    const tick = setInterval(() => {
      if (isHost) {
        if (roomRef.current) conn.sendRoom(roomRef.current);
      } else if (pendingRef.current && Date.now() - pendingRef.current.at > PENDING_TIMEOUT_MS) {
        /* Keine Bestätigung: bis zu 3-mal erneut senden (z. B. tote Verbindung, die noch als verbunden gilt),
           danach aufgeben und den Host-Stand übernehmen. */
        const p = pendingRef.current;
        if (p.tries < 3) {
          p.tries += 1;
          p.at = Date.now();
          if (p.tries >= 2) conn.nudge(true);
          p.actions.forEach((a) => conn.sendAction(a));
        } else {
          pendingRef.current = null;
          resyncRef.current = true;
          conn.hello();
        }
      } else if (!roomRef.current) {
        conn.hello();
      }
    }, isHost ? KEEPALIVE_MS : 2000);

    return () => {
      clearInterval(tick);
      window.removeEventListener('online', nudge);
      document.removeEventListener('visibilitychange', onVisible);
      conn.close();
      if (connRef.current === conn) connRef.current = null;
      setMembers([]);
      setStatus('idle');
    };
  }, [active && active.code, active && active.role, active && active.me.id]);

  /* Host im Setup: Regeländerungen (RulesCard schreibt in den Store) live an alle verteilen. */
  const hostRules = room && active && active.role === 'host' && room.status === 'setup' ? storeState.rules[room.gameId] : undefined;
  useEffect(() => {
    const cur = roomRef.current;
    if (!hostRules || !cur || cur.status !== 'setup' || !activeRef.current || activeRef.current.role !== 'host') return;
    const next = updateRoomSetup(cur, { rules: hostRules });
    if (next !== cur) commitHostRoom(next);
  }, [hostRules, commitHostRoom]);

  /* Geänderte Identität (Name, Farbe) ohne Neuverbindung weitergeben. */
  useEffect(() => {
    if (active && connRef.current) connRef.current.updateMe(active.me);
  }, [active && active.me.name, active && active.me.colorId, active && active.me.avatarId]);

  const actions = useMemo(() => {
    const start = (role, code, identity) => {
      const me = sanitizeIdentity(identity);
      if (!me || !realtime) return false;
      safeStorage.set(KEYS.identity, me);
      const next = { code, role, me, joinedAt: Date.now() };
      if (role === 'host') {
        const fresh = createRoom(code, me.id);
        roomRef.current = fresh;
        setRoomState(fresh);
        safeStorage.set(KEYS.room, fresh);
      }
      setNotice(null);
      persistActive({ code, role, me, joinedAt: next.joinedAt });
      setActive(next);
      return true;
    };

    /* Spielzug senden. Host: sofort ausführen. Mitspieler: vorhersagen, senden, auf den Host warten. */
    const submit = (partial) => {
      const a = activeRef.current;
      const cur = roomRef.current;
      if (!a || !cur) return;
      const action = { ...partial, id: uid('a'), from: a.me.id, base: cur.version };
      const ctx = { now: Date.now(), rng: Math.random };
      if (a.role === 'host') {
        const res = applyAction(cur, action, ctx);
        if (res.ok) commitHostRoom(res.room);
        return;
      }
      if (action.kind !== 'intent') {
        const pred = applyAction(cur, action, ctx);
        if (!pred.ok) return;
        roomRef.current = pred.room;
        setRoomState(pred.room);
        const prev = pendingRef.current;
        pendingRef.current = { version: pred.room.version, at: Date.now(), tries: 0, actions: (prev ? prev.actions : []).concat(action) };
      }
      /* Nicht gesendet (gerade offline): bleibt in pending und geht nach dem Neuverbinden raus. */
      if (connRef.current) connRef.current.sendAction(action);
    };

    const hostDo = (fn) => {
      const a = activeRef.current;
      const cur = roomRef.current;
      if (!a || a.role !== 'host' || !cur) return;
      const next = fn(cur);
      if (next && next !== cur) commitHostRoom(next);
    };

    return {
      identityDefaults() {
        const saved = sanitizeIdentity(safeStorage.get(KEYS.identity, null));
        return saved || { id: deviceId(), name: '', colorId: PLAYER_COLORS[0].id, avatarId: AVATARS[0].id };
      },
      deviceId,
      createRoom(identity) {
        return start('host', makeRoomCode(), identity);
      },
      joinRoom(code, identity) {
        const c = normalizeRoomCode(code);
        if (!isRoomCode(c)) return false;
        return start('guest', c, identity);
      },
      leaveRoom() {
        persistActive(null);
        safeStorage.remove(KEYS.room);
        writeRoomParam(null);
        roomRef.current = null;
        setRoomState(null);
        setActive(null);
      },
      /* Host: Spiel antippen -> Setup für alle. Regeln kommen aus der eigenen Regelwahl (wie im Lokal-Modus). */
      selectGame(gameId) {
        hostDo((cur) => selectRoomGame(cur, gameId, storeRef.current.rules[gameId]));
      },
      /* Host: Mitspieler dieser Runde an/aus (der Host selbst spielt immer mit). */
      toggleSeat(playerId) {
        hostDo((cur) => {
          const ids = activeSeats(cur, membersRef.current).map((m) => m.id).filter((id) => id !== cur.hostId);
          const next = ids.indexOf(playerId) >= 0 ? ids.filter((id) => id !== playerId) : ids.concat(playerId);
          return updateRoomSetup(cur, { seats: next });
        });
      },
      startGame() {
        hostDo((cur) => {
          if (cur.status !== 'setup') return cur;
          const players = seatPlayers(activeSeats(cur, membersRef.current));
          return startRoomGame(cur, players, cur.rules, Date.now());
        });
      },
      restartGame() {
        hostDo((cur) => restartRoomGame(cur, Date.now()));
      },
      backToLobby() {
        hostDo((cur) => backToGroupLobby(cur));
      },
      setGameState(next) { submit({ kind: 'state', next }); },
      endTurn(next, opts) {
        const o = opts || {};
        submit({ kind: 'endTurn', next, opts: { nextIndex: o.nextIndex, handover: o.handover } });
      },
      sendIntent(name, args) { submit({ kind: 'intent', name, args }); },
      /* Lokal zählen (eigene Profile auf diesem Gerät), der Host speichert zusätzlich zentral. */
      recordGameResult(gameId, winnerIds, participantIds, matchKey) {
        store.recordGameResult(gameId, winnerIds, participantIds, matchKey);
        const a = activeRef.current;
        const cur = roomRef.current;
        if (!a || a.role !== 'host' || !cur || !cur.session || savedResults.current.has(matchKey)) return;
        savedResults.current.add(matchKey);
        const winners = Array.isArray(winnerIds) ? winnerIds : winnerIds ? [winnerIds] : [];
        saveMatchResult({ matchKey, gameId, roomCode: cur.code, winnerIds: winners, players: cur.session.players, at: Date.now() });
      },
      roomLink,
    };
  }, [commitHostRoom, store]);

  const value = useMemo(() => ({
    available: realtime !== null,
    active,
    isHost: !!active && active.role === 'host',
    me: active ? active.me : null,
    room,
    members,
    status,
    notice,
    initialCode: readRoomParam(),
    actions,
  }), [active, room, members, status, notice, actions]);

  return <OnlineContext.Provider value={value}>{children}</OnlineContext.Provider>;
}

export { OnlineProvider, useOnline, readRoomParam, roomLink };
