/* =====================================================================
   [2] STORAGE
   localStorage kann fehlen oder Fehler werfen (Vorschau-Sandbox, privater Modus,
   volle Quota). Alles läuft deshalb über safeStorage: Der In-Memory-Speicher
   hält immer den letzten Stand, localStorage wird zusätzlich beschrieben.
   ===================================================================== */

const STORAGE_PREFIX = 'pnp:v1:';

const memoryStore = new Map();

const nativeStorage = { checked: false, backend: null };

function getNativeStorage() {
  if (nativeStorage.checked) return nativeStorage.backend;
  nativeStorage.checked = true;
  try {
    const ls = window.localStorage;
    const probe = STORAGE_PREFIX + '__probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    nativeStorage.backend = ls;
  } catch (e) {
    nativeStorage.backend = null;
  }
  return nativeStorage.backend;
}

const safeStorage = {
  isPersistent() {
    return getNativeStorage() !== null;
  },
  get(key, fallback = null) {
    const full = STORAGE_PREFIX + key;
    let raw = null;
    if (memoryStore.has(full)) {
      raw = memoryStore.get(full);
    } else {
      try {
        const ls = getNativeStorage();
        if (ls) raw = ls.getItem(full);
      } catch (e) {
        raw = null;
      }
    }
    if (raw === null || raw === undefined) return fallback;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    const full = STORAGE_PREFIX + key;
    let raw;
    try {
      raw = JSON.stringify(value);
    } catch (e) {
      return false;
    }
    memoryStore.set(full, raw);
    try {
      const ls = getNativeStorage();
      if (ls) {
        ls.setItem(full, raw);
        return true;
      }
    } catch (e) {
      /* Quota oder Privatmodus: der In-Memory-Stand bleibt gültig */
    }
    return false;
  },
  remove(key) {
    const full = STORAGE_PREFIX + key;
    memoryStore.delete(full);
    try {
      const ls = getNativeStorage();
      if (ls) ls.removeItem(full);
    } catch (e) {
      /* nichts zu tun */
    }
  },
};

const STORAGE_KEYS = { players: 'players', session: 'session', rules: 'rules', profiles: 'profiles', stats: 'stats' };

export { STORAGE_PREFIX, memoryStore, nativeStorage, getNativeStorage, safeStorage, STORAGE_KEYS };
