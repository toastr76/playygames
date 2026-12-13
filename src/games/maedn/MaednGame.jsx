import { useEffect, useRef, useState } from 'react';
import { Flag, House, Play, Trophy, Zap } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from '../../components/ui/Button.jsx';
import { LudoDie } from '../../components/ui/Die.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { LUDO_GOAL, LUDO_HOUSE_CENTER, LUDO_HOUSE_SPOTS, LUDO_RING, ludoApplyMove, ludoContinue, ludoCreateState, ludoLegalMoves, ludoPath, ludoPoint, ludoProgress, ludoRoll, ludoThreeTries } from './logic.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { INK_ON_COLOR, colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { cx, hexA, mod } from '../../lib/utils.js';

/* ---------- Mensch ärgere dich nicht · Ansicht ---------- */

const LUDO_NEUTRAL = '#8A93B8';

const LUDO_HOP_MS = 140;

const LUDO_FLY_MS = 520;

/* Drehwinkel (Grad) vom Feld a zum Feld b, für die Laufrichtungs-Pfeile. */
const ludoAngle = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

/* Kreispfeil in der Brettmitte (im Uhrzeigersinn). */
const LUDO_CENTER_ARROW = (() => {
  const r = 2.9;
  const pt = (deg) => [55 + r * Math.cos((deg * Math.PI) / 180), 55 + r * Math.sin((deg * Math.PI) / 180)];
  const a = pt(-140);
  const b = pt(95);
  const tang = [-Math.sin((95 * Math.PI) / 180), Math.cos((95 * Math.PI) / 180)];
  const nor = [-tang[1], tang[0]];
  const tip = [b[0] + tang[0] * 2.2, b[1] + tang[1] * 2.2];
  const l = [b[0] + nor[0] * 1.5, b[1] + nor[1] * 1.5];
  const rr = [b[0] - nor[0] * 1.5, b[1] - nor[1] * 1.5];
  const f = (v) => v.map((n) => n.toFixed(2)).join(' ');
  return { arc: 'M ' + f(a) + ' A ' + r + ' ' + r + ' 0 1 1 ' + f(b), head: 'M ' + f(l) + ' L ' + f(tip) + ' L ' + f(rr) + ' Z' };
})();

function LudoChips({ players, state, currentIdx }) {
  return (
    <ul className="flex shrink-0 gap-1 px-3 pb-2" aria-label="Fortschritt der Spieler">
      {players.map((p, i) => {
        const prog = ludoProgress(state.figs[i]);
        const active = i === currentIdx;
        const color = colorById(p.colorId);
        const order = state.figs[i].slice().sort((a, b) => b - a);
        return (
          <li
            key={p.id}
            aria-label={p.name + ': ' + prog.goal + ' im Ziel, ' + prog.board + ' unterwegs, ' + prog.house + ' im Haus' + (active ? ', am Zug' : '')}
            className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl border-2 px-0.5 py-1"
            style={active ? { borderColor: color.hex, background: hexA(color.hex, 0.16) } : { borderColor: 'transparent', background: 'rgb(var(--surface-rgb))' }}
          >
            <span className="flex items-center gap-1">
              <PlayerAvatar player={p} size={22} />
              <span className="flex gap-px" aria-hidden="true">
                {order.map((pos, k) => (
                  <span
                    key={k}
                    className="block rounded-full"
                    style={{
                      width: 8, height: 8, boxSizing: 'border-box',
                      background: pos >= 40 ? color.hex : pos >= 0 ? 'transparent' : hexA(color.hex, 0.2),
                      border: pos >= 0 && pos < 40 ? '2px solid ' + color.hex : '2px solid transparent',
                    }}
                  />
                ))}
              </span>
            </span>
            <span className="w-full truncate text-center text-[11px] font-semibold leading-tight text-muted">{p.name}</span>
          </li>
        );
      })}
    </ul>
  );
}

function LudoBoard({ players, state, pi, size, moves, hopIdx, onPick }) {
  const seatOwner = [null, null, null, null];
  state.seats.forEach((q, i) => { seatOwner[q] = i; });
  const qColor = (q) => (seatOwner[q] === null ? LUDO_NEUTRAL : colorById(players[seatOwner[q]].colorId).hex);
  const used = (q) => seatOwner[q] !== null;
  const last = state.phase === 'moved' ? state.last : null;
  const curSeat = state.seats[pi];
  const curColor = colorById(players[pi].colorId).hex;
  const inkStroke = '#0B0E1A';

  const figures = [];
  players.forEach((p, i) => {
    for (let f = 0; f < 4; f++) {
      const pos = state.figs[i][f];
      const seat = state.seats[i];
      const isMover = !!last && last.p === i && last.fig === f;
      const isVictim = !!last && !!last.capture && last.capture.p === i && last.capture.f === f;
      let pt = ludoPoint(seat, pos, f);
      let ms = 0;
      let delay = 0;
      let ease = 'linear';
      if (isMover) {
        const path = ludoPath(seat, f, last.from, last.to);
        pt = path[Math.min(hopIdx, path.length - 1)];
        ms = LUDO_HOP_MS - 10;
      } else if (isVictim) {
        ms = LUDO_FLY_MS;
        delay = (last.from < 0 ? 1 : last.to - last.from) * LUDO_HOP_MS;
        ease = 'cubic-bezier(.3,.7,.3,1)';
      }
      figures.push({ key: i + '-' + f, i, f, pt, ms, delay, ease, hex: colorById(p.colorId).hex, isMover });
    }
  });
  figures.sort((a, b) => Number(a.isMover) - Number(b.isMover));

  const movable = new Map();
  moves.forEach((m) => {
    if (m.from < 0) state.figs[pi].forEach((pos, f) => { if (pos < 0) movable.set(f, m); });
    else movable.set(m.fig, m);
  });

  return (
    <svg
      viewBox="0 0 110 110"
      width={size}
      height={size}
      className="block shrink-0"
      role="group"
      aria-label="Spielbrett"
      style={{ touchAction: 'manipulation', overflow: 'visible' }}
    >
      <rect x="0" y="0" width="110" height="110" rx="7" style={{ fill: 'rgb(var(--surface-rgb))' }} />
      <rect x="0.5" y="0.5" width="109" height="109" rx="6.5" fill="none" strokeWidth="1" style={{ stroke: 'rgb(var(--line-rgb))' }} />

      {[0, 1, 2, 3].map((q) => {
        const c = LUDO_HOUSE_CENTER[q];
        const col = qColor(q);
        const u = used(q);
        return (
          <g key={'house' + q}>
            <rect x={c[0] - 17} y={c[1] - 17} width="34" height="34" rx="9" fill={hexA(col, u ? 0.14 : 0.06)} stroke={hexA(col, u ? 0.6 : 0.25)} strokeWidth="1.2" />
            {LUDO_HOUSE_SPOTS.map((o, k) => (
              <circle key={k} cx={c[0] + o[0]} cy={c[1] + o[1]} r="4.6" fill={hexA(col, u ? 0.2 : 0.08)} stroke={hexA(col, u ? 0.7 : 0.3)} strokeWidth="1" />
            ))}
          </g>
        );
      })}

      {LUDO_GOAL.map((lane, q) => {
        const col = qColor(q);
        const u = used(q);
        const entry = LUDO_RING[(q * 10 + 39) % 40];
        return (
          <g key={'goal' + q}>
            {lane.map(([c, r], k) => (
              <circle key={k} cx={c * 10 + 5} cy={r * 10 + 5} r="4.2" fill={hexA(col, u ? 0.28 : 0.07)} stroke={hexA(col, u ? 0.95 : 0.3)} strokeWidth="1" />
            ))}
            <path
              d="M -1.4 -2 L 1.6 0 L -1.4 2"
              fill="none"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              stroke={hexA(col, u ? 0.95 : 0.35)}
              transform={'translate(' + (lane[0][0] * 10 + 5) + ' ' + (lane[0][1] * 10 + 5) + ') rotate(' + ludoAngle(entry, lane[0]) + ')'}
            />
          </g>
        );
      })}

      {LUDO_RING.map(([c, r], i) => {
        const cx = c * 10 + 5;
        const cy = r * 10 + 5;
        const isStart = i % 10 === 0;
        if (isStart) {
          const q = i / 10;
          const col = qColor(q);
          return (
            <g key={'f' + i}>
              <circle cx={cx} cy={cy} r="4.8" fill={used(q) ? col : hexA(col, 0.3)} stroke={used(q) ? '#F4F1E8' : hexA(col, 0.5)} strokeWidth="1.1" />
              <path
                d="M -1.5 -2.1 L 1.7 0 L -1.5 2.1"
                fill="none"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                stroke={used(q) ? inkStroke : hexA('#F4F1E8', 0.5)}
                transform={'translate(' + cx + ' ' + cy + ') rotate(' + ludoAngle(LUDO_RING[i], LUDO_RING[(i + 1) % 40]) + ')'}
              />
            </g>
          );
        }
        return (
          <g key={'f' + i}>
            <circle cx={cx} cy={cy} r="4.2" strokeWidth="0.9" style={{ fill: 'rgb(var(--raised-rgb))', stroke: 'rgb(var(--line-rgb))' }} />
            {i % 5 === 2 && (
              <path
                d="M -1.2 -1.8 L 1.4 0 L -1.2 1.8"
                fill="none"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                stroke="rgba(166,174,203,.55)"
                transform={'translate(' + cx + ' ' + cy + ') rotate(' + ludoAngle(LUDO_RING[i], LUDO_RING[(i + 1) % 40]) + ')'}
              />
            )}
          </g>
        );
      })}

      <circle cx="55" cy="55" r="4.5" fill={hexA(curColor, 0.22)} stroke={hexA(curColor, 0.9)} strokeWidth="0.9" />
      <path d={LUDO_CENTER_ARROW.arc} fill="none" stroke="#F4F1E8" strokeWidth="1" strokeLinecap="round" />
      <path d={LUDO_CENTER_ARROW.head} fill="#F4F1E8" />

      {moves.map((m) => {
        const pt = ludoPoint(curSeat, m.to, m.fig);
        return (
          <circle
            key={'t' + m.fig + '-' + m.to}
            data-target={m.to}
            cx={pt.x}
            cy={pt.y}
            r="5.3"
            fill={hexA(curColor, 0.18)}
            stroke={curColor}
            strokeWidth="1.2"
            strokeDasharray="1.7 1.5"
            pointerEvents="none"
          />
        );
      })}

      {last && (() => {
        const pt = ludoPoint(state.seats[last.p], last.to, last.fig);
        return <circle className="anim-beat" cx={pt.x} cy={pt.y} r="5.8" fill="none" strokeWidth="1.5" pointerEvents="none" style={{ stroke: 'rgb(var(--accent-rgb))' }} />;
      })()}

      {figures.map((fg) => (
        <g
          key={fg.key}
          data-pawn={fg.key}
          pointerEvents="none"
          style={{ transform: 'translate(' + fg.pt.x + 'px, ' + fg.pt.y + 'px)', transition: fg.ms ? 'transform ' + fg.ms + 'ms ' + fg.ease + ' ' + fg.delay + 'ms' : 'none' }}
        >
          <circle r="4.5" cy="0.8" fill="rgba(0,0,0,.4)" />
          <circle r="3.9" fill={fg.hex} stroke={inkStroke} strokeWidth="1" />
          <circle r="2.2" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="0.8" />
          <circle cx="-1.2" cy="-1.4" r="0.95" fill="rgba(255,255,255,.75)" />
        </g>
      ))}

      {Array.from(movable.entries()).map(([f, m]) => {
        const pt = ludoPoint(curSeat, state.figs[pi][f], f);
        const label = m.from < 0 ? 'Figur aus dem Haus auf das Startfeld setzen' : 'Figur ' + (f + 1) + ' um ' + (m.to - m.from) + ' ziehen';
        return (
          <g
            key={'m' + f}
            role="button"
            tabIndex={0}
            aria-label={label}
            data-movable={f}
            style={{ cursor: 'pointer', outline: 'none' }}
            onClick={() => onPick(f)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(f); } }}
          >
            <circle className="anim-beat" cx={pt.x} cy={pt.y} r="5.6" fill="none" strokeWidth="1.6" style={{ stroke: 'rgb(var(--accent-rgb))' }} />
            <circle cx={pt.x} cy={pt.y} r="8.2" fill="rgba(0,0,0,0)" />
          </g>
        );
      })}
    </svg>
  );
}

function ludoStatusText({ state, player, players, rolling, moves, forced, threeTries }) {
  if (state.phase === 'over') return players[state.winner].name + ' hat gewonnen!';
  if (rolling) return 'Der Würfel rollt …';
  if (state.phase === 'roll') {
    if (threeTries) return 'Keine Figur im Spiel: Versuch ' + (state.tries + 1) + ' von 3. Du brauchst eine 6.';
    if (state.again) return 'Eine 6! ' + player.name + ' würfelt nochmal.';
    return player.name + ' ist dran. Tippe auf den Würfel.';
  }
  if (state.phase === 'move') {
    if (forced === 'exit') return 'Eine 6: Setze eine Figur auf dein Startfeld.';
    if (forced === 'start') return 'Das Startfeld muss frei werden: Zieh die Figur vom Start.';
    if (moves.length === 1) return state.autoMove ? 'Nur ein Zug möglich: wird automatisch gezogen.' : 'Nur ein Zug möglich: Tippe die leuchtende Figur.';
    return 'Tippe eine leuchtende Figur, um ' + (state.roll === 1 ? '1 Feld' : state.roll + ' Felder') + ' zu ziehen.';
  }
  if (state.phase === 'nomove') {
    if (threeTries && state.tries < 3) return 'Keine 6. Noch ' + (3 - state.tries) + (state.tries === 2 ? ' Versuch.' : ' Versuche.');
    return 'Kein Zug möglich. Weiter …';
  }
  if (state.phase === 'moved' && state.last) {
    const mover = players[state.last.p];
    if (state.last.capture) return mover.name + ' schlägt ' + players[state.last.capture.p].name + '!';
    if (state.last.to >= 40 && state.last.from < 40) return mover.name + ' kommt ins Zielhaus.';
    if (state.last.from < 0) return mover.name + ' setzt eine Figur raus.';
    return mover.name + ' zieht ' + (state.last.d === 1 ? '1 Feld' : state.last.d + ' Felder') + '.';
  }
  return '';
}

function LudoGame({ players, player, round, gameState: state, setGameState, endTurn, pause, finish, recordGameResult, online }) {
  const pi = players.findIndex((p) => p.id === player.id);
  const color = colorById(player.colorId);
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(5);
  const [hop, setHop] = useState({ no: -1, i: 0 });
  const [size, setSize] = useState(0);
  const areaRef = useRef(null);
  const rollTimers = useRef([]);
  const rollBusy = useRef(false);
  const live = useRef(null);
  live.current = { state, pi, setGameState, endTurn };
  useReportResult('maedn', recordGameResult, state.phase === 'over', state.phase === 'over' ? [players[state.winner].id] : [], players);

  const info = state.phase === 'move' ? ludoLegalMoves(state, pi, state.roll) : { moves: [], forced: null };
  const moves = info.moves;
  const threeTries = ludoThreeTries(state.figs[pi]);
  const canRoll = state.phase === 'roll' && !rolling;
  const hopIdx = state.phase === 'moved' && state.last && hop.no === state.last.no ? hop.i : 0;

  /* Brettgröße: das größte Quadrat, das in den freien Bereich passt. */
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return undefined;
    const measure = () => {
      const w = el.clientWidth - 16;
      const h = el.clientHeight - 8;
      setSize(Math.max(0, Math.floor(Math.min(w, h))));
    };
    measure();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(el); }
    window.addEventListener('resize', measure);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  useEffect(() => () => { rollBusy.current = false; rollTimers.current.forEach((t) => { clearTimeout(t); clearInterval(t); }); }, []);

  const commitMove = (fig) => {
    const L = live.current;
    const next = ludoApplyMove(L.state, L.pi, fig);
    if (!next) return;
    haptic(next.last.capture ? [20, 40, 30] : 15);
    L.setGameState(next);
  };

  const advance = () => {
    const L = live.current;
    const res = ludoContinue(L.state, L.pi);
    if (!res) return;
    if (res.endTurn) L.endTurn(res.state);
    else L.setGameState(res.state);
  };

  /* Kein Zug möglich: nach 1 Sekunde automatisch weiter. */
  useEffect(() => {
    if (state.phase !== 'nomove') return undefined;
    const t = setTimeout(advance, 1000);
    return () => clearTimeout(t);
  }, [state.phase, state.tries, state.moveNo, pi]);

  /* Zug wurde ausgeführt: Figur hüpft Feld für Feld, danach geht es weiter. */
  useEffect(() => {
    if (state.phase !== 'moved' || !state.last) return undefined;
    const last = state.last;
    const steps = last.from < 0 ? 1 : last.to - last.from;
    const timers = [];
    for (let k = 1; k <= steps; k++) timers.push(setTimeout(() => setHop({ no: last.no, i: k }), k * LUDO_HOP_MS));
    timers.push(setTimeout(advance, steps * LUDO_HOP_MS + (last.capture ? LUDO_FLY_MS : 0) + 320));
    return () => timers.forEach(clearTimeout);
  }, [state.phase, state.moveNo]);

  /* Auto-Zug: genau ein möglicher Zug wird nach kurzer Pause gezogen. */
  useEffect(() => {
    if (state.phase !== 'move' || !state.autoMove || moves.length !== 1) return undefined;
    const fig = moves[0].fig;
    const t = setTimeout(() => commitMove(fig), 850);
    return () => clearTimeout(t);
  }, [state.phase, state.moveNo, state.tries, state.autoMove, moves.length, pi]);

  const rollDice = () => {
    const L = live.current;
    if (L.state.phase !== 'roll' || rolling || rollBusy.current) return;
    rollBusy.current = true;
    haptic(20);
    setRolling(true);
    const value = 1 + Math.floor(Math.random() * 6);
    const spin = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 85);
    const done = setTimeout(() => {
      clearInterval(spin);
      setFace(value);
      setRolling(false);
      rollBusy.current = false;
      const L2 = live.current;
      if (L2.state.phase === 'roll') L2.setGameState(ludoRoll(L2.state, L2.pi, value));
    }, 780);
    rollTimers.current = [spin, done];
  };

  const toggleAuto = () => setGameState({ ...state, autoMove: !state.autoMove });

  const over = state.phase === 'over';
  const winner = over ? players[state.winner] : null;
  const shown = rolling ? face : state.roll !== null ? state.roll : face;
  const status = ludoStatusText({ state, player, players, rolling, moves, forced: info.forced, threeTries });

  let label = 'Würfeln';
  let sub = 'Tippe zum Würfeln';
  if (rolling) { label = 'Würfelt …'; sub = ' '; }
  else if (state.phase === 'roll') {
    if (threeTries) sub = 'Versuch ' + (state.tries + 1) + ' von 3';
    else if (state.again) { label = 'Nochmal würfeln'; sub = 'Nach der 6 geht es weiter'; }
  } else if (state.phase === 'move') { label = state.roll + ' gewürfelt'; sub = 'Wähle eine Figur'; }
  else if (state.phase === 'nomove') { label = 'Kein Zug'; sub = state.roll + ' gewürfelt'; }
  else if (state.phase === 'moved') { label = state.roll + ' gewürfelt'; sub = 'Zug läuft'; }

  const newRound = () => {
    endTurn(ludoCreateState(players, { autoMove: state.autoMove }), { nextIndex: mod(state.winner + 1, players.length), handover: true });
  };

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex shrink-0 items-center gap-1.5 px-3 pb-2 pt-2">
        <IconButton label="Pausieren und zum Start" onClick={pause} className="bg-raised"><House size={22} aria-hidden="true" /></IconButton>
        <div className="flex min-w-0 flex-1 items-center gap-2 pl-1">
          <PlayerAvatar player={player} size={36} />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-extrabold leading-tight" style={{ color: color.hex }}>{player.name}</p>
            <p className="text-xs font-semibold leading-tight text-muted">{over ? 'Spiel beendet' : 'Runde ' + round}</p>
          </div>
        </div>
        <button
          type="button"
          aria-pressed={state.autoMove}
          aria-label={'Auto-Zug: ' + (state.autoMove ? 'an' : 'aus')}
          onClick={toggleAuto}
          className={cx(
            'flex h-12 shrink-0 items-center gap-1.5 rounded-2xl border-2 px-3 transition active:scale-95',
            state.autoMove ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-surface text-muted',
            FOCUS_RING
          )}
        >
          <Zap size={18} strokeWidth={2.6} aria-hidden="true" />
          <span className="flex flex-col items-start leading-none">
            <span className="text-[11px] font-bold">Auto-Zug</span>
            <span className="mt-0.5 text-sm font-extrabold">{state.autoMove ? 'An' : 'Aus'}</span>
          </span>
        </button>
      </header>

      <LudoChips players={players} state={state} currentIdx={over ? state.winner : pi} />

      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center px-2">
        {size > 0 && (
          <LudoBoard players={players} state={state} pi={pi} size={size} moves={moves} hopIdx={hopIdx} onPick={commitMove} />
        )}
      </div>

      <div className="shrink-0 px-3 pt-1" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        {!over && <p aria-live="polite" className="mb-1.5 flex min-h-[2.5rem] items-center justify-center text-center text-sm font-semibold leading-snug">{status}</p>}
        {over ? (
          <div
            className="anim-pop flex flex-col gap-2 rounded-3xl border-2 p-3"
            style={{ borderColor: colorById(winner.colorId).hex, background: 'radial-gradient(100% 120% at 50% 0%, ' + hexA(colorById(winner.colorId).hex, 0.25) + ', transparent 75%), rgb(var(--surface-rgb))' }}
          >
            <div className="flex items-center gap-3">
              <Trophy size={32} strokeWidth={2.2} className="shrink-0 text-accent" aria-hidden="true" />
              <PlayerAvatar player={winner} size={44} />
              <div className="min-w-0">
                <p className="truncate font-display text-2xl font-extrabold leading-tight" style={{ color: colorById(winner.colorId).hex }}>{winner.name} gewinnt!</p>
                <p className="text-sm text-muted">Alle 4 Figuren sind im Ziel.</p>
              </div>
            </div>
            {online ? online.endActions : (
              <div className="flex gap-2">
                <Button variant="primary" size="act" icon={Play} onClick={newRound}>Neue Runde</Button>
                <Button variant="secondary" size="act" icon={Flag} fit onClick={finish} className="px-4">Beenden</Button>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={rollDice}
            disabled={!canRoll}
            aria-label={canRoll ? 'Würfeln' : label}
            className={cx(
              'relative flex h-20 w-full items-center gap-4 rounded-3xl border-2 px-4 text-left transition active:scale-[0.98] disabled:opacity-100',
              canRoll && 'anim-ready',
              FOCUS_RING
            )}
            style={canRoll
              ? { background: color.hex, borderColor: color.hex, color: INK_ON_COLOR, '--glow': hexA(color.hex, 0.55) }
              : { background: 'rgb(var(--surface-rgb))', borderColor: 'rgb(var(--line-rgb))' }}
          >
            <LudoDie key={rolling ? 'rolling' : 'r' + state.moveNo + '-' + state.tries + '-' + state.roll} value={shown} size={56} rolling={rolling} className={!rolling && state.roll !== null ? 'anim-land' : undefined} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-display text-2xl font-extrabold leading-tight">{label}</span>
              <span className={cx('truncate text-sm font-semibold', canRoll ? 'opacity-75' : 'text-muted')}>{sub}</span>
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

export { LUDO_NEUTRAL, LUDO_HOP_MS, LUDO_FLY_MS, ludoAngle, LUDO_CENTER_ARROW, LudoChips, LudoBoard, ludoStatusText, LudoGame };
