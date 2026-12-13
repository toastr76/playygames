import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Crown, Eye, LogOut, Play, Trophy, UserRound } from 'lucide-react';
import { cx, hexA } from '../../lib/utils.js';
import { colorById } from '../../lib/config.js';
import { getGame, getGames, playerRangeFor, rangeLabel } from '../../games/registry.js';
import { Button, FOCUS_RING } from '../ui/Button.jsx';
import { AppHeader, Page } from '../ui/Page.jsx';
import { PlayerAvatar } from '../ui/PlayerAvatar.jsx';
import { RulesCard } from '../RulesCard.jsx';
import { GameTile } from '../HomeScreen.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';
import { activeSeats, groupFit } from '../../online/authority.js';
import { OnlinePanel, OnlineUnavailable } from './OnlinePanel.jsx';
import { OnlineGameHost } from './OnlineGameHost.jsx';
import { GroupBar } from './GroupBar.jsx';
import { Wifi, WifiOff } from 'lucide-react';

const STATUS_TEXT = { connecting: 'Verbinde …', reconnecting: 'Verbindung wird wiederhergestellt …', connected: 'Verbunden', idle: 'Getrennt' };

function ConnectionBadge({ status }) {
  const ok = status === 'connected';
  return (
    <span
      role="status"
      data-online-status={status}
      className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold', ok ? 'border-[#3DDC97]/50 text-[#3DDC97]' : 'border-danger/50 text-danger')}
    >
      {ok ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
      {ok ? 'Online' : 'Offline'}
    </span>
  );
}

/* Hinweis auf der Kachel, wenn die Gruppengröße nicht passt. */
function fitNote(game, n) {
  const range = playerRangeFor(game);
  const fit = groupFit(game, n);
  if (fit === 'few') return 'Ab ' + range.min + ' Spielern';
  if (fit === 'many') return range.max + ' spielen, Rest schaut zu';
  return null;
}

/* Gruppen-Lobby: gemeinsame Spielübersicht. Nur der Host wählt, alle sehen dieselben Kacheln. */
function GroupLobby({ onProfiles, onScoreboard, onLeft }) {
  const { room, members, isHost, status, notice, actions } = useOnline();
  const n = members.length;
  const host = members.find((m) => m.host);
  const games = getGames().filter((g) => g.status === 'ready');
  return (
    <Page header={<GroupBar onLeft={onLeft} />}>
      <div className="flex flex-col gap-4" data-group-lobby>
        {notice && <p className="rounded-2xl border border-line bg-surface px-3 py-2 text-sm font-semibold">{notice}</p>}
        <p role="status" className="rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm font-semibold leading-snug">
          {isHost
            ? <>Du bist Host: Tippe ein Spiel an. <span className="text-muted">Alle {n} Handys sehen deine Auswahl.</span></>
            : <><Crown size={14} aria-hidden="true" className="mr-1 inline align-[-2px] text-accent" />{host ? host.name : 'Der Host'} wählt das nächste Spiel …</>}
        </p>
        <div>
          <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Spiel wählen · {n} in der Gruppe</h2>
          <div className="grid grid-cols-2 gap-3">
            {games.map((g) => {
              const fit = groupFit(g, n);
              return (
                <GameTile
                  key={g.id}
                  game={g}
                  note={fitNote(g, n)}
                  dimmed={fit === 'few'}
                  disabled={!isHost || fit === 'few' || status !== 'connected'}
                  onPick={() => actions.selectGame(g.id)}
                />
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" icon={UserRound} onClick={onProfiles}>Profile</Button>
          <Button variant="secondary" icon={Trophy} onClick={onScoreboard}>Scoreboard</Button>
        </div>
        {room && <p className="px-2 text-center text-xs text-muted">Die Gruppe bleibt bestehen: Nach jedem Spiel geht es hier weiter, ohne neuen Code.</p>}
      </div>
    </Page>
  );
}

/* Setup: Host stellt Regeln und Mitspieler ein, alle anderen sehen es live. */
function GroupSetup({ onLeft }) {
  const { room, members, isHost, me, status, actions } = useOnline();
  const game = getGame(room.gameId);
  const range = playerRangeFor(game);
  const seated = activeSeats(room, members);
  const seatedIds = seated.map((m) => m.id);
  const fit = groupFit(game, members.length);
  const count = seated.length;
  const issue = count < range.min ? 'Noch ' + (range.min - count) + ' Spieler nötig (' + rangeLabel(range) + ').' : null;
  const iPlay = seatedIds.indexOf(me.id) >= 0;

  return (
    <Page
      header={
        <>
          <GroupBar onLeft={onLeft} />
          <div className="flex shrink-0 items-center gap-3 px-4 pb-2">
            {isHost && (
              <button type="button" onClick={actions.backToLobby} aria-label="Anderes Spiel wählen" className={cx('flex size-11 shrink-0 items-center justify-center rounded-2xl bg-raised', FOCUS_RING)} data-setup-back>
                <ArrowLeft size={22} aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0">
              <h1 data-setup-game={game.id} className="truncate font-display text-2xl font-extrabold leading-tight" style={{ color: game.accent }}>{game.title}</h1>
              <p className="truncate text-sm text-muted">{isHost ? 'Du bereitest das Spiel vor' : 'Der Host bereitet das Spiel vor'} · {rangeLabel(range)}</p>
            </div>
          </div>
        </>
      }
      footer={
        <div className="flex flex-col gap-2">
          {isHost ? (
            <>
              {issue && <p role="alert" className="text-center text-sm font-bold text-danger">{issue}</p>}
              <Button variant="primary" size="xl" icon={Play} disabled={!!issue || status !== 'connected'} onClick={actions.startGame} data-room-start>
                Spiel starten · {count} Spieler
              </Button>
            </>
          ) : (
            <p data-setup-wait className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-center font-bold text-muted">
              {iPlay ? 'Du spielst mit. Warte auf den Start …' : <><Eye size={18} aria-hidden="true" /> Du schaust diese Runde zu.</>}
            </p>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <section aria-label="Wer spielt mit?">
          <h2 className="mb-1 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Wer spielt mit? · {count} von {range.max}</h2>
          {fit === 'many' && (
            <p className="mb-2 px-1 text-[13px] leading-snug text-muted">
              {isHost ? 'Tippe an, wer diese Runde spielt. Die anderen schauen live zu.' : 'Die Gruppe ist größer als das Spiel. Wer nicht mitspielt, schaut live zu.'}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {members.map((m) => {
              const on = seatedIds.indexOf(m.id) >= 0;
              const c = colorById(m.colorId);
              const locked = m.id === room.hostId;
              const full = !on && count >= range.max;
              const canToggle = isHost && !locked && !full;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    data-seat={m.id}
                    aria-pressed={on}
                    disabled={!canToggle}
                    onClick={() => actions.toggleSeat(m.id)}
                    className={cx('flex w-full items-center gap-3 rounded-2xl border-2 p-2 pr-3 text-left transition disabled:cursor-default', on ? 'border-transparent' : 'border-dashed border-line opacity-60', canToggle && 'active:scale-[0.98]', FOCUS_RING)}
                    style={on ? { background: 'linear-gradient(90deg, ' + hexA(c.hex, 0.18) + ', transparent 65%), rgb(var(--surface-rgb))' } : undefined}
                  >
                    <PlayerAvatar player={m} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-bold">{m.name}{m.id === me.id && <span className="ml-1.5 text-sm font-semibold text-muted">(du)</span>}</span>
                      <span className="block text-xs font-semibold text-muted">{locked ? 'Host · spielt immer mit' : on ? 'Spielt mit' : 'Schaut zu'}</span>
                    </span>
                    {on ? <Check size={22} aria-hidden="true" className="text-accent" /> : <Eye size={20} aria-hidden="true" className="text-muted" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {game.rules.length > 0 && (
          <div data-setup-rules>
            <RulesCard game={game} playerCount={count} values={isHost ? undefined : room.rules} readOnly={!isHost} />
          </div>
        )}
        {!isHost && <p className="px-1 text-sm leading-snug text-muted">Regeln wählt der Host, du siehst sie hier live. Im Online-Modus sieht jeder nur seine eigenen geheimen Infos.</p>}
      </div>
    </Page>
  );
}

function Connecting({ code, status, onLeave }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Page header={<AppHeader title={'Gruppe ' + code} subtitle={STATUS_TEXT[status] || 'Verbinde …'} right={<ConnectionBadge status={status} />} />}>
      <div className="flex flex-col items-center gap-4 pt-16 text-center">
        <span className="size-10 animate-spin rounded-full border-4 border-line border-t-accent" aria-hidden="true" />
        <p className="font-display text-2xl font-extrabold">{status === 'connected' ? 'Warte auf den Host …' : 'Verbinde mit Gruppe ' + code + ' …'}</p>
        {slow && <p className="max-w-[300px] text-sm leading-snug text-muted">Dauert es länger? Prüfe den Code. Der Host muss die App geöffnet haben, dann geht es automatisch weiter.</p>}
        <Button variant="secondary" icon={LogOut} fit onClick={onLeave} className="mt-4 px-5">Abbrechen</Button>
      </div>
    </Page>
  );
}

/* Online-Gruppe: Erstellen/Beitreten, Verbinden, Gruppen-Lobby, Setup oder laufendes Spiel.
   mode: 'create' | 'join' für das Formular, solange man in keiner Gruppe ist. onHome: zurück zum Startbildschirm. */
function RoomScreen({ onHome, mode, onProfiles, onScoreboard }) {
  const online = useOnline();
  const leaveNow = () => { online.actions.leaveRoom(); onHome(); };

  if (!online.available) {
    return <Page header={<AppHeader title="Online-Gruppe" onBack={onHome} />}><OnlineUnavailable /></Page>;
  }
  if (!online.active) {
    const join = mode === 'join' || (!mode && !!online.initialCode);
    return (
      <Page header={<AppHeader title={join ? 'Gruppe beitreten' : 'Gruppe erstellen'} subtitle="Mehrere Handys, viele Spiele" onBack={onHome} />}>
        <OnlinePanel initialTab={join ? 'join' : 'create'} initialCode={online.initialCode} onEnter={() => {}} />
      </Page>
    );
  }
  if (!online.room) return <Connecting code={online.active.code} status={online.status} onLeave={leaveNow} />;
  if (online.room.status === 'playing') return <OnlineGameHost onLeave={leaveNow} />;
  if (online.room.status === 'setup') return <GroupSetup onLeft={onHome} />;
  return <GroupLobby onProfiles={onProfiles} onScoreboard={onScoreboard} onLeft={onHome} />;
}

export { RoomScreen, ConnectionBadge };
