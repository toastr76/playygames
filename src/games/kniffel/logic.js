/* ---------- Kniffel · Logik (rein funktional, ohne React) ----------
   Offenes Spiel ohne Sichtschutz, 2 bis 6 Spieler, 13 Runden. Jeder Spieler trägt pro Runde genau
   ein Feld seines Blocks ein.

   gameState = {
     rules: { bonus },             bonus: Kniffel-Bonus (+100 je weiterem Kniffel) an oder aus
     sheets: [[13 Felder]],        je Spieler (Reihenfolge wie die Spielerliste), null = noch frei
     extras: [Anzahl],             je Spieler: weitere Kniffel nach einer eingetragenen 50 (nur mit Bonus-Regel)
     dice: [5],                    0 = in dieser Runde noch nicht gewürfelt
     held: [5 Wahrheitswerte],     behaltene Würfel
     rolls: 0..3,                  Würfe in der aktuellen Runde
     phase: 'play' | 'over'
   }

   Felder (Index): 0..5 Einser bis Sechser, 6 Dreierpasch, 7 Viererpasch, 8 Full House,
   9 Kleine Straße, 10 Große Straße, 11 Kniffel, 12 Chance. */

const KNIFFEL_CATS = [
  { id: 'ones', label: 'Einser' },
  { id: 'twos', label: 'Zweier' },
  { id: 'threes', label: 'Dreier' },
  { id: 'fours', label: 'Vierer' },
  { id: 'fives', label: 'Fünfer' },
  { id: 'sixes', label: 'Sechser' },
  { id: 'three', label: 'Dreierpasch' },
  { id: 'four', label: 'Viererpasch' },
  { id: 'full', label: 'Full House' },
  { id: 'small', label: 'Kleine Straße' },
  { id: 'large', label: 'Große Straße' },
  { id: 'kniffel', label: 'Kniffel' },
  { id: 'chance', label: 'Chance' },
];

const KNIFFEL_UPPER_COUNT = 6;

const KNIFFEL_BONUS_AT = 63;

const KNIFFEL_BONUS_POINTS = 35;

const KNIFFEL_EXTRA_POINTS = 100;

const KNIFFEL_KNIFFEL_INDEX = 11;

const KNIFFEL_MAX_ROLLS = 3;

/* Punkte, die diese Würfel im Feld ci bringen würden. */
function kniffelScore(ci, dice) {
  if (dice.length !== 5 || dice.some((d) => !(d >= 1 && d <= 6))) return 0;
  const cnt = [0, 0, 0, 0, 0, 0, 0];
  dice.forEach((d) => { cnt[d] += 1; });
  const sum = dice.reduce((a, b) => a + b, 0);
  const faces = cnt.slice(1);
  const maxSame = Math.max(...faces);
  if (ci < KNIFFEL_UPPER_COUNT) return (ci + 1) * cnt[ci + 1];
  switch (KNIFFEL_CATS[ci].id) {
    case 'three': return maxSame >= 3 ? sum : 0;
    case 'four': return maxSame >= 4 ? sum : 0;
    case 'full': return faces.includes(3) && faces.includes(2) ? 25 : 0;
    case 'small': return [1, 2, 3].some((s) => [0, 1, 2, 3].every((k) => cnt[s + k] > 0)) ? 30 : 0;
    case 'large': return [1, 2].some((s) => [0, 1, 2, 3, 4].every((k) => cnt[s + k] > 0)) ? 40 : 0;
    case 'kniffel': return maxSame === 5 ? 50 : 0;
    default: return sum;
  }
}

function kniffelCreateState(players, rules) {
  return {
    rules: { bonus: !!(rules && rules.bonus) },
    sheets: players.map(() => Array(KNIFFEL_CATS.length).fill(null)),
    extras: players.map(() => 0),
    dice: [0, 0, 0, 0, 0],
    held: [false, false, false, false, false],
    rolls: 0,
    phase: 'play',
  };
}

/* Würfeln: values sind die fünf neuen Augenzahlen, behaltene Würfel behalten ihren Wert. */
function kniffelRoll(state, values) {
  if (state.phase !== 'play' || state.rolls >= KNIFFEL_MAX_ROLLS) return null;
  const dice = state.dice.map((d, i) => (state.rolls > 0 && state.held[i] ? d : values[i]));
  return { ...state, dice, rolls: state.rolls + 1 };
}

/* Würfel behalten oder wieder freigeben: nur nach dem 1. und 2. Wurf. */
function kniffelToggleHold(state, i) {
  if (state.phase !== 'play' || state.rolls < 1 || state.rolls >= KNIFFEL_MAX_ROLLS || !(i >= 0 && i < 5)) return null;
  return { ...state, held: state.held.map((h, k) => (k === i ? !h : h)) };
}

/* Feld eintragen (auch mit 0 Punkten, das ist das Streichen). Beendet die Runde des Spielers. */
function kniffelScoreIn(state, pi, ci) {
  if (state.phase !== 'play' || state.rolls < 1) return null;
  if (!(ci >= 0 && ci < KNIFFEL_CATS.length) || state.sheets[pi][ci] !== null) return null;
  const sheets = state.sheets.map((row) => row.slice());
  const extras = state.extras.slice();
  const isKniffel = kniffelScore(KNIFFEL_KNIFFEL_INDEX, state.dice) === 50;
  if (state.rules.bonus && isKniffel && ci !== KNIFFEL_KNIFFEL_INDEX && sheets[pi][KNIFFEL_KNIFFEL_INDEX] === 50) extras[pi] += 1;
  sheets[pi][ci] = kniffelScore(ci, state.dice);
  const over = sheets.every((row) => row.every((v) => v !== null));
  return {
    ...state,
    sheets,
    extras,
    dice: [0, 0, 0, 0, 0],
    held: [false, false, false, false, false],
    rolls: 0,
    phase: over ? 'over' : 'play',
  };
}

function kniffelTotals(state, pi) {
  const row = state.sheets[pi];
  const sum = (list) => list.reduce((a, v) => a + (v === null ? 0 : v), 0);
  const upperRow = row.slice(0, KNIFFEL_UPPER_COUNT);
  const upper = sum(upperRow);
  const bonus = upper >= KNIFFEL_BONUS_AT ? KNIFFEL_BONUS_POINTS : 0;
  const lower = sum(row.slice(KNIFFEL_UPPER_COUNT));
  const extra = state.rules.bonus ? KNIFFEL_EXTRA_POINTS * state.extras[pi] : 0;
  return {
    upper, bonus, lower, extra,
    upperDone: upperRow.every((v) => v !== null),
    filled: row.filter((v) => v !== null).length,
    total: upper + bonus + lower + extra,
  };
}

/* Rangliste: gleiche Punkte teilen sich den Platz (1, 1, 3, ...). */
function kniffelRanking(state) {
  const list = state.sheets.map((_, i) => ({ index: i, ...kniffelTotals(state, i) }));
  list.forEach((a) => { a.place = 1 + list.filter((b) => b.total > a.total).length; });
  return list.slice().sort((a, b) => a.place - b.place || a.index - b.index);
}

export { KNIFFEL_CATS, KNIFFEL_UPPER_COUNT, KNIFFEL_BONUS_AT, KNIFFEL_BONUS_POINTS, KNIFFEL_EXTRA_POINTS, KNIFFEL_KNIFFEL_INDEX, KNIFFEL_MAX_ROLLS, kniffelScore, kniffelCreateState, kniffelRoll, kniffelToggleHold, kniffelScoreIn, kniffelTotals, kniffelRanking };
