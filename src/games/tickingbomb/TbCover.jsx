function TbCover({ className }) {
  return (
    <svg viewBox="0 0 160 124" className={className} aria-hidden="true">
      <circle cx="74" cy="76" r="38" fill="#1B2140" stroke="#4A5596" strokeWidth="3" />
      <ellipse cx="60" cy="62" rx="10" ry="6" fill="#FFFFFF" opacity="0.22" transform="rotate(-35 60 62)" />
      <rect x="63" y="32" width="22" height="13" rx="3" fill="#4A5596" />
      <path d="M76 32 C 78 18, 96 20, 104 8" stroke="#D9B98F" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M106 -2 L110 6 L119 9 L110 12 L106 21 L102 12 L93 9 L102 6 Z" fill="#FFD23F" />
      <circle cx="106" cy="9" r="3.5" fill="#FF9248" />
      <text x="74" y="86" textAnchor="middle" fontSize="26" fontWeight="800" fill="#FF9248" fontFamily="'Bricolage Grotesque', system-ui, sans-serif">?!</text>
    </svg>
  );
}

export { TbCover };
