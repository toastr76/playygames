import { useState } from 'react';
import { ChevronRight, Dices, Play, Save, Trash2, TriangleAlert, Trophy, UserRound, Users } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from './ui/Button.jsx';
import { Page } from './ui/Page.jsx';
import { AvatarStack, PlayerAvatar } from './ui/PlayerAvatar.jsx';
import { ConfirmSheet } from './ui/Sheet.jsx';
import { describeSession, getGame, getGames, playerRangeFor, rangeLabel } from '../games/registry.js';
import { cx, hexA, timeAgo } from '../lib/utils.js';
import { safeStorage } from '../store/storage.js';
import { useStore } from '../store/StoreProvider.jsx';
import { Globe, LogIn, Wifi } from 'lucide-react';

/* Online-Gruppe: note (Hinweis statt Spielerzahl, z. B. "Ab 3 Spielern"), dimmed (abgedunkelt),
   disabled (nicht antippbar, z. B. für Mitspieler), selected (Host bereitet dieses Spiel vor). */
function GameTile({ game, onPick, note, dimmed, disabled, selected }) {
  const Cover = game.Cover;
  const range = playerRangeFor(game);
  return (
    <button
      type="button"
      onClick={() => { if (!disabled && onPick) onPick(game); }}
      aria-disabled={disabled || undefined}
      data-game-tile={game.id}
      data-dimmed={dimmed ? 'true' : undefined}
      className={cx(
        'relative flex min-h-[220px] flex-col overflow-hidden rounded-3xl border bg-surface p-3 text-left transition',
        !disabled && 'active:scale-[0.97]',
        dimmed && 'opacity-45 saturate-50',
        selected ? 'border-accent ring-2 ring-accent' : 'border-line',
        FOCUS_RING
      )}
      style={{ backgroundImage: 'radial-gradient(95% 62% at 50% 0%, ' + hexA(game.accent, 0.24) + ', transparent 72%)' }}
    >
      {game.status !== 'ready' && (
        <span className="absolute right-2.5 top-2.5 rounded-full border border-line bg-ink/70 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-muted">In Arbeit</span>
      )}
      <div className="flex flex-1 items-center justify-center pb-2 pt-5">
        <Cover className="h-[112px] w-full" />
      </div>
      <h3 className="font-display text-xl font-extrabold leading-tight">{game.title}</h3>
      <p className="text-sm text-muted">{game.tagline}</p>
      <p className="mt-2 flex items-center gap-1.5 text-sm font-bold tabular-nums" style={{ color: game.accent }}>
        <Users size={16} aria-hidden="true" /> {note || rangeLabel(range)}
      </p>
    </button>
  );
}

function ResumeBanner({ session, onResume, onDiscard }) {
  const game = getGame(session.gameId);
  const current = session.players[session.turnIndex];
  return (
    <section className="rounded-3xl border border-accent/60 bg-accent/10 p-4" aria-label="Laufendes Spiel">
      <div className="flex items-center gap-3">
        <PlayerAvatar player={current} size={52} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-accent">Spiel fortsetzen</p>
          <p className="truncate font-display text-2xl font-extrabold leading-tight">{game.title}</p>
          <p className="truncate text-sm text-muted">{describeSession(game, session)} · {timeAgo(session.updatedAt)}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" size="lg" icon={Play} onClick={onResume}>Fortsetzen</Button>
        <IconButton label="Spielstand verwerfen" onClick={onDiscard} className="size-14 border border-line bg-raised">
          <Trash2 size={22} aria-hidden="true" />
        </IconButton>
      </div>
    </section>
  );
}

/* Online-Gruppe: mehrere Handys, ein Raum für beliebig viele Spiele nacheinander. */
function OnlineGroupCard({ onRoom }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-4" aria-label="Online-Gruppe" data-online-group-card>
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Wifi size={24} strokeWidth={2.4} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold leading-tight">Online-Gruppe</h2>
          <p className="text-sm leading-snug text-muted">Jeder mit eigenem Handy. Einmal einladen, dann Spiel für Spiel zusammen.</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="primary" icon={Globe} onClick={() => onRoom('create')} data-group-create>Gruppe erstellen</Button>
        <Button variant="secondary" icon={LogIn} onClick={() => onRoom('join')} data-group-join>Gruppe beitreten</Button>
      </div>
    </section>
  );
}

function HomeScreen({ onPickGame, onEditPlayers, onResume, onProfiles, onScoreboard, onRoom }) {
  const { state, actions } = useStore();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const persistent = safeStorage.isPersistent();
  const names = state.players.map((p) => p.name).join(', ');

  return (
    <Page
      header={
        <header className="flex shrink-0 items-center gap-3 px-5 pb-3 pt-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-onaccent">
            <Dices size={28} strokeWidth={2.3} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-extrabold leading-none tracking-tight">Pass <span className="text-accent">&amp;</span> Play</h1>
            <p className="mt-1 truncate text-sm text-muted">Ein Handy, die ganze Runde</p>
          </div>
        </header>
      }
    >
      <div className="flex flex-col gap-4">
        {onRoom && <OnlineGroupCard onRoom={onRoom} />}
        {state.session && (
          <ResumeBanner session={state.session} onResume={onResume} onDiscard={() => setConfirmDiscard(true)} />
        )}

        <button
          type="button"
          onClick={onEditPlayers}
          className={cx('flex min-h-[72px] w-full items-center gap-3 rounded-3xl border border-line bg-surface p-3 text-left transition active:scale-[0.98]', FOCUS_RING)}
        >
          <AvatarStack players={state.players} />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{state.players.length === 0 ? 'Wer spielt mit?' : state.players.length + (state.players.length === 1 ? ' Spieler' : ' Spieler')}</span>
            <span className="block truncate text-sm text-muted">{names || 'Tippe, um Spieler zu wählen'}</span>
          </span>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised">
            <ChevronRight size={22} aria-hidden="true" />
          </span>
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onProfiles}
            className={cx('flex h-14 min-w-0 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 text-left transition active:scale-[0.97]', FOCUS_RING)}
          >
            <UserRound size={22} strokeWidth={2.3} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-bold">Profile</span>
              <span className="block truncate text-xs text-muted">{state.profiles.length === 0 ? 'Anlegen' : state.profiles.length + ' gespeichert'}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={onScoreboard}
            className={cx('flex h-14 min-w-0 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 text-left transition active:scale-[0.97]', FOCUS_RING)}
          >
            <Trophy size={22} strokeWidth={2.3} aria-hidden="true" className="shrink-0 text-accent" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-bold">Scoreboard</span>
              <span className="block truncate text-xs text-muted">Rangliste</span>
            </span>
          </button>
        </div>

        <div>
          <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Spiel wählen</h2>
          <div className="grid grid-cols-2 gap-3">
            {getGames().map((game) => <GameTile key={game.id} game={game} onPick={onPickGame} />)}
          </div>
        </div>

        <p className="flex items-center justify-center gap-1.5 px-2 text-center text-xs text-muted">
          {persistent
            ? <><Save size={13} aria-hidden="true" /> Spieler, Profile, Statistik und Spielstand werden automatisch auf diesem Gerät gespeichert.</>
            : <><TriangleAlert size={13} aria-hidden="true" /> Speichern ist hier nicht möglich. Der Stand gilt nur, solange die Seite offen ist.</>}
        </p>
      </div>

      <ConfirmSheet
        open={confirmDiscard}
        title="Spielstand verwerfen?"
        message="Das laufende Spiel wird gelöscht und lässt sich nicht wiederherstellen."
        confirmLabel="Spielstand verwerfen"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => { actions.clearSession(); setConfirmDiscard(false); }}
      />
    </Page>
  );
}

export { GameTile, ResumeBanner, OnlineGroupCard, HomeScreen };
