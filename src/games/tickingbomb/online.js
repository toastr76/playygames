/* Online-Regeln (ohne React): wer darf handeln, welche Phasen zeigen pro Handy eine eigene Sicht,
   welche gleichzeitigen Aktionen (Intents) führt der Host aus. Siehe src/online/authority.js. */
/* Online: Wer die Bombe hat, tippt auf seinem Handy WEITER. Explosion und Rundenwechsel steuert der Host. */
const online = {
  actor: (session) => (['ready', 'live', 'paused'].indexOf(session.gameState.phase) >= 0 ? session.gameState.current : 'host'),
};

export { online };
