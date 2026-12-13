import { Check } from 'lucide-react';
import { AVATARS, INK_ON_COLOR, LIMITS, PLAYER_COLORS, colorById } from '../../lib/config.js';
import { cx, hexA } from '../../lib/utils.js';
import { FOCUS_RING } from '../ui/Button.jsx';
import { PlayerAvatar } from '../ui/PlayerAvatar.jsx';
import { useStore } from '../../store/StoreProvider.jsx';
import { profileAsPlayer } from '../../store/profiles.js';

/* "Wer bist du?" für den Online-Raum: Name, Farbe, Figur. Ein angetipptes Profil übernimmt dessen ID,
   damit Siege auf diesem Gerät beim Profil landen. Wird der Name danach geändert, gilt die Geräte-ID. */
function IdentityForm({ value, onChange, deviceId }) {
  const { state } = useStore();
  const color = colorById(value.colorId);
  const set = (patch) => onChange({ ...value, ...patch });
  const fromProfile = state.profiles.find((p) => p.id === value.id) || null;

  return (
    <div>
      {state.profiles.length > 0 && (
        <>
          <h3 className="mb-2 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Profil übernehmen</h3>
          <div className="hand-scroll -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
            {state.profiles.map((p) => {
              const on = p.id === value.id;
              const c = colorById(p.color);
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ id: p.id, name: p.name, colorId: p.color, avatarId: p.avatar })}
                  className={cx('flex h-12 shrink-0 items-center gap-2 rounded-2xl border-2 pl-1.5 pr-3 font-bold transition active:scale-[0.97]', on ? '' : 'border-line bg-surface', FOCUS_RING)}
                  style={on ? { borderColor: c.hex, background: hexA(c.hex, 0.16) } : undefined}
                >
                  <PlayerAvatar player={profileAsPlayer(p)} size={32} />
                  {p.name}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="mb-3 flex items-center gap-3">
        <PlayerAvatar player={{ id: value.id, name: value.name, colorId: value.colorId, avatarId: value.avatarId }} size={56} />
        <div className="min-w-0 flex-1">
          <label htmlFor="online-name" className="mb-1 block text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Dein Name</label>
          <input
            id="online-name"
            type="text"
            value={value.name}
            maxLength={LIMITS.nameMax}
            onChange={(e) => set({ name: e.target.value, id: fromProfile ? deviceId : value.id })}
            enterKeyHint="done"
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            placeholder="z. B. Anna"
            className="selectable h-12 w-full rounded-xl border-2 border-transparent bg-raised px-3 text-lg font-bold text-fg outline-none transition-colors placeholder:text-muted focus:border-accent"
          />
        </div>
      </div>
      {fromProfile && <p className="-mt-1 mb-2 text-xs font-semibold text-muted">Siege zählen auf diesem Gerät für dein Profil „{fromProfile.name}“.</p>}

      <h3 className="mb-2 mt-3 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Farbe</h3>
      <div className="grid grid-cols-8 gap-1.5">
        {PLAYER_COLORS.map((c) => {
          const on = c.id === value.colorId;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              aria-label={c.name}
              onClick={() => set({ colorId: c.id })}
              className={cx('flex aspect-square items-center justify-center rounded-xl transition active:scale-90', FOCUS_RING)}
              style={{ background: c.hex, color: INK_ON_COLOR, boxShadow: on ? '0 0 0 3px rgb(var(--surface-rgb)), 0 0 0 5px ' + c.hex : undefined }}
            >
              {on && <Check size={20} strokeWidth={3.2} aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <h3 className="mb-2 mt-4 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Figur</h3>
      <div className="grid grid-cols-6 gap-1.5">
        {AVATARS.map((a) => {
          const on = a.id === value.avatarId;
          const AvatarIcon = a.Icon;
          return (
            <button
              key={a.id}
              type="button"
              aria-pressed={on}
              aria-label={a.name}
              onClick={() => set({ avatarId: a.id })}
              className={cx('flex aspect-square min-h-11 items-center justify-center rounded-xl border-2 transition active:scale-90', on ? '' : 'border-transparent bg-raised text-fg', FOCUS_RING)}
              style={on ? { borderColor: color.hex, background: hexA(color.hex, 0.2), color: color.hex } : undefined}
            >
              <AvatarIcon size={24} strokeWidth={2.2} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export { IdentityForm };
