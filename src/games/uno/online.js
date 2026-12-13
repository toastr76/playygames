/* Online-Regeln (ohne React): wer darf handeln, welche Phasen zeigen pro Handy eine eigene Sicht,
   welche gleichzeitigen Aktionen (Intents) führt der Host aus. Siehe src/online/authority.js. */
/* Online: Jeder sieht seine eigene Hand. Nur wer dran ist, darf legen/ziehen; die Ansicht sperrt sich selbst. */
const online = {
  actor: (session) => (session.gameState.winner ? 'host' : session.turnIndex),
  selfGated: (session) => !session.gameState.winner,
  over: (session) => !!session.gameState.winner,
};

export { online };
