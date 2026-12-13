import { useEffect, useState } from 'react';
import { Eye, EyeOff, House, Lock } from 'lucide-react';
import { Button, FOCUS_RING } from './ui/Button.jsx';
import { PlayerAvatar } from './ui/PlayerAvatar.jsx';
import { INK_ON_COLOR, colorById } from '../lib/config.js';
import { haptic } from '../lib/haptics.js';
import { cx, hexA } from '../lib/utils.js';

/* =====================================================================
   [7] PASS-THE-PHONE

   PassPhoneGate: Vollbild-Sichtschutz "Handy an [Name] weitergeben".
   TurnGuard:     zeigt den Sichtschutz, bis revealed true ist. Die Kinder werden
                  erst danach gerendert, verdeckte Karten stehen also nie im DOM,
                  solange der falsche Spieler schaut.

   Verwendung in einem Spiel:
     <TurnGuard player={spieler} revealed={sichtbar} onReveal={() => setSichtbar(true)}>
       ...verdeckte Karten...
     </TurnGuard>
   ===================================================================== */

function PassPhoneGate({
  player, onConfirm, onExit,
  kicker = 'Handy an',
  meta,
  confirmLabel = 'Ich bin dran',
  hint = 'Erst weitergeben, dann tippen.',
  lockMs = 700,
}) {
  const color = colorById(player.colorId);
  const [ready, setReady] = useState(lockMs <= 0);

  /* Kurze Sperre nach dem Einblenden, damit ein Doppeltipp des Vorgängers nicht durchrutscht. */
  useEffect(() => {
    if (lockMs <= 0) { setReady(true); return undefined; }
    setReady(false);
    const t = setTimeout(() => setReady(true), lockMs);
    return () => clearTimeout(t);
  }, [player.id, lockMs]);

  return (
    <div
      className="anim-fade relative flex h-full flex-col items-center justify-between overflow-hidden px-6 text-center"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top) + 20px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)',
        background: 'radial-gradient(120% 70% at 50% 30%, ' + hexA(color.hex, 0.26) + ', transparent 64%), rgb(var(--ink-rgb))',
      }}
    >
      <div className="flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-2 text-sm font-bold text-muted">
        <EyeOff size={16} aria-hidden="true" /> Sichtschutz aktiv
      </div>

      <div className="flex min-h-0 flex-col items-center gap-6">
        <div className="relative">
          <span className="gate-pulse absolute inset-0 rounded-full" style={{ background: color.hex }} />
          <PlayerAvatar player={player} size={132} className="relative" />
        </div>
        <div className="flex flex-col items-center">
          <p className="text-sm font-bold uppercase tracking-[0.24em] text-muted">{kicker}</p>
          <h1 className="mt-1 max-w-[340px] break-words font-display text-5xl font-extrabold leading-[1.05]" style={{ color: color.hex }}>
            {player.name}
          </h1>
          <p className="mt-1 text-xl font-bold">weitergeben</p>
        </div>
        {meta && <p className="rounded-full bg-surface px-3.5 py-1.5 text-sm font-semibold tabular-nums text-muted">{meta}</p>}
      </div>

      <div className="flex w-full flex-col items-center gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => { haptic(25); onConfirm(); }}
          className={cx('relative flex h-16 w-full items-center justify-center overflow-hidden rounded-2xl text-xl font-extrabold transition-colors disabled:cursor-default', FOCUS_RING)}
          style={ready
            ? { background: color.hex, color: INK_ON_COLOR }
            : { background: 'rgb(var(--raised-rgb))', color: 'rgb(var(--muted-rgb))' }}
        >
          {!ready && <span className="gate-fill absolute inset-y-0 left-0" style={{ background: hexA(color.hex, 0.35), animationDuration: lockMs + 'ms' }} />}
          <span className="relative flex items-center gap-3">
            {ready ? <Eye size={26} strokeWidth={2.4} aria-hidden="true" /> : <Lock size={24} strokeWidth={2.4} aria-hidden="true" />}
            {confirmLabel}
          </span>
        </button>
        <p className="text-sm text-muted">{hint}</p>
        {onExit && (
          <Button variant="ghost" icon={House} fit onClick={onExit} className="mt-1">Pausieren und zum Start</Button>
        )}
      </div>
    </div>
  );
}

function TurnGuard({ player, revealed, onReveal, children, ...gateProps }) {
  if (!revealed) return <PassPhoneGate player={player} onConfirm={onReveal} {...gateProps} />;
  return children;
}

export { PassPhoneGate, TurnGuard };
