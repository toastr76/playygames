import { AVATARS, LIMITS, PLAYER_COLORS } from '../lib/config.js';
import { MAX_PROFILES, cleanName, profileNameIssue } from './profiles.js';
import { joinRoster, nextDefaultName, syncRosterEntry } from './roster.js';
import { applyGameResult, resetStats } from './scoreboard.js';

/* =====================================================================
   [5] STORE
   state = { players: [...],               Rundenliste (Profil-Spieler und Gäste)
             profiles: [...],              gespeicherte Profile
             stats: { byProfile, recorded }, Statistik pro Profil und Spiel
             rules: { [gameId]: { [regelId]: boolean | optionId } }, session: null | { ... } }
   session = { id, gameId, players (Kopie, in Zugreihenfolge), turnIndex, round,
               turns, phase: 'handover' | 'turn', gameState, startedAt, updatedAt }
   ===================================================================== */

function mapPlayer(players, id, fn) {
  return players.map((p) => (p.id === id ? fn(p) : p));
}

function storeReducer(state, action) {
  switch (action.type) {
    case 'PLAYER_ADD': {
      if (state.players.length >= LIMITS.maxPlayers || state.players.some((p) => p.id === action.player.id)) return state;
      return { ...state, players: [...state.players, action.player] };
    }
    case 'PLAYER_REMOVE':
      return { ...state, players: state.players.filter((p) => p.id !== action.id) };
    case 'PLAYER_RENAME':
      return { ...state, players: mapPlayer(state.players, action.id, (p) => ({ ...p, name: action.name.slice(0, LIMITS.nameMax) })) };
    case 'PLAYER_COMMIT_NAME': {
      const others = state.players.filter((p) => p.id !== action.id);
      return {
        ...state,
        players: mapPlayer(state.players, action.id, (p) => {
          const clean = p.name.replace(/\s+/g, ' ').trim();
          return { ...p, name: clean || nextDefaultName(others) };
        }),
      };
    }
    case 'PLAYER_AVATAR':
      return { ...state, players: mapPlayer(state.players, action.id, (p) => ({ ...p, avatarId: action.avatarId })) };
    case 'PLAYER_COLOR': {
      const me = state.players.find((p) => p.id === action.id);
      if (!me || me.colorId === action.colorId) return state;
      const other = state.players.find((p) => p.colorId === action.colorId);
      return {
        ...state,
        players: state.players.map((p) => {
          if (p.id === me.id) return { ...p, colorId: action.colorId };
          if (other && p.id === other.id) return { ...p, colorId: me.colorId };
          return p;
        }),
      };
    }
    case 'PLAYERS_ORDER': {
      const byId = new Map(state.players.map((p) => [p.id, p]));
      const ordered = action.ids.map((id) => byId.get(id)).filter(Boolean);
      return ordered.length === state.players.length ? { ...state, players: ordered } : state;
    }
    case 'PROFILE_SAVE': {
      const input = action.profile;
      const name = cleanName(input.name);
      const existing = state.profiles.find((p) => p.id === input.id) || null;
      if (profileNameIssue(name, state.profiles, existing ? existing.id : undefined)) return state;
      if (!existing && state.profiles.length >= MAX_PROFILES) return state;
      const profile = {
        id: input.id,
        name,
        color: PLAYER_COLORS.some((c) => c.id === input.color) ? input.color : PLAYER_COLORS[0].id,
        avatar: AVATARS.some((a) => a.id === input.avatar) ? input.avatar : AVATARS[0].id,
      };
      const profiles = existing ? state.profiles.map((p) => (p.id === profile.id ? profile : p)) : [...state.profiles, profile];
      let players = state.players;
      if (existing) players = syncRosterEntry(players, profile);
      else if (action.join) players = joinRoster(players, profile, profiles, action.max);
      return { ...state, profiles, players };
    }
    case 'PROFILE_DELETE': {
      if (!state.profiles.some((p) => p.id === action.id)) return state;
      const byProfile = { ...state.stats.byProfile };
      delete byProfile[action.id];
      return {
        ...state,
        profiles: state.profiles.filter((p) => p.id !== action.id),
        players: state.players.filter((p) => p.id !== action.id),
        stats: { ...state.stats, byProfile },
      };
    }
    case 'ROSTER_TOGGLE_PROFILE': {
      const profile = state.profiles.find((p) => p.id === action.id);
      if (!profile) return state;
      if (state.players.some((p) => p.id === profile.id)) return { ...state, players: state.players.filter((p) => p.id !== profile.id) };
      const players = joinRoster(state.players, profile, state.profiles, action.max);
      return players === state.players ? state : { ...state, players };
    }
    case 'RESULT_RECORD': {
      const stats = applyGameResult(state.stats, state.profiles, action.gameId, action.winnerIds, action.participantIds, action.matchKey);
      return stats === state.stats ? state : { ...state, stats };
    }
    case 'STATS_RESET':
      return { ...state, stats: resetStats(state.stats, action.gameId) };
    case 'RULE_SET':
      return {
        ...state,
        rules: { ...state.rules, [action.gameId]: { ...(state.rules[action.gameId] || {}), [action.ruleId]: typeof action.value === 'string' ? action.value : !!action.value } },
      };
    case 'SESSION_START':
      return { ...state, session: action.session };
    case 'SESSION_REVEAL':
      return state.session ? { ...state, session: { ...state.session, phase: 'turn', updatedAt: action.now } } : state;
    case 'SESSION_HANDOVER':
      return state.session ? { ...state, session: { ...state.session, phase: 'handover' } } : state;
    case 'SESSION_END_TURN': {
      const s = state.session;
      if (!s) return state;
      const n = s.players.length;
      const custom = Number.isInteger(action.nextIndex);
      const next = custom ? ((action.nextIndex % n) + n) % n : (s.turnIndex + 1) % n;
      /* Die Übergabe entfällt nur, wenn dieselbe Person direkt nochmal dran ist. */
      const samePerson = custom && next === s.turnIndex && action.handover !== true;
      return {
        ...state,
        session: {
          ...s,
          turnIndex: next,
          round: !custom && next === 0 ? s.round + 1 : s.round,
          turns: s.turns + 1,
          phase: samePerson ? 'turn' : 'handover',
          gameState: action.gameState !== undefined ? action.gameState : s.gameState,
          updatedAt: action.now,
        },
      };
    }
    case 'SESSION_SET_STATE': {
      const s = state.session;
      if (!s) return state;
      const gameState = typeof action.next === 'function' ? action.next(s.gameState) : action.next;
      return { ...state, session: { ...s, gameState, updatedAt: action.now } };
    }
    case 'SESSION_CLEAR':
      return { ...state, session: null };
    case 'RESET_ALL':
      return { ...state, players: action.players, rules: {}, session: null };
    default:
      return state;
  }
}

export { mapPlayer, storeReducer };
