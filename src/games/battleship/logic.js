import { clamp } from '../../lib/utils.js';

/* ---------- Schiffe versenken · Daten und Logik (rein funktional, ohne React) ----------
   gameState = {
     rules: { again },              again: bei Treffer nochmal schießen
     phase,                         'placement' | 'battle' | 'over'
     placing,                       Sitz (0 oder 1), der gerade seine Flotte aufstellt
     fleets: [[ship], [ship]],      Flotte je Sitz, ship = { id, r, c, dir: 'h' | 'v' } (r, c = erstes Feld)
     shots: [[shot], [shot]],       Schüsse, die der Sitz abgegeben hat: { r, c, hit, shipId }
     turn,                          Sitz, der gerade schießt
     turnDone,                      Zug ist vorbei (Fehlschuss oder Regel aus): es fehlt nur noch die Übergabe
     winner,                        null oder Sitz des Gewinners
     last                           letzter Schuss: { by, r, c, res: 'miss' | 'hit' | 'sunk', shipId, shipName }
   }
   Die Flotten stehen nur im Zustand. Der Bildschirm zeigt die Flotte des Gegners nie, bis jemand gewonnen hat.
   Alle Funktionen liefern einen neuen Zustand und lassen den alten unverändert. */

const BS_SIZE = 8;

const BS_SHIPS = [
  { id: 'schlacht', name: 'Schlachtschiff', len: 4 },
  { id: 'kreuzer1', name: 'Kreuzer', len: 3 },
  { id: 'kreuzer2', name: 'Kreuzer', len: 3 },
  { id: 'zerst1', name: 'Zerstörer', len: 2 },
  { id: 'zerst2', name: 'Zerstörer', len: 2 },
];

const BS_TOTAL = BS_SHIPS.reduce((n, s) => n + s.len, 0);

const BS_COLS = 'ABCDEFGH';

const bsDef = (id) => BS_SHIPS.find((s) => s.id === id) || null;

const bsKey = (r, c) => r * BS_SIZE + c;

const bsInside = (r, c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < BS_SIZE && c >= 0 && c < BS_SIZE;

const bsLabel = (r, c) => BS_COLS[c] + (r + 1);

function bsInt(rng, n) {
  const x = typeof rng === 'function' ? rng() : Math.random();
  return Math.floor(clamp(x, 0, 0.999999999) * n);
}

function bsCells(ship) {
  const def = bsDef(ship.id);
  const out = [];
  for (let i = 0; i < def.len; i++) out.push(ship.dir === 'h' ? [ship.r, ship.c + i] : [ship.r + i, ship.c]);
  return out;
}

function bsOccupied(fleet, exceptId) {
  const map = new Map();
  fleet.forEach((s) => { if (s.id !== exceptId) bsCells(s).forEach(([r, c]) => map.set(bsKey(r, c), s.id)); });
  return map;
}

/* Prüft eine Position. cells enthält bei "edge" nur die Felder im Raster, damit sie rot blinken können. */
function bsCheck(fleet, id, r, c, dir) {
  const def = bsDef(id);
  if (!def || (dir !== 'h' && dir !== 'v') || !Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid', cells: [] };
  const all = [];
  for (let i = 0; i < def.len; i++) all.push(dir === 'h' ? [r, c + i] : [r + i, c]);
  const inside = all.filter(([rr, cc]) => bsInside(rr, cc));
  if (inside.length !== all.length) return { ok: false, reason: 'edge', cells: inside };
  const occ = bsOccupied(fleet, id);
  if (all.some(([rr, cc]) => occ.has(bsKey(rr, cc)))) return { ok: false, reason: 'overlap', cells: all };
  return { ok: true, reason: null, cells: all };
}

function bsPlace(fleet, id, r, c, dir) {
  if (!bsCheck(fleet, id, r, c, dir).ok) return null;
  return fleet.filter((s) => s.id !== id).concat({ id, r, c, dir });
}

const bsRemove = (fleet, id) => fleet.filter((s) => s.id !== id);

/* Alle 5 Schiffe genau einmal, im Raster, ohne Überlappung. */
function bsFleetComplete(fleet) {
  if (!Array.isArray(fleet) || fleet.length !== BS_SHIPS.length) return false;
  let built = [];
  for (const def of BS_SHIPS) {
    const s = fleet.filter((x) => x && x.id === def.id);
    if (s.length !== 1) return false;
    const next = bsPlace(built, def.id, s[0].r, s[0].c, s[0].dir);
    if (!next) return false;
    built = next;
  }
  return true;
}

/* Setzt alle Schiffe zufällig, ohne Überlappung (Schiffe dürfen sich berühren). */
function bsRandomFleet(rng) {
  for (let attempt = 0; attempt < 300; attempt++) {
    let fleet = [];
    let ok = true;
    for (const def of BS_SHIPS) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const dir = bsInt(rng, 2) === 0 ? 'h' : 'v';
        const r = bsInt(rng, dir === 'v' ? BS_SIZE - def.len + 1 : BS_SIZE);
        const c = bsInt(rng, dir === 'h' ? BS_SIZE - def.len + 1 : BS_SIZE);
        const next = bsPlace(fleet, def.id, r, c, dir);
        if (next) { fleet = next; placed = true; }
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return fleet;
  }
  return BS_SHIPS.map((def, i) => ({ id: def.id, r: i, c: 0, dir: 'h' }));
}

function bsNormalizeRules(rules) {
  const r = rules || {};
  return { again: typeof r.again === 'boolean' ? r.again : true };
}

function bsCreateState(players, rules) {
  return {
    rules: bsNormalizeRules(rules),
    phase: 'placement',
    placing: 0,
    fleets: [[], []],
    shots: [[], []],
    turn: 0,
    turnDone: false,
    winner: null,
    last: null,
  };
}

/* Setzt die Flotte des Sitzes `placing` und gibt weiter: erst Sitz 1, dann beginnt die Schlacht. */
function bsSetFleet(state, seat, fleet) {
  if (!state || state.phase !== 'placement' || seat !== state.placing) return null;
  return { ...state, fleets: state.fleets.map((f, i) => (i === seat ? fleet : f)) };
}

function bsFinishPlacement(state, rng) {
  if (!state || state.phase !== 'placement' || !bsFleetComplete(state.fleets[state.placing])) return null;
  if (state.placing === 0) return { ...state, placing: 1 };
  return { ...state, phase: 'battle', turn: bsInt(rng, 2), turnDone: false };
}

/* Online: Beide stellen gleichzeitig auf dem eigenen Handy auf. Die Flotte wird erst mit „Bereit“ eingereicht
   (und hier vollständig geprüft). Sind beide bereit, beginnt die Schlacht. */
function bsSubmitFleet(state, seat, fleet, rng) {
  if (!state || state.phase !== 'placement' || (seat !== 0 && seat !== 1) || !bsFleetComplete(fleet)) return null;
  const ready = Array.isArray(state.ready) ? state.ready.slice() : [false, false];
  if (ready[seat]) return null;
  ready[seat] = true;
  const clean = fleet.map((s) => ({ id: s.id, r: s.r, c: s.c, dir: s.dir }));
  const next = { ...state, fleets: state.fleets.map((f, i) => (i === seat ? clean : f)), ready };
  return ready[0] && ready[1] ? { ...next, phase: 'battle', turn: bsInt(rng, 2), turnDone: false } : next;
}

function bsShotMap(shots) {
  const map = new Map();
  shots.forEach((s) => map.set(bsKey(s.r, s.c), s));
  return map;
}

/* Versenkte Schiffe der Flotte `fleet` durch die Schüsse `shots`. */
function bsSunkShips(fleet, shots) {
  const map = bsShotMap(shots);
  return fleet.filter((s) => bsCells(s).every(([r, c]) => map.has(bsKey(r, c))));
}

const bsAfloat = (fleet, shots) => BS_SHIPS.length - bsSunkShips(fleet, shots).length;

/* Ein Schuss des aktuellen Spielers. null bei ungültigem Feld, doppeltem Schuss oder falscher Phase. */
function bsFire(state, r, c) {
  if (!state || state.phase !== 'battle' || state.turnDone || !bsInside(r, c)) return null;
  const me = state.turn;
  const foe = 1 - me;
  if (state.shots[me].some((s) => s.r === r && s.c === c)) return null;
  const ship = state.fleets[foe].find((s) => bsCells(s).some(([rr, cc]) => rr === r && cc === c)) || null;
  const shot = { r, c, hit: !!ship, shipId: ship ? ship.id : null };
  const shots = state.shots.map((list, i) => (i === me ? list.concat(shot) : list));
  const sunk = ship ? bsCells(ship).every(([rr, cc]) => shots[me].some((s) => s.r === rr && s.c === cc)) : false;
  const res = !ship ? 'miss' : sunk ? 'sunk' : 'hit';
  const last = { by: me, r, c, res, shipId: ship ? ship.id : null, shipName: ship ? bsDef(ship.id).name : null };
  const won = bsAfloat(state.fleets[foe], shots[me]) === 0;
  if (won) return { ...state, shots, last, phase: 'over', winner: me, turnDone: false };
  const turnDone = res === 'miss' || !state.rules.again;
  return { ...state, shots, last, turnDone };
}

function bsEndTurn(state) {
  if (!state || state.phase !== 'battle' || !state.turnDone) return null;
  return { ...state, turn: 1 - state.turn, turnDone: false };
}

const bsShotCount = (state) => state.shots[0].length + state.shots[1].length;

function bsHasProgress(state) {
  return state.phase !== 'placement' || state.placing > 0 || state.fleets[0].length > 0;
}

function bsResultText(last, again, turnDone) {
  if (!last) return '';
  if (last.res === 'miss') return 'Wasser. Kein Treffer.';
  const extra = again && !turnDone ? ' Schieß nochmal!' : '';
  if (last.res === 'sunk') return last.shipName + ' versenkt!' + extra;
  return 'Treffer!' + extra;
}

/* Rasteransicht: 64 Felder mit Zustand 'water' | 'miss' | 'ship' | 'hit' | 'sunk' und Rändern um sichtbare Schiffe.
   reveal: eigene Flotte (alle Schiffe sichtbar). Sonst Radar: nur versenkte Schiffe zeigen ihre Umrisse. */
function bsBoardCells(fleet, shots, reveal) {
  const shotMap = bsShotMap(shots);
  const shipAt = new Map();
  fleet.forEach((s) => bsCells(s).forEach(([r, c]) => shipAt.set(bsKey(r, c), s.id)));
  const sunk = new Set(bsSunkShips(fleet, shots).map((s) => s.id));
  const seen = (id) => reveal || sunk.has(id);
  const cells = [];
  for (let r = 0; r < BS_SIZE; r++) {
    for (let c = 0; c < BS_SIZE; c++) {
      const key = bsKey(r, c);
      const shot = shotMap.get(key);
      const id = shipAt.get(key);
      let state = 'water';
      let edges = null;
      if (id && seen(id)) {
        state = sunk.has(id) ? 'sunk' : shot ? 'hit' : 'ship';
        const same = (rr, cc) => bsInside(rr, cc) && shipAt.get(bsKey(rr, cc)) === id;
        edges = { t: !same(r - 1, c), r: !same(r, c + 1), b: !same(r + 1, c), l: !same(r, c - 1) };
      } else if (shot) {
        state = shot.hit ? 'hit' : 'miss';
      }
      cells.push({ r, c, key, state, edges, shipId: id && seen(id) ? id : null });
    }
  }
  return cells;
}

export { bsSubmitFleet, BS_SIZE, BS_SHIPS, BS_TOTAL, BS_COLS, bsDef, bsKey, bsInside, bsLabel, bsInt, bsCells, bsOccupied, bsCheck, bsPlace, bsRemove, bsFleetComplete, bsRandomFleet, bsNormalizeRules, bsCreateState, bsSetFleet, bsFinishPlacement, bsShotMap, bsSunkShips, bsAfloat, bsFire, bsEndTurn, bsShotCount, bsHasProgress, bsResultText, bsBoardCells };
