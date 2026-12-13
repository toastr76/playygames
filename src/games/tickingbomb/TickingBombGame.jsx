import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bomb, Heart, House, Pause, Play, RotateCcw, Skull, Trophy, Volume2, VolumeX } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from '../../components/ui/Button.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { ConfirmSheet } from '../../components/ui/Sheet.jsx';
import { TbAudio } from './audio.js';
import { tbAlive, tbCaption, tbCreateState, tbExplode, tbHasProgress, tbIgnite, tbNextRound, tbPass, tbPause, tbRecover, tbRemaining, tbResume, tbTopicView } from './logic.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { cx } from '../../lib/utils.js';

/* ---------- Ticking Bomb · Oberfläche ---------- */

function TbBomb({ live, className, style }) {
  const noMove = { transformBox: 'fill-box', transformOrigin: 'center' };
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} aria-hidden="true" focusable="false">
      <g className={live ? 'anim-tb-pulse' : undefined} style={noMove}>
        <circle cx="56" cy="74" r="34" fill="#1B2140" stroke="#4A5596" strokeWidth="3" />
        <ellipse cx="44" cy="60" rx="9" ry="5.5" fill="#FFFFFF" opacity="0.2" transform="rotate(-35 44 60)" />
        <rect x="46" y="33" width="20" height="12" rx="3" fill="#4A5596" />
        <path d="M58 33 C 60 20, 74 22, 80 12" stroke="#D9B98F" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
      <g className={live ? 'anim-tb-spark' : undefined} style={noMove}>
        <path d="M82 1 L85 8 L92 10 L85 12 L82 19 L79 12 L72 10 L79 8 Z" fill="#FFD23F" />
        <circle cx="82" cy="10" r="3" fill="#FF9248" />
      </g>
    </svg>
  );
}

function tbStarPoints(cx, cy, outer, inner, n, rot) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (Math.PI * i) / n;
    pts.push((cx + Math.cos(a) * r).toFixed(1) + ',' + (cy + Math.sin(a) * r).toFixed(1));
  }
  return pts.join(' ');
}

function TbBurst({ className, style }) {
  return (
    <svg viewBox="0 0 120 120" className={cx('anim-tb-boom', className)} style={style} aria-hidden="true" focusable="false">
      <polygon points={tbStarPoints(60, 60, 58, 30, 11, 0.2)} fill="#FF5C6C" />
      <polygon points={tbStarPoints(60, 60, 44, 22, 9, 0.5)} fill="#FF9248" />
      <polygon points={tbStarPoints(60, 60, 28, 14, 8, 0.1)} fill="#FFD23F" />
      <circle cx="60" cy="60" r="9" fill="#FFF6D6" />
    </svg>
  );
}

function TbLifeChip({ player, seat, lives, startLives, current, showName, compact }) {
  const out = lives <= 0;
  const color = colorById(player.colorId);
  return (
    <li
      data-seat={seat}
      data-lives={lives}
      data-current={current ? 'true' : 'false'}
      data-out={out ? 'true' : 'false'}
      aria-label={player.name + ': ' + (out ? 'ausgeschieden' : lives + (lives === 1 ? ' Leben' : ' Leben'))}
      className={cx('flex min-w-0 flex-1 flex-col items-center gap-0.5 transition-opacity', out && 'opacity-35')}
      style={{ maxWidth: 76 }}
    >
      <span className={cx('relative inline-flex', out && 'grayscale')}>
        <PlayerAvatar player={player} size={compact ? 28 : 34} ring={current && !out} />
        {out && <Skull size={compact ? 14 : 16} strokeWidth={2.6} aria-hidden="true" className="absolute -bottom-1 -right-1 rounded-full bg-ink p-px text-fg" />}
      </span>
      {showName && <span className="max-w-full truncate text-[11px] font-bold leading-none" style={{ color: current && !out ? color.hex : undefined }}>{player.name}</span>}
      <span className="flex items-center gap-px" aria-hidden="true">
        {Array.from({ length: startLives }, (_, k) => (
          <Heart key={k} size={compact ? 9 : 11} strokeWidth={2.4} fill={k < lives ? '#FF5C6C' : 'none'} className={k < lives ? 'text-[#FF5C6C]' : 'text-muted'} />
        ))}
      </span>
    </li>
  );
}

function tbTopicSize(view) {
  const len = view.text.length;
  if (view.kind !== 'category') return 'text-6xl';
  if (len <= 12) return 'text-4xl';
  if (len <= 20) return 'text-3xl';
  if (len <= 28) return 'text-[26px]';
  return 'text-2xl';
}

/* Online: Die Explosion stellt nur der Host fest (eine Uhr für alle). Knall und Vibration kommen auf jedem Handy,
   sobald der Host-Stand eine neue Bombe meldet. Weitertippen kann nur, wer die Bombe hat. */
function TickingBombGame({ players, gameState: state, setGameState, endTurn, pause, endSession, recordGameResult, online }) {
  const [muted, setMuted] = useState(TbAudio.muted);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [boomAt, setBoomAt] = useState(0);
  const [needsRecover, setNeedsRecover] = useState(!online && state.phase === 'live');
  const prevBombs = useRef(state.bombs);
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastAct = useRef(0);
  const boomTimer = useRef(null);

  const over = state.phase === 'over';
  useReportResult('tickingbomb', recordGameResult, over, over && state.winner !== null ? [players[state.winner].id] : [], players);

  /* Gespeicherte, laufende Bombe: beim Öffnen pausieren, die Zeit der geschlossenen App zählt nicht. */
  useEffect(() => {
    if (!needsRecover) return;
    const next = tbRecover(stateRef.current);
    if (next) setGameState(next);
    setNeedsRecover(false);
  }, []);

  const boomFx = () => {
    TbAudio.boom();
    haptic([80, 40, 160, 40, 80]);
    setBoomAt(Date.now());
    clearTimeout(boomTimer.current);
    boomTimer.current = setTimeout(() => setBoomAt(0), 800);
  };

  const explode = () => {
    const cur = stateRef.current;
    const next = tbExplode(cur, Date.now());
    if (!next) return;
    if (!online) boomFx();
    setGameState(next);
  };

  /* Online: Knall auf allen Handys, wenn die Bombenzahl im (Host-)Stand steigt. */
  useEffect(() => {
    if (online && state.bombs > prevBombs.current) boomFx();
    prevBombs.current = state.bombs;
  }, [state.bombs]);

  /* Die Bombe explodiert zum geheimen Zeitpunkt, auch wenn niemand tippt. */
  useEffect(() => {
    if (state.phase !== 'live' || needsRecover || (online && !online.isHost)) return undefined;
    const left = tbRemaining(state, Date.now());
    const id = setTimeout(explode, Math.max(0, left));
    return () => clearTimeout(id);
  }, [state.phase, state.since, state.fuseLeft, needsRecover]);

  /* Gleichmäßiges Ticken, solange die Bombe läuft. */
  useEffect(() => {
    if (state.phase !== 'live' || needsRecover) return undefined;
    const id = setInterval(() => TbAudio.tick(), 500);
    return () => clearInterval(id);
  }, [state.phase, needsRecover]);

  /* App im Hintergrund: Bombe anhalten, damit niemand unbemerkt verliert. */
  useEffect(() => {
    const onHide = () => {
      const mine = !online || stateRef.current.current === online.seat;
      if (document.hidden && mine && stateRef.current.phase === 'live') {
        const next = tbPause(stateRef.current, Date.now());
        if (next) setGameState(next);
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(boomTimer.current);
    };
  }, []);

  /* Verhindert, dass ein Doppeltipp zwei Aktionen auslöst. */
  const throttle = (ms) => {
    const now = Date.now();
    if (now - lastAct.current < (ms || 260)) return false;
    lastAct.current = now;
    return true;
  };

  const ignite = () => {
    if (!throttle(400)) return;
    const next = tbIgnite(state, Math.random, Date.now());
    if (!next) return;
    TbAudio.ensure();
    TbAudio.tick();
    haptic(25);
    setGameState(next);
  };

  const pass = () => {
    if (!throttle()) return;
    const next = tbPass(stateRef.current, Date.now());
    if (!next) return;
    if (next.phase === 'live') haptic(12);
    if (next.phase === 'live') setGameState(next);
    else {
      if (!online) boomFx();
      setGameState(next);
    }
  };

  const doPause = () => {
    const next = tbPause(stateRef.current, Date.now());
    if (next) setGameState(next);
  };
  const doResume = () => {
    if (!throttle(400)) return;
    const next = tbResume(stateRef.current, Date.now());
    if (!next) return;
    TbAudio.ensure();
    haptic(15);
    setGameState(next);
  };

  const nextRound = () => {
    if (!throttle(400)) return;
    const next = tbNextRound(state, Math.random, Date.now());
    if (!next) return;
    haptic(15);
    endTurn(next, { nextIndex: next.current });
  };

  const restart = () => {
    const next = tbCreateState(players, state.rules, { rng: Math.random });
    setConfirmRestart(false);
    haptic(15);
    endTurn(next, { nextIndex: next.current });
  };
  const onRestart = () => {
    if (over || !tbHasProgress(state)) restart();
    else setConfirmRestart(true);
  };

  const toLobby = () => {
    if (state.phase === 'live' && !online) {
      const next = tbPause(stateRef.current, Date.now());
      if (next) setGameState(next);
    }
    if (over) endSession();
    pause();
  };

  const toggleMute = () => {
    const m = !TbAudio.muted;
    TbAudio.setMuted(m);
    setMuted(m);
    if (!m) { TbAudio.ensure(); TbAudio.tick(); }
  };

  const view = tbTopicView(state);
  const cur = players[state.current];
  const curColor = colorById(cur.colorId).hex;
  const loser = state.loser !== null ? players[state.loser] : null;
  const live = state.phase === 'live';
  const showName = players.length <= 5;
  const compact = players.length > 5;
  const aliveCount = tbAlive(state).length;
  const flashing = boomAt > 0;

  let loserLine = '';
  if (loser) {
    if (state.eliminated) loserLine = loser.name + ' scheidet aus';
    else loserLine = loser.name + ' verliert ein Leben · noch ' + state.lives[state.loser] + (state.lives[state.loser] === 1 ? ' Leben' : ' Leben');
  }

  return (
    <div className={cx('relative flex h-full min-h-0 flex-col overflow-hidden', flashing && 'anim-tb-shake')} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <h1 className="sr-only">Ticking Bomb</h1>
      {flashing && <div data-tb-flash aria-hidden="true" className="anim-tb-flash pointer-events-none absolute inset-0 z-40" style={{ background: 'rgb(255 70 70)' }} />}

      <div className="flex shrink-0 items-center gap-0.5 px-2 pt-1">
        <IconButton label="Zur Lobby" onClick={toLobby}><House size={24} aria-hidden="true" /></IconButton>
        <p data-tb-caption aria-label={tbCaption(state)} className="min-w-0 flex-1 px-1 text-center leading-tight">
          <span className="block truncate text-xs font-extrabold uppercase tracking-[0.12em]">Runde {state.round}</span>
          <span className="block truncate text-[11px] font-bold text-muted">{state.rules.mode === 'syllables' ? 'Buchstaben/Silben' : 'Kategorien'}</span>
        </p>
        {live
          ? <IconButton label="Pause" onClick={doPause}><Pause size={24} aria-hidden="true" /></IconButton>
          : <IconButton label="Neustart" onClick={onRestart}><RotateCcw size={22} aria-hidden="true" /></IconButton>}
        <IconButton label={muted ? 'Ton einschalten' : 'Ton ausschalten'} aria-pressed={muted} onClick={toggleMute} className={muted ? 'text-muted' : undefined}>
          {muted ? <VolumeX size={24} aria-hidden="true" /> : <Volume2 size={24} aria-hidden="true" />}
        </IconButton>
      </div>

      <ul data-tb-lives aria-label="Leben der Spieler" className="flex shrink-0 justify-center gap-1 px-2 pb-1 pt-0.5">
        {players.map((p, i) => (
          <TbLifeChip key={p.id} player={p} seat={i} lives={state.lives[i]} startLives={state.startLives} current={i === state.current && state.phase !== 'over'} showName={showName} compact={compact} />
        ))}
      </ul>

      <section aria-label="Aufgabe" className="mx-3 shrink-0 rounded-3xl border border-line bg-surface px-4 py-2.5 text-center">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-muted">{view.label}</p>
        <p data-tb-topic className={cx('mt-0.5 break-words font-display font-extrabold leading-tight text-accent', tbTopicSize(view))}>
          {view.kind === 'category' ? view.text : '„' + view.text + '“'}
        </p>
      </section>

      <section className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-4" aria-live="polite" aria-label="Wer ist dran">
        {state.phase === 'over' ? (
          <div data-tb-stage="over" className="flex flex-col items-center gap-1.5 text-center">
            <Trophy size={44} strokeWidth={2.2} className="text-accent" aria-hidden="true" />
            <PlayerAvatar player={players[state.winner]} size={64} ring />
            <p className="font-display text-3xl font-extrabold leading-tight" style={{ color: colorById(players[state.winner].colorId).hex }}>{players[state.winner].name} gewinnt!</p>
            <p className="text-sm font-semibold text-muted">{loser ? 'BUMM! ' + loserLine + '.' : 'Als Letzter übrig.'}</p>
          </div>
        ) : state.phase === 'exploded' ? (
          <div data-tb-stage="exploded" className="flex flex-col items-center gap-1 text-center">
            <TbBurst style={{ height: 'clamp(64px, 14dvh, 120px)', width: 'clamp(64px, 14dvh, 120px)' }} />
            <p className="font-display text-3xl font-extrabold leading-none text-danger">BUMM!</p>
            <p className="flex items-center justify-center gap-2 text-base font-bold" style={{ color: colorById(loser.colorId).hex }}>
              <PlayerAvatar player={loser} size={32} />
              <span className="min-w-0 break-words">{loserLine}</span>
            </p>
          </div>
        ) : (
          <div data-tb-stage={state.phase} className="flex flex-col items-center gap-1 text-center">
            <TbBomb live={live} style={{ height: 'clamp(60px, 14dvh, 120px)', width: 'clamp(60px, 14dvh, 120px)', opacity: state.phase === 'paused' ? 0.5 : 1 }} />
            <div key={state.current + ':' + state.passes + ':' + state.round} className="anim-tb-pop flex items-center gap-2.5">
              <PlayerAvatar player={cur} size={52} ring />
              <div className="min-w-0 text-left">
                <p data-tb-current className="max-w-[230px] truncate font-display text-3xl font-extrabold leading-none" style={{ color: curColor }}>{cur.name}</p>
                <p data-tb-hint className="mt-1 text-[13px] font-semibold leading-tight text-muted">
                  {state.phase === 'ready' ? 'beginnt die Runde' : state.phase === 'paused' ? 'Bombe angehalten' : 'Wort sagen, dann WEITER'}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="shrink-0 px-3" style={{ height: '34dvh', minHeight: 150, paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)', paddingTop: 4 }}>
        {state.phase === 'ready' && (
          <button type="button" data-tb-action="ignite" onClick={ignite} className={cx('flex h-full w-full flex-col items-center justify-center gap-1 rounded-3xl bg-accent text-onaccent transition active:scale-[0.98]', FOCUS_RING)}>
            <Bomb size={44} strokeWidth={2.4} aria-hidden="true" />
            <span className="font-display text-4xl font-extrabold leading-none">Bombe zünden</span>
            <span className="text-sm font-bold opacity-80">Der Timer ist geheim</span>
          </button>
        )}
        {live && (
          <button type="button" data-tb-action="pass" aria-label="Weiter zum nächsten Spieler" onClick={pass} className={cx('flex h-full w-full items-center justify-center gap-3 rounded-3xl bg-accent text-onaccent transition active:scale-[0.98]', FOCUS_RING)}>
            <span className="font-display text-6xl font-extrabold leading-none tracking-tight">WEITER</span>
            <ArrowRight size={48} strokeWidth={3} aria-hidden="true" />
          </button>
        )}
        {state.phase === 'paused' && (
          <div className="flex h-full flex-col gap-2">
            <button type="button" data-tb-action="resume" onClick={doResume} className={cx('flex min-h-0 flex-1 items-center justify-center gap-3 rounded-3xl bg-accent text-onaccent transition active:scale-[0.98]', FOCUS_RING)}>
              <Play size={40} strokeWidth={2.6} aria-hidden="true" />
              <span className="font-display text-4xl font-extrabold leading-none">Fortsetzen</span>
            </button>
            <Button variant="secondary" size="md" icon={House} onClick={toLobby}>Zur Lobby</Button>
          </div>
        )}
        {state.phase === 'exploded' && (
          <button type="button" data-tb-action="next" onClick={nextRound} className={cx('flex h-full w-full flex-col items-center justify-center gap-1 rounded-3xl bg-accent text-onaccent transition active:scale-[0.98]', FOCUS_RING)}>
            <Play size={40} strokeWidth={2.6} aria-hidden="true" />
            <span className="font-display text-4xl font-extrabold leading-none">Nächste Runde</span>
            <span className="text-sm font-bold opacity-80">{aliveCount} Spieler sind noch dabei</span>
          </button>
        )}
        {state.phase === 'over' && online && <div className="flex h-full flex-col justify-end">{online.endActions}</div>}
        {state.phase === 'over' && !online && (
          <div className="flex h-full flex-col gap-2">
            <button type="button" data-tb-action="restart" onClick={onRestart} className={cx('flex min-h-0 flex-1 items-center justify-center gap-3 rounded-3xl bg-accent text-onaccent transition active:scale-[0.98]', FOCUS_RING)}>
              <RotateCcw size={36} strokeWidth={2.6} aria-hidden="true" />
              <span className="font-display text-4xl font-extrabold leading-none">Neustart</span>
            </button>
            <Button variant="secondary" size="md" icon={House} onClick={toLobby}>Zur Lobby</Button>
          </div>
        )}
      </div>

      <ConfirmSheet
        open={confirmRestart}
        title="Spiel neu starten?"
        message="Alle Leben und die gespielten Runden gehen verloren, ein neues Spiel beginnt."
        confirmLabel="Neu starten"
        onCancel={() => setConfirmRestart(false)}
        onConfirm={restart}
      />
    </div>
  );
}

export { TbBomb, tbStarPoints, TbBurst, TbLifeChip, tbTopicSize, TickingBombGame };
