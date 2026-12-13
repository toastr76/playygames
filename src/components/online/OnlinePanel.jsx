import { useState } from 'react';
import { Globe, LogIn, Smartphone, TriangleAlert, Wifi } from 'lucide-react';
import { cx } from '../../lib/utils.js';
import { cleanName } from '../../store/profiles.js';
import { Button, FOCUS_RING } from '../ui/Button.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';
import { CODE_LENGTH, normalizeRoomCode } from '../../online/authority.js';
import { IdentityForm } from './IdentityForm.jsx';

/* Umschalter in der Lobby: Lokal (1 Handy) oder Online-Raum (mehrere Handys). */
function ModeSwitch({ mode, onChange }) {
  const opts = [
    { id: 'local', label: 'Lokal (1 Handy)', Icon: Smartphone },
    { id: 'online', label: 'Online-Raum (Mehrere Handys)', Icon: Wifi },
  ];
  return (
    <div role="radiogroup" aria-label="Spielmodus" className="mx-4 mb-3 grid shrink-0 grid-cols-2 gap-1 rounded-2xl border border-line bg-ink/60 p-1">
      {opts.map(({ id, label, Icon }) => {
        const on = id === mode;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            data-mode={id}
            onClick={() => onChange(id)}
            className={cx('flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-center text-sm font-extrabold leading-tight transition active:scale-[0.97]', on ? 'bg-accent text-onaccent' : 'text-fg', FOCUS_RING)}
          >
            <Icon size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

function OnlineUnavailable() {
  return (
    <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface px-5 py-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-raised"><TriangleAlert size={30} aria-hidden="true" className="text-accent" /></span>
      <h2 className="font-display text-xl font-extrabold">Online-Modus nicht eingerichtet</h2>
      <p className="text-sm leading-relaxed text-muted">
        Für Online-Räume braucht die App ein Supabase-Projekt: <span className="font-bold text-fg">VITE_SUPABASE_URL</span> und <span className="font-bold text-fg">VITE_SUPABASE_ANON_KEY</span> setzen (siehe .env.example). Der Lokal-Modus funktioniert weiterhin.
      </p>
    </section>
  );
}

/* Raum erstellen oder beitreten. game: gewähltes Spiel (zum Erstellen nötig). onEnter: zum Raum wechseln. */
function OnlinePanel({ game, onEnter, initialCode }) {
  const online = useOnline();
  const [tab, setTab] = useState(initialCode || !game ? 'join' : 'create');
  const [identity, setIdentity] = useState(() => online.actions.identityDefaults());
  const [code, setCode] = useState(initialCode || '');

  if (!online.available) return <OnlineUnavailable />;

  const name = cleanName(identity.name);
  const codeOk = code.length === CODE_LENGTH;
  const create = () => { if (name && game && online.actions.createRoom({ ...identity, name }, game.id)) onEnter(); };
  const join = () => { if (name && codeOk && online.actions.joinRoom(code, { ...identity, name })) onEnter(); };

  return (
    <div className="flex flex-col gap-4 pb-2">
      {online.active && (
        <p className="rounded-2xl border border-accent/60 bg-accent/10 px-3 py-2.5 text-sm font-semibold leading-snug">
          Du bist noch im Raum <span className="font-extrabold text-accent">{online.active.code}</span>. Ein neuer Raum ersetzt ihn.
        </p>
      )}

      <div role="tablist" aria-label="Online-Raum" className="grid grid-cols-2 gap-2">
        {[{ id: 'create', label: 'Raum erstellen', Icon: Globe }, { id: 'join', label: 'Raum beitreten', Icon: LogIn }].map(({ id, label, Icon }) => {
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
          {game
            ? <>Du bist Host für <span className="font-bold text-fg">{game.title}</span>. Danach bekommst du einen Code und einen Link für die anderen.</>
            : 'Wähle zuerst auf dem Startbildschirm ein Spiel, um einen Raum zu erstellen.'}
        </p>
      )}

      <section className="rounded-3xl border border-line bg-surface p-4">
        <IdentityForm value={identity} onChange={setIdentity} deviceId={online.actions.deviceId()} />
      </section>

      {tab === 'create' ? (
        <Button variant="primary" size="xl" icon={Globe} disabled={!name || !game} onClick={create} data-online-create>Raum erstellen</Button>
      ) : (
        <Button variant="primary" size="xl" icon={LogIn} disabled={!name || !codeOk} onClick={join} data-online-join>Beitreten</Button>
      )}
    </div>
  );
}

export { ModeSwitch, OnlinePanel, OnlineUnavailable };
