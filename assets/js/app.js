/* ==========================================================================
   INVENTRA — site behaviour + content renderer (vanilla JS, no dependencies)
   Content lives in /content/*.json and is edited from /admin.
   ========================================================================== */
(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  root.classList.remove('no-js');

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => /^(https?:|mailto:|[\w./#?=-]+$)/.test(u) ? `<a href="${u}">${t}</a>` : t);
  const getJSON = (p) => fetch(p, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(p); return r.json(); });
  const fmtDate = (d) => { try { return new Date(d).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }); } catch (e) { return d; } };

  /* ---------------- Addresses + prebuilt pages ----------------
     tools/build.sh writes a real page for each case study and article (good for search engines)
     and lists them here. Anything added later in /admin still opens through project.html / post.html. */
  const SITE = 'https://inventradas.github.io/';
  const OWN_PAGE = new Set([/*PAGES*/'syringe-packing-line', 'rehabilitation-device', 'tube-winding-retrofit', 'modify-imported-machine-without-documentation', 'visual-inspection-by-eye-or-ai', 'future-of-industrial-automation-2026', 'production-ready-esp32-firmware', 'reliable-iiot-sensor-networks'/*END*/]);
  const ownSlug = document.body.dataset.slug || '';
  const slugNow = () => ownSlug || new URLSearchParams(location.search).get('slug');
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  // fill a block, but leave it alone when the prebuilt copy in the page is already up to date
  const put = (host, html) => { const v = hash(html); if (host.dataset.v !== v) { host.innerHTML = html; host.dataset.v = v; } };
  if (/\/(project|post)\.html$/.test(location.pathname) && OWN_PAGE.has(slugNow())) { location.replace(slugNow() + '.html' + location.hash); return; }

  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12 5 5L20 7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICONS = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/><rect x="10" y="10" width="4" height="4" rx="1"/>',
    broadcast: '<path d="M14 4l6 6-9.5 9.5H4.5v-6z"/><path d="m12 6 6 6"/>',
    sliders: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 9h4M7 12h7"/>',
    eye: '<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M6.5 12s2-3.6 5.5-3.6 5.5 3.6 5.5 3.6-2 3.6-5.5 3.6S6.5 12 6.5 12z"/><circle cx="12" cy="12" r="1.6"/>',
    cube: '<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
    shield: '<path d="M12 2 3 7v6c0 5 3.8 8 9 9 5.2-1 9-4 9-9V7z"/><path d="m9 12 2 2 4-4"/>'
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ICONS.gear}</svg>`;
  const chip = (t) => `<span class="chip">${esc(t)}</span>`;

  /* ---------------- Locked videos ----------------
     Video files are stored locked (.vid) and unlocked piece by piece by sw.js while they play.
     If that worker is not available (some private windows), the page unlocks the whole file itself. */
  const isLocked = (u) => /\.vid$/i.test(u || '');
  const NOSAVE = 'controlslist="nodownload noremoteplayback" disableremoteplayback x-webkit-airplay="deny"';
  const worker = navigator.serviceWorker;
  let workerReady = null;
  const startWorker = () => workerReady || (workerReady = (async () => {
    if (!worker) return false;
    try {
      const change = new Promise(ok => worker.addEventListener('controllerchange', () => ok(true), { once: true }));
      await worker.register('sw.js');
      if (worker.controller) return true;
      const late = new Promise(ok => setTimeout(() => ok(false), 4000));
      worker.ready.then(r => r.active.postMessage('claim'));
      return await Promise.race([change, late]);
    } catch (e) { return false; }
  })());
  const unlocked = new Map();
  const unlockWhole = (u, step) => {
    if (!unlocked.has(u)) unlocked.set(u, (async () => {
      if (!window.VidLock) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'assets/js/vid-core.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u);
      const total = +r.headers.get('content-length'), rd = r.body.getReader(), got = []; let n = 0;
      for (let p; !(p = await rd.read()).done;) { got.push(p.value); n += p.value.length; if (step && total) step(Math.min(99, Math.round(n / total * 100))); }
      return URL.createObjectURL(new Blob([await window.VidLock.crypt(u, 0, await new Blob(got).arrayBuffer())], { type: window.VidLock.type(u.replace(/\.vid$/i, '')) }));
    })().catch(e => { unlocked.delete(u); throw e; }));
    return unlocked.get(u);
  };
  // play and pause that also work while the address is still being prepared
  const playVid = (v) => { v._want = true; return Promise.resolve(v._wait).then(() => v._want ? v.play() : undefined); };
  const pauseVid = (v) => { v._want = false; v.pause(); };
  // a closed film must stop downloading, or it slows down the next one
  const dropVid = (v) => { v._want = false; v.pause(); v.removeAttribute('src'); v.load(); };
  // start once 4 seconds are ready, instead of waiting for the browser's much larger reserve
  const startSoon = (v) => {
    const go = () => { if (v.isConnected && v.paused && !v._pressed && (v.readyState === 4 || (v.buffered.length && v.buffered.end(0) >= 4))) v.play().catch(() => {}); };
    v.addEventListener('progress', go); v.addEventListener('canplay', go);
  };
  const setVid = (v, u) => {
    v._has = true;
    if (!isLocked(u)) { v.src = u; return; }
    const stream = () => { v.src = 'play/' + u.replace(/^.*?assets\/video\//, '').replace(/\.vid$/i, '') + (v.controls ? '?film' : ''); }; // ?film: sw.js loads these before background clips
    const whole = () => {
      let note = null;
      if (v.controls && v.parentNode) { note = document.createElement('span'); note.className = 'vid-load'; note.textContent = 'Loading the film…'; v.parentNode.appendChild(note); }
      return unlockWhole(u, (p) => { if (note) note.textContent = `Loading the film… ${p}%`; }).then(b => { if (v.isConnected) v.src = b; }).finally(() => { if (note) note.remove(); });
    };
    // connection dropped: try once more from the same moment, then unlock the whole file instead
    let tries = 0;
    v.addEventListener('error', () => {
      if (++tries > 2 || !v.isConnected) return;
      const again = v._want || v.autoplay || v._pressed, at = v.currentTime;
      v._wait = tries === 1 ? new Promise(ok => setTimeout(ok, 700)).then(() => { if (v.isConnected) stream(); }) : whole();
      v._wait.then(() => { if (at > 1) v.currentTime = at; if (again) return v.play(); }).catch(() => {});
    });
    v.addEventListener('play', () => { v._pressed = true; }, { once: true });
    if (worker && worker.controller) { stream(); return; }
    v._wait = startWorker().then(ok => {
      if (!v.isConnected) return;
      if (ok) return stream();
      if (!v.controls || v.autoplay) return whole();
      // long film on a case page: fetch it only when asked for
      v.controls = false;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'playbtn'; b.innerHTML = '<i></i>Play the film';
      b.addEventListener('click', () => { b.disabled = true; b.lastChild.textContent = 'Loading…'; whole().then(() => { b.remove(); v.controls = true; return v.play(); }).catch(() => { b.disabled = false; b.lastChild.textContent = 'Try again'; }); });
      v.parentNode.appendChild(b);
    });
    v._wait.catch(() => {});
  };
  document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('video')) e.preventDefault(); });
  if ($('[data-src$=".vid"], [data-video$=".vid"], [data-loop$=".vid"], [data-vid]')) startWorker();

  /* ---------------- Theme ---------------- */
  const setTheme = (t) => {
    root.dataset.theme = t;
    try { localStorage.setItem('inventra-theme', t); } catch (e) {}
    const m = $('meta[name="theme-color"]'); if (m) m.content = t === 'light' ? '#f6f7f9' : '#07090d';
    $$('.theme-toggle').forEach(b => b.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme'));
  };
  setTheme(root.dataset.theme || 'dark');
  $$('.theme-toggle').forEach(b => b.addEventListener('click', () => setTheme(root.dataset.theme === 'light' ? 'dark' : 'light')));

  /* ---------------- Header / nav ---------------- */
  const header = $('.site-header');
  const progress = $('.scroll-progress');
  const toTop = $('.to-top');
  const onScroll = () => {
    const y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 12);
    if (progress) { const h = document.documentElement.scrollHeight - innerHeight; progress.style.width = (h > 0 ? y / h * 100 : 0) + '%'; }
    if (toTop) toTop.classList.toggle('show', y > 900);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  if (toTop) toTop.addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));

  const toggle = $('.nav-toggle'), menu = $('.mobile-menu');
  if (toggle && menu) {
    const close = () => { toggle.classList.remove('open'); menu.classList.remove('open'); document.body.style.overflow = ''; toggle.setAttribute('aria-expanded', 'false'); };
    toggle.addEventListener('click', () => {
      const open = !menu.classList.contains('open');
      toggle.classList.toggle('open', open); menu.classList.toggle('open', open);
      document.body.style.overflow = open ? 'hidden' : ''; toggle.setAttribute('aria-expanded', String(open));
    });
    $$('a', menu).forEach(a => a.addEventListener('click', close));
    addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  }
  const page = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  const section = document.body.dataset.section || { project: 'projects', post: 'blog' }[page] || page;
  $$('.nav-links a, .mobile-menu a').forEach(a => {
    const h = (a.getAttribute('href') || '').replace(/\.html$/, '');
    if (h === section) a.classList.add('active');
  });
  const yr = $('[data-year]'); if (yr) yr.textContent = new Date().getFullYear();

  /* ---------------- Reveal + counters ---------------- */
  const io = ('IntersectionObserver' in window) ? new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }) : null;
  const reveal = (ctx = document) => $$('[data-reveal]:not(.in)', ctx)
    .filter(el => !el.closest('.hero, .page-hero, .cs-hero'))
    .forEach(el => io ? io.observe(el) : el.classList.add('in'));

  const counters = (ctx = document) => {
    $$('.statnum', ctx).forEach(el => {
      const raw = String(el.dataset.to || ''); const end = parseFloat(raw);
      if (reduce || isNaN(end) || !/^[\d.]+$/.test(raw)) { el.textContent = raw; return; }
      const dec = (raw.split('.')[1] || '').length;
      const run = () => { let t0; const tick = (t) => { t0 = t0 || t; const p = Math.min((t - t0) / 1600, 1); el.textContent = (end * (1 - Math.pow(1 - p, 3))).toFixed(dec); if (p < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
      if (!io) return run();
      const o = new IntersectionObserver(es => { if (es[0].isIntersecting) { run(); o.disconnect(); } }, { threshold: .6 }); o.observe(el);
    });
  };

  /* ---------------- Accordion ---------------- */
  const accordion = (ctx = document) => $$('.acc-head', ctx).forEach(h => {
    if (h.dataset.bound) return; h.dataset.bound = 1;
    h.addEventListener('click', () => {
      const item = h.closest('.acc-item'), body = $('.acc-body', item);
      const open = item.classList.toggle('open'); h.setAttribute('aria-expanded', String(open));
      body.style.maxHeight = open ? body.scrollHeight + 'px' : '0px';
    });
  });

  /* ---------------- Filters ---------------- */
  const filters = (gridSel) => {
    const grid = $(gridSel), group = $(`[data-filter-target="${gridSel}"]`);
    if (!grid || !group) return;
    const present = new Set($$('[data-cat]', grid).map(c => c.dataset.cat));
    $$('.filter', group).forEach(b => { if (b.dataset.f !== 'all' && !present.has(b.dataset.f)) b.classList.add('hidden'); });
    $$('.filter', group).forEach(b => b.addEventListener('click', () => {
      $$('.filter', group).forEach(x => x.classList.toggle('active', x === b));
      $$('[data-cat]', grid).forEach(c => c.classList.toggle('hidden', !(b.dataset.f === 'all' || c.dataset.cat === b.dataset.f)));
    }));
  };

  /* ---------------- Lightbox (images + video) ---------------- */
  const videoSrc = (u) => {
    const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|v\/))([\w-]{6,})/);
    if (yt) return { iframe: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0` };
    const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vm) return { iframe: `https://player.vimeo.com/video/${vm[1]}?autoplay=1` };
    return { video: u };
  };
  let lb;
  const lightbox = (html, isImg, cap, portrait) => {
    if (!lb) {
      lb = document.createElement('div'); lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
      lb.innerHTML = '<div class="lb-inner"><button class="lb-close" aria-label="Close">✕</button><div class="lb-frame"></div><div class="lb-cap"></div></div>';
      document.body.appendChild(lb);
      const close = () => { lb.classList.remove('open'); const old = $('.lb-frame video', lb); $('.lb-frame', lb).innerHTML = ''; if (old) dropVid(old); document.body.style.overflow = ''; $$('video[data-inview="1"]').forEach(v => playVid(v).catch(() => {})); };
      lb.addEventListener('click', e => { if (e.target === lb || e.target.closest('.lb-close')) close(); });
      addEventListener('keydown', e => { if (e.key === 'Escape' && lb.classList.contains('open')) close(); });
    }
    const f = $('.lb-frame', lb); f.className = 'lb-frame' + (isImg ? ' img' : '') + (portrait ? ' portrait' : ''); f.innerHTML = html;
    $$('video.film-loop, .case-media video, .cs-media video').forEach(pauseVid); const film = $('video[data-vid]', f); if (film) { setVid(film, film.dataset.vid); startSoon(film); }
    $('.lb-cap', lb).textContent = cap || '';
    lb.classList.add('open'); document.body.style.overflow = 'hidden'; $('.lb-close', lb).focus();
  };
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-video]');
    if (p && p.dataset.video) {
      e.preventDefault(); const v = videoSrc(p.dataset.video);
      lightbox(v.iframe ? `<iframe src="${v.iframe}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen title="Video"></iframe>` : `<video data-vid="${esc(v.video)}"${p.dataset.poster ? ` poster="${esc(p.dataset.poster)}"` : ''} controls autoplay playsinline ${NOSAVE}></video>`, false, p.dataset.caption, !!p.dataset.portrait);
      return;
    }
    const g = e.target.closest('[data-zoom]');
    if (g) { e.preventDefault(); lightbox(`<img src="${esc(g.dataset.zoom)}" alt="${esc(g.dataset.caption || '')}">`, true, g.dataset.caption); }
  });

  /* ---------------- Typewriter ---------------- */
  const typewriter = (el, words) => {
    const out = $('.tw-text', el); if (!out || !words.length) return;
    if (reduce) { out.textContent = words[0]; return; }
    let wi = 0, ci = 0, del = false;
    const loop = () => {
      const w = words[wi]; out.textContent = w.slice(0, ci);
      if (!del && ci < w.length) { ci++; setTimeout(loop, 55); }
      else if (!del) { del = true; setTimeout(loop, 1900); }
      else if (ci > 0) { ci--; setTimeout(loop, 26); }
      else { del = false; wi = (wi + 1) % words.length; setTimeout(loop, 250); }
    };
    loop();
  };

  /* ---------------- Hero word loop: types and erases each word in turn ---------------- */
  const wordLoop = (el, words) => {
    const out = $('.w', el); if (!out || !words.length || el._loop) return; el._loop = true;
    if (reduce) { out.textContent = words[0]; return; }
    let wi = 0, ci = words[0].length, del = false;
    const tick = () => {
      const w = words[wi]; out.textContent = w.slice(0, ci);
      if (!del && ci < w.length) { el.classList.add('typing'); ci++; setTimeout(tick, 85); }
      else if (!del) { el.classList.remove('typing'); del = true; setTimeout(tick, 1900); }
      else if (ci > 0) { el.classList.add('typing'); ci--; setTimeout(tick, 42); }
      else { del = false; wi = (wi + 1) % words.length; setTimeout(tick, 260); }
    };
    setTimeout(tick, 1600);
  };
  const startWordLoop = (s) => {
    const r = $('#hero .rot'); if (!r) return;
    let w = []; try { w = JSON.parse(r.dataset.words || '[]'); } catch (e) { /* keep the default word */ }
    if (s && Array.isArray(s.hero_rotator) && s.hero_rotator.length) w = s.hero_rotator;
    wordLoop(r, w);
  };

  /* ---------------- Heartbeat line: size the glow to the path ---------------- */
  $$('.mission .ecg .run').forEach(p => { try { p.style.setProperty('--L', Math.round(p.getTotalLength())); } catch (e) { /* default length */ } });

  /* ---------------- Hero showcase slider ---------------- */
  const showcase = $('.showcase-plate');
  if (showcase) {
    const slides = $$('.showcase-slide', showcase), dots = $$('.showcase-dots button', showcase);
    const meta = $('.showcase-meta', showcase);
    let i = 0, timer;
    const go = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle('active', k === i));
      dots.forEach((d, k) => { d.classList.toggle('active', k === i); d.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      const s = slides[i];
      if (meta) { $('.c', meta).textContent = s.dataset.client || ''; $('.t', meta).textContent = s.dataset.title || ''; $('a', meta).href = s.dataset.href || 'projects.html'; }
    };
    const auto = () => { if (reduce) return; clearInterval(timer); timer = setInterval(() => go(i + 1), 5200); };
    dots.forEach((d, k) => d.addEventListener('click', () => { go(k); auto(); }));
    showcase.addEventListener('mouseenter', () => clearInterval(timer));
    showcase.addEventListener('mouseleave', auto);
    go(0); auto();
  }

  /* ---------------- Hero footage reel ---------------- */
  const reelSlides = $$('.hero .reel-slide'), reelTabs = $$('.hero .reel-tab');
  if (reelSlides.length) {
    const DUR = 8000;
    const canVideo = !reduce && innerWidth > 700 && !(navigator.connection && navigator.connection.saveData);
    let cur = -1, timer;
    const ensure = (s) => {
      let v = $('video', s);
      if (!v && canVideo && s.dataset.loop) {
        v = document.createElement('video');
        Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.addEventListener('playing', () => v.classList.add('on'));
        setVid(v, s.dataset.loop); s.appendChild(v);
      }
      return v;
    };
    const go = (n, user) => {
      n = (n + reelSlides.length) % reelSlides.length;
      if (n === cur) return;
      cur = n;
      reelSlides.forEach((s, k) => {
        s.classList.toggle('active', k === n);
        const v = k === n ? ensure(s) : $('video', s);
        if (!v) return;
        if (k === n) { try { v.currentTime = 0; } catch (e) {} playVid(v).catch(() => {}); } else setTimeout(() => { if (!s.classList.contains('active')) pauseVid(v); }, 1200);
      });
      reelTabs.forEach((t, k) => { t.classList.remove('active'); if (k === n) { void t.offsetWidth; t.classList.add('active'); } });
      clearTimeout(timer); if (!reduce) timer = setTimeout(() => go(cur + 1), DUR);
      // warm the next clip so the crossfade has frames ready
      const nx = reelSlides[(n + 1) % reelSlides.length]; setTimeout(() => ensure(nx), 1500);
    };
    reelTabs.forEach((t, k) => { t.addEventListener('mouseenter', () => go(k, true)); t.addEventListener('focus', () => go(k, true)); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else { const c = cur; cur = -1; go(c); } });
    go(0);
  }

  /* ---------------- Builders ---------------- */
  const media = (p, cls = '') => {
    const fit = p.image_fit === 'contain' ? ' class="contain"' : '';
    return p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)}"${fit} loading="lazy" decoding="async">` : `<div class="gen-cover">${icon(p.shape === 'chip' ? 'chip' : 'cube')}</div>`;
  };
  const playBtn = (p, label = 'Watch video', cls = '') => p.video ? `<button class="playbtn ${cls}" type="button" data-video="${esc(p.video)}" data-caption="${esc(p.video_caption || p.title)}"${p.video_poster ? ` data-poster="${esc(p.video_poster)}"` : ''}${p.video_portrait ? ' data-portrait="1"' : ''} aria-label="Play video: ${esc(p.title)}"><i></i>${label}${p.video_duration ? `<span class="dur">${esc(p.video_duration)}</span>` : ''}</button>` : '';
  /* muted preview loops: load when near the viewport, play only while visible */
  const loopIO = ('IntersectionObserver' in window) ? new IntersectionObserver(es => es.forEach(en => {
    const v = en.target;
    if (en.isIntersecting) {
      if (!v._has && v.dataset.src) setVid(v, v.dataset.src);
      v.dataset.inview = '1'; playVid(v).catch(() => {});
    } else { v.dataset.inview = '0'; pauseVid(v); }
  }), { rootMargin: '120px 0px', threshold: 0.2 }) : null;
  const loops = (ctx = document) => {
    $$('.footage video[data-vid]:not([data-bound])', ctx).forEach(v => { v.dataset.bound = 1; setVid(v, v.dataset.vid); });
    if (reduce || !loopIO || (navigator.connection && navigator.connection.saveData)) return;
    $$('video[data-src]:not([data-bound])', ctx).forEach(v => { v.dataset.bound = 1; v.muted = true; loopIO.observe(v); });
    // hover previews (pointer devices only)
    if (matchMedia('(hover: hover)').matches) $$('video[data-hover]:not([data-bound])', ctx).forEach(v => {
      v.dataset.bound = 1; v.muted = true;
      const host = v.closest('.case-media, .media') || v.parentElement;
      host.addEventListener('mouseenter', () => { if (!v._has) setVid(v, v.dataset.hover); playVid(v).then(() => v.classList.add('on')).catch(() => {}); });
      host.addEventListener('mouseleave', () => { v.classList.remove('on'); pauseVid(v); });
    });
  };
  /* cursor-following light on cards */
  const spotlight = (ctx = document) => {
    if (!matchMedia('(hover: hover)').matches) return;
    $$('.cap, .case, .pcard, .post, .ind, .engage, .film, .assure-item', ctx).forEach(el => {
      if (el.dataset.spot) return; el.dataset.spot = 1; el.classList.add('spot-fx');
      el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
    });
  };
  const loopVideo = (p, cls = '', hover = false) => p.video_loop ? `<video class="${cls}" muted loop playsinline preload="none" poster="${esc(p.video_poster || p.image || '')}" ${hover ? 'data-hover' : 'data-src'}="${esc(p.video_loop)}" aria-hidden="true"></video>` : '';
  const filmCard = (p, i) => `
    <article class="film${p.video_portrait ? ' portrait' : ''}" data-reveal="${(i % 3) + 1}">
      ${loopVideo(p, 'film-loop') || `<img src="${esc(p.video_poster || p.image || '')}" alt="" loading="lazy">`}
      <div class="film-shade" aria-hidden="true"></div>
      <span class="film-tag"><i></i>Real footage</span>
      <div class="film-info">
        <span class="film-k">${esc(p.client || p.badge || '')}</span>
        <h3>${esc(p.title)}</h3>
        ${p.video_caption ? `<p>${esc(p.video_caption)}</p>` : ''}
        <div class="film-actions">${playBtn(p, 'Watch with sound', 'static')}<a class="link-arrow" href="${caseUrl(p)}">Case study ${ARROW}</a></div>
      </div>
    </article>`;
  const metricsHtml = (list, n) => (list || []).slice(0, n).map(m => `<div class="metric"><div class="v">${esc(m.value)}</div><div class="l">${esc(m.label)}</div></div>`).join('');
  const caseUrl = (p) => OWN_PAGE.has(p.slug) ? p.slug + '.html' : p.slug ? `project.html?slug=${encodeURIComponent(p.slug)}` : 'projects.html';
  const postUrl = (p) => OWN_PAGE.has(p.slug) ? p.slug + '.html' : `post.html?slug=${encodeURIComponent(p.slug)}`;

  const caseRow = (p, i) => `
    <article class="case" data-reveal>
      <div class="case-media"><a class="cover-link" href="${caseUrl(p)}" aria-label="${esc(p.title)}">${media(p)}${p.video_portrait ? '' : loopVideo(p, 'hover-loop', true)}</a><span class="num">${String(i + 1).padStart(2, '0')} / ${esc(p.badge || '')}</span>${playBtn(p, 'Watch it run')}</div>
      <div class="case-body">
        <div class="case-top"><span class="case-client">Client · <b>${esc(p.client || '—')}</b></span>${p.status ? `<span class="status">${esc(p.status)}</span>` : ''}</div>
        <h3><a href="${caseUrl(p)}">${esc(p.title)}</a></h3>
        <p>${esc(p.description)}</p>
        <div class="metric-row">${metricsHtml(p.metrics, 3)}</div>
        <div class="case-foot"><div class="chip-row">${(p.tags || []).slice(0, 4).map(chip).join('')}</div><a class="link-arrow" href="${caseUrl(p)}">Read case study ${ARROW}</a></div>
      </div>
    </article>`;

  const projectCard = (p) => `
    <article class="pcard" data-cat="${esc(p.category)}" data-reveal>
      <div class="media"><a class="cover-link" href="${caseUrl(p)}" aria-label="${esc(p.title)}">${media(p)}</a>${playBtn(p, 'Video')}</div>
      <div class="body">
        <span class="badge">${esc(p.badge)}</span>
        <h3><a href="${caseUrl(p)}">${esc(p.title)}</a></h3>
        <p>${esc(p.description)}</p>
        <div class="chip-row">${(p.tags || []).slice(0, 4).map(chip).join('')}</div>
        <div class="foot"><span class="result">${esc(p.result || '')}</span><a class="link-arrow" href="${caseUrl(p)}" aria-label="Case study: ${esc(p.title)}">${ARROW}</a></div>
      </div>
    </article>`;

  const capCard = (s, i, full) => `
    <article class="cap${s.featured ? ' cap-feature' : ''}" data-reveal="${(i % 3) + 1}">
      ${s.featured ? '<span class="core-tag">Core skill</span>' : ''}
      <span class="n">${String(i + 1).padStart(2, '0')}</span>
      <div class="ico">${icon(s.icon)}</div>
      <h3>${esc(s.title)}</h3>
      <p>${esc(s.description)}</p>
      ${full ? `<ul>${(s.features || []).map(f => `<li>${CHECK}<span>${esc(f)}</span></li>`).join('')}</ul>` : ''}
    </article>`;

  const postCard = (p) => `
    <a href="${postUrl(p)}" class="post" data-cat="${esc((p.category || '').toLowerCase())}" data-reveal>
      <span class="badge">${esc(p.category)}</span>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.excerpt)}</p>
      <div class="meta"><span>${fmtDate(p.date)}</span><span>${esc(p.reading_time)}</span></div>
      <span class="link-arrow">Read ${ARROW}</span>
    </a>`;

  const postFeatured = (p) => `<a class="post featured" href="${postUrl(p)}" data-reveal><div style="display:flex;flex-direction:column;gap:1rem"><span class="badge">Featured · ${esc(p.category)}</span><h3>${esc(p.title)}</h3><p>${esc(p.excerpt)}</p><div class="meta"><span>${fmtDate(p.date)}</span><span>${esc(p.reading_time)}</span></div><span class="link-arrow">Read article ${ARROW}</span></div><div class="art" aria-hidden="true"><img src="assets/img/projects/syringe-packing-line/poster.jpg" alt="" style="width:100%;height:100%;object-fit:cover"></div></a>`;

  const faqItem = (f) => `<div class="acc-item"><button class="acc-head" aria-expanded="false">${esc(f.q)}<span class="ico" aria-hidden="true"></span></button><div class="acc-body"><p>${esc(f.a)}</p></div></div>`;

  const statBlock = (s) => `<div class="stat" data-reveal><div class="num"><span class="statnum" data-to="${esc(s.value)}">${esc(s.value)}</span><span class="grad-text">${esc(s.suffix || '')}</span></div><div class="lbl">${esc(s.label)}</div></div>`;

  /* tiny markdown → HTML (headings, lists, quotes, code, paragraphs) */
  const md = (src) => {
    const lines = (Array.isArray(src) ? src.join('\n') : String(src || '')).split('\n');
    let html = '', list = null, para = [], code = null;
    const flushP = () => { if (para.length) { html += `<p>${inline(para.join(' '))}</p>`; para = []; } };
    const flushL = () => { if (list) { html += `<${list.t}>${list.items.map(i => `<li>${inline(i)}</li>`).join('')}</${list.t}>`; list = null; } };
    for (const raw of lines) {
      const l = raw.replace(/\s+$/, '');
      if (code !== null) { if (/^```/.test(l)) { html += `<pre><code>${esc(code.join('\n'))}</code></pre>`; code = null; } else code.push(raw); continue; }
      if (/^```/.test(l)) { flushP(); flushL(); code = []; continue; }
      let m;
      if (!l.trim()) { flushP(); flushL(); continue; }
      if ((m = l.match(/^(#{2,4})\s+(.*)/))) { flushP(); flushL(); const n = m[1].length; html += `<h${n}>${inline(m[2])}</h${n}>`; continue; }
      if ((m = l.match(/^>\s?(.*)/))) { flushP(); flushL(); html += `<blockquote>${inline(m[1])}</blockquote>`; continue; }
      if ((m = l.match(/^[-*]\s+(.*)/))) { flushP(); if (!list || list.t !== 'ul') { flushL(); list = { t: 'ul', items: [] }; } list.items.push(m[1]); continue; }
      if ((m = l.match(/^\d+\.\s+(.*)/))) { flushP(); if (!list || list.t !== 'ol') { flushL(); list = { t: 'ol', items: [] }; } list.items.push(m[1]); continue; }
      flushL(); para.push(l.trim());
    }
    flushP(); flushL(); if (code) html += `<pre><code>${esc(code.join('\n'))}</code></pre>`;
    return html;
  };

  const setMeta = (title, desc, url) => {
    document.title = title;
    const set = (sel, attr, val) => { let el = $(sel); if (!el) { el = document.createElement('meta'); const [k, v] = attr; el.setAttribute(k, v); document.head.appendChild(el); } el.setAttribute('content', val); };
    if (desc) { set('meta[name="description"]', ['name', 'description'], desc); set('meta[property="og:description"]', ['property', 'og:description'], desc); }
    set('meta[property="og:title"]', ['property', 'og:title'], title);
    if (url) { let c = $('link[rel="canonical"]'); if (!c) { c = document.createElement('link'); c.rel = 'canonical'; document.head.appendChild(c); } c.href = url; }
  };

  /* ---------------- Case-study page ---------------- */
  const caseTitle = (p) => p.seo_title || `${p.title} | INVENTRA Solutions`;
  const caseDesc = (p) => p.seo_description || p.description || p.summary || '';
  const caseHtml = (items, slug) => {
    const idx = items.findIndex(p => p.slug === slug);
    const p = items[idx];
    if (!p) return '';
    const next = items[(idx + 1) % items.length];
    const sol = (p.solution || []).map((s, i) => `<li><span class="n">${String(i + 1).padStart(2, '0')}</span><span>${inline(s)}</span></li>`).join('');
    const gal = (p.gallery || []).filter(g => g && g.src).map(g => `<figure class="${g.wide ? 'wide' : ''}" data-zoom="${esc(g.src)}" data-caption="${esc(g.caption || '')}" tabindex="0" role="button" aria-label="Enlarge: ${esc(g.caption || 'image')}"><img src="${esc(g.src)}" alt="${esc(g.caption || p.title)}" loading="lazy" decoding="async">${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure>`).join('');
    const hmi = (p.hmi || []).filter(g => g && g.src).map(g => `<figure data-zoom="${esc(g.src)}" data-caption="${esc(g.caption || '')}" tabindex="0" role="button" aria-label="Enlarge: ${esc(g.caption || 'HMI screen')}"><img src="${esc(g.src)}" alt="${esc(g.caption || 'HMI screen')}" loading="lazy" decoding="async">${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure>`).join('');
    const isFile = (u) => /\.(mp4|webm|vid)(\?|$)/i.test(u || '');
    const footage = p.video ? (isFile(p.video)
      ? `<div class="footage${p.video_portrait ? ' portrait' : ''}"><video data-vid="${esc(p.video)}" poster="${esc(p.video_poster || p.image || '')}" controls preload="none" playsinline ${NOSAVE}></video>${p.video_caption ? `<p class="footage-cap"><span class="live-dot"></span>${esc(p.video_caption)}${p.video_duration ? ` · ${esc(p.video_duration)}` : ''}</p>` : ''}</div>`
      : `<div class="footage">${playBtn(p, 'Play the film', 'static')}</div>`) : '';
    const toc = [['challenge', 'The challenge'], ['solution', 'What we built'], footage ? ['footage', 'Footage'] : null, hmi ? ['hmi', 'Operator HMI'] : null, gal ? ['gallery', 'Gallery'] : null, ['stack', 'Technology']].filter(Boolean);
    let n = 0; const num = () => String(++n).padStart(2, '0');
    const heroMedia = p.video_loop && !p.video_portrait ? loopVideo(p) : media(p);
    return `
      <section class="cs-hero">
        <div class="container">
          <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span>/</span><a href="projects.html">Work</a><span>/</span><span>${esc(p.badge || '')}</span></nav>
          <div class="cs-head mt-2">
            <div>
              <span class="eyebrow">Case study · ${esc(p.badge || '')}</span>
              <h1 class="mt-2">${esc(p.title)}</h1>
              <p class="lead">${esc(p.summary || p.description)}</p>
            </div>
            <dl class="spec">
              <div><dt>Client</dt><dd>${esc(p.client || '—')}</dd></div>
              ${p.product ? `<div><dt>Product</dt><dd>${esc(p.product)}</dd></div>` : ''}
              ${p.location ? `<div><dt>Location</dt><dd>${esc(p.location)}</dd></div>` : ''}
              ${p.year ? `<div><dt>Year</dt><dd>${esc(p.year)}</dd></div>` : ''}
              ${p.status ? `<div><dt>Status</dt><dd><span class="status">${esc(p.status)}</span></dd></div>` : ''}
              <div><dt>Scope</dt><dd>${esc((p.tags || []).slice(0, 3).join(' · '))}</dd></div>
            </dl>
          </div>
          <div class="cs-media">${heroMedia}${playBtn(p, 'Watch the machine run')}</div>
          ${(p.metrics || []).length ? `<div class="cs-metrics">${metricsHtml(p.metrics, 4)}</div>` : ''}
        </div>
      </section>
      <section class="section">
        <div class="container cs-body">
          <nav class="cs-toc" aria-label="On this page">${toc.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</nav>
          <div>
            <div class="cs-block" id="challenge" data-reveal><span class="eyebrow">${num()} · Challenge</span><h2 class="mt-2">The challenge</h2><p>${inline(p.challenge || '')}</p></div>
            <div class="cs-block" id="solution" data-reveal><span class="eyebrow">${num()} · Solution</span><h2 class="mt-2">What we built</h2><ul class="sol-list">${sol}</ul></div>
            ${footage ? `<div class="cs-block" id="footage" data-reveal><span class="eyebrow">${num()} · Footage</span><h2 class="mt-2">See it running</h2>${footage}</div>` : ''}
            ${hmi ? `<div class="cs-block" id="hmi" data-reveal><span class="eyebrow">${num()} · Operator HMI</span><h2 class="mt-2">The screen the operators use</h2>${p.hmi_intro ? `<p>${inline(p.hmi_intro)}</p>` : ''}<div class="hmi-shots">${hmi}</div></div>` : ''}
            ${gal ? `<div class="cs-block" id="gallery" data-reveal><span class="eyebrow">${num()} · Gallery</span><h2 class="mt-2">Inside the machine</h2><div class="gallery">${gal}</div></div>` : ''}
            <div class="cs-block" id="stack" data-reveal><span class="eyebrow">${num()} · Stack</span><h2 class="mt-2">Technology</h2><div class="platforms">${(p.tags || []).map(chip).join('')}</div>${p.team ? `<p class="team-line mt-3">${esc(p.team)}</p>` : ''}</div>
            ${p.body ? `<div class="cs-block prose">${md(p.body)}</div>` : ''}
            ${next && next !== p ? `<a class="next-case" href="${caseUrl(next)}"><div><span class="eyebrow">Next case study</span><h3>${esc(next.title)}</h3></div><span class="icon-btn">${ARROW}</span></a>` : ''}
          </div>
        </div>
      </section>`;
  };
  const renderCase = (items) => {
    const host = $('#case-study'); if (!host) return;
    const p = items.find(x => x.slug === slugNow());
    if (!p) {
      host.innerHTML = `<section class="page-hero"><div class="container inner"><span class="eyebrow">404</span><h1>Case study not found</h1><p class="lead">It may have been renamed or moved.</p><div><a class="btn btn-ghost" href="projects.html">All projects</a></div></div></section>`;
      return;
    }
    if (!ownSlug) setMeta(caseTitle(p), caseDesc(p), SITE + caseUrl(p));
    put(host, caseHtml(items, p.slug));
    loops(host);
    // TOC highlight
    const links = $$('.cs-toc a', host);
    if (links.length && io) {
      const o = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
      links.forEach(a => { const el = document.getElementById(a.getAttribute('href').slice(1)); if (el) o.observe(el); });
    }
    $$('[data-zoom]', host).forEach(f => f.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f.click(); } }));
  };

  /* ---------------- Blog post ---------------- */
  const renderPost = (posts) => {
    const host = $('#post-article'); if (!host) return;
    const p = posts.find(x => x.slug === slugNow());
    if (!p) { host.innerHTML = `<section class="page-hero"><div class="container inner"><h1>Article not found</h1><div><a class="btn btn-ghost" href="blog.html">All insights</a></div></div></section>`; return; }
    if (!ownSlug) setMeta(`${p.title} | INVENTRA Solutions`, p.excerpt, SITE + postUrl(p));
    put(host, postHtml(p, posts));
  };
  const postHtml = (p, posts) => {
    const more = (posts || []).filter(x => x.slug !== p.slug).slice(0, 3);
    return `
      <section class="page-hero"><div class="container" style="max-width:820px"><div class="inner">
        <nav class="crumbs"><a href="index.html">Home</a><span>/</span><a href="blog.html">Insights</a><span>/</span><span>${esc(p.category)}</span></nav>
        <span class="badge">${esc(p.category)}</span>
        <h1 style="font-size:clamp(2.1rem,1.4rem + 3vw,3.8rem)">${esc(p.title)}</h1>
        <div class="crumbs"><span>${fmtDate(p.date)}</span><span>·</span><span>${esc(p.reading_time)}</span><span>·</span><span>INVENTRA engineering</span></div>
      </div></div></section>
      <section class="section" style="padding-top:0"><div class="container" style="max-width:820px"><article class="prose">${md(p.body)}</article></div></section>
      ${more.length ? `<section class="section section-alt"><div class="container"><div class="section-head"><h2>Keep reading</h2></div><div class="grid grid-3">${more.map(postCard).join('')}</div></div></section><div style="height:clamp(3rem,6vw,5rem)"></div>` : ''}`;
  };

  /* ---------------- Settings ---------------- */
  const applySettings = (s) => {
    if (s.logo) $$('img[data-logo]').forEach(i => { i.src = s.logo; });
    if (s.email) {
      $$('a[data-mail]').forEach(a => { a.href = 'mailto:' + s.email; });
      $$('[data-cms="email"]').forEach(e => { e.textContent = s.email; });
      const cf = $('#contact-form'); if (cf) cf.dataset.email = s.email;
    }
    if (/^[a-z0-9-]{2,50}$/i.test(s.visits_code || '') && location.hostname !== 'localhost' && !$('script[data-goatcounter]')) {   // GoatCounter: cookie-free visit counts
      const c = document.createElement('script'); c.async = true; c.dataset.goatcounter = `https://${s.visits_code}.goatcounter.com/count`;
      c.src = 'https://gc.zgo.at/count.js'; document.head.appendChild(c);
    }
    if (s.form_key) {   // Web3Forms access key: switches on direct sending and the "leave your email" box
      const cf = $('#contact-form'); if (cf) cf.dataset.accessKey = s.form_key;
      $$('[data-lead-form]').forEach(f => { f.dataset.accessKey = s.form_key; f.classList.remove('hidden'); });
    }
    const hasPhone = s.phone && !/000-0000|^\+?1?0+$/.test(s.phone.replace(/\s/g, ''));
    $$('[data-cms-wrap="phone"]').forEach(w => w.classList.toggle('hidden', !hasPhone));
    if (hasPhone) {
      $$('[data-cms="phone"]').forEach(e => { e.textContent = s.phone; });
      $$('a[data-tel]').forEach(a => { a.href = 'tel:' + (s.phone_href || s.phone).replace(/[^\d+]/g, ''); });
      $$('a[data-wa]').forEach(a => { a.href = 'https://wa.me/' + (s.phone_href || s.phone).replace(/\D/g, ''); });
    }
    if (s.location) $$('[data-cms="location"]').forEach(e => { e.textContent = s.location; });
    if (s.response_time) $$('[data-cms="response"]').forEach(e => { e.textContent = s.response_time; });
    Object.entries({ LinkedIn: s.linkedin, GitHub: s.github, X: s.x }).forEach(([k, v]) => $$(`.socials a[aria-label="${k}"]`).forEach(a => {
      if (v && v !== '#') { a.href = v; a.removeAttribute('data-empty'); } else a.setAttribute('data-empty', '');
    }));

    const hero = $('#hero');
    if (hero) {
      if (s.hero_badge) { const p = $('.pill .txt', hero); if (p) p.textContent = s.hero_badge; }
      const h1 = $('h1', hero);
      if (h1 && !$('.rot', h1) && (s.hero_title_before || s.hero_title_accent)) h1.innerHTML = `${esc(s.hero_title_before)} <span class="grad-text">${esc(s.hero_title_accent)}</span>${s.hero_title_after ? ',<br>' + esc(s.hero_title_after) : ''}`;
      if (s.hero_lead) { const l = $('.lead', hero); if (l) l.textContent = s.hero_lead; }
      startWordLoop(s);
      const tw = $('[data-typewriter]', hero);
      if (tw) typewriter(tw, Array.isArray(s.hero_typewriter) && s.hero_typewriter.length ? s.hero_typewriter : [tw.dataset.default || '']);
      const stage = $('.hero-media', hero);
      if (stage && s.hero_poster) stage.style.backgroundImage = `url("${s.hero_poster.replace(/"/g, '')}")`;
      const saveData = navigator.connection && navigator.connection.saveData;
      if (stage && !$('.reel-slide', stage) && s.hero_video && !reduce && !saveData && !$('.hero-bg-video', hero) && innerWidth > 700) {
        const v = document.createElement('video');
        Object.assign(v, { className: 'hero-bg-video', autoplay: true, loop: true, muted: true, playsInline: true });
        v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
        v.addEventListener('playing', () => v.classList.add('on'), { once: true });
        setVid(v, s.hero_video); stage.appendChild(v); playVid(v).catch(() => {});
      }
      const reel = $('[data-showreel]', hero);
      if (reel && s.showreel) { reel.dataset.video = s.showreel; reel.classList.remove('hidden'); }
    }
    const sg = $$('[data-cms="stats"]');
    if (Array.isArray(s.stats) && s.stats.length) sg.forEach(g => { put(g, s.stats.map(statBlock).join('')); reveal(g); counters(g); });
  };

  /* ---------------- Contact form ---------------- */
  const count = (name) => { const g = window.goatcounter; if (g && g.count) g.count({ path: name, title: name, event: true }); };
  const form = $('#contact-form');
  if (form) {
    const status = $('#form-status');
    const msg = (cls, t) => { if (status) { status.className = 'form-status show ' + cls; status.textContent = t; } };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const fd = new FormData(form);
      const interests = fd.getAll('interest').join(', ');
      const key = form.dataset.accessKey;
      const btn = $('button[type="submit"]', form);
      if (!key || key.startsWith('YOUR_')) {
        const body = `Name: ${fd.get('name')}\nCompany: ${fd.get('company') || '-'}\nInterested in: ${interests || '-'}\nTimeline: ${fd.get('timeline') || '-'}\n\n${fd.get('message')}`;
        location.href = `mailto:${form.dataset.email || 'inventradas@gmail.com'}?subject=${encodeURIComponent('Project enquiry from ' + fd.get('name'))}&body=${encodeURIComponent(body)}`;
        msg('ok', 'Opening your email app. If nothing happens, email us directly at ' + (form.dataset.email || 'inventradas@gmail.com'));
        return;
      }
      btn.disabled = true; const label = btn.innerHTML; btn.textContent = 'Sending…';
      try {
        fd.append('access_key', key); fd.append('subject', 'Project enquiry from ' + fd.get('name')); fd.append('from_name', 'INVENTRA website'); fd.set('interest', interests);
        const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd });
        const d = await r.json();
        if (d.success) { count('sent the contact form'); msg('ok', 'Thank you. Your message is on its way and an engineer will reply within one business day.'); form.reset(); }
        else msg('err', 'Something went wrong. Please email ' + (form.dataset.email || 'us') + ' directly.');
      } catch (err) { msg('err', 'Network error. Please email ' + (form.dataset.email || 'us') + ' directly.'); }
      btn.disabled = false; btn.innerHTML = label;
    });
  }

  /* ---------------- Counted actions (anonymous totals, only when visits_code is set) ---------------- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href], [data-video]'); if (!a) return;
    const u = a.getAttribute('href') || '';
    if (a.dataset.video) count('video: ' + (a.dataset.caption || document.title));
    else if (u.startsWith('https://wa.me/')) count('pressed WhatsApp');
    else if (u.startsWith('tel:')) count('pressed phone number');
    else if (u.startsWith('mailto:')) count('pressed email address');
  }, true);
  setTimeout(() => { if (!document.hidden) count('stayed 1 minute: ' + document.title); }, 60000);

  /* ---------------- "Leave your email" box in the footer ---------------- */
  $$('[data-lead-form]').forEach(f => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('input[type="email"]', f), note = $('.s', f), btn = $('button', f);
    if (!inp.checkValidity()) { note.textContent = 'Please check the email address.'; inp.focus(); return; }
    const fd = new FormData(f), mail = inp.value.trim();
    fd.append('access_key', f.dataset.accessKey); fd.append('subject', 'Website visitor: ' + mail); fd.append('from_name', 'INVENTRA website');
    fd.append('message', mail + ' left this address on "' + document.title + '" and would like to be contacted.');
    btn.disabled = true; note.textContent = 'Sending…';
    try {
      const d = await (await fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd })).json();
      if (!d.success) throw 0;
      count('left an email address');
      note.textContent = 'Thank you. We will contact you at ' + mail + '.'; inp.value = '';
    } catch (err) { note.textContent = 'That did not send. Please email us directly instead.'; }
    btn.disabled = false;
  }));

  /* ---------------- Number of the day (content/facts.json) ---------------- */
  const today = $('#today');
  const showToday = (items) => {
    if (!items.length) return;
    const d = new Date(), f = items[Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % items.length];
    $('[data-t="value"]', today).textContent = f.value; $('[data-t="text"]', today).textContent = f.text;
    const a = $('[data-t="source"]', today); a.textContent = f.source; a.href = f.url;
  };

  /* tools/prerender.html borrows the builders above to write the prebuilt pages */
  if (window.__PRERENDER) { window.__INV = { SITE, hash, caseHtml, caseTitle, caseDesc, caseUrl, postUrl, postHtml, postCard, postFeatured, filmCard, caseRow, projectCard, capCard, faqItem, statBlock }; return; }

  /* ---------------- Boot ---------------- */
  async function init() {
    reveal(); accordion(); counters();
    const jobs = [];
    jobs.push(getJSON('content/settings.json').then(applySettings).catch(() => {
      const tw = $('[data-typewriter]'); if (tw) typewriter(tw, [tw.dataset.default || '']);
      startWordLoop(null);
    }));

    if ($('#home-cases') || $('#project-grid') || $('#case-study') || $('#home-film')) jobs.push(getJSON('content/projects.json').then(d => {
      const items = d.items || [];
      const hf = $('#home-film');
      if (hf) {
        const vids = items.filter(p => p.video).sort((a, b) => (b.video_portrait ? 1 : 0) - (a.video_portrait ? 1 : 0));
        if (vids.length) { put(hf, vids.map(filmCard).join('')); hf.classList.toggle('has-portrait', vids.some(p => p.video_portrait)); reveal(hf); loops(hf); }
        else hf.closest('section').classList.add('hidden');
      }
      const hc = $('#home-cases');
      if (hc) { const f = items.filter(p => p.featured); put(hc, (f.length ? f : items).slice(0, 3).map(caseRow).join('')); reveal(hc); loops(hc); }
      const pg = $('#project-grid');
      if (pg) { put(pg, items.map(projectCard).join('')); filters('#project-grid'); reveal(pg); }
      renderCase(items); reveal(); spotlight();
    }).catch(() => {}));

    if ($('#home-services') || $('#services-detail')) jobs.push(getJSON('content/services.json').then(d => {
      const items = d.items || [];
      const hs = $('#home-services'); if (hs) { put(hs, items.map((s, i) => capCard(s, i, true)).join('')); reveal(hs); }
      const sd = $('#services-detail'); if (sd) { put(sd, items.map((s, i) => capCard(s, i, true)).join('')); reveal(sd); }
    }).catch(() => {}));

    if ($('[data-cms="faq"]')) jobs.push(getJSON('content/faq.json').then(d => {
      $$('[data-cms="faq"]').forEach(g => { put(g, (d.items || []).map(faqItem).join('')); accordion(g); });
    }).catch(() => {}));

    if (today) jobs.push(getJSON('content/facts.json').then(d => showToday(d.items || [])).catch(() => {}));

    const tsec = $('#testimonials');
    if (tsec) jobs.push(getJSON('content/testimonials.json').then(d => {
      const items = (d.items || []).filter(t => t.quote);
      if (!items.length) return;
      $('.grid', tsec).innerHTML = items.map(t => `<figure class="ind" data-reveal><blockquote style="margin:0;font-family:var(--font-display);font-size:1.15rem;color:var(--text);line-height:1.45">“${esc(t.quote)}”</blockquote><figcaption class="mt-2"><b>${esc(t.name)}</b><div class="muted" style="font-size:.88rem">${esc(t.role)}</div></figcaption></figure>`).join('');
      tsec.classList.remove('hidden'); reveal(tsec);
    }).catch(() => {}));

    if ($('#blog-grid') || $('#home-insights') || $('#post-article') || $('#blog-featured')) jobs.push(getJSON('content/blog.json').then(d => {
      const posts = (d.posts || []).slice().sort((a, b) => (b.featured - a.featured) || String(b.date).localeCompare(String(a.date)));
      const hi = $('#home-insights'); if (hi) { put(hi, posts.slice(0, 3).map(postCard).join('')); reveal(hi); }
      const bf = $('#blog-featured');
      if (bf && posts[0]) { const p = posts[0]; put(bf, postFeatured(posts[0])); reveal(bf); }
      const bg = $('#blog-grid'); if (bg) { put(bg, posts.slice(bf ? 1 : 0).map(postCard).join('')); filters('#blog-grid'); reveal(bg); }
      renderPost(posts);
    }).catch(() => {}));

    await Promise.all(jobs);
    spotlight();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
