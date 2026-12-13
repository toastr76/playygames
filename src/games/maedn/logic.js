/* ---------- Mensch ärgere dich nicht · Brett und Logik (rein funktional, ohne React) ----------
   Das Brett ist ein 11x11-Raster, gezeichnet als SVG mit fester viewBox (1 Feld = 10 Einheiten).
   Der Rundlauf hat 40 Felder und wird im Uhrzeigersinn gelaufen. Es gibt vier Sitze (0 bis 3, im
   Uhrzeigersinn ab links oben). Jeder Sitz hat ein Haus mit 4 Plätzen, ein Startfeld auf dem
   Rundlauf (Feld 10 * Sitz) und ein Zielhaus mit 4 Feldern. Zu zweit sitzen die Spieler
   gegenüber (Sitz 0 und 2), zu dritt auf den Sitzen 0 bis 2.

   Eine Figur wird als Schrittzahl ab ihrem eigenen Startfeld gespeichert:
     -1        im Haus
     0 .. 39   auf dem Rundlauf (0 = eigenes Startfeld, 39 = Feld direkt vor dem Startfeld)
     40 .. 43  im Zielhaus (40 = erstes Zielfeld, 43 = letztes)

   gameState = {
     rules, autoMove,             Auto-Zug: bei genau einem möglichen Zug wird er automatisch gezogen
     seats: [Sitz je Spieler],    in Spielerreihenfolge
     figs: [[4 Positionen]],      je Spieler, gleiche Reihenfolge wie die Spielerliste
     phase: 'roll'                wartet auf den Wurf
          | 'move'                gewürfelt, eine Figur muss gewählt werden
          | 'nomove'              gewürfelt, aber kein Zug möglich (geht nach kurzer Pause weiter)
          | 'moved'               Zug ist ausgeführt, die Animation läuft (geht danach weiter)
          | 'over',               Spielende
     roll: null | 1..6, tries,    tries = Würfe in der aktuellen Wurffolge (für die 3 Versuche)
     again,                       true, wenn der Spieler nach einer 6 erneut würfelt
     moveNo, last,                last = { no, p, fig, from, to, d, capture: null | { p, f } }
     winner: null | Spielerindex
   } */

const LUDO_RING = [
  [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0],
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
  [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10],
  [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5],
];

const LUDO_GOAL = [
  [[1, 5], [2, 5], [3, 5], [4, 5]],
  [[5, 1], [5, 2], [5, 3], [5, 4]],
  [[9, 5], [8, 5], [7, 5], [6, 5]],
  [[5, 9], [5, 8], [5, 7], [5, 6]],
];

const LUDO_HOUSE_CENTER = [[20, 20], [90, 20], [90, 90], [20, 90]];

const LUDO_HOUSE_SPOTS = [[-9, -9], [9, -9], [-9, 9], [9, 9]];

const ludoSeats = (n) => (n <= 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3]);

function ludoPoint(seat, pos, fig) {
  if (pos < 0) {
    const c = LUDO_HOUSE_CENTER[seat];
    const o = LUDO_HOUSE_SPOTS[fig];
    return { x: c[0] + o[0], y: c[1] + o[1] };
  }
  const cell = pos <= 39 ? LUDO_RING[(seat * 10 + pos) % 40] : LUDO_GOAL[seat][pos - 40];
  return { x: cell[0] * 10 + 5, y: cell[1] * 10 + 5 };
}

function ludoCreateState(players, rules) {
  const autoMove = !!(rules && rules.autoMove);
  return {
    rules: { autoMove },
    autoMove,
    seats: ludoSeats(players.length),
    figs: players.map(() => [-1, -1, -1, -1]),
    phase: 'roll',
    roll: null,
    tries: 0,
    again: false,
    moveNo: 0,
    last: null,
    winner: null,
  };
}

const ludoAbs = (state, pi, pos) => (state.seats[pi] * 10 + pos) % 40;

/* Fremde Figur auf einem Rundlauffeld (absoluter Index), sonst null. */
function ludoOccupant(state, abs, exceptPi) {
  for (let p = 0; p < state.figs.length; p++) {
    if (p === exceptPi) continue;
    for (let f = 0; f < 4; f++) {
      const pos = state.figs[p][f];
      if (pos >= 0 && pos <= 39 && ludoAbs(state, p, pos) === abs) return { p, f };
    }
  }
  return null;
}

/* Hat der Spieler eine Figur, die noch ziehen kann (auf dem Rundlauf oder mit freiem Feld dahinter im Zielhaus)? */
function ludoHasActive(figs) {
  return figs.some((pos) => (pos >= 0 && pos <= 39) || (pos >= 40 && pos < 43 && !figs.includes(pos + 1)));
}

/* Drei Versuche gibt es, solange keine Figur im Spiel ist und mindestens eine noch im Haus steht. */
const ludoThreeTries = (figs) => !ludoHasActive(figs) && figs.some((pos) => pos < 0);

function ludoProgress(figs) {
  return {
    goal: figs.filter((pos) => pos >= 40).length,
    board: figs.filter((pos) => pos >= 0 && pos < 40).length,
    house: figs.filter((pos) => pos < 0).length,
  };
}

/* Alle regelkonformen Züge ohne Zwangsregeln. Gleichwertige Hausfiguren werden nur einmal angeboten. */
function ludoRawMoves(state, pi, d) {
  const mine = state.figs[pi];
  const moves = [];
  let houseOffered = false;
  for (let f = 0; f < 4; f++) {
    const from = mine[f];
    let to;
    if (from < 0) {
      if (d !== 6 || houseOffered) continue;
      houseOffered = true;
      to = 0;
    } else {
      to = from + d;
      if (to > 43) continue;
    }
    if (to <= 39) {
      if (mine.some((pos, g) => g !== f && pos === to)) continue;
    } else {
      const lo = Math.max(from + 1, 40);
      if (mine.some((pos, g) => g !== f && pos >= lo && pos <= to)) continue;
    }
    const capture = to <= 39 ? ludoOccupant(state, ludoAbs(state, pi, to), pi) : null;
    moves.push({ fig: f, from, to, capture });
  }
  return moves;
}

/* Zugmöglichkeiten inklusive Startfeld-Zwang. forced: 'exit' | 'start' | null */
function ludoLegalMoves(state, pi, d) {
  const all = ludoRawMoves(state, pi, d);
  const mine = state.figs[pi];
  const inHouse = mine.some((pos) => pos < 0);
  const startBusy = mine.includes(0);
  if (inHouse && d === 6 && !startBusy) {
    const exit = all.filter((m) => m.from < 0);
    if (exit.length) return { moves: exit, forced: 'exit' };
  } else if (inHouse && startBusy) {
    const clear = all.filter((m) => m.from === 0);
    if (clear.length) return { moves: clear, forced: 'start' };
  }
  return { moves: all, forced: null };
}

/* Wurf übernehmen. Danach ist phase 'move' (es gibt Züge) oder 'nomove'. */
function ludoRoll(state, pi, d) {
  const { moves } = ludoLegalMoves(state, pi, d);
  return { ...state, roll: d, tries: state.tries + 1, phase: moves.length ? 'move' : 'nomove', again: false };
}

/* Zug ausführen. Eine Hausfigur steht für alle Hausfiguren. Liefert null, wenn der Zug nicht erlaubt ist. */
function ludoApplyMove(state, pi, fig) {
  if (state.phase !== 'move') return null;
  const { moves } = ludoLegalMoves(state, pi, state.roll);
  let move = moves.find((m) => m.fig === fig);
  if (!move && state.figs[pi][fig] < 0) {
    const exit = moves.find((m) => m.from < 0);
    if (exit) move = { ...exit, fig };
  }
  if (!move) return null;
  const figs = state.figs.map((row) => row.slice());
  figs[pi][move.fig] = move.to;
  if (move.capture) figs[move.capture.p][move.capture.f] = -1;
  const no = state.moveNo + 1;
  return {
    ...state,
    figs,
    phase: 'moved',
    moveNo: no,
    last: { no, p: pi, fig: move.fig, from: move.from, to: move.to, d: state.roll, capture: move.capture },
  };
}

/* Wie es nach 'nomove' oder 'moved' weitergeht.
   Liefert { state, endTurn }: endTurn true heißt, der nächste Spieler ist dran. */
function ludoContinue(state, pi) {
  const fresh = { ...state, phase: 'roll', roll: null, tries: 0, again: false };
  if (state.phase === 'moved') {
    if (state.figs[pi].every((pos) => pos >= 40)) return { state: { ...state, phase: 'over', winner: pi }, endTurn: false };
    if (state.last && state.last.d === 6) return { state: { ...fresh, again: true }, endTurn: false };
    return { state: fresh, endTurn: true };
  }
  if (state.phase === 'nomove') {
    if (state.tries < 3 && ludoThreeTries(state.figs[pi])) return { state: { ...state, phase: 'roll', roll: null }, endTurn: false };
    return { state: fresh, endTurn: true };
  }
  return null;
}

/* Stationen einer Zugbewegung für die Animation (Startpunkt eingeschlossen). */
function ludoPath(seat, fig, from, to) {
  if (from < 0) return [ludoPoint(seat, -1, fig), ludoPoint(seat, 0, fig)];
  const pts = [];
  for (let pos = from; pos <= to; pos++) pts.push(ludoPoint(seat, pos, fig));
  return pts;
}

export { LUDO_RING, LUDO_GOAL, LUDO_HOUSE_CENTER, LUDO_HOUSE_SPOTS, ludoSeats, ludoPoint, ludoCreateState, ludoAbs, ludoOccupant, ludoHasActive, ludoThreeTries, ludoProgress, ludoRawMoves, ludoLegalMoves, ludoRoll, ludoApplyMove, ludoContinue, ludoPath };
