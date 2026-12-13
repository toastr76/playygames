import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Flag, House, Layers, Play, Trophy } from 'lucide-react';
import { Button, FOCUS_RING, IconButton } from '../../components/ui/Button.jsx';
import { AppHeader, Page } from '../../components/ui/Page.jsx';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar.jsx';
import { Sheet } from '../../components/ui/Sheet.jsx';
import { UNO_COLORS, UNO_DECK, UNO_META, unoCallUno, unoCardName, unoCreateState, unoDraw, unoHandPoints, unoMatches, unoPass, unoPlay, unoPlayable, unoRoundPoints, unoSortHand, unoTopId, unoWhyNot } from './logic.js';
import { UnoCardBack, UnoCardFace } from './UnoCards.jsx';
import { useReportResult } from '../../hooks/useReportResult.js';
import { useViewportHeight } from '../../hooks/useViewport.js';
import { colorById } from '../../lib/config.js';
import { haptic } from '../../lib/haptics.js';
import { cx, hexA, mod } from '../../lib/utils.js';

/* Kartengrößen nach Bildschirmhöhe; sichtbarer Streifen jeder Handkarte bleibt >= 48px breit. */
function unoSizes(height) {
  if (height >= 720) return { hand: 80, overlap: 30, table: 92 };
  if (height >= 620) return { hand: 72, overlap: 24, table: 80 };
  return { hand: 64, overlap: 16, table: 64 };
}

/* ---------- UNO · Spielansicht ---------- */

function UnoChips({ players, state, currentIdx }) {
  return (
    <ul className="flex shrink-0 gap-1 px-3 pb-2" aria-label="Kartenanzahl der Spieler">
      {players.map((p, i) => {
        const count = state.hands[p.id].length;
        const active = i === currentIdx;
        const color = colorById(p.colorId);
        return (
          <li
            key={p.id}
            aria-label={p.name + ': ' + count + (count === 1 ? ' Karte' : ' Karten') + (active ? ', am Zug' : '')}
            className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl border-2 px-0.5 py-1"
            style={active ? { borderColor: color.hex, background: hexA(color.hex, 0.16) } : { borderColor: 'transparent', background: 'rgb(var(--surface-rgb))' }}
          >
            <span className="flex items-center gap-0.5">
              <PlayerAvatar player={p} size={24} />
              <span className={cx('font-display text-lg font-extrabold leading-none tabular-nums', count === 1 ? 'text-danger' : 'text-fg')}>{count}</span>
            </span>
            <span className="w-full truncate text-center text-[11px] font-semibold leading-tight text-muted">{p.name}</span>
          </li>
        );
      })}
    </ul>
  );
}

function UnoColorSheet({ open, onPick, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="Farbe wählen">
      <div className="grid grid-cols-2 gap-3 pb-2">
        {UNO_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onPick(c)}
            aria-label={UNO_META[c].name + ' wählen'}
            className={cx('flex h-24 items-center justify-center rounded-3xl text-2xl font-extrabold transition active:scale-95', FOCUS_RING)}
            style={{ background: UNO_META[c].bg, color: UNO_META[c].on }}
          >
            {UNO_META[c].name}
          </button>
        ))}
      </div>
      <p className="mb-3 text-center text-sm text-muted">Mit dem Schließen bleibt die Karte auf deiner Hand.</p>
    </Sheet>
  );
}

/* player: wer am Zug ist. Online zeigt jedes Handy die Hand des eigenen Spielers (viewer);
   legen, ziehen und UNO! gehen nur, wenn er auch am Zug ist. */
const NO_CARDS = [];

function UnoTurnView({ players, player, idx, turns, gameState: state, setGameState, endTurn, pause, online }) {
  /* Zuschauer (online, ohne Platz in der Runde) sehen keine Handkarten, nur Ablage, Stapel und Kartenzahlen. */
  const spectator = !!(online && online.spectator);
  const viewer = online && online.me ? online.me : player;
  const myTurn = !online || (!spectator && viewer.id === player.id);
  const [selected, setSelected] = useState(null);
  const [pickColorFor, setPickColorFor] = useState(null);
  const [localHint, setLocalHint] = useState(null);
  const [shakeId, setShakeId] = useState(null);
  const cardRefs = useRef({});
  const shakeTimer = useRef(null);
  useEffect(() => () => clearTimeout(shakeTimer.current), []);

  const sizes = unoSizes(useViewportHeight());
  const hand = spectator ? NO_CARDS : state.hands[viewer.id];
  const sorted = useMemo(() => unoSortHand(hand), [hand]);
  const topId = unoTopId(state);
  const color = colorById(player.colorId);
  const meta = UNO_META[state.color];
  const selectedId = selected !== null && hand.includes(selected) ? selected : null;
  const playableCount = hand.filter((id) => unoPlayable(state, id)).length;
  const canPlaySelected = myTurn && selectedId !== null && unoPlayable(state, selectedId);

  /* Nach dem Ziehen die neue Karte ins Bild scrollen und, wenn sie passt, vorauswählen. */
  useEffect(() => {
    if (state.drawnId === null) return;
    const el = cardRefs.current[state.drawnId];
    if (el && el.scrollIntoView) el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [state.drawnId]);

  let baseHint;
  if (spectator) baseHint = player.name + ' ist am Zug. Als Zuschauer bleiben alle Handkarten verdeckt.';
  else if (!myTurn) baseHint = player.name + ' ist am Zug. Du siehst nur deine eigenen Karten.';
  else if (state.pending > 0) baseHint = 'Strafe: ' + state.pending + ' Karten. Lege +2 oder ziehe.';
  else if (state.drawnId !== null) baseHint = unoMatches(state, state.drawnId) ? 'Gezogene Karte passt: legen oder passen.' : 'Passt nicht. Passe, um den Zug zu beenden.';
  else if (playableCount === 0) baseHint = 'Keine passende Karte. Zieh eine Karte.';
  else baseHint = 'Tippe eine angehobene Karte an.';
  const hint = localHint || baseHint;

  const commit = (res) => {
    if (!res) return;
    setLocalHint(null);
    setSelected(null);
    if (res.endTurn === false) {
      setGameState(res.state);
    } else {
      endTurn(res.state, { nextIndex: res.nextIndex });
    }
  };

  const shake = (id) => {
    setShakeId(id);
    clearTimeout(shakeTimer.current);
    shakeTimer.current = setTimeout(() => setShakeId(null), 420);
  };

  const playCard = (id) => {
    if (!myTurn) return;
    if (!unoPlayable(state, id)) { shake(id); haptic(40); setLocalHint(unoWhyNot(state, id)); return; }
    if (UNO_DECK[id].color === 'wild') { setPickColorFor(id); return; }
    haptic(20);
    commit(unoPlay(state, players, idx, id, null));
  };

  const chooseColor = (c) => {
    const id = pickColorFor;
    setPickColorFor(null);
    if (id === null) return;
    haptic(20);
    commit(unoPlay(state, players, idx, id, c));
  };

  const onCardTap = (id) => {
    if (!myTurn) { setSelected(null); setLocalHint('Warte, bis du dran bist.'); return; }
    if (!unoPlayable(state, id)) { setSelected(null); shake(id); haptic(40); setLocalHint(unoWhyNot(state, id)); return; }
    setLocalHint(null);
    if (selectedId === id) playCard(id);
    else setSelected(id);
  };

  const onDraw = () => {
    if (!myTurn) return;
    const res = unoDraw(state, players, idx);
    if (!res) return;
    haptic(15);
    if (res.endTurn === false && unoMatches(state, res.state.drawnId)) {
      commit(res);
      setSelected(res.state.drawnId);
    } else {
      commit(res);
    }
  };

  const onPass = () => { if (myTurn) commit(unoPass(state, players, idx)); };

  const onUno = () => {
    if (!myTurn) return;
    const next = unoCallUno(state, player);
    if (next) { haptic(30); setLocalHint('UNO! gerufen. Jetzt deine vorletzte Karte legen.'); setGameState(next); }
    else setLocalHint('UNO! zählt nur, wenn du genau 2 Karten hast und eine davon legst.');
  };

  const awaitingPass = state.drawnId !== null;
  const drawLabel = awaitingPass ? 'Passen' : state.pending > 0 ? state.pending + ' ziehen' : 'Ziehen';
  const glow = '0 0 0 4px rgb(var(--ink-rgb)), 0 0 0 7px ' + meta.bg + ', 0 0 28px ' + hexA(meta.bg, 0.6);

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex shrink-0 items-center gap-1.5 px-3 pb-2 pt-2">
        <IconButton label="Pausieren und zum Start" onClick={pause} className="bg-raised"><House size={22} aria-hidden="true" /></IconButton>
        <div className="flex min-w-0 flex-1 items-center gap-2 pl-1">
          <PlayerAvatar player={player} size={36} />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-extrabold leading-tight" style={{ color: color.hex }}>{player.name}</p>
            <p className="text-xs font-semibold leading-tight text-muted">{online ? (myTurn ? 'Du bist dran' : 'ist am Zug') : 'am Zug'} · Zug {turns + 1}</p>
          </div>
        </div>
        <div
          role="status"
          aria-label={'Aktuelle Farbe: ' + meta.name}
          className="flex h-12 shrink-0 items-center gap-2 rounded-2xl border-2 bg-surface px-2.5"
          style={{ borderColor: meta.bg }}
        >
          <span className="size-5 rounded-full" style={{ background: meta.bg, boxShadow: '0 0 12px ' + hexA(meta.bg, 0.8) }} />
          <span className="text-sm font-extrabold">{meta.name}</span>
        </div>
        <div
          role="status"
          aria-label={'Spielrichtung: ' + (state.dir === 1 ? 'im Uhrzeigersinn' : 'gegen den Uhrzeigersinn')}
          title={state.dir === 1 ? 'Im Uhrzeigersinn: weiter nach rechts' : 'Gegen den Uhrzeigersinn: weiter nach links'}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl border-2 border-accent bg-accent/15 text-accent"
        >
          {state.dir === 1 ? <ArrowRight size={28} strokeWidth={3} aria-hidden="true" /> : <ArrowLeft size={28} strokeWidth={3} aria-hidden="true" />}
        </div>
      </header>

      <UnoChips players={players} state={state} currentIdx={idx} />

      {state.notes.length > 0 && (
        <p aria-live="polite" className="mx-3 mb-2 line-clamp-3 shrink-0 rounded-2xl border border-line bg-surface px-3 py-2 text-[13px] leading-snug text-muted">
          {state.notes.join(' ')}
        </p>
      )}

      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4">
        <div className="flex items-center justify-center gap-7">
          <button
            type="button"
            onClick={onDraw}
            disabled={awaitingPass || !myTurn}
            aria-label={'Karte ziehen, ' + state.draw.length + ' Karten im Stapel'}
            className={cx('relative flex flex-col items-center gap-1 rounded-2xl transition active:scale-95 disabled:opacity-50', FOCUS_RING)}
          >
            <span className="relative block">
              <UnoCardBack w={sizes.table} className="absolute left-1 top-1 opacity-70" />
              <UnoCardBack w={sizes.table} className="relative" style={{ boxShadow: '0 6px 14px rgba(0,0,0,.5)' }} />
              {state.pending > 0 && (
                <span className="absolute -right-2 -top-2 rounded-full bg-danger px-2 py-0.5 text-sm font-extrabold text-ink">+{state.pending}</span>
              )}
            </span>
            <span className="text-xs font-bold tabular-nums text-muted">{state.draw.length} im Stapel</span>
          </button>
          <div className="flex flex-col items-center gap-1">
            <UnoCardFace key={topId} id={topId} w={sizes.table} className="anim-land" style={{ boxShadow: glow }} />
            <span className="text-xs font-bold text-muted">Ablage</span>
          </div>
        </div>
        <p aria-live="polite" className={cx('max-w-[320px] text-center text-sm font-semibold leading-snug', state.pending > 0 ? 'text-accent' : 'text-fg')}>{hint}</p>
      </section>

      <div className="flex shrink-0 gap-2 px-3 pb-1 pt-1">
        <button
          type="button"
          onClick={onUno}
          disabled={!myTurn}
          aria-pressed={state.unoCalled}
          className={cx(
            'flex h-14 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 px-2 text-xl font-extrabold tracking-wide transition active:scale-[0.97] disabled:opacity-40',
            state.unoCalled ? 'border-transparent bg-danger text-ink' : 'border-danger text-danger',
            FOCUS_RING
          )}
        >
          {state.unoCalled && <Check size={22} strokeWidth={3.2} aria-hidden="true" />}
          UNO!
        </button>
        <Button variant="secondary" size="act" icon={awaitingPass ? ArrowRight : Layers} disabled={!myTurn} onClick={awaitingPass ? onPass : onDraw} className="flex-1">
          {drawLabel}
        </Button>
        <Button variant="primary" size="act" icon={Play} disabled={!canPlaySelected} onClick={() => playCard(selectedId)} className="flex-1">
          Legen
        </Button>
      </div>

      <div
        className="hand-scroll isolate shrink-0 overflow-x-auto overflow-y-hidden"
        style={{ paddingTop: 36, paddingBottom: 'calc(env(safe-area-inset-bottom) + 10px)' }}
        aria-label={spectator ? 'Zuschauer, keine Handkarten' : online ? 'Deine Handkarten, ' + viewer.name : 'Deine Handkarten'}
        data-uno-hand={spectator ? 'spectator' : viewer.id}
      >
        <div className="mx-auto flex w-max items-end px-4">
          {sorted.map((id, i) => {
            const ok = myTurn && unoPlayable(state, id);
            const isSel = id === selectedId;
            const isNew = id === state.drawnId;
            return (
              <button
                key={id}
                ref={(el) => { cardRefs.current[id] = el; }}
                type="button"
                onClick={() => onCardTap(id)}
                aria-label={unoCardName(UNO_DECK[id]) + (ok ? ', spielbar' : ', nicht spielbar')}
                aria-pressed={isSel}
                className={cx('relative shrink-0 rounded-[12px] transition-transform duration-150', FOCUS_RING)}
                style={{
                  width: sizes.hand,
                  marginLeft: i === 0 ? 0 : -sizes.overlap,
                  zIndex: isSel ? 60 : i,
                  transform: 'translateY(' + (isSel ? -28 : ok ? -12 : 0) + 'px)',
                }}
              >
                <span className={cx('block', shakeId === id && 'anim-shake')}>
                  <UnoCardFace
                    id={id}
                    w={sizes.hand}
                    style={{
                      filter: ok ? undefined : 'brightness(0.5) saturate(0.7)',
                      boxShadow: isSel
                        ? '0 0 0 3px rgb(var(--ink-rgb)), 0 0 0 6px rgb(var(--accent-rgb)), 0 12px 22px rgba(0,0,0,.55)'
                        : ok ? '0 0 0 2px rgb(var(--accent-rgb)), 0 8px 16px rgba(0,0,0,.5)' : '0 3px 8px rgba(0,0,0,.5)',
                    }}
                  />
                </span>
                {isNew && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-accent px-2 py-0.5 text-[10px] font-extrabold text-onaccent">NEU</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <UnoColorSheet open={pickColorFor !== null} onPick={chooseColor} onClose={() => setPickColorFor(null)} />
    </div>
  );
}

function UnoWinner({ players, gameState: state, endTurn, pause, finish, recordGameResult, online }) {
  const winnerIdx = players.findIndex((p) => p.id === state.winner);
  const winner = players[winnerIdx];
  useReportResult('uno', recordGameResult, true, [state.winner], players);
  const color = colorById(winner.colorId);
  const points = unoRoundPoints(state);

  const newRound = () => {
    endTurn(unoCreateState(players, state.rules), { nextIndex: mod(winnerIdx + 1, players.length), handover: true });
  };

  return (
    <Page
      header={
        <AppHeader
          title="UNO"
          subtitle="Runde beendet"
          right={<IconButton label="Zum Start" onClick={pause} className="bg-raised"><House size={22} aria-hidden="true" /></IconButton>}
        />
      }
      footer={online ? online.endActions : (
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="xl" icon={Play} onClick={newRound}>Neue Runde</Button>
          <Button variant="ghost" icon={Flag} onClick={finish}>Spiel beenden</Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-4">
        <section
          className="flex flex-col items-center gap-2 rounded-3xl border-2 px-4 py-6 text-center"
          style={{ borderColor: color.hex, background: 'radial-gradient(100% 80% at 50% 0%, ' + hexA(color.hex, 0.28) + ', transparent 75%), rgb(var(--surface-rgb))' }}
        >
          <Trophy size={40} strokeWidth={2.2} className="text-accent" aria-hidden="true" />
          <PlayerAvatar player={winner} size={96} />
          <h2 className="mt-1 max-w-full break-words font-display text-4xl font-extrabold leading-tight" style={{ color: color.hex }}>{winner.name}</h2>
          <p className="text-lg font-bold">gewinnt die Runde</p>
          <p className="text-sm tabular-nums text-muted">{points} Punkte aus den Händen der anderen</p>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Restkarten</h2>
          <ol className="flex flex-col gap-2">
            {players.map((p) => {
              const left = state.hands[p.id].length;
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2 pr-3">
                  <PlayerAvatar player={p} size={36} />
                  <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                  <span className="text-sm tabular-nums text-muted">
                    {left === 0 ? 'fertig' : left + (left === 1 ? ' Karte' : ' Karten') + ' · ' + unoHandPoints(state, p.id) + ' Pkt.'}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </Page>
  );
}

function UnoGame(props) {
  if (props.gameState.winner) return <UnoWinner {...props} />;
  return <UnoTurnView {...props} idx={props.players.findIndex((p) => p.id === props.player.id)} />;
}

export { unoSizes, UnoChips, UnoColorSheet, UnoTurnView, UnoWinner, UnoGame };
