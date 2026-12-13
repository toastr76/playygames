import { AVATARS, LIMITS, PLAYER_COLORS } from '../lib/config.js';
import { uid } from '../lib/utils.js';

/* ---------- Profile und Statistik ----------
   profile = { id, name, color, avatar }      color und avatar sind IDs aus PLAYER_COLORS und AVATARS
   stats   = { byProfile: { [profileId]: { [gameId]: { wins, gamesPlayed, currentStreak } } },
               recorded: [matchKey, ...] }    schon gezählte Partien (Schutz gegen Doppelzählen)
   Ein Profil-Spieler in einer Runde hat dieselbe id wie sein Profil. Gäste bekommen eine eigene id
   und tauchen in keiner Statistik auf. */

const MAX_PROFILES = 24;

const AUTO_GUEST_NAME = /^Spieler \d+$/;

const cleanName = (s) => String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().slice(0, LIMITS.nameMax);

const profileAsPlayer = (profile) => ({ id: profile.id, name: profile.name, colorId: profile.color, avatarId: profile.avatar });

function nextGuestName(names) {
  const taken = new Set(names.map((n) => n.trim().toLowerCase()));
  let n = 1;
  while (taken.has('gast ' + n)) n++;
  return 'Gast ' + n;
}

/* Vorschlag für ein neues Profil: die am seltensten genutzte Farbe und Figur. */
function suggestStyle(profiles) {
  const colorUse = (id) => profiles.filter((p) => p.color === id).length;
  const avatarUse = (id) => profiles.filter((p) => p.avatar === id).length;
  const color = PLAYER_COLORS.reduce((best, c) => (colorUse(c.id) < colorUse(best.id) ? c : best), PLAYER_COLORS[0]);
  const avatar = AVATARS.reduce((best, a) => (avatarUse(a.id) < avatarUse(best.id) ? a : best), AVATARS[0]);
  return { color: color.id, avatar: avatar.id };
}

function makeProfile(profiles, name) {
  const style = suggestStyle(profiles);
  return { id: uid('pr'), name: cleanName(name), color: style.color, avatar: style.avatar };
}

/* Fehlertext, wenn der Name nicht passt, sonst null. selfId: das Profil, das gerade bearbeitet wird. */
function profileNameIssue(name, profiles, selfId, otherNames) {
  const clean = cleanName(name);
  if (!clean) return 'Gib einen Namen ein.';
  const key = clean.toLowerCase();
  if (profiles.some((p) => p.id !== selfId && p.name.toLowerCase() === key)) return 'Dieser Name ist schon vergeben.';
  if (otherNames && otherNames.some((n) => n.trim().toLowerCase() === key)) return 'Dieser Name ist schon vergeben.';
  return null;
}

function sanitizeProfiles(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const ids = new Set();
  const names = new Set();
  for (const r of raw) {
    if (out.length >= MAX_PROFILES) break;
    if (!r || typeof r !== 'object') continue;
    const name = cleanName(r.name);
    if (!name || names.has(name.toLowerCase())) continue;
    const id = typeof r.id === 'string' && r.id && !ids.has(r.id) ? r.id : uid('pr');
    ids.add(id);
    names.add(name.toLowerCase());
    const style = suggestStyle(out);
    out.push({
      id,
      name,
      color: PLAYER_COLORS.some((c) => c.id === r.color) ? r.color : style.color,
      avatar: AVATARS.some((a) => a.id === r.avatar) ? r.avatar : style.avatar,
    });
  }
  return out;
}

export { MAX_PROFILES, AUTO_GUEST_NAME, cleanName, profileAsPlayer, nextGuestName, suggestStyle, makeProfile, profileNameIssue, sanitizeProfiles };
