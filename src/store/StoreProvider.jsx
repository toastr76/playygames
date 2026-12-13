import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { getGame, resolveRules } from '../games/registry.js';
import { LIMITS } from '../lib/config.js';
import { shuffleDifferent, uid } from '../lib/utils.js';
import { loadInitialState } from './hydrate.js';
import { makeProfile, profileNameIssue } from './profiles.js';
import { storeReducer } from './reducer.js';
import { defaultPlayers, makeGuest, makePlayer } from './roster.js';
import { STORAGE_KEYS, safeStorage } from './storage.js';

const StoreContext = createContext(null);

const useStore = () => useContext(StoreContext);

function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(storeReducer, null, loadInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    safeStorage.set(STORAGE_KEYS.players, state.players);
  }, [state.players]);

  useEffect(() => {
    safeStorage.set(STORAGE_KEYS.rules, state.rules);
  }, [state.rules]);

  useEffect(() => {
    safeStorage.set(STORAGE_KEYS.profiles, state.profiles);
  }, [state.profiles]);

  useEffect(() => {
    safeStorage.set(STORAGE_KEYS.stats, state.stats);
  }, [state.stats]);

  useEffect(() => {
    if (state.session) safeStorage.set(STORAGE_KEYS.session, state.session);
    else safeStorage.remove(STORAGE_KEYS.session);
  }, [state.session]);

  const actions = useMemo(() => ({
    addPlayer(max) {
      const current = stateRef.current.players;
      if (current.length >= Math.min(max || LIMITS.maxPlayers, LIMITS.maxPlayers)) return;
      dispatch({ type: 'PLAYER_ADD', player: makePlayer(current) });
    },
    removePlayer(id) { dispatch({ type: 'PLAYER_REMOVE', id }); },
    renamePlayer(id, name) { dispatch({ type: 'PLAYER_RENAME', id, name }); },
    commitName(id) { dispatch({ type: 'PLAYER_COMMIT_NAME', id }); },
    setColor(id, colorId) { dispatch({ type: 'PLAYER_COLOR', id, colorId }); },
    setAvatar(id, avatarId) { dispatch({ type: 'PLAYER_AVATAR', id, avatarId }); },
    shuffle() {
      const ids = shuffleDifferent(stateRef.current.players.map((p) => p.id));
      dispatch({ type: 'PLAYERS_ORDER', ids });
    },
    addGuest(name, max) {
      const s = stateRef.current;
      if (s.players.length >= Math.min(max || LIMITS.maxPlayers, LIMITS.maxPlayers)) return;
      dispatch({ type: 'PLAYER_ADD', player: makeGuest(s.players, s.profiles, name) });
    },
    saveProfile(input) {
      const profile = { ...input, id: input.id || uid('pr') };
      dispatch({ type: 'PROFILE_SAVE', profile, join: false });
    },
    quickProfile(name, max) {
      const s = stateRef.current;
      if (profileNameIssue(name, s.profiles)) return;
      dispatch({ type: 'PROFILE_SAVE', profile: makeProfile(s.profiles, name), join: true, max });
    },
    deleteProfile(id) { dispatch({ type: 'PROFILE_DELETE', id }); },
    toggleProfile(id, max) { dispatch({ type: 'ROSTER_TOGGLE_PROFILE', id, max }); },
    /* Zentrale Stelle für Spielergebnisse. winnerIds: eine Spieler-ID (String) oder eine Liste von IDs.
       Bei Gleichstand oder einem Team-Sieg bekommt jeder Gewinner einen Sieg. Alte Spiele, die nur eine
       einzelne ID melden, funktionieren unverändert. matchKey kennzeichnet die Partie: ein bekannter
       Schlüssel wird nie zweimal gezählt. */
    recordGameResult(gameId, winnerIds, participantIds, matchKey) {
      const winners = Array.isArray(winnerIds) ? winnerIds : (winnerIds ? [winnerIds] : []);
      dispatch({
        type: 'RESULT_RECORD',
        gameId,
        winnerIds: winners,
        participantIds: Array.isArray(participantIds) ? participantIds : [],
        matchKey: typeof matchKey === 'string' && matchKey ? matchKey : null,
      });
    },
    resetStats(gameId) { dispatch({ type: 'STATS_RESET', gameId: gameId || null }); },
    setRule(gameId, ruleId, value) { dispatch({ type: 'RULE_SET', gameId, ruleId, value }); },
    startGame(gameId) {
      const game = getGame(gameId);
      if (!game) return false;
      const players = stateRef.current.players.map((p) => ({ ...p }));
      const rules = resolveRules(game, stateRef.current.rules[game.id]);
      const now = Date.now();
      dispatch({
        type: 'SESSION_START',
        session: {
          id: uid('s'), gameId: game.id, players, turnIndex: 0, round: 1, turns: 0,
          phase: 'handover', gameState: game.createState(players, rules), startedAt: now, updatedAt: now,
        },
      });
      return true;
    },
    reveal() { dispatch({ type: 'SESSION_REVEAL', now: Date.now() }); },
    prepareResume() { dispatch({ type: 'SESSION_HANDOVER' }); },
    endTurn(gameState, opts) {
      const o = opts || {};
      dispatch({ type: 'SESSION_END_TURN', gameState, nextIndex: o.nextIndex, handover: o.handover, now: Date.now() });
    },
    setGameState(next) { dispatch({ type: 'SESSION_SET_STATE', next, now: Date.now() }); },
    clearSession() { dispatch({ type: 'SESSION_CLEAR' }); },
    resetAll() {
      safeStorage.remove(STORAGE_KEYS.players);
      safeStorage.remove(STORAGE_KEYS.rules);
      safeStorage.remove(STORAGE_KEYS.session);
      dispatch({ type: 'RESET_ALL', players: defaultPlayers() });
    },
  }), []);

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export { StoreContext, useStore, StoreProvider };
