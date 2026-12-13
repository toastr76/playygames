import { INK_ON_COLOR, avatarById, colorById } from '../../lib/config.js';
import { cx } from '../../lib/utils.js';

function PlayerAvatar({ player, size = 48, ring = false, className }) {
  const color = colorById(player.colorId);
  const AvatarIcon = avatarById(player.avatarId).Icon;
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full', className)}
      style={{
        width: size, height: size, background: color.hex, color: INK_ON_COLOR,
        boxShadow: ring ? '0 0 0 3px rgb(var(--ink-rgb)), 0 0 0 5px ' + color.hex : undefined,
      }}
    >
      <AvatarIcon size={Math.round(size * 0.54)} strokeWidth={2.2} aria-hidden="true" />
    </span>
  );
}

function AvatarStack({ players, size = 36 }) {
  return (
    <span className="flex shrink-0 items-center">
      {players.map((p, i) => (
        <span key={p.id} className="relative" style={{ marginLeft: i === 0 ? 0 : -Math.round(size * 0.28), zIndex: players.length - i }}>
          <PlayerAvatar player={p} size={size} className="ring-2 ring-surface" />
        </span>
      ))}
    </span>
  );
}

export { PlayerAvatar, AvatarStack };
