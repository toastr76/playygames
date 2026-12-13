import { registerGame } from '../registry.js';
import { online } from './online.js';
import { TB_LIVES, TB_MODES, tbCreateState } from './logic.js';
import { TbCover } from './TbCover.jsx';
import { TickingBombGame } from './TickingBombGame.jsx';

registerGame({
  id: 'tickingbomb',
  title: 'Ticking Bomb',
  tagline: 'Wort sagen, Bombe weiter',
  accent: '#FF9248',
  minPlayers: 2,
  maxPlayers: 8,
  status: 'ready',
  handover: false,
  Cover: TbCover,
  rules: [
    { id: 'mode', type: 'choice', title: 'Spielmodus', default: 'categories', options: TB_MODES },
    { id: 'lives', type: 'choice', title: 'Leben pro Spieler', default: '3', options: TB_LIVES },
    {
      id: 'fuse',
      type: 'info',
      title: 'Geheimer Bomben-Timer',
      description: 'Die Bombe explodiert zufällig nach 15 bis 45 Sekunden. Die Restzeit wird nie angezeigt.',
    },
  ],
  rulesSummary: [
    'Alle sitzen um das Handy, einen Sichtschutz gibt es nicht. Oben steht ein Thema oder eine Buchstabenvorgabe.',
    'Tippe auf „Bombe zünden“. Der angezeigte Spieler sagt laut ein passendes Wort und tippt dann auf WEITER. Sofort ist der nächste lebende Spieler dran.',
    'Niemand weiß, wann die Bombe hochgeht. Wer gerade angezeigt wird, wenn sie explodiert, verliert ein Leben.',
    'Wer kein Leben mehr hat, scheidet aus. Der Letzte, der übrig bleibt, gewinnt und bekommt einen Sieg im Scoreboard.',
    'Wiederholte Wörter und Aufgaben, die nicht passen, klärt die Runde selbst. Mit der Pause-Taste hält die Bombe an.',
  ],
  createState: (players, rules) => tbCreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.phase === 'over'),
  statusLine: (session) => {
    const st = session.gameState;
    const names = session.players.map((p) => p.name);
    if (st.phase === 'over') return names[st.winner] + ' hat gewonnen';
    const alive = st.lives.filter((n) => n > 0).length;
    const who = st.phase === 'exploded' ? 'BUMM bei ' + names[st.loser] : names[st.current] + ' ist dran';
    return 'Runde ' + st.round + ' · ' + who + ' · ' + alive + ' im Spiel';
  },
  online,
  Component: TickingBombGame,
});
