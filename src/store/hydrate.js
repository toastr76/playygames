import { getGame, getGames, resolveRules } from '../games/registry.js';
import { LIMITS } from '../lib/config.js';
import { clamp, uid } from '../lib/utils.js';
import { sanitizeProfiles } from './profiles.js';
import { loadRoster, sanitizePlayers } from './roster.js';
import { sanitizeStats } from './scoreboard.js';
import { STORAGE_KEYS, safeStorage } from './storage.js';

function sanitizeSession(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const game = getGame(raw.gameId);
  if (!game || !Array.isArray(raw.players) || raw.players.length < LIMITS.minPlayers) return null;
  const players = sanitizePlayers(raw.players);
  const n = players.length;
  const now = Date.now();
  return {
    id: typeof raw.id === 'string' ? raw.id : uid('s'),
    gameId: game.id,
    players,
    turnIndex: Number.isInteger(raw.turnIndex) ? clamp(raw.turnIndex, 0, n - 1) : 0,
    round: Number.isInteger(raw.round) && raw.round > 0 ? raw.round : 1,
    turns: Number.isInteger(raw.turns) && raw.turns >= 0 ? raw.turns : 0,
    phase: 'handover',
    gameState: raw.gameState === undefined || raw.gameState === null ? game.createState(players) : raw.gameState,
    startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

function sanitizeRules(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  getGames().forEach((game) => {
    const saved = raw[game.id];
    if (!saved || typeof saved !== 'object' || game.rules.length === 0) return;
    out[game.id] = resolveRules(game, saved);
  });
  return out;
}

function loadInitialState() {
  const profiles = sanitizeProfiles(safeStorage.get(STORAGE_KEYS.profiles, null));
  return {
    players: loadRoster(safeStorage.get(STORAGE_KEYS.players, null), profiles),
    profiles,
    stats: sanitizeStats(safeStorage.get(STORAGE_KEYS.stats, null), profiles),
    rules: sanitizeRules(safeStorage.get(STORAGE_KEYS.rules, null)),
    session: sanitizeSession(safeStorage.get(STORAGE_KEYS.session, null)),
  };
}

export { sanitizeSession, sanitizeRules, loadInitialState };
