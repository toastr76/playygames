const RECORDED_KEEP = 120;

const emptyStats = () => ({ byProfile: {}, recorded: [] });

const toCount = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);

function sanitizeStats(raw, profiles) {
  const stats = emptyStats();
  if (!raw || typeof raw !== 'object') return stats;
  const src = raw.byProfile && typeof raw.byProfile === 'object' ? raw.byProfile : {};
  profiles.forEach((p) => {
    const perGame = src[p.id];
    if (!perGame || typeof perGame !== 'object') return;
    const kept = {};
    Object.keys(perGame).forEach((gameId) => {
      const e = perGame[gameId];
      if (!e || typeof e !== 'object') return;
      const gamesPlayed = toCount(e.gamesPlayed);
      const wins = Math.min(toCount(e.wins), gamesPlayed);
      const currentStreak = Math.min(toCount(e.currentStreak), wins);
      if (gamesPlayed > 0) kept[gameId] = { wins, gamesPlayed, currentStreak };
    });
    if (Object.keys(kept).length > 0) stats.byProfile[p.id] = kept;
  });
  if (Array.isArray(raw.recorded)) stats.recorded = raw.recorded.filter((k) => typeof k === 'string').slice(-RECORDED_KEEP);
  return stats;
}

/* Trägt ein Spielergebnis ein. Ein schon bekannter matchKey wird ignoriert: so zählt dieselbe
   Partie nie doppelt (Neuladen auf dem Siegerbildschirm, Pausieren, erneutes Einblenden).
   winnerIds: alle Gewinner (bei Gleichstand mehrere). Nur Profile werden gezählt, Gäste nicht.
   Wer teilgenommen und nicht gewonnen hat, verliert seine Serie. */
function applyGameResult(stats, profiles, gameId, winnerIds, participantIds, matchKey) {
  if (typeof gameId !== 'string' || !gameId) return stats;
  if (matchKey && stats.recorded.includes(matchKey)) return stats;
  const known = new Set(profiles.map((p) => p.id));
  const winners = new Set((Array.isArray(winnerIds) ? winnerIds : []).filter((id) => typeof id === 'string'));
  const parts = [];
  (Array.isArray(participantIds) ? participantIds : []).forEach((id) => { if (known.has(id) && !parts.includes(id)) parts.push(id); });
  winners.forEach((id) => { if (known.has(id) && !parts.includes(id)) parts.push(id); });
  const byProfile = { ...stats.byProfile };
  parts.forEach((pid) => {
    const per = { ...(byProfile[pid] || {}) };
    const cur = per[gameId] || { wins: 0, gamesPlayed: 0, currentStreak: 0 };
    const won = winners.has(pid);
    per[gameId] = {
      wins: cur.wins + (won ? 1 : 0),
      gamesPlayed: cur.gamesPlayed + 1,
      currentStreak: won ? cur.currentStreak + 1 : 0,
    };
    byProfile[pid] = per;
  });
  const recorded = matchKey ? stats.recorded.concat(matchKey).slice(-RECORDED_KEEP) : stats.recorded;
  return { byProfile, recorded };
}

/* gameId leer: alles zurücksetzen. Die Liste der gezählten Partien bleibt, damit eine schon
   abgeschlossene Partie nach dem Zurücksetzen nicht noch einmal gezählt wird. */
function resetStats(stats, gameId) {
  if (!gameId) return { byProfile: {}, recorded: stats.recorded };
  const byProfile = {};
  Object.keys(stats.byProfile).forEach((pid) => {
    const per = { ...stats.byProfile[pid] };
    delete per[gameId];
    if (Object.keys(per).length > 0) byProfile[pid] = per;
  });
  return { byProfile, recorded: stats.recorded };
}

/* Rangliste für "Gesamt" (tab === 'all', alle Siege und Partien addiert) oder ein Spiel. */
function scoreboardRows(profiles, stats, tab, gameIds) {
  const rows = [];
  profiles.forEach((profile) => {
    const per = stats.byProfile[profile.id] || {};
    let wins = 0;
    let gamesPlayed = 0;
    let streak = 0;
    if (tab === 'all') {
      gameIds.forEach((id) => { if (per[id]) { wins += per[id].wins; gamesPlayed += per[id].gamesPlayed; } });
    } else if (per[tab]) {
      wins = per[tab].wins;
      gamesPlayed = per[tab].gamesPlayed;
      streak = per[tab].currentStreak;
    }
    if (gamesPlayed === 0) return;
    rows.push({ profile, wins, gamesPlayed, streak, rate: Math.round((wins / gamesPlayed) * 100) });
  });
  const better = (a, b) => a.wins > b.wins || (a.wins === b.wins && a.wins * b.gamesPlayed > b.wins * a.gamesPlayed);
  rows.sort((a, b) => {
    if (better(a, b)) return -1;
    if (better(b, a)) return 1;
    return b.gamesPlayed - a.gamesPlayed || a.profile.name.localeCompare(b.profile.name, 'de');
  });
  rows.forEach((r) => { r.place = 1 + rows.filter((o) => better(o, r)).length; });
  return rows;
}

function profileTotals(stats, profileId, gameIds) {
  const per = stats.byProfile[profileId] || {};
  let wins = 0;
  let gamesPlayed = 0;
  gameIds.forEach((id) => { if (per[id]) { wins += per[id].wins; gamesPlayed += per[id].gamesPlayed; } });
  return { wins, gamesPlayed };
}

export { RECORDED_KEEP, emptyStats, toCount, sanitizeStats, applyGameResult, resetStats, scoreboardRows, profileTotals };
