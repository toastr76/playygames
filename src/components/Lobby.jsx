import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, BookmarkCheck, Check, Ghost, Palette, Play, Plus, Shuffle, Trash2, TriangleAlert, UserRound, X } from 'lucide-react';
import { RulesCard } from './RulesCard.jsx';
import { Button, FOCUS_RING, IconButton } from './ui/Button.jsx';
import { AppHeader, Page } from './ui/Page.jsx';
import { PlayerAvatar } from './ui/PlayerAvatar.jsx';
import { ConfirmSheet, Sheet } from './ui/Sheet.jsx';
import { getGame, playerRangeFor, rangeLabel } from '../games/registry.js';
import { AVATARS, INK_ON_COLOR, LIMITS, PLAYER_COLORS, colorById } from '../lib/config.js';
import { haptic } from '../lib/haptics.js';
import { cx, hexA } from '../lib/utils.js';
import { MAX_PROFILES, cleanName, profileAsPlayer } from '../store/profiles.js';
import { joinRoster, validateRoster } from '../store/roster.js';
import { useStore } from '../store/StoreProvider.jsx';
import { ModeSwitch, OnlinePanel } from './online/OnlinePanel.jsx';

/* ---------- Spieler-Setup ---------- */

function PlayerRow({ player, index, duplicate, popping, isProfile, onPickStyle }) {
  const { actions } = useStore();
  const rowClass = cx('flex items-center gap-2 rounded-2xl border bg-surface p-2', duplicate ? 'border-danger' : 'border-line', popping && 'anim-pop');
  const rowStyle = popping ? { animationDelay: index * 45 + 'ms' } : undefined;

  if (isProfile) {
    return (
      <li className={rowClass} style={rowStyle} data-roster-profile={player.id}>
        <span className="w-5 shrink-0 text-center text-sm font-extrabold tabular-nums text-muted">{index + 1}</span>
        <PlayerAvatar player={player} size={48} />
        <span className="min-w-0 flex-1 px-1">
          <span className="block truncate text-lg font-bold leading-tight">{player.name}</span>
          <span className="block text-xs font-semibold text-muted">Profil</span>
        </span>
        <IconButton label={'Spieler ' + player.name + ' entfernen'} onClick={() => actions.removePlayer(player.id)} className="text-muted">
          <X size={22} aria-hidden="true" />
        </IconButton>
      </li>
    );
  }

  return (
    <li className={rowClass} style={rowStyle}>
      <span className="w-5 shrink-0 text-center text-sm font-extrabold tabular-nums text-muted">{index + 1}</span>
      <button
        type="button"
        onClick={() => onPickStyle(player.id)}
        aria-label={'Farbe und Figur von ' + player.name + ' ändern'}
        className={cx('relative size-12 shrink-0 rounded-full transition active:scale-90', FOCUS_RING)}
      >
        <PlayerAvatar player={player} size={48} />
        <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-raised text-fg ring-2 ring-surface">
          <Palette size={13} aria-hidden="true" />
        </span>
      </button>
      <input
        id={'name-' + player.id}
        type="text"
        value={player.name}
        maxLength={LIMITS.nameMax}
        onChange={(e) => actions.renamePlayer(player.id, e.target.value)}
        onBlur={() => actions.commitName(player.id)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        enterKeyHint="done"
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        aria-label={'Name von Spieler ' + (index + 1)}
        aria-invalid={duplicate || undefined}
        className="selectable h-12 min-w-0 flex-1 rounded-xl border border-transparent bg-raised px-3 text-lg font-bold text-fg outline-none transition-colors placeholder:text-muted focus:border-accent"
      />
      <IconButton label={'Spieler ' + player.name + ' entfernen'} onClick={() => actions.removePlayer(player.id)} className="text-muted">
        <Trash2 size={21} aria-hidden="true" />
      </IconButton>
    </li>
  );
}

function StylePicker({ player, onDone }) {
  const { state, actions } = useStore();
  const color = colorById(player.colorId);
  return (
    <div className="pb-1">
      <div className="mb-4 flex items-center gap-3">
        <PlayerAvatar player={player} size={64} />
        <p className="min-w-0 truncate font-display text-2xl font-extrabold" style={{ color: color.hex }}>{player.name}</p>
      </div>

      <h3 className="mb-2 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Farbe</h3>
      <div className="grid grid-cols-4 gap-2">
        {PLAYER_COLORS.map((c) => {
          const owner = state.players.find((p) => p.colorId === c.id);
          const mine = owner && owner.id === player.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => actions.setColor(player.id, c.id)}
              aria-pressed={!!mine}
              aria-label={c.name + (mine ? ', aktuell gewählt' : owner ? ', vergeben an ' + owner.name + ', tauschen' : '')}
              className={cx('flex h-12 w-full items-center justify-center rounded-2xl transition active:scale-90', FOCUS_RING)}
              style={{ background: c.hex, color: INK_ON_COLOR, boxShadow: mine ? '0 0 0 3px rgb(var(--surface-rgb)), 0 0 0 5px ' + c.hex : undefined }}
            >
              {mine && <Check size={26} strokeWidth={3.2} aria-hidden="true" />}
              {owner && !mine && <ArrowLeftRight size={20} strokeWidth={2.6} aria-hidden="true" className="opacity-70" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted">Eine vergebene Farbe tauscht du mit dem anderen Spieler.</p>

      <h3 className="mb-2 mt-5 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Figur</h3>
      <div className="grid grid-cols-6 gap-2">
        {AVATARS.map((a) => {
          const selected = a.id === player.avatarId;
          const AvatarIcon = a.Icon;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => actions.setAvatar(player.id, a.id)}
              aria-pressed={selected}
              aria-label={a.name}
              className={cx('flex aspect-square min-h-12 items-center justify-center rounded-2xl border-2 transition active:scale-90', selected ? '' : 'border-transparent bg-raised text-fg', FOCUS_RING)}
              style={selected ? { borderColor: color.hex, background: hexA(color.hex, 0.2), color: color.hex } : undefined}
            >
              <AvatarIcon size={26} strokeWidth={2.2} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <Button variant="primary" size="lg" icon={Check} onClick={onDone} className="mt-6">Fertig</Button>
    </div>
  );
}

function ProfileChip({ profile, on, fits, onToggle }) {
  const color = colorById(profile.color);
  return (
    <button
      type="button"
      data-profile={profile.id}
      aria-pressed={on}
      aria-label={profile.name + (on ? ', dabei' : '')}
      disabled={!on && !fits}
      onClick={() => onToggle(profile.id)}
      className={cx(
        'flex h-14 min-w-0 items-center gap-2 rounded-2xl border-2 px-2 text-left transition active:scale-[0.97] disabled:opacity-40',
        on ? '' : 'border-line bg-surface',
        FOCUS_RING
      )}
      style={on ? { borderColor: color.hex, background: hexA(color.hex, 0.16) } : undefined}
    >
      <PlayerAvatar player={profileAsPlayer(profile)} size={36} />
      <span className="min-w-0 flex-1 truncate text-base font-bold">{profile.name}</span>
      {on && <Check size={20} strokeWidth={3} aria-hidden="true" className="shrink-0" style={{ color: color.hex }} />}
    </button>
  );
}

function QuickAddForm({ takenNames, canSave, onGuest, onProfile }) {
  const [name, setName] = useState('');
  const clean = cleanName(name);
  const dup = !!clean && takenNames.some((n) => n.trim().toLowerCase() === clean.toLowerCase());
  return (
    <div className="pb-1">
      <label htmlFor="quick-name" className="mb-1.5 block text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Name</label>
      <input
        id="quick-name"
        type="text"
        value={name}
        maxLength={LIMITS.nameMax}
        autoFocus
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!dup) (clean && canSave ? onProfile : onGuest)(clean); } }}
        enterKeyHint="done"
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        placeholder="Leer lassen für „Gast“"
        aria-invalid={dup || undefined}
        className="selectable h-14 w-full rounded-xl border-2 border-transparent bg-raised px-3 text-lg font-bold text-fg outline-none transition-colors placeholder:text-muted focus:border-accent"
      />
      {dup && <p role="alert" className="mt-1.5 text-sm font-bold text-danger">Dieser Name ist schon vergeben.</p>}
      <div className="mt-4 flex flex-col gap-2">
        <Button variant="primary" size="lg" icon={BookmarkCheck} disabled={!clean || dup || !canSave} onClick={() => onProfile(clean)}>Profil speichern und mitspielen</Button>
        <Button variant="secondary" size="lg" icon={Ghost} disabled={dup} onClick={() => onGuest(clean)}>Als Gast mitspielen</Button>
      </div>
      <p className="mt-3 text-sm leading-snug text-muted">
        {canSave ? 'Profile bleiben gespeichert und zählen im Scoreboard. Gäste gelten nur für diese Runde.' : 'Die Profilliste ist voll. Gäste gelten nur für diese Runde.'}
      </p>
    </div>
  );
}

function SetupScreen({ gameId, onBack, onStarted, onProfiles, onRoom }) {
  const { state, actions } = useStore();
  const game = gameId ? getGame(gameId) : null;
  const range = game ? playerRangeFor(game) : { min: LIMITS.minPlayers, max: LIMITS.maxPlayers };
  const players = state.players;
  const profiles = state.profiles;

  const [mode, setMode] = useState('local');
  const [pickerId, setPickerId] = useState(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [popping, setPopping] = useState(false);
  const popTimer = useRef(null);
  useEffect(() => () => clearTimeout(popTimer.current), []);

  const issue = validateRoster(players, range);
  const nameCounts = useMemo(() => {
    const counts = {};
    players.forEach((p) => {
      const key = p.name.trim().toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [players]);
  const profileIds = useMemo(() => new Set(profiles.map((p) => p.id)), [profiles]);
  const pickerPlayer = players.find((p) => p.id === pickerId) || null;
  const canAdd = players.length < range.max;
  const runningGame = state.session ? getGame(state.session.gameId) : null;

  const doShuffle = () => {
    actions.shuffle();
    haptic(20);
    setPopping(true);
    clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setPopping(false), 800);
  };

  const start = () => {
    setConfirmReplace(false);
    if (game && actions.startGame(game.id)) onStarted();
  };

  const onPrimary = () => {
    if (!game) { onBack(); return; }
    if (state.session) setConfirmReplace(true);
    else start();
  };

  const modeSwitch = onRoom ? <ModeSwitch mode={mode} onChange={setMode} /> : null;

  if (mode === 'online') {
    return (
      <Page
        header={
          <>
            <AppHeader title={game ? game.title : 'Online-Raum'} subtitle="Online-Raum · mehrere Handys" onBack={onBack} />
            {modeSwitch}
          </>
        }
      >
        <OnlinePanel game={game} onEnter={onRoom} />
      </Page>
    );
  }

  return (
    <Page
      header={
        <>
          <AppHeader
            title="Spieler"
            subtitle={game ? game.title + ' · ' + rangeLabel(range) : rangeLabel(range)}
            onBack={onBack}
          />
          {modeSwitch}
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3">
            <p className="min-w-0 whitespace-nowrap pl-1 text-sm font-bold tabular-nums text-muted">{players.length} von {range.max}</p>
            <Button variant="secondary" icon={Shuffle} fit disabled={players.length < 2} onClick={doShuffle}>Reihenfolge mischen</Button>
          </div>
        </>
      }
      footer={
        <div className="flex flex-col gap-2">
          {issue && (
            <p role="alert" className="flex items-start gap-2 text-sm font-bold text-danger">
              <TriangleAlert size={18} aria-hidden="true" className="mt-px shrink-0" /> {issue}
            </p>
          )}
          <Button variant="primary" size="xl" icon={game ? Play : Check} disabled={!!issue} onClick={onPrimary}>
            {game ? 'Spiel starten' : 'Fertig'}
          </Button>
        </div>
      }
    >
      {game && game.rules.length > 0 && <RulesCard game={game} />}

      <section aria-label="Gespeicherte Profile" className="mb-4">
        <div className="mb-1 flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Profile antippen</h2>
          <button type="button" onClick={onProfiles} className={cx('flex h-12 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-accent', FOCUS_RING)}>
            <UserRound size={16} aria-hidden="true" /> Verwalten
          </button>
        </div>
        {profiles.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-3 py-3 text-sm leading-snug text-muted">
            Noch keine Profile. Mit „Schnelles Profil / Gast“ legst du eins in Sekunden an. Profile zählen im Scoreboard, Gäste nicht.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {profiles.map((p) => {
              const on = players.some((pl) => pl.id === p.id);
              return (
                <ProfileChip
                  key={p.id}
                  profile={p}
                  on={on}
                  fits={joinRoster(players, p, profiles, range.max) !== players}
                  onToggle={(id) => actions.toggleProfile(id, range.max)}
                />
              );
            })}
          </div>
        )}
      </section>

      <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Reihenfolge</h2>
      {players.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-3 py-4 text-center text-sm text-muted">
          Noch niemand dabei. Tippe oben ein Profil an oder nimm einen Gast dazu.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {players.map((p, i) => (
            <PlayerRow
              key={p.id}
              player={p}
              index={i}
              isProfile={profileIds.has(p.id)}
              duplicate={nameCounts[p.name.trim().toLowerCase()] > 1}
              popping={popping}
              onPickStyle={setPickerId}
            />
          ))}
        </ul>
      )}

      {canAdd ? (
        <Button variant="ghost" size="lg" icon={Plus} onClick={() => setQuickOpen(true)} className="mt-2 border-2 border-dashed border-line">
          Schnelles Profil / Gast
        </Button>
      ) : (
        <p className="mt-3 text-center text-sm text-muted">Mehr als {range.max} Spieler sind hier nicht möglich.</p>
      )}

      <Sheet open={!!pickerPlayer} onClose={() => setPickerId(null)} title="Farbe und Figur">
        {pickerPlayer && <StylePicker player={pickerPlayer} onDone={() => setPickerId(null)} />}
      </Sheet>

      <Sheet open={quickOpen} onClose={() => setQuickOpen(false)} title="Schnell mitspielen">
        {quickOpen && (
          <QuickAddForm
            takenNames={players.map((p) => p.name).concat(profiles.map((p) => p.name))}
            canSave={profiles.length < MAX_PROFILES}
            onGuest={(name) => { actions.addGuest(name, range.max); setQuickOpen(false); }}
            onProfile={(name) => { actions.quickProfile(name, range.max); setQuickOpen(false); }}
          />
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmReplace}
        title="Neues Spiel starten?"
        message={'Das laufende Spiel' + (runningGame ? ' (' + runningGame.title + ')' : '') + ' wird dabei durch das neue ersetzt.'}
        confirmLabel="Neues Spiel starten"
        onCancel={() => setConfirmReplace(false)}
        onConfirm={start}
      />
    </Page>
  );
}

export { PlayerRow, StylePicker, ProfileChip, QuickAddForm, SetupScreen };
