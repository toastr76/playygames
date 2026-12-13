import { useRef, useState } from 'react';
import { House, Play, RotateCcw, Trophy } from 'lucide-react';
import { Button, FOCUS_RING } from '../../components/ui/Button.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { ConfirmSheet } from '../../components/ui/Sheet.jsx';
import { TTT_GLYPH, TTT_MAX_MARKS, tttCaption, tttHasProgress, tttMove, tttNextRound, tttRestart, tttVanishing } from './logic.js';
import { useElementSize } from '../../hooks/useElementSize.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { cx, hexA } from '../../lib/utils.js';

/* ---------- Tic-Tac-Toe · Oberfläche ---------- */

/* X (Sitz 0) und O (Sitz 1) als Linien-SVG. animate: das Zeichen wird beim Setzen "gemalt". */
function TttMark({ seat, color, size, weight = 12, animate = false }) {
  const cls = animate ? 'anim-ttt-draw' : undefined;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" className="block shrink-0">
      {seat === 0 ? (
        <path d="M27 27 L73 73 M73 27 L27 73" pathLength="1" className={cls} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" />
      ) : (
        <circle cx="50" cy="50" r="25" pathLength="1" className={cls} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" />
      )}
    </svg>
  );
}

function TttSide({ player, seat, active, faded }) {
  const color = colorById(player.colorId);
  return (
    <div data-seat={seat} data-active={active ? 'true' : 'false'} className={cx('flex min-w-0 flex-col items-center gap-1.5 transition-opacity', faded && 'opacity-50')}>
      <PlayerAvatar player={player} size={44} ring={active} />
      <p className="flex max-w-full items-center gap-1 text-sm font-extrabold leading-tight" style={{ color: color.hex }}>
        <TttMark seat={seat} color={color.hex} size={14} weight={18} />
        <span className="truncate">{player.name}</span>
      </p>
    </div>
  );
}

function tttResultInfo(state, players) {
  const color = (seat) => colorById(players[seat].colorId).hex;
  const nextName = players[1 - state.starter].name;
  const score = state.scores[0] + ' : ' + state.scores[1];
  if (state.phase === 'over') {
    const w = state.winner;
    const single = state.rules.match === 'single';
    return {
      title: players[w].name + (single ? ' gewinnt!' : ' gewinnt das Match'),
      sub: single ? 'Drei in einer Reihe.' : 'Endstand ' + score + ' nach ' + state.round + (state.round === 1 ? ' Runde' : ' Runden'),
      color: color(w),
      trophy: true,
    };
  }
  if (state.result && state.result.kind === 'win') {
    return { title: players[state.result.seat].name + ' gewinnt die Runde', sub: 'Stand ' + score + ' · ' + nextName + ' beginnt', color: color(state.result.seat), trophy: false };
  }
  return { title: 'Unentschieden', sub: 'Kein Punkt · ' + nextName + ' beginnt', color: null, trophy: false };
}

function TicTacToeGame({ players, gameState: state, setGameState, endTurn, pause, endSession, recordGameResult, online }) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [boxRef, box] = useElementSize();
  const handled = useRef(null);
  const mountKey = useRef(state.round + ':' + state.moves);
  const over = state.phase === 'over';
  useReportResult('tictactoe', recordGameResult, over, over && state.winner !== null ? [players[state.winner].id] : [], players);

  const colors = players.map((p) => colorById(p.colorId).hex);
  const playing = state.phase === 'play';
  const fading = tttVanishing(state);
  const win = state.result && state.result.kind === 'win' ? state.result : null;
  const ghostOk = !!state.vanished && (state.round + ':' + state.moves) !== mountKey.current;

  /* Quadratisches Brett: so groß wie der freie Platz zwischen Kopf und Fuß, aber nie breiter als der Bildschirm. */
  const S = Math.max(0, Math.floor(Math.min(box.w, box.h)));
  const pad = Math.round(S * 0.04);
  const gap = Math.round(S * 0.035);
  const cellPx = (S - 2 * pad - 2 * gap) / 3;
  const markPx = Math.max(24, Math.floor(cellPx * 0.7));
  const center = (k) => pad + cellPx / 2 + k * (cellPx + gap);
  const pointOf = (i) => ({ x: center(i % 3), y: center(Math.floor(i / 3)) });

  /* Ein Zug oder eine Aktion zählt nur einmal pro Zustand, auch bei zwei Fingern im selben Moment. */
  const claim = () => {
    if (handled.current === state) return false;
    handled.current = state;
    return true;
  };

  const play = (cell) => {
    const next = tttMove(state, cell);
    if (!next || !claim()) return;
    haptic(next.phase === 'play' ? 12 : 40);
    if (next.phase === 'play') endTurn(next, { nextIndex: next.turn });
    else setGameState(next);
  };

  const nextRound = () => {
    const next = tttNextRound(state);
    if (!next || !claim()) return;
    haptic(15);
    endTurn(next, { nextIndex: next.turn });
  };

  const restart = (swap) => {
    if (!claim()) return;
    const next = tttRestart(state, swap);
    setConfirmRestart(false);
    haptic(15);
    endTurn(next, { nextIndex: next.turn });
  };

  const onRestart = () => {
    if (over) restart(true);
    else if (tttHasProgress(state)) setConfirmRestart(true);
    else restart(false);
  };

  const toLobby = () => {
    if (over) endSession();
    pause();
  };

  const info = playing ? null : tttResultInfo(state, players);
  const mover = players[state.turn];
  const moverMarks = state.marks[state.turn].length;
  const infinity = state.rules.mode === 'infinity';
  let hint = null;
  if (playing && infinity) {
    hint = moverMarks >= TTT_MAX_MARKS
      ? 'Dein gestricheltes Zeichen verschwindet mit diesem Zug.'
      : 'Noch ' + (TTT_MAX_MARKS - moverMarks) + ' Zeichen, dann verschwindet dein ältestes.';
  }

  const lineGeom = win && S > 0 ? (() => {
    const a = pointOf(win.line[0]);
    const b = pointOf(win.line[2]);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ext = cellPx * 0.3;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    return { x1: a.x - ux * ext, y1: a.y - uy * ext, x2: b.x + ux * ext, y2: b.y + uy * ext };
  })() : null;

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <h1 className="sr-only">Tic-Tac-Toe</h1>
      <header className="shrink-0 px-3 pb-1 pt-3" aria-label="Spielstand">
        <div className="grid items-start gap-2" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)' }}>
          <TttSide player={players[0]} seat={0} active={playing && state.turn === 0} faded={(playing && state.turn !== 0) || (over && state.winner !== 0)} />
          <div className="flex flex-col items-center pt-0.5">
            <p data-score className="flex items-baseline font-display text-4xl font-extrabold leading-none tabular-nums" role="status" aria-label={'Stand ' + state.scores[0] + ' zu ' + state.scores[1]}>
              <span data-score-seat="0" style={{ color: colors[0] }}>{state.scores[0]}</span>
              <span className="px-1.5 text-muted" aria-hidden="true">:</span>
              <span data-score-seat="1" style={{ color: colors[1] }}>{state.scores[1]}</span>
            </p>
            <p data-caption className="mt-1.5 whitespace-nowrap text-[11px] font-bold leading-tight text-muted">{tttCaption(state)}</p>
            <p className="whitespace-nowrap text-[11px] font-extrabold leading-tight text-accent">{infinity ? '∞ Infinity' : 'Klassisch'}</p>
          </div>
          <TttSide player={players[1]} seat={1} active={playing && state.turn === 1} faded={(playing && state.turn !== 1) || (over && state.winner !== 1)} />
        </div>
      </header>

      <div ref={boxRef} className="relative mx-4 my-2 min-h-0 flex-1">
        {S > 0 && (
          <div
            data-ttt-board
            role="group"
            aria-label="Spielfeld"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-line bg-surface"
            style={{ width: S, height: S, padding: pad }}
          >
            <div className="grid h-full w-full grid-cols-3 grid-rows-3" style={{ gap }}>
              {state.board.map((owner, i) => {
                const filled = owner !== null;
                const isFading = filled && fading[owner] === i;
                const inWin = !!win && win.line.includes(i);
                const ghost = !filled && ghostOk && state.vanished && state.vanished.cell === i;
                const label = 'Feld ' + (i + 1) + ', Reihe ' + (Math.floor(i / 3) + 1) + ', Spalte ' + ((i % 3) + 1) + ': '
                  + (filled ? TTT_GLYPH[owner] + ' von ' + players[owner].name + (isFading ? ', verschwindet beim nächsten Zug' : '') : 'frei');
                return (
                  <button
                    key={i}
                    type="button"
                    data-cell={i}
                    data-mark={filled ? TTT_GLYPH[owner] : ''}
                    data-fading={isFading ? 'true' : 'false'}
                    aria-label={label}
                    disabled={!playing || filled}
                    onClick={() => play(i)}
                    className={cx(
                      'relative flex items-center justify-center rounded-2xl border-2 transition-colors disabled:opacity-100',
                      !filled && playing ? 'border-line bg-raised active:bg-line' : 'border-line bg-raised',
                      FOCUS_RING
                    )}
                    style={inWin ? { borderColor: colors[win.seat], background: hexA(colors[win.seat], 0.18) } : (filled && state.lastMove === i && playing ? { borderColor: hexA(colors[owner], 0.55) } : undefined)}
                  >
                    {filled && (
                      <span className={isFading ? 'anim-ttt-pulse' : undefined} style={isFading ? { opacity: 0.5 } : undefined}>
                        <TttMark seat={owner} color={colors[owner]} size={markPx} animate={state.lastMove === i} />
                      </span>
                    )}
                    {isFading && (
                      <span aria-hidden="true" className="pointer-events-none absolute inset-1.5 rounded-xl" style={{ border: '2.5px dashed ' + colors[owner] }} />
                    )}
                    {ghost && (
                      <span aria-hidden="true" data-ghost className="anim-ttt-vanish pointer-events-none absolute inset-0 flex items-center justify-center">
                        <TttMark seat={state.vanished.seat} color={colors[state.vanished.seat]} size={markPx} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {lineGeom && (
              <svg
                key={state.round + ':' + state.moves}
                data-ttt-line
                className="pointer-events-none absolute left-0 top-0"
                width={S}
                height={S}
                viewBox={'0 0 ' + S + ' ' + S}
                aria-hidden="true"
              >
                <line x1={lineGeom.x1} y1={lineGeom.y1} x2={lineGeom.x2} y2={lineGeom.y2} pathLength="1" className="anim-ttt-line" stroke={colors[win.seat]} strokeOpacity="0.28" strokeWidth={cellPx * 0.2} strokeLinecap="round" />
                <line x1={lineGeom.x1} y1={lineGeom.y1} x2={lineGeom.x2} y2={lineGeom.y2} pathLength="1" className="anim-ttt-line" stroke={colors[win.seat]} strokeWidth={Math.max(6, cellPx * 0.09)} strokeLinecap="round" />
              </svg>
            )}
          </div>
        )}
      </div>

      <section className="flex min-h-[116px] shrink-0 flex-col justify-center px-4" aria-live="polite" aria-label="Status">
        {playing ? (
          <div data-ttt-status="play" className="flex flex-col items-center gap-1 text-center">
            <p className="flex items-center gap-2 font-display text-2xl font-extrabold leading-tight" style={{ color: colors[state.turn] }}>
              <TttMark seat={state.turn} color={colors[state.turn]} size={24} weight={16} />
              <span className="truncate">{mover.name} ist dran</span>
            </p>
            {hint && <p className="max-w-full text-[13px] font-semibold leading-snug text-muted">{hint}</p>}
          </div>
        ) : (
          <div data-ttt-status={over ? 'over' : state.result.kind === 'win' ? 'round-win' : 'draw'} className="flex flex-col gap-2">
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

export { TttMark, TttSide, tttResultInfo, TicTacToeGame };
