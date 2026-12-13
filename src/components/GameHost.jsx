import { useMemo, useState } from 'react';
import { TurnGuard } from './PassThePhone.jsx';
import { ConfirmSheet } from './ui/Sheet.jsx';
import { describeGate, getGame } from '../games/registry.js';
import { useStore } from '../store/StoreProvider.jsx';

/* ---------- Spiel-Host: Zugfolge, Übergabe, Speichern ---------- */

function GameHost({ session, onHome }) {
  const { actions } = useStore();
  const game = getGame(session.gameId);
  const player = session.players[session.turnIndex];
  const [confirmFinish, setConfirmFinish] = useState(false);
  const GameView = game.Component;
  const over = !!(game.isOver && game.isOver(session.gameState));
  /* Jede Partie hat einen eigenen Schlüssel: Sitzung und Zugzähler ändern sich nach "Nochmal spielen",
     bleiben aber auf dem Siegerbildschirm gleich. So zählt ein Sieg genau einmal. */
  const matchKey = session.id + ':' + session.turns;
  const recordResult = useMemo(
    () => (gameId, winnerIds, participantIds) => actions.recordGameResult(gameId, winnerIds, participantIds, matchKey),
    [actions, matchKey]
  );

  const view = (
    <GameView
      game={game}
      players={session.players}
      player={player}
      round={session.round}
      turns={session.turns}
      gameState={session.gameState}
      setGameState={actions.setGameState}
      endTurn={actions.endTurn}
      pause={onHome}
      finish={() => setConfirmFinish(true)}
      endSession={actions.clearSession}
      online={null}
      recordGameResult={recordResult}
    />
  );

  return (
    <>
      {game.handover && !over ? (
        <TurnGuard
          key={session.turns}
          player={player}
          revealed={session.phase === 'turn'}
          onReveal={actions.reveal}
          onExit={onHome}
          kicker={session.turns === 0 ? 'Los geht’s, Handy an' : 'Handy an'}
          meta={describeGate(game, session)}
        >
          {view}
        </TurnGuard>
      ) : view}

      <ConfirmSheet
        open={confirmFinish}
        title="Spiel beenden?"
        message="Der Spielstand wird gelöscht. Spieler und Reihenfolge bleiben erhalten."
        confirmLabel="Spiel beenden"
        onCancel={() => setConfirmFinish(false)}
        onConfirm={() => { setConfirmFinish(false); actions.clearSession(); onHome(); }}
      />
    </>
  );
}

export { GameHost };
