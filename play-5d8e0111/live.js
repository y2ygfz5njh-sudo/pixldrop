// PIXL DROP — preview app (Feed · Discover · Draw · Crews · Plans · Profile · Settings). Real accounts and data on the Supabase TEST project.
// Reuses the demo's rules, ledger formatting, themes and styles. Purchases are simulated (mock RPCs).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { PALETTE, PALETTE_NAMES, gridStats, mintProblems, contentHash, nearHashes, usernameProblem, normalizeUsername } from './rules.js';
import { money, parsePrice } from './ledger.js';
import { THEMES, ACCENTS, DEFAULT_SETTINGS, applySettings } from './themes.js';

const cfg = window.PIXL_CONFIG || {};
const view = document.getElementById('view');
if (!cfg.supabaseUrl || !cfg.supabasePublishableKey || /^sb_secret_/.test(cfg.supabasePublishableKey)) {
  view.innerHTML = '<h1>Not configured</h1><p class="muted">Add the Supabase URL and publishable key to config.js.</p>';
  throw new Error('missing config');
}
const sb = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);

/* ───────── helpers ───────── */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const toast = (msg) => { const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2400); };
const ERR = {
  username_taken: 'That username is already taken.', username_reserved: 'That username is reserved by someone on the waitlist.',
  invalid_username: 'Usernames are 3–20 letters, numbers or underscores.', mint_quota_reached: 'You\'ve used this week\'s posts.',
  too_few_colors: 'Use at least 3 colors.', too_empty: 'Fill at least 15% of the canvas.', duplicate_artwork: 'This matches a piece that already exists, so it can\'t be posted.',
  adults_only: 'Buying and selling for money is for people 18 and older.', not_for_sale: 'This piece isn\'t for sale.', own_artwork: 'You already own this piece.',
  resale_hold: 'You can relist 7 days after buying.', price_too_low: 'Prices start at $1.00.', not_your_artwork: 'You can only feature your own pieces.',
  too_many_reports: 'You\'ve sent a lot of reports today. Try again tomorrow.', purchases_disabled: 'Purchases are switched off.', nothing_available: 'Nothing is available to pay out yet.',
  payouts_not_enabled: 'Payouts need an ID check through Stripe first.', too_many_tags: 'Use up to 5 tags.', invalid_tag: 'Tags are 2–20 letters, numbers, - or _.',
  invalid_crew_name: 'Crew names are 3–30 letters, numbers, spaces, - or _.', crew_name_taken: 'That crew name is taken.', crew_limit: 'You can start up to 2 crews.',
  crew_join_limit: 'You can be in up to 3 crews. Leave one first.', crew_full: 'This crew is full (50 members).', crew_not_found: 'That crew no longer exists.', crew_plan_required: 'Starting a crew needs the Crew plan. Joining crews is free.',
  daily_post_limit: 'You can post 2 pieces a day. Save it as a draft and post it tomorrow.'
};
const friendly = (e) => { const m = String(e?.message || e || ''); for (const k in ERR) if (m.includes(k)) return ERR[k]; if (/duplicate key.*pixels_md5/.test(m)) return ERR.duplicate_artwork; return 'Something went wrong. Please try again.'; };

const toPixels = (g) => g.px.map((v) => (v == null ? '.' : v.toString(36))).join('');
const fromRow = (r) => ({ w: r.width, h: r.height, px: [...r.pixels].map((c) => (c === '.' ? null : parseInt(c, 36))), palette: r.palette || PALETTE });
function drawGrid(canvas, g, upto) {
  canvas.width = g.w; canvas.height = g.h;
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, g.w, g.h);
  const pal = g.palette || PALETTE, n = upto ?? g.px.length;
  g.px.forEach((v, i) => { if (v == null || i >= n) return; ctx.fillStyle = pal[v]; ctx.fillRect(i % g.w, Math.floor(i / g.w), 1, 1); });
}
const ART_COLS = 'id,piece_number,title,width,height,palette,pixels,listed,price_cents,status,minted_at,tags,creator_id,owner_id,creator:profiles!artworks_creator_id_fkey(username),owner:profiles!artworks_owner_id_fkey(username)';
const cache = new Map();
const card = (a) => { cache.set(a.id, a); return `
  <a class="card" href="#/piece/${a.id}">
    <span class="art-frame"><canvas class="art" data-art="${a.id}" role="img" aria-label="${esc(a.title)}"></canvas></span>
    <div class="card-body">
      <div class="meta"><span class="title">${Date.now() - new Date(a.minted_at) < 864e5 ? '<span class="newtag">New</span>' : ''}${esc(a.title)}</span>${a.listed ? `<span class="price">${money(a.price_cents)}</span>` : ''}</div>
      <span class="muted by">by @${esc(a.creator?.username)}</span>
      ${(a.tags || []).length ? `<span class="tagline">${a.tags.map((t) => '#' + esc(t)).join(' ')}</span>` : ''}
      ${a.status === 'frozen' ? '<span class="tag hot">Under review</span>' : ''}
    </div>
  </a>`; };
const paint = (root = view) => root.querySelectorAll('canvas[data-art]').forEach((c) => { const a = cache.get(c.dataset.art); if (a) drawGrid(c, fromRow(a)); });
function bannerStyle(b) {
  const c = /^#[0-9A-Fa-f]{6}$/.test(b?.color || '') ? b.color : '#B6F35C';
  return { checker: `background:${c};background-image:repeating-linear-gradient(90deg,rgba(0,0,0,.15) 0 12px,transparent 12px 24px),repeating-linear-gradient(0deg,rgba(0,0,0,.15) 0 12px,transparent 12px 24px)`,
    stripes: `background:${c};background-image:repeating-linear-gradient(0deg,rgba(0,0,0,.18) 0 8px,transparent 8px 16px)`,
    dots: `background:${c};background-image:radial-gradient(rgba(0,0,0,.22) 3px,transparent 3px);background-size:16px 16px`,
    solid: `background:${c}`,
    bricks: `background:${c};background-image:linear-gradient(rgba(0,0,0,.2) 3px,transparent 3px),linear-gradient(90deg,rgba(0,0,0,.2) 3px,transparent 3px);background-size:30px 15px`,
    zigzag: `background:${c};background-image:linear-gradient(135deg,rgba(0,0,0,.2) 25%,transparent 25%),linear-gradient(225deg,rgba(0,0,0,.2) 25%,transparent 25%);background-size:24px 24px`,
    stars: `background:${c};background-image:radial-gradient(rgba(255,255,255,.75) 1.5px,transparent 2px),radial-gradient(rgba(255,255,255,.45) 1px,transparent 1.5px);background-size:40px 40px,23px 23px;background-position:0 0,11px 7px`,
    grid: `background:${c};background-image:linear-gradient(rgba(0,0,0,.2) 1px,transparent 1px),linear-gradient(90deg,rgba(0,0,0,.2) 1px,transparent 1px);background-size:12px 12px` }[b?.pattern] || `background:${c}`;
}

/* ───────── pixel icons (8×8) ───────── */
const ICONS = {
  feed: ['##.##.##', '##.##.##', '........', '##.##.##', '##.##.##', '........', '##.##.##', '##.##.##'],
  discover: ['...#....', '...#....', '.#####..', '...#....', '...#..#.', '......#.', '....#####', '......#.'],
  draw: ['.....##.', '....#..#', '...#..#.', '..#..#..', '.#..#...', '#..#....', '##......', '###.....'],
  crews: ['.##..##.', '.##..##.', '........', '###..###', '###..###', '###..###', '........', '........'],
  plans: ['...##...', '..####..', '.##..##.', '###..###', '.##..##.', '..####..', '...##...', '........'],
  profile: ['..####..', '..####..', '..####..', '........', '.######.', '########', '########', '........'],
  settings: ['#..##..#', '.######.', '.##..##.', '###..###', '###..###', '.##..##.', '.######.', '#..##..#'],
  more: ['........', '........', '........', '##.##.##', '##.##.##', '........', '........', '........'],
  sun: ['#..##..#', '........', '..####..', '.######.', '.######.', '..####..', '........', '#..##..#'],
  moon: ['..####..', '.###....', '###.....', '###.....', '###.....', '.###....', '..####..', '........'],
  retro: ['........', '.######.', '#.#...##', '###.#..#', '#.#..#.#', '.######.', '##....##', '........'],
  heart: ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...', '........'],
  star: ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '##....##', '........'],
  search: ['.####...', '#....#..', '#....#..', '#....#..', '.####...', '.....##.', '......##', '........'],
  eraser: ['....###.', '...#####', '..#####.', '.#.###..', '#...#...', '.#.#....', '..#.....', '........'],
  fill: ['..##....', '.#..#...', '#....##.', '######.#', '######.#', '.####..#', '..##....', '........'],
  picker: ['......##', '.....###', '....###.', '...##...', '..#.#...', '.#......', '#.......', '........'],
  mirror: ['...##...', '#..##..#', '##.##.##', '##.##.##', '##.##.##', '#..##..#', '...##...', '...##...'],
  undo: ['..#.....', '.##.....', '######..', '.##...#.', '..#....#', '.......#', '......#.', '...###..'],
  redo: ['.....#..', '.....##.', '..######', '.#...##.', '#....#..', '#.......', '.#......', '..###...'],
  trash: ['..####..', '########', '.#.##.#.', '.#.##.#.', '.#.##.#.', '.#.##.#.', '..####..', '........'],
  save: ['#######.', '#.####.#', '#.####.#', '#......#', '#.####.#', '#.####.#', '########', '........'],
  download: ['...##...', '...##...', '...##...', '.######.', '..####..', '...##...', '#......#', '########'],
  bell: ['...##...', '..####..', '.######.', '.######.', '.######.', '########', '...##...', '........'],
  lock: ['..####..', '.#....#.', '.#....#.', '########', '###..###', '###..###', '########', '........'],
  trophy: ['########', '.######.', '.######.', '..####..', '...##...', '...##...', '..####..', '.######.'],
  coin: ['..####..', '.#....#.', '#..##..#', '#.###..#', '#..##..#', '#..##..#', '.#....#.', '..####..'],
  card: ['........', '########', '#......#', '########', '#......#', '#..###.#', '########', '........'],
  link: ['....###.', '...#...#', '....#..#', '..#.###.', '.###.#..', '#..#....', '#...#...', '.###....'],
  palette: ['.#####..', '#.#..##.', '#....###', '##....##', '##..#..#', '#......#', '.######.', '........'],
  shield: ['########', '#......#', '#.####.#', '#.####.#', '.#.##.#.', '..#..#..', '...##...', '........'],
  eye: ['........', '..####..', '.#....#.', '#..##..#', '#..##..#', '.#....#.', '..####..', '........'],
  close: ['##....##', '.##..##.', '..####..', '...##...', '..####..', '.##..##.', '##....##', '........'],
  check: ['........', '.......#', '......##', '#....##.', '##..##..', '.####...', '..##....', '........'],
  out: ['####....', '#.......', '#...#...', '#...##..', '#.######', '#...##..', '#...#...', '####....']
};
const icon = (n) => `<svg class="pxi" viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges">${(ICONS[n] || ICONS.star).flatMap((r, y) => [...r].slice(0, 8).map((c, x) => (c === '#' ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : ''))).join('')}</svg>`;
document.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
const okColor = (c, d = '#B6F35C') => (/^#[0-9A-Fa-f]{6}$/.test(c || '') ? c : d);
const SOCIALS = [['tiktok', 'TikTok', 'https://www.tiktok.com/@'], ['instagram', 'Instagram', 'https://instagram.com/'], ['youtube', 'YouTube', 'https://youtube.com/@'],
  ['x', 'X', 'https://x.com/'], ['twitch', 'Twitch', 'https://twitch.tv/'], ['discord', 'Discord', null], ['website', 'Website', '']];
const socialLinks = (s = {}) => SOCIALS.filter(([k]) => s[k] && (k !== 'website' || /^https:\/\//.test(s[k]))).map(([k, l, base]) => base === null
  ? `<span class="soc" title="Discord username">${icon('link')}${l}: ${esc(s[k])}</span>`
  : `<a class="soc" href="${esc(base + s[k])}" target="_blank" rel="noopener noreferrer nofollow">${icon('link')}${l}</a>`).join('');
/** Draws a small pixel picture of one of the website sprites (for empty states and hero art). */
const spriteArt = (i, label = '') => { const sp = (window.PIXL_SPRITES || [])[i % 8]; if (!sp) return '';
  const pal = window.PIXL_PALETTE; return `<svg class="sprite" viewBox="0 0 12 12" role="img" aria-label="${esc(label || sp.name)}" shape-rendering="crispEdges">${sp.art.flatMap((r, y) => [...r].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>`))).join('')}</svg>`; };
const empty = (msg, i = 0, action = '') => `<div class="empty">${spriteArt(i, '')}<p>${msg}</p>${action}</div>`;
/** Pixel bar chart for the last 6 months. series: [{rows:[{created_at,cents}], color}] */
function pixelChart(canvas, series) {
  const now = new Date();
  const months = [...Array(6)].map((_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); return { k: d.getFullYear() * 12 + d.getMonth(), label: d.toLocaleDateString(undefined, { month: 'short' }), v: series.map(() => 0) }; });
  series.forEach((s, si) => s.rows.forEach((o) => { const d = new Date(o.created_at), m = months.find((x) => x.k === d.getFullYear() * 12 + d.getMonth()); if (m) m.v[si] += o.cents; }));
  const W = 60, H = 22, max = Math.max(1, ...months.flatMap((m) => m.v)), ctx = canvas.getContext('2d'), n = series.length, bw = n > 1 ? 4 : 8;
  canvas.width = W; canvas.height = H; ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(128,128,128,.28)'; for (let y = 3; y < H; y += 5) for (let x = 0; x < W; x += 2) ctx.fillRect(x, y, 1, 1);
  months.forEach((m, i) => m.v.forEach((v, si) => { const h = v > 0 ? Math.max(2, Math.round((v / max) * (H - 1))) : 0; if (!h) return; const x = i * 10 + 1 + si * bw;
    ctx.fillStyle = series[si].color; ctx.fillRect(x, H - h, bw, h); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x + bw - 1, H - h, 1, h); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(x, H - h, bw, 1); }));
  return months;
}
/* ───────── tester safety: feedback + one-time notice ───────── */
const FEEDBACK_EMAIL = 'tgrealcooltg@gmail.com';
const feedbackHref = () => `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('PIXL DROP tester feedback')}&body=${encodeURIComponent(`What happened:\n\nWhat you expected:\n\nPhone or computer (and browser):\n\nPage: ${location.hash || '#/feed'}\n`)}`;
document.addEventListener('click', (e) => { const a = e.target.closest?.('[data-feedback]'); if (a) a.href = feedbackHref(); if (e.target.closest?.('[data-sale-filter]')) feedState.sale = true; });
const TESTER_NOTICE = `<ul class="plain notice"><li><b>This is a public test.</b> Anyone with the link can open it.</li><li><b>No real money.</b> Sales and plans are simulated.</li><li><b>Don't post confidential art or personal information</b> (no real name, address or phone number in your profile).</li><li>Use a <b>new password</b> you don't use anywhere else.</li><li>Test accounts and art may be deleted when the test ends.</li></ul>`;
function showTesterNotice() {
  if (localStorage.getItem('pixl-notice-v1')) return;
  modal(`<div class="dlg-head"><h2 id="dlg-title">${icon('shield')} Welcome, tester!</h2></div>${TESTER_NOTICE}
    <div class="row" style="margin-top:14px"><button class="btn" data-close id="notice-ok">I understand</button><a class="btn ghost" data-feedback href="#">Send feedback</a></div>`);
  dlg.querySelector('#notice-ok').addEventListener('click', () => localStorage.setItem('pixl-notice-v1', '1'));
}

/* ───────── dialog ───────── */
const dlg = document.getElementById('dlg');
function modal(html) { document.getElementById('dlg-body').innerHTML = html; dlg.showModal(); dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close())); return dlg; }
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
document.getElementById('more').addEventListener('click', () => {
  const link = (h, i, l, d) => `<a class="more-link" href="${h}" data-close>${icon(i)}<span><b>${l}</b><small>${d}</small></span></a>`;
  modal(`<div class="dlg-head"><h2 id="dlg-title">More</h2><button class="iconbtn" data-close aria-label="Close">${icon('close')}</button></div>
    <div class="more-grid">${link('#/crews', 'crews', 'Crews', 'Team up with other artists')}${link('#/plans', 'plans', 'Plans', 'Free and Creator')}
    ${link('#/settings', 'settings', 'Settings', 'Profile, theme, privacy')}${`<a class="more-link" href="${feedbackHref()}">${icon('bell')}<span><b>Send feedback</b><small>Report a problem or idea</small></span></a>`}${state.profile ? link('#/earnings', 'coin', 'Money', 'Your simulated sales and earnings') : link('#/auth', 'profile', 'Sign in', 'Or create an account')}</div>`);
});
/* ───────── session ───────── */
const state = { user: null, profile: null, settings: { ...DEFAULT_SETTINGS } };
async function loadSession() {
  const { data } = await sb.auth.getSession();
  state.user = data.session?.user || null;
  state.profile = null;
  if (state.user) {
    const { data: p } = await sb.from('profiles').select('*').eq('id', state.user.id).maybeSingle();
    state.profile = p;
    if (p) {
      const { data: s } = await sb.from('user_settings').select('*').eq('user_id', p.id).maybeSingle();
      if (s) state.settings = { ...DEFAULT_SETTINGS, theme: s.theme, accent: s.accent === THEMES[s.theme]?.accent ? null : s.accent, textSize: s.text_size, galleryLayout: s.gallery_layout, highContrast: s.high_contrast, reducedMotion: s.reduced_motion,
        notify: { follows: s.notify_follows, sales: s.notify_sales, crews: s.notify_crews, email: s.notify_email } };
    }
  } else state.settings = { ...DEFAULT_SETTINGS, theme: localStorage.getItem('pixl-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') };
  applyMode();
  logEvent('visit');
  const who = document.getElementById('who');
  who.innerHTML = state.profile ? `<a class="whoname" href="#/me" title="Your profile">${icon('profile')}<span>@${esc(state.profile.username)}</span></a>`
    : state.user ? '<a class="btn small" href="#/username">Choose a username</a>' : '<a class="btn small signin" href="#/auth">Sign in</a>';
}
const MODES = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['gameboy', 'Retro', 'retro']];
const isLight = () => ['light', 'pocket'].includes(state.settings.theme);
function applyMode() {
  applySettings(state.settings);
  document.documentElement.dataset.theme = state.settings.theme;
  const m = MODES.find((x) => x[0] === state.settings.theme) || ['', THEMES[state.settings.theme]?.name || 'Custom', 'palette'];
  const b = document.getElementById('mode');
  b.innerHTML = `${icon(m[2])}<span class="lbl">${m[1]}</span>`;
  b.setAttribute('aria-label', `Theme: ${m[1]}. Switch theme`);
}
async function setTheme(theme) {
  state.settings = { ...state.settings, theme, accent: null };
  applyMode();
  if (state.profile) await sb.from('user_settings').update({ theme, accent: THEMES[theme].accent }).eq('user_id', state.profile.id);
  else localStorage.setItem('pixl-theme', theme);
}
document.getElementById('mode').addEventListener('click', () => {
  const i = MODES.findIndex((x) => x[0] === state.settings.theme);
  setTheme(MODES[(i + 1) % MODES.length][0]);
});
/** Privacy-safe usage measurement: only 4 event names + your own id + the day. Never blocks the app. */
const logEvent = (e) => { if (!state.profile) return; const k = `pixl-ev-${e}-${state.profile.id}` + (e === 'visit' ? '-' + new Date().toISOString().slice(0, 10) : '');
  if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); sb.rpc('log_event', { p_event: e }).then(() => {}, () => {}); };
async function signOut() { await sb.auth.signOut(); await loadSession(); location.hash = '#/feed'; }
const needProfile = () => { if (!state.user) { location.hash = '#/auth'; return true; } if (!state.profile) { location.hash = '#/username'; return true; } return false; };

/* ───────── auth ───────── */
function auth(mode = 'signin') {
  view.innerHTML = `
    <div class="auth-wrap"><div class="auth-art panel" aria-hidden="true">${[0, 4, 1, 7].map((i) => spriteArt(i)).join('')}<p>Draw it. Post it.<br>Get collected.</p></div><div class="stack auth-form">
      <h1>${mode === 'signin' ? 'Welcome back' : 'Create your account'}</h1>
      <div class="tabs" role="tablist"><button role="tab" aria-selected="${mode === 'signin'}" data-m="signin">Sign in</button><button role="tab" aria-selected="${mode === 'signup'}" data-m="signup">Create account</button></div>
      <form id="f" class="panel stack" novalidate>
        <label>Email<input id="email" type="email" autocomplete="email" required></label>
        <label>Password<input id="pw" type="password" autocomplete="${mode === 'signin' ? 'current-password' : 'new-password'}" minlength="8" required></label>
        ${mode === 'signup' ? `<label>Username<input id="un" autocomplete="nickname" maxlength="21" placeholder="pixelqueen"></label><div class="simnote" style="margin:0">${TESTER_NOTICE}</div>` : ''}
        <p id="err" class="err" role="alert"></p>
        <button class="btn cta" type="submit">${mode === 'signin' ? 'Sign in' : 'Create account'}</button>
      </form>
    </div></div>`;
  view.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => auth(b.dataset.m)));
  view.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = view.querySelector('#err'), email = view.querySelector('#email').value.trim(), pw = view.querySelector('#pw').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Enter a valid email.'; return; }
    if (pw.length < 8) { err.textContent = 'Passwords need at least 8 characters.'; return; }
    if (mode === 'signup') {
      const un = normalizeUsername(view.querySelector('#un').value);
      const local = usernameProblem(un, new Set());
      if (local) { err.textContent = local; return; }
      const { data: taken } = await sb.from('profiles').select('id').eq('username', un).maybeSingle();
      if (taken) { err.textContent = ERR.username_taken; return; }
      const { error } = await sb.auth.signUp({ email, password: pw });
      if (error) { err.textContent = error.message; return; }
      const r = await sb.rpc('create_profile', { p_username: un });
      if (r.error) { err.textContent = friendly(r.error); await loadSession(); return; }
      await loadSession(); logEvent('signup_completed');
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) { err.textContent = 'Wrong email or password.'; return; }
    }
    await loadSession();
    toast(mode === 'signin' ? 'Signed in' : 'Welcome to PIXL DROP');
    location.hash = state.profile ? '#/me' : '#/username';
  });
}
function chooseUsername() {
  if (!state.user) { location.hash = '#/auth'; return; }
  view.innerHTML = `<div style="max-width:460px;margin:0 auto" class="stack"><h1>Choose your username</h1>
    <form id="f" class="panel stack" novalidate><label>Username<input id="un" maxlength="21"></label><p id="err" class="err" role="alert"></p><button class="btn">Save</button></form></div>`;
  view.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const un = normalizeUsername(view.querySelector('#un').value), err = view.querySelector('#err');
    const local = usernameProblem(un, new Set()); if (local) { err.textContent = local; return; }
    const r = await sb.rpc('create_profile', { p_username: un });
    if (r.error) { err.textContent = friendly(r.error); return; }
    await loadSession(); logEvent('signup_completed'); location.hash = '#/me';
  });
}

/* ───────── feed ───────── */
const feedState = { who: 'everyone', tag: '', q: '', sale: false };
async function followToggle(btn, id, set) {
  if (needProfile()) return;
  const on = set.has(id);
  const r = on ? await sb.from('follows').delete().eq('follower_id', state.profile.id).eq('followee_id', id) : await sb.from('follows').insert({ follower_id: state.profile.id, followee_id: id });
  if (r.error) { toast(friendly(r.error)); return; }
  on ? set.delete(id) : set.add(id); btn.textContent = on ? 'Follow' : 'Following'; btn.classList.toggle('ghost', !on); toast(on ? 'Unfollowed' : 'Following');
}
async function feed() {
  const me = state.profile;
  const [{ data: arts, error }, fol] = await Promise.all([
    sb.from('artworks').select(ART_COLS).neq('status', 'removed').order('minted_at', { ascending: false }).limit(90),
    me ? sb.from('follows').select('followee_id').eq('follower_id', me.id) : Promise.resolve({ data: [] })
  ]);
  const followed = new Set((fol.data || []).map((f) => f.followee_id));
  view.innerHTML = `${me ? '' : `<section class="hero panel">
      <div class="hero-copy"><h1>Draw it. Post it. Get collected.</h1><p class="lead">PIXL DROP is a home for pixel art. Draw in your browser, share it with everyone and follow the artists you love.</p>
        <div class="row"><a class="btn cta" href="#/auth">${icon('profile')} Create a free account</a><a class="btn ghost" href="#/discover">${icon('discover')} Look around</a></div></div>
      <div class="hero-art" aria-hidden="true">${[0, 1, 2, 4, 6, 7].map((i) => spriteArt(i)).join('')}</div></section>`}
    <div class="page-head split"><div><h1>${icon('feed')} Feed</h1><p class="muted">${me ? 'New art from everyone, or just the artists you follow.' : 'The newest pixel art on PIXL DROP.'}</p></div>
      <div class="row tight"><div class="seg" role="radiogroup" aria-label="Show art from"><button role="radio" aria-checked="${feedState.who === 'everyone'}" data-who="everyone">Everyone</button><button role="radio" aria-checked="${feedState.who === 'following'}" data-who="following">Following</button></div>
      <a class="btn ghost small" href="#/discover">${icon('search')} Search</a></div></div>
    <div class="gallery big" id="results" aria-live="polite"></div>`;
  const render = () => {
    const list = (arts || []).filter((a) => feedState.who === 'everyone' || followed.has(a.creator_id));
    const box = view.querySelector('#results');
    box.innerHTML = error ? empty('Couldn\'t load art. Check your connection and reload.', 7)
      : list.length ? list.map(card).join('')
      : feedState.who === 'following' ? empty(me ? 'You\'re not following anyone yet.' : 'Sign in to follow artists.', 4, `<a class="btn" href="#/discover">${icon('discover')} Find artists to follow</a>`)
      : empty('No art yet. Be the first!', 0, `<a class="btn" href="#/draw">${icon('draw')} Start drawing</a>`);
    paint(box);
  };
  view.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => { feedState.who = b.dataset.who; view.querySelectorAll('[data-who]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); render(); }));
  render();
}

/* ───────── discover ───────── */
async function discover() {
  const me = state.profile;
  const [{ data: arts, error }, fol, { data: artists }, { data: crewList }] = await Promise.all([
    sb.from('artworks').select(ART_COLS).neq('status', 'removed').order('minted_at', { ascending: false }).limit(150),
    me ? sb.from('follows').select('followee_id').eq('follower_id', me.id) : Promise.resolve({ data: [] }),
    sb.from('public_profile_stats').select('id,username,created_count,followers').gt('created_count', 0).order('followers', { ascending: false }).limit(10),
    sb.from('guilds').select('id,name,description,color,guild_members(count)').order('created_at', { ascending: false }).limit(6)
  ]);
  const followed = new Set((fol.data || []).map((f) => f.followee_id));
  const counts = {}; (arts || []).forEach((a) => (a.tags || []).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
  const topTags = Object.entries(counts).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([t]) => t);
  const firstArt = (uid) => (arts || []).find((a) => a.creator_id === uid);
  const suggest = (artists || []).filter((p) => p.id !== me?.id).slice(0, 6);
  view.innerHTML = `<div class="page-head"><h1>${icon('discover')} Discover</h1><p class="muted">Search for art, artists and tags, or browse what's popular.</p></div>
    <label class="bigsearch">${icon('search')}<span class="sr">Search</span><input id="q" type="search" placeholder="Try “cat”, “@mochipix” or “#fantasy”" value="${esc(feedState.q)}"></label>
    ${topTags.length ? `<div class="chips" role="group" aria-label="Popular tags"><button class="chip sale" aria-pressed="${feedState.sale}" data-sale>${icon('coin')} For sale</button><button class="chip" aria-pressed="${!feedState.tag}" data-tag="">All</button>${topTags.map((t) => `<button class="chip" aria-pressed="${feedState.tag === t}" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
    <section class="disc-section" id="browse">
      <div class="section-head"><h2>${icon('heart')} Artists to follow</h2></div>
      <div class="artist-row">${suggest.length ? suggest.map((p) => { const a = firstArt(p.id); if (a) cache.set(a.id, a); return `<article class="artist-card">
          <a href="#/u/${esc(p.username)}" class="artist-thumb">${a ? `<canvas class="art" data-art="${a.id}" role="img" aria-label="Art by @${esc(p.username)}"></canvas>` : spriteArt(3)}</a>
          <a class="artist-name" href="#/u/${esc(p.username)}">@${esc(p.username)}</a><span class="muted small">${p.created_count} pieces · ${p.followers} follower${p.followers === 1 ? '' : 's'}</span>
          ${me && p.id !== me.id ? `<button class="btn small ${followed.has(p.id) ? 'ghost' : ''}" data-follow="${p.id}">${followed.has(p.id) ? 'Following' : 'Follow'}</button>` : !me ? '<a class="btn small ghost" href="#/auth">Follow</a>' : ''}</article>`; }).join('') : '<p class="muted">No artists yet.</p>'}</div>
      <div class="section-head"><h2>${icon('crews')} Crews to join</h2><a class="btn ghost small" href="#/crews">All crews</a></div>
      <div class="crew-row">${(crewList || []).length ? crewList.map((c) => `<a class="crew-chip" href="#/crew/${c.id}" style="--cc:${okColor(c.color)}"><span class="crew-mark" aria-hidden="true"></span><span><b>${esc(c.name)}</b><small>${c.guild_members?.[0]?.count ?? 0} members</small></span></a>`).join('') : '<p class="muted">No crews yet.</p>'}</div>
    </section>
    <div class="section-head"><h2 id="results-title">${icon('star')} New and popular</h2></div>
    <div class="gallery" id="results" aria-live="polite"></div>`;
  const render = () => {
    const q = feedState.q.trim().toLowerCase().replace(/^[@#]/, ''), filtering = !!(q || feedState.tag || feedState.sale);
    const list = (arts || []).filter((a) => (!feedState.sale || a.listed) && (!feedState.tag || (a.tags || []).includes(feedState.tag))
      && (!q || a.title.toLowerCase().includes(q) || (a.creator?.username || '').toLowerCase().includes(q) || (a.tags || []).some((t) => t.includes(q))));
    view.querySelector('#browse').hidden = filtering;
    view.querySelector('#results-title').innerHTML = `${icon(filtering ? 'search' : 'star')} ${filtering ? `${list.length} ${feedState.sale && !q && !feedState.tag ? 'for sale' : `result${list.length === 1 ? '' : 's'}`}` : 'New and popular'}`;
    const box = view.querySelector('#results');
    box.innerHTML = error ? empty('Couldn\'t load art.', 7) : list.length ? list.map(card).join('') : empty('Nothing matches. Try another word or tag.', 2);
    paint(box);
  };
  view.querySelector('#q').addEventListener('input', (e) => { feedState.q = e.target.value; render(); });
  view.querySelectorAll('[data-tag]').forEach((b) => b.addEventListener('click', () => { feedState.tag = b.dataset.tag; view.querySelectorAll('[data-tag]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render(); }));
  view.querySelector('[data-sale]')?.addEventListener('click', (e) => { feedState.sale = !feedState.sale; e.currentTarget.setAttribute('aria-pressed', String(feedState.sale)); render(); });
  view.querySelectorAll('[data-follow]').forEach((b) => b.addEventListener('click', () => followToggle(b, b.dataset.follow, followed)));
  paint(); render();
}

/* ───────── draw ───────── */
const SIZE = 16, CELL = 24;
let ed = null, saveTimer = null;
async function studio() {
  if (needProfile()) return;
  if (!ed || ed.owner !== state.profile.id) {
    const { data: d } = await sb.from('drafts').select('*').order('updated_at', { ascending: false }).limit(1).maybeSingle();
    ed = { owner: state.profile.id, draftId: d?.id || null, title: d?.title || '', grid: d ? fromRow(d) : { w: SIZE, h: SIZE, px: Array(SIZE * SIZE).fill(null) },
      replay: d?.replay || [], undo: [], redo: [], tool: 'pencil', color: 4, mirror: false, cursor: 0 };
    ed.grid.palette = PALETTE;
  }
  const quota = { free: 3, plus: 10, pro: 10, guild: 14 }[state.profile.plan] ?? 3;
  const monday = new Date(); monday.setUTCHours(0, 0, 0, 0); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const { count: used } = await sb.from('artworks').select('id', { count: 'exact', head: true }).eq('creator_id', state.profile.id).gte('minted_at', monday.toISOString());
  const tools = [['pencil', 'Pencil', 'B', 'draw'], ['eraser', 'Eraser', 'E', 'eraser'], ['fill', 'Fill', 'G', 'fill'], ['picker', 'Pick color', 'I', 'picker']];
  view.innerHTML = `<div class="draw-head"><h1>${icon('draw')} Draw</h1><span class="muted small" id="saved" aria-live="polite">${ed.draftId ? 'Draft opened. Changes save automatically.' : 'Changes save automatically.'}</span>
      <div class="row tight"><button class="btn ghost small" id="savedraft">${icon('save')} Save draft</button><button class="btn ghost small" id="export">${icon('download')} Download PNG</button></div></div>
    <div class="editor">
    <div class="tools panel" role="toolbar" aria-label="Tools">
      ${tools.map(([id, l, k, i]) => `<button class="tool" data-tool="${id}" aria-pressed="${ed.tool === id}" title="${l} (${k})">${icon(i)}<span>${l}</span><kbd>${k}</kbd></button>`).join('')}
      <button class="tool" id="mirror" aria-pressed="${ed.mirror}" title="Mirror (M)">${icon('mirror')}<span>Mirror</span><kbd>M</kbd></button>
      <span class="tool-sep" aria-hidden="true"></span>
      <button class="tool" id="undo" title="Undo (⌘Z)">${icon('undo')}<span>Undo</span><kbd>⌘Z</kbd></button><button class="tool" id="redo" title="Redo (⇧⌘Z)">${icon('redo')}<span>Redo</span><kbd>⇧⌘Z</kbd></button><button class="tool danger" id="clear">${icon('trash')}<span>Clear</span></button>
      <details class="keys"><summary>Keyboard</summary><p class="muted">Click the canvas, then use arrow keys to move and Space to paint. B pencil, E eraser, G fill, I pick color, M mirror.</p></details>
    </div>
    <div class="canvas-wrap">
      <canvas id="board" width="${SIZE * CELL}" height="${SIZE * CELL}" tabindex="0" aria-label="Drawing canvas, 16 by 16. Arrow keys move, Space paints."></canvas>
      <div class="swatches" role="radiogroup" aria-label="Colors">${PALETTE.map((c, i) => `<button class="swatch" role="radio" aria-checked="${ed.color === i}" aria-label="${PALETTE_NAMES[i]}" title="${PALETTE_NAMES[i]}" data-c="${i}" style="background:${c}"></button>`).join('')}</div>
    </div>
    <div class="panel stack post-panel"><h2>${icon('star')} Post it</h2>
      <label>Title<input id="title" maxlength="60" value="${esc(ed.title)}" placeholder="Sleepy cat"></label>
      <label>Tags <span class="hint">up to 5, with spaces between</span><input id="tags" maxlength="110" placeholder="cat cozy green" value="${esc(ed.tags || '')}"></label>
      <details id="sellbox"><summary>Also list it for sale <span class="hint">(simulated)</span></summary><div class="stack" style="margin-top:10px">
        <label>Price in dollars<input id="price" inputmode="decimal" placeholder="12.00"></label>
        <label class="check"><input type="checkbox" id="declare"> I made this and have the right to sell it.</label>
        <p class="hint">Practice only: no real money moves. Selling rules and fees aren't final.</p></div></details>
      <div id="checks" class="checks"></div><p class="hint">Posts left this week: <b>${Math.max(0, quota - (used ?? 0))} of ${quota}</b> · max 2 a day. Drafts are unlimited.</p>
      <p id="minterr" class="err" role="alert"></p><button class="btn cta" id="mint">${icon('star')} Post to Feed</button></div></div>`;
  const board = view.querySelector('#board'), ctx = board.getContext('2d');
  const draw = () => {
    ctx.clearRect(0, 0, board.width, board.height);
    ed.grid.px.forEach((v, i) => { if (v == null) return; ctx.fillStyle = PALETTE[v]; ctx.fillRect((i % SIZE) * CELL, Math.floor(i / SIZE) * CELL, CELL, CELL); });
    ctx.strokeStyle = 'rgba(11,15,12,.12)'; for (let k = 1; k < SIZE; k++) { ctx.beginPath(); ctx.moveTo(k * CELL + .5, 0); ctx.lineTo(k * CELL + .5, board.height); ctx.moveTo(0, k * CELL + .5); ctx.lineTo(board.width, k * CELL + .5); ctx.stroke(); }
    if (document.activeElement === board) { ctx.strokeStyle = '#FF4FD8'; ctx.lineWidth = 3; ctx.strokeRect((ed.cursor % SIZE) * CELL + 1.5, Math.floor(ed.cursor / SIZE) * CELL + 1.5, CELL - 3, CELL - 3); ctx.lineWidth = 1; }
    const s = gridStats(ed.grid);
    view.querySelector('#checks').innerHTML = [[s.colors >= 3, `${s.colors} colors (need 3+)`], [s.fillPct >= 15, `${s.fillPct}% filled (need 15%+)`]].map(([ok, t]) => `<span class="${ok ? 'ok' : 'err'}">${ok ? '✓' : '✗'} ${t}</span>`).join('');
  };
  const persist = (now) => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const row = { owner_id: state.profile.id, title: (view.querySelector('#title')?.value || 'Untitled').slice(0, 60) || 'Untitled', width: SIZE, height: SIZE,
        palette: PALETTE, pixels: toPixels(ed.grid), replay: ed.replay.slice(-4000), updated_at: new Date().toISOString() };
      const r = ed.draftId ? await sb.from('drafts').update(row).eq('id', ed.draftId).select('id').single() : await sb.from('drafts').insert(row).select('id').single();
      const el = view.querySelector('#saved'); if (!el) return;
      if (r.error) el.textContent = 'Couldn\'t save the draft. Check your connection.'; else { ed.draftId = r.data.id; logEvent('first_drawing'); el.textContent = 'Draft saved ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
    }, now ? 0 : 600);
  };
  const snap = () => { ed.undo.push(ed.grid.px.slice()); if (ed.undo.length > 100) ed.undo.shift(); ed.redo = []; };
  const setPx = (i, v) => { if (ed.grid.px[i] !== v) { ed.grid.px[i] = v; ed.replay.push([i, v]); } };
  const apply = (i) => {
    const x = i % SIZE, y = Math.floor(i / SIZE), targets = ed.mirror ? [i, y * SIZE + (SIZE - 1 - x)] : [i];
    if (ed.tool === 'picker') { if (ed.grid.px[i] != null) { pickColor(ed.grid.px[i]); setTool('pencil'); } return; }
    if (ed.tool === 'fill') targets.forEach((t) => { const from = ed.grid.px[t], to = ed.color; if (from === to) return; const st = [t];
      while (st.length) { const k = st.pop(); if (ed.grid.px[k] !== from) continue; setPx(k, to); const kx = k % SIZE; if (kx > 0) st.push(k - 1); if (kx < SIZE - 1) st.push(k + 1); if (k >= SIZE) st.push(k - SIZE); if (k < SIZE * SIZE - SIZE) st.push(k + SIZE); } });
    else targets.forEach((t) => setPx(t, ed.tool === 'eraser' ? null : ed.color));
    draw();
  };
  const cellAt = (e) => { const r = board.getBoundingClientRect(); const x = Math.floor(((e.clientX - r.left) / r.width) * SIZE), y = Math.floor(((e.clientY - r.top) / r.height) * SIZE); return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? y * SIZE + x : -1; };
  let down = false;
  let last = -1;
  board.addEventListener('pointerdown', (e) => { const i = cellAt(e); if (i < 0) return; down = true; board.setPointerCapture(e.pointerId); snap(); ed.cursor = last = i; apply(i); });
  board.addEventListener('pointermove', (e) => {
    if (!down || ed.tool === 'fill' || ed.tool === 'picker') return; const i = cellAt(e); if (i < 0 || i === last) return;
    // fill every cell between the last point and this one, so fast strokes have no gaps
    let x0 = last % SIZE, y0 = Math.floor(last / SIZE); const x1 = i % SIZE, y1 = Math.floor(i / SIZE), dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy;
    while (x0 !== x1 || y0 !== y1) { const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } apply(y0 * SIZE + x0); }
    ed.cursor = last = i;
  });
  board.addEventListener('pointerup', () => { if (down) { down = false; persist(); } });
  board.addEventListener('focus', draw); board.addEventListener('blur', draw);
  board.addEventListener('keydown', (e) => {
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIZE, ArrowDown: SIZE };
    if (mv[e.key] !== undefined) { e.preventDefault(); const n = ed.cursor + mv[e.key]; if ((e.key === 'ArrowLeft' && ed.cursor % SIZE === 0) || (e.key === 'ArrowRight' && ed.cursor % SIZE === SIZE - 1) || n < 0 || n >= SIZE * SIZE) return; ed.cursor = n; draw(); }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); snap(); apply(ed.cursor); persist(); }
  });
  view.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => { ed.tool = b.dataset.tool; view.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  const setTool = (t) => { ed.tool = t; view.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tool === t))); };
  const pickColor = (c) => { ed.color = c; view.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-checked', String(+x.dataset.c === c))); };
  view.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { pickColor(+b.dataset.c); if (ed.tool !== 'fill') setTool('pencil'); }));
  view.querySelector('#mirror').addEventListener('click', (e) => { ed.mirror = !ed.mirror; e.currentTarget.setAttribute('aria-pressed', String(ed.mirror)); });
  const undo = () => { if (!ed.undo.length) return; ed.redo.push(ed.grid.px.slice()); ed.grid.px = ed.undo.pop(); draw(); persist(); };
  const redo = () => { if (!ed.redo.length) return; ed.undo.push(ed.grid.px.slice()); ed.grid.px = ed.redo.pop(); draw(); persist(); };
  view.querySelector('#undo').addEventListener('click', undo); view.querySelector('#redo').addEventListener('click', redo);
  view.querySelector('#clear').addEventListener('click', () => { snap(); ed.grid.px = Array(SIZE * SIZE).fill(null); draw(); persist(); });
  view.querySelector('#title').addEventListener('change', () => persist());
  view.querySelector('#tags').addEventListener('input', (e) => (ed.tags = e.target.value));
  view.querySelector('#savedraft').addEventListener('click', () => { view.querySelector('#saved').textContent = 'Saving…'; persist(true); });
  view.querySelector('#export').addEventListener('click', () => { const c = document.createElement('canvas'); c.width = c.height = SIZE * 16; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; const s = document.createElement('canvas'); drawGrid(s, ed.grid); x.drawImage(s, 0, 0, c.width, c.height); const a = document.createElement('a'); a.download = (view.querySelector('#title').value.trim() || 'pixl-drop-art').replace(/[^\w-]+/g, '-') + '.png'; a.href = c.toDataURL('image/png'); a.click(); });
  view.querySelector('#mint').addEventListener('click', async () => {
    const err = view.querySelector('#minterr'), title = view.querySelector('#title').value.trim(), selling = view.querySelector('#sellbox').open, pt = selling ? view.querySelector('#price').value.trim() : '', price = pt ? parsePrice(pt) : null;
    const tags = [...new Set(view.querySelector('#tags').value.toLowerCase().split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean))];
    if (!title) { err.textContent = 'Give your piece a title.'; return; }
    if (tags.length > 5) { err.textContent = ERR.too_many_tags; return; }
    if (tags.some((t) => !/^[a-z0-9_-]{2,20}$/.test(t))) { err.textContent = ERR.invalid_tag; return; }
    if (selling && price == null) { err.textContent = 'Enter a price like 12 or 12.50, or close "Also list it for sale".'; return; }
    if (selling && !view.querySelector('#declare').checked) { err.textContent = 'Confirm you made this and have the right to sell it.'; return; }
    const probs = mintProblems(ed.grid); if (probs.length) { err.textContent = probs.join(' '); return; }
    clearTimeout(saveTimer);
    const row = { owner_id: state.profile.id, title, width: SIZE, height: SIZE, palette: PALETTE, pixels: toPixels(ed.grid), replay: ed.replay.slice(-4000), updated_at: new Date().toISOString() };
    const d = ed.draftId ? await sb.from('drafts').update(row).eq('id', ed.draftId).select('id').single() : await sb.from('drafts').insert(row).select('id').single();
    if (d.error) { err.textContent = friendly(d.error); return; }
    const r = await sb.rpc('mint_artwork', { p_draft: d.data.id, p_title: title, p_content_hash: contentHash(ed.grid), p_near_hashes: nearHashes(ed.grid), p_price_cents: price });
    if (r.error) { err.textContent = friendly(r.error); return; }
    if (tags.length) { const t = await sb.rpc('set_artwork_tags', { p_artwork: r.data.id, p_tags: tags }); if (t.error) toast('Posted, but tags didn\'t save'); }
    await sb.from('drafts').delete().eq('id', d.data.id);
    logEvent('first_post'); ed = null; toast('Posted'); location.hash = '#/piece/' + r.data.id;
  });
  ed.keys = (e) => {
    if (!/^#\/(draw|studio)/.test(location.hash) || e.target.matches?.('input, select, textarea')) return;
    const k = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    const map = { b: 'pencil', e: 'eraser', g: 'fill', i: 'picker' };
    if (map[k]) { ed.tool = map[k]; view.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tool === ed.tool))); }
    if (k === 'm') view.querySelector('#mirror').click();
  };
  draw();
}
document.addEventListener('keydown', (e) => ed?.keys?.(e));

/* ───────── piece ───────── */
async function piece(id) {
  const { data: a } = await sb.from('artworks').select(ART_COLS + ',replay').eq('id', id).maybeSingle();
  if (!a) { view.innerHTML = empty('This piece was removed or never existed.', 7, '<a class="btn" href="#/feed">Back to Feed</a>'); return; }
  const { data: ev } = await sb.from('ownership_events').select('kind,created_at,order_id,from:profiles!ownership_events_from_user_fkey(username),to:profiles!ownership_events_to_user_fkey(username)').eq('artwork_id', id).order('created_at', { ascending: false });
  const me = state.profile, mine = me && a.owner_id === me.id, canFeature = me && (a.owner_id === me.id || a.creator_id === me.id);
  const g = fromRow(a);
  view.innerHTML = `<p><a href="javascript:history.back()">← Back</a></p><div class="piece-layout"><div class="stack"><div class="art-stage"><canvas class="art" id="big" role="img" aria-label="${esc(a.title)}"></canvas></div>
      <div class="row"><button class="btn ghost small" id="replay">${icon('draw')} Watch it being drawn</button><span class="muted">${(a.replay || []).length} pixels placed</span></div></div>
    <div class="stack"><div class="row"><span class="tag">Posted ${date(a.minted_at)}</span>${a.status === 'frozen' ? '<span class="tag hot">Under review</span>' : ''}</div>
      <h1>${esc(a.title)}</h1>${(a.tags || []).length ? `<p class="tagline">${a.tags.map((t) => '#' + esc(t)).join(' ')}</p>` : ''}<p>Created by <a href="#/u/${esc(a.creator?.username)}">@${esc(a.creator?.username)}</a> · Owned by <a href="#/u/${esc(a.owner?.username)}">@${esc(a.owner?.username)}</a></p>
      ${a.listed ? `<div class="panel stack"><div class="row" style="justify-content:space-between"><span class="muted">Price</span><span class="price" style="font-size:18px">${money(a.price_cents)}</span></div>
        ${mine ? '' : `<button class="btn cta" id="buy">${icon('coin')} Practice buy · ${money(a.price_cents + 49)}</button>`}
        <p class="muted" style="margin:0">Includes a $0.49 checkout fee. You get sole ownership of this piece and a personal-use license; the artist keeps the copyright. Not an investment. No real money moves in this build.</p><p id="buyerr" class="err" role="alert"></p></div>` : `<p class="muted">${mine ? 'Not listed for sale. You can list it below.' : 'Not for sale right now: the owner hasn\'t listed it.'} <a href="#/discover" data-sale-filter>See art that's for sale</a></p>`}
      ${mine && a.status === 'live' ? `<div class="panel stack"><h3>${a.listed ? 'Change price (simulated)' : 'List for sale (simulated)'}</h3><div class="row"><input id="lp" inputmode="decimal" placeholder="12.00" aria-label="Price in dollars" style="width:140px"><button class="btn small" id="list">${a.listed ? 'Update' : 'List'}</button>${a.listed ? '<button class="btn ghost small" id="unlist">Unlist</button>' : ''}</div><p id="listerr" class="err" role="alert"></p></div>` : ''}
      ${canFeature ? `<button class="btn ghost small" id="feature">${me.featured_artwork_id === a.id ? 'Featured on your profile' : 'Feature on my profile'}</button>` : ''}
      <h2 style="margin-top:12px">Ownership history</h2>
      <div class="tablewrap"><table><thead><tr><th>Event</th><th>From → to</th><th>Date</th></tr></thead><tbody>${(ev || []).map((e) => `<tr><td>${{ mint: 'Posted', sale: 'Sold (simulated)', refund_return: 'Refunded, returned', takedown: 'Removed' }[e.kind]}</td><td>${e.from ? '@' + esc(e.from.username) : '—'} → ${e.to ? '@' + esc(e.to.username) : '—'}</td><td>${date(e.created_at)}</td></tr>`).join('')}</tbody></table></div>
      ${me && !mine ? '<details><summary class="muted">Report this piece</summary><div class="row" style="margin-top:10px"><select id="reason" aria-label="Reason"><option value="stolen">This is my art (stolen)</option><option value="brand_or_character">Copies a brand or character</option><option value="inappropriate">Inappropriate</option><option value="spam">Spam</option></select><button class="btn ghost small" id="report">Send report</button></div><p id="reperr" class="err" role="alert"></p></details>' : ''}
    </div></div>`;
  const big = view.querySelector('#big'); drawGrid(big, g);
  view.querySelector('#replay').addEventListener('click', () => {
    const rp = a.replay || []; if (!rp.length || state.settings.reducedMotion) { drawGrid(big, g); return; }
    const gg = { ...g, px: Array(g.w * g.h).fill(null) }; let k = 0; clearInterval(piece.t);
    piece.t = setInterval(() => { if (k >= rp.length) { clearInterval(piece.t); return; } const [i, v] = rp[k++]; gg.px[i] = v; drawGrid(big, gg); }, 30);
  });
  const doBuy = async () => {
    const r = await sb.rpc('purchase_artwork_mock', { p_artwork: id });
    if (r.error && /adults_only/.test(r.error.message)) {
      modal(`<div class="dlg-head"><h2 id="dlg-title">${icon('shield')} Practice buying is 18+</h2><button class="iconbtn" data-close aria-label="Close">${icon('close')}</button></div>
        <p>Buying and selling are for people 18 or older. In this test, no real money moves, so you only need to confirm your age. Real purchases later will need an ID check.</p>
        <div class="row" style="margin-top:14px"><button class="btn cta" id="adult-yes">${icon('check')} I'm 18 or older</button><button class="btn ghost" data-close>I'm under 18</button></div>`);
      dlg.querySelector('#adult-yes').addEventListener('click', async () => { dlg.close(); const d = await sb.rpc('declare_adult_for_practice'); if (d.error) { toast(friendly(d.error)); return; } doBuy(); });
      return;
    }
    if (r.error) { view.querySelector('#buyerr').textContent = friendly(r.error); return; }
    toast('You own it now! (practice buy, no real money)'); piece(id);
  };
  view.querySelector('#buy')?.addEventListener('click', () => { if (needProfile()) return; doBuy(); });
  view.querySelector('#list')?.addEventListener('click', async () => { const p = parsePrice(view.querySelector('#lp').value); if (p == null) { view.querySelector('#listerr').textContent = 'Enter a price like 12 or 12.50.'; return; } const r = await sb.rpc('set_listing', { p_artwork: id, p_price_cents: p }); if (r.error) { view.querySelector('#listerr').textContent = friendly(r.error); return; } toast('Listed'); piece(id); });
  view.querySelector('#unlist')?.addEventListener('click', async () => { await sb.rpc('set_listing', { p_artwork: id, p_price_cents: null }); piece(id); });
  view.querySelector('#feature')?.addEventListener('click', async () => { const r = await sb.from('profiles').update({ featured_artwork_id: id }).eq('id', me.id); if (r.error) { toast(friendly(r.error)); return; } await loadSession(); toast('Featured'); piece(id); });
  view.querySelector('#report')?.addEventListener('click', async () => { const r = await sb.rpc('file_report', { p_artwork: id, p_user: null, p_reason: view.querySelector('#reason').value, p_details: null }); if (r.error) { view.querySelector('#reperr').textContent = friendly(r.error); return; } toast('Report sent'); });
}

/* ───────── profile ───────── */
const NET_TYPES = ['sale_proceeds', 'platform_fee', 'royalty_paid', 'royalty_received', 'refund'];
async function profile(name, tab = 'created') {
  const { data: u } = await sb.from('profiles').select('*').eq('username', name).maybeSingle();
  if (!u) { view.innerHTML = empty('We couldn\'t find that artist. Check the username.', 7, '<a class="btn" href="#/discover">Find artists</a>'); return; }
  const self = state.profile?.id === u.id;
  const [{ data: st }, { data: badges }, { data: created }, { data: owned }, { data: sales }, fol, { data: crewRows }, ledger, { data: soldEv }] = await Promise.all([
    sb.from('public_profile_stats').select('*').eq('id', u.id).maybeSingle(),
    sb.from('user_badges').select('badge:badges(name)').eq('user_id', u.id),
    sb.from('artworks').select(ART_COLS).eq('creator_id', u.id).neq('status', 'removed').order('minted_at', { ascending: false }),
    sb.from('artworks').select(ART_COLS).eq('owner_id', u.id).neq('status', 'removed').order('minted_at', { ascending: false }),
    self ? sb.from('orders').select(`price_cents,created_at,seller_id,buyer_id,artwork:artworks(${ART_COLS}),buyer:profiles!orders_buyer_id_fkey(username)`).eq('status', 'paid').eq('seller_id', u.id).order('created_at', { ascending: false })
      : sb.from('public_sales').select('price_cents,created_at,seller_id,buyer_id,artwork_id').eq('seller_id', u.id).order('created_at', { ascending: false }),
    state.profile && !self ? sb.from('follows').select('follower_id').eq('follower_id', state.profile.id).eq('followee_id', u.id) : Promise.resolve({ data: [] }),
    sb.from('guild_members').select('guild:guilds(id,name,color)').eq('user_id', u.id),
    self ? sb.from('ledger_entries').select('entry_type,amount_cents,created_at').in('entry_type', NET_TYPES) : Promise.resolve({ data: [] }),
    sb.from('ownership_events').select(`created_at,artwork:artworks(${ART_COLS})`).eq('kind', 'sale').eq('from_user', u.id).order('created_at', { ascending: false })
  ]);
  const following = (fol.data || []).length > 0;
  const sold = (sales || []).filter((o) => o.seller_id === u.id);
  const soldArts = [...new Map((soldEv || []).filter((e) => e.artwork).map((e) => [e.artwork.id, e.artwork])).values()];
  const feat = (created || []).concat(owned || []).find((a) => a.id === u.featured_artwork_id) || (created || [])[0] || (owned || [])[0];
  const pc = okColor(u.accent), gbg = u.gallery_bg ? okColor(u.gallery_bg) : '', showChart = u.show_sales_chart || self;
  const crewsIn = (crewRows || []).filter((c) => c.guild);
  const gross = sold.reduce((s, o) => s + o.price_cents, 0), net = (ledger.data || []).reduce((s, r) => s + r.amount_cents, 0);
  const ach = [['First post', 'draw', (st?.created_count ?? 0) >= 1, 'Post your first piece'], ['10 posts', 'star', (st?.created_count ?? 0) >= 10, 'Post 10 pieces'],
    ['First sale', 'coin', soldArts.length >= 1, 'Sell a piece (simulated for now)'], ['Collector', 'heart', (st?.owned_count ?? 0) >= 3, 'Collect 3 pieces'],
    ['Crew member', 'crews', crewsIn.length >= 1, 'Join a crew'], ['Rising artist', 'trophy', (st?.followers ?? 0) >= 10, 'Reach 10 followers']];
  const shown = self ? ach : ach.filter((a) => a[2]);
  const count = (l, v, href) => `<a class="count" href="${href}"><b>${v}</b><span>${l}</span></a>`;
  const tabs = [['created', 'Created', (created || []).length], ['owned', 'Collected', (owned || []).length], ['sold', 'Sold', soldArts.length]];
  view.innerHTML = `<section class="prof" style="--pc:${pc}${gbg ? `;--gbg:${gbg}` : ''}">
    <div class="banner big" style="${bannerStyle(u.banner)}"></div>
    <div class="prof-head">
      <div class="avatar">${feat ? `<canvas class="art" data-art="${feat.id}" role="img" aria-label="Profile picture: ${esc(feat.title)}"></canvas>` : spriteArt(0, 'Default profile picture')}</div>
      <div class="prof-id">
        <h1>${esc(u.display_name || '@' + u.username)}</h1>
        <p class="handle">@${esc(u.username)}${crewsIn.map((c) => ` <a class="crewtag" href="#/crew/${c.guild.id}"><span class="dot" style="background:${okColor(c.guild.color)}"></span>${esc(c.guild.name)}</a>`).join('')}</p>
        ${u.bio ? `<p class="bio">${esc(u.bio)}</p>` : self ? '<p class="bio muted">Add a bio in Settings → Profile.</p>' : ''}
        <div class="counts">${count('Followers', st?.followers ?? 0, `#/u/${esc(u.username)}/followers`)}${count('Following', st?.following ?? 0, `#/u/${esc(u.username)}/following`)}${count('Created', st?.created_count ?? 0, `#/u/${esc(u.username)}`)}${count('Collected', st?.owned_count ?? 0, `#/u/${esc(u.username)}/owned`)}</div>
        ${socialLinks(u.socials) ? `<div class="socials">${socialLinks(u.socials)}</div>` : ''}
      </div>
      <div class="prof-actions">${self ? `<a class="btn" href="#/settings/profile">${icon('palette')} Customize profile</a><a class="btn ghost" href="#/draw">${icon('draw')} Draw</a>`
        : state.profile ? `<button class="btn ${following ? 'ghost' : 'cta'}" id="follow">${following ? `${icon('check')} Following` : `${icon('heart')} Follow`}</button>` : `<a class="btn" href="#/auth">${icon('heart')} Sign in to follow</a>`}</div>
    </div>
    <div class="prof-row">
      ${feat ? `<a class="panel featured" href="#/piece/${feat.id}"><span class="eyebrow">${icon('star')} Featured</span><canvas class="art" data-art="${feat.id}" role="img" aria-label="${esc(feat.title)}"></canvas><b>${esc(feat.title)}</b></a>` : ''}
      ${showChart ? `<div class="panel chartbox"><div class="chart-top"><span class="eyebrow">${icon('coin')} ${self ? 'Your sales' : 'Sales history'}</span><span class="simtag">Simulated</span></div>
        ${self ? `<div class="seg small" role="radiogroup" aria-label="Chart shows"><button role="radio" aria-checked="true" data-chart="gross">Sales (gross)</button><button role="radio" aria-checked="false" data-chart="net">${icon('lock')} Earnings (net)</button></div>` : ''}
        <canvas class="chart" id="chart" role="img"></canvas><div class="chart-labels" id="chartlabels"></div>
        <p class="hint" id="chartnote"></p></div>` : ''}
      ${shown.length || (badges || []).length ? `<div class="panel achbox"><span class="eyebrow">${icon('trophy')} Achievements</span><div class="ach-grid">
        ${shown.map(([l, i, ok, how]) => `<div class="ach ${ok ? 'on' : 'off'}" title="${esc(ok ? l : 'Locked: ' + how)}">${icon(ok ? i : 'lock')}<span>${esc(l)}</span>${!ok ? `<small>${esc(how)}</small>` : ''}</div>`).join('')}
        ${(badges || []).map((b) => `<div class="ach on special">${icon('star')}<span>${esc(b.badge?.name)}</span></div>`).join('')}</div></div>` : ''}
    </div>
    <div class="tabs" role="tablist" aria-label="Gallery">${tabs.map(([t, l, n]) => `<button role="tab" aria-selected="${t === tab}" data-tab="${t}">${l} <span class="n">${n}</span></button>`).join('')}</div>
    <div id="tabbody" class="prof-gallery" data-glayout="${esc(u.gallery_layout || 'grid')}"></div></section>`;
  const body = view.querySelector('#tabbody');
  if (tab === 'sold') {
    body.innerHTML = soldArts.length ? `<div class="gallery">${soldArts.map(card).join('')}</div>` : empty(self ? 'Nothing sold yet. List a piece for sale from its page (simulated).' : 'Nothing sold yet.', 4);
    if (sold.length && (u.show_sales_chart || self)) body.insertAdjacentHTML('beforeend', `<details class="panel salesdetail"><summary>Sales history (${sold.length}, simulated)</summary><div class="tablewrap"><table><thead><tr><th>Piece</th><th>Buyer</th><th class="num">Price</th><th>Date</th></tr></thead><tbody>${sold.map((o) => { const art = o.artwork || soldArts.find((x) => x.id === o.artwork_id); return `<tr><td>${art ? `<a href="#/piece/${art.id}">${esc(art.title)}</a>` : 'Removed piece'}</td><td>${o.buyer?.username ? '@' + esc(o.buyer.username) : '—'}</td><td class="num">${money(o.price_cents)}</td><td>${date(o.created_at)}</td></tr>`; }).join('')}</tbody></table></div></details>`);
  } else {
    const l = tab === 'owned' ? owned || [] : created || [];
    body.innerHTML = l.length ? `<div class="gallery">${l.map(card).join('')}</div>`
      : empty(tab === 'owned' ? 'Nothing collected yet.' : 'No art posted yet.', tab === 'owned' ? 1 : 0, self && tab === 'created' ? `<a class="btn" href="#/draw">${icon('draw')} Draw your first piece</a>` : '');
  }
  if (feat) cache.set(feat.id, feat);
  paint();
  const ch = view.querySelector('#chart');
  const drawChart = (mode) => {
    if (!ch) return;
    const isNet = mode === 'net';
    const rows = isNet ? (ledger.data || []).map((r) => ({ created_at: r.created_at, cents: r.amount_cents })) : sold.map((o) => ({ created_at: o.created_at, cents: o.price_cents }));
    const months = pixelChart(ch, [{ rows, color: isNet ? '#4FD1B5' : pc }]);
    view.querySelector('#chartlabels').innerHTML = months.map((m) => `<span>${esc(m.label)}</span>`).join('');
    ch.setAttribute('aria-label', `${isNet ? 'Net earnings' : 'Gross sales'} by month: ` + months.map((m) => `${m.label} ${money(m.v[0])}`).join(', '));
    view.querySelector('#chartnote').innerHTML = isNet
      ? `<b>${money(net)}</b> earned after fees and refunds. Only you can see this.`
      : `<b>${money(gross)}</b> in sales · ${sold.length} sold. This is the price buyers paid, not profit.${self ? (u.show_sales_chart ? ' Visitors can see this chart.' : ' Hidden from visitors (Settings → Privacy).') : ''}`;
  };
  drawChart('gross');
  view.querySelectorAll('[data-chart]').forEach((b) => b.addEventListener('click', () => { view.querySelectorAll('[data-chart]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); drawChart(b.dataset.chart); }));
  view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { history.replaceState(null, '', `#/u/${u.username}${b.dataset.tab === 'created' ? '' : '/' + b.dataset.tab}`); profile(name, b.dataset.tab); }));
  view.querySelector('#follow')?.addEventListener('click', async () => {
    const r = following ? await sb.from('follows').delete().eq('follower_id', state.profile.id).eq('followee_id', u.id) : await sb.from('follows').insert({ follower_id: state.profile.id, followee_id: u.id });
    if (r.error) toast(friendly(r.error)); else toast(following ? 'Unfollowed' : 'Following'); profile(name, tab);
  });
}
async function followList(name, which) {
  const { data: u } = await sb.from('profiles').select('id,username,display_name').eq('username', name).maybeSingle();
  if (!u) { view.innerHTML = empty('Artist not found.', 7); return; }
  const q = which === 'followers'
    ? sb.from('follows').select('p:profiles!follows_follower_id_fkey(username,display_name)').eq('followee_id', u.id)
    : sb.from('follows').select('p:profiles!follows_followee_id_fkey(username,display_name)').eq('follower_id', u.id);
  const { data } = await q;
  view.innerHTML = `<p><a href="#/u/${esc(u.username)}">← Back to @${esc(u.username)}</a></p><div class="page-head"><h1>${icon(which === 'followers' ? 'heart' : 'crews')} ${which === 'followers' ? 'Followers' : 'Following'}</h1></div>
    ${(data || []).length ? `<div class="people">${data.map((r) => `<a class="person panel" href="#/u/${esc(r.p?.username)}">${icon('profile')}<span><b>${esc(r.p?.display_name || '@' + r.p?.username)}</b><small>@${esc(r.p?.username)}</small></span></a>`).join('')}</div>`
      : empty(which === 'followers' ? 'No followers yet.' : 'Not following anyone yet.', 5)}`;
}

/* ───────── earnings ───────── */
async function earnings() {
  if (needProfile()) return;
  const [{ data: e }, { data: rows }] = await Promise.all([sb.from('my_earnings').select('*').maybeSingle(), sb.from('ledger_entries').select('entry_type,amount_cents,available_at,created_at').order('created_at', { ascending: false }).limit(200)]);
  const x = e || {};
  const label = { purchase: 'You bought', purchase_refund: 'Your purchase was refunded', sale_proceeds: 'You sold', platform_fee: 'PIXL DROP fee', royalty_paid: 'Artist\'s share', royalty_received: 'Artist\'s share received', refund: 'Refund', payout: 'Sent to bank' };
  const c = (t, v, n) => `<div class="stat"><span class="muted">${t}</span><b>${money(v || 0)}</b>${n ? `<span class="muted" style="font-size:.8rem">${n}</span>` : ''}</div>`;
  view.innerHTML = `<p><a href="#/me">← Back to profile</a></p><div class="page-head"><h1>${icon('coin')} Money</h1></div><p class="simnote">Practice numbers only. No real money is charged or paid out. Fees and rules aren't final.</p>
    <div class="stats">${c('You made', x.realized_net_cents, 'After fees and refunds')}${c('Ready', x.available_cents)}${c('Waiting', x.pending_cents, 'Ready 3 days after a sale')}${c('You spent', x.purchases_cents)}</div>
    <h2>History</h2>${(rows || []).length ? `<table><thead><tr><th>Date</th><th>What</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${date(r.created_at)}</td><td>${label[r.entry_type]}</td><td>${['purchase', 'purchase_refund', 'payout'].includes(r.entry_type) ? '—' : new Date(r.available_at) > new Date() ? 'Waiting' : 'Ready'}</td><td class="num">${money(r.amount_cents)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No transactions yet.</p>'}`;
}

/* ───────── settings ───────── */
const BANNERS = ['checker', 'stripes', 'dots', 'solid', 'bricks', 'zigzag', 'stars', 'grid'];
const handleOf = (v) => v.trim().replace(/^https?:\/\/[^/]+\/?/i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
const SECTIONS = [['profile', 'Profile', 'profile'], ['links', 'Social links', 'link'], ['appearance', 'Appearance', 'palette'], ['accessibility', 'Accessibility', 'eye'],
  ['privacy', 'Privacy & account', 'shield'], ['notifications', 'Notifications', 'bell'], ['subscription', 'Subscription', 'card']];
async function settings(section = 'profile') {
  if (needProfile()) return;
  if (!SECTIONS.some((s) => s[0] === section)) section = 'profile';
  const s = state.settings, p = state.profile;
  view.innerHTML = `<div class="page-head"><h1>${icon('settings')} Settings</h1><p class="muted">Everything here saves to your account.</p></div>
    <div class="settings-layout"><nav class="settings-nav" aria-label="Settings sections">${SECTIONS.map(([k, l, i]) => `<a href="#/settings/${k}" ${k === section ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></a>`).join('')}</nav>
    <div class="settings-body" id="sbody"></div></div>`;
  const body = view.querySelector('#sbody');
  const saveProfile = async (patch, msg = 'Saved') => { const r = await sb.from('profiles').update(patch).eq('id', p.id); if (r.error) return friendly(r.error); await loadSession(); toast(msg); return null; };
  const saveSettings = async (patch) => {
    const n = { ...state.settings, ...patch }, nt = n.notify || {};
    const r = await sb.from('user_settings').update({ theme: n.theme, accent: n.accent || THEMES[n.theme].accent, text_size: n.textSize, gallery_layout: n.galleryLayout, high_contrast: n.highContrast, reduced_motion: n.reducedMotion,
      notify_follows: nt.follows ?? true, notify_sales: nt.sales ?? true, notify_crews: nt.crews ?? true, notify_email: nt.email ?? false }).eq('user_id', p.id);
    if (r.error) { toast('Couldn\'t save. Try again.'); return; }
    state.settings = n; applyMode(); toast('Saved'); settings(section);
  };
  const toggle = (id, label, on, hint = '') => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span class="track" aria-hidden="true"></span><span class="sw-text"><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span></label>`;

  if (section === 'profile') {
    const { data: mine } = await sb.from('artworks').select(ART_COLS).or(`creator_id.eq.${p.id},owner_id.eq.${p.id}`).neq('status', 'removed').order('minted_at', { ascending: false }).limit(24);
    let banner = { pattern: p.banner?.pattern || 'checker', color: okColor(p.banner?.color) }, accent = okColor(p.accent), featured = p.featured_artwork_id, gbg = p.gallery_bg || '', glayout = p.gallery_layout || 'grid';
    body.innerHTML = `<form id="pf" class="panel stack" novalidate>
      <h2>${icon('profile')} Profile</h2>
      <div class="prof-preview" style="--pc:${accent}"><div class="banner" id="bprev" style="${bannerStyle(banner)}"></div><div class="pp-name"><b>${esc(p.display_name || '@' + p.username)}</b><span>@${esc(p.username)}</span></div></div>
      <div class="grid-2"><label>Display name<input id="dn" maxlength="40" value="${esc(p.display_name || '')}" placeholder="${esc(p.username)}"></label>
        <label>Bio<input id="bio" maxlength="280" value="${esc(p.bio || '')}" placeholder="I draw cozy cats"></label></div>
      <fieldset><legend>Profile picture <span class="hint">pick one of your pieces</span></legend><div class="pick-grid" role="radiogroup" aria-label="Profile picture">${(mine || []).map((a) => { cache.set(a.id, a); return `<button type="button" class="pick" role="radio" aria-checked="${featured === a.id}" data-feat="${a.id}" aria-label="${esc(a.title)}"><canvas class="art" data-art="${a.id}"></canvas></button>`; }).join('') || '<p class="hint">Post a piece first, then pick it here.</p>'}</div></fieldset>
      <fieldset><legend>Banner style</legend><div class="banner-opts">${BANNERS.map((b) => `<button type="button" class="bopt" aria-pressed="${banner.pattern === b}" data-bp="${b}" style="${bannerStyle({ pattern: b, color: banner.color })}"><span>${b}</span></button>`).join('')}</div></fieldset>
      <div class="grid-2">
        <fieldset><legend>Banner color</legend><div class="swatch-row">${ACCENTS.map((c) => `<button type="button" class="swatch" aria-label="Banner color ${c}" data-bc="${c}" style="background:${c}"></button>`).join('')}<input type="color" id="bc" value="${banner.color}" aria-label="Custom banner color"></div></fieldset>
        <fieldset><legend>Profile color <span class="hint">frame, links and chart</span></legend><div class="swatch-row">${ACCENTS.map((c) => `<button type="button" class="swatch" aria-label="Profile color ${c}" data-pc="${c}" aria-pressed="${accent === c}" style="background:${c}"></button>`).join('')}<input type="color" id="pcc" value="${accent}" aria-label="Custom profile color"></div></fieldset>
      </div>
      <div class="grid-2">
        <fieldset><legend>Gallery layout</legend><div class="seg" role="radiogroup">${[['grid', 'Grid'], ['large', 'Large'], ['list', 'List']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${glayout === v}" data-gl="${v}">${l}</button>`).join('')}</div></fieldset>
        <fieldset><legend>Gallery background <span class="hint">behind your art</span></legend><div class="swatch-row"><button type="button" class="btn ghost small" data-gbg="">Default</button>${['#C9DDA2', '#F4F7EC', '#1C241D', '#2B4C9B', '#FFD9B8', '#D8D2FF'].map((c) => `<button type="button" class="swatch" aria-label="Gallery background ${c}" data-gbg="${c}" aria-pressed="${gbg === c}" style="background:${c}"></button>`).join('')}</div></fieldset>
      </div>
      <p id="perr" class="err" role="alert"></p>
      <div class="row"><button class="btn">${icon('save')} Save profile</button><a class="btn ghost" href="#/me">${icon('eye')} View my profile</a></div></form>`;
    paint(body);
    const prev = () => { body.querySelector('#bprev').setAttribute('style', bannerStyle(banner)); body.querySelectorAll('[data-bp]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.bp === banner.pattern)); b.setAttribute('style', bannerStyle({ pattern: b.dataset.bp, color: banner.color })); }); body.querySelector('#bc').value = banner.color; body.querySelector('.prof-preview').style.setProperty('--pc', accent); };
    body.querySelectorAll('[data-bp]').forEach((b) => b.addEventListener('click', () => { banner.pattern = b.dataset.bp; prev(); }));
    body.querySelectorAll('[data-bc]').forEach((b) => b.addEventListener('click', () => { banner.color = b.dataset.bc; prev(); }));
    body.querySelector('#bc').addEventListener('input', (e) => { banner.color = e.target.value.toUpperCase(); prev(); });
    const setPc = (c) => { accent = c; body.querySelector('#pcc').value = c; body.querySelectorAll('[data-pc]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.pc === c))); prev(); };
    body.querySelectorAll('[data-pc]').forEach((b) => b.addEventListener('click', () => setPc(b.dataset.pc)));
    body.querySelector('#pcc').addEventListener('input', (e) => setPc(e.target.value.toUpperCase()));
    body.querySelectorAll('[data-feat]').forEach((b) => b.addEventListener('click', () => { featured = b.dataset.feat; body.querySelectorAll('[data-feat]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); }));
    body.querySelectorAll('[data-gl]').forEach((b) => b.addEventListener('click', () => { glayout = b.dataset.gl; body.querySelectorAll('[data-gl]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); }));
    body.querySelectorAll('[data-gbg]').forEach((b) => b.addEventListener('click', () => { gbg = b.dataset.gbg; body.querySelectorAll('[data-gbg]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
    body.querySelector('#pf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = await saveProfile({ display_name: body.querySelector('#dn').value.trim() || null, bio: body.querySelector('#bio').value.trim() || null, banner: { pattern: banner.pattern, color: banner.color.toUpperCase() },
        accent: accent.toUpperCase(), featured_artwork_id: featured || null, gallery_layout: glayout, gallery_bg: gbg || null }, 'Profile saved');
      body.querySelector('#perr').textContent = err || '';
    });
  } else if (section === 'links') {
    const so = p.socials || {};
    body.innerHTML = `<form id="lf" class="panel stack" novalidate><h2>${icon('link')} Social links</h2><p class="muted">Type just your username. They show as buttons on your profile.</p>
      <div class="grid-2">${SOCIALS.map(([k, l]) => `<label>${l}<input id="so-${k}" maxlength="${k === 'website' ? 120 : 40}" value="${esc(so[k] || '')}" placeholder="${k === 'website' ? 'https://mysite.com' : 'username'}" ${k === 'website' ? 'inputmode="url"' : ''} autocomplete="off"></label>`).join('')}</div>
      <p id="lerr" class="err" role="alert"></p><div class="row"><button class="btn">${icon('save')} Save links</button></div></form>`;
    body.querySelector('#lf').addEventListener('submit', async (e) => {
      e.preventDefault(); const err = body.querySelector('#lerr'), socials = {};
      for (const [k, l] of SOCIALS) {
        const raw = body.querySelector('#so-' + k).value.trim(); if (!raw) continue;
        if (k === 'website') { if (!/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[A-Za-z0-9._~/?#=&%-]*)?$/.test(raw)) { err.textContent = 'Websites must start with https:// (for example https://mysite.com).'; return; } socials.website = raw; continue; }
        const h = handleOf(raw); if (!/^[A-Za-z0-9._-]{1,40}$/.test(h)) { err.textContent = `Check your ${l} username: letters, numbers, dots and underscores only.`; return; } socials[k] = h;
      }
      const e2 = await saveProfile({ socials }, 'Links saved'); err.textContent = e2 ? 'One of your links isn\'t valid. Use just the username.' : '';
    });
  } else if (section === 'appearance') {
    const seg = (key, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<button role="radio" aria-checked="${s[key] === v}" data-set="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    body.innerHTML = `<section class="panel stack"><h2>${icon('palette')} Appearance</h2><p class="muted">Pick a look. You can also switch with the theme button in the menu.</p>
      <div class="mode-cards" role="radiogroup" aria-label="Theme">${MODES.map(([k, l, i]) => { const t = THEMES[k]; return `<button class="mode-card" role="radio" aria-checked="${s.theme === k}" data-theme="${k}" style="--mbg:${t.bg};--mpanel:${t.panel};--mtext:${t.text};--macc:${t.accent}"><span class="mode-prev"><i></i><i></i><i></i></span><span class="mode-name">${icon(i)} ${l}</span></button>`; }).join('')}</div>
      <div class="grid-2"><div class="stack"><h3>Text size</h3>${seg('textSize', [['s', 'S'], ['m', 'M'], ['l', 'L'], ['xl', 'XL']])}</div><div class="stack"><h3>Art grid size</h3>${seg('galleryLayout', [['grid', 'Normal'], ['large', 'Large'], ['list', 'List']])}</div></div>
      <details class="advanced"><summary>More themes and colors</summary><div class="stack" style="margin-top:12px">
        <div class="themes" role="radiogroup" aria-label="More themes">${Object.entries(THEMES).filter(([k]) => !MODES.some((m) => m[0] === k)).map(([k, t]) => `<button class="theme-opt" role="radio" aria-checked="${s.theme === k}" data-theme="${k}"><div class="chips"><span style="background:${t.bg}"></span><span style="background:${t.panel}"></span><span style="background:${t.screen}"></span><span style="background:${t.accent}"></span></div>${t.name}</button>`).join('')}</div>
        <h3>Accent color</h3><div class="swatch-row">${ACCENTS.map((c) => `<button class="swatch" aria-label="Accent ${c}" data-accent="${c}" style="background:${c}"></button>`).join('')}<button class="btn ghost small" data-accent="">Theme default</button></div>
        <button class="btn ghost small" id="reset" style="align-self:flex-start">Reset look to defaults</button></div></details></section>`;
    body.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => saveSettings({ theme: b.dataset.theme, accent: null })));
    body.querySelectorAll('[data-accent]').forEach((b) => b.addEventListener('click', () => saveSettings({ accent: b.dataset.accent || null })));
    body.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => saveSettings({ [b.dataset.set]: b.dataset.v })));
    body.querySelector('#reset').addEventListener('click', () => saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark', notify: s.notify }));
  } else if (section === 'accessibility') {
    body.innerHTML = `<section class="panel stack"><h2>${icon('eye')} Accessibility</h2>
      ${toggle('hc', 'Higher contrast', s.highContrast, 'Stronger text and borders')}${toggle('rm', 'Reduce motion', s.reducedMotion, 'Turns off animations and the draw replay')}
      <p class="hint">Text size is in Appearance. Every screen works with a keyboard: Tab moves, Enter presses, and on Draw the arrow keys and Space paint.</p></section>`;
    body.querySelector('#hc').addEventListener('change', (e) => saveSettings({ highContrast: e.target.checked }));
    body.querySelector('#rm').addEventListener('change', (e) => saveSettings({ reducedMotion: e.target.checked }));
  } else if (section === 'privacy') {
    const { data: pv } = await sb.from('profile_private').select('is_adult').eq('user_id', p.id).maybeSingle();
    body.innerHTML = `<section class="panel stack"><h2>${icon('shield')} Privacy & account</h2>
      ${toggle('ssc', 'Show my sales history publicly', p.show_sales_chart, 'Visitors see your sales chart and total sales. Your earnings after fees are always private.')}
      <div class="kv"><span>Username</span><b>@${esc(p.username)}</b></div><div class="kv"><span>Email</span><b>${esc(state.user?.email || '')}</b></div>
      <div class="kv"><span>Age</span><b>${pv?.is_adult ? '18 or older' : 'Not confirmed as 18+: buying and selling are off'}</b></div>
      <div class="row"><button class="btn ghost" id="signout">${icon('out')} Sign out</button><a class="btn ghost" data-feedback href="#">${icon('bell')} Send feedback</a></div>
      <p class="hint">Need your account deleted? In this preview, ask the PIXL DROP team. A self-serve option comes before launch.</p></section>`;
    body.querySelector('#ssc').addEventListener('change', async (e) => { const err = await saveProfile({ show_sales_chart: e.target.checked }, e.target.checked ? 'Sales history is public' : 'Sales history is hidden'); if (err) toast(err); });
    body.querySelector('#signout').addEventListener('click', signOut);
  } else if (section === 'notifications') {
    const nt = s.notify || { follows: true, sales: true, crews: true, email: false };
    body.innerHTML = `<section class="panel stack"><h2>${icon('bell')} Notifications</h2><p class="simnote">Your choices are saved, but the preview doesn't send notifications yet.</p>
      ${toggle('nf', 'New followers', nt.follows)}${toggle('ns', 'Sales of my art', nt.sales)}${toggle('nc', 'Crew activity', nt.crews)}${toggle('ne', 'Also send emails', nt.email, 'Off by default')}</section>`;
    const upd = () => saveSettings({ notify: { follows: body.querySelector('#nf').checked, sales: body.querySelector('#ns').checked, crews: body.querySelector('#nc').checked, email: body.querySelector('#ne').checked } });
    body.querySelectorAll('input').forEach((i) => i.addEventListener('change', upd));
  } else if (section === 'subscription') {
    const pl = planOf(p.plan);
    body.innerHTML = `<section class="panel stack"><h2>${icon('card')} Subscription</h2>
      <div class="kv"><span>Your plan</span><b>${esc(pl.name)}</b></div><div class="kv"><span>Price</span><b>${esc(pl.price)} ${esc(pl.per)}</b></div><div class="kv"><span>Next payment</span><b>None (payments are off in the preview)</b></div>
      <div class="row"><a class="btn" href="#/plans">${icon('plans')} Compare plans</a><button class="btn ghost" id="manage">${icon('card')} Manage subscription</button></div></section>`;
    body.querySelector('#manage').addEventListener('click', manageSub);
  }
}

/* ───────── crews ───────── */
async function crews() {
  const me = state.profile;
  const [{ data: list, error }, mine] = await Promise.all([
    sb.from('guilds').select('id,name,description,color,created_at,founder:profiles!guilds_founder_id_fkey(username),guild_members(count)').order('created_at', { ascending: false }).limit(60),
    me ? sb.from('guild_members').select('guild_id').eq('user_id', me.id) : Promise.resolve({ data: [] })
  ]);
  const my = new Set((mine.data || []).map((m) => m.guild_id));
  view.innerHTML = `<div class="page-head"><h1>${icon('crews')} Crews</h1><p class="muted">Team up with other artists. A crew has its own page that shows everyone's art together. You can be in up to 3 crews.</p></div>
  <div class="feed-layout"><div class="feed-main"><div class="crew-grid">${error ? '<p class="err">Couldn\'t load crews.</p>' : (list || []).length ? list.map((c) => `
    <article class="crew-card" style="--cc:${okColor(c.color)}">
      <a class="crew-top" href="#/crew/${c.id}"><span class="crew-mark" aria-hidden="true"></span><span class="crew-name">${esc(c.name)}</span></a>
      <p class="muted crew-desc">${esc(c.description || 'No description yet.')}</p>
      <div class="row" style="justify-content:space-between"><span class="small muted">${c.guild_members?.[0]?.count ?? 0} members · by @${esc(c.founder?.username)}</span>
      ${me ? (my.has(c.id) ? `<a class="btn ghost small" href="#/crew/${c.id}">Joined ✓</a>` : `<button class="btn small" data-join="${c.id}">Join</button>`) : ''}</div>
    </article>`).join('') : '<div class="empty"><p class="muted">No crews yet. Start the first one.</p></div>'}</div></div>
  <aside class="feed-side">${me && me.plan !== 'guild' ? `<div class="panel stack sidecard"><h2>${icon('lock')} Start a crew</h2><p class="muted" style="margin:0">Starting your own crew needs the <b>Crew plan</b> ($29 a month). Joining crews is free.</p><a class="btn" href="#/plans">${icon('plans')} See the Crew plan</a></div>`
    : me ? `<form id="cf" class="panel stack sidecard" novalidate><h2>${icon('star')} Start a crew</h2>
      <label>Crew name<input id="cn" maxlength="30" placeholder="Night Pixels"></label>
      <label>What's it about?<input id="cd" maxlength="160" placeholder="Cozy night scenes, every week"></label>
      <fieldset><legend>Color</legend><div class="row tight">${ACCENTS.map((c, i) => `<button type="button" class="swatch" data-cc="${c}" aria-label="Crew color ${c}" aria-pressed="${i === 0}" style="background:${c}"></button>`).join('')}</div></fieldset>
      <p id="cerr" class="err" role="alert"></p><button class="btn">Create crew</button></form>`
    : '<div class="panel stack sidecard"><h2>Start a crew</h2><p class="muted">Sign in to create or join a crew.</p><a class="btn" href="#/auth">Sign in</a></div>'}
    <div class="panel stack sidecard"><h2>How crews work</h2><ul class="plain"><li>Joining is free: up to 3 crews.</li><li>Starting a crew needs the Crew plan.</li><li>Up to 50 members each.</li><li>Shared sales splits come later.</li></ul></div></aside></div>`;
  let color = ACCENTS[0];
  view.querySelectorAll('[data-cc]').forEach((b) => b.addEventListener('click', () => { color = b.dataset.cc; view.querySelectorAll('[data-cc]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  view.querySelectorAll('[data-join]').forEach((b) => b.addEventListener('click', async () => { const r = await sb.rpc('join_crew', { p_crew: b.dataset.join }); if (r.error) { toast(friendly(r.error)); return; } toast('Joined the crew'); location.hash = '#/crew/' + b.dataset.join; }));
  view.querySelector('#cf')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const err = view.querySelector('#cerr'), n = view.querySelector('#cn').value.trim();
    if (!/^[A-Za-z0-9 _-]{3,30}$/.test(n)) { err.textContent = ERR.invalid_crew_name; return; }
    const r = await sb.rpc('create_crew', { p_name: n, p_description: view.querySelector('#cd').value.trim(), p_color: color });
    if (r.error) { err.textContent = friendly(r.error); return; }
    toast('Crew created'); location.hash = '#/crew/' + r.data.id;
  });
}
async function crew(id) {
  const { data: c } = await sb.from('guilds').select('id,name,description,color,founder_id').eq('id', id).maybeSingle();
  if (!c) { view.innerHTML = '<div class="empty"><h1>Crew not found</h1><p><a href="#/crews">See all crews</a></p></div>'; return; }
  const { data: members } = await sb.from('guild_members').select('user_id,joined_at,user:profiles(username,display_name)').eq('guild_id', id).order('joined_at');
  const ids = (members || []).map((m) => m.user_id), inCrew = state.profile && ids.includes(state.profile.id);
  const { data: arts } = ids.length ? await sb.from('artworks').select(ART_COLS).in('creator_id', ids).neq('status', 'removed').order('minted_at', { ascending: false }).limit(48) : { data: [] };
  const cc = okColor(c.color);
  view.innerHTML = `<p><a href="#/crews">← All crews</a></p>
    <div class="crew-hero" style="--cc:${cc}"><span class="crew-mark big" aria-hidden="true"></span><div class="stack" style="gap:4px;flex:1"><h1>${esc(c.name)}</h1><p class="muted" style="margin:0">${esc(c.description || '')}</p></div>
      ${state.profile ? (inCrew ? '<button class="btn ghost small" id="leave">Leave crew</button>' : '<button class="btn small" id="join">Join crew</button>') : '<a class="btn small" href="#/auth">Sign in to join</a>'}</div>
    <div class="feed-layout"><div class="feed-main"><h2>Crew art</h2>${(arts || []).length ? `<div class="gallery">${arts.map(card).join('')}</div>` : '<div class="empty"><p class="muted">No art from this crew yet.</p></div>'}</div>
    <aside class="feed-side"><div class="panel stack sidecard"><h2>${icon('crews')} Members (${ids.length})</h2>${(members || []).map((m) => `<div class="who-row"><a href="#/u/${esc(m.user?.username)}">@${esc(m.user?.username)}</a>${m.user_id === c.founder_id ? '<span class="tag">Founder</span>' : ''}</div>`).join('')}</div></aside></div>`;
  paint();
  view.querySelector('#join')?.addEventListener('click', async () => { const r = await sb.rpc('join_crew', { p_crew: id }); if (r.error) { toast(friendly(r.error)); return; } toast('Joined'); crew(id); });
  view.querySelector('#leave')?.addEventListener('click', async () => { if (!confirm('Leave this crew?')) return; const r = await sb.rpc('leave_crew', { p_crew: id }); if (r.error) { toast(friendly(r.error)); return; } toast('You left the crew'); location.hash = '#/crews'; });
}

/* ───────── plans ───────── */
const PLANS = [
  { id: 'free', name: 'Free', price: '$0', per: 'forever', tagline: 'Draw, post and follow artists.', db: ['free'], art: 0 },
  { id: 'creator', name: 'Creator', price: '$12', per: 'a month', tagline: 'For artists who post and sell often.', db: ['plus', 'pro'], art: 3, hot: true },
  { id: 'guild', name: 'Crew', price: '$29', per: 'a month', tagline: 'Start and lead your own crew.', db: ['guild'], art: 5 }
];
const planOf = (dbPlan) => PLANS.find((x) => x.db.includes(dbPlan)) || PLANS[0];
const COMPARE = [['Draw and save drafts', 'Unlimited', 'Unlimited', 'Unlimited'], ['Posts per week', '3', '10', '14'], ['Posts per day', 'Up to 2', 'Up to 2', 'Up to 2'],
  ['Follow artists and join crews', 'Yes', 'Yes', 'Yes'], ['Start your own crew', '—', '—', 'Yes (up to 2)'], ['Sell your art (simulated)', '10% fee', '5% fee', '5% fee'],
  ['Profile banner, colors and links', 'Yes', 'Yes', 'Yes'], ['Creator badge', '—', 'Yes', 'Yes'], ['Crew page, banner and up to 50 members', '—', '—', 'Yes'], ['Split sales between crew members', '—', '—', 'Coming later']];
function manageSub() {
  const pl = planOf(state.profile?.plan);
  modal(`<div class="dlg-head"><h2 id="dlg-title">${icon('card')} Manage subscription</h2><button class="iconbtn" data-close aria-label="Close">${icon('close')}</button></div>
    <p class="simnote">Demo only. Payments aren't turned on, so there's nothing to change or cancel yet.</p>
    <div class="kv"><span>Current plan</span><b>${esc(pl.name)}</b></div><div class="kv"><span>Payment method</span><b>None</b></div><div class="kv"><span>Billing history</span><b>No payments</b></div>
    <div class="row" style="margin-top:14px"><button class="btn ghost" disabled>Cancel subscription</button><button class="btn" data-close>Close</button></div>`);
}
async function plans() {
  const me = state.profile;
  const { data: want } = me ? await sb.from('plan_interest').select('plan').maybeSingle() : { data: null };
  const cur = planOf(me?.plan).id;
  view.innerHTML = `<div class="page-head center"><h1>${icon('plans')} Plans</h1><p class="lead muted">Drawing and following are free. Paid plans let you post more, keep more when you sell, and start your own crew.</p></div>
    <p class="simnote narrow">Demo: payments aren't turned on and these test prices may change. Nothing is charged.</p>
    <div class="plan-grid">${PLANS.map((pl, i) => `<article class="plan ${pl.hot ? 'hot' : ''} ${cur === pl.id ? 'current' : ''}">
      ${pl.hot ? '<span class="ribbon">Featured</span>' : ''}
      <div class="plan-art" aria-hidden="true">${spriteArt(pl.art)}</div>
      <h2>${esc(pl.name)}</h2><p class="muted">${esc(pl.tagline)}</p>
      <p class="plan-price"><b>${pl.price}</b> <span class="muted">${pl.per}</span></p>
      <ul class="perks">${COMPARE.filter((r) => r[i + 1] !== '—' && r[i + 1] !== 'Coming later').slice(1, 7).map((r) => `<li>${icon('check')}<span>${esc(r[0])}${/\d|%/.test(r[i + 1]) ? `: <b>${esc(r[i + 1])}</b>` : ''}</span></li>`).join('')}</ul>
      ${cur === pl.id ? `<button class="btn ghost" id="manage-${pl.id}">${icon('card')} Your plan · Manage</button>`
        : !me ? `<a class="btn ${pl.id === 'free' ? 'ghost' : ''}" href="#/auth">Sign up to choose</a>`
        : `<button class="btn ${pl.id === 'free' ? 'ghost' : pl.hot ? 'cta' : ''}" data-upgrade="${pl.id}">${pl.id === 'free' ? 'Switch to Free' : `${icon('star')} Get ${esc(pl.name)}`}</button>`}
      ${want?.plan === pl.id && cur !== pl.id ? '<p class="hint center">✓ You told us you\'d want this</p>' : ''}
    </article>`).join('')}</div>
    <section class="panel compare"><h2>${icon('search')} Compare</h2><div class="tablewrap"><table><thead><tr><th>Feature</th><th>Free</th><th>Creator</th><th>Crew</th></tr></thead>
      <tbody>${COMPARE.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td><b>${esc(r[2])}</b></td><td><b>${esc(r[3])}</b></td></tr>`).join('')}<tr><td>Price</td><td>$0</td><td><b>$12 a month</b></td><td><b>$29 a month</b></td></tr></tbody></table></div></section>
    <p class="hint center">Test prices. Under 18? You can use every free feature; buying, selling and paid plans are for adults.</p>`;
  view.querySelectorAll('[id^="manage-"]').forEach((b) => b.addEventListener('click', manageSub));
  view.querySelectorAll('[data-upgrade]').forEach((b) => b.addEventListener('click', () => {
    const pl = PLANS.find((x) => x.id === b.dataset.upgrade);
    modal(`<div class="dlg-head"><h2 id="dlg-title">${icon('star')} ${pl.id === 'free' ? 'Switch to Free' : 'Upgrade to ' + esc(pl.name)}</h2><button class="iconbtn" data-close aria-label="Close">${icon('close')}</button></div>
      <p>Payments aren't turned on in this preview, so you can't ${pl.id === 'free' ? 'switch' : 'upgrade'} yet and nothing will be charged.</p>
      <p class="muted">Would you want ${esc(pl.name)} at <b>${pl.price} ${pl.per}</b>? Telling us helps decide what to build.</p>
      <div class="row" style="margin-top:14px"><button class="btn" id="want">${icon('heart')} Yes, I'd want this</button><button class="btn ghost" data-close>Not now</button></div>`);
    dlg.querySelector('#want').addEventListener('click', async () => { const r = await sb.rpc('set_plan_interest', { p_plan: pl.id }); dlg.close(); if (r.error) { toast(friendly(r.error)); return; } toast('Thanks! We saved your answer. Nothing was charged.'); plans(); });
  }));
}

/* ───────── router ───────── */
async function route() {
  const [, page, arg, sub] = location.hash.split('/');
  const uname = decodeURIComponent(arg || '');
  const section = { draw: 'draw', studio: 'draw', discover: 'discover', crews: 'crews', crew: 'crews', plans: 'plans', me: 'me', earnings: 'me', settings: 'settings',
    u: state.profile && uname === state.profile.username ? 'me' : 'discover' }[page] || 'feed';
  document.querySelectorAll('.mainnav [data-sec]').forEach((a) => { if (a.dataset.sec === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.getElementById('more').classList.toggle('active', ['crews', 'plans', 'settings'].includes(section));
  if (dlg.open) dlg.close();
  clearInterval(piece.t);
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
  try {
    if (page === 'auth') auth();
    else if (page === 'username') chooseUsername();
    else if (page === 'draw' || page === 'studio') await studio();
    else if (page === 'discover') await discover();
    else if (page === 'piece') await piece(arg);
    else if (page === 'crews') await crews();
    else if (page === 'crew') await crew(arg);
    else if (page === 'plans') await plans();
    else if (page === 'u' && (sub === 'followers' || sub === 'following')) await followList(uname, sub);
    else if (page === 'u') await profile(uname, ['owned', 'sold'].includes(sub) ? sub : 'created');
    else if (page === 'me') { if (!needProfile()) await profile(state.profile.username); }
    else if (page === 'earnings') await earnings();
    else if (page === 'settings') await settings(arg);
    else await feed();
  } catch (e) { console.error(e); view.innerHTML = empty('Something went wrong loading this page. Please reload.', 7); }
  view.focus({ preventScroll: true }); scrollTo(0, 0);
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') loadSession(); });
await loadSession();
addEventListener('hashchange', route);
route();
showTesterNotice();
