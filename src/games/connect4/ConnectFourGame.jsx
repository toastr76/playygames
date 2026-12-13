import { useEffect, useRef, useState } from 'react';
import { House, Play, RotateCcw, Trophy } from 'lucide-react';
import { Button, FOCUS_RING } from '../../components/ui/Button.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { ConfirmSheet } from '../../components/ui/Sheet.jsx';
import { C4_COLS, C4_ROWS, c4Caption, c4Drop, c4DropRow, c4HasProgress, c4NextRound, c4Restart } from './logic.js';
import { useElementSize } from '../../hooks/useElementSize.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { cx, hexA } from '../../lib/utils.js';

function c4ResultInfo(state, players) {
  const color = (seat) => colorById(players[seat].colorId).hex;
  const nextName = players[1 - state.starter].name;
  const score = state.scores[0] + ' : ' + state.scores[1];
  if (state.phase === 'over') {
    const w = state.winner;
    const single = state.rules.match === 'single';
    return {
      title: players[w].name + (single ? ' gewinnt!' : ' gewinnt das Match'),
      sub: single ? 'Vier in einer Reihe.' : 'Endstand ' + score + ' nach ' + state.round + (state.round === 1 ? ' Runde' : ' Runden'),
      color: color(w),
      trophy: true,
    };
  }
  if (state.result && state.result.kind === 'win') {
    return { title: players[state.result.seat].name + ' gewinnt die Runde', sub: 'Stand ' + score + ' · ' + nextName + ' beginnt', color: color(state.result.seat), trophy: false };
  }
  return { title: 'Unentschieden', sub: 'Kein Punkt · ' + nextName + ' beginnt', color: null, trophy: false };
}

/* Größtes 7x6-Brett, das in den freien Platz passt. Liefert Rand, Abstand, Feldgröße und Brettmaße in Pixeln. */
function c4Layout(w, h) {
  for (let B = Math.floor(w); B >= 70; B--) {
    const pad = Math.round(B * 0.025);
    const gap = Math.round(B * 0.02);
    const cell = Math.floor((B - 2 * pad - (C4_COLS - 1) * gap) / C4_COLS);
    const W = C4_COLS * cell + (C4_COLS - 1) * gap + 2 * pad;
    const H = C4_ROWS * cell + (C4_ROWS - 1) * gap + 2 * pad;
    if (cell >= 8 && H <= h) return { pad, gap, cell, W, H };
  }
  return null;
}

/* ---------- Vier Gewinnt · Oberfläche ---------- */

function C4Side({ player, seat, active, faded }) {
  const color = colorById(player.colorId);
  return (
    <div data-seat={seat} data-active={active ? 'true' : 'false'} className={cx('flex min-w-0 flex-col items-center gap-1.5 transition-opacity', faded && 'opacity-50')}>
      <PlayerAvatar player={player} size={44} ring={active} />
      <p className="flex max-w-full items-center gap-1.5 text-sm font-extrabold leading-tight" style={{ color: color.hex }}>
        <span aria-hidden="true" className="block size-3 shrink-0 rounded-full" style={{ background: color.hex }} />
        <span className="truncate">{player.name}</span>
      </p>
    </div>
  );
}

function ConnectFourGame({ players, gameState: state, setGameState, endTurn, pause, endSession, recordGameResult, online }) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [hot, setHot] = useState(null);
  const [flash, setFlash] = useState(null);
  const [boxRef, box] = useElementSize();
  const handled = useRef(null);
  const flashTimer = useRef(null);
  const lastDrop = useRef({ col: -1, at: 0 });
  const key = state.round + ':' + state.moves;
  const mountKey = useRef(key);
  /* Der zuletzt gefallene Stein fällt nur, wenn er in dieser Ansicht gesetzt wurde, nicht beim Fortsetzen. */
  const animate = mountKey.current ? key !== mountKey.current : true;
  useEffect(() => { if (key !== mountKey.current) mountKey.current = ''; }, [key]);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const over = state.phase === 'over';
  useReportResult('connect4', recordGameResult, over, over && state.winner !== null ? [players[state.winner].id] : [], players);

  const colors = players.map((p) => colorById(p.colorId).hex);
  const playing = state.phase === 'play';
  const win = state.result && state.result.kind === 'win' ? state.result : null;
  const winSet = win ? new Set(win.line) : null;
  const L = c4Layout(box.w, box.h);
  const litCol = playing ? (hot !== null ? hot : (flash ? flash.col : null)) : null;
  const litColor = hot !== null ? colors[state.turn] : (flash ? colors[flash.seat] : colors[state.turn]);
  const ghostRow = playing && hot !== null ? c4DropRow(state.board, hot) : -1;

  /* Eine Aktion zählt nur einmal pro Zustand, auch bei zwei Fingern im selben Moment. */
  const claim = () => {
    if (handled.current === state) return false;
    handled.current = state;
    return true;
  };

  const drop = (col) => {
    const now = Date.now();
    /* Doppeltipp in dieselbe Spalte direkt nacheinander zählt nur einmal. */
    if (lastDrop.current.col === col && now - lastDrop.current.at < 300) return;
    const next = c4Drop(state, col);
    if (!next || !claim()) return;
    lastDrop.current = { col, at: now };
    haptic(next.phase === 'play' ? 12 : 40);
    setHot(null);
    setFlash({ col, seat: state.turn });
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 600);
    if (next.phase === 'play') endTurn(next, { nextIndex: next.turn });
    else setGameState(next);
  };

  const nextRound = () => {
    const next = c4NextRound(state);
    if (!next || !claim()) return;
    haptic(15);
    endTurn(next, { nextIndex: next.turn });
  };

  const restart = (swap) => {
    if (!claim()) return;
    const next = c4Restart(state, swap);
    setConfirmRestart(false);
    haptic(15);
    endTurn(next, { nextIndex: next.turn });
  };

  const onRestart = () => {
    if (over) restart(true);
    else if (c4HasProgress(state)) setConfirmRestart(true);
    else restart(false);
  };

  const toLobby = () => {
    if (over) endSession();
    pause();
  };

  const info = playing ? null : c4ResultInfo(state, players);
  const mover = players[state.turn];

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <h1 className="sr-only">Vier Gewinnt</h1>
      <header className="shrink-0 px-3 pb-1 pt-3" aria-label="Spielstand">
        <div className="grid items-start gap-2" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)' }}>
          <C4Side player={players[0]} seat={0} active={playing && state.turn === 0} faded={(playing && state.turn !== 0) || (over && state.winner !== 0)} />
          <div className="flex flex-col items-center pt-0.5">
            <p data-score className="flex items-baseline font-display text-4xl font-extrabold leading-none tabular-nums" role="status" aria-label={'Stand ' + state.scores[0] + ' zu ' + state.scores[1]}>
              <span data-score-seat="0" style={{ color: colors[0] }}>{state.scores[0]}</span>
              <span className="px-1.5 text-muted" aria-hidden="true">:</span>
              <span data-score-seat="1" style={{ color: colors[1] }}>{state.scores[1]}</span>
            </p>
            <p data-caption className="mt-1.5 whitespace-nowrap text-[11px] font-bold leading-tight text-muted">{c4Caption(state)}</p>
            <p className="whitespace-nowrap text-[11px] font-extrabold leading-tight text-accent">Vier Gewinnt</p>
          </div>
          <C4Side player={players[1]} seat={1} active={playing && state.turn === 1} faded={(playing && state.turn !== 1) || (over && state.winner !== 1)} />
        </div>
      </header>

      <div ref={boxRef} className="relative mx-1 my-2 min-h-0 flex-1">
        {L && (
          <div
            data-c4-board
            role="group"
            aria-label="Spielfeld"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl bg-surface"
            style={{ width: L.W, height: L.H, boxShadow: 'inset 0 0 0 1px rgb(var(--line-rgb))' }}
          >
            {litCol !== null && (
              <span
                data-c4-band
                aria-hidden="true"
                className="pointer-events-none absolute top-0 rounded-2xl transition-opacity"
                style={{
                  left: L.pad + litCol * (L.cell + L.gap) - L.gap / 2,
                  width: L.cell + L.gap,
                  height: L.H,
                  background: hexA(litColor, 0.16),
                  boxShadow: 'inset 0 0 0 1.5px ' + hexA(litColor, 0.55),
                }}
              />
            )}
            <div
              className="pointer-events-none absolute inset-0 grid"
              style={{ padding: L.pad, gap: L.gap, gridTemplateColumns: 'repeat(' + C4_COLS + ', ' + L.cell + 'px)', gridTemplateRows: 'repeat(' + C4_ROWS + ', ' + L.cell + 'px)' }}
            >
              {state.board.map((owner, idx) => {
                const row = Math.floor(idx / C4_COLS);
                const col = idx % C4_COLS;
                const isWin = !!winSet && winSet.has(idx);
                const isLast = state.lastMove === idx;
                const falling = isLast && animate;
                const ghost = owner === null && ghostRow === row && hot === col;
                let discStyle = null;
                if (owner !== null) {
                  const hex = colors[owner];
                  const fall = (row + 1) * (L.cell + L.gap) + L.pad;
                  const dur = 230 + 55 * (row + 1);
                  const animations = [];
                  if (falling) animations.push('c4-fall ' + dur + 'ms linear both');
                  if (isWin) animations.push('c4-win 1.1s ease-in-out ' + (falling ? dur : 0) + 'ms infinite');
                  discStyle = {
                    background: hex,
                    '--fall': -fall + 'px',
                    '--glow': hex,
                    opacity: win && !isWin ? 0.4 : 1,
                    boxShadow: isWin
                      ? '0 0 0 3px rgba(255,255,255,0.92), 0 0 16px 4px ' + hex
                      : 'inset 0 -3px 0 rgba(0,0,0,0.25), inset 0 3px 0 rgba(255,255,255,0.28)',
                    animation: animations.length ? animations.join(', ') : undefined,
                  };
                }
                return (
                  <div
                    key={idx}
                    data-cell={idx}
                    data-row={row}
                    data-col-of={col}
                    data-owner={owner === null ? '' : owner}
                    className="relative rounded-full"
                    style={{ background: 'rgb(var(--ink-rgb))', boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.55)' }}
                  >
                    {ghost && <span aria-hidden="true" data-ghost className="absolute inset-0 rounded-full" style={{ background: colors[state.turn], opacity: 0.32 }} />}
                    {owner !== null && (
                      <span
                        data-disc
                        data-win={isWin ? 'true' : 'false'}
                        data-last={isLast ? 'true' : 'false'}
                        data-owner={owner}
                        className="absolute inset-0 flex items-center justify-center rounded-full"
                        style={discStyle}
                      >
                        {isLast && !win && <span aria-hidden="true" className="block rounded-full bg-white/80" style={{ width: Math.max(4, L.cell * 0.18), height: Math.max(4, L.cell * 0.18) }} />}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {Array.from({ length: C4_COLS }, (_, c) => {
              const left = c === 0 ? 0 : L.pad + c * (L.cell + L.gap) - L.gap / 2;
              const right = c === C4_COLS - 1 ? L.W : L.pad + (c + 1) * (L.cell + L.gap) - L.gap / 2;
              const row = c4DropRow(state.board, c);
              return (
                <button
                  key={c}
                  type="button"
                  data-col={c}
                  data-lit={litCol === c ? 'true' : 'false'}
                  data-full={row < 0 ? 'true' : 'false'}
                  disabled={!playing || row < 0}
                  aria-label={'Spalte ' + (c + 1) + (row < 0 ? ': voll' : ': ' + (row + 1) + (row === 0 ? ' Platz frei' : ' Plätze frei'))}
                  onClick={() => drop(c)}
                  onPointerDown={() => setHot(c)}
                  onPointerUp={(e) => { if (e.pointerType !== 'mouse') setHot(null); }}
                  onPointerCancel={() => setHot(null)}
                  onPointerLeave={() => setHot(null)}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHot(c); }}
                  className={cx('absolute top-0 h-full rounded-2xl disabled:opacity-100', FOCUS_RING)}
                  style={{ left, width: right - left, touchAction: 'manipulation' }}
                />
              );
            })}
          </div>
        )}
      </div>

      <section className="flex min-h-[116px] shrink-0 flex-col justify-center px-4" aria-live="polite" aria-label="Status">
        {playing ? (
          <div data-c4-status="play" className="flex flex-col items-center gap-1 text-center">
            <p className="flex items-center gap-2 font-display text-2xl font-extrabold leading-tight" style={{ color: colors[state.turn] }}>
              <span aria-hidden="true" className="block size-5 shrink-0 rounded-full" style={{ background: colors[state.turn] }} />
              <span className="truncate">{mover.name} ist dran</span>
            </p>
            <p className="max-w-full text-[13px] font-semibold leading-snug text-muted">Tippe eine Spalte, der Stein fällt nach unten.</p>
          </div>
        ) : (
          <div data-c4-status={over ? 'over' : state.result.kind === 'win' ? 'round-win' : 'draw'} className="flex flex-col gap-2">
            <div className="text-center">
              <p className="flex items-center justify-center gap-2 font-display text-xl font-extrabold leading-tight" style={info.color ? { color: info.color } : undefined}>
                {info.trophy && <Trophy size={22} strokeWidth={2.4} className="shrink-0 text-accent" aria-hidden="true" />}
                <span className="min-w-0 break-words">{info.title}</span>
              </p>
              <p className="mt-0.5 text-sm font-semibold leading-snug text-muted">{info.sub}</p>
            </div>
            {!over && <Button variant="primary" size="lg" icon={Play} onClick={nextRound}>Nächste Runde</Button>}
          </div>
        )}
      </section>

      <div className="shrink-0 border-t border-line bg-ink/95 px-3 pt-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        {online ? (
          over ? online.endActions : <Button variant="secondary" size="act" icon={House} onClick={toLobby} className="text-base">{online.isHost ? 'Partie abbrechen' : 'Gruppe verlassen'}</Button>
        ) : (
          <div className="flex gap-2">
            <Button variant={over ? 'primary' : 'secondary'} size="act" icon={RotateCcw} onClick={onRestart} className="text-base">Neustart</Button>
            <Button variant="secondary" size="act" icon={House} onClick={toLobby} className="text-base">Zur Lobby</Button>
          </div>
        )}
      </div>

      <ConfirmSheet
        open={confirmRestart}
        title="Match neu starten?"
        message={'Der Zwischenstand (' + state.scores[0] + ' : ' + state.scores[1] + ') geht verloren und ein neues Match beginnt.'}
        confirmLabel="Neu starten"
        onCancel={() => setConfirmRestart(false)}
        onConfirm={() => restart(false)}
      />
    </div>
  );
}

export { c4ResultInfo, c4Layout, C4Side, ConnectFourGame };
