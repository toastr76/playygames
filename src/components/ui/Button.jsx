import { cx } from '../../lib/utils.js';

/* =====================================================================
   [6] UI-BAUSTEINE
   ===================================================================== */

const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

const BUTTON_VARIANTS = {
  primary: 'bg-accent text-onaccent',
  secondary: 'border border-line bg-raised text-fg',
  ghost: 'text-muted',
  danger: 'border border-danger/40 bg-danger/15 text-danger',
};

const BUTTON_SIZES = {
  md: 'h-12 gap-2.5 px-4 text-base',
  lg: 'h-14 gap-2.5 px-5 text-lg',
  xl: 'h-16 gap-2.5 px-6 text-xl',
  act: 'h-14 gap-1.5 px-2 text-base',
};

function Button({ variant = 'secondary', size = 'md', icon: Icon, fit = false, wrap = false, className, children, ...rest }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex min-w-0 items-center justify-center rounded-2xl font-bold transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
        fit ? 'w-auto shrink-0' : 'w-full',
        BUTTON_VARIANTS[variant], BUTTON_SIZES[size], FOCUS_RING, className
      )}
      {...rest}
    >
      {Icon && <Icon size={size === 'md' || size === 'act' ? 20 : 24} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />}
      <span className={wrap ? 'text-center leading-tight' : 'truncate'}>{children}</span>
    </button>
  );
}

function IconButton({ label, className, children, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex size-12 shrink-0 items-center justify-center rounded-2xl text-fg transition active:scale-90 disabled:pointer-events-none disabled:opacity-30', FOCUS_RING, className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export { FOCUS_RING, BUTTON_VARIANTS, BUTTON_SIZES, Button, IconButton };
