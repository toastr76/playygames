import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import { Button, FOCUS_RING } from './ui/Button.jsx';
import { AppHeader, Page } from './ui/Page.jsx';
import { PlayerAvatar } from './ui/PlayerAvatar.jsx';
import { ConfirmSheet, Sheet } from './ui/Sheet.jsx';
import { getGames } from '../games/registry.js';
import { AVATARS, INK_ON_COLOR, LIMITS, PLAYER_COLORS, colorById } from '../lib/config.js';
import { cx, hexA } from '../lib/utils.js';
import { MAX_PROFILES, cleanName, profileAsPlayer, profileNameIssue, suggestStyle } from '../store/profiles.js';
import { profileTotals } from '../store/scoreboard.js';
import { useStore } from '../store/StoreProvider.jsx';

/* ---------- Profile ---------- */

function ChoiceGrid({ label, children, cols = 6 }) {
  return (
    <>
      <h3 className="mb-2 mt-5 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">{label}</h3>
      <div className={cols === 4 ? 'grid grid-cols-4 gap-2' : 'grid grid-cols-6 gap-2'}>{children}</div>
    </>
  );
}

function ProfileForm({ initial, onSave, onDelete }) {
  const { state } = useStore();
  const [name, setName] = useState(initial ? initial.name : '');
  const [color, setColor] = useState(() => (initial ? initial.color : suggestStyle(state.profiles).color));
  const [avatar, setAvatar] = useState(() => (initial ? initial.avatar : suggestStyle(state.profiles).avatar));
  const issue = profileNameIssue(name, state.profiles, initial ? initial.id : undefined);
  const accent = colorById(color).hex;
  const preview = { id: 'preview', name: cleanName(name) || 'Neues Profil', colorId: color, avatarId: avatar };

  const submit = () => {
    if (issue) return;
    onSave({ id: initial ? initial.id : undefined, name: cleanName(name), color, avatar });
  };

  return (
    <div className="pb-1">
      <div className="mb-4 flex items-center gap-3">
        <PlayerAvatar player={preview} size={64} />
        <p className="min-w-0 truncate font-display text-2xl font-extrabold" style={{ color: accent }}>{preview.name}</p>
      </div>

      <label htmlFor="profile-name" className="mb-1.5 block text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Name</label>
      <input
        id="profile-name"
        type="text"
        value={name}
        maxLength={LIMITS.nameMax}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
        enterKeyHint="done"
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        placeholder="z. B. Anna"
        aria-invalid={(!!name && !!issue) || undefined}
        className="selectable h-14 w-full rounded-xl border-2 border-transparent bg-raised px-3 text-lg font-bold text-fg outline-none transition-colors placeholder:text-muted focus:border-accent"
      />
      {name && issue && <p role="alert" className="mt-1.5 text-sm font-bold text-danger">{issue}</p>}

      <ChoiceGrid label="Farbe" cols={4}>
        {PLAYER_COLORS.map((c) => {
          const on = c.id === color;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setColor(c.id)}
              aria-pressed={on}
              aria-label={c.name}
              className={cx('flex h-12 w-full items-center justify-center rounded-2xl transition active:scale-90', FOCUS_RING)}
              style={{ background: c.hex, color: INK_ON_COLOR, boxShadow: on ? '0 0 0 3px rgb(var(--surface-rgb)), 0 0 0 5px ' + c.hex : undefined }}
            >
              {on && <Check size={26} strokeWidth={3.2} aria-hidden="true" />}
            </button>
          );
        })}
      </ChoiceGrid>

      <ChoiceGrid label="Figur">
        {AVATARS.map((a) => {
          const on = a.id === avatar;
          const AvatarIcon = a.Icon;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => setAvatar(a.id)}
              aria-pressed={on}
              aria-label={a.name}
              className={cx('flex aspect-square min-h-12 items-center justify-center rounded-2xl border-2 transition active:scale-90', on ? '' : 'border-transparent bg-raised text-fg', FOCUS_RING)}
              style={on ? { borderColor: accent, background: hexA(accent, 0.2), color: accent } : undefined}
            >
              <AvatarIcon size={26} strokeWidth={2.2} aria-hidden="true" />
            </button>
          );
        })}
      </ChoiceGrid>

      <div className="mt-6 flex flex-col gap-2">
        <Button variant="primary" size="lg" icon={Check} disabled={!!issue} onClick={submit}>{initial ? 'Speichern' : 'Profil anlegen'}</Button>
        {initial && <Button variant="danger" size="lg" icon={Trash2} onClick={onDelete}>Profil löschen</Button>}
      </div>
    </div>
  );
}

function ProfilesScreen({ onBack }) {
  const { state, actions } = useStore();
  const gameIds = getGames().map((g) => g.id);
  const [editor, setEditor] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const full = state.profiles.length >= MAX_PROFILES;

  return (
    <Page
      header={<AppHeader title="Profile" subtitle={state.profiles.length + ' von ' + MAX_PROFILES + ' gespeichert'} onBack={onBack} />}
      footer={
        <div className="flex flex-col gap-2">
          {full && <p className="text-center text-sm font-bold text-danger">Mehr als {MAX_PROFILES} Profile sind nicht möglich.</p>}
          <Button variant="primary" size="xl" icon={Plus} disabled={full} onClick={() => setEditor({ profile: null })}>Neues Profil</Button>
        </div>
      }
    >
      {state.profiles.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface px-5 py-8 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-raised"><UserRound size={32} aria-hidden="true" className="text-accent" /></span>
          <h2 className="font-display text-xl font-extrabold">Noch keine Profile</h2>
          <p className="text-sm leading-relaxed text-muted">Lege Profile einmal an und tippe sie vor jedem Spiel nur noch an. Ihre Siege landen automatisch im Scoreboard.</p>
        </section>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.profiles.map((p) => {
            const totals = profileTotals(state.stats, p.id, gameIds);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  data-profile-edit={p.id}
                  aria-label={'Profil ' + p.name + ' bearbeiten'}
                  onClick={() => setEditor({ profile: p })}
                  className={cx('flex min-h-[68px] w-full items-center gap-3 rounded-2xl border border-line bg-surface p-2 pr-3 text-left transition active:scale-[0.98]', FOCUS_RING)}
                >
                  <PlayerAvatar player={profileAsPlayer(p)} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-bold">{p.name}</span>
                    <span className="block truncate text-sm text-muted">
                      {totals.gamesPlayed === 0 ? 'Noch keine Partien' : totals.wins + (totals.wins === 1 ? ' Sieg' : ' Siege') + ' · ' + totals.gamesPlayed + (totals.gamesPlayed === 1 ? ' Partie' : ' Partien')}
                    </span>
                  </span>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised"><Pencil size={19} aria-hidden="true" /></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Sheet open={!!editor} onClose={() => setEditor(null)} title={editor && editor.profile ? 'Profil bearbeiten' : 'Neues Profil'}>
        {editor && (
          <ProfileForm
            key={editor.profile ? editor.profile.id : 'new'}
            initial={editor.profile}
            onSave={(p) => { actions.saveProfile(p); setEditor(null); }}
            onDelete={() => { setConfirmDelete(editor.profile); setEditor(null); }}
          />
        )}
      </Sheet>

      <ConfirmSheet
        open={!!confirmDelete}
        title="Profil löschen?"
        message={confirmDelete ? '„' + confirmDelete.name + '“ wird zusammen mit allen Siegen und Partien gelöscht. Das lässt sich nicht rückgängig machen.' : ''}
        confirmLabel="Profil löschen"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => { actions.deleteProfile(confirmDelete.id); setConfirmDelete(null); }}
      />
    </Page>
  );
}

export { ChoiceGrid, ProfileForm, ProfilesScreen };
