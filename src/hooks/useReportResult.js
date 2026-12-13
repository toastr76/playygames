import { useEffect } from 'react';

/* Meldet das Spielende an die Statistik. Der Aufruf darf sich wiederholen (Neuladen, Pausieren):
   recordGameResult im Host kennt die Partie und zählt sie nur einmal. over: das Spiel ist zu Ende,
   winnerIds: alle Gewinner (bei Gleichstand mehrere). */
function useReportResult(gameId, recordGameResult, over, winnerIds, players) {
  useEffect(() => {
    if (!over || typeof recordGameResult !== 'function' || winnerIds.length === 0) return;
    recordGameResult(gameId, winnerIds.length === 1 ? winnerIds[0] : winnerIds, players.map((p) => p.id));
    /* nur beim Wechsel auf "zu Ende" melden */
  }, [over]);
}

export { useReportResult };
