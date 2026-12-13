import { ImpCover } from './ImpCover.jsx';
import { ImpostorGame } from './ImpostorGame.jsx';
import { IMP_COUNTS, IMP_TIMERS, impCreateState } from './logic.js';
import { registerGame } from '../registry.js';
import { online } from './online.js';

registerGame({
  id: 'impostor',
  title: 'Impostor',
  tagline: 'Wer kennt das Wort nicht?',
  accent: '#FF5C6C',
  minPlayers: 3,
  maxPlayers: 8,
  status: 'ready',
  handover: true,
  Cover: ImpCover,
  rules: [
    { id: 'impostors', type: 'choice', title: 'Anzahl Impostoren', default: '1', options: IMP_COUNTS },
    {
      id: 'showCategory',
      title: 'Kategorie für Impostor anzeigen',
      description: 'Der Impostor sieht die Kategorie des Wortes als kleinen Hinweis.',
      default: true,
    },
    { id: 'timer', type: 'choice', title: 'Diskussions-Timer', default: '3', options: IMP_TIMERS },
  ],
  rulesSummary: [
    'Alle außer dem Impostor bekommen dasselbe geheime Wort. Der Impostor kennt es nicht.',
    'Jeder sieht seine Rolle allein: Handy übernehmen, die Fläche gedrückt halten, merken, loslassen und weitergeben.',
    'Dann beschreibt ihr reihum das Wort mit einem Hinweis, ohne es zu verraten. Der Impostor blufft mit.',
    'Per Abstimmung wählt die Gruppe einen Verdächtigen raus. War es der Impostor, gewinnt die Gruppe. Wurde jemand Unschuldiges rausgewählt, gewinnt der Impostor.',
    'Errät der Impostor das Wort, gewinnt er sofort. Bei 2 Impostoren müssen beide enttarnt werden. Alle Gewinner bekommen einen Sieg im Scoreboard.',
  ],
  createState: (players, rules) => impCreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.phase !== 'roles'),
  gateMeta: (session) => 'Rolle ' + (session.gameState.roleIndex + 1) + ' von ' + session.players.length,
  statusLine: (session) => {
    const st = session.gameState;
    const names = session.players.map((p) => p.name);
    if (st.phase === 'roles') return 'Rollen werden verteilt · ' + (st.roleIndex + 1) + ' von ' + names.length;
    if (st.phase === 'discussion') return 'Diskussion · Start: ' + names[st.starter];
    if (st.phase === 'voting') return 'Abstimmung läuft';
    if (st.phase === 'reveal') return names[st.voted] + ' war ein Impostor';
    return st.winnerSide === 'impostors' ? 'Der Impostor hat gewonnen' : 'Die Gruppe hat gewonnen';
  },
  online,
  Component: ImpostorGame,
});
