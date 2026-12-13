/* Online-Regeln (ohne React): wer darf handeln, welche Phasen zeigen pro Handy eine eigene Sicht,
   welche gleichzeitigen Aktionen (Intents) führt der Host aus. Siehe src/online/authority.js. */
const online = {
  actor: (session) => (session.gameState.phase === 'play' ? session.gameState.turn : 'host'),
};

export { online };
