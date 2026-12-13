// Headless-Simulation: spielt Partien nur mit den reinen Logik-Modulen (ohne Browser, ohne React).
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = async (g) => import('file://' + base + '/src/games/' + g + '/logic.js');
const uno = await L('uno'), ludo = await L('maedn'), kn = await L('kniffel'), ttt = await L('tictactoe'), c4 = await L('connect4'), bs = await L('battleship');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const players = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'S' + i, colorId: 'red', avatarId: 'cat' }));
const json = (s) => JSON.parse(JSON.stringify(s)); // Zustand muss JSON-fähig sein (Netz/Storage)
const results = {};

for (let g = 0; g < 200; g++) {
  const ps = players(2 + (g % 5));
  let s = json(uno.unoCreateState(ps, { stack2: g % 2 === 0 })), idx = 0, steps = 0;
  while (!s.winner && steps++ < 5000) {
    const me = ps[idx];
    const playable = s.hands[me.id].filter((id) => uno.unoPlayable(s, id) && (s.drawnId === null || id === s.drawnId));
    if (s.hands[me.id].length === 2 && playable.length) s = uno.unoCallUno(s, me) || s;
    let r;
    if (playable.length) r = uno.unoPlay(s, ps, idx, pick(playable), pick(uno.UNO_COLORS));
    else r = s.drawnId === null ? uno.unoDraw(s, ps, idx) : uno.unoPass(s, ps, idx);
    if (!r) throw new Error('UNO: kein gültiger Zug');
    s = json(r.state);
    if (r.endTurn && !s.winner) idx = r.nextIndex;
  }
  const total = Object.values(s.hands).flat().length + s.draw.length + s.discard.length;
  if (!s.winner || total !== 108) throw new Error('UNO kaputt: winner=' + s.winner + ' karten=' + total);
}
results.uno = '200 Partien, 108 Karten erhalten';

for (let g = 0; g < 100; g++) {
  const ps = players(2 + (g % 3));
  let s = ludo.ludoCreateState(ps, { autoMove: true }), pi = 0, steps = 0;
  while (s.phase !== 'over' && steps++ < 20000) {
    s = ludo.ludoRoll(s, pi, 1 + Math.floor(Math.random() * 6));
    if (s.phase === 'move') s = ludo.ludoApplyMove(s, pi, pick(ludo.ludoLegalMoves(s, pi, s.roll).moves).fig);
    const r = ludo.ludoContinue(s, pi);
    s = json(r.state);
    if (r.endTurn) pi = (pi + 1) % ps.length;
  }
  if (s.phase !== 'over') throw new Error('MÄDN endet nicht');
}
results.maedn = '100 Partien bis zum Sieg';

for (let g = 0; g < 100; g++) {
  const ps = players(2 + (g % 5));
  let s = kn.kniffelCreateState(ps, { bonus: true }), pi = 0;
  while (s.phase !== 'over') {
    s = kn.kniffelRoll(s, Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6)));
    const free = s.sheets[pi].map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
    s = json(kn.kniffelScoreIn(s, pi, pick(free)));
    pi = (pi + 1) % ps.length;
  }
  if (kn.kniffelRanking(s).length !== ps.length) throw new Error('Kniffel-Ranking');
}
results.kniffel = '100 Partien, 13 Runden';

for (const mode of ['classic', 'infinity']) for (let g = 0; g < 100; g++) {
  let s = ttt.tttCreateState(players(2), { mode, match: 'bo5' }), steps = 0;
  while (s.phase !== 'over' && steps++ < 5000) {
    if (s.phase === 'roundOver') { s = ttt.tttNextRound(s); continue; }
    s = json(ttt.tttMove(s, pick(s.board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0))));
  }
  if (s.phase !== 'over') throw new Error('TTT ' + mode);
}
results.tictactoe = '200 Matches (klassisch + infinity, Best of 5)';

for (let g = 0; g < 200; g++) {
  let s = c4.c4CreateState(players(2), { match: 'bo3' });
  while (s.phase !== 'over') {
    if (s.phase === 'roundOver') { s = c4.c4NextRound(s); continue; }
    const cols = [0, 1, 2, 3, 4, 5, 6].filter((c) => c4.c4DropRow(s.board, c) >= 0);
    s = json(c4.c4Drop(s, pick(cols)));
  }
}
results.connect4 = '200 Matches (Best of 3)';

for (let g = 0; g < 100; g++) {
  let s = bs.bsCreateState(players(2), { again: g % 2 === 0 });
  s = bs.bsSetFleet(s, 0, bs.bsRandomFleet(Math.random));
  s = bs.bsSetFleet({ ...s, placing: 1 }, 1, bs.bsRandomFleet(Math.random));
  s = bs.bsFinishPlacement(s, Math.random);
  let steps = 0;
  while (s.phase !== 'over' && steps++ < 1000) {
    if (s.turnDone) { s = bs.bsEndTurn(s); continue; }
    const shot = new Set(s.shots[s.turn].map((x) => x.r * 8 + x.c));
    const free = Array.from({ length: 64 }, (_, i) => i).filter((i) => !shot.has(i));
    const k = pick(free);
    s = json(bs.bsFire(s, Math.floor(k / 8), k % 8));
  }
  if (s.phase !== 'over') throw new Error('Schiffe versenken endet nicht');
}
results.battleship = '100 Partien';
console.log(results);
