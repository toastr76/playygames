/* =====================================================================
   [3] UTILS
   ===================================================================== */

const cx = (...parts) => parts.filter(Boolean).join(' ');

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

const uid = (prefix) => prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Mischt so, dass sich die Reihenfolge garantiert ändert (bei 2 Spielern also: tauschen). */
function shuffleDifferent(arr) {
  if (arr.length < 2) return arr.slice();
  for (let t = 0; t < 12; t++) {
    const s = shuffleArray(arr);
    if (s.some((x, i) => x !== arr[i])) return s;
  }
  return arr.slice(1).concat(arr[0]);
}

function hexA(hex, alpha) {
  const n = parseInt(hex.replace('#', ''), 16);
  return 'rgba(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ', ' + alpha + ')';
}

function timeAgo(ts) {
  const min = Math.floor(Math.max(0, Date.now() - ts) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return 'vor ' + min + ' Min.';
  const h = Math.floor(min / 60);
  if (h < 24) return 'vor ' + h + ' Std.';
  const d = Math.floor(h / 24);
  return d === 1 ? 'gestern' : 'vor ' + d + ' Tagen';
}

const mod = (a, n) => ((a % n) + n) % n;

export { cx, clamp, uid, shuffleArray, shuffleDifferent, hexA, timeAgo, mod };
