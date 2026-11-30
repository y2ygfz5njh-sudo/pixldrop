(function () {
  const cfg = window.PIXL_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- Countdown ---------- */
  const launch = new Date(cfg.launchDate).getTime();
  const cd = { d: $('cd-d'), h: $('cd-h'), m: $('cd-m'), s: $('cd-s') };
  function tick() {
    const left = Math.max(0, launch - Date.now());
    cd.d.textContent = pad(Math.floor(left / 86400000));
    cd.h.textContent = pad(Math.floor(left / 3600000) % 24);
    cd.m.textContent = pad(Math.floor(left / 60000) % 60);
    cd.s.textContent = pad(Math.floor(left / 1000) % 60);
  }
  if (!isNaN(launch)) { tick(); setInterval(tick, 1000); }

  /* ---------- Pixel art ---------- */
  function drawSprite(canvas, art, bg) {
    const ctx = canvas.getContext('2d');
    canvas.width = 12; canvas.height = 12;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 12, 12);
    art.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        ctx.fillStyle = window.PIXL_PALETTE[ch];
        ctx.fillRect(x, y, 1, 1);
      });
    });
  }

  /* ---------- Daily reveals ---------- */
  const reveals = $('reveals');
  const start = new Date(cfg.revealsStart).getTime();
  const daysIn = isNaN(start) ? 0 : Math.floor((Date.now() - start) / 86400000);
  const unlocked = Math.max(1, Math.min(window.PIXL_SPRITES.length, daysIn + 1));
  window.PIXL_SPRITES.forEach((s, i) => {
    const box = document.createElement('figure');
    box.className = 'reveal' + (i === unlocked - 1 ? ' new' : '');
    box.style.margin = '0';
    const c = document.createElement('canvas');
    box.appendChild(c);
    if (i < unlocked) {
      drawSprite(c, s.art, '#C9DDA2');
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', 'Revealed piece: ' + s.name);
    } else {
      drawSprite(c, ['............'], '#C9DDA2');
      const lock = document.createElement('div');
      lock.className = 'locked';
      lock.innerHTML = '<b>?</b><small>DAY ' + (i + 1) + '</small>';
      lock.setAttribute('aria-label', 'Locked until day ' + (i + 1));
      box.appendChild(lock);
    }
    reveals.appendChild(box);
  });

  /* ---------- Waitlist ---------- */
  const form = $('waitlist');
  const contact = $('contact');
  const username = $('username');
  const errorEl = $('form-error');

  function showError(msg, field) {
    errorEl.textContent = msg;
    errorEl.hidden = false;
    [contact, username].forEach((f) => f.removeAttribute('aria-invalid'));
    if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
  }
  [contact, username].forEach((f) => f.addEventListener('input', () => {
    errorEl.hidden = true;
    f.removeAttribute('aria-invalid');
  }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = contact.value.trim();
    const handle = username.value.trim().replace(/^@/, '');
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    const isPhone = /^\+?[0-9 ()-]{7,}$/.test(value);
    if (!isEmail && !isPhone) return showError('Enter an email or phone number so we can tell you when it opens.', contact);
    if (handle && !/^[a-zA-Z0-9_]{3,20}$/.test(handle)) return showError('Usernames are 3–20 letters, numbers or underscores.', username);

    const key = cfg.supabasePublishableKey || '';
    if (/^sb_secret_|service_role/.test(key)) { console.error('Refusing to use a secret key in the browser.'); return showError('Sign-ups are temporarily unavailable.'); }
    const live = Boolean(cfg.supabaseUrl && key);
    if (!live) {
      return showError('Preview mode: the waitlist isn\'t connected to our database yet, so nothing was saved. Check back soon.');
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Saving…';
    const reset = () => { button.disabled = false; button.textContent = 'Get early access'; };
    try {
      const res = await fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/join_waitlist', {
        method: 'POST',
        // Publishable keys go in the apikey header only (they are not JWTs).
        headers: { 'Content-Type': 'application/json', apikey: key },
        body: JSON.stringify({ p_contact: value, p_username: handle || null, p_ref: new URLSearchParams(location.search).get('ref') || null })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        reset();
        const msg = String(body.message || '');
        if (msg.includes('username_taken')) return showError('That username is already taken. Try another.', username);
        if (msg.includes('invalid_username')) return showError('Usernames are 3–20 letters, numbers or underscores.', username);
        if (msg.includes('invalid_contact')) return showError('Enter an email or phone number so we can tell you when it opens.', contact);
        return showError("Couldn't save that. Please try again in a minute.");
      }
    } catch (err) {
      reset();
      return showError("Couldn't save that. Check your connection and try again.");
    }
    form.hidden = true;
    $('joined-msg').textContent = handle ? '@' + handle + ' is reserved for you until launch day.' : "We'll message you the moment the doors open.";
    $('joined').hidden = false;
    $('share').dataset.handle = handle;
  });

  $('share').addEventListener('click', async (e) => {
    const handle = e.currentTarget.dataset.handle;
    const link = location.origin + location.pathname + (handle ? '?ref=' + encodeURIComponent(handle) : '');
    try {
      await navigator.clipboard.writeText(link);
      e.currentTarget.textContent = 'Link copied';
    } catch {
      e.currentTarget.textContent = link;
    }
  });

  /* ---------- Social links ---------- */
  document.querySelectorAll('[data-social]').forEach((a) => {
    const url = (cfg.socials || {})[a.dataset.social];
    if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
    else { a.setAttribute('aria-disabled', 'true'); a.title = 'Coming soon'; }
  });

  /* ---------- Falling pixel rain ("the drop") ---------- */
  const rain = $('rain');
  if (rain && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ctx = rain.getContext('2d');
    const colors = ['#B6F35C', '#4FD1B5', '#FF6F9F', '#A78BFA', '#FF9A4D'];
    let drops = [];
    function resize() {
      rain.width = innerWidth; rain.height = innerHeight;
      drops = Array.from({ length: Math.round(innerWidth / 40) }, () => newDrop(true));
    }
    function newDrop(anywhere) {
      return {
        x: Math.floor(Math.random() * innerWidth / 8) * 8,
        y: anywhere ? Math.random() * innerHeight : -8,
        v: 0.6 + Math.random() * 1.4,
        c: colors[Math.floor(Math.random() * colors.length)]
      };
    }
    function frame() {
      ctx.clearRect(0, 0, rain.width, rain.height);
      drops.forEach((d, i) => {
        d.y += d.v;
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = d.c;
        ctx.fillRect(d.x, Math.floor(d.y / 8) * 8, 6, 6);
        if (d.y > innerHeight) drops[i] = newDrop(false);
      });
      requestAnimationFrame(frame);
    }
    addEventListener('resize', resize);
    resize();
    frame();
  }
})();
