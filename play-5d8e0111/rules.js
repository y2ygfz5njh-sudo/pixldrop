// Shared business rules. The Supabase functions in supabase/migrations mirror these.

export const PALETTE = ['#0B0F0C','#F4F7EC','#9AA39B','#5B6360','#E8475A','#FF8FB1','#F08A3C','#F7D046',
  '#6CC24A','#2F7D3A','#4FD1B5','#4A9BE8','#2B4C9B','#8A5CD6','#C3A6F2','#8A5A33'];
export const PALETTE_NAMES = ['Ink','White','Gray','Slate','Red','Pink','Orange','Yellow','Green','Forest',
  'Teal','Blue','Navy','Purple','Lilac','Brown'];

export const RESERVED = new Set(['admin','administrator','support','help','pixldrop','pixl','official','staff',
  'moderator','mod','root','system','api','www','settings','explore','studio','guild','guilds','login','signup',
  'about','terms','privacy','null','undefined']);

export function normalizeUsername(u) { return String(u || '').trim().replace(/^@/, ''); }
export function validUsername(u) { return /^[A-Za-z0-9_]{3,20}$/.test(u); }

/** Check a username against reserved words and existing names (case-insensitive). */
export function usernameProblem(raw, takenLower) {
  const u = normalizeUsername(raw);
  if (!validUsername(u)) return 'Usernames are 3–20 letters, numbers or underscores.';
  if (RESERVED.has(u.toLowerCase())) return 'That name is reserved.';
  if (takenLower.has(u.toLowerCase())) return 'That name is already taken.';
  return null;
}

/* ---------- grids ---------- */
// A grid is { w, h, px: Array<number|null> } where numbers index PALETTE.

export function gridStats(g) {
  const filled = g.px.filter((v) => v !== null && v !== undefined);
  return { colors: new Set(filled).size, fillPct: Math.round((filled.length / (g.w * g.h)) * 100) };
}

export function mintProblems(g) {
  const s = gridStats(g);
  const out = [];
  if (s.colors < 3) out.push('Use at least 3 colors.');
  if (s.fillPct < 15) out.push('Fill at least 15% of the canvas.');
  return out;
}

function trim(g) {
  let minX = g.w, minY = g.h, maxX = -1, maxY = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (g.px[y * g.w + x] != null) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  if (maxX < 0) return { w: 0, h: 0, px: [] };
  const w = maxX - minX + 1, h = maxY - minY + 1, px = [];
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) px.push(g.px[y * g.w + x] ?? null);
  return { w, h, px };
}

/** If the art is a clean k× enlargement, shrink it back to 1×. */
function unscale(g) {
  for (let k = Math.min(g.w, g.h); k >= 2; k--) {
    if (g.w % k || g.h % k) continue;
    let ok = true;
    for (let y = 0; y < g.h && ok; y++) for (let x = 0; x < g.w && ok; x++) {
      if (g.px[y * g.w + x] !== g.px[(y - (y % k)) * g.w + (x - (x % k))]) ok = false;
    }
    if (ok) {
      const w = g.w / k, h = g.h / k, px = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.push(g.px[y * k * g.w + x * k]);
      return { w, h, px };
    }
  }
  return g;
}

function mirror(g) { const px = []; for (let y = 0; y < g.h; y++) for (let x = g.w - 1; x >= 0; x--) px.push(g.px[y * g.w + x]); return { w: g.w, h: g.h, px }; }
function rotate(g) { const px = []; for (let x = 0; x < g.w; x++) for (let y = g.h - 1; y >= 0; y--) px.push(g.px[y * g.w + x]); return { w: g.h, h: g.w, px }; }

/** Replace colors by order of first appearance, so recolored copies match. */
function recolor(g) {
  const map = new Map(); let n = 0;
  return { w: g.w, h: g.h, px: g.px.map((v) => (v == null ? null : (map.has(v) ? map.get(v) : (map.set(v, n), n++)))) };
}

function serialize(g) { return g.w + 'x' + g.h + ':' + g.px.map((v) => (v == null ? '.' : v.toString(36))).join(''); }

// cyrb53 — small, fast, well-distributed string hash (not for security).
export function hash(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

/** Exact duplicate fingerprint: trimmed, real colors. */
export function contentHash(g) { return hash(serialize(unscale(trim(g)))); }

/** Near-duplicate fingerprints: every mirror/rotation, recolored and un-upscaled. */
export function nearHashes(g) {
  let base = recolor(unscale(trim(g)));
  const out = new Set();
  for (const start of [base, mirror(base)]) {
    let v = start;
    for (let r = 0; r < 4; r++) { out.add(hash(serialize(recolor(v)))); v = rotate(v); }
  }
  return [...out];
}

export function isDuplicate(g, existing) {
  const exact = contentHash(g), near = new Set(nearHashes(g));
  return existing.some((a) => a.contentHash === exact || a.nearHashes.some((h) => near.has(h)));
}

/** Convert 12×12 sprite strings (see ../sprites.js) into a grid. */
export function spriteToGrid(rows, charPalette) {
  const h = rows.length, w = rows[0].length, px = [];
  rows.forEach((row) => [...row].forEach((ch) => px.push(ch === '.' ? null : PALETTE.indexOf(charPalette[ch]))));
  return { w, h, px };
}
