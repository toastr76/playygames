import { PLAYER_COLORS } from '../../lib/config.js';

function C4Cover({ className }) {
  const [red, , , yellow] = PLAYER_COLORS.map((c) => c.hex);
  /* Reihe 0 oben, 'R' rot, 'Y' gelb. Die rote Diagonale von unten links nach oben rechts gewinnt. */
  const rows = [
    '.......',
    '.......',
    '....R..',
    '...RY..',
    '..RYY..',
    '.RYYRY.',
  ];
  const win = new Set(['5,1', '4,2', '3,3', '2,4']);
  const discs = [];
  rows.forEach((line, r) => {
    for (let c = 0; c < 7; c++) {
      const ch = line[c];
      const w = win.has(r + ',' + c);
      discs.push(
        <circle
          key={r + '_' + c}
          cx={24 + c * 17}
          cy={28 + r * 15}
          r="6.6"
          fill={ch === 'R' ? red : ch === 'Y' ? yellow : '#0B0E1A'}
          stroke={w ? '#FFFFFF' : 'none'}
          strokeWidth={w ? 2 : 0}
        />
      );
    }
  });
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      <rect x="12" y="14" width="136" height="103" rx="13" fill="#2C3557" />
      {discs}
    </svg>
  );
}

export { C4Cover };
