import { LIMITS } from '../lib/config.js';

/* =====================================================================
   [4] SPIELE-REGISTRY

   Ein neues Spiel wird mit registerGame() eingehängt:

     registerGame({
       id: 'uno',                 eindeutig, steht im gespeicherten Spielstand
       title, tagline, accent,    Kachel auf dem Startbildschirm
       minPlayers, maxPlayers,    innerhalb von 2 bis 8
       status: 'soon' | 'ready',  'soon' zeigt das Label "In Arbeit"
       handover: true,            true: nach jedem Zug erscheint der Übergabe-Bildschirm
       Cover: ({ className }) => <svg />,
       rules: [{ id, title, description, default }],   Schalter in der Spieler-Lobby (an oder aus)
              { id, type: 'choice', title, default: 'optionId',
                options: [{ id, label, description, minPlayers? }] }   Auswahl mit 2 bis 4 Optionen, gespeichert wird die Options-ID
                minPlayers: Option erst ab dieser Spielerzahl wählbar
              { id, type: 'info', title, description }   reine Information ohne Auswahl
       rulesSummary: ['Kurzregel', ...],                 Text unter den Schaltern
       createState: (players, rules) => ({ ... }),       Startzustand, muss JSON-fähig sein
       isOver: (gameState) => boolean,                   Spielende: dann kein Sichtschutz mehr
       statusLine: (session) => string,                  Zeile im "Spiel fortsetzen"-Banner
       gateMeta: (session) => string,                    Zeile im Übergabe-Bildschirm
       Component: GameView,       bekommt { game, players, player, round, turns,
                                    gameState, setGameState, endTurn, pause, finish,
                                    endSession, recordGameResult }
     });
   Typen: siehe src/types/index.ts (GameDefinition, GameViewProps).

   Aufteilung pro Spiel (src/games/<id>/):
     logic.js      reine Spiellogik ohne React: (zustand, eingabe) -> neuer zustand, JSON-fähig
     *Game.jsx     Oberfläche, ruft nur Logik-Funktionen und die Host-Props auf
     *Cover.jsx    Kachelbild
     index.js      registerGame(...) mit Metadaten und Regeln

   Die Spiele sprechen nur über ihre Props mit dem Host (nie direkt mit dem Store). setGameState und
   endTurn bekommen immer einen fertigen Zustand. Ein Online-Host kann diese Props also durch Funktionen
   ersetzen, die den Zustand über das Netz synchronisieren, ohne die Spiele umzubauen.

   recordGameResult(gameId, winnerIds, participantIds) meldet das Spielende an die Statistik:
   winnerIds ist eine Spieler-ID oder eine Liste von IDs (Gleichstand oder Team-Sieg: jeder Gewinner
   bekommt einen Sieg), participantIds sind alle Mitspieler.
   Eine Partie wird nur einmal gezählt, auch wenn der Aufruf wiederholt wird (siehe useReportResult).

   endTurn(neuerZustand, { nextIndex, handover }) beendet den Zug, speichert den
   Zustand und zeigt den Übergabe-Bildschirm für den nächsten Spieler.
   - ohne nextIndex: der nächste Spieler in der Reihenfolge
   - nextIndex:      beliebiger Sitzplatz (Richtungswechsel, Aussetzen)
   - ist derselbe Spieler direkt wieder dran, entfällt die Übergabe
     (handover: true erzwingt sie trotzdem, etwa für eine neue Runde).
   ===================================================================== */

const GAME_REGISTRY = [];

function registerGame(def) {
  const game = {
    status: 'ready',
    minPlayers: 2,
    maxPlayers: 6,
    handover: true,
    rules: [],
    rulesSummary: [],
    isOver: null,
    statusLine: null,
    gateMeta: null,
    createState: () => ({}),
    ...def,
  };
  const idx = GAME_REGISTRY.findIndex((g) => g.id === game.id);
  if (idx >= 0) GAME_REGISTRY[idx] = game;
  else GAME_REGISTRY.push(game);
  return game;
}

const getGames = () => GAME_REGISTRY;

const getGame = (id) => GAME_REGISTRY.find((g) => g.id === id) || null;

/* "2–6 Spieler", bei fester Zahl "2 Spieler". */
function rangeLabel(range) {
  return (range.min === range.max ? range.min : range.min + '–' + range.max) + ' Spieler';
}

function playerRangeFor(game) {
  return {
    min: Math.max(LIMITS.minPlayers, game.minPlayers),
    max: Math.min(LIMITS.maxPlayers, game.maxPlayers),
  };
}

/* Gespeicherte Regelwahl eines Spiels, aufgefüllt mit den Standardwerten. */
function resolveRules(game, saved) {
  const out = {};
  game.rules.forEach((rule) => {
    if (rule.type === 'info') return;
    if (rule.type === 'choice') {
      const ok = saved && rule.options.some((o) => o.id === saved[rule.id]);
      out[rule.id] = ok ? saved[rule.id] : rule.default;
    } else {
      out[rule.id] = saved && typeof saved[rule.id] === 'boolean' ? saved[rule.id] : !!rule.default;
    }
  });
  return out;
}

function describeSession(game, session) {
  if (game.statusLine) return game.statusLine(session);
  return 'Runde ' + session.round + ' · ' + session.players[session.turnIndex].name + ' ist dran';
}

function describeGate(game, session) {
  if (game.gateMeta) return game.gateMeta(session);
  return 'Runde ' + session.round + ' · Zug ' + (session.turnIndex + 1) + ' von ' + session.players.length;
}

export { GAME_REGISTRY, registerGame, getGames, getGame, rangeLabel, playerRangeFor, resolveRules, describeSession, describeGate };
