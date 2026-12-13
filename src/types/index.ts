/* =====================================================================
   Gemeinsame Datenstrukturen der Pass & Play Spielebox.

   Der Code ist (noch) JavaScript. Die Typen hier dokumentieren die Verträge zwischen Store, Host und
   Spielen und werden per JSDoc eingebunden, z. B.:
     /** @param {import('../types').Session} session *\/
   Alle Zustände (Session, gameState) sind reine JSON-Daten: Sie werden in localStorage gespeichert
   und können später unverändert über Supabase Realtime verschickt werden.
   ===================================================================== */

/* ---------- Spieler, Profile, Statistik ---------- */

export type ColorId = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange' | 'teal' | 'pink';
export type AvatarId =
  | 'cat' | 'dog' | 'rabbit' | 'fish' | 'bird' | 'squirrel'
  | 'turtle' | 'ghost' | 'bot' | 'rocket' | 'crown' | 'flame';

/** Spieler in einer Runde. Profil-Spieler tragen die id ihres Profils (pr_…), Gäste eine eigene (p_…). */
export interface Player {
  id: string;
  name: string;
  colorId: ColorId;
  avatarId: AvatarId;
}

/** Gespeichertes Profil. Achtung: Felder heißen color/avatar (nicht colorId/avatarId). */
export interface Profile {
  id: string;
  name: string;
  color: ColorId;
  avatar: AvatarId;
}

export interface GameStatEntry {
  wins: number;
  gamesPlayed: number;
  currentStreak: number;
}

export interface Stats {
  byProfile: Record<string, Record<string, GameStatEntry>>;
  /** Schon gezählte Partien (matchKey = sessionId:turns), Schutz gegen Doppelzählen. */
  recorded: string[];
}

export interface ScoreboardRow {
  profile: Profile;
  wins: number;
  gamesPlayed: number;
  streak: number;
  rate: number;
  place: number;
}

/* ---------- Regeln ---------- */

export interface RuleOption {
  id: string;
  label: string;
  description?: string;
  /** Option erst ab dieser Spielerzahl wählbar. */
  minPlayers?: number;
}

export type RuleDefinition =
  | { id: string; type?: undefined; title: string; description: string; default: boolean }
  | { id: string; type: 'choice'; title: string; description?: string; default: string; options: RuleOption[] }
  | { id: string; type: 'info'; title: string; description: string };

/** Gewählte Regeln eines Spiels: Schalter -> boolean, Auswahl -> Options-ID. */
export type RuleValues = Record<string, boolean | string>;

/* ---------- Laufende Partie ---------- */

export type SessionPhase = 'handover' | 'turn';

export interface Session<S = GameState> {
  id: string;
  gameId: string;
  /** Kopie der Spielerliste in Zugreihenfolge. */
  players: Player[];
  turnIndex: number;
  round: number;
  turns: number;
  /** 'handover': Sichtschutz „Handy weitergeben“, 'turn': Spieler ist dran. */
  phase: SessionPhase;
  gameState: S;
  startedAt: number;
  updatedAt: number;
}

export interface StoreState {
  players: Player[];
  profiles: Profile[];
  stats: Stats;
  rules: Record<string, RuleValues>;
  session: Session | null;
}

/* ---------- Spiel-Vertrag ---------- */

export interface EndTurnOptions {
  /** Beliebiger Sitzplatz als Nächster (Richtungswechsel, Aussetzen). */
  nextIndex?: number;
  /** true erzwingt den Übergabe-Bildschirm auch, wenn derselbe Spieler weiter dran ist. */
  handover?: boolean;
}

/** Props, die der Host (heute: GameHost, später auch ein Online-Host) jeder Spielansicht gibt. */
export interface GameViewProps<S = GameState> {
  game: GameDefinition<S>;
  players: Player[];
  /** Spieler am Zug laut Session (turnIndex). */
  player: Player;
  round: number;
  turns: number;
  gameState: S;
  /** Zustand ersetzen, ohne den Zug zu beenden. Immer mit fertigem, JSON-fähigem Zustand aufrufen. */
  setGameState: (next: S) => void;
  /** Zug beenden: Zustand speichern und (je nach Spiel) Übergabe an den Nächsten. */
  endTurn: (next: S, opts?: EndTurnOptions) => void;
  /** Zurück zum Startbildschirm, Spielstand bleibt erhalten. */
  pause: () => void;
  /** Fragt „Spiel beenden?“ und löscht danach den Spielstand. */
  finish: () => void;
  /** Spielstand sofort löschen (z. B. „Zur Lobby“ auf dem Siegerbildschirm). */
  endSession: () => void;
  /** Ergebnis an die Statistik melden. Zählt pro Partie nur einmal. */
  recordGameResult: (gameId: string, winnerIds: string | string[], participantIds: string[]) => void;
  /** null im Lokal-Modus. Online: eigene Sicht dieses Handys. */
  online?: OnlineViewProps | null;
}

/* ---------- Online-Gruppe (src/online/authority.js) ---------- */

export interface OnlineViewProps {
  /** Eigener Spieler, null für Zuschauer. */
  me: Player | null;
  /** Eigener Sitz in session.players, -1 für Zuschauer. */
  seat: number;
  isHost: boolean;
  /** Gruppenmitglied ohne Platz in dieser Runde: nur öffentliche Infos anzeigen. */
  spectator: boolean;
  sendIntent: (name: string, args?: Record<string, unknown>) => void;
  /** Ersetzt auf dem Sieger-Screen die lokalen Buttons ("Nochmal spielen" / "Anderes Spiel wählen"). */
  endActions: unknown;
}

export type OnlineRoomStatus = 'group_lobby' | 'setup' | 'playing';

export interface OnlineRoom {
  code: string;
  hostId: string;
  status: OnlineRoomStatus;
  /** null in der Gruppen-Lobby. */
  gameId: string | null;
  rules: Record<string, string | boolean> | null;
  /** null = automatisch, sonst vom Host gewählte Mitspieler (der Host spielt immer mit). */
  seats: string[] | null;
  session: Session | null;
  version: number;
}

export interface GameDefinition<S = GameState> {
  id: string;
  title: string;
  tagline: string;
  accent: string;
  minPlayers: number;
  maxPlayers: number;
  status: 'ready' | 'soon';
  /** true: nach jedem Zug erscheint der Übergabe-Bildschirm (verdeckte Informationen). */
  handover: boolean;
  Cover: (props: { className?: string }) => unknown;
  rules: RuleDefinition[];
  rulesSummary: string[];
  /** Startzustand. Muss JSON-fähig sein. */
  createState: (players: Player[], rules?: RuleValues) => S;
  isOver: ((gameState: S) => boolean) | null;
  statusLine: ((session: Session<S>) => string) | null;
  gateMeta: ((session: Session<S>) => string) | null;
  Component: (props: GameViewProps<S>) => unknown;
}

/* ---------- Spielzustände (gameState je Spiel) ----------
   Sitz/Seat = Index in session.players. Alle Logik-Funktionen in src/games/<id>/logic.js
   liefern einen neuen Zustand und lassen den alten unverändert. */

export interface UnoCard {
  id: number;
  color: 'red' | 'yellow' | 'green' | 'blue' | 'wild';
  value: string;
}

export interface UnoState {
  rules: { stack2: boolean };
  /** Karten-IDs, oben = letztes Element. */
  draw: number[];
  discard: number[];
  hands: Record<string, number[]>;
  color: 'red' | 'yellow' | 'green' | 'blue';
  dir: 1 | -1;
  pending: number;
  drawnId: number | null;
  unoCalled: boolean;
  /** Spieler-ID des Gewinners. */
  winner: string | null;
  notes: string[];
  moves: number;
}

export interface LudoState {
  rules: { autoMove: boolean };
  autoMove: boolean;
  seats: number[];
  /** Je Spieler 4 Positionen: -1 Haus, 0..39 Rundlauf, 40..43 Zielhaus. */
  figs: number[][];
  phase: 'roll' | 'move' | 'nomove' | 'moved' | 'over';
  roll: number | null;
  tries: number;
  again: boolean;
  moveNo: number;
  last: null | {
    no: number; p: number; fig: number; from: number; to: number; d: number;
    capture: null | { p: number; f: number };
  };
  winner: number | null;
}

export interface KniffelState {
  rules: { bonus: boolean };
  /** Je Spieler 13 Felder, null = frei. */
  sheets: (number | null)[][];
  extras: number[];
  dice: number[];
  held: boolean[];
  rolls: number;
  phase: 'play' | 'over';
}

export type RoundResult =
  | null
  | { kind: 'win'; seat: number; line: number[] }
  | { kind: 'draw' };

export interface TicTacToeState {
  rules: { mode: 'classic' | 'infinity'; match: 'single' | 'bo3' | 'bo5' };
  need: number;
  board: (0 | 1 | null)[];
  marks: [number[], number[]];
  turn: number;
  starter: number;
  firstStarter: number;
  round: number;
  scores: [number, number];
  draws: number;
  phase: 'play' | 'roundOver' | 'over';
  result: RoundResult;
  winner: number | null;
  lastMove: number | null;
  vanished: null | { cell: number; seat: number };
  moves: number;
}

export interface ConnectFourState {
  rules: { match: 'single' | 'bo3' };
  need: number;
  /** 42 Felder, Index = Reihe * 7 + Spalte, Reihe 0 oben. */
  board: (0 | 1 | null)[];
  turn: number;
  starter: number;
  firstStarter: number;
  round: number;
  scores: [number, number];
  draws: number;
  phase: 'play' | 'roundOver' | 'over';
  result: RoundResult;
  winner: number | null;
  lastMove: number | null;
  moves: number;
}

export interface TickingBombState {
  rules: { mode: 'categories' | 'syllables'; lives: '1' | '2' | '3' };
  startLives: number;
  lives: number[];
  phase: 'ready' | 'live' | 'paused' | 'exploded' | 'over';
  round: number;
  topic: number;
  used: number[];
  current: number;
  starter: number;
  passes: number;
  /** Geheime Restzeit in ms zum Zeitpunkt since (Date.now). */
  fuseLeft: number;
  since: number;
  loser: number | null;
  eliminated: boolean;
  winner: number | null;
  bombs: number;
}

export interface ImpostorState {
  rules: { impostors: '1' | '2'; showCategory: boolean; timer: 'off' | '2' | '3' | '5' };
  category: string;
  word: string;
  impostors: number[];
  phase: 'roles' | 'discussion' | 'voting' | 'reveal' | 'over';
  roleIndex: number;
  starter: number;
  round: number;
  out: number[];
  voted: number | null;
  winnerSide: null | 'citizens' | 'impostors';
  reason: null | 'caught' | 'innocent' | 'guessed';
  timer: { total: number; left: number; since: number; running: boolean; resume: boolean };
}

export interface BattleshipShip {
  id: string;
  r: number;
  c: number;
  dir: 'h' | 'v';
}

export interface BattleshipShot {
  r: number;
  c: number;
  hit: boolean;
  shipId: string | null;
}

export interface BattleshipState {
  rules: { again: boolean };
  phase: 'placement' | 'battle' | 'over';
  placing: number;
  fleets: [BattleshipShip[], BattleshipShip[]];
  shots: [BattleshipShot[], BattleshipShot[]];
  turn: number;
  turnDone: boolean;
  winner: number | null;
  last: null | { by: number; r: number; c: number; res: 'miss' | 'hit' | 'sunk'; shipId: string | null; shipName: string | null };
}

export type GameState =
  | UnoState
  | LudoState
  | KniffelState
  | TicTacToeState
  | ConnectFourState
  | TickingBombState
  | ImpostorState
  | BattleshipState;
