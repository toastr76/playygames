import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Fingerprint, Flag, House, MessageCircle, Pause, Play, RotateCcw, Search, Skull, Trophy, UserX, Vote, X } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from '../../components/ui/Button.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { ConfirmSheet } from '../../components/ui/Sheet.jsx';
import { impAlive, impBackToDiscussion, impContinue, impCreateState, impGuess, impIsImpostor, impNextRole, impOutcome, impStartVote, impTimerExpire, impTimerLeft, impTimerToggle, impVote, impWinnerSeats } from './logic.js';
import { useNow } from '../../hooks/useNow.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { clamp, cx, hexA } from '../../lib/utils.js';

/* ---------- Impostor · Oberfläche ---------- */

/* Schriftgröße so wählen, dass auch lange Wörter ("Schornsteinfeger") auf kleinen Handys in die Karte passen. */
const impWordSize = (word, max) => Math.max(18, Math.min(max, Math.floor(236 / (0.6 * Math.max(1, String(word).length)))));

const fmtClock = (ms) => {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

/* Rollenverteilung: Halten zum Aufdecken, nach dem Loslassen "Verstanden". */
function ImpRole({ players, gameState: state, endTurn, pause }) {
  const n = players.length;
  const seat = state.roleIndex;
  const me = players[seat];
  const color = colorById(me.colorId).hex;
  const isImp = impIsImpostor(state, seat);
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(false);
  const last = seat === n - 1;

  const reveal = () => { setShown(true); setSeen(true); haptic(15); };
  const hide = () => setShown(false);
  useEffect(() => {
    const off = () => setShown(false);
    window.addEventListener('blur', off);
    document.addEventListener('visibilitychange', off);
    return () => { window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); };
  }, []);

  const proceed = () => {
    if (!seen || shown) return;
    const next = impNextRole(state, n, Date.now());
    if (!next) return;
    haptic(20);
    endTurn(next, { nextIndex: next.phase === 'roles' ? next.roleIndex : 0 });
  };

  return (
    <div className="flex h-full min-h-0 flex-col px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
      <h1 className="sr-only">Impostor, Rolle ansehen</h1>
      <header className="flex shrink-0 items-center gap-3 pb-2 pt-3">
        <PlayerAvatar player={me} size={44} ring />
        <div className="min-w-0 flex-1">
          <p data-imp-who className="truncate font-display text-2xl font-extrabold leading-tight" style={{ color }}>{me.name}</p>
          <p className="text-sm font-semibold text-muted">Rolle {seat + 1} von {n} · nur du schaust</p>
        </div>
        <IconButton label="Pausieren und zur Lobby" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>

      <button
        type="button"
        data-imp-hold
        data-shown={shown ? 'true' : 'false'}
        aria-label="Gedrückt halten zum Aufdecken"
        onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* nicht nötig */ } reveal(); }}
        onPointerUp={hide}
        onPointerCancel={hide}
        onLostPointerCapture={hide}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); reveal(); } }}
        onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') hide(); }}
        onBlur={hide}
        className={cx('relative my-2 flex min-h-0 flex-1 touch-none select-none flex-col items-center justify-center gap-3 overflow-hidden rounded-[32px] border-2 px-5 text-center transition-colors', FOCUS_RING)}
        style={{
          WebkitTouchCallout: 'none',
          touchAction: 'none',
          borderColor: shown ? (isImp ? '#FF5C6C' : color) : 'rgb(var(--line-rgb))',
          background: shown ? (isImp ? 'rgba(255,92,108,0.14)' : hexA(color, 0.14)) : 'rgb(var(--surface-rgb))',
        }}
      >
        {!shown ? (
          <>
            <span className="flex size-20 items-center justify-center rounded-full bg-raised"><Fingerprint size={44} strokeWidth={1.8} aria-hidden="true" className="text-accent" /></span>
            <span className="font-display text-3xl font-extrabold leading-tight">Gedrückt halten zum Aufdecken</span>
            <span className="text-sm font-semibold text-muted">Lass los, sobald du dir alles gemerkt hast.</span>
          </>
        ) : isImp ? (
          <div data-imp-card="impostor" className="flex flex-col items-center gap-3">
            <Skull size={52} strokeWidth={2} aria-hidden="true" className="text-[#FF5C6C]" />
            <span className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight text-[#FF5C6C]">Du bist der Impostor</span>
            {state.rules.showCategory && (
              <span className="rounded-full bg-raised px-4 py-2 text-base font-bold">Kategorie: <span className="text-accent">{state.category}</span></span>
            )}
            <span className="max-w-[300px] text-sm font-semibold leading-snug text-muted">Du kennst das Wort nicht. Finde es heraus, ohne aufzufallen.</span>
          </div>
        ) : (
          <div data-imp-card="citizen" className="flex flex-col items-center gap-3">
            <span className="text-sm font-extrabold uppercase tracking-[0.2em] text-muted">Das geheime Wort</span>
            <span data-imp-word className="max-w-full font-display font-extrabold leading-tight [overflow-wrap:anywhere]" style={{ color, fontSize: impWordSize(state.word, 48) }}>{state.word}</span>
            <span className="rounded-full bg-raised px-4 py-2 text-base font-bold">Kategorie: <span className="text-accent">{state.category}</span></span>
            <span className="max-w-[300px] text-sm font-semibold leading-snug text-muted">Sprich über das Wort, ohne es zu verraten.</span>
          </div>
        )}
      </button>

      <div className="shrink-0 pt-1">
        <Button variant="primary" size="xl" wrap disabled={!seen || shown} onClick={proceed} data-imp-next>
          {last ? 'Verstanden → Diskussion starten' : 'Verstanden → Weitergeben'}
        </Button>
        <p className="mt-2 text-center text-sm text-muted">{!seen ? 'Erst aufdecken, dann geht es weiter.' : shown ? 'Loslassen, dann weitergeben.' : last ? 'Du bist die letzte Person.' : 'Dann das Handy an den Nächsten geben.'}</p>
      </div>
    </div>
  );
}

/* Online: kein Weitergeben. Jedes Handy zeigt direkt die eigene Rolle; mit „Verstanden“ meldet sich der
   Spieler bereit (Intent „seen“). Sind alle bereit, startet der Host-Stand die Diskussion. */
function ImpRoleOnline({ players, gameState: state, pause, online }) {
  const n = players.length;
  const seat = online.seat;
  const me = players[seat];
  const color = colorById(me.colorId).hex;
  const isImp = impIsImpostor(state, seat);
  const seen = Array.isArray(state.seen) ? state.seen : [];
  const done = seen.indexOf(seat) >= 0;
  const [sent, setSent] = useState(false);
  const confirm = () => { if (done || sent) return; setSent(true); haptic(20); online.sendIntent('seen', {}); };
  useEffect(() => { if (!done) { const t = setTimeout(() => setSent(false), 4000); return () => clearTimeout(t); } return undefined; }, [sent, done]);

  return (
    <div className="flex h-full min-h-0 flex-col px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
      <h1 className="sr-only">Impostor, deine Rolle</h1>
      <header className="flex shrink-0 items-center gap-3 pb-2 pt-3">
        <PlayerAvatar player={me} size={44} ring />
        <div className="min-w-0 flex-1">
          <p data-imp-who className="truncate font-display text-2xl font-extrabold leading-tight" style={{ color }}>{me.name}</p>
          <p className="text-sm font-semibold text-muted">Deine Rolle · nur auf deinem Handy</p>
        </div>
        <IconButton label="Zum Start" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>

      <div
        data-imp-online-card={isImp ? 'impostor' : 'citizen'}
        className="relative my-2 flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-[32px] border-2 px-5 text-center"
        style={{ borderColor: isImp ? '#FF5C6C' : color, background: isImp ? 'rgba(255,92,108,0.14)' : hexA(color, 0.14) }}
      >
        {isImp ? (
          <div data-imp-card="impostor" className="flex flex-col items-center gap-3">
            <Skull size={52} strokeWidth={2} aria-hidden="true" className="text-[#FF5C6C]" />
            <span className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight text-[#FF5C6C]">Impostor</span>
            {state.rules.showCategory && (
              <span className="rounded-full bg-raised px-4 py-2 text-base font-bold">Kategorie: <span className="text-accent">{state.category}</span></span>
            )}
            <span className="max-w-[300px] text-sm font-semibold leading-snug text-muted">Du kennst das Wort nicht. Finde es heraus, ohne aufzufallen.</span>
          </div>
        ) : (
          <div data-imp-card="citizen" className="flex flex-col items-center gap-3">
            <span className="text-sm font-extrabold uppercase tracking-[0.2em] text-muted">Das geheime Wort</span>
            <span data-imp-word className="max-w-full font-display font-extrabold leading-tight [overflow-wrap:anywhere]" style={{ color, fontSize: impWordSize(state.word, 48) }}>{state.word}</span>
            <span className="rounded-full bg-raised px-4 py-2 text-base font-bold">Kategorie: <span className="text-accent">{state.category}</span></span>
            <span className="max-w-[300px] text-sm font-semibold leading-snug text-muted">Sprich über das Wort, ohne es zu verraten.</span>
          </div>
        )}
      </div>

      <div className="shrink-0 pt-1">
        <Button variant="primary" size="xl" wrap disabled={done || sent} onClick={confirm} data-imp-ready>
          {done ? 'Bereit' : 'Verstanden'}
        </Button>
        <p data-imp-ready-count className="mt-2 text-center text-sm text-muted">
          {seen.length} von {n} bereit{done ? ' · warte auf die anderen' : ''}
        </p>
      </div>
    </div>
  );
}

/* Online-Zuschauer: Rollen werden verteilt. Zeigt nur, wer schon bereit ist, nie Wort oder Rollen. */
function ImpRoleSpectator({ players, gameState: state, pause }) {
  const seen = Array.isArray(state.seen) ? state.seen : [];
  return (
    <div className="flex h-full min-h-0 flex-col px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
      <h1 className="sr-only">Impostor, Rollen werden verteilt</h1>
      <header className="flex shrink-0 items-center gap-3 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-2xl font-extrabold leading-tight">Rollen werden verteilt</p>
          <p className="text-sm font-semibold text-muted">{seen.length} von {players.length} bereit</p>
        </div>
        <IconButton label="Menü" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>
      <div data-imp-spectator className="my-2 flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-[32px] border-2 border-dashed border-line px-5 text-center">
        <Fingerprint size={52} strokeWidth={2} aria-hidden="true" className="text-accent" />
        <p className="max-w-[300px] text-sm font-semibold leading-snug text-muted">Jeder sieht gerade seine Rolle auf dem eigenen Handy. Als Zuschauer bleiben Wort und Impostor für dich geheim, bis zur Auflösung.</p>
        <ul className="flex flex-wrap justify-center gap-2">
          {players.map((p, i) => (
            <li key={p.id} className={cx('flex items-center gap-1.5 rounded-full border px-2 py-1 text-sm font-bold', seen.indexOf(i) >= 0 ? 'border-accent text-fg' : 'border-line text-muted')}>
              <PlayerAvatar player={p} size={24} /> {p.name} {seen.indexOf(i) >= 0 && <Check size={14} aria-hidden="true" className="text-accent" />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ImpPlayerChip({ player, out, starter }) {
  const color = colorById(player.colorId).hex;
  return (
    <li data-imp-player={player.id} data-out={out ? 'true' : 'false'} className={cx('flex min-w-0 items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-1.5', out && 'opacity-40')}>
      <PlayerAvatar player={player} size={32} className={out ? 'grayscale' : undefined} />
      <span className="min-w-0 flex-1 truncate text-sm font-bold" style={{ color: out ? undefined : color }}>{player.name}</span>
      {out && <X size={16} strokeWidth={3} aria-label="raus" className="shrink-0" />}
      {!out && starter && <Flag size={14} strokeWidth={2.6} aria-label="Startspieler" className="shrink-0 text-accent" />}
    </li>
  );
}

function ImpDiscussion({ players, gameState: state, setGameState, pause }) {
  const n = players.length;
  const stateRef = useRef(state);
  stateRef.current = state;
  const t = state.timer;
  const hasTimer = t.total > 0;
  const now = useNow(t.running, 250);
  const left = impTimerLeft(state, now);
  const expired = hasTimer && !t.running && t.left <= 0;
  const [confirmGuess, setConfirmGuess] = useState(false);
  const starter = players[state.starter];

  useEffect(() => {
    if (!t.running) return undefined;
    const id = setTimeout(() => {
      const next = impTimerExpire(stateRef.current, Date.now());
      if (next) { haptic([120, 60, 120]); setGameState(next); }
    }, Math.max(0, impTimerLeft(stateRef.current, Date.now())) + 20);
    return () => clearTimeout(id);
  }, [t.running, t.since, t.left]);

  const toggle = () => { const next = impTimerToggle(stateRef.current, Date.now()); if (next) { haptic(12); setGameState(next); } };
  const startVote = () => { const next = impStartVote(stateRef.current, Date.now()); if (next) { haptic(20); setGameState(next); } };
  const guessed = () => { const next = impGuess(stateRef.current); setConfirmGuess(false); if (next) { haptic(30); setGameState(next); } };
  const frac = hasTimer ? clamp(left / t.total, 0, 1) : 0;
  const alive = impAlive(state, n).length;

  return (
    <div className="flex h-full min-h-0 flex-col px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
      <h1 className="sr-only">Impostor, Diskussion</h1>
      <header className="flex shrink-0 items-center gap-2 pb-1 pt-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-muted">Diskussion{state.round > 1 ? ' · Runde ' + state.round : ''}</p>
          <p className="truncate text-sm font-semibold text-muted">{alive} Spieler dabei · {state.impostors.length === 1 ? '1 Impostor' : state.impostors.length + ' Impostoren'}</p>
        </div>
        <IconButton label="Pausieren und zur Lobby" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>

      <section aria-label="Startspieler" className="shrink-0 rounded-3xl border border-line bg-surface px-4 py-3">
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-muted">Startspieler</p>
        <div className="mt-1.5 flex items-center gap-3">
          <PlayerAvatar player={starter} size={48} ring />
          <p data-imp-starter className="min-w-0 flex-1 truncate font-display text-3xl font-extrabold leading-tight" style={{ color: colorById(starter.colorId).hex }}>{starter.name}</p>
        </div>
        <p className="mt-1 text-[13px] font-semibold leading-snug text-muted [@media(max-height:640px)]:hidden">Beschreibt reihum das Wort mit einem Hinweis, ohne es zu nennen.</p>
      </section>

      {hasTimer && (
        <section aria-label="Timer" className="mt-2 shrink-0 rounded-3xl border border-line bg-surface px-4 py-2.5">
          <div className="flex items-center gap-3">
            <p data-imp-clock aria-live="off" className={cx('min-w-0 flex-1 font-display text-5xl font-extrabold leading-none tabular-nums', expired ? 'text-danger' : 'text-fg')}>{expired ? '0:00' : fmtClock(left)}</p>
            {!expired && (
              <Button variant="secondary" size="md" fit icon={t.running ? Pause : Play} onClick={toggle} data-imp-timer-toggle>{t.running ? 'Pause' : 'Weiter'}</Button>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true"><div className="h-full rounded-full transition-[width]" style={{ width: (frac * 100).toFixed(1) + '%', background: expired ? 'rgb(var(--danger-rgb))' : 'rgb(var(--accent-rgb))' }} /></div>
          {expired && <p data-imp-expired className="mt-1.5 text-sm font-extrabold text-danger">Die Zeit ist abgelaufen. Zeit für die Abstimmung!</p>}
        </section>
      )}

      <ul data-imp-list aria-label="Mitspieler" className="my-2 grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-y-auto">
        {players.map((p, i) => <ImpPlayerChip key={p.id} player={p} out={state.out.indexOf(i) >= 0} starter={i === state.starter} />)}
      </ul>

      <div className="flex shrink-0 flex-col gap-2">
        <Button variant="primary" size="lg" icon={Vote} onClick={startVote} data-imp-vote>Abstimmung starten</Button>
        <Button variant="secondary" size="lg" wrap icon={Search} onClick={() => setConfirmGuess(true)} data-imp-guess>Impostor hat das Wort erraten</Button>
      </div>

      <ConfirmSheet
        open={confirmGuess}
        title="Wort erraten?"
        message="Hat der Impostor das geheime Wort richtig genannt? Dann gewinnt er sofort und das Spiel ist zu Ende."
        confirmLabel="Ja, erraten"
        onCancel={() => setConfirmGuess(false)}
        onConfirm={guessed}
      />
    </div>
  );
}

function ImpVoting({ players, gameState: state, setGameState }) {
  const n = players.length;
  const [selected, setSelected] = useState(null);
  const busy = useRef(false);
  const alive = impAlive(state, n);
  const pick = selected !== null ? players[selected] : null;

  const confirm = () => {
    if (selected === null || busy.current) return;
    const next = impVote(state, selected, n, Date.now());
    if (!next) return;
    busy.current = true;
    haptic(30);
    setGameState(next);
  };
  const back = () => { const next = impBackToDiscussion(state, Date.now()); if (next) setGameState(next); };

  return (
    <div className="flex h-full min-h-0 flex-col px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
      <h1 className="sr-only">Impostor, Abstimmung</h1>
      <header className="shrink-0 pb-2 pt-4 text-center">
        <p className="font-display text-3xl font-extrabold leading-tight">Wer ist der Impostor?</p>
        <p className="mt-1 text-sm font-semibold text-muted">Einigt euch und tippt den Spieler an, den die Gruppe rauswählt.</p>
      </header>
      <ul role="radiogroup" aria-label="Spieler zur Auswahl" className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto py-1">
        {alive.map((i) => {
          const p = players[i];
          const on = selected === i;
          const color = colorById(p.colorId).hex;
          return (
            <li key={p.id} className="contents">
              <button
                type="button"
                role="radio"
                aria-checked={on}
                data-vote={i}
                onClick={() => { setSelected(i); haptic(10); }}
                className={cx('flex min-h-[60px] min-w-0 items-center gap-2 rounded-2xl border-2 px-2 text-left transition active:scale-[0.97]', on ? '' : 'border-line bg-surface', FOCUS_RING)}
                style={on ? { borderColor: color, background: hexA(color, 0.2) } : undefined}
              >
                <PlayerAvatar player={p} size={40} ring={on} />
                <span className="min-w-0 flex-1 truncate text-base font-bold" style={on ? { color } : undefined}>{p.name}</span>
                {on && <Check size={20} strokeWidth={3.2} aria-hidden="true" className="shrink-0" style={{ color }} />}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex shrink-0 flex-col gap-2 pt-2">
        <p data-imp-selected className="min-h-[22px] text-center text-sm font-bold text-muted">{pick ? 'Ausgewählt: ' + pick.name : 'Noch niemand ausgewählt'}</p>
        <Button variant="primary" size="xl" icon={UserX} disabled={selected === null} onClick={confirm} data-imp-confirm>Rauswählen</Button>
        <Button variant="ghost" size="md" icon={ArrowLeft} onClick={back} data-imp-back>Zurück zur Diskussion</Button>
      </div>
    </div>
  );
}

function ImpRoleRow({ player, isImp }) {
  const color = colorById(player.colorId).hex;
  return (
    <li data-imp-row={player.id} data-role={isImp ? 'impostor' : 'citizen'} className={cx('flex min-w-0 items-center gap-2 rounded-2xl border px-2 py-1.5', isImp ? 'border-[#FF5C6C]/60 bg-[#FF5C6C]/10' : 'border-line bg-surface')}>
      <PlayerAvatar player={player} size={32} />
      <span className="min-w-0 flex-1 truncate text-sm font-bold" style={{ color }}>{player.name}</span>
      {isImp ? <Skull size={18} strokeWidth={2.4} aria-label="Impostor" className="shrink-0 text-[#FF5C6C]" /> : <Check size={18} strokeWidth={2.8} aria-label="unschuldig" className="shrink-0 text-muted" />}
    </li>
  );
}

/* Auflösung: erst Spannung, dann die Rolle des Rausgewählten, dann (am Ende) alle Rollen und das Wort. */
function ImpReveal({ players, gameState: state, setGameState, endTurn, pause, finish, endSession, online }) {
  const n = players.length;
  const over = state.phase === 'over';
  const hasVote = state.voted !== null;
  const [stage, setStage] = useState(hasVote ? 0 : 2);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const stageRef = useRef(stage);
  stageRef.current = stage;

  useEffect(() => {
    if (!hasVote) { setStage(2); return undefined; }
    setStage(0);
    const a = setTimeout(() => setStage(1), 1900);
    const b = setTimeout(() => setStage(2), 3700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [hasVote, state.voted, state.round]);

  const skip = () => { if (stageRef.current < 2) { setStage(2); haptic(15); } };
  const out = hasVote ? players[state.voted] : null;
  const wasImp = hasVote && impIsImpostor(state, state.voted);
  const info = over ? impOutcome(state, players) : null;

  const doContinue = () => {
    const next = impContinue(state, n, Math.random, Date.now());
    if (next) { haptic(15); setGameState(next); }
  };
  const again = () => {
    const next = impCreateState(players, state.rules, { rng: Math.random, avoidWord: state.word });
    setConfirmRestart(false);
    haptic(15);
    endTurn(next, { nextIndex: 0, handover: true });
  };
  const toLobby = () => { if (over) endSession(); pause(); };
  const remaining = state.impostors.filter((s) => state.out.indexOf(s) < 0).length;

  return (
    <div className="relative flex h-full min-h-0 flex-col px-4" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }} onClick={stage < 2 ? skip : undefined}>
      <h1 className="sr-only">Impostor, Auflösung</h1>
      {hasVote && stage < 2 && (
        <div data-imp-stage={stage} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center">
          <div className="relative">
            <span className={cx('absolute inset-0 rounded-full', stage === 0 ? 'anim-imp-pulse' : '')} style={{ background: colorById(out.colorId).hex, opacity: 0.4 }} />
            <PlayerAvatar player={out} size={120} className="relative" />
          </div>
          {stage === 0 ? (
            <>
              <p className="font-display text-3xl font-extrabold leading-tight" style={{ color: colorById(out.colorId).hex }}>{out.name}</p>
              <p className="text-xl font-bold text-muted">wurde rausgewählt …</p>
              <p className="text-sm text-muted" aria-hidden="true">Tippen zum Überspringen</p>
            </>
          ) : (
            <div className="anim-imp-rise flex flex-col items-center gap-2">
              <p className="text-xl font-bold text-muted">{out.name} war …</p>
              {wasImp
                ? <p className="anim-imp-shake font-display text-5xl font-extrabold uppercase leading-none text-[#FF5C6C]">der Impostor!</p>
                : <p className="font-display text-5xl font-extrabold uppercase leading-none text-fg">unschuldig.</p>}
            </div>
          )}
        </div>
      )}

      {(!hasVote || stage >= 2) && (
        <div data-imp-stage="2" className="flex min-h-0 flex-1 flex-col pt-3">
          {over ? (
            <div className="shrink-0 text-center" role="status">
              <Trophy size={34} strokeWidth={2.2} aria-hidden="true" className={cx('mx-auto', info.good ? 'text-accent' : 'text-[#FF5C6C]')} />
              <p data-imp-result className={cx('mt-1 font-display text-3xl font-extrabold leading-tight', info.good ? 'text-accent' : 'text-[#FF5C6C]')}>{info.title}</p>
              <p className="mt-1 text-sm font-semibold leading-snug text-muted">{info.sub}</p>
            </div>
          ) : (
            <div className="shrink-0 text-center" role="status">
              <p className="text-xl font-bold text-muted">{out.name} war …</p>
              <p className="mt-1 font-display text-4xl font-extrabold uppercase leading-none text-[#FF5C6C]">ein Impostor!</p>
              <p data-imp-continue-note className="mt-2 text-sm font-semibold leading-snug text-muted">{remaining === 1 ? 'Noch 1 Impostor ist unentdeckt.' : 'Noch ' + remaining + ' Impostoren sind unentdeckt.'} Diskutiert weiter.</p>
            </div>
          )}

          {over && (
            <>
              <div className="mt-3 shrink-0 rounded-3xl border border-line bg-surface px-4 py-2.5 text-center">
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-muted">Das geheime Wort war</p>
                <p data-imp-secret className="font-display font-extrabold leading-tight text-accent [overflow-wrap:anywhere]" style={{ fontSize: impWordSize(state.word, 30) }}>{state.word}</p>
                <p className="text-sm font-semibold text-muted">Kategorie: {state.category}</p>
              </div>
              <ul data-imp-roles aria-label="Alle Rollen" className="my-2 grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-y-auto">
                {players.map((p, i) => <ImpRoleRow key={p.id} player={p} isImp={impIsImpostor(state, i)} />)}
              </ul>
            </>
          )}
          {!over && <div className="min-h-0 flex-1" />}

          <div className="flex shrink-0 flex-col gap-2">
            {over && online ? online.endActions : over ? (
              <>
                <Button variant="primary" size="xl" icon={RotateCcw} onClick={() => setConfirmRestart(true)} data-imp-again>Nochmal spielen</Button>
                <Button variant="secondary" size="lg" icon={House} onClick={toLobby}>Zur Lobby</Button>
              </>
            ) : (
              <Button variant="primary" size="xl" icon={MessageCircle} onClick={doContinue} data-imp-continue>Weiter diskutieren</Button>
            )}
          </div>
        </div>
      )}

      <ConfirmSheet
        open={confirmRestart}
        title="Nochmal spielen?"
        message="Neue Rollen und ein neues Wort. Danach wird das Handy wieder reihum weitergegeben."
        confirmLabel="Neue Runde"
        onCancel={() => setConfirmRestart(false)}
        onConfirm={again}
      />
    </div>
  );
}

function ImpostorGame(props) {
  const { players, gameState: state, recordGameResult } = props;
  const over = state.phase === 'over';
  const winnerIds = over ? impWinnerSeats(state, players.length).map((i) => players[i].id) : [];
  useReportResult('impostor', recordGameResult, over, winnerIds, players);
  if (state.phase === 'roles' && props.online && props.online.spectator) return <ImpRoleSpectator {...props} />;
  if (state.phase === 'roles' && props.online) return <ImpRoleOnline {...props} />;
  if (state.phase === 'roles') return <ImpRole key={state.roleIndex} {...props} />;
  if (state.phase === 'discussion') return <ImpDiscussion key={'d' + state.round} {...props} />;
  if (state.phase === 'voting') return <ImpVoting key={'v' + state.out.length} {...props} />;
  return <ImpReveal key={'r' + state.out.length + state.phase} {...props} />;
}

export { impWordSize, fmtClock, ImpRole, ImpRoleOnline, ImpPlayerChip, ImpDiscussion, ImpVoting, ImpRoleRow, ImpReveal, ImpostorGame };
