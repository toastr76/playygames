import { clamp } from '../../lib/utils.js';

/* ---------- Impostor · Daten und Logik (rein funktional, ohne React) ----------
   gameState = {
     rules: { impostors, showCategory, timer },   '1' | '2', Wahrheitswert, 'off' | '2' | '3' | '5' (Minuten)
     category, word,               geheime Kategorie und geheimes Wort (Texte)
     impostors: [Sitze],           Sitze der Impostoren, aufsteigend
     phase,                        'roles' | 'discussion' | 'voting' | 'reveal' | 'over'
     roleIndex,                    Sitz, der gerade seine Rolle sieht (nur in 'roles')
     starter, round,               Startspieler der Diskussion, Diskussionsrunde
     out: [Sitze],                 rausgewählte Spieler
     voted,                        zuletzt rausgewählter Sitz oder null
     winnerSide, reason,           null | 'citizens' | 'impostors', null | 'caught' | 'innocent' | 'guessed'
     timer: { total, left, since, running, resume }   Diskussionstimer in ms, running: läuft gerade
   }
   Die Rollen stehen nur im Zustand und werden erst nach dem Halten-zum-Aufdecken angezeigt.
   Alle Funktionen liefern einen neuen Zustand und lassen den alten unverändert. */

const IMP_CATEGORIES = [
  { id: 'places', name: 'Orte', words: ['Strand', 'Bahnhof', 'Flughafen', 'Schwimmbad', 'Zoo', 'Kino', 'Bibliothek', 'Supermarkt', 'Krankenhaus', 'Schule', 'Kirche', 'Museum', 'Freizeitpark', 'Campingplatz', 'Fußballstadion', 'Friseursalon', 'Bäckerei', 'Tankstelle', 'Zirkus', 'Hotel'] },
  { id: 'food', name: 'Essen & Trinken', words: ['Pizza', 'Spaghetti', 'Schokolade', 'Kaffee', 'Döner', 'Currywurst', 'Sushi', 'Pfannkuchen', 'Erdbeereis', 'Brezel', 'Popcorn', 'Apfelstrudel', 'Lasagne', 'Müsli', 'Pommes', 'Gulasch', 'Tee', 'Limonade', 'Käsekuchen', 'Burger'] },
  { id: 'daily', name: 'Alltag', words: ['Zahnbürste', 'Regenschirm', 'Wecker', 'Schlüssel', 'Handy', 'Kühlschrank', 'Staubsauger', 'Duschvorhang', 'Fernbedienung', 'Brille', 'Rucksack', 'Kerze', 'Spiegel', 'Taschenlampe', 'Waschmaschine', 'Kopfkissen', 'Sonnencreme', 'Geldbeutel', 'Heizung', 'Toaster'] },
  { id: 'leisure', name: 'Freizeit', words: ['Karaoke', 'Lagerfeuer', 'Wandern', 'Angeln', 'Yoga', 'Bowling', 'Schach', 'Skateboard', 'Picknick', 'Grillabend', 'Escape Room', 'Konzert', 'Tanzen', 'Fotografieren', 'Puzzle', 'Gärtnern', 'Segeln', 'Klettern', 'Kegeln', 'Brettspielabend'] },
  { id: 'jobs', name: 'Berufe', words: ['Zahnarzt', 'Pilot', 'Bäcker', 'Feuerwehrmann', 'Lehrer', 'Polizist', 'Friseur', 'Koch', 'Mechaniker', 'Tierarzt', 'Gärtner', 'Busfahrer', 'Journalist', 'Architekt', 'Schornsteinfeger', 'Kellner', 'Elektriker', 'Astronaut', 'Detektiv', 'Zauberer'] },
  { id: 'animals', name: 'Tiere', words: ['Pinguin', 'Giraffe', 'Elefant', 'Känguru', 'Eichhörnchen', 'Krokodil', 'Delfin', 'Faultier', 'Papagei', 'Igel', 'Flamingo', 'Schmetterling', 'Nilpferd', 'Eule', 'Hamster', 'Oktopus', 'Waschbär', 'Biber', 'Chamäleon', 'Seepferdchen'] },
];

const IMP_WORD_COUNT = IMP_CATEGORIES.reduce((n, c) => n + c.words.length, 0);

const IMP_COUNTS = [
  { id: '1', label: '1 Impostor', description: 'Ein Spieler kennt das Wort nicht und blufft.' },
  { id: '2', label: '2 Impostoren', description: 'Zwei Spieler kennen das Wort nicht. Erst wenn beide enttarnt sind, gewinnen die anderen.', minPlayers: 5 },
];

const IMP_TIMERS = [
  { id: 'off', label: 'Aus', description: 'Die Diskussion läuft ohne Zeitlimit.' },
  { id: '2', label: '2 Min.', description: 'Die Diskussion hat einen Timer von 2 Minuten, den ihr anhalten könnt.' },
  { id: '3', label: '3 Min.', description: 'Die Diskussion hat einen Timer von 3 Minuten, den ihr anhalten könnt.' },
  { id: '5', label: '5 Min.', description: 'Die Diskussion hat einen Timer von 5 Minuten, den ihr anhalten könnt.' },
];

function impNormalizeRules(rules, n) {
  const r = rules || {};
  const two = String(r.impostors) === '2' && n >= 5;
  return {
    impostors: two ? '2' : '1',
    showCategory: typeof r.showCategory === 'boolean' ? r.showCategory : true,
    timer: IMP_TIMERS.some((t) => t.id === String(r.timer)) ? String(r.timer) : '3',
  };
}

const impTimerMs = (timer) => (timer === 'off' ? 0 : Number(timer) * 60000);

function impPickInt(rng, n) {
  const r = typeof rng === 'function' ? rng() : Math.random();
  return Math.floor(clamp(r, 0, 0.999999999) * n);
}

function impAlive(state, n) {
  const out = [];
  for (let i = 0; i < n; i++) if (state.out.indexOf(i) < 0) out.push(i);
  return out;
}

/* Wählt Kategorie und Wort, ohne das zuletzt gespielte Wort zu wiederholen. */
function impPickWord(rng, avoidWord) {
  const all = [];
  IMP_CATEGORIES.forEach((c) => c.words.forEach((w) => { if (w !== avoidWord) all.push({ category: c.name, word: w }); }));
  return all[impPickInt(rng, all.length)];
}

function impCreateState(players, rules, opts) {
  const o = opts || {};
  const rng = o.rng || Math.random;
  const n = players.length;
  const r = impNormalizeRules(rules, n);
  const k = Number(r.impostors);
  const pick = impPickWord(rng, o.avoidWord);
  const seats = Array.from({ length: n }, (_, i) => i);
  const chosen = [];
  while (chosen.length < k) chosen.push(seats.splice(impPickInt(rng, seats.length), 1)[0]);
  const total = impTimerMs(r.timer);
  return {
    rules: r,
    category: pick.category,
    word: pick.word,
    impostors: chosen.sort((a, b) => a - b),
    phase: 'roles',
    roleIndex: 0,
    starter: impPickInt(rng, n),
    round: 1,
    out: [],
    voted: null,
    winnerSide: null,
    reason: null,
    timer: { total, left: total, since: 0, running: false, resume: false },
  };
}

const impIsImpostor = (state, seat) => state.impostors.indexOf(seat) >= 0;

/* Nach "Verstanden": der nächste Spieler sieht seine Rolle, nach dem letzten beginnt die Diskussion. */
function impNextRole(state, n, now) {
  if (!state || state.phase !== 'roles') return null;
  if (state.roleIndex + 1 < n) return { ...state, roleIndex: state.roleIndex + 1 };
  return impStartDiscussion(state, now);
}

function impStartDiscussion(state, now) {
  const total = state.timer.total;
  return { ...state, phase: 'discussion', timer: { total, left: total, since: now, running: total > 0, resume: false } };
}

/* Online: Alle sehen ihre Rolle gleichzeitig auf dem eigenen Handy. seen = Sitze, die „Verstanden“ getippt haben.
   Sind alle durch, beginnt die Diskussion. Liefert null, wenn sich nichts ändert. */
function impMarkSeen(state, seat, n, now) {
  if (!state || state.phase !== 'roles' || !Number.isInteger(seat) || seat < 0 || seat >= n) return null;
  const seen = Array.isArray(state.seen) ? state.seen : [];
  if (seen.indexOf(seat) >= 0) return null;
  const next = { ...state, seen: seen.concat(seat).sort((a, b) => a - b) };
  return next.seen.length >= n ? impStartDiscussion(next, now) : next;
}

function impTimerLeft(state, now) {
  const t = state.timer;
  if (!t.running) return t.left;
  return Math.max(0, t.left - (now - t.since));
}

/* Timer anhalten oder fortsetzen. */
function impTimerToggle(state, now) {
  if (!state || state.phase !== 'discussion' || state.timer.total === 0) return null;
  const t = state.timer;
  if (t.running) return { ...state, timer: { ...t, left: impTimerLeft(state, now), since: now, running: false } };
  if (t.left <= 0) return null;
  return { ...state, timer: { ...t, since: now, running: true } };
}

/* Zeit ist abgelaufen: Timer bleibt auf 0 stehen. */
function impTimerExpire(state, now) {
  if (!state || state.timer.total === 0 || !state.timer.running || impTimerLeft(state, now) > 0) return null;
  return { ...state, timer: { ...state.timer, left: 0, since: now, running: false } };
}

function impStartVote(state, now) {
  if (!state || state.phase !== 'discussion') return null;
  const t = state.timer;
  const timer = t.running ? { ...t, left: impTimerLeft(state, now), since: now, running: false, resume: true } : { ...t, resume: false };
  return { ...state, phase: 'voting', timer };
}

function impBackToDiscussion(state, now) {
  if (!state || state.phase !== 'voting') return null;
  const t = state.timer;
  const timer = t.resume && t.left > 0 ? { ...t, since: now, running: true, resume: false } : { ...t, resume: false };
  return { ...state, phase: 'discussion', timer };
}

/* Die Gruppe wählt einen Spieler raus. Unschuldiger raus: Impostoren gewinnen. Alle Impostoren raus: die anderen gewinnen. */
function impVote(state, seat, n, now) {
  if (!state || state.phase !== 'voting') return null;
  if (!Number.isInteger(seat) || seat < 0 || seat >= n || state.out.indexOf(seat) >= 0) return null;
  const out = state.out.concat(seat).sort((a, b) => a - b);
  const base = { ...state, out, voted: seat, timer: { ...state.timer, running: false, resume: false } };
  if (!impIsImpostor(state, seat)) return { ...base, phase: 'over', winnerSide: 'impostors', reason: 'innocent' };
  if (state.impostors.every((s) => out.indexOf(s) >= 0)) return { ...base, phase: 'over', winnerSide: 'citizens', reason: 'caught' };
  return { ...base, phase: 'reveal' };
}

/* Der Impostor hat das Wort erraten: er gewinnt sofort. */
function impGuess(state) {
  if (!state || state.phase !== 'discussion') return null;
  return { ...state, phase: 'over', winnerSide: 'impostors', reason: 'guessed', voted: null, timer: { ...state.timer, running: false, resume: false } };
}

/* Nach dem Enttarnen des ersten von zwei Impostoren geht es mit den übrigen Spielern weiter. */
function impContinue(state, n, rng, now) {
  if (!state || state.phase !== 'reveal') return null;
  const alive = impAlive(state, n);
  const total = state.timer.total;
  return {
    ...state, phase: 'discussion', round: state.round + 1, voted: null,
    starter: alive[impPickInt(rng, alive.length)],
    timer: { total, left: total, since: now, running: total > 0, resume: false },
  };
}

/* Sitze der Gewinner: bei Sieg der Impostoren alle Impostoren, sonst alle anderen Spieler. */
function impWinnerSeats(state, n) {
  if (!state || state.phase !== 'over') return [];
  if (state.winnerSide === 'impostors') return state.impostors.slice();
  const seats = [];
  for (let i = 0; i < n; i++) if (!impIsImpostor(state, i)) seats.push(i);
  return seats;
}

function impHasProgress(state) {
  return state.phase !== 'roles' || state.roleIndex > 0;
}

function impOutcome(state, players) {
  const name = (seat) => players[seat].name;
  const imps = state.impostors.map(name).join(' und ');
  if (state.reason === 'guessed') return { title: 'Der Impostor gewinnt!', sub: imps + ' hat das Wort erraten.', good: false };
  if (state.reason === 'innocent') return { title: 'Der Impostor gewinnt!', sub: name(state.voted) + ' war unschuldig. ' + imps + (state.impostors.length > 1 ? ' haben' : ' hat') + ' euch getäuscht.', good: false };
  return { title: 'Die Gruppe gewinnt!', sub: state.impostors.length > 1 ? 'Beide Impostoren sind enttarnt: ' + imps + '.' : imps + ' wurde enttarnt.', good: true };
}

export { impMarkSeen, IMP_CATEGORIES, IMP_WORD_COUNT, IMP_COUNTS, IMP_TIMERS, impNormalizeRules, impTimerMs, impPickInt, impAlive, impPickWord, impCreateState, impIsImpostor, impNextRole, impStartDiscussion, impTimerLeft, impTimerToggle, impTimerExpire, impStartVote, impBackToDiscussion, impVote, impGuess, impContinue, impWinnerSeats, impHasProgress, impOutcome };
