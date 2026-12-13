import { PLAYER_COLORS } from '../../lib/config.js';

function ImpCover({ className }) {
  const [red, blue, green] = PLAYER_COLORS.map((c) => c.hex);
  const head = (cx0, color, label) => (
    <g key={cx0}>
      <circle cx={cx0} cy="52" r="17" fill={color} />
      <path d={'M' + (cx0 - 27) + ' 106 C ' + (cx0 - 27) + ' 78, ' + (cx0 + 27) + ' 78, ' + (cx0 + 27) + ' 106 Z'} fill={color} />
      {label}
    </g>
  );
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      {head(32, blue)}
      {head(128, green)}
      <g>
        <circle cx="80" cy="46" r="21" fill="#2C3557" stroke="#FF5C6C" strokeWidth="3" />
        <path d="M49 108 C 49 72, 111 72, 111 108 Z" fill="#2C3557" stroke="#FF5C6C" strokeWidth="3" />
        <text x="80" y="55" textAnchor="middle" fontSize="28" fontWeight="800" fill={red} fontFamily="'Bricolage Grotesque', system-ui, sans-serif">?</text>
        <path d="M60 28 L100 28 L96 20 L64 20 Z" fill="#171B33" stroke="#FF5C6C" strokeWidth="2" />
      </g>
    </svg>
  );
}

export { ImpCover };
