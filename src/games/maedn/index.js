import { ludoCreateState } from './logic.js';
import { CrossBoardCover } from './MaednCover.jsx';
import { LudoGame } from './MaednGame.jsx';
import { registerGame } from '../registry.js';
import { online } from './online.js';

registerGame({
  id: 'maedn',
  title: 'Mensch ärgere dich nicht',
  tagline: 'Brettspiel',
  accent: '#4EA8FF',
  minPlayers: 2,
  maxPlayers: 4,
  status: 'ready',
  handover: false,
  Cover: CrossBoardCover,
  rules: [
    {
      id: 'autoMove',
      title: 'Auto-Zug',
      description: 'Gibt es nur einen möglichen Zug, wird er nach kurzer Pause automatisch gezogen. Im Spiel jederzeit umschaltbar.',
      default: true,
    },
  ],
  rulesSummary: [
    'Alle sehen das Brett, einen Sichtschutz gibt es nicht. Gezogen wird im Uhrzeigersinn, die Pfeile zeigen die Richtung.',
    'Zum Rauskommen brauchst du eine 6. Hast du keine Figur im Spiel, darfst du bis zu 3-mal würfeln.',
    'Ist dein Startfeld frei und noch eine Figur im Haus, musst du mit einer 6 raussetzen. Steht eine Figur auf dem Start, muss sie zuerst weiter.',
    'Nach dem Zug mit einer 6 würfelst du nochmal.',
    'Wer auf eine fremde Figur zieht, schlägt sie zurück ins Haus. Eigene Figuren werden nicht geschlagen.',
    'Im Zielhaus wird nicht gesprungen: Du brauchst den genauen Wurf.',
    'Wer zuerst alle 4 Figuren im Ziel hat, gewinnt.',
  ],
  createState: (players, rules) => ludoCreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.phase === 'over'),
  statusLine: (session) => {
    const s = session.gameState;
    if (s.phase === 'over' && s.winner !== null) return session.players[s.winner].name + ' hat gewonnen';
    return 'Runde ' + session.round + ' · ' + session.players[session.turnIndex].name + ' ist dran';
  },
  online,
  Component: LudoGame,
});
