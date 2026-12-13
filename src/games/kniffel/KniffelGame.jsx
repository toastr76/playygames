import { useEffect, useRef, useState } from 'react';
import { Check, Dices, House, Play, Trophy } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from '../../components/ui/Button.jsx';
import { LudoDie } from '../../components/ui/Die.jsx';
import { AppHeader, Page } from '../../components/ui/Page.jsx';
import { AvatarStack, PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { KNIFFEL_BONUS_AT, KNIFFEL_CATS, KNIFFEL_EXTRA_POINTS, KNIFFEL_MAX_ROLLS, KNIFFEL_UPPER_COUNT, kniffelCreateState, kniffelRanking, kniffelRoll, kniffelScore, kniffelScoreIn, kniffelToggleHold, kniffelTotals } from './logic.js';
import { useReportResult } from '../../hooks/useReportResult.js';
import { useViewportWidth } from '../../hooks/useViewport.js';
import { INK_ON_COLOR, colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { cx, hexA } from '../../lib/utils.js';

function KniffelSheet({ players, state, pi, selected }) {
  const n = players.length;
  const cols = 'minmax(100px, 1.6fr) repeat(' + n + ', minmax(0, 1fr))';
  const totals = players.map((_, i) => kniffelTotals(state, i));
  const live = state.phase === 'play' && state.rolls > 0;
  const rows = [];
  for (let ci = 0; ci < KNIFFEL_UPPER_COUNT; ci++) rows.push({ kind: 'cat', ci });
  rows.push({ kind: 'bonus' });
  for (let ci = KNIFFEL_UPPER_COUNT; ci < KNIFFEL_CATS.length; ci++) rows.push({ kind: 'cat', ci });
  if (state.rules.bonus) rows.push({ kind: 'extra' });

  const cellContent = (row, p) => {
    const t = totals[p];
    if (row.kind === 'cat') {
      const v = state.sheets[p][row.ci];
      if (v !== null) return <span className="font-bold">{v}</span>;
      if (p === pi && live) {
        return <span className={cx('font-semibold', selected === row.ci ? 'text-accent' : 'text-muted/60')}>{kniffelScore(row.ci, state.dice)}</span>;
      }
      return <span className="text-muted/30">·</span>;
    }
    if (row.kind === 'bonus') {
      if (t.bonus > 0) return <span className="font-bold text-accent">+{t.bonus}</span>;
      return t.upperDone ? <span className="font-bold">0</span> : <span className="text-[10.5px] text-muted">{t.upper}/{KNIFFEL_BONUS_AT}</span>;
    }
    return state.extras[p] > 0 ? <span className="font-bold text-accent">+{KNIFFEL_EXTRA_POINTS * state.extras[p]}</span> : <span className="text-muted/30">·</span>;
  };

  return (
    <div role="table" aria-label="Kniffelblock" className="h-full overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface">
      <div role="row" className="sticky top-0 z-10 grid bg-surface" style={{ gridTemplateColumns: cols }}>
        <div role="columnheader" className="flex items-end px-2 pb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-muted">Block</div>
        {players.map((p, i) => {
          const color = colorById(p.colorId);
          const active = i === pi;
          return (
            <div
              key={p.id}
              role="columnheader"
              aria-label={p.name + ', ' + totals[i].total + ' Punkte' + (active ? ', am Zug' : '')}
              className="flex min-w-0 flex-col items-center gap-px px-0.5 pb-1 pt-1"
              style={{ borderBottom: '3px solid ' + (active ? color.hex : 'transparent'), background: active ? hexA(color.hex, 0.16) : undefined }}
            >
              <PlayerAvatar player={p} size={22} />
              <span className="w-full truncate text-center text-[10.5px] font-semibold leading-tight text-muted">{p.name}</span>
              <span data-total={i} className={cx('font-display font-extrabold leading-none tabular-nums', n >= 5 ? 'text-[15px]' : 'text-base')}>{totals[i].total}</span>
            </div>
          );
        })}
      </div>
      {rows.map((row) => {
        const isSel = row.kind === 'cat' && selected === row.ci;
        const label = row.kind === 'cat' ? KNIFFEL_CATS[row.ci].label : row.kind === 'bonus' ? 'Bonus ab ' + KNIFFEL_BONUS_AT : 'Kniffel-Bonus';
        return (
          <div
            key={row.kind === 'cat' ? 'c' + row.ci : row.kind}
            role="row"
            data-row={row.kind === 'cat' ? row.ci : row.kind}
            className={cx('grid border-t border-line/60', row.kind !== 'cat' && 'bg-raised/50', isSel && 'bg-accent/15')}
            style={{ gridTemplateColumns: cols }}
          >
            <div role="rowheader" className={cx('flex h-[25px] items-center truncate px-1.5 text-[12px]', row.kind === 'cat' ? 'font-semibold' : 'font-bold text-muted', isSel && 'text-accent')}>{label}</div>
            {players.map((p, i) => (
              <div
                key={p.id}
                role="cell"
                data-cell={i + '-' + (row.kind === 'cat' ? row.ci : row.kind)}
                className="flex h-[25px] items-center justify-center text-[13px] tabular-nums"
                style={i === pi ? { background: hexA(colorById(p.colorId).hex, 0.1) } : undefined}
              >
                {cellContent(row, i)}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function KniffelPodium({ players, state, endTurn, pause, endSession, recordGameResult, online }) {
  const ranking = kniffelRanking(state);
  const winners = ranking.filter((r) => r.place === 1);
  useReportResult('kniffel', recordGameResult, true, winners.map((w) => players[w.index].id), players);
  const lead = players[winners[0].index];
  const leadColor = colorById(lead.colorId);
  const medal = { 1: '#FFD23F', 2: '#C5CCE0', 3: '#E0A070' };

  const again = () => {
    endTurn(kniffelCreateState(players, state.rules), { nextIndex: 0, handover: true });
  };
  const toLobby = () => {
    endSession();
    pause();
  };

  return (
    <Page
      header={<AppHeader title="Kniffel" subtitle="Siegerehrung" />}
      footer={online ? online.endActions : (
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" icon={Play} onClick={again}>Nochmal spielen</Button>
          <Button variant="secondary" size="lg" icon={House} onClick={toLobby}>Zur Lobby</Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-4">
        <section
          className="anim-pop flex flex-col items-center gap-2 rounded-3xl border-2 px-4 py-5 text-center"
          style={{ borderColor: leadColor.hex, background: 'radial-gradient(100% 80% at 50% 0%, ' + hexA(leadColor.hex, 0.28) + ', transparent 75%), rgb(var(--surface-rgb))' }}
        >
          <Trophy size={40} strokeWidth={2.2} className="text-accent" aria-hidden="true" />
          {winners.length === 1 ? <PlayerAvatar player={lead} size={88} /> : <AvatarStack players={winners.map((w) => players[w.index])} size={64} />}
          <h2 className="max-w-full break-words font-display text-3xl font-extrabold leading-tight" style={{ color: leadColor.hex }}>
            {winners.length === 1 ? lead.name + ' gewinnt!' : 'Unentschieden!'}
          </h2>
          <p className="text-base font-bold">
            {winners.length === 1 ? 'mit ' + winners[0].total + ' Punkten' : winners.map((w) => players[w.index].name).join(' & ') + ' teilen sich den Sieg mit je ' + winners[0].total + ' Punkten'}
          </p>
        </section>

        <ol aria-label="Rangliste" className="flex flex-col gap-2">
          {ranking.map((r) => {
            const p = players[r.index];
            return (
              <li
                key={p.id}
                data-place={r.place}
                className={cx('flex items-center gap-3 rounded-2xl border bg-surface p-2 pr-3', r.place === 1 ? 'border-accent/70' : 'border-line')}
              >
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold"
                  style={{ background: medal[r.place] || 'rgb(var(--raised-rgb))', color: medal[r.place] ? INK_ON_COLOR : 'rgb(var(--muted-rgb))' }}
                >
                  {r.place}
                </span>
                <PlayerAvatar player={p} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    oben {r.upper}{r.bonus > 0 ? ' + Bonus ' + r.bonus : ''} · unten {r.lower}{r.extra > 0 ? ' + ' + r.extra : ''}
                  </span>
                </span>
                <span className="font-display text-2xl font-extrabold tabular-nums">{r.total}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </Page>
  );
}

function KniffelGame({ players, player, gameState: state, setGameState, endTurn, pause, endSession, recordGameResult, online }) {
  const pi = players.findIndex((p) => p.id === player.id);
  const color = colorById(player.colorId);
  const vw = useViewportWidth();
  const [rolling, setRolling] = useState(false);
  const [faces, setFaces] = useState([1, 2, 3, 4, 5]);
  const [selected, setSelected] = useState(null);
  const rollTimers = useRef([]);
  const rollBusy = useRef(false);
  const live = useRef(null);
  live.current = { state, pi, setGameState };

  useEffect(() => () => { rollBusy.current = false; rollTimers.current.forEach((t) => { clearTimeout(t); clearInterval(t); }); }, []);

  if (state.phase === 'over') return <KniffelPodium players={players} state={state} endTurn={endTurn} pause={pause} endSession={endSession} online={online} recordGameResult={recordGameResult} />;

  const dieSize = Math.max(44, Math.min(56, Math.floor((vw - 24 - 4 * 8) / 5)));
  const mine = state.sheets[pi];
  const open = KNIFFEL_CATS.map((c, i) => i).filter((i) => mine[i] === null);
  const rolled = state.rolls > 0;
  const canRoll = !rolling && state.rolls < KNIFFEL_MAX_ROLLS;
  const canHold = !rolling && state.rolls >= 1 && state.rolls < KNIFFEL_MAX_ROLLS;
  const filled = kniffelTotals(state, pi).filled;
  const potential = (i) => (rolled ? kniffelScore(i, state.dice) : null);
  const selPoints = selected !== null && rolled ? kniffelScore(selected, state.dice) : null;

  const rollDice = () => {
    const L = live.current;
    if (L.state.phase !== 'play' || L.state.rolls >= KNIFFEL_MAX_ROLLS || rollBusy.current) return;
    rollBusy.current = true;
    haptic(20);
    setRolling(true);
    setSelected(null);
    const finals = Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6));
    const spin = setInterval(() => setFaces(Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6))), 80);
    const done = setTimeout(() => {
      clearInterval(spin);
      rollBusy.current = false;
      setRolling(false);
      const L2 = live.current;
      const next = kniffelRoll(L2.state, finals);
      if (next) L2.setGameState(next);
    }, 700);
    rollTimers.current = [spin, done];
  };

  const toggleHold = (i) => {
    const next = kniffelToggleHold(state, i);
    if (next) { haptic(10); setGameState(next); }
  };

  const commit = () => {
    if (selected === null) return;
    const next = kniffelScoreIn(state, pi, selected);
    if (!next) return;
    haptic(25);
    setSelected(null);
    if (next.phase === 'over') setGameState(next);
    else endTurn(next);
  };

  let hint;
  if (rolling) hint = 'Die Würfel rollen …';
  else if (state.rolls === 0) hint = 'Runde ' + (filled + 1) + ' von ' + KNIFFEL_CATS.length + ': Würfle los.';
  else if (selected !== null) hint = selPoints === 0 ? '„' + KNIFFEL_CATS[selected].label + '“ streichen (0 Punkte).' : '„' + KNIFFEL_CATS[selected].label + '“ bringt ' + selPoints + ' Punkte.';
  else if (state.rolls >= KNIFFEL_MAX_ROLLS) hint = 'Letzter Wurf: Wähle ein Feld zum Eintragen.';
  else hint = 'Tippe Würfel zum Halten, oder trage ein.';

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex shrink-0 items-center gap-1.5 px-3 pb-2 pt-2">
        <IconButton label="Pausieren und zum Start" onClick={pause} className="bg-raised"><House size={22} aria-hidden="true" /></IconButton>
        <div className="flex min-w-0 flex-1 items-center gap-2 pl-1">
          <PlayerAvatar player={player} size={36} />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-extrabold leading-tight" style={{ color: color.hex }}>{player.name}</p>
            <p className="text-xs font-semibold leading-tight text-muted">Runde {filled + 1} von {KNIFFEL_CATS.length}</p>
          </div>
        </div>
        <div role="status" aria-label={'Wurf ' + Math.min(state.rolls + (rolling ? 1 : 0), 3) + ' von 3'} className="flex h-12 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-line bg-surface px-3">
          {[0, 1, 2].map((k) => (
            <span key={k} className="block size-3 rounded-full" style={{ background: k < state.rolls + (rolling ? 1 : 0) ? color.hex : 'rgb(var(--raised-rgb))' }} />
          ))}
        </div>
      </header>

      <section className="min-h-0 flex-1 px-3 pb-2" aria-label="Kniffelblock">
        <KniffelSheet players={players} state={state} pi={pi} selected={selected} />
      </section>

      <div className="shrink-0 border-t border-line bg-ink/95 px-3 pt-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        <p aria-live="polite" className="mb-1 flex h-[18px] items-center justify-center truncate text-center text-xs font-semibold text-muted">{hint}</p>

        <div role="group" aria-label="Würfel" className="flex justify-center gap-2 pb-2 pt-2">
          {state.dice.map((value, i) => {
            const held = state.held[i] && rolled;
            const spinning = rolling && !(rolled && state.held[i]);
            const shown = spinning ? faces[i] : value;
            return (
              <button
                key={i}
                type="button"
                data-die={i}
                disabled={!canHold}
                onClick={() => toggleHold(i)}
                aria-pressed={held}
                aria-label={'Würfel ' + (i + 1) + (value ? ': ' + value : ': noch nicht gewürfelt') + (held ? ', gehalten' : '')}
                className={cx('relative shrink-0 rounded-2xl transition-transform duration-150 disabled:opacity-100', FOCUS_RING)}
                style={{
                  transform: held ? 'translateY(-8px)' : undefined,
                  opacity: !rolled && !rolling ? 0.4 : 1,
                  boxShadow: held ? '0 0 0 3px rgb(var(--ink-rgb)), 0 0 0 5.5px rgb(var(--accent-rgb))' : undefined,
                  borderRadius: dieSize * 0.26,
                }}
              >
                <LudoDie value={shown} size={dieSize} rolling={spinning} />
                {held && (
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-accent px-1.5 text-[9px] font-extrabold leading-4 text-onaccent">HALTEN</span>
                )}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Feld wählen"
          className="hand-scroll grid grid-flow-col grid-rows-2 gap-1.5 overflow-x-auto pb-0.5"
          style={{ gridAutoColumns: '146px' }}
        >
          {open.map((i) => {
            const pts = potential(i);
            const sel = selected === i;
            return (
              <button
                key={i}
                type="button"
                data-cat={i}
                disabled={!rolled || rolling}
                onClick={() => setSelected(sel ? null : i)}
                aria-pressed={sel}
                aria-label={KNIFFEL_CATS[i].label + (pts === null ? '' : pts === 0 ? ': 0 Punkte, streichen' : ': ' + pts + ' Punkte')}
                className={cx(
                  'flex h-12 min-w-0 items-center justify-between gap-1 rounded-xl border-2 px-3 text-left transition active:scale-[0.97] disabled:opacity-100',
                  sel ? 'border-accent bg-accent/20' : 'border-line bg-raised',
                  !rolled && 'opacity-50',
                  FOCUS_RING
                )}
              >
                <span className={cx('min-w-0 truncate text-[13px] font-bold leading-tight', pts === 0 && !sel && 'text-muted')}>{KNIFFEL_CATS[i].label}</span>
                <span className={cx('shrink-0 font-display text-xl font-extrabold tabular-nums', pts === 0 ? 'text-muted' : sel ? 'text-accent' : 'text-fg')}>{pts === null ? '–' : pts}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={rollDice}
            disabled={!canRoll}
            aria-label="Würfeln"
            className={cx('flex h-[52px] min-w-0 flex-[1.25] items-center justify-center gap-2 rounded-2xl font-bold transition active:scale-[0.97] disabled:opacity-40', FOCUS_RING)}
            style={{ background: color.hex, color: INK_ON_COLOR }}
          >
            {vw >= 360 && <Dices size={22} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />}
            <span className="flex min-w-0 flex-col items-start leading-tight">
              <span className="truncate text-base">{state.rolls === 0 ? 'Würfeln' : state.rolls >= KNIFFEL_MAX_ROLLS ? 'Keine Würfe mehr' : 'Nochmal würfeln'}</span>
              <span className="truncate text-[11px] font-semibold opacity-75">Wurf {Math.min(state.rolls + 1, 3)} von 3</span>
            </span>
          </button>
          <button
            type="button"
            onClick={commit}
            disabled={selected === null || rolling}
            aria-label="Eintragen"
            className={cx(
              'flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border-2 font-bold transition active:scale-[0.97]',
              selected !== null ? 'border-accent bg-accent text-onaccent' : 'border-line bg-raised text-muted opacity-60',
              FOCUS_RING
            )}
          >
            <Check size={22} strokeWidth={3} aria-hidden="true" className="shrink-0" />
            <span className="truncate text-base">Eintragen</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export { KniffelSheet, KniffelPodium, KniffelGame };
