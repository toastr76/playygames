import { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button, IconButton } from './Button.jsx';

function Sheet({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Schließen" tabIndex={-1} className="anim-fade absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        className="anim-sheet relative z-10 flex w-full max-w-[480px] flex-col rounded-t-3xl border-t border-line bg-surface px-4 pt-3"
        style={{ maxHeight: '88dvh', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-line" />
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-display text-xl font-extrabold">{title}</h2>
          <IconButton label="Schließen" onClick={onClose}><X size={24} aria-hidden="true" /></IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

function ConfirmSheet({ open, title, message, confirmLabel, onConfirm, onCancel }) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}>
      <p className="mb-5 text-base leading-relaxed text-muted">{message}</p>
      <div className="flex flex-col gap-2">
        <Button variant="danger" size="lg" onClick={onConfirm}>{confirmLabel}</Button>
        <Button variant="secondary" size="lg" onClick={onCancel}>Abbrechen</Button>
      </div>
    </Sheet>
  );
}

export { Sheet, ConfirmSheet };
