import { useState } from 'react';
import { Globe, LogIn, TriangleAlert } from 'lucide-react';
import { cx } from '../../lib/utils.js';
import { cleanName } from '../../store/profiles.js';
import { Button, FOCUS_RING } from '../ui/Button.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';
import { CODE_LENGTH, normalizeRoomCode } from '../../online/authority.js';
import { IdentityForm } from './IdentityForm.jsx';

function OnlineUnavailable() {
  return (
    <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface px-5 py-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-raised"><TriangleAlert size={30} aria-hidden="true" className="text-accent" /></span>
      <h2 className="font-display text-xl font-extrabold">Online-Modus nicht eingerichtet</h2>
      <p className="text-sm leading-relaxed text-muted">
        Für Online-Gruppen braucht die App ein Supabase-Projekt: <span className="font-bold text-fg">VITE_SUPABASE_URL</span> und <span className="font-bold text-fg">VITE_SUPABASE_ANON_KEY</span> setzen (siehe .env.example). Der Lokal-Modus funktioniert weiterhin.
      </p>
    </section>
  );
}

/* Gruppe erstellen oder beitreten. Das Spiel wählt der Host danach in der Gruppen-Lobby. */
function OnlinePanel({ onEnter, initialCode, initialTab }) {
  const online = useOnline();
  const [tab, setTab] = useState(initialTab || (initialCode ? 'join' : 'create'));
  const [identity, setIdentity] = useState(() => online.actions.identityDefaults());
  const [code, setCode] = useState(initialCode || '');

  if (!online.available) return <OnlineUnavailable />;

  const name = cleanName(identity.name);
  const codeOk = code.length === CODE_LENGTH;
  const create = () => { if (name && online.actions.createRoom({ ...identity, name })) onEnter(); };
  const join = () => { if (name && codeOk && online.actions.joinRoom(code, { ...identity, name })) onEnter(); };

  return (
    <div className="flex flex-col gap-4 pb-2">
      {online.active && (
        <p className="rounded-2xl border border-accent/60 bg-accent/10 px-3 py-2.5 text-sm font-semibold leading-snug">
          Du bist noch in der Gruppe <span className="font-extrabold text-accent">{online.active.code}</span>. Eine neue Gruppe ersetzt sie.
        </p>
      )}

      <div role="tablist" aria-label="Online-Gruppe" className="grid grid-cols-2 gap-2">
        {[{ id: 'create', label: 'Gruppe erstellen', Icon: Globe }, { id: 'join', label: 'Beitreten', Icon: LogIn }].map(({ id, label, Icon }) => {
          const on = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              data-online-tab={id}
              onClick={() => setTab(id)}
              className={cx('flex h-12 items-center justify-center gap-2 rounded-2xl border-2 text-base font-bold transition active:scale-[0.97]', on ? 'border-accent bg-accent/15 text-fg' : 'border-line bg-surface text-muted', FOCUS_RING)}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </button>
          );
        })}
      </div>

      {tab === 'join' && (
        <section>
          <label htmlFor="room-code" className="mb-1.5 block text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Raum-Code</label>
          <input
            id="room-code"
            type="text"
            inputMode="text"
            value={code}
            onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="z. B. K7QM"
            className="selectable h-16 w-full rounded-2xl border-2 border-transparent bg-raised px-4 text-center font-display text-4xl font-extrabold uppercase tracking-[0.35em] text-fg outline-none transition-colors placeholder:text-base placeholder:font-bold placeholder:tracking-normal placeholder:text-muted focus:border-accent"
          />
        </section>
      )}

      {tab === 'create' && (
        <p className="text-sm leading-snug text-muted">
          Du wirst Host der Gruppe und bekommst einen 4-stelligen Code, einen Link und einen QR-Code für die anderen. Danach wählst du Spiel für Spiel, ohne neuen Code.
        </p>
      )}

      <section className="rounded-3xl border border-line bg-surface p-4">
        <IdentityForm value={identity} onChange={setIdentity} deviceId={online.actions.deviceId()} />
      </section>

      {tab === 'create' ? (
        <Button variant="primary" size="xl" icon={Globe} disabled={!name} onClick={create} data-online-create>Gruppe erstellen</Button>
      ) : (
        <Button variant="primary" size="xl" icon={LogIn} disabled={!name || !codeOk} onClick={join} data-online-join>Beitreten</Button>
      )}
    </div>
  );
}

export { OnlinePanel, OnlineUnavailable };
