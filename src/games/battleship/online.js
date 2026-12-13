import { bsSubmitFleet } from './logic.js';

/* Online-Regeln (ohne React): wer darf handeln, welche Phasen zeigen pro Handy eine eigene Sicht,
   welche gleichzeitigen Aktionen (Intents) führt der Host aus. Siehe src/online/authority.js. */
/* Online: Beide stellen gleichzeitig auf (Intent „fleet“), im Kampf schießt nur, wer dran ist. */
const online = {
  actor: (session) => {
    const st = session.gameState;
    if (st.phase === 'placement') return 'none';
    return st.phase === 'battle' ? st.turn : 'host';
  },
  selfGated: (session) => session.gameState.phase !== 'over',
  intents: {
    fleet: (state, args, ctx) => bsSubmitFleet(state, ctx.seat, args && args.fleet, ctx.rng),
  },
};

export { online };
