/* ==========================================================================
   INVENTRA: the inspection-line challenge.
   A belt of syringe packs speeds past; tap the defective ones.
   The line is seeded by the date, so everyone gets the same one each day.
   Nothing leaves the browser: today's score, best and streak sit in localStorage.
   ========================================================================== */
(() => {
  'use strict';
  const COUNT = 52, DEFECTS = 12, GAP = 1 / 5.6, GAP_PHONE = 1 / 4.2;   // pack spacing in stage widths; phones get bigger packs at the same packs per second
  const V0 = 1 / 4.7, V1 = 1 / 2.5, RAMP = 28;             // stage widths per second, start and end
  const KINDS = ['nocap', 'crack', 'empty', 'noplunger', 'flipped', 'tilted'];
  const NAMES = { nocap: 'Needle cap missing', crack: 'Cracked barrel', empty: 'Empty pocket', noplunger: 'Plunger missing', flipped: 'Packed upside down', tilted: 'Cap not seated' };
  const STUDY = { caught: 85, wrong: 35 };                  // See (2015), Human Factors 57(8)
  const KEY = 'inventra-line';

  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode: play still works */ } };
  const travelled = (t) => t <= RAMP ? V0 * t + (V1 - V0) * t * t / (2 * RAMP) : V0 * RAMP + (V1 - V0) * RAMP / 2 + V1 * (t - RAMP);

  const makeLine = (seed) => {
    const r = rng(seed), items = Array.from({ length: COUNT }, (_, i) => ({ i, kind: 'ok', tilt: (r() - .5) * .05, mark: null }));
    const spots = []; while (spots.length < DEFECTS) { const n = 3 + Math.floor(r() * (COUNT - 4)); if (!spots.includes(n)) spots.push(n); }
    spots.forEach((n, k) => { items[n].kind = KINDS[(k + Math.floor(r() * 2)) % KINDS.length]; });
    return items;
  };

  /* ---------- drawing ---------- */
  const rr = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  const drawPack = (c, it, x, y, w, h, now) => {
    c.save(); c.translate(x, y);
    // pocket
    rr(c, -w / 2, -h / 2, w, h, w * .16); c.fillStyle = 'rgba(148,163,184,.10)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(203,213,225,.34)'; c.stroke();
    rr(c, -w * .36, -h * .45, w * .72, h * .9, w * .2); c.fillStyle = 'rgba(8,12,18,.45)'; c.fill();
    if (it.kind !== 'empty') {
      c.rotate(it.tilt + (it.kind === 'flipped' ? Math.PI : 0));
      const bw = w * .34, top = -h * .17, bh = h * .36;
      // needle + cap
      c.strokeStyle = '#cbd5e1'; c.lineWidth = Math.max(1.2, w * .025); c.beginPath(); c.moveTo(0, top); c.lineTo(0, -h * .4); c.stroke();
      if (it.kind !== 'nocap') {
        c.save(); if (it.kind === 'tilted') { c.translate(w * .05, 0); c.rotate(.34); }
        rr(c, -w * .075, -h * .42, w * .15, h * .23, w * .05); c.fillStyle = '#fb923c'; c.fill(); c.restore();
      }
      c.fillStyle = '#e2e8f0'; rr(c, -w * .09, top - h * .025, w * .18, h * .04, 2); c.fill();
      // plunger (behind the barrel)
      if (it.kind !== 'noplunger') { c.fillStyle = '#94a3b8'; rr(c, -w * .05, top + bh * .45, w * .1, h * .43, 2); c.fill(); c.fillStyle = '#cbd5e1'; rr(c, -w * .17, h * .37, w * .34, h * .032, 3); c.fill(); }
      // barrel
      rr(c, -bw / 2, top, bw, bh, w * .06); c.fillStyle = 'rgba(226,240,255,.30)'; c.fill(); c.strokeStyle = 'rgba(226,232,240,.9)'; c.lineWidth = 1.4; c.stroke();
      if (it.kind !== 'noplunger') { c.fillStyle = '#334155'; rr(c, -bw * .42, top + bh * .4, bw * .84, h * .035, 2); c.fill(); }
      c.strokeStyle = 'rgba(226,232,240,.75)'; c.lineWidth = 1; for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(bw / 2 - 1, top + bh * k / 6); c.lineTo(bw / 2 - bw * (k % 2 ? .24 : .38), top + bh * k / 6); c.stroke(); }
      c.fillStyle = '#e2e8f0'; rr(c, -w * .25, top + bh, w * .5, h * .028, 2); c.fill();
      if (it.kind === 'crack') { c.strokeStyle = '#0b1017'; c.lineWidth = Math.max(1.6, w * .03); c.beginPath(); c.moveTo(-bw * .46, top + bh * .3); c.lineTo(-bw * .12, top + bh * .42); c.lineTo(-bw * .22, top + bh * .56); c.lineTo(bw * .16, top + bh * .68); c.lineTo(bw * .02, top + bh * .84); c.stroke(); }
    }
    c.restore();
    if (it.mark) {
      const ok = it.mark === 'hit', col = ok ? '#2dd4bf' : '#f87171';
      c.save(); c.translate(x, y); rr(c, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, w * .18); c.lineWidth = 3; c.strokeStyle = col; c.stroke(); c.fillStyle = ok ? 'rgba(45,212,191,.14)' : 'rgba(248,113,113,.16)'; c.fill();
      c.beginPath(); c.arc(0, 0, w * .23, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = '#07090d'; c.lineWidth = Math.max(2.4, w * .05); c.lineCap = 'round'; c.beginPath();
      const q = w * .095; if (ok) { c.moveTo(-q, 0); c.lineTo(-q * .2, q * .8); c.lineTo(q * 1.1, -q * .8); } else { c.moveTo(-q, -q); c.lineTo(q, q); c.moveTo(q, -q); c.lineTo(-q, q); } c.stroke(); c.restore();
    }
  };

  const mount = (host) => {
    if (host.dataset.ready) return; host.dataset.ready = 1;
    host.innerHTML = `
      <div class="lg-hud" aria-hidden="true"><span class="lg-day"></span><span class="lg-n"><b data-n="hit">0</b> caught</span><span class="lg-n"><b data-n="bad">0</b> good ones rejected</span><span class="lg-time"><i></i></span></div>
      <div class="lg-stage"><canvas tabindex="0" role="img" aria-label="A moving belt of syringe packs. Tap the defective ones, or press Space to reject the pack at the centre line."></canvas>
        <div class="lg-over"></div></div>
      <p class="lg-live" role="status" aria-live="polite"></p>`;
    const cv = host.querySelector('canvas'), c = cv.getContext('2d'), over = host.querySelector('.lg-over'), live = host.querySelector('.lg-live');
    const hud = { hit: host.querySelector('[data-n="hit"]'), bad: host.querySelector('[data-n="bad"]'), bar: host.querySelector('.lg-time i'), day: host.querySelector('.lg-day') };
    let W = 0, H = 0, state = 'idle', items = makeLine(7), t0 = 0, raf = 0, daily = true, missAt = -9, gap = GAP;
    const today = () => dayKey(new Date());
    const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; gap = W < 560 ? GAP_PHONE : GAP; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); };
    const packW = () => Math.min(W * gap * .8, 104), dist = (now) => travelled((now - t0) / 1000) * gap / GAP;
    const xOf = (i, s) => W * (1 + gap * (i + .5) - s);

    const paint = (s, now) => {
      c.clearRect(0, 0, W, H);
      const w = packW(), h = Math.min(H * .74, w * 2.5), y = H * .5;
      // belt
      c.fillStyle = '#0d131c'; c.fillRect(0, y - h * .62, W, h * 1.24);
      c.strokeStyle = 'rgba(148,163,184,.14)'; c.lineWidth = 1; const step = W * gap, off = (s * W) % step;
      for (let x = -off; x < W + step; x += step) { c.beginPath(); c.moveTo(x, y - h * .62); c.lineTo(x, y + h * .62); c.stroke(); }
      c.fillStyle = 'rgba(148,163,184,.28)'; c.fillRect(0, y - h * .62 - 3, W, 3); c.fillRect(0, y + h * .62, W, 3);
      items.forEach(it => { const x = xOf(it.i, s); if (x > -w && x < W + w) drawPack(c, it, x, y, w, h, now); });
      if (state === 'run') { c.strokeStyle = 'rgba(45,212,191,.35)'; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(W / 2, y - h * .62); c.lineTo(W / 2, y + h * .62); c.stroke(); c.setLineDash([]); }
      if (now - missAt < 420) { const g = c.createLinearGradient(0, 0, W * .22, 0); g.addColorStop(0, 'rgba(248,113,113,.55)'); g.addColorStop(1, 'rgba(248,113,113,0)'); c.fillStyle = g; c.fillRect(0, y - h * .62, W * .22, h * 1.24); }
    };

    const score = () => { const hit = items.filter(i => i.mark === 'hit').length, bad = items.filter(i => i.mark === 'bad').length; return { hit, bad, caught: Math.round(hit / DEFECTS * 100), wrong: Math.round(bad / (COUNT - DEFECTS) * 100) }; };
    const judge = (it) => {
      if (!it || it.mark) return;
      it.mark = it.kind === 'ok' ? 'bad' : 'hit';
      const s = score(); hud.hit.textContent = s.hit; hud.bad.textContent = s.bad;
      live.textContent = it.kind === 'ok' ? 'That one was good.' : NAMES[it.kind] + '. Rejected.';
    };
    const nearest = (px, s, tol) => items.reduce((b, it) => { const d = Math.abs(xOf(it.i, s) - px); return d < tol && (!b || d < b.d) ? { it, d } : b; }, null);

    const end = () => {
      state = 'done'; cancelAnimationFrame(raf);
      const s = score(), st = load(), d = today();
      let note = '';
      if (daily && st.last !== d) {
        const y = new Date(); y.setDate(y.getDate() - 1);
        st.streak = st.last === dayKey(y) ? (st.streak || 0) + 1 : 1; st.last = d; st.today = s;
      }
      st.best = Math.max(st.best || 0, s.caught - s.wrong); save(st);
      note = st.streak > 1 ? `Day ${st.streak} in a row. ` : '';
      const missed = items.filter(i => i.kind !== 'ok' && !i.mark).map(i => NAMES[i.kind]);
      const worst = missed.length ? `Slipped past you: ${[...new Set(missed)].slice(0, 3).join(', ').toLowerCase()}.` : 'Nothing slipped past you.';
      const row = (n, a, b, me) => `<tr${me ? ' class="me"' : ''}><th scope="row">${n}</th><td><b>${a}%</b><i style="--p:${a}%"></i></td><td><b>${b}%</b><i class="w" style="--p:${b}%"></i></td></tr>`;
      over.className = 'lg-over show result';
      over.innerHTML = `<h3>You caught ${s.hit} of ${DEFECTS} defects.</h3>
        <table><thead><tr><td></td><th scope="col">Defects caught</th><th scope="col">Good packs rejected</th></tr></thead><tbody>${row('You, 30 seconds', s.caught, s.wrong, 1)}${row('Professional inspectors', STUDY.caught, STUDY.wrong)}</tbody></table>
        <p>${worst} A factory shift lasts eight hours. That is the job we give to a camera.</p>
        <div class="lg-act"><button class="btn btn-primary btn-sm" data-a="again">Practise again</button><button class="btn btn-ghost btn-sm" data-a="share">Challenge a friend</button><a class="btn btn-ghost btn-sm" href="services.html">How AI inspection works</a></div>
        <small>${note}A new line arrives tomorrow. Inspector figures: <a href="https://doi.org/10.1177/0018720815602389" rel="noopener" target="_blank">See, 2015</a>, 82 inspectors checking precision parts.</small>`;
      live.textContent = `You caught ${s.caught} percent of the defects and rejected ${s.wrong} percent of the good packs.`;
      host.dataset.result = `${s.caught}/${s.wrong}`;
    };

    const frame = (now) => {
      const s = dist(now);
      if (state === 'run') {
        items.forEach(it => { if (it.kind !== 'ok' && !it.mark && !it.gone && xOf(it.i, s) < -packW() * .4) { it.gone = 1; missAt = now; } });
        const whole = 1 + gap * (COUNT + .4); hud.bar.style.transform = `scaleX(${Math.max(0, 1 - s / whole)})`;
        paint(s, now); host._s = s; host._gap = gap;
        if (s >= whole) return end();
      }
      raf = requestAnimationFrame(frame);
    };
    const start = (isDaily) => {
      daily = isDaily; const d = today();
      items = makeLine(isDaily ? parseInt(d.replace(/-/g, ''), 10) : (Math.random() * 1e9) | 0);
      hud.hit.textContent = hud.bad.textContent = '0'; hud.day.textContent = isDaily ? "Today's line" : 'Practice line';
      over.className = 'lg-over'; over.innerHTML = ''; host.dataset.result = ''; host._items = items;
      size(); state = 'run'; missAt = -9; t0 = performance.now() + 500; cv.focus({ preventScroll: true });
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    };
    const intro = () => {
      const st = load(), d = today(), done = st.last === d && st.today;
      hud.day.textContent = "Today's line";
      over.className = 'lg-over show intro';
      over.innerHTML = done
        ? `<h3>Today: ${st.today.caught}% caught.</h3><p>${st.streak > 1 ? `That's day ${st.streak} in a row. ` : ''}A new line arrives tomorrow. Until then, practise on a random one.</p><div class="lg-act"><button class="btn btn-primary" data-a="again">Practise</button><button class="btn btn-ghost" data-a="share">Challenge a friend</button></div>`
        : `<h3>30 seconds. 12 defects.</h3><p>Tap every bad syringe before it leaves the belt: missing caps, cracks, empty pockets. Leave the good ones alone.</p><div class="lg-act"><button class="btn btn-primary btn-lg" data-a="go">Start today's line</button></div>`;
    };
    over.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'go') return start(true);
      if (b.dataset.a === 'again') return start(false);
      const st = load(), pct = (st.today && st.today.caught) || 0, url = new URL('inspector-challenge.html', location.href).href;
      const text = `I caught ${pct}% of the defects on today's INVENTRA inspection line. Can you beat that?`;
      try { if (navigator.share) await navigator.share({ title: 'Can you beat the inspection line?', text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); b.textContent = 'Link copied'; } } catch (err) { /* share sheet closed */ }
    });
    cv.addEventListener('pointerdown', (e) => {
      if (state !== 'run') return; e.preventDefault();
      const r = cv.getBoundingClientRect(), n = nearest(e.clientX - r.left, dist(performance.now()), W * gap * .52); if (n) judge(n.it);
    });
    cv.addEventListener('keydown', (e) => { if (state === 'run' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); const n = nearest(W / 2, dist(performance.now()), W * gap * .6); if (n) judge(n.it); } });
    const still = () => { size(); if (state !== 'run') paint(state === 'done' ? 99 : 1.02, 0); };
    if ('ResizeObserver' in window) new ResizeObserver(still).observe(cv); else addEventListener('resize', still);
    still(); intro();
  };

  const hosts = document.querySelectorAll('[data-line-game]');
  hosts.forEach(mount);
})();
