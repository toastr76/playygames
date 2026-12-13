import { ChevronLeft } from 'lucide-react';
import { IconButton } from './Button.jsx';
import { cx } from '../../lib/utils.js';

function AppHeader({ title, subtitle, onBack, right }) {
  return (
    <header className="flex shrink-0 items-center gap-1 px-3 pb-3 pt-3">
      {onBack && <IconButton label="Zurück" onClick={onBack}><ChevronLeft size={28} aria-hidden="true" /></IconButton>}
      <div className={cx('min-w-0 flex-1', onBack ? 'px-1' : 'px-2')}>
        <h1 className="truncate font-display text-2xl font-extrabold leading-tight">{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}

/* Seitenlayout: Kopf, scrollbarer Inhalt (nur bei Bedarf), fester Fuß. Die Seite selbst scrollt nie. */
function Page({ header, footer, children }) {
  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      {header}
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4"
        style={footer ? { paddingBottom: '16px' } : { paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
      >
        {children}
      </div>
      {footer && (
        <div className="shrink-0 border-t border-line bg-ink/95 px-4 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
          {footer}
        </div>
      )}
    </div>
  );
}

export { AppHeader, Page };
