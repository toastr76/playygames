import { PLAYER_COLORS } from '../../lib/config.js';
import { hexA } from '../../lib/utils.js';

function CrossBoardCover({ className }) {
  const [red, blue, green, yellow] = PLAYER_COLORS.map((c) => c.hex);
  const cell = 10;
  const dots = [];
  for (let x = 0; x < 11; x++) {
    for (let y = 0; y < 11; y++) {
      const inCross = (x >= 4 && x <= 6) || (y >= 4 && y <= 6);
      if (!inCross) continue;
      let fill = 'none';
      if (x === 5 && y >= 1 && y <= 4) fill = red;
      if (x === 5 && y >= 6 && y <= 9) fill = green;
      if (y === 5 && x >= 1 && x <= 4) fill = yellow;
      if (y === 5 && x >= 6 && x <= 9) fill = blue;
      if (x === 5 && y === 5) fill = '#F4F1E8';
      dots.push({ x, y, fill });
    }
  }
  const homes = [
    { ox: 0, oy: 0, c: red }, { ox: 7, oy: 0, c: blue }, { ox: 7, oy: 7, c: green }, { ox: 0, oy: 7, c: yellow },
  ];
  return (
    <svg viewBox="0 0 110 110" className={className} aria-hidden="true">
      {homes.map((h) => (
        <g key={h.c}>
          <rect x={h.ox * cell + 3} y={h.oy * cell + 3} width="34" height="34" rx="9" fill={hexA(h.c, 0.16)} stroke={hexA(h.c, 0.5)} strokeWidth="1.5" />
          {[1, 2].map((dx) => [1, 2].map((dy) => (
            <circle key={dx + '-' + dy} cx={(h.ox + dx) * cell + 5 + (dx === 1 ? 2 : -2)} cy={(h.oy + dy) * cell + 5 + (dy === 1 ? 2 : -2)} r="4.4" fill={h.c} stroke="#0B0E1A" strokeWidth="1.5" />
          )))}
        </g>
      ))}
      {dots.map((d) => (
        <circle key={d.x + '-' + d.y} cx={d.x * cell + 5} cy={d.y * cell + 5} r="3.5" fill={d.fill} stroke={d.fill === 'none' ? 'rgba(244,241,232,0.38)' : 'rgba(11,14,26,0.6)'} strokeWidth="1.2" />
      ))}
    </svg>
  );
}

export { CrossBoardCover };
