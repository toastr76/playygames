import { C4Cover } from './C4Cover.jsx';
import { ConnectFourGame } from './ConnectFourGame.jsx';
import { C4_MATCHES, c4CreateState } from './logic.js';
import { registerGame } from '../registry.js';
import { online } from './online.js';

registerGame({
  id: 'connect4',
  title: 'Vier Gewinnt',
  tagline: 'Klassiker für zwei',
  accent: '#FFD23F',
  minPlayers: 2,
  maxPlayers: 2,
  status: 'ready',
  handover: false,
  Cover: C4Cover,
  rules: [
    {
      id: 'match',
      type: 'choice',
      title: 'Match-Format',
      default: 'single',
      options: C4_MATCHES,
    },
  ],
  rulesSummary: [
    'Beide sehen das Feld, einen Sichtschutz gibt es nicht. Der erste Spieler der Liste beginnt. Danach wechselt der Anfang jede Runde.',
    'Tippe auf eine Spalte, egal in welcher Reihe. Dein Stein fällt auf den untersten freien Platz dieser Spalte.',
    'Wer zuerst vier Steine in einer Reihe hat, waagerecht, senkrecht oder diagonal, gewinnt die Runde.',
    'Ist das Brett voll und niemand hat gewonnen, ist es unentschieden. Die Runde zählt für niemanden, mit „Nächste Runde“ geht es sofort weiter.',
    'Best of 3: Wer zuerst 2 Runden gewinnt, gewinnt das Match. Nur das Match landet im Scoreboard.',
  ],
  createState: (players, rules) => c4CreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.phase === 'over'),
  statusLine: (session) => {
    const s = session.gameState;
    const names = session.players.map((p) => p.name);
    const single = s.rules.match === 'single';
    const score = single ? '' : ' · ' + s.scores[0] + ' : ' + s.scores[1];
    if (s.phase === 'over') return names[s.winner] + ' hat gewonnen' + (single ? '' : ' (' + s.scores[0] + ' : ' + s.scores[1] + ')');
    if (s.phase === 'roundOver') return (s.result.kind === 'win' ? names[s.result.seat] + ' gewinnt Runde ' + s.round : 'Runde ' + s.round + ' unentschieden') + score;
    return 'Runde ' + s.round + ' · ' + names[s.turn] + ' ist dran' + score;
  },
  online,
  Component: ConnectFourGame,
});
