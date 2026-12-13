function BsCover({ className }) {
  const cells = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) cells.push(<rect key={r + '-' + c} x={20 + c * 15} y={16 + r * 15} width="13" height="13" rx="2" fill="#12305C" />);
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      {cells}
      <path d="M26 92 L134 92 L122 108 L40 108 Z" fill="#CFE0F5" />
      <rect x="62" y="76" width="36" height="16" rx="3" fill="#8FB0D8" />
      <rect x="74" y="64" width="12" height="12" rx="2" fill="#CFE0F5" />
      <path d="M0 112 Q 20 104 40 112 T 80 112 T 120 112 T 160 112 L160 124 L0 124 Z" fill="#2B6CB0" opacity="0.8" />
      <circle cx="95" cy="38" r="10" fill="none" stroke="#FF5C6C" strokeWidth="3" />
      <path d="M95 24 V52 M81 38 H109" stroke="#FF5C6C" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export { BsCover };
