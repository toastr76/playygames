import { BattleshipGame } from './BattleshipGame.jsx';
import { BsCover } from './BsCover.jsx';
import { bsCreateState, bsShotCount } from './logic.js';
import { registerGame } from '../registry.js';
import { online } from './online.js';

registerGame({
  id: 'battleship',
  title: 'Schiffe versenken',
  tagline: 'Finde die Flotte des Gegners',
  accent: '#3DA5FF',
  minPlayers: 2,
  maxPlayers: 2,
  status: 'ready',
  handover: true,
  Cover: BsCover,
  rules: [
    {
      id: 'again',
      title: 'Bei Treffer nochmal schießen',
      description: 'Wer ein Schiff trifft, schießt gleich noch einmal. Aus: nach jedem Schuss ist der andere dran.',
      default: true,
    },
  ],
  rulesSummary: [
    'Beide stellen nacheinander ihre Flotte auf einem 8×8-Feld auf: 1 Schlachtschiff (4 Felder), 2 Kreuzer (3) und 2 Zerstörer (2). Schiffe dürfen sich nicht überlappen.',
    'Beim Aufstellen gibt es einen Sichtschutz: Erst nach dem Weitergeben sieht der andere sein eigenes Feld.',
    'Im Wechsel schießt ihr aufs Radar des Gegners. Wasser, Treffer und versenkte Schiffe werden dort markiert.',
    'Mit der Regel „Bei Treffer nochmal schießen“ bleibt ihr nach einem Treffer am Zug. Nach Wasser, oder wenn die Regel aus ist, gebt ihr das Handy weiter.',
    'Wer zuerst alle 14 Schiffsfelder des Gegners getroffen hat, gewinnt. Danach seht ihr beide Flotten und der Sieg kommt ins Scoreboard.',
  ],
  createState: (players, rules) => bsCreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.phase === 'over'),
  gateMeta: (session) => {
    const st = session.gameState;
    if (st.phase === 'placement') return 'Flotte aufstellen · Spieler ' + (st.placing + 1) + ' von 2';
    return 'Schlacht · Schuss ' + (bsShotCount(st) + 1);
  },
  statusLine: (session) => {
    const st = session.gameState;
    const names = session.players.map((p) => p.name);
    if (st.phase === 'placement') return names[st.placing] + ' stellt die Flotte auf';
    if (st.phase === 'battle') return 'Schlacht · ' + names[st.turn] + ' ist dran · ' + bsShotCount(st) + ' Schüsse';
    return names[st.winner] + ' hat gewonnen';
  },
  online,
  Component: BattleshipGame,
});
