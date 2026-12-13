import { PLAYER_COLORS } from '../../lib/config.js';

function TttCover({ className }) {
  const [red, blue, green] = PLAYER_COLORS.map((c) => c.hex);
  const cx0 = [46, 80, 114];
  const cy0 = [28, 62, 96];
  const x = (c, r) => (
    <path key={'x' + c + r} d={'M' + (cx0[c] - 9) + ' ' + (cy0[r] - 9) + ' L' + (cx0[c] + 9) + ' ' + (cy0[r] + 9) + ' M' + (cx0[c] + 9) + ' ' + (cy0[r] - 9) + ' L' + (cx0[c] - 9) + ' ' + (cy0[r] + 9)} stroke={red} strokeWidth="6" strokeLinecap="round" fill="none" />
  );
  const o = (c, r) => <circle key={'o' + c + r} cx={cx0[c]} cy={cy0[r]} r="9.5" stroke={blue} strokeWidth="6" fill="none" />;
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      <g stroke="#2C3557" strokeWidth="4.5" strokeLinecap="round">
        <line x1="63" y1="11" x2="63" y2="113" />
        <line x1="97" y1="11" x2="97" y2="113" />
        <line x1="29" y1="45" x2="131" y2="45" />
        <line x1="29" y1="79" x2="131" y2="79" />
      </g>
      <line x1="36" y1="18" x2="124" y2="106" stroke={green} strokeWidth="6" strokeLinecap="round" opacity="0.9" />
      {x(0, 0)}{o(1, 0)}{o(0, 1)}{x(1, 1)}{x(2, 2)}{o(2, 0)}
    </svg>
  );
}

export { TttCover };
