import { ArrowLeftRight, Ban } from 'lucide-react';
import { UNO_DECK, UNO_META, unoCardName } from './logic.js';
import { cx } from '../../lib/utils.js';

/* ---------- UNO · Kartendarstellung ---------- */

function UnoGlyph({ value, size, color, outline }) {
  if (value === 'skip') return <Ban size={size} strokeWidth={3} color={color} aria-hidden="true" />;
  if (value === 'reverse') return <ArrowLeftRight size={size} strokeWidth={3} color={color} aria-hidden="true" />;
  const text = value === 'draw2' ? '+2' : value === 'wild4' ? '+4' : value === 'wild' ? '' : value;
  return (
    <span
      style={{
        fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: size, lineHeight: 1, color,
        textDecoration: value === '6' || value === '9' ? 'underline' : 'none',
        WebkitTextStroke: outline ? Math.max(1, size * 0.09) + 'px #10131F' : undefined,
        paintOrder: 'stroke fill',
      }}
    >
      {text}
    </span>
  );
}

const UNO_QUAD = 'conic-gradient(' + UNO_META.red.bg + ' 0 25%, ' + UNO_META.blue.bg + ' 25% 50%, ' + UNO_META.green.bg + ' 50% 75%, ' + UNO_META.yellow.bg + ' 75% 100%)';

function UnoCardFace({ id, w = 76, className, style }) {
  const card = UNO_DECK[id];
  const meta = UNO_META[card.color];
  const h = Math.round(w * 1.5);
  const wild = card.color === 'wild';
  const border = Math.max(2, Math.round(w * 0.045));
  return (
    <div
      role="img"
      aria-label={unoCardName(card)}
      className={cx(!/\babsolute\b/.test(className || '') && 'relative', 'shrink-0 overflow-hidden', className)}
      style={{ width: w, height: h, boxSizing: 'border-box', borderRadius: Math.round(w * 0.13), background: meta.bg, border: border + 'px solid #F4F1E8', ...style }}
    >
      <span className="absolute flex items-center" style={{ left: w * 0.07, top: w * 0.04 }}>
        {wild && card.value === 'wild'
          ? <span style={{ width: w * 0.16, height: w * 0.16, borderRadius: '50%', background: UNO_QUAD }} />
          : <UnoGlyph value={card.value} size={w * 0.2} color={meta.on} />}
      </span>
      <span className="absolute flex items-center" style={{ right: w * 0.07, bottom: w * 0.04, transform: 'rotate(180deg)' }}>
        {wild && card.value === 'wild'
          ? <span style={{ width: w * 0.16, height: w * 0.16, borderRadius: '50%', background: UNO_QUAD }} />
          : <UnoGlyph value={card.value} size={w * 0.2} color={meta.on} />}
      </span>
      <span
        className="absolute left-1/2 top-1/2"
        style={{ width: w * 0.8, height: h * 0.58, marginLeft: -w * 0.4, marginTop: -h * 0.29, borderRadius: '50%', transform: 'rotate(-25deg)', background: wild ? UNO_QUAD : '#F6F2E9' }}
      />
      <span className="absolute inset-0 flex items-center justify-center">
        <UnoGlyph value={card.value} size={w * 0.44} color={wild ? '#FFFFFF' : meta.deep} outline={wild} />
      </span>
    </div>
  );
}

function UnoCardBack({ w = 76, className, style }) {
  const h = Math.round(w * 1.5);
  return (
    <div
      aria-hidden="true"
      className={cx(!/\babsolute\b/.test(className || '') && 'relative', 'shrink-0 overflow-hidden', className)}
      style={{ width: w, height: h, boxSizing: 'border-box', borderRadius: Math.round(w * 0.13), background: '#1B2142', border: Math.max(2, Math.round(w * 0.045)) + 'px solid #F4F1E8', ...style }}
    >
      <span
        className="absolute left-1/2 top-1/2 flex items-center justify-center"
        style={{ width: w * 0.8, height: h * 0.5, marginLeft: -w * 0.4, marginTop: -h * 0.25, borderRadius: '50%', transform: 'rotate(-25deg)', background: 'rgb(var(--accent-rgb))' }}
      >
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: w * 0.27, color: '#1B1400' }}>UNO</span>
      </span>
    </div>
  );
}

export { UnoGlyph, UNO_QUAD, UnoCardFace, UnoCardBack };
