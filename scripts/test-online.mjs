// Headless-Test der Online-Autorität (ohne Browser, ohne Supabase):
//  1. Zugrechte, veraltete Züge, Intents (Schiffe versenken, Impostor)
//  2. Gruppe: Lobby -> Setup -> Spiel -> Lobby -> anderes Spiel im selben Raum, Sitzauswahl, Zuschauer, Neustart
//  3. Netz-Simulation: Host + 3 Mitspieler spielen UNO mit zufälliger Latenz, Umordnung und verlorenen Nachrichten.
//     Geprüft wird: Partie endet, Karten bleiben vollständig, alle Geräte landen beim selben Stand.
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { load } from './jsx-stub-loader.mjs';

// Echte Spiel-Registrierungen laden (Regeln, Spielerzahlen, Online-Regeln); die React-Oberflächen werden ersetzt.
registerHooks({ load });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import('file://' + path.join(root, 'src', p));
await imp('games/index.js');
const A = await imp('online/authority.js');
const uno = await imp('games/uno/logic.js');
const bs = await imp('games/battleship/logic.js');
const ttt = await imp('games/tictactoe/logic.js');

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, colorId: 'red', avatarId: 'cat' }));
const members = (n) => players(n).map((p, i) => ({ ...p, host: i === 0, joinedAt: i }));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const json = (x) => JSON.parse(JSON.stringify(x));
// Wie in der App: Gruppe erstellen, Host wählt das Spiel (Setup), startet mit n Spielern.
const started = (gameId, n, rules = {}) => A.startRoomGame(A.selectRoomGame(A.createRoom('ABCD', 'p0'), gameId, rules), players(n), rules, 0);
const act = (room, from, extra) => ({ id: 'a' + Math.random(), from, base: room.version, ...extra });

/* ---------- 1. Regeln ---------- */
{
  let room = started('uno', 3);
  const s = room.session;
  const cur = s.players[s.turnIndex].id; // p0
  const other = 'p1';
  assert.equal(A.applyAction(room, act(room, other, { kind: 'state', next: s.gameState }), {}).reason, 'not-your-turn');
  assert.equal(A.applyAction(room, act(room, 'pX', { kind: 'state', next: s.gameState }), {}).reason, 'not-player');
  const ok = A.applyAction(room, act(room, cur, { kind: 'state', next: s.gameState }), {});
  assert.ok(ok.ok);
  assert.equal(A.applyAction(ok.room, { ...act(room, cur, { kind: 'state', next: s.gameState }), base: room.version }, {}).reason, 'stale');
  assert.equal(A.canPropose(ok.room, 'p0'), true, 'Host darf immer');
  assert.equal(A.isViewLocked(ok.room, 'p2'), false, 'UNO sperrt nicht pauschal (jeder sieht seine Hand)');
  assert.equal(A.acceptIncoming({ version: 5 }, { version: 6 }, false).accept, false);
  assert.equal(A.acceptIncoming({ version: 6 }, { version: 6 }, false).accept, true);
  assert.equal(A.acceptIncoming({ version: 3 }, { version: 6 }, true).accept, true);
  assert.equal(A.normalizeRoomCode(' k7q-m0 '), 'K7QM');
}
{
  // Schiffe versenken: gleichzeitig aufstellen, Reihenfolge egal, ungültige Flotte abgelehnt
  let room = started('battleship', 2);
  const f0 = bs.bsRandomFleet(Math.random), f1 = bs.bsRandomFleet(Math.random);
  assert.equal(A.applyAction(room, act(room, 'p1', { kind: 'intent', name: 'fleet', args: { fleet: f1.slice(1) } }), {}).reason, 'invalid');
  room = A.applyAction(room, act(room, 'p1', { kind: 'intent', name: 'fleet', args: { fleet: f1 } }), {}).room;
  assert.equal(room.session.gameState.phase, 'placement');
  assert.equal(A.applyAction(room, act(room, 'p1', { kind: 'intent', name: 'fleet', args: { fleet: f1 } }), {}).ok, false, 'doppelt');
  room = A.applyAction(room, act(room, 'p0', { kind: 'intent', name: 'fleet', args: { fleet: f0 } }), {}).room;
  assert.equal(room.session.gameState.phase, 'battle');
  assert.deepEqual(room.session.gameState.fleets[1], f1);
  // Ist der Gast (p1) nicht dran, darf er nicht schießen; ist er dran, schon. Der Host (p0) darf immer.
  const shot = bs.bsFire(room.session.gameState, 0, 0);
  const guestTurn = room.session.gameState.turn === 1;
  assert.equal(A.applyAction(room, act(room, 'p1', { kind: 'state', next: shot }), {}).ok, guestTurn);
  assert.equal(A.isViewLocked(room, 'p1'), false, 'Schlacht: eigene Ansicht, sperrt sich selbst');
}
{
  // Impostor: alle bestätigen gleichzeitig ihre Rolle
  let room = started('impostor', 4, { impostors: '1', showCategory: true, timer: '3' });
  for (const p of ['p3', 'p1', 'p0']) room = A.applyAction(room, act(room, p, { kind: 'intent', name: 'seen' }), { now: 1 }).room;
  assert.equal(room.session.gameState.phase, 'roles');
  assert.equal(A.applyAction(room, act(room, 'p1', { kind: 'intent', name: 'seen' }), {}).ok, false, 'doppelt bestätigt');
  room = A.applyAction(room, act(room, 'p2', { kind: 'intent', name: 'seen' }), { now: 2 }).room;
  assert.equal(room.session.gameState.phase, 'discussion');
  assert.equal(A.isViewLocked(room, 'p2'), true, 'Diskussion steuert der Host');
  assert.equal(A.isViewLocked(room, 'p0'), false);
}
console.log('Regeln: ok');

/* ---------- 2. Gruppe: Spielwechsel im selben Raum ---------- */
{
  const crew = members(4);
  let room = A.createRoom('K7QM', 'p0');
  assert.equal(room.status, 'group_lobby');
  assert.equal(room.gameId, null);
  // Passt die Gruppe? 4 Personen: Impostor ok, Tic-Tac-Toe nur mit Auswahl, mit 2 Personen kein Impostor
  const { getGame } = await imp('games/registry.js');
  assert.equal(A.groupFit(getGame('impostor'), 2), 'few');
  assert.equal(A.groupFit(getGame('tictactoe'), 4), 'many');
  assert.equal(A.groupFit(getGame('uno'), 4), 'ok');
  // Spieler ohne Spiel können nichts tun
  assert.equal(A.applyAction(room, act(room, 'p1', { kind: 'state', next: {} }), {}).reason, 'no-game');

  // Tic-Tac-Toe: Host + 1, die anderen beiden schauen zu
  room = A.selectRoomGame(room, 'tictactoe', { mode: 'classic', match: 'single' });
  assert.equal(room.status, 'setup');
  assert.deepEqual(A.activeSeats(room, crew).map((m) => m.id), ['p0', 'p1'], 'Standard: die ersten 2');
  room = A.updateRoomSetup(room, { seats: ['p2'] });
  assert.deepEqual(A.activeSeats(room, crew).map((m) => m.id), ['p0', 'p2'], 'Host wählt p2');
  room = A.updateRoomSetup(room, { seats: [] });
  assert.deepEqual(A.activeSeats(room, crew).map((m) => m.id), ['p0'], 'Host spielt immer mit');
  assert.equal(A.startRoomGame(room, A.seatPlayers(A.activeSeats(room, crew)), room.rules, 1), room, 'zu wenige: kein Start');
  room = A.updateRoomSetup(room, { seats: ['p3'] });
  const vBefore = room.version;
  room = A.startRoomGame(room, A.seatPlayers(A.activeSeats(room, crew)), room.rules, 1);
  assert.equal(room.status, 'playing');
  assert.equal(room.version, vBefore + 1);
  assert.deepEqual(room.session.players.map((p) => p.id), ['p0', 'p3']);
  // Zuschauer p1 darf nicht ziehen
  const move = ttt.tttMove(room.session.gameState, 4);
  assert.equal(A.applyAction(room, act(room, 'p1', { kind: 'state', next: move }), {}).reason, 'not-player');
  // Partie zu Ende spielen (Host und p3 abwechselnd)
  let guard = 0;
  while (!A.isSessionOver(getGame('tictactoe'), room.session) && guard++ < 50) {
    const st = room.session.gameState;
    const free = st.board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
    const next = st.phase === 'roundOver' ? ttt.tttNextRound(st) : ttt.tttMove(st, pick(free));
    const who = room.session.players[st.turn].id;
    const res = A.applyAction(room, act(room, who, next.phase === 'play' ? { kind: 'endTurn', next, opts: { nextIndex: next.turn } } : { kind: 'state', next }), {});
    assert.ok(res.ok, 'Zug von ' + who + ': ' + res.reason);
    room = res.room;
  }
  assert.ok(A.isSessionOver(getGame('tictactoe'), room.session), 'Tic-Tac-Toe entschieden');
  // Nochmal spielen: neue Session, gleiche Spieler und Regeln
  const firstSession = room.session.id;
  room = A.restartRoomGame(room, 2);
  assert.notEqual(room.session.id, firstSession);
  assert.deepEqual(room.session.players.map((p) => p.id), ['p0', 'p3']);
  assert.equal(room.session.gameState.phase, 'play');
  // Anderes Spiel wählen: alle zurück in die Gruppen-Lobby, gleicher Code
  room = A.backToGroupLobby(room);
  assert.equal(room.status, 'group_lobby');
  assert.equal(room.gameId, null);
  assert.equal(room.session, null);
  assert.equal(room.code, 'K7QM');
  // Gäste übernehmen den Lobby-Stand (sanitizeRoom über das Netz)
  assert.deepEqual(A.sanitizeRoom(json(room)), room);
  // UNO mit allen 4 im selben Raum
  room = A.selectRoomGame(room, 'uno', { stack2: true });
  assert.equal(A.activeSeats(room, crew).length, 4);
  room = A.startRoomGame(room, A.seatPlayers(A.activeSeats(room, crew)), room.rules, 3);
  assert.equal(room.session.gameId, 'uno');
  assert.equal(room.session.players.length, 4);
  assert.equal(room.session.gameState.rules.stack2, true);
  assert.equal(Object.keys(room.session.gameState.hands).length, 4);
  assert.deepEqual(A.sanitizeRoom(json(room)), room, 'laufendes Spiel übersteht das Netz');
  // Kaputte/alte Stände fallen sauber zurück
  assert.equal(A.sanitizeRoom({ ...json(room), status: 'playing', session: null }).status, 'setup');
  assert.equal(A.sanitizeRoom({ ...json(room), gameId: 'gibtsnicht' }).status, 'group_lobby');
  assert.equal(A.sanitizeRoom({ ...json(room), status: 'lobby' }).status, 'group_lobby');
}
console.log('Gruppe: Tic-Tac-Toe (2 von 4, Rest schaut zu) -> Nochmal -> Gruppen-Lobby -> UNO mit 4: ok');

/* ---------- 3. Netz-Simulation (UNO, Host + 3 Mitspieler) ---------- */
function simulateUnoMatch(seed) {
  const DROP = 0.08;
  let t = 0;
  const queue = [];
  const send = (to, msg, lossy = true) => { if (lossy && Math.random() < DROP) return; queue.push({ at: t + 5 + Math.random() * 120, to, msg: json(msg) }); };
  let host = started('uno', 4, { stack2: seed % 2 === 0 });
  const ids = host.session.players.map((p) => p.id);
  const clients = Object.fromEntries(ids.slice(1).map((id) => [id, { room: json(host), pending: null, resync: false, lastSent: 0 }]));
  const broadcast = () => ids.slice(1).forEach((id) => send(id, { type: 'room', room: host }));

  const unoMove = (room, me) => {
    const s = room.session, st = s.gameState, idx = s.players.findIndex((p) => p.id === me);
    const hand = st.hands[me].filter((id) => uno.unoPlayable(st, id) && (st.drawnId === null || id === st.drawnId));
    let res;
    if (st.hands[me].length === 2 && hand.length && !st.unoCalled) return { kind: 'state', next: uno.unoCallUno(st, s.players[idx]) };
    if (hand.length) res = uno.unoPlay(st, s.players, idx, pick(hand), pick(uno.UNO_COLORS));
    else res = st.drawnId === null ? uno.unoDraw(st, s.players, idx) : uno.unoPass(st, s.players, idx);
    return res.endTurn ? { kind: 'endTurn', next: res.state, opts: { nextIndex: res.nextIndex } } : { kind: 'state', next: res.state };
  };
  const hostApply = (action) => {
    const res = A.applyAction(host, action, { now: t, rng: Math.random });
    if (res.ok) { host = res.room; broadcast(); } else if (action.from !== ids[0]) { send(action.from, { type: 'reject' }); send(action.from, { type: 'room', room: host }); }
  };

  let steps = 0, rejects = 0, resent = 0;
  while (!host.session.gameState.winner && steps++ < 40000) {
    t += 10;
    queue.sort((a, b) => a.at - b.at);
    while (queue.length && queue[0].at <= t) {
      const { to, msg } = queue.shift();
      if (to === 'host') {
        if (msg.type === 'action') hostApply(msg.action);
        else if (msg.type === 'hello') send(msg.from, { type: 'room', room: host });
      } else {
        const c = clients[to];
        if (msg.type === 'room') {
          const v = A.acceptIncoming(msg.room, c.pending, c.resync);
          c.pending = v.pending;
          if (v.accept) { c.room = msg.room; c.resync = false; }
        } else if (msg.type === 'reject') { rejects++; c.resync = true; send('host', { type: 'hello', from: to }); }
      }
    }
    // Host spielt eigene Züge direkt
    const hs = host.session;
    if (!hs.gameState.winner && hs.players[hs.turnIndex].id === ids[0] && Math.random() < 0.3) {
      hostApply({ id: 'h' + t, from: ids[0], base: host.version, ...unoMove(host, ids[0]) });
    }
    if (t % 12000 === 0) broadcast(); // Keepalive
    for (const id of ids.slice(1)) {
      const c = clients[id];
      if (c.pending && t - c.pending.at > 4000) {
        // wie OnlineProvider: bis zu 3-mal erneut senden, dann den Host-Stand übernehmen
        if (c.pending.tries < 3) { c.pending.tries++; c.pending.at = t; resent++; c.pending.actions.forEach((a) => send('host', { type: 'action', action: a })); }
        else { c.resync = true; c.pending = null; send('host', { type: 'hello', from: id }); }
      }
      const s = c.room.session;
      if (s.gameState.winner || Math.random() > 0.3) continue;
      const myTurn = s.players[s.turnIndex].id === id;
      // Störfeuer: gelegentlich versucht jemand, außerhalb seines Zugs zu handeln (wird lokal verworfen)
      const action = { id: id + t, from: id, base: c.room.version, ...(myTurn ? unoMove(c.room, id) : { kind: 'state', next: s.gameState }) };
      const pred = A.applyAction(c.room, action, { now: t, rng: Math.random });
      if (!pred.ok) { assert.ok(!myTurn || c.pending, 'eigener Zug muss vorhersagbar sein'); continue; }
      c.room = pred.room;
      c.pending = { version: pred.room.version, at: t, tries: 0, actions: (c.pending ? c.pending.actions : []).concat(action) };
      send('host', { type: 'action', action });
    }
  }
  const st = host.session.gameState;
  assert.ok(st.winner, 'Partie endet (seed ' + seed + ')');
  const total = Object.values(st.hands).flat().length + st.draw.length + st.discard.length;
  assert.equal(total, 108, 'alle 108 Karten vorhanden');
  // Abschluss: verlustfreier Keepalive, danach müssen alle Geräte den Host-Stand haben
  queue.length = 0;
  ids.slice(1).forEach((id) => { clients[id].resync = true; });
  ids.slice(1).forEach((id) => send(id, { type: 'room', room: host }, false));
  for (const { to, msg } of queue) { const c = clients[to]; const v = A.acceptIncoming(msg.room, c.pending, c.resync); if (v.accept) c.room = msg.room; }
  for (const id of ids.slice(1)) assert.deepEqual(clients[id].room, host, 'Gerät ' + id + ' synchron');
  return { steps, rejects, resent, version: host.version };
}

let totalRejects = 0, totalResent = 0;
for (let seed = 0; seed < 40; seed++) { const r = simulateUnoMatch(seed); totalRejects += r.rejects; totalResent += r.resent; }
console.log('Netz-Simulation: 40 UNO-Partien mit Latenz, Umordnung und 8 % Paketverlust: ok (' + totalRejects + ' Ablehnungen abgeglichen, ' + totalResent + ' Züge erneut gesendet)');
