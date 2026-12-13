import { useMemo, useState } from 'react';
import { Eye, Hourglass, LayoutGrid, RotateCcw, WifiOff } from 'lucide-react';
import { getGame } from '../../games/registry.js';
import { Button } from '../ui/Button.jsx';
import { ConfirmSheet } from '../ui/Sheet.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';
import { isSessionOver, isViewLocked, onlineActor } from '../../online/authority.js';

const noop = () => {};

/* Buttons auf jedem Sieger-Screen im Online-Modus (die Spiele zeigen sie statt ihrer lokalen Buttons). */
function OnlineEndActions({ isHost, hostName, onAgain, onOther }) {
  if (!isHost) {
    return (
      <p data-online-end-wait className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-center text-sm font-bold text-muted">
        <Hourglass size={16} aria-hidden="true" className="shrink-0 text-accent" /> {hostName || 'Der Host'} entscheidet, wie es weitergeht …
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-online-end-actions>
      <Button variant="primary" size="xl" icon={RotateCcw} onClick={onAgain} data-online-again>Nochmal spielen</Button>
      <Button variant="secondary" size="lg" icon={LayoutGrid} onClick={onOther} data-online-other>Anderes Spiel wählen</Button>
    </div>
  );
}

/* Online-Gegenstück zu GameHost: dieselben Props für die Spielansicht, aber
   - kein Pass-the-Phone-Sichtschutz, jedes Handy zeigt die Sicht des eigenen Spielers (Prop online),
   - Gruppenmitglieder ohne Platz in dieser Runde schauen zu (online.spectator, ohne geheime Infos),
   - setGameState / endTurn gehen über den Host (OnlineProvider),
   - wer gerade nicht handeln darf, bekommt eine Sperre über dem Spielfeld (die Kopfzeile bleibt bedienbar).
   Die eigentliche Prüfung macht der Host (applyAction), die Sperre ist nur die Anzeige dazu. */
function OnlineGameHost({ onLeave }) {
  const { room, me, isHost, members, status, actions } = useOnline();
  const session = room.session;
  const game = getGame(session.gameId);
  const seat = session.players.findIndex((p) => p.id === me.id);
  const spectator = seat < 0;
  const [confirm, setConfirm] = useState(null);
  const matchKey = session.id + ':' + session.turns;
  const over = isSessionOver(game, session);
  const hostMember = members.find((m) => m.host);
  const hostName = hostMember ? hostMember.name : null;

  const recordResult = useMemo(
    () => (gameId, winnerIds, participantIds) => actions.recordGameResult(gameId, winnerIds, participantIds, matchKey),
    [actions, matchKey]
  );
  const online = useMemo(
    () => ({
      me: spectator ? null : session.players[seat],
      seat,
      isHost,
      spectator,
      sendIntent: spectator ? noop : actions.sendIntent,
      endActions: <OnlineEndActions isHost={isHost} hostName={hostName} onAgain={actions.restartGame} onOther={actions.backToLobby} />,
    }),
    [seat, spectator, session.players, isHost, actions, hostName]
  );

  const GameView = game.Component;
  const locked = spectator || isViewLocked(room, me.id);
  const actor = onlineActor(game, session);
  let waiting = typeof actor === 'number' && session.players[actor] ? session.players[actor].name + ' ist dran' : 'Der Host ist am Zug';
  if (over) waiting = isHost ? null : (hostName || 'Der Host') + ' wählt: nochmal oder anderes Spiel';
  const offline = session.players.filter((p) => !members.some((m) => m.id === p.id));
  /* Kopfzeilen-Buttons der Spiele (Pause, Zur Lobby, Beenden): Der Host kann die Partie für alle beenden,
     Mitspieler können nur die Gruppe verlassen. */
  const menu = () => setConfirm(isHost ? (over ? 'other' : 'abort') : 'leave');

  return (
    <div className="relative h-full min-h-0" data-online-game={game.id} data-locked={locked ? 'true' : 'false'} data-spectator={spectator ? 'true' : 'false'}>
      <GameView
        game={game}
        players={session.players}
        player={session.players[session.turnIndex]}
        round={session.round}
        turns={session.turns}
        gameState={session.gameState}
        setGameState={spectator ? noop : actions.setGameState}
        endTurn={spectator ? noop : actions.endTurn}
        pause={menu}
        finish={menu}
        endSession={() => { if (isHost) actions.backToLobby(); }}
        recordGameResult={recordResult}
        online={online}
      />

      {locked && (
        <>
          <div aria-hidden="true" data-online-lock className="absolute inset-x-0 bottom-0 z-30" style={{ top: 'calc(env(safe-area-inset-top) + 64px)' }} />
          {(spectator || waiting) && (
            <div className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 14px)' }}>
              <p role="status" data-online-pill={spectator ? 'spectator' : 'waiting'} className="flex items-center gap-2 rounded-full border border-line bg-ink/95 px-4 py-2.5 text-sm font-bold shadow-lg">
                {spectator
                  ? <><Eye size={16} aria-hidden="true" className="text-accent" /> Du schaust zu{waiting && !over ? ' · ' + waiting : ''}</>
                  : <><Hourglass size={16} aria-hidden="true" className="text-accent" /> {waiting}</>}
              </p>
            </div>
          )}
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
        open={confirm === 'abort' || confirm === 'other'}
        title={confirm === 'abort' ? 'Partie abbrechen?' : 'Anderes Spiel wählen?'}
        message={confirm === 'abort' ? 'Die Partie endet für alle. Die Gruppe landet wieder in der gemeinsamen Spielauswahl.' : 'Alle Handys gehen zurück in die Gruppen-Lobby.'}
        confirmLabel={confirm === 'abort' ? 'Partie abbrechen' : 'Zur Gruppen-Lobby'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); actions.backToLobby(); }}
      />
      <ConfirmSheet
        open={confirm === 'leave'}
        title="Gruppe verlassen?"
        message={'Die Partie läuft für die anderen weiter. Beenden kann sie nur der Host. Mit dem Code ' + room.code + ' kommst du jederzeit zurück.'}
        confirmLabel="Gruppe verlassen"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); onLeave(); }}
      />
    </div>
  );
}

export { OnlineGameHost, OnlineEndActions };
