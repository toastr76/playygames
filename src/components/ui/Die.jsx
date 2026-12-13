import { cx } from '../../lib/utils.js';

const LUDO_DICE_PIPS = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};

function LudoDie({ value, size = 56, rolling = false, className }) {
  const pips = LUDO_DICE_PIPS[value] || [];
  return (
    <span
      role="img"
      aria-label={'Würfel zeigt ' + value}
      className={cx('grid shrink-0 grid-cols-3 grid-rows-3 place-items-center', rolling && 'anim-tumble', className)}
      style={{
        width: size, height: size, padding: size * 0.14, borderRadius: size * 0.24, background: '#F4F1E8',
        boxShadow: 'inset 0 -3px 0 rgba(0,0,0,.16), 0 4px 10px rgba(0,0,0,.35)',
      }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className="rounded-full" style={{ width: size * 0.17, height: size * 0.17, background: pips.includes(i) ? '#10131F' : 'transparent' }} />
      ))}
    </span>
  );
}

export { LUDO_DICE_PIPS, LudoDie };
