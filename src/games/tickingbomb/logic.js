import { clamp } from '../../lib/utils.js';

/* ---------- Ticking Bomb · Daten und Logik (rein funktional, ohne React) ----------
   gameState = {
     rules: { mode, lives },       mode: 'categories' | 'syllables', lives: '1' | '2' | '3'
     startLives,                   Leben zu Beginn (Zahl)
     lives: [Zahl je Sitz],        0 = ausgeschieden
     phase,                        'ready' | 'live' | 'paused' | 'exploded' | 'over'
     round, topic, used,           Runde, Index der Aufgabe im Pool, bereits gespielte Indizes
     current, starter,             Sitz am Zug / Sitz, der die Runde beginnt
     passes,                       Weitergaben in dieser Runde
     fuseLeft, since,              geheime Restzeit in ms zum Zeitpunkt since (Date.now)
     loser, eliminated,            Sitz, den die Bombe getroffen hat / hat er sein letztes Leben verloren
     winner, bombs                 Sitz des Siegers, bisher explodierte Bomben
   }
   Die Restzeit steht nur im Zustand und wird nirgends angezeigt. Alle Funktionen liefern einen neuen Zustand
   und lassen den alten unverändert. now und rng werden hereingereicht, damit Tests sie festlegen können. */

const TB_FUSE_MIN = 15000;

const TB_FUSE_MAX = 45000;

const TB_MIN_RESUME = 1500;

const TB_CATEGORIES = [
  'Automarken', 'Dinge im Bad', 'Pizza-Beläge', 'Obstsorten', 'Gemüsesorten', 'Haustiere',
  'Tiere im Zoo', 'Tiere auf dem Bauernhof', 'Meerestiere', 'Vogelarten', 'Länder in Europa', 'Hauptstädte',
  'Städte in Deutschland', 'Flüsse', 'Berge und Gebirge', 'Sportarten', 'Ballsportarten', 'Musikinstrumente',
  'Berufe', 'Werkzeuge', 'Dinge in der Küche', 'Dinge im Kühlschrank', 'Gewürze und Kräuter', 'Süßigkeiten',
  'Eissorten', 'Getränke', 'Kleidungsstücke', 'Schuhe', 'Möbelstücke', 'Dinge im Wohnzimmer',
  'Dinge im Schlafzimmer', 'Dinge im Büro', 'Dinge im Schulranzen', 'Schulfächer', 'Fahrzeuge', 'Dinge, die fliegen',
  'Dinge im Koffer', 'Dinge am Strand', 'Dinge im Garten', 'Blumen', 'Bäume', 'Farben',
  'Körperteile', 'Dinge im Supermarkt', 'Brotsorten', 'Käsesorten', 'Nudelsorten', 'Fast-Food-Gerichte',
  'Deutsche Gerichte', 'Dinge beim Frühstück', 'Dinge auf dem Weihnachtsmarkt', 'Dinge, die rund sind', 'Dinge, die rot sind', 'Dinge, die man sammelt',
  'Dinge im Auto', 'Dinge im Krankenhaus', 'Dinge im Zirkus', 'Dinge auf einer Party', 'Dinge im Wald', 'Märchenfiguren',
  'Superhelden', 'Zeichentrickfiguren', 'Brettspiele', 'Kartenspiele', 'Videospiele', 'Apps auf dem Handy',
  'Dinge, die man abschließt', 'Dinge mit Rädern', 'Dinge, die man werfen kann', 'Dinge, die klingeln', 'Dinge im Schwimmbad', 'Dinge im Hotel',
  'Dinge auf dem Spielplatz', 'Wintersportarten', 'Dinge im Winter', 'Dinge im Sommer', 'Planeten und Sterne', 'Dinge im Weltraum',
  'Wetterphänomene', 'Dinge im Keller', 'Dinge in der Handtasche', 'Dinge in der Schublade', 'Nüsse und Samen', 'Salatzutaten',
  'Backzutaten', 'Dinge in der Apotheke', 'Dinge beim Camping', 'Edelsteine und Metalle',
];

/* [Art, Teil]: starts = beginnt mit, contains = enthält, ends = endet auf */
const TB_SYLLABLES = [
  ['contains', 'SCH'], ['contains', 'CH'], ['contains', 'ST'], ['contains', 'EI'], ['contains', 'AU'], ['contains', 'EU'],
  ['contains', 'ÄU'], ['contains', 'PF'], ['contains', 'ZW'], ['contains', 'TR'], ['contains', 'GR'], ['contains', 'KN'],
  ['contains', 'LL'], ['contains', 'SS'], ['contains', 'NN'], ['contains', 'TT'], ['contains', 'ER'], ['contains', 'EN'],
  ['starts', 'K'], ['starts', 'S'], ['starts', 'B'], ['starts', 'M'], ['starts', 'A'], ['starts', 'T'],
  ['starts', 'P'], ['starts', 'W'], ['starts', 'H'], ['starts', 'R'], ['starts', 'F'], ['starts', 'G'],
  ['starts', 'L'], ['starts', 'D'], ['starts', 'GE'], ['starts', 'VER'], ['starts', 'UN'], ['starts', 'BE'],
  ['ends', 'EN'], ['ends', 'ER'], ['ends', 'E'], ['ends', 'UNG'], ['ends', 'LICH'], ['ends', 'T'],
  ['ends', 'EL'], ['ends', 'IG'], ['ends', 'KEIT'], ['ends', 'CHEN'],
];

const TB_SYL_LABEL = { starts: 'Das Wort beginnt mit', contains: 'Das Wort enthält', ends: 'Das Wort endet auf' };

const TB_MODES = [
  { id: 'categories', label: 'Kategorien', description: 'Du bekommst ein Thema, zum Beispiel „Automarken“. Nenne etwas, das dazu passt, und gib die Bombe weiter.' },
  { id: 'syllables', label: 'Buchstaben/Silben', description: 'Du bekommst eine Vorgabe, zum Beispiel „enthält SCH“. Nenne ein Wort dazu und gib die Bombe weiter.' },
];

const TB_LIVES = [
  { id: '1', label: '1 Leben', description: 'Jede Explosion scheidet aus. Wer übrig bleibt, gewinnt.' },
  { id: '2', label: '2 Leben', description: 'Jeder Spieler darf zweimal in die Luft fliegen.' },
  { id: '3', label: '3 Leben', description: 'Jeder Spieler darf dreimal in die Luft fliegen.' },
];

const tbPool = (mode) => (mode === 'syllables' ? TB_SYLLABLES : TB_CATEGORIES);

function tbNormalizeRules(rules) {
  const mode = rules && rules.mode === 'syllables' ? 'syllables' : 'categories';
  const lives = rules && TB_LIVES.some((l) => l.id === String(rules.lives)) ? String(rules.lives) : '3';
  return { mode, lives };
}

/* Geheime Laufzeit der Bombe: gleichmäßig zufällig zwischen 15 und 45 Sekunden. */
function tbFuseMs(rng) {
  const r = typeof rng === 'function' ? rng() : Math.random();
  return TB_FUSE_MIN + Math.floor(clamp(r, 0, 0.999999999) * (TB_FUSE_MAX - TB_FUSE_MIN + 1));
}

/* Wählt eine noch nicht gespielte Aufgabe. Ist der Pool leer gespielt, beginnt er von vorn, ohne die letzte zu wiederholen. */
function tbPickTopic(mode, used, rng, avoid) {
  const size = tbPool(mode).length;
  const r = typeof rng === 'function' ? rng : Math.random;
  let taken = used.filter((i) => i >= 0 && i < size);
  let free = [];
  for (let i = 0; i < size; i++) if (taken.indexOf(i) < 0) free.push(i);
  if (free.length === 0) {
    taken = [];
    for (let i = 0; i < size; i++) if (i !== avoid) free.push(i);
  }
  const topic = free[Math.floor(clamp(r(), 0, 0.999999999) * free.length)];
  return { topic, used: taken.concat(topic) };
}

function tbAlive(state) {
  const out = [];
  state.lives.forEach((n, i) => { if (n > 0) out.push(i); });
  return out;
}

/* Nächster lebender Sitz nach from (bei nur einem Lebenden: derselbe). */
function tbNextAlive(state, from) {
  const n = state.lives.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (state.lives[i] > 0) return i;
  }
  return from;
}

function tbCreateState(players, rules, opts) {
  const o = opts || {};
  const rng = o.rng || Math.random;
  const r = tbNormalizeRules(rules);
  const n = players.length;
  const startLives = Number(r.lives);
  const starter = Math.floor(clamp(rng(), 0, 0.999999999) * n);
  const picked = tbPickTopic(r.mode, [], rng, -1);
  return {
    rules: r,
    startLives,
    lives: players.map(() => startLives),
    phase: 'ready',
    round: 1,
    topic: picked.topic,
    used: picked.used,
    current: starter,
    starter,
    passes: 0,
    fuseLeft: 0,
    since: 0,
    loser: null,
    eliminated: false,
    winner: null,
    bombs: 0,
  };
}

/* Restzeit der Bombe in ms. Nur während 'live' läuft sie ab. */
function tbRemaining(state, now) {
  if (state.phase !== 'live') return state.fuseLeft;
  return Math.max(0, state.fuseLeft - (now - state.since));
}

/* Zündet die Bombe: ab jetzt läuft die geheime Zeit. */
function tbIgnite(state, rng, now) {
  if (!state || state.phase !== 'ready') return null;
  return { ...state, phase: 'live', fuseLeft: tbFuseMs(rng), since: now, passes: 0 };
}

/* Gibt die Bombe an den nächsten lebenden Spieler. Ist die Zeit schon abgelaufen, explodiert sie stattdessen. */
function tbPass(state, now) {
  if (!state || state.phase !== 'live') return null;
  const left = tbRemaining(state, now);
  if (left <= 0) return tbExplode(state, now);
  return { ...state, current: tbNextAlive(state, state.current), passes: state.passes + 1, fuseLeft: left, since: now };
}

/* Die Bombe explodiert beim angezeigten Spieler: ein Leben weniger, bei 0 scheidet er aus. */
function tbExplode(state, now) {
  if (!state || state.phase !== 'live') return null;
  const lives = state.lives.slice();
  lives[state.current] -= 1;
  const base = { ...state, lives, loser: state.current, eliminated: lives[state.current] === 0, fuseLeft: 0, since: now, bombs: state.bombs + 1 };
  const alive = lives.filter((n) => n > 0);
  if (alive.length <= 1) return { ...base, phase: 'over', winner: lives.findIndex((n) => n > 0) };
  return { ...base, phase: 'exploded' };
}

function tbPause(state, now) {
  if (!state || state.phase !== 'live') return null;
  return { ...state, phase: 'paused', fuseLeft: tbRemaining(state, now), since: now };
}

function tbResume(state, now) {
  if (!state || state.phase !== 'paused') return null;
  return { ...state, phase: 'live', fuseLeft: Math.max(TB_MIN_RESUME, state.fuseLeft), since: now };
}

/* Beim Wiederöffnen einer gespeicherten Sitzung: die Zeit, in der die App zu war, zählt nicht. */
function tbRecover(state) {
  if (!state || state.phase !== 'live') return null;
  return { ...state, phase: 'paused' };
}

/* Neue Runde nach einer Explosion: neue Aufgabe, der Getroffene beginnt (oder der Nächste, wenn er ausgeschieden ist). */
function tbNextRound(state, rng, now) {
  if (!state || state.phase !== 'exploded') return null;
  const picked = tbPickTopic(state.rules.mode, state.used, rng, state.topic);
  const starter = state.lives[state.loser] > 0 ? state.loser : tbNextAlive(state, state.loser);
  return {
    ...state, phase: 'ready', round: state.round + 1, topic: picked.topic, used: picked.used,
    current: starter, starter, passes: 0, fuseLeft: 0, since: now, loser: null, eliminated: false,
  };
}

function tbHasProgress(state) {
  return state.round > 1 || state.bombs > 0 || state.phase === 'live' || state.phase === 'paused';
}

function tbTopicView(state) {
  if (state.rules.mode === 'syllables') {
    const [kind, part] = TB_SYLLABLES[state.topic];
    return { kind, label: TB_SYL_LABEL[kind], text: part };
  }
  return { kind: 'category', label: 'Kategorie', text: TB_CATEGORIES[state.topic] };
}

function tbCaption(state) {
  return 'Runde ' + state.round + ' · ' + (state.rules.mode === 'syllables' ? 'Buchstaben/Silben' : 'Kategorien');
}

export { TB_FUSE_MIN, TB_FUSE_MAX, TB_MIN_RESUME, TB_CATEGORIES, TB_SYLLABLES, TB_SYL_LABEL, TB_MODES, TB_LIVES, tbPool, tbNormalizeRules, tbFuseMs, tbPickTopic, tbAlive, tbNextAlive, tbCreateState, tbRemaining, tbIgnite, tbPass, tbExplode, tbPause, tbResume, tbRecover, tbNextRound, tbHasProgress, tbTopicView, tbCaption };
