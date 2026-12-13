/* Kachelbild für UNO: aufgefächerte Karten. */
function CardFanCover({ className }) {
  const cards = [
    { c: '#FF5C6C', r: -30, n: '7' },
    { c: '#FFD23F', r: -10, n: '2' },
    { c: '#3DDC97', r: 10, n: '5' },
    { c: '#4EA8FF', r: 30, n: '9' },
  ];
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      {cards.map((card) => (
        <g key={card.n} transform={'translate(80 116) rotate(' + card.r + ')'}>
          <rect x="-23" y="-88" width="46" height="74" rx="8" fill={card.c} stroke="#0B0E1A" strokeWidth="3" />
          <ellipse cx="0" cy="-51" rx="13" ry="22" fill="#F4F1E8" transform="rotate(28 0 -51)" />
          <text x="0" y="-43" textAnchor="middle" fontSize="23" fontWeight="800" fill={card.c} fontFamily="'Bricolage Grotesque', system-ui, sans-serif">{card.n}</text>
        </g>
      ))}
    </svg>
  );
}

export { CardFanCover };
