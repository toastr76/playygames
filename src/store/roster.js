import { AVATARS, LIMITS, PLAYER_COLORS } from '../lib/config.js';
import { uid } from '../lib/utils.js';
import { AUTO_GUEST_NAME, cleanName, nextGuestName } from './profiles.js';

function nextDefaultName(players) {
  const taken = new Set(players.map((p) => p.name.trim().toLowerCase()));
  let n = 1;
  while (taken.has('spieler ' + n)) n++;
  return 'Spieler ' + n;
}

function makePlayer(players) {
  const usedColors = new Set(players.map((p) => p.colorId));
  const usedAvatars = new Set(players.map((p) => p.avatarId));
  const color = PLAYER_COLORS.find((c) => !usedColors.has(c.id)) || PLAYER_COLORS[0];
  const avatar = AVATARS.find((a) => !usedAvatars.has(a.id)) || AVATARS[0];
  return { id: uid('p'), name: nextDefaultName(players), colorId: color.id, avatarId: avatar.id };
}

function defaultPlayers() {
  const list = [];
  for (let i = 0; i < LIMITS.minPlayers; i++) list.push(makePlayer(list));
  return list;
}

function makeGuest(players, profiles, name) {
  const base = makePlayer(players);
  const clean = cleanName(name);
  return { ...base, name: clean || nextGuestName(players.map((p) => p.name).concat(profiles.map((p) => p.name))) };
}

/* Ein Profil in die Runde holen. Beim ersten Profil verschwinden die unbenutzten Standard-Gäste
   ("Spieler 1", "Spieler 2"). Ist kein Platz frei, bleibt die Liste unverändert. Die Rundenfarbe ist
   die Profilfarbe, falls frei, sonst die erste freie Farbe. */
function joinRoster(players, profile, profiles, max) {
  const cap = Math.min(max || LIMITS.maxPlayers, LIMITS.maxPlayers);
  if (players.some((p) => p.id === profile.id)) return players;
  const profileIds = new Set(profiles.map((p) => p.id));
  const hasProfilePlayer = players.some((p) => profileIds.has(p.id));
  const base = hasProfilePlayer ? players : players.filter((p) => !AUTO_GUEST_NAME.test(p.name.trim()));
  if (base.length >= cap) return players;
  const used = new Set(base.map((p) => p.colorId));
  const colorId = used.has(profile.color) ? (PLAYER_COLORS.find((c) => !used.has(c.id)) || PLAYER_COLORS[0]).id : profile.color;
  return [...base, { id: profile.id, name: profile.name, colorId, avatarId: profile.avatar }];
}

/* Bearbeitetes Profil in der Rundenliste nachziehen (die Farbe nur, wenn sie dort frei ist). */
function syncRosterEntry(players, profile) {
  return players.map((pl) => {
    if (pl.id !== profile.id) return pl;
    const taken = players.some((o) => o.id !== pl.id && o.colorId === profile.color);
    return { ...pl, name: profile.name, avatarId: profile.avatar, colorId: taken ? pl.colorId : profile.color };
  });
}

function loadRoster(raw, profiles) {
  const base = Array.isArray(raw) ? sanitizePlayers(raw, false) : defaultPlayers();
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return base
    .filter((pl) => !(pl.id.indexOf('pr_') === 0 && !byId.has(pl.id)))
    .map((pl) => {
      const pr = byId.get(pl.id);
      return pr ? { ...pl, name: pr.name, avatarId: pr.avatar } : pl;
    });
}

/* Gespeicherte Daten werden nie blind übernommen. pad: auf die Mindestzahl auffüllen. */
function sanitizePlayers(raw, pad = true) {
  if (!Array.isArray(raw)) return defaultPlayers();
  const out = [];
  const seenIds = new Set();
  for (const r of raw) {
    if (out.length >= LIMITS.maxPlayers) break;
    if (!r || typeof r !== 'object') continue;
    const id = typeof r.id === 'string' && r.id && !seenIds.has(r.id) ? r.id : uid('p');
    seenIds.add(id);
    const base = makePlayer(out);
    const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, LIMITS.nameMax) : base.name;
    const colorOk = PLAYER_COLORS.some((c) => c.id === r.colorId) && !out.some((p) => p.colorId === r.colorId);
    const avatarOk = AVATARS.some((a) => a.id === r.avatarId);
    out.push({
      id,
      name,
      colorId: colorOk ? r.colorId : base.colorId,
      avatarId: avatarOk ? r.avatarId : base.avatarId,
    });
  }
  while (pad && out.length < LIMITS.minPlayers) out.push(makePlayer(out));
  return out;
}

function validateRoster(players, range) {
  const n = players.length;
  if (n < range.min) return 'Mindestens ' + range.min + ' Spieler nötig.';
  if (n > range.max) return 'Dieses Spiel erlaubt höchstens ' + range.max + ' Spieler. Entferne ' + (n - range.max) + '.';
  const seen = new Set();
  for (const p of players) {
    const key = p.name.trim().toLowerCase();
    if (!key) return 'Jeder Spieler braucht einen Namen.';
    if (seen.has(key)) return 'Jeder Name darf nur einmal vorkommen.';
    seen.add(key);
  }
  return null;
}

export { nextDefaultName, makePlayer, defaultPlayers, makeGuest, joinRoster, syncRosterEntry, loadRoster, sanitizePlayers, validateRoster };
