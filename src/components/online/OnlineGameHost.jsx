import { useMemo, useState } from 'react';
import { Eye, Hourglass, LogOut, WifiOff } from 'lucide-react';
import { getGame } from '../../games/registry.js';
import { AppHeader, Page } from '../ui/Page.jsx';
import { Button } from '../ui/Button.jsx';
import { ConfirmSheet } from '../ui/Sheet.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';
import { isViewLocked, onlineActor } from '../../online/authority.js';

/* Online-Gegenstück zu GameHost: dieselben Props für die Spielansicht, aber
   - kein Pass-the-Phone-Sichtschutz, jedes Handy zeigt die Sicht des eigenen Spielers (Prop online),
   - setGameState / endTurn gehen über den Host (OnlineProvider),
   - wer gerade nicht handeln darf, bekommt eine Sperre über dem Spielfeld (die Kopfzeile bleibt bedienbar).
   Die eigentliche Prüfung macht der Host (applyAction), die Sperre ist nur die Anzeige dazu. */
function OnlineGameHost({ onHome, onLeave }) {
  const { room, me, isHost, members, status, actions } = useOnline();
  const session = room.session;
  const game = getGame(session.gameId);
  const seat = session.players.findIndex((p) => p.id === me.id);
  const [confirm, setConfirm] = useState(null);
  const matchKey = session.id + ':' + session.turns;

  const recordResult = useMemo(
    () => (gameId, winnerIds, participantIds) => actions.recordGameResult(gameId, winnerIds, participantIds, matchKey),
    [actions, matchKey]
  );
  const online = useMemo(
    () => ({ me: seat >= 0 ? session.players[seat] : null, seat, isHost, sendIntent: actions.sendIntent }),
    [seat, session.players, isHost, actions]
  );

  if (seat < 0) {
    return (
      <Page header={<AppHeader title={game.title} subtitle={'Raum ' + room.code} onBack={onHome} />}>
        <section className="mt-8 flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface px-5 py-8 text-center">
          <Eye size={34} aria-hidden="true" className="text-accent" />
          <h2 className="font-display text-xl font-extrabold">Partie läuft ohne dich</h2>
          <p className="text-sm leading-relaxed text-muted">Du bist nach dem Start beigetreten. Sobald der Host die Partie beendet, bist du in der nächsten dabei.</p>
          <Button variant="secondary" icon={LogOut} fit onClick={onLeave} className="px-5">Raum verlassen</Button>
        </section>
      </Page>
    );
  }

  const GameView = game.Component;
  const locked = isViewLocked(room, me.id);
  const actor = onlineActor(game, session);
  const waiting = typeof actor === 'number' && session.players[actor]
    ? session.players[actor].name + ' ist dran'
    : 'Der Host ist am Zug';
  const offline = session.players.filter((p) => !members.some((m) => m.id === p.id));

  return (
    <div className="relative h-full min-h-0" data-online-game={game.id} data-locked={locked ? 'true' : 'false'}>
      <GameView
        game={game}
        players={session.players}
        player={session.players[session.turnIndex]}
        round={session.round}
        turns={session.turns}
        gameState={session.gameState}
        setGameState={actions.setGameState}
        endTurn={actions.endTurn}
        pause={onHome}
        finish={() => setConfirm(isHost ? 'finish' : 'leave')}
        endSession={() => { if (isHost) actions.stopGame(); }}
        recordGameResult={recordResult}
        online={online}
      />

      {locked && (
        <>
          <div
            aria-hidden="true"
            data-online-lock
            className="absolute inset-x-0 bottom-0 z-30"
            style={{ top: 'calc(env(safe-area-inset-top) + 64px)' }}
          />
          <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}>
            <p role="status" className="flex items-center gap-2 rounded-full border border-line bg-ink/95 px-4 py-2.5 text-sm font-bold shadow-lg">
              <Hourglass size={16} aria-hidden="true" className="text-accent" /> {waiting}
            </p>
          </div>
        </>
      )}

      {(status !== 'connected' || offline.length > 0) && (
        <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4" style={{ top: 'calc(env(safe-area-inset-top) + 62px)' }}>
          <p role="status" className="flex items-center gap-2 rounded-full border border-danger/50 bg-ink/95 px-3 py-1.5 text-xs font-bold text-danger shadow-lg">
            <WifiOff size={14} aria-hidden="true" />
            {status !== 'connected' ? 'Verbindung wird wiederhergestellt …' : 'Offline: ' + offline.map((p) => p.name).join(', ')}
          </p>
        </div>
      )}

      <ConfirmSheet
        open={confirm === 'finish'}
        title="Spiel beenden?"
        message="Die Partie wird für alle beendet. Ihr landet wieder im Raum und könnt ein neues Spiel starten."
        confirmLabel="Spiel beenden"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); actions.stopGame(); }}
      />
      <ConfirmSheet
        open={confirm === 'leave'}
        title="Raum verlassen?"
        message="Die Partie läuft für die anderen weiter. Mit dem Code kannst du wieder beitreten."
        confirmLabel="Raum verlassen"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); onLeave(); }}
      />
    </div>
  );
}

export { OnlineGameHost };
