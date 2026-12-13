import { DiceCover } from './KniffelCover.jsx';
import { KniffelGame } from './KniffelGame.jsx';
import { kniffelCreateState, kniffelRanking, kniffelTotals } from './logic.js';
import { registerGame } from '../registry.js';
import { online } from './online.js';

registerGame({
  id: 'kniffel',
  title: 'Kniffel',
  tagline: 'Würfelspiel',
  accent: '#B590FF',
  minPlayers: 2,
  maxPlayers: 6,
  status: 'ready',
  handover: false,
  Cover: DiceCover,
  rules: [
    {
      id: 'bonus',
      title: 'Kniffel-Bonus',
      description: 'Jeder weitere Kniffel, nachdem schon 50 Punkte im Kniffel-Feld stehen, bringt 100 Zusatzpunkte. Er wird trotzdem in ein freies Feld eingetragen.',
      default: false,
    },
  ],
  rulesSummary: [
    'Alle sehen den Block, einen Sichtschutz gibt es nicht. 13 Runden: Jeder trägt pro Runde genau ein Feld ein.',
    'Pro Runde würfelst du bis zu 3-mal mit 5 Würfeln. Nach dem 1. und 2. Wurf tippst du Würfel an, die du behalten willst.',
    'Danach musst du ein freies Feld wählen. Passt nichts, streichst du eins (0 Punkte).',
    'Einser bis Sechser zählen die gewürfelten Augen dieser Zahl. Ab 63 Punkten oben gibt es 35 Bonuspunkte.',
    'Dreier- und Viererpasch: Summe aller Würfel. Full House (3 + 2, fünf Gleiche zählen nicht) 25, kleine Straße 30, große Straße 40, Kniffel 50, Chance: Summe.',
    'Wer nach 13 Runden die meisten Punkte hat, gewinnt. Bei Gleichstand teilen sich alle den Sieg.',
  ],
  createState: (players, rules) => kniffelCreateState(players, rules),
  isOver: (gameState) => !!(gameState && gameState.phase === 'over'),
  statusLine: (session) => {
    const s = session.gameState;
    if (s.phase === 'over') {
      const top = kniffelRanking(s).filter((r) => r.place === 1);
      return top.length === 1 ? session.players[top[0].index].name + ' hat gewonnen' : 'Unentschieden · Spiel beendet';
    }
    return 'Runde ' + (kniffelTotals(s, session.turnIndex).filled + 1) + ' von 13 · ' + session.players[session.turnIndex].name + ' ist dran';
  },
  online,
  Component: KniffelGame,
});
