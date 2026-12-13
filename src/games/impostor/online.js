import { impMarkSeen } from './logic.js';

/* Online-Regeln (ohne React): wer darf handeln, welche Phasen zeigen pro Handy eine eigene Sicht,
   welche gleichzeitigen Aktionen (Intents) führt der Host aus. Siehe src/online/authority.js. */
/* Online: Jeder sieht seine Rolle direkt auf dem eigenen Handy und bestätigt sie (Intent „seen“).
   Diskussion, Abstimmung und Auflösung bedient der Host für die Gruppe. */
const online = {
  actor: (session) => (session.gameState.phase === 'roles' ? 'none' : 'host'),
  selfGated: (session) => session.gameState.phase === 'roles',
  intents: {
    seen: (state, args, ctx) => impMarkSeen(state, ctx.seat, ctx.n, ctx.now),
  },
};

export { online };
