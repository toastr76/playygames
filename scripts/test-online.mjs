// Headless-Test der Online-Autorität (ohne Browser, ohne Supabase):
//  1. Zugrechte, veraltete Züge, Intents (Schiffe versenken, Impostor)
//  2. Netz-Simulation: Host + 3 Mitspieler spielen UNO mit zufälliger Latenz, Umordnung und verlorenen Nachrichten.
//     Geprüft wird: Partie endet, Karten bleiben vollständig, alle Geräte landen beim selben Stand.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import('file://' + path.join(root, 'src', p));
const { registerGame } = await imp('games/registry.js');
const A = await imp('online/authority.js');
const uno = await imp('games/uno/logic.js');
const bs = await imp('games/battleship/logic.js');
const im = await imp('games/impostor/logic.js');

// Spiele ohne Oberfläche registrieren: dieselbe Logik und dieselben Online-Regeln wie in der App.
const reg = async (id, createState) => registerGame({ id, title: id, createState, online: (await imp('games/' + id + '/online.js')).online });
await reg('uno', uno.unoCreateState);
await reg('battleship', bs.bsCreateState);
await reg('impostor', im.impCreateState);

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, colorId: 'red', avatarId: 'cat' }));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const json = (x) => JSON.parse(JSON.stringify(x));
const started = (gameId, n, rules = {}) => A.startRoomGame(A.createRoom('ABCD', 'p0', gameId), players(n), rules, 0);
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

/* ---------- 2. Netz-Simulation (UNO, Host + 3 Mitspieler) ---------- */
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
