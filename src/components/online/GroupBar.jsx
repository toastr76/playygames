import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Check, Copy, Crown, LogOut, Share2, UserPlus } from 'lucide-react';
import { cx } from '../../lib/utils.js';
import { Button, FOCUS_RING, IconButton } from '../ui/Button.jsx';
import { PlayerAvatar } from '../ui/PlayerAvatar.jsx';
import { ConfirmSheet, Sheet } from '../ui/Sheet.jsx';
import { useOnline } from '../../online/OnlineProvider.jsx';

/* QR-Code als SVG (ein Pfad, scharf in jeder Größe). */
function QrCode({ text, size = 200 }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + 2) + ' ' + (r + 2) + 'h1v1h-1z';
    return { d, n: n + 4 };
  }, [text]);
  return (
    <svg data-qr viewBox={'0 0 ' + path.n + ' ' + path.n} width={size} height={size} role="img" aria-label="QR-Code mit dem Einladungs-Link" className="rounded-2xl" shapeRendering="crispEdges">
      <rect width={path.n} height={path.n} fill="#fff" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}

function useCopy(link, code) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      window.prompt('Link kopieren:', link);
    }
  };
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: 'Pass & Play', text: 'Komm in unsere Spielgruppe: ' + code, url: link }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    copy();
  };
  return { copied, copy, share };
}

/* Einladen: großer Code, QR-Code, Link kopieren oder teilen. */
function InviteSheet({ open, onClose, code, link }) {
  const { copied, copy, share } = useCopy(link, code);
  return (
    <Sheet open={open} onClose={onClose} title="Zur Gruppe einladen">
      <div className="flex flex-col items-center gap-3 pb-2 text-center">
        <p data-room-code className="selectable font-display text-6xl font-extrabold leading-none tracking-[0.2em]">{code}</p>
        <QrCode text={link} size={210} />
        <p className="selectable max-w-full truncate text-xs text-muted">{link}</p>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="primary" icon={copied ? Check : Copy} onClick={copy} data-invite-copy>{copied ? 'Kopiert' : 'Link kopieren'}</Button>
          <Button variant="secondary" icon={Share2} onClick={share}>Teilen</Button>
        </div>
        <p className="text-sm leading-snug text-muted">Code eingeben, Link öffnen oder QR-Code scannen. Neue Mitglieder sind ab dem nächsten Spiel dabei.</p>
      </div>
    </Sheet>
  );
}

/* Kompakte Gruppen-Leiste: Code, Einladen, wer online ist (Host mit Krone), Verlassen. */
function GroupBar({ onLeft }) {
  const { room, members, isHost, me, status, actions } = useOnline();
  const [invite, setInvite] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const code = room ? room.code : '';
  const ok = status === 'connected';
  return (
    <div className="shrink-0 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]" data-group-bar>
      <div className="flex items-center gap-2 rounded-3xl border border-accent/50 bg-accent/10 p-2 pl-3">
        <button
          type="button"
          onClick={() => setInvite(true)}
          className={cx('flex min-w-0 flex-col items-start rounded-xl text-left', FOCUS_RING)}
          aria-label={'Gruppe ' + code + ', einladen'}
        >
          <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-accent">
            <span className={cx('size-2 rounded-full', ok ? 'bg-[#3DDC97]' : 'animate-pulse bg-danger')} data-online-status={status} aria-hidden="true" />
            {ok ? 'Gruppe' : 'Verbinde …'}
          </span>
          <span data-group-code className="font-display text-2xl font-extrabold leading-none tracking-[0.14em]">{code}</span>
        </button>
        <ul className="hand-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1" aria-label={members.length + ' online'}>
          {members.map((m) => (
            <li key={m.id} data-member={m.id} className="relative shrink-0" title={m.name + (m.host ? ' (Host)' : '')}>
              <PlayerAvatar player={m} size={34} />
              {m.host && (
                <span className="absolute -right-1 -top-1.5 flex size-[18px] items-center justify-center rounded-full bg-accent text-onaccent" aria-label="Host">
                  <Crown size={11} strokeWidth={2.8} aria-hidden="true" />
                </span>
              )}
              <span className="sr-only">{m.name}{m.id === me.id ? ' (du)' : ''}</span>
            </li>
          ))}
        </ul>
        <IconButton label="Einladen" onClick={() => setInvite(true)} className="size-11 shrink-0 bg-accent text-onaccent" data-group-invite>
          <UserPlus size={20} strokeWidth={2.4} aria-hidden="true" />
        </IconButton>
        <IconButton label="Gruppe verlassen" onClick={() => setConfirmLeave(true)} className="size-11 shrink-0 border border-line bg-raised" data-group-leave>
          <LogOut size={19} aria-hidden="true" />
        </IconButton>
      </div>
      {room && <InviteSheet open={invite} onClose={() => setInvite(false)} code={code} link={actions.roomLink(code)} />}
      <ConfirmSheet
        open={confirmLeave}
        title="Gruppe verlassen?"
        message={isHost ? 'Du bist Host. Ohne dich kann die Gruppe nicht weiterspielen.' : 'Mit dem Code kannst du jederzeit wieder beitreten.'}
        confirmLabel="Gruppe verlassen"
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => { setConfirmLeave(false); actions.leaveRoom(); if (onLeft) onLeft(); }}
      />
    </div>
  );
}

export { QrCode, InviteSheet, GroupBar };
