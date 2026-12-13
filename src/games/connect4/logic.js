/* ---------- Vier Gewinnt · Logik (rein funktional, ohne React) ----------
   gameState = {
     rules: { match },             match: 'single' | 'bo3'
     need,                         Rundensiege fürs Match: 1 oder 2
     board,                        42 Felder, Index = Reihe * 7 + Spalte. Reihe 0 ist oben, Reihe 5 unten.
                                   null oder Sitz 0 / 1
     turn, starter, firstStarter,  Sitz am Zug, Sitz der die Runde / die erste Runde eröffnet hat
     round, scores, draws,         Rundennummer, Rundensiege je Sitz, Anzahl Unentschieden
     phase,                        'play' | 'roundOver' (Runde entschieden) | 'over' (Match entschieden)
     result,                       null | { kind: 'win', seat, line: [Felder, aufsteigend] } | { kind: 'draw' }
     winner,                       Sitz des Match-Siegers, sonst null
     lastMove, moves               zuletzt gefallener Stein (Feldindex), Steine in dieser Runde
   }
   Ein Stein fällt immer auf das unterste freie Feld seiner Spalte. Vier oder mehr gleiche Steine in einer
   Reihe, Spalte oder Diagonale gewinnen: line enthält dann alle zusammenhängenden Steine dieser Linien,
   in der Regel genau vier. Sitz 0 beginnt die erste Runde, danach wechselt der Anfang jede Runde.
   Alle Funktionen liefern einen neuen Zustand und lassen den alten unverändert. */

const C4_COLS = 7;

const C4_ROWS = 6;

const C4_CELLS = C4_COLS * C4_ROWS;

const C4_DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

const C4_MATCHES = [
  { id: 'single', label: 'Einzelrunde', need: 1, description: 'Eine gewonnene Runde entscheidet.' },
  { id: 'bo3', label: 'Best of 3', need: 2, description: 'Wer zuerst 2 Runden gewinnt, gewinnt das Match.' },
];

const c4MatchOf = (id) => C4_MATCHES.find((m) => m.id === id) || C4_MATCHES[0];

/* Unterste freie Reihe der Spalte, -1 wenn die Spalte voll oder ungültig ist. */
function c4DropRow(board, col) {
  if (!Number.isInteger(col) || col < 0 || col >= C4_COLS) return -1;
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (board[r * C4_COLS + col] === null) return r;
  }
  return -1;
}

/* Alle Steine der Gewinnlinien, die durch das Feld idx laufen (je Linie mindestens 4 gleiche), sonst null. */
function c4WinFrom(board, idx) {
  const seat = board[idx];
  if (seat === null || seat === undefined) return null;
  const r0 = Math.floor(idx / C4_COLS);
  const c0 = idx % C4_COLS;
  const found = new Set();
  C4_DIRS.forEach(([dr, dc]) => {
    const run = [idx];
    [1, -1].forEach((sign) => {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < C4_ROWS && c >= 0 && c < C4_COLS && board[r * C4_COLS + c] === seat) {
        run.push(r * C4_COLS + c);
        r += dr * sign;
        c += dc * sign;
      }
    });
    if (run.length >= 4) run.forEach((i) => found.add(i));
  });
  return found.size > 0 ? Array.from(found).sort((a, b) => a - b) : null;
}

/* Sucht auf dem ganzen Brett nach einer Gewinnlinie: { seat, line } oder null. */
function c4FindWin(board) {
  for (let idx = 0; idx < C4_CELLS; idx++) {
    if (board[idx] === null) continue;
    const line = c4WinFrom(board, idx);
    if (line) return { seat: board[idx], line };
  }
  return null;
}

function c4NormalizeRules(rules) {
  return { match: c4MatchOf(rules && rules.match).id };
}

function c4FreshRound(state, starter) {
  return {
    ...state,
    board: Array(C4_CELLS).fill(null),
    turn: starter,
    starter,
    phase: 'play',
    result: null,
    lastMove: null,
    moves: 0,
  };
}

function c4CreateState(players, rules, opts) {
  const r = c4NormalizeRules(rules);
  const first = opts && opts.firstStarter === 1 ? 1 : 0;
  return c4FreshRound({
    rules: r,
    need: c4MatchOf(r.match).need,
    firstStarter: first,
    round: 1,
    scores: [0, 0],
    draws: 0,
    winner: null,
  }, first);
}

/* Lässt den Stein des Spielers am Zug in die Spalte fallen. Liefert null, wenn der Zug nicht erlaubt ist. */
function c4Drop(state, col) {
  if (!state || state.phase !== 'play') return null;
  const row = c4DropRow(state.board, col);
  if (row < 0) return null;
  const seat = state.turn;
  const idx = row * C4_COLS + col;
  const board = state.board.slice();
  board[idx] = seat;
  const next = { ...state, board, lastMove: idx, moves: state.moves + 1 };
  const line = c4WinFrom(board, idx);
  if (line) {
    const scores = state.scores.slice();
    scores[seat] += 1;
    const matchWon = scores[seat] >= state.need;
    return { ...next, scores, result: { kind: 'win', seat, line }, phase: matchWon ? 'over' : 'roundOver', winner: matchWon ? seat : null };
  }
  if (board.every((c) => c !== null)) {
    return { ...next, draws: state.draws + 1, result: { kind: 'draw' }, phase: 'roundOver' };
  }
  return { ...next, turn: 1 - seat };
}

/* Nächste Runde nach einem Rundensieg oder Unentschieden: der Anfang wechselt. */
function c4NextRound(state) {
  if (!state || state.phase !== 'roundOver') return null;
  return { ...c4FreshRound(state, 1 - state.starter), round: state.round + 1 };
}

/* Neues Match mit denselben Regeln. swap: der andere Spieler eröffnet (nach einem beendeten Match). */
function c4Restart(state, swap) {
  return c4CreateState(null, state.rules, { firstStarter: swap ? 1 - state.firstStarter : state.firstStarter });
}

function c4HasProgress(state) {
  return state.scores[0] + state.scores[1] > 0 || state.round > 1;
}

function c4Caption(state) {
  const m = c4MatchOf(state.rules.match);
  return m.label + (m.id !== 'single' || state.round > 1 ? ' · Runde ' + state.round : '');
}

export { C4_COLS, C4_ROWS, C4_CELLS, C4_DIRS, C4_MATCHES, c4MatchOf, c4DropRow, c4WinFrom, c4FindWin, c4NormalizeRules, c4FreshRound, c4CreateState, c4Drop, c4NextRound, c4Restart, c4HasProgress, c4Caption };
