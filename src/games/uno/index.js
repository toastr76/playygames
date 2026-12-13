import { registerGame } from '../registry.js';
import { online } from './online.js';
import { unoCreateState } from './logic.js';
import { CardFanCover } from './UnoCover.jsx';
import { UnoGame } from './UnoGame.jsx';

registerGame({
  id: 'uno',
  title: 'UNO',
  tagline: 'Kartenspiel',
  accent: '#FF5C6C',
  minPlayers: 2,
  maxPlayers: 6,
  status: 'ready',
  handover: true,
  Cover: CardFanCover,
  rules: [
    {
      id: 'stack2',
      title: '+2 auf +2 stapeln',
      description: 'Wer eine +2 bekommt, darf mit einer eigenen +2 kontern. Die Strafe wächst, bis jemand ziehen muss.',
      default: false,
    },
  ],
  rulesSummary: [
    'Jeder bekommt 7 Karten. Die Startkarte ist immer eine Zahlenkarte.',
    'Gelegt wird auf gleiche Farbe oder gleichen Wert. Farbwahl und +4 gehen immer.',
    'Wer nicht legen kann oder will, zieht eine Karte. Passt sie, darf er sie sofort legen, sonst passt er.',
    'Zu zweit wirkt der Richtungswechsel wie Aussetzen: du bist gleich nochmal dran.',
    'Bei zwei Handkarten UNO! drücken, bevor du die vorletzte legst. Sonst gibt es 2 Strafkarten.',
    'Ist der Nachziehstapel leer, wird die Ablage neu gemischt.',
  ],
  createState: (players, rules) => unoCreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.winner),
  statusLine: (session) => {
    const s = session.gameState;
    if (s.winner) return session.players.find((p) => p.id === s.winner).name + ' hat gewonnen';
    return 'Zug ' + (session.turns + 1) + ' · ' + session.players[session.turnIndex].name + ' ist dran';
  },
  gateMeta: (session) => {
    const s = session.gameState;
    return 'Zug ' + (session.turns + 1) + ' · ' + (s.dir === 1 ? 'im Uhrzeigersinn' : 'gegen den Uhrzeigersinn') + (s.pending > 0 ? ' · Strafe +' + s.pending : '');
  },
  online,
  Component: UnoGame,
});
