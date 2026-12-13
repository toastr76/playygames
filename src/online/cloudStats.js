/* =====================================================================
   Online · Zentrale Statistik (optional, Tabellen aus supabase/schema.sql)

   Der Host speichert jedes Online-Ergebnis einmal zentral (match_key ist eindeutig). Klappt das nicht
   (keine Tabellen, offline, RLS), landet das Ergebnis in einer Warteschlange in localStorage und wird
   beim nächsten Mal nachgereicht. Die lokale Statistik jedes Geräts wird unabhängig davon immer geführt.
   ===================================================================== */

import { supabase } from '../lib/supabase.ts';
import { safeStorage } from '../store/storage.js';
import { applyGameResult, emptyStats } from '../store/scoreboard.js';

const QUEUE_KEY = 'cloud-queue';
const QUEUE_MAX = 50;

const cloudEnabled = () => supabase !== null;

async function writeResult(r) {
  const profiles = r.players.map((p) => ({ id: p.id, name: p.name, color: p.colorId, avatar: p.avatarId, updated_at: new Date().toISOString() }));
  const up = await supabase.from('profiles').upsert(profiles, { onConflict: 'id' });
  if (up.error) throw up.error;
  const ins = await supabase.from('match_results').upsert({
    match_key: r.matchKey,
    game_id: r.gameId,
    room_code: r.roomCode,
    winner_ids: r.winnerIds,
    participant_ids: r.players.map((p) => p.id),
    played_at: new Date(r.at).toISOString(),
  }, { onConflict: 'match_key', ignoreDuplicates: true });
  if (ins.error) throw ins.error;
}

/* Ergebnis speichern; bei Fehler in die Warteschlange. Liefert true, wenn es zentral gespeichert ist. */
async function saveMatchResult(result) {
  if (!cloudEnabled()) return false;
  const entry = { ...result, at: result.at || Date.now() };
  try {
    await writeResult(entry);
    flushQueue();
    return true;
  } catch (e) {
    console.warn('Zentrale Statistik nicht erreichbar, Ergebnis wird später nachgereicht.', e && e.message ? e.message : e);
    const queue = safeStorage.get(QUEUE_KEY, []);
    const list = Array.isArray(queue) ? queue.filter((q) => q && q.matchKey !== entry.matchKey) : [];
    safeStorage.set(QUEUE_KEY, list.concat(entry).slice(-QUEUE_MAX));
    return false;
  }
}

let flushing = false;
async function flushQueue() {
  if (!cloudEnabled() || flushing) return;
  const queue = safeStorage.get(QUEUE_KEY, []);
  if (!Array.isArray(queue) || queue.length === 0) return;
  flushing = true;
  const left = [];
  for (const entry of queue) {
    try { await writeResult(entry); } catch (e) { left.push(entry); }
  }
  safeStorage.set(QUEUE_KEY, left);
  flushing = false;
}

/* Lädt alle Online-Ergebnisse und rechnet sie in dieselbe Struktur wie die lokale Statistik um.
   Liefert { profiles, stats } für scoreboardRows(). Wirft bei Fehlern (z. B. Tabellen fehlen). */
async function loadCloudStats() {
  if (!cloudEnabled()) throw new Error('Online-Modus nicht konfiguriert');
  const [pr, mr] = await Promise.all([
    supabase.from('profiles').select('id, name, color, avatar').limit(1000),
    supabase.from('match_results').select('match_key, game_id, winner_ids, participant_ids, played_at').order('played_at', { ascending: true }).limit(5000),
  ]);
  if (pr.error) throw pr.error;
  if (mr.error) throw mr.error;
  const profiles = (pr.data || []).map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar }));
  let stats = emptyStats();
  (mr.data || []).forEach((m) => {
    stats = applyGameResult(stats, profiles, m.game_id, m.winner_ids || [], m.participant_ids || [], null);
  });
  return { profiles, stats };
}

export { cloudEnabled, saveMatchResult, flushQueue, loadCloudStats };
