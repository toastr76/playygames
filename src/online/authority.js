/* =====================================================================
   Online · Autorität (rein funktional, ohne React und ohne Netz)

   room = {
     code, hostId,                 Raum-Code (4 Zeichen) und Spieler-ID des Hosts
     gameId, status,               gewähltes Spiel, 'lobby' | 'playing'
     session,                      null oder dieselbe Session-Struktur wie im Lokal-Modus (src/types)
     version                       steigt mit jeder Änderung; Grundlage für Reihenfolge und Konflikte
   }

   action = { id, from, base, kind, ... }   von einem Spieler (player_action)
     kind 'state'   { next }               wie setGameState im Lokal-Modus
     kind 'endTurn' { next, opts }         wie endTurn im Lokal-Modus
     kind 'intent'  { name, args }         spielspezifisch, der Host rechnet selbst (game.online.intents)

   Der Host wendet jede Aktion mit applyAction an und verschickt danach den neuen room. Mitspieler rufen
   dieselbe Funktion zur Vorhersage auf (sofortige Anzeige), der Host-Stand überschreibt sie danach.
   ===================================================================== */

import { getGame } from '../games/registry.js';
import { storeReducer } from '../store/reducer.js';
import { uid } from '../lib/utils.js';
import { PLAYER_COLORS } from '../lib/config.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 4;

function makeRoomCode(rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(r() * CODE_ALPHABET.length)];
  return code;
}

/* Eingabe säubern: Großbuchstaben, nur erlaubte Zeichen (0/O und 1/I werden umgedeutet). */
function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/0/g, 'O')
    .replace(/[1I]/g, 'L')
    .split('')
    .filter((ch) => CODE_ALPHABET.indexOf(ch) >= 0)
    .join('')
    .slice(0, CODE_LENGTH);
}

const isRoomCode = (code) => typeof code === 'string' && code.length === CODE_LENGTH && normalizeRoomCode(code) === code;

/* Session-Übergänge exakt wie im Lokal-Modus (SESSION_SET_STATE / SESSION_END_TURN des Store-Reducers). */
function sessionReduce(session, action) {
  return storeReducer({ session }, action).session;
}

function createRoom(code, hostId, gameId) {
  return { code, hostId, gameId, status: 'lobby', session: null, version: 1 };
}

/* Spielerliste für den Start: Doppelte Namen bekommen eine Nummer, doppelte Farben die erste freie Farbe. */
function seatPlayers(members) {
  const usedColors = new Set();
  const usedNames = new Set();
  return members.map((m) => {
    let name = m.name;
    for (let k = 2; usedNames.has(name.toLowerCase()); k++) name = m.name.slice(0, 12) + ' ' + k;
    usedNames.add(name.toLowerCase());
    let colorId = m.colorId;
    if (usedColors.has(colorId)) colorId = (PLAYER_COLORS.find((c) => !usedColors.has(c.id)) || PLAYER_COLORS[0]).id;
    usedColors.add(colorId);
    return { id: m.id, name, colorId, avatarId: m.avatarId };
  });
}

function startRoomGame(room, players, rules, now) {
  const game = getGame(room.gameId);
  if (!game) return room;
  const session = {
    id: uid('s'), gameId: game.id, players, turnIndex: 0, round: 1, turns: 0,
    phase: 'turn', gameState: game.createState(players, rules), startedAt: now, updatedAt: now,
  };
  return { ...room, status: 'playing', session, version: room.version + 1 };
}

function stopRoomGame(room) {
  return { ...room, status: 'lobby', session: null, version: room.version + 1 };
}

function setRoomGame(room, gameId) {
  if (room.status !== 'lobby' || !getGame(gameId)) return room;
  return { ...room, gameId, version: room.version + 1 };
}

/* Wer darf gerade handeln? Sitzindex, 'host', 'any' oder 'none' (nur Intents). Standard: der Spieler am Zug. */
function onlineActor(game, session) {
  if (game && game.online && typeof game.online.actor === 'function') return game.online.actor(session);
  return session.turnIndex;
}

/* Darf playerId jetzt einen Zustand vorschlagen ('state' / 'endTurn')? Der Host darf immer: Er führt die
   Zeitsteuerung aus (Bombe, Timer, automatische Züge) und bedient Phasen wie die Abstimmung. */
function canPropose(room, playerId) {
  if (!room || room.status !== 'playing' || !room.session) return false;
  if (playerId === room.hostId) return true;
  const actor = onlineActor(getGame(room.gameId), room.session);
  if (actor === 'any') return true;
  if (typeof actor === 'number') return !!room.session.players[actor] && room.session.players[actor].id === playerId;
  return false;
}

/* Sperrt die Oberfläche für diesen Spieler? (Nicht bei Ansichten, die selbst nur die eigenen Infos zeigen.) */
function isViewLocked(room, playerId) {
  const game = getGame(room.gameId);
  const selfGated = game && game.online && typeof game.online.selfGated === 'function' && game.online.selfGated(room.session);
  if (selfGated) return false;
  return !canPropose(room, playerId);
}

/* Wendet eine Spieler-Aktion an. ctx = { now, rng }. Ergebnis: { ok: true, room } oder { ok: false, reason }. */
function applyAction(room, action, ctx) {
  if (!room || room.status !== 'playing' || !room.session) return { ok: false, reason: 'no-game' };
  if (!action || typeof action !== 'object') return { ok: false, reason: 'invalid' };
  const game = getGame(room.gameId);
  const session = room.session;
  const seat = session.players.findIndex((p) => p.id === action.from);
  if (!game || seat < 0) return { ok: false, reason: 'not-player' };
  const now = ctx && typeof ctx.now === 'number' ? ctx.now : Date.now();
  const rng = ctx && typeof ctx.rng === 'function' ? ctx.rng : Math.random;

  let next;
  if (action.kind === 'state' || action.kind === 'endTurn') {
    if (action.base !== room.version) return { ok: false, reason: 'stale' };
    if (!canPropose(room, action.from)) return { ok: false, reason: 'not-your-turn' };
    if (action.next === undefined || action.next === null || typeof action.next !== 'object') return { ok: false, reason: 'invalid' };
    if (action.kind === 'state') {
      next = sessionReduce(session, { type: 'SESSION_SET_STATE', next: action.next, now });
    } else {
      const o = action.opts || {};
      next = sessionReduce(session, { type: 'SESSION_END_TURN', gameState: action.next, nextIndex: o.nextIndex, handover: o.handover, now });
    }
  } else if (action.kind === 'intent') {
    const fn = game.online && game.online.intents && game.online.intents[action.name];
    if (typeof fn !== 'function') return { ok: false, reason: 'unknown-intent' };
    const gameState = fn(session.gameState, action.args || {}, { seat, n: session.players.length, now, rng, session });
    if (!gameState) return { ok: false, reason: 'invalid' };
    next = sessionReduce(session, { type: 'SESSION_SET_STATE', next: gameState, now });
  } else {
    return { ok: false, reason: 'invalid' };
  }
  return { ok: true, room: { ...room, session: next, version: room.version + 1 } };
}

/* Mitspieler: Soll ein eingehender Host-Stand die lokale Anzeige ersetzen?
   pending = { version, ... } der eigenen, noch unbestätigten Vorhersage oder null; resync = nach Ablehnung alles annehmen.
   Ergebnis: { accept, pending } (pending danach). Ältere Stände als die eigene Vorhersage werden übersprungen;
   kommt der Host-Stand mit derselben Version, aber anderem Inhalt (Konflikt), folgt eine Ablehnung -> resync. */
function acceptIncoming(incoming, pending, resync) {
  if (resync || !pending) return { accept: true, pending: null };
  if (incoming.version < pending.version) return { accept: false, pending };
  return { accept: true, pending: null };
}

/* Eingehenden Raum (vom Netz oder aus dem Speicher) prüfen. */
function sanitizeRoom(raw) {
  if (!raw || typeof raw !== 'object' || !isRoomCode(raw.code) || typeof raw.hostId !== 'string') return null;
  if (!getGame(raw.gameId) || !Number.isInteger(raw.version)) return null;
  const playing = raw.status === 'playing' && raw.session && typeof raw.session === 'object' && Array.isArray(raw.session.players);
  return {
    code: raw.code,
    hostId: raw.hostId,
    gameId: raw.gameId,
    status: playing ? 'playing' : 'lobby',
    session: playing ? raw.session : null,
    version: raw.version,
  };
}

export {
  CODE_ALPHABET, CODE_LENGTH, makeRoomCode, normalizeRoomCode, isRoomCode, sessionReduce, createRoom, seatPlayers,
  startRoomGame, stopRoomGame, setRoomGame, onlineActor, canPropose, isViewLocked, applyAction, acceptIncoming, sanitizeRoom,
};
