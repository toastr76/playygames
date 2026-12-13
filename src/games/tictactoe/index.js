import { registerGame } from '../registry.js';
import { online } from './online.js';
import { TTT_MATCHES, TTT_MODES, tttCreateState } from './logic.js';
import { TicTacToeGame } from './TicTacToeGame.jsx';
import { TttCover } from './TttCover.jsx';

registerGame({
  id: 'tictactoe',
  title: 'Tic-Tac-Toe',
  tagline: 'Duell für zwei',
  accent: '#3DDC97',
  minPlayers: 2,
  maxPlayers: 2,
  status: 'ready',
  handover: false,
  Cover: TttCover,
  rules: [
    {
      id: 'mode',
      type: 'choice',
      title: 'Spielmodus',
      default: 'classic',
      options: TTT_MODES,
    },
    {
      id: 'match',
      type: 'choice',
      title: 'Match-Format',
      default: 'single',
      options: TTT_MATCHES,
    },
  ],
  rulesSummary: [
    'Beide sehen das Feld, einen Sichtschutz gibt es nicht. Der erste Spieler der Liste ist X und beginnt. Danach wechselt der Anfang jede Runde.',
    'Tippe ein freies Feld, um dein Zeichen zu setzen. Drei in einer Reihe, Spalte oder Diagonale gewinnen die Runde.',
    'Klassisch: Ist das Brett voll und niemand hat gewonnen, ist es unentschieden. Die Runde zählt für niemanden, mit „Nächste Runde“ geht es sofort weiter.',
    'Infinity: Jeder hat höchstens 3 Zeichen auf dem Brett. Mit dem 4. verschwindet dein ältestes. Es gibt kein Unentschieden.',
    'Im Infinity-Modus sind Zeichen, die beim nächsten Zug ihres Besitzers verschwinden, blass und gestrichelt. Gewonnen wird erst nach dem Verschwinden: Das 4. Zeichen zählt nur, wenn danach drei in einer Reihe stehen.',
    'Best of 3 oder 5: Wer zuerst 2 beziehungsweise 3 Runden gewinnt, gewinnt das Match. Nur das Match landet im Scoreboard.',
  ],
  createState: (players, rules) => tttCreateState(players, rules),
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
  Component: TicTacToeGame,
});
