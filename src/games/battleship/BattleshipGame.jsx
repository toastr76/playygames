import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Flame, House, RotateCcw, RotateCw, Shuffle, Trophy, Undo2 } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from '../../components/ui/Button.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { BS_SHIPS, BS_SIZE, bsAfloat, bsBoardCells, bsCells, bsCheck, bsCreateState, bsDef, bsEndTurn, bsFinishPlacement, bsFire, bsFleetComplete, bsKey, bsLabel, bsPlace, bsRandomFleet, bsRemove, bsResultText, bsSetFleet, bsSunkShips } from './logic.js';
import { useElementSize } from '../../hooks/useElementSize.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { clamp, cx } from '../../lib/utils.js';

/* ---------- Schiffe versenken · Oberfläche ---------- */

const BS_WATER = '#0E2347';

const BS_LINE = 'rgba(140,190,255,0.16)';

const BS_STYLES = {
  water: { bg: BS_WATER },
  miss: { bg: BS_WATER },
  ship: { bg: '#5D7EA8' },
  hit: { bg: '#6B1F2C' },
  sunk: { bg: '#3A0F1A' },
};

function BsCellView({ d, cell, flashBad, isLast }) {
  const st = BS_STYLES[d.state];
  const e = d.edges;
  const edgeColor = d.state === 'sunk' ? '#C4203D' : '#CFE0F5';
  const w = d.state === 'sunk' ? Math.max(2, Math.round(cell * 0.1)) : Math.max(1, Math.round(cell * 0.07));
  const style = {
    width: cell, height: cell, background: flashBad ? '#FF5C6C' : st.bg, boxSizing: 'border-box',
    boxShadow: 'inset 0 0 0 0.5px ' + BS_LINE,
    borderStyle: 'solid', borderColor: edgeColor,
    borderTopWidth: e && e.t ? w : 0, borderRightWidth: e && e.r ? w : 0, borderBottomWidth: e && e.b ? w : 0, borderLeftWidth: e && e.l ? w : 0,
  };
  const icon = Math.max(10, Math.round(cell * 0.58));
  return (
    <span style={style} className={cx('relative flex items-center justify-center', flashBad && 'anim-bs-bad')}>
      {d.state === 'miss' && <span className="rounded-full" style={{ width: Math.max(4, Math.round(cell * 0.28)), height: Math.max(4, Math.round(cell * 0.28)), background: '#7CC4FF' }} />}
      {(d.state === 'hit' || d.state === 'sunk') && (
        <Flame size={icon} strokeWidth={2.4} aria-hidden="true" className={cx(d.state === 'hit' ? 'anim-bs-pop text-[#FF8A4C]' : 'text-[#D9485F]')} />
      )}
      {isLast && <span className="pointer-events-none absolute inset-0 anim-bs-ring" style={{ boxShadow: 'inset 0 0 0 2px #FFC83D' }} />}
    </span>
  );
}

/* Raster mit festem Zellmaß. interactive: jedes Feld ist ein Knopf. */
function BsBoard({ cells, cell, onCell, interactive, label, flash, lastKey, dataKey, className }) {
  return (
    <div
      role="group"
      aria-label={label}
      data-bs-board={dataKey}
      className={cx('grid shrink-0 select-none', className)}
      style={{ gridTemplateColumns: 'repeat(' + BS_SIZE + ', ' + cell + 'px)', gridAutoRows: cell + 'px' }}
    >
      {cells.map((d) => {
        const bad = !!(flash && flash.has(d.key));
        const view = <BsCellView d={d} cell={cell} flashBad={bad} isLast={lastKey === d.key} />;
        if (!interactive) return <div key={d.key} data-cell={d.r + '-' + d.c} data-state={d.state} aria-hidden="true">{view}</div>;
        return (
          <button
            key={d.key}
            type="button"
            data-cell={d.r + '-' + d.c}
            data-state={d.state}
            aria-label={bsLabel(d.r, d.c) + ': ' + ({ water: 'frei', miss: 'Wasser', ship: 'Schiff', hit: 'Treffer', sunk: 'versenkt' })[d.state]}
            onClick={() => onCell(d.r, d.c)}
            className={cx('block touch-manipulation p-0 outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent active:brightness-125')}
            style={{ width: cell, height: cell }}
          >
            {view}
          </button>
        );
      })}
    </div>
  );
}

function bsCellSize(w, h, pad) {
  if (!w || !h) return 0;
  return Math.max(0, Math.floor(Math.min((w - 2 * pad) / BS_SIZE, h / BS_SIZE)));
}

function BsShipDots({ len, tone, size }) {
  return (
    <span className="inline-flex shrink-0 gap-[2px]" aria-hidden="true">
      {Array.from({ length: len }, (_, i) => <span key={i} className="rounded-[2px]" style={{ width: size || 9, height: size || 9, background: tone }} />)}
    </span>
  );
}

/* Flotte aufstellen. */
/* Online: beide stellen gleichzeitig auf. Die Flotte bleibt bis „Bereit“ nur auf diesem Handy
   und wird dann als Intent „fleet“ beim Host eingereicht (der sie vollständig prüft). */
function BsPlacement({ players, gameState: state, setGameState, endTurn, pause, online }) {
  const seat = online ? online.seat : state.placing;
  const me = players[seat];
  const color = colorById(me.colorId).hex;
  const [localFleet, setLocalFleet] = useState(() => state.fleets[seat] || []);
  const [sent, setSent] = useState(false);
  const fleet = online ? localFleet : state.fleets[seat];
  const ready = !!(online && Array.isArray(state.ready) && state.ready[seat]);
  const foeReady = !!(online && Array.isArray(state.ready) && state.ready[1 - seat]);
  const waiting = ready || sent;
  const unplaced = (f) => { const d = BS_SHIPS.find((s) => !f.some((x) => x.id === s.id)); return d ? d.id : null; };
  const [dir, setDir] = useState('h');
  const [sel, setSel] = useState(() => unplaced(fleet));
  const [bad, setBad] = useState(null);
  const [areaRef, area] = useElementSize();
  const cell = bsCellSize(area.w, area.h, 3);
  const complete = bsFleetComplete(fleet);
  const cells = bsBoardCells(fleet, [], true);
  const flash = bad ? new Set(bad.cells.map(([r, c]) => bsKey(r, c))) : null;
  const def = sel ? bsDef(sel) : null;

  useEffect(() => {
    if (!bad) return undefined;
    const id = setTimeout(() => setBad(null), 520);
    return () => clearTimeout(id);
  }, [bad]);

  const update = (next) => {
    if (online) { if (!waiting) setLocalFleet(next); return; }
    const s = bsSetFleet(state, seat, next);
    if (s) setGameState(s);
  };
  useEffect(() => {
    if (!sent || ready) return undefined;
    const t = setTimeout(() => setSent(false), 4000); /* keine Bestätigung vom Host: erneut erlauben */
    return () => clearTimeout(t);
  }, [sent, ready]);
  const onCell = (r, c) => {
    if (waiting) return;
    if (sel) {
      const chk = bsCheck(fleet, sel, r, c, dir);
      if (!chk.ok) { setBad({ cells: chk.cells.length ? chk.cells : [[clamp(r, 0, BS_SIZE - 1), clamp(c, 0, BS_SIZE - 1)]], k: Date.now() }); haptic([30, 30, 30]); return; }
      const next = bsPlace(fleet, sel, r, c, dir);
      update(next); setSel(unplaced(next)); haptic(10);
      return;
    }
    const hit = fleet.find((s) => bsCells(s).some(([rr, cc]) => rr === r && cc === c));
    if (hit) { update(bsRemove(fleet, hit.id)); setSel(hit.id); setDir(hit.dir); haptic(8); }
  };
  const pick = (id) => {
    const placed = fleet.find((s) => s.id === id);
    if (placed) { update(bsRemove(fleet, id)); setDir(placed.dir); setSel(id); } else setSel(id);
    haptic(8);
  };
  const random = () => { update(bsRandomFleet(Math.random)); setSel(null); haptic(15); };
  const reset = () => { update([]); setSel(BS_SHIPS[0].id); haptic(15); };
  const done = () => {
    if (online) {
      if (waiting || !bsFleetComplete(fleet)) return;
      haptic(20);
      setSent(true);
      online.sendIntent('fleet', { fleet });
      return;
    }
    const next = bsFinishPlacement(state, Math.random);
    if (!next) return;
    haptic(20);
    /* handover: true, auch wenn derselbe Spieler die Schlacht beginnt: die Flotte darf der andere nicht sehen */
    endTurn(next, { nextIndex: next.phase === 'battle' ? next.turn : 1, handover: true });
  };

  const hint = waiting
    ? (foeReady ? 'Beide bereit, die Schlacht beginnt …' : 'Flotte steht. Warte auf ' + players[1 - seat].name + ' …')
    : def
    ? def.name + ' (' + def.len + ') · Startfeld antippen'
    : complete ? 'Fertig! Tippe ein Schiff zum Verschieben.' : 'Wähle ein Schiff aus.';

  return (
    <div className="flex h-full min-h-0 flex-col px-3" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 10px)' }}>
      <h1 className="sr-only">Schiffe versenken, Flotte aufstellen</h1>
      <header className="flex shrink-0 items-center gap-2 pb-0.5 pt-1">
        <PlayerAvatar player={me} size={36} ring />
        <div className="min-w-0 flex-1">
          <p data-bs-who className="truncate font-display text-xl font-extrabold leading-tight" style={{ color }}>{me.name}</p>
          <p className="truncate text-[13px] font-semibold text-muted">{online ? 'Flotte aufstellen' + (foeReady ? ' · Gegner ist bereit' : '') : 'Flotte aufstellen (' + (seat + 1) + '/2)'}</p>
        </div>
        <IconButton label="Pausieren und zur Lobby" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>

      <ul aria-label="Schiffe" className="flex shrink-0 justify-between gap-1.5 py-1">
        {BS_SHIPS.map((s) => {
          const placed = fleet.some((x) => x.id === s.id);
          const on = sel === s.id;
          return (
            <li key={s.id} className="min-w-0 flex-1">
              <button
                type="button"
                data-ship={s.id}
                data-placed={placed ? 'true' : 'false'}
                data-selected={on ? 'true' : 'false'}
                aria-pressed={on}
                aria-label={s.name + ', ' + s.len + ' Felder, ' + (placed ? 'platziert, tippen zum Verschieben' : 'noch nicht platziert')}
                onClick={() => pick(s.id)}
                className={cx('flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl border-2 transition active:scale-95', FOCUS_RING, on ? 'border-accent bg-accent/15' : placed ? 'border-line bg-surface' : 'border-line bg-raised')}
              >
                <BsShipDots len={s.len} tone={placed ? '#5D7EA8' : on ? 'rgb(var(--accent-rgb))' : '#CFE0F5'} size={s.len > 3 ? 8 : 9} />
                <span className="flex items-center gap-0.5 text-[11px] font-bold leading-none text-muted">{placed ? <Check size={11} strokeWidth={3.4} aria-hidden="true" /> : null}{s.len}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p data-bs-hint aria-live="polite" className="h-5 shrink-0 truncate text-center text-[13px] font-semibold leading-5 text-muted">{hint}</p>

      <div ref={areaRef} className="relative -mx-3 flex min-h-0 flex-1 items-center justify-center">
        {cell > 0 && <BsBoard cells={cells} cell={cell} interactive onCell={onCell} label="Dein Feld" flash={flash} dataKey="place" />}
      </div>

      <div className="flex shrink-0 flex-col gap-1.5 pt-1.5">
        <Button variant="secondary" size="md" wrap icon={RotateCw} onClick={() => { setDir(dir === 'h' ? 'v' : 'h'); haptic(8); }} data-bs-rotate data-dir={dir}>
          Drehen (Horizontal / Vertikal){' '}<span className="text-accent">· {dir === 'h' ? 'Horizontal' : 'Vertikal'}</span>
        </Button>
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" size="md" wrap icon={Shuffle} onClick={random} data-bs-random>Zufällig platzieren</Button>
          <Button variant="secondary" size="md" wrap icon={Undo2} onClick={reset} data-bs-reset>Zurücksetzen</Button>
        </div>
        <Button variant="primary" size="lg" icon={online ? Check : ArrowRight} disabled={!complete || waiting} onClick={done} data-bs-done>
          {online ? (waiting ? 'Bereit · warte auf Gegner' : 'Bereit') : 'Fertig – Weitergeben'}
        </Button>
      </div>
    </div>
  );
}

function BsFleetStatus({ fleet, shots, label, tone }) {
  const sunk = new Set(bsSunkShips(fleet, shots).map((s) => s.id));
  return (
    <div className="flex items-center gap-1">
      <span className="w-11 shrink-0 text-[10px] font-extrabold uppercase tracking-wide text-muted">{label}</span>
      <ul className="flex gap-1" aria-label={label}>
        {BS_SHIPS.map((s) => {
          const gone = sunk.has(s.id);
          return (
            <li key={s.id} data-fleet-ship={s.id} data-sunk={gone ? 'true' : 'false'} title={s.name + (gone ? ' versenkt' : '')} className={cx('flex h-5 items-center rounded-md px-1', gone ? 'bg-[#3A0F1A] opacity-80' : 'bg-raised')} style={gone ? { boxShadow: 'inset 0 0 0 1.5px #C4203D' } : undefined}>
              <BsShipDots len={s.len} tone={gone ? '#C4203D' : tone} size={5} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* Schlacht: oben die eigene Flotte klein, unten das Radar zum Schießen. */
/* Online: me ist immer der eigene Sitz. Geschossen wird nur im eigenen Zug, danach wechselt der Zug automatisch. */
function BsBattle({ players, gameState: state, setGameState, endTurn, pause, online }) {
  const me = online ? online.seat : state.turn;
  const myTurn = !online || state.turn === me;
  const foe = 1 - me;
  const meP = players[me];
  const color = colorById(meP.colorId).hex;
  const [radarRef, area] = useElementSize();
  const [banner, setBanner] = useState(null);
  const [endReady, setEndReady] = useState(state.turnDone);
  const mounted = useRef(false);
  const cell = bsCellSize(area.w, area.h, 3);
  const winH = typeof window !== 'undefined' ? window.innerHeight : 700;
  const mini = winH < 640 ? 11 : winH < 720 ? 13 : 17;
  const myShots = state.shots[me];
  const foeShots = state.shots[foe];
  const last = state.last;

  useEffect(() => {
    if (!state.turnDone) { mounted.current = true; setEndReady(false); return undefined; }
    if (!mounted.current) { mounted.current = true; setEndReady(true); return undefined; }
    const id = setTimeout(() => setEndReady(true), 1000);
    return () => clearTimeout(id);
  }, [state.turnDone, myShots.length]);
  useEffect(() => {
    if (!banner) return undefined;
    const id = setTimeout(() => setBanner(null), 1900);
    return () => clearTimeout(id);
  }, [banner]);

  const radar = bsBoardCells(state.fleets[foe], myShots, false);
  const own = bsBoardCells(state.fleets[me], foeShots, true);
  const enemyLeft = bsAfloat(state.fleets[foe], myShots);
  const ownLeft = bsAfloat(state.fleets[me], foeShots);
  const mineLast = !!(last && last.by === me);
  const lastKey = mineLast ? bsKey(last.r, last.c) : null;
  const ownLastKey = last && last.by === foe ? bsKey(last.r, last.c) : null;

  const fire = (r, c) => {
    if (state.turnDone || !myTurn) return;
    const next = bsFire(state, r, c);
    if (!next) return;
    const res = next.last.res;
    haptic(res === 'miss' ? 12 : res === 'hit' ? 35 : [40, 40, 90]);
    if (res === 'sunk') setBanner({ text: next.last.shipName + ' versenkt!', k: Date.now() });
    setGameState(next);
  };
  const handOver = () => {
    const next = bsEndTurn(state);
    if (!next) return;
    haptic(15);
    endTurn(next, { nextIndex: next.turn });
  };

  /* Online gibt es kein Weitergeben: nach kurzer Pause ist automatisch der Gegner dran. */
  useEffect(() => {
    if (!online || !myTurn || !state.turnDone || !endReady) return undefined;
    const id = setTimeout(handOver, 300);
    return () => clearTimeout(id);
  }, [online, myTurn, state.turnDone, endReady]);

  let status;
  if (online && !myTurn) status = players[state.turn].name + ' zielt auf deine Flotte …';
  else if (mineLast) status = bsResultText(last, state.rules.again, state.turnDone);
  else if (last) status = 'Dein Zug. ' + (last.res === 'miss' ? 'Der Gegner hat zuletzt danebengeschossen.' : last.res === 'hit' ? 'Der Gegner hat dein Schiff getroffen.' : 'Der Gegner hat dein ' + last.shipName + ' versenkt.');
  else status = 'Dein Zug. Tippe ins Radar, um zu schießen.';
  const tone = mineLast ? (last.res === 'miss' ? 'text-[#7CC4FF]' : last.res === 'hit' ? 'text-[#FF8A4C]' : 'text-[#FF5C6C]') : 'text-muted';

  return (
    <div className="flex h-full min-h-0 flex-col px-2" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}>
      <h1 className="sr-only">Schiffe versenken, Schlacht</h1>
      <header className="flex shrink-0 items-center gap-2 px-1 pb-1 pt-1.5">
        <PlayerAvatar player={meP} size={36} ring />
        <p data-bs-who className="min-w-0 flex-1 truncate font-display text-xl font-extrabold leading-tight" style={{ color }}>{online ? (myTurn ? meP.name + ' · du bist dran' : players[state.turn].name + ' ist dran') : meP.name + ' ist dran'}</p>
        <IconButton label="Pausieren und zur Lobby" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>

      <section aria-label="Deine Flotte" className="flex shrink-0 items-center gap-3 px-1 pb-1.5">
        <BsBoard cells={own} cell={mini} label="Deine Flotte" lastKey={ownLastKey} dataKey="own" className="overflow-hidden rounded-md" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p data-bs-enemy-left className="text-[15px] font-extrabold leading-tight">Gegner: <span className="text-accent">{enemyLeft} von {BS_SHIPS.length}</span> Schiffen übrig</p>
          <BsFleetStatus fleet={state.fleets[foe]} shots={myShots} label="Gegner" tone="#CFE0F5" />
          <BsFleetStatus fleet={state.fleets[me]} shots={foeShots} label="Du" tone="#5D7EA8" />
          <p data-bs-own-left className="sr-only">Deine Flotte: {ownLeft} von {BS_SHIPS.length} Schiffen übrig</p>
        </div>
      </section>

      <div ref={radarRef} className="relative -mx-2 flex min-h-0 flex-1 items-center justify-center">
        {cell > 0 && <BsBoard cells={radar} cell={cell} interactive={myTurn} onCell={fire} label="Radar: Feld des Gegners" lastKey={lastKey} dataKey="radar" />}
        {banner && (
          <p key={banner.k} data-bs-banner role="status" className="anim-bs-banner pointer-events-none absolute inset-x-3 top-3 rounded-2xl border-2 border-[#C4203D] bg-[#3A0F1A]/95 px-3 py-2 text-center font-display text-2xl font-extrabold text-[#FF8A9B]">{banner.text}</p>
        )}
      </div>

      <div className="flex h-[64px] shrink-0 flex-col justify-end gap-1.5 pt-1.5">
        {state.turnDone && endReady && !online ? (
          <Button variant="primary" size="lg" wrap icon={ArrowRight} onClick={handOver} data-bs-end>Zug beenden &amp; weitergeben</Button>
        ) : (
          <p data-bs-status role="status" className={cx('flex min-h-[48px] items-center justify-center px-2 text-center text-[15px] font-bold leading-tight', tone)}>{status}</p>
        )}
      </div>
    </div>
  );
}

function BsOver({ players, gameState: state, endTurn, pause, endSession, online }) {
  const w = state.winner;
  const l = 1 - w;
  const wp = players[w];
  const lp = players[l];
  const [areaRef, area] = useElementSize();
  const cell = Math.max(0, Math.floor(Math.min((area.w - 6) / BS_SIZE, (area.h - 56) / (2 * BS_SIZE))));
  const boards = [w, l].map((seat) => ({ seat, cells: bsBoardCells(state.fleets[seat], state.shots[1 - seat], true) }));
  const again = () => { haptic(15); endTurn(bsCreateState(players, state.rules), { nextIndex: 0, handover: true }); };
  const toLobby = () => { endSession(); pause(); };
  const shots = state.shots[w].length;

  return (
    <div className="flex h-full min-h-0 flex-col px-3" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 10px)' }}>
      <h1 className="sr-only">Schiffe versenken, Ergebnis</h1>
      <div className="shrink-0 pt-3 text-center" role="status">
        <Trophy size={32} strokeWidth={2.2} aria-hidden="true" className="mx-auto text-accent" />
        <p data-bs-result className="mt-1 font-display text-3xl font-extrabold leading-tight" style={{ color: colorById(wp.colorId).hex }}>{wp.name} gewinnt!</p>
        <p className="text-sm font-semibold text-muted">Alle Schiffe von {lp.name} versenkt, mit {shots} {shots === 1 ? 'Schuss' : 'Schüssen'}.</p>
      </div>
      <div ref={areaRef} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 py-2">
        {cell > 0 && boards.map((b) => (
          <section key={b.seat} aria-label={'Flotte von ' + players[b.seat].name} className="flex flex-col items-center gap-0.5">
            <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Flotte von <span style={{ color: colorById(players[b.seat].colorId).hex }}>{players[b.seat].name}</span>{b.seat === l ? ' · versenkt' : ''}</p>
            <BsBoard cells={b.cells} cell={cell} label={'Flotte von ' + players[b.seat].name} dataKey={'final-' + b.seat} className="overflow-hidden rounded-md" />
          </section>
        ))}
      </div>
      {online ? <div className="shrink-0">{online.endActions}</div> : (
        <div className="flex shrink-0 flex-col gap-2">
          <Button variant="primary" size="xl" icon={RotateCcw} onClick={again} data-bs-again>Nochmal spielen</Button>
          <Button variant="secondary" size="lg" icon={House} onClick={toLobby}>Zur Lobby</Button>
        </div>
      )}
    </div>
  );
}

/* Online-Zuschauer: Beide Gewässer nur mit Treffern, Fehlschüssen und versenkten Schiffen (keine Flotten). */
function BsSpectator({ players, gameState: state, pause }) {
  const [areaRef, area] = useElementSize();
  const cell = Math.max(0, Math.floor(Math.min((area.w - 6) / BS_SIZE, (area.h - 56) / (2 * BS_SIZE))));
  const placing = state.phase === 'placement';
  const ready = Array.isArray(state.ready) ? state.ready : [false, false];
  const turnP = placing ? null : players[state.turn];
  return (
    <div className="flex h-full min-h-0 flex-col px-3" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 64px)' }}>
      <h1 className="sr-only">Schiffe versenken, Zuschauer</h1>
      <header className="flex shrink-0 items-center gap-2 pb-1 pt-2">
        <p data-bs-spectator className="min-w-0 flex-1 truncate font-display text-xl font-extrabold leading-tight">
          {placing ? 'Flotten werden aufgestellt' : <span style={{ color: colorById(turnP.colorId).hex }}>{turnP.name} schießt</span>}
        </p>
        <IconButton label="Menü" onClick={pause} className="text-muted"><House size={22} aria-hidden="true" /></IconButton>
      </header>
      <div ref={areaRef} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 py-2">
      {placing ? (
        <ul className="flex w-full flex-col gap-2 self-start">
          {players.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2 pr-3">
              <PlayerAvatar player={p} size={40} />
              <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
              <span className={cx('text-sm font-extrabold', ready[i] ? 'text-accent' : 'text-muted')}>{ready[i] ? 'Bereit' : 'stellt auf …'}</span>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {cell > 0 && [0, 1].map((seat) => (
            <section key={seat} aria-label={'Gewässer von ' + players[seat].name} className="flex flex-col items-center gap-0.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Gewässer von <span style={{ color: colorById(players[seat].colorId).hex }}>{players[seat].name}</span></p>
              <BsBoard cells={bsBoardCells(state.fleets[seat], state.shots[1 - seat], false)} cell={cell} label={'Gewässer von ' + players[seat].name} dataKey={'spec-' + seat} className="overflow-hidden rounded-md" />
            </section>
          ))}
        </>
      )}
      </div>
    </div>
  );
}

function BattleshipGame(props) {
  const { players, gameState: state, recordGameResult } = props;
  const over = state.phase === 'over';
  useReportResult('battleship', recordGameResult, over, over ? [players[state.winner].id] : [], players);
  if (props.online && props.online.spectator && state.phase !== 'over') return <BsSpectator {...props} />;
  if (state.phase === 'placement') return <BsPlacement key={'p' + state.placing} {...props} />;
  if (state.phase === 'battle') return <BsBattle {...props} />;
  return <BsOver {...props} />;
}

export { BS_WATER, BS_LINE, BS_STYLES, BsCellView, BsBoard, bsCellSize, BsShipDots, BsPlacement, BsFleetStatus, BsBattle, BsOver, BsSpectator, BattleshipGame };
