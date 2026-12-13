import { useEffect, useState } from 'react';
import { Check, Copy, Crown, LogOut, Play, Share2, Wifi, WifiOff } from 'lucide-react';
import { cx, hexA } from '../../lib/utils.js';
import { colorById } from '../../lib/config.js';
import { getGame, getGames, playerRangeFor, rangeLabel } from '../../games/registry.js';
import { Button, FOCUS_RING, IconButton } from '../ui/Button.jsx';
import { AppHeader, Page } from '../ui/Page.jsx';
import { ConfirmSheet } from '../ui/Sheet.jsx';
import { PlayerAvatar } from '../ui/PlayerAvatar.jsx';
import { RulesCard } from '../RulesCard.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';
import { OnlinePanel, OnlineUnavailable } from './OnlinePanel.jsx';
import { OnlineGameHost } from './OnlineGameHost.jsx';

const STATUS_TEXT = { connecting: 'Verbinde …', reconnecting: 'Verbindung wird wiederhergestellt …', connected: 'Verbunden', idle: 'Getrennt' };

function ConnectionBadge({ status }) {
  const ok = status === 'connected';
  return (
    <span
      role="status"
      data-online-status={status}
      className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold', ok ? 'border-[#3DDC97]/50 text-[#3DDC97]' : 'border-danger/50 text-danger')}
    >
      {ok ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
      {ok ? 'Online' : 'Offline'}
    </span>
  );
}

function ShareCard({ code, link }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: 'Pass & Play', text: 'Komm in meinen Raum: ' + code, url: link }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      window.prompt('Link kopieren:', link);
    }
  };
  return (
    <section className="flex flex-col items-center gap-2 rounded-3xl border border-accent/60 bg-accent/10 p-4 text-center" aria-label="Raum-Code">
      <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-accent">Raum-Code</p>
      <p data-room-code className="selectable font-display text-6xl font-extrabold leading-none tracking-[0.2em]">{code}</p>
      <p className="selectable max-w-full truncate text-xs text-muted">{link}</p>
      <Button variant="primary" icon={copied ? Check : navigator.share ? Share2 : Copy} onClick={share} className="mt-1">
        {copied ? 'Link kopiert' : 'Link teilen'}
      </Button>
    </section>
  );
}

function RoomLobby({ onHome, onLeave }) {
  const online = useOnline();
  const { room, members, isHost, me, status, actions } = online;
  const game = getGame(room.gameId);
  const range = playerRangeFor(game);
  const n = members.length;
  const issue = n < range.min ? 'Noch ' + (range.min - n) + ' Spieler nötig (' + rangeLabel(range) + ').'
    : n > range.max ? game.title + ' erlaubt höchstens ' + range.max + ' Spieler.' : null;

  return (
    <Page
      header={<AppHeader title="Online-Raum" subtitle={game.title + ' · ' + rangeLabel(range)} onBack={onHome} right={<ConnectionBadge status={status} />} />}
      footer={
        <div className="flex flex-col gap-2">
          {isHost && issue && <p role="alert" className="text-center text-sm font-bold text-danger">{issue}</p>}
          {isHost ? (
            <Button variant="primary" size="xl" icon={Play} disabled={!!issue || status !== 'connected'} onClick={() => actions.startGame(members)} data-room-start>Spiel starten</Button>
          ) : (
            <p className="flex h-16 items-center justify-center rounded-2xl border border-line bg-surface text-center font-bold text-muted">Warte, bis der Host startet …</p>
          )}
          <Button variant="ghost" icon={LogOut} onClick={onLeave}>Raum verlassen</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {online.notice && <p className="rounded-2xl border border-line bg-surface px-3 py-2 text-sm font-semibold">{online.notice}</p>}
        <ShareCard code={room.code} link={actions.roomLink(room.code)} />

        {isHost && (
          <section aria-label="Spiel wählen">
            <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Spiel</h2>
            <div className="hand-scroll -mx-4 flex gap-2 overflow-x-auto px-4">
              {getGames().filter((g) => g.status === 'ready').map((g) => {
                const on = g.id === room.gameId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={on}
                    data-room-game={g.id}
                    onClick={() => actions.setGame(g.id)}
                    className={cx('h-12 shrink-0 whitespace-nowrap rounded-full border-2 px-4 text-sm font-bold transition active:scale-95', on ? 'text-ink' : 'border-line bg-surface text-fg', FOCUS_RING)}
                    style={on ? { background: g.accent, borderColor: g.accent } : undefined}
                  >
                    {g.title}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section aria-label="Mitspieler">
          <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-[0.18em] text-muted">Im Raum · {n}</h2>
          {n === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Verbinde …</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {members.map((m) => {
                const c = colorById(m.colorId);
                return (
                  <li key={m.id} data-member={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2 pr-3" style={{ background: 'linear-gradient(90deg, ' + hexA(c.hex, 0.12) + ', transparent 60%), rgb(var(--surface-rgb))' }}>
                    <PlayerAvatar player={m} size={44} />
                    <span className="min-w-0 flex-1 truncate text-lg font-bold">{m.name}{m.id === me.id && <span className="ml-1.5 text-sm font-semibold text-muted">(du)</span>}</span>
                    {m.host && <span className="flex items-center gap-1 rounded-full bg-accent/15 px-2 py-1 text-xs font-extrabold text-accent"><Crown size={13} aria-hidden="true" /> Host</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {isHost && game.rules.length > 0 && <RulesCard game={game} playerCount={n} />}
        {!isHost && game.rulesSummary.length > 0 && (
          <p className="px-1 text-sm leading-snug text-muted">Regeln und Spiel wählt der Host. Im Online-Modus sieht jeder nur seine eigenen geheimen Infos, das Handy wird nicht weitergegeben.</p>
        )}
      </div>
    </Page>
  );
}

function Connecting({ code, status, onLeave }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Page header={<AppHeader title={'Raum ' + code} subtitle={STATUS_TEXT[status] || 'Verbinde …'} right={<ConnectionBadge status={status} />} />}>
      <div className="flex flex-col items-center gap-4 pt-16 text-center">
        <span className="size-10 animate-spin rounded-full border-4 border-line border-t-accent" aria-hidden="true" />
        <p className="font-display text-2xl font-extrabold">{status === 'connected' ? 'Warte auf den Host …' : 'Verbinde mit Raum ' + code + ' …'}</p>
        {slow && <p className="max-w-[300px] text-sm leading-snug text-muted">Dauert es länger? Prüfe den Code. Der Host muss die App geöffnet haben, dann geht es automatisch weiter.</p>}
        <Button variant="secondary" icon={LogOut} fit onClick={onLeave} className="mt-4 px-5">Abbrechen</Button>
      </div>
    </Page>
  );
}

/* Online-Raum: Beitreten (per Link), Verbinden, Lobby oder laufendes Spiel. */
function RoomScreen({ onHome }) {
  const online = useOnline();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const leave = () => { setConfirmLeave(false); online.actions.leaveRoom(); onHome(); };

  let content;
  if (!online.available) {
    content = <Page header={<AppHeader title="Online-Raum" onBack={onHome} />}><OnlineUnavailable /></Page>;
  } else if (!online.active) {
    content = (
      <Page header={<AppHeader title="Raum beitreten" subtitle="Mehrere Handys, ein Spiel" onBack={onHome} />}>
        <OnlinePanel game={null} initialCode={online.initialCode} onEnter={() => {}} />
      </Page>
    );
  } else if (!online.room) {
    content = <Connecting code={online.active.code} status={online.status} onLeave={leave} />;
  } else if (online.room.status === 'playing') {
    content = <OnlineGameHost onHome={onHome} onLeave={leave} />;
  } else {
    content = <RoomLobby onHome={onHome} onLeave={() => setConfirmLeave(true)} />;
  }

  return (
    <>
      {content}
      <ConfirmSheet
        open={confirmLeave}
        title="Raum verlassen?"
        message={online.isHost ? 'Du bist Host. Ohne dich können die anderen nicht weiterspielen.' : 'Du kannst später mit dem Code wieder beitreten.'}
        confirmLabel="Raum verlassen"
        onCancel={() => setConfirmLeave(false)}
        onConfirm={leave}
      />
    </>
  );
}

export { RoomScreen, ConnectionBadge };
