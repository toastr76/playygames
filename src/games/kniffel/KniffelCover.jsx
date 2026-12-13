function DiceCover({ className }) {
  const pips = {
    3: [[-1, -1], [0, 0], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  const dice = [
    { x: 36, y: 74, s: 46, r: -16, v: 5, fill: '#F4F1E8', pip: '#10131F' },
    { x: 126, y: 70, s: 44, r: 17, v: 3, fill: '#F4F1E8', pip: '#10131F' },
    { x: 81, y: 54, s: 58, r: 4, v: 6, fill: '#B590FF', pip: '#F4F1E8' },
  ];
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      {dice.map((d) => (
        <g key={d.v} transform={'translate(' + d.x + ' ' + d.y + ') rotate(' + d.r + ')'}>
          <rect x={-d.s / 2} y={-d.s / 2} width={d.s} height={d.s} rx={d.s * 0.22} fill={d.fill} stroke="#0B0E1A" strokeWidth="3" />
          {pips[d.v].map(([a, b]) => (
            <circle key={a + '_' + b} cx={a * d.s * 0.26} cy={b * d.s * 0.26} r={d.s * 0.08} fill={d.pip} />
          ))}
        </g>
      ))}
    </svg>
  );
}

export { DiceCover };
