/* ---------- Tic-Tac-Toe · Logik (rein funktional, ohne React) ----------
   gameState = {
     rules: { mode, match },       mode: 'classic' | 'infinity', match: 'single' | 'bo3' | 'bo5'
     need,                         Rundensiege fürs Match: 1, 2 oder 3
     board,                        9 Felder: null oder Sitz 0 (X) bzw. 1 (O)
     marks,                        marks[sitz] = Felder in Setzreihenfolge, das älteste zuerst
     turn,                         Sitz, der gerade setzt
     starter, firstStarter,        Sitz, der die Runde bzw. die erste Runde des Matches eröffnet hat
     round, scores, draws,         Rundennummer, Rundensiege je Sitz, Anzahl Unentschieden
     phase,                        'play' | 'roundOver' (Runde entschieden) | 'over' (Match entschieden)
     result,                       null | { kind: 'win', seat, line } | { kind: 'draw' }
     winner,                       Sitz des Match-Siegers, sonst null
     lastMove, vanished, moves     zuletzt gesetztes Feld, beim letzten Zug entferntes Zeichen { cell, seat }, Zugzähler der Runde
   }
   Sitz 0 ist X und beginnt die erste Runde, danach wechselt der Anfang jede Runde.
   Im Infinity-Modus steht nach dem Zug höchstens 3 Zeichen pro Spieler auf dem Brett: Das 4. Zeichen
   entfernt das älteste, erst danach wird auf drei in einer Reihe geprüft.
   Alle Funktionen liefern einen neuen Zustand und lassen den alten unverändert. */

const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const TTT_MAX_MARKS = 3;

const TTT_GLYPH = ['X', 'O'];

const TTT_MODES = [
  { id: 'classic', label: 'Klassisch', description: 'Normales 3×3. Ist das Brett voll und niemand hat gewonnen, ist die Runde unentschieden.' },
  { id: 'infinity', label: 'Infinity', description: 'Jeder hat höchstens 3 Zeichen auf dem Brett. Mit dem 4. verschwindet dein ältestes. Kein Unentschieden.' },
];

const TTT_MATCHES = [
  { id: 'single', label: 'Einzelrunde', need: 1, description: 'Eine gewonnene Runde entscheidet.' },
  { id: 'bo3', label: 'Best of 3', need: 2, description: 'Wer zuerst 2 Runden gewinnt, gewinnt das Match.' },
  { id: 'bo5', label: 'Best of 5', need: 3, description: 'Wer zuerst 3 Runden gewinnt, gewinnt das Match.' },
];

const tttMatchOf = (id) => TTT_MATCHES.find((m) => m.id === id) || TTT_MATCHES[0];

function tttWinLine(board) {
  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[b] === board[c]) return line;
  }
  return null;
}

function tttNormalizeRules(rules) {
  return {
    mode: rules && rules.mode === 'infinity' ? 'infinity' : 'classic',
    match: tttMatchOf(rules && rules.match).id,
  };
}

/* Leeres Brett für eine neue Runde, Punktestand und Regeln bleiben. */
function tttFreshRound(state, starter) {
  return {
    ...state,
    board: Array(9).fill(null),
    marks: [[], []],
    turn: starter,
    starter,
    phase: 'play',
    result: null,
    lastMove: null,
    vanished: null,
    moves: 0,
  };
}

function tttCreateState(players, rules, opts) {
  const r = tttNormalizeRules(rules);
  const first = opts && opts.firstStarter === 1 ? 1 : 0;
  return tttFreshRound({
    rules: r,
    need: tttMatchOf(r.match).need,
    firstStarter: first,
    round: 1,
    scores: [0, 0],
    draws: 0,
    winner: null,
  }, first);
}

/* Felder, deren Zeichen beim nächsten Zug ihres Besitzers verschwinden: [Sitz 0, Sitz 1], sonst null. */
function tttVanishing(state) {
  if (state.phase !== 'play' || state.rules.mode !== 'infinity') return [null, null];
  return [0, 1].map((seat) => (state.marks[seat].length >= TTT_MAX_MARKS ? state.marks[seat][0] : null));
}

/* Setzt das Zeichen des Spielers am Zug auf das Feld. Liefert null, wenn der Zug nicht erlaubt ist. */
function tttMove(state, cell) {
  if (!state || state.phase !== 'play') return null;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || state.board[cell] !== null) return null;
  const seat = state.turn;
  const board = state.board.slice();
  const marks = [state.marks[0].slice(), state.marks[1].slice()];
  board[cell] = seat;
  marks[seat].push(cell);
  let vanished = null;
  if (state.rules.mode === 'infinity' && marks[seat].length > TTT_MAX_MARKS) {
    const oldest = marks[seat].shift();
    board[oldest] = null;
    vanished = { cell: oldest, seat };
  }
  const next = { ...state, board, marks, lastMove: cell, vanished, moves: state.moves + 1 };
  const line = tttWinLine(board);
  if (line) {
    const scores = state.scores.slice();
    scores[seat] += 1;
    const matchWon = scores[seat] >= state.need;
    return { ...next, scores, result: { kind: 'win', seat, line }, phase: matchWon ? 'over' : 'roundOver', winner: matchWon ? seat : null };
  }
  if (state.rules.mode === 'classic' && board.every((c) => c !== null)) {
    return { ...next, draws: state.draws + 1, result: { kind: 'draw' }, phase: 'roundOver' };
  }
  return { ...next, turn: 1 - seat };
}

/* Nächste Runde nach einer entschiedenen Runde oder einem Unentschieden: Der Anfang wechselt. */
function tttNextRound(state) {
  if (!state || state.phase !== 'roundOver') return null;
  return { ...tttFreshRound(state, 1 - state.starter), round: state.round + 1 };
}

/* Neues Match mit denselben Regeln. swap: der andere Spieler eröffnet (nach einem beendeten Match). */
function tttRestart(state, swap) {
  return tttCreateState(null, state.rules, { firstStarter: swap ? 1 - state.firstStarter : state.firstStarter });
}

function tttHasProgress(state) {
  return state.scores[0] + state.scores[1] > 0 || state.round > 1;
}

function tttCaption(state) {
  const m = tttMatchOf(state.rules.match);
  return m.label + (m.id !== 'single' || state.round > 1 ? ' · Runde ' + state.round : '');
}

export { TTT_LINES, TTT_MAX_MARKS, TTT_GLYPH, TTT_MODES, TTT_MATCHES, tttMatchOf, tttWinLine, tttNormalizeRules, tttFreshRound, tttCreateState, tttVanishing, tttMove, tttNextRound, tttRestart, tttHasProgress, tttCaption };
