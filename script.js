(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const storeGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const storeSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const safeUrl = (u, rel = true) => {
    if (!u || typeof u !== 'string') return '';
    const t = u.trim();
    if (!t || /^(javascript|data|vbscript|file):/i.test(t)) return '';
    if (/^https?:\/\//i.test(t)) return t;
    return rel && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(t) ? t : '';
  };
  const safeDecode = s => { try { return decodeURIComponent(s); } catch { return String(s ?? ''); } };
  const fmtCount = n => { try { return new Intl.NumberFormat('en-IN', { notation: 'compact' }).format(n); } catch { return String(n); } };
  const fmtSize = b => b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(2)} MB`;
  const fmtDate = s => {
    if (!s) return '';
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(s);
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(d.getTime())) return String(s);
    try { return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d); }
    catch { return String(s); }
  };
  const appLink = a => `#app-${encodeURIComponent(a.id)}`;

  // Spring constants: k = stiffness, c = damping. Sub-stepped (h = dt/2) for 60-120Hz stability.
  const SPRING = {
    fast:    { k: 560, c: 28 },
    default: { k: 340, c: 23 },
    gentle:  { k: 240, c: 22 }
  };

  function animateSpring({ from, to, v0 = 0, preset = SPRING.default, precision = 0.001, onUpdate, onDone }) {
    if (prefersReduced()) {
      onUpdate(to);
      onDone?.();
      return () => {};
    }
    let x = from;
    let v = v0;
    let raf = 0;
    let last = performance.now();
    let stopped = false;

    const tick = now => {
      if (stopped) return;
      const dt = Math.min((now - last) / 1000, 0.032);
      last = now;
      const h = dt / 2;
      for (let i = 0; i < 2; i++) {
        const a = -preset.k * (x - to) - preset.c * v;
        v += a * h;
        x += v * h;
      }
      if (Math.abs(x - to) < precision && Math.abs(v) < precision * 10) {
        onUpdate(to);
        onDone?.();
        return;
      }
      onUpdate(x);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }

  const pressState = new WeakMap();
  let activePress = null;

  function springScale(el, target, v0 = 0) {
    const cur = pressState.get(el) || { s: 1, stop: null };
    cur.stop?.();
    const state = { s: cur.s, stop: null };
    pressState.set(el, state);
    state.stop = animateSpring({
      from: cur.s,
      to: target,
      v0,
      preset: SPRING.fast,
      precision: 0.0008,
      onUpdate: s => {
        state.s = s;
        el.style.transform = Math.abs(s - 1) < 0.0006 ? '' : `scale(${s.toFixed(4)})`;
      },
      onDone: () => {
        state.s = target;
        if (target === 1) el.style.transform = '';
      }
    });
  }

  function spawnRipple(el, e) {
    if (prefersReduced() || el.tagName === 'IMG') return;
    const rect = el.getBoundingClientRect();
    const size = Math.hypot(rect.width, rect.height) * 2.1;
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const r = document.createElement('span');
    r.className = 'm3-ripple';
    r.style.cssText = `width:${size}px;height:${size}px;left:${x}px;top:${y}px`;
    el.appendChild(r);
    r.addEventListener('animationend', () => r.remove(), { once: true });
    setTimeout(() => r.remove(), 550);
  }

  function releasePress(pointerId = null) {
    if (!activePress) return;
    if (pointerId != null && activePress.id !== pointerId) return;
    const { el } = activePress;
    activePress = null;
    delete el.dataset.pressed;
    springScale(el, 1, 0.35);
  }

  document.addEventListener('pointerdown', e => {
    if (e.button && e.button !== 0) return;
    const el = e.target.closest('[data-spring]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    releasePress();
    activePress = { el, id: e.pointerId };
    el.dataset.pressed = '1';
    const mode = el.dataset.spring;
    const target = mode === 'icon' ? 0.9 : mode === 'btn' ? 0.955 : 0.975;
    springScale(el, target);
    spawnRipple(el, e);
  });

  addEventListener('pointerup', e => releasePress(e.pointerId));
  addEventListener('pointercancel', e => releasePress(e.pointerId));
  addEventListener('blur', () => releasePress());

  let enterCancels = [];
  function prepViewEntrance() {
    if (prefersReduced()) return;
    document.querySelectorAll('#app [data-enter]').forEach(el => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(16px) scale(0.985)';
    });
  }

  function runViewEntrance() {
    enterCancels.forEach(fn => fn());
    enterCancels = [];
    if (prefersReduced()) return;
    const nodes = Array.from(document.querySelectorAll('#app [data-enter]'));
    nodes.forEach((el, idx) => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(16px) scale(0.985)';
      const timer = setTimeout(() => {
        const stop = animateSpring({
          from: 0,
          to: 1,
          preset: SPRING.default,
          precision: 0.001,
          onUpdate: p => {
            const y = (1 - p) * 16;
            const s = 0.985 + p * 0.015;
            el.style.opacity = String(Math.min(1, Math.max(0, p * 1.45)));
            el.style.transform = `translateY(${y.toFixed(2)}px) scale(${s.toFixed(4)})`;
          },
          onDone: () => {
            el.style.opacity = '';
            el.style.transform = '';
          }
        });
        enterCancels.push(stop);
      }, idx * 28);
      enterCancels.push(() => clearTimeout(timer));
    });
  }

  const ICO = {
    sun: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    clear: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m0 0 6 6m-6-6 6-6"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 20h16"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>'
  };

  let data = null;
  let query = '';
  let cat = 'All';
  let lastView = 'home';
  let lastAppId = null;
  let homeScrollY = 0;
  let routeSeq = 0;
  let loading = false;

  const root = document.documentElement;
  const darkMql = matchMedia('(prefers-color-scheme: dark)');

  function isDark() {
    return root.dataset.theme === 'dark' || (!root.dataset.theme && darkMql.matches);
  }

  function syncThemeUI() {
    const dark = isDark();
    $('#meta-theme')?.setAttribute('content', dark ? '#0a0f0e' : '#f7faf8');
    const btn = $('#theme-btn');
    if (btn) {
      btn.innerHTML = dark ? ICO.sun : ICO.moon;
      btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      btn.title = dark ? 'Light theme' : 'Dark theme';
    }
  }

  function toggleTheme() {
    const next = isDark() ? 'light' : 'dark';
    root.dataset.theme = next;
    storeSet('theme', next);
    syncThemeUI();
  }

  darkMql.addEventListener?.('change', () => {
    if (!root.dataset.theme) syncThemeUI();
  });

  let toastTimer = null;
  let toastStop = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    clearTimeout(toastTimer);
    toastStop?.();
    el.textContent = msg;
    el.hidden = false;
    toastStop = animateSpring({
      from: 0,
      to: 1,
      preset: SPRING.fast,
      onUpdate: p => {
        el.style.opacity = String(Math.min(1, Math.max(0, p * 1.4)));
        el.style.transform = `translateX(-50%) translateY(${((1 - p) * 14).toFixed(1)}px) scale(${(0.92 + p * 0.08).toFixed(3)})`;
      }
    });
    toastTimer = setTimeout(() => {
      toastStop?.();
      el.hidden = true;
    }, 2200);
  }

  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(msg); } catch {}
      ta.remove();
    }
  }

  // Enrich GitHub release assets with live size/download count; cached 10m and backs off on 403/429.
  async function enrichGitHub(a) {
    const dl = safeUrl(a.download, false);
    const m = dl.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/(?:download\/([^/]+)|latest\/download)\/([^/?#]+)/);
    if (!m) return false;
    const [, repo, tag, file] = m;
    const key = 'gh:' + dl;
    let hit = null;
    try { hit = JSON.parse(storeGet(key)); } catch {}
    const resetAt = parseInt(storeGet('gh:reset') || '0', 10);

    if ((!hit || Date.now() - hit.at > 600000) && Date.now() >= resetAt) {
      try {
        const url = `https://api.github.com/repos/${repo}/releases/${tag ? 'tags/' + encodeURIComponent(tag) : 'latest'}`;
        const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
        if (r.status === 403 || r.status === 429) {
          const rst = parseInt(r.headers.get('X-RateLimit-Reset') || '0', 10);
          storeSet('gh:reset', String(rst ? rst * 1000 : Date.now() + 900000));
          return false;
        }
        if (r.ok) {
          const j = await r.json();
          const dec = safeDecode(file);
          const low = dec.toLowerCase();
          const assets = Array.isArray(j.assets) ? j.assets : [];
          const x = assets.find(k => k.name === dec || k.name === file)
            || assets.find(k => String(k.name || '').toLowerCase() === low);
          if (x) {
            hit = { bytes: x.size, count: x.download_count, at: Date.now() };
            storeSet(key, JSON.stringify(hit));
          }
        }
      } catch {}
    }

    if (hit) {
      a.size = fmtSize(hit.bytes);
      a.downloads = hit.count;
      return true;
    }
    return false;
  }

  function iconHtml(a, vt = false) {
    const l = esc((a.name || '?')[0].toUpperCase());
    const src = safeUrl(a.icon, true);
    const st = vt ? ' style="view-transition-name:app-icon"' : '';
    return src
      ? `<div class="icon-box"${st}><img src="${esc(src)}" alt="" data-l="${l}" decoding="async"></div>`
      : `<div class="icon-box fallback" aria-hidden="true"${st}>${l}</div>`;
  }

  const itemHtml = (a, vtId = null) => `
    <a class="item" href="${appLink(a)}" data-id="${esc(a.id)}" data-spring="card">
      ${iconHtml(a, vtId != null && String(a.id) === String(vtId))}
      <div class="text">
        <span class="name clip">${esc(a.name)}</span>
        <div class="muted clip">${esc(a.shortDesc)}</div>
      </div>
      <span class="pill">${safeUrl(a.download, true) ? 'Get' : 'View'}</span>
    </a>`;

  function formatDescription(text) {
    const blocks = String(text || '').trim().split(/\n\s*\n/).filter(Boolean);
    return blocks.map(block => {
      const idx = block.indexOf('\n');
      if (idx > 0) {
        const first = block.slice(0, idx).trim();
        const rest = block.slice(idx + 1).trim();
        if (first.endsWith(':') && first.length <= 56 && rest) {
          return `<h3 class="subhead">${esc(first.slice(0, -1))}</h3><p class="desc">${esc(rest)}</p>`;
        }
      }
      return `<p class="desc">${esc(block.trim())}</p>`;
    }).join('');
  }

  function renderCredits() {
    $('#app').innerHTML = `
      <nav class="detail-nav" aria-label="Navigation">
        <a class="back-btn" href="#" data-spring="icon" aria-label="All apps">${ICO.back}</a>
      </nav>
      <h1 data-enter>Credits</h1>
      <div class="credit-list" data-enter>
        <a class="credit-item" href="https://github.com/MGXARNAB" target="_blank" rel="noopener noreferrer" data-spring="card">
          <div class="credit-left">
            <div class="avatar" aria-hidden="true">A</div>
            <div class="text"><span class="name">Arnab</span><div class="muted small">@mgxarnab</div></div>
          </div>
          <span class="pill">GitHub ${ICO.ext}</span>
        </a>
        <a class="credit-item" href="https://github.com/Cyberkillert" target="_blank" rel="noopener noreferrer" data-spring="card">
          <div class="credit-left">
            <div class="avatar" aria-hidden="true">C</div>
            <div class="text"><span class="name">Cyber</span><div class="muted small">Original author</div></div>
          </div>
          <span class="pill">GitHub ${ICO.ext}</span>
        </a>
      </div>`;
  }

  function renderResults(vtId = null) {
    const q = query.trim().toLowerCase();
    const list = data.apps.filter(a => {
      if (cat !== 'All' && (a.category || 'Other') !== cat) return false;
      if (!q) return true;
      return `${a.name} ${a.shortDesc} ${a.developer || ''} ${a.category || ''} ${a.description || ''}`.toLowerCase().includes(q);
    });
    const el = $('#results');
    if (!el) return;
    if (list.length) {
      el.innerHTML = list.map(a => itemHtml(a, vtId)).join('');
    } else {
      el.innerHTML = `
        <div class="state-card">
          <h2>No matching apps</h2>
          <p class="muted">Try another keyword.</p>
          <button type="button" class="state-btn" id="reset-filters" data-spring="btn">Reset</button>
        </div>`;
      $('#reset-filters').onclick = () => {
        query = '';
        cat = 'All';
        renderHome();
      };
    }
  }

  function renderHome(vtId = null) {
    const cats = [...new Set(data.apps.map(a => a.category).filter(Boolean))];
    const showChips = data.apps.length >= 4 && cats.length > 1;
    if (!showChips || (cat !== 'All' && !cats.includes(cat))) cat = 'All';
    const chips = showChips
      ? `<div class="chips" role="group" aria-label="Categories">${['All', ...cats].map(c =>
          `<button type="button" class="chip" data-cat="${esc(c)}" data-spring="btn" aria-pressed="${cat === c}"><span class="chip-check">${ICO.check}</span><span>${esc(c)}</span></button>`
        ).join('')}</div>`
      : '';

    $('#app').innerHTML = `
      <header class="top">
        <div class="top-row">
          <h1>${esc(data.storeName || 'Cyber Store')}</h1>
          <div class="top-actions">
            <a class="icon-btn" href="#credits" data-spring="icon" aria-label="Credits" title="Credits">${ICO.info}</a>
            <button type="button" class="icon-btn" id="theme-btn" data-spring="icon" aria-label="Toggle theme"></button>
          </div>
        </div>
        <div class="search-wrap">
          <span class="search-ico">${ICO.search}</span>
          <input class="search" id="q" type="search" placeholder="Search" aria-label="Search apps" autocomplete="off" spellcheck="false" value="${esc(query)}">
          <button type="button" class="search-clear" id="q-clear" data-spring="icon" aria-label="Clear search"${query ? '' : ' hidden'}>${ICO.clear}</button>
        </div>
        ${chips}
      </header>
      <div class="list" id="results" data-enter></div>`;

    syncThemeUI();
    $('#theme-btn').onclick = toggleTheme;
    const input = $('#q');
    const clr = $('#q-clear');
    input.oninput = e => {
      query = e.target.value;
      clr.hidden = !query;
      renderResults();
    };
    clr.onclick = () => {
      query = '';
      input.value = '';
      clr.hidden = true;
      input.focus();
      renderResults();
    };
    document.querySelectorAll('[data-cat]').forEach(b => {
      b.onclick = () => {
        cat = b.dataset.cat;
        document.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        renderResults();
      };
    });
    renderResults(vtId);
  }

  function statsHtml(a) {
    const rows = [
      ['Version', a.version],
      ['Size', a.size],
      ['Android', a.android],
      ['Downloads', a.downloads != null ? fmtCount(a.downloads) : '']
    ].filter(x => x[1]);
    return rows.map(([k, v]) => `<div><b class="num">${esc(v)}</b><span>${k}</span></div>`).join('');
  }

  function renderNotFound() {
    $('#app').innerHTML = `
      <nav class="detail-nav" aria-label="Navigation">
        <a class="back-btn" href="#" data-spring="icon" aria-label="All apps">${ICO.back}</a>
      </nav>
      <div class="state-card" data-enter>
        <h2>App not found</h2>
        <p class="muted">This listing doesn’t exist or may have been removed.</p>
        <a class="state-btn" href="#" data-spring="btn">Browse apps</a>
      </div>`;
  }

  function renderDetail(a) {
    const dl = safeUrl(a.download, true);
    const srcUrl = safeUrl(a.sourceUrl, false);
    const shots = (a.screenshots || []).map(s => safeUrl(s, true)).filter(Boolean);
    const perms = Array.isArray(a.permissions) ? a.permissions : [];
    const stats = statsHtml(a);
    const updatedStr = fmtDate(a.updated);
    const whatsMeta = [a.version ? `v${a.version}` : '', updatedStr].filter(Boolean).join(' · ');

    $('#app').innerHTML = `
      <nav class="detail-nav" aria-label="Navigation">
        <a class="back-btn" href="#" data-spring="icon" aria-label="All apps">${ICO.back}</a>
        ${srcUrl ? `<a class="src-btn" href="${esc(srcUrl)}" target="_blank" rel="noopener noreferrer" data-spring="btn"><span>Source</span>${ICO.ext}</a>` : ''}
      </nav>
      <div class="head">
        ${iconHtml(a, true)}
        <div class="head-text">
          <h1>${esc(a.name)}</h1>
          <div class="sub-line">
            <span class="dev">${esc(a.developer)}</span>${a.license ? `<span>·</span><span>${esc(a.license)}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="stats" id="d-stats" data-enter${stats ? '' : ' hidden'}>${stats}</div>
      <div class="actions" data-enter>
        ${dl
          ? `<a class="btn" id="dl-btn" href="${esc(dl)}" download rel="noopener noreferrer" data-spring="btn">${ICO.download}<span>Download</span></a>`
          : '<span class="btn" aria-disabled="true">Coming soon</span>'}
        <button type="button" class="btn alt" id="share" data-spring="icon" aria-label="Share" title="Share">${ICO.share}</button>
      </div>
      ${shots.length ? `<div class="shots" id="shots" data-enter>${shots.map((s, idx) => `<img src="${esc(s)}" alt="${esc(a.name)} screenshot ${idx + 1}" loading="lazy" decoding="async" data-spring="card">`).join('')}</div>` : ''}
      <div class="card-stack" data-enter>
        <section class="card">
          <div class="card-head"><h2>About</h2></div>
          ${formatDescription(a.description || a.shortDesc)}
        </section>
        ${a.whatsNew ? `<section class="card"><div class="card-head"><h2>What’s new</h2>${whatsMeta ? `<span class="card-meta num">${esc(whatsMeta)}</span>` : ''}</div><p class="desc">${esc(a.whatsNew)}</p></section>` : ''}
        ${perms.length ? `<section class="card"><div class="card-head"><h2>Permissions</h2></div>${perms.map(p => `<div class="perm"><div class="mono">${esc(typeof p === 'string' ? p : p.name)}</div>${p.reason ? `<div class="muted small">${esc(p.reason)}</div>` : ''}</div>`).join('')}</section>` : ''}
      </div>
      ${!a.whatsNew && updatedStr ? `<p class="muted small num foot-meta">Updated ${esc(updatedStr)}</p>` : ''}`;

    const dlBtn = $('#dl-btn');
    if (dlBtn) dlBtn.onclick = () => toast('Starting download…');

    $('#share').onclick = async () => {
      if (navigator.share) {
        try {
          await navigator.share({ title: a.name, text: a.shortDesc, url: location.href });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      copy(location.href, 'Link copied');
    };
  }

  function parseRoute() {
    if (location.hash === '#credits') return { view: 'credits' };
    const m = location.hash.match(/^#app-(.+)$/);
    if (m) {
      const id = safeDecode(m[1]);
      const app = data.apps.find(x => String(x.id) === id) || null;
      return app ? { view: 'detail', app } : { view: 'notfound' };
    }
    return { view: 'home' };
  }

  function currentApp() {
    const r = data ? parseRoute() : null;
    return r && r.view === 'detail' ? r.app : null;
  }

  function clearTransitionNames() {
    document.querySelectorAll('[style*="app-icon"]').forEach(x => { x.style.viewTransitionName = ''; });
  }

  function renderView() {
    const r = parseRoute();
    const store = data.storeName || 'Cyber Store';

    if (lastView === 'home' && r.view !== 'home') homeScrollY = window.scrollY;

    if (r.view === 'credits') {
      document.title = `Credits — ${store}`;
      renderCredits();
      scrollTo(0, 0);
    } else if (r.view === 'detail') {
      document.title = `${r.app.name} — ${store}`;
      lastAppId = r.app.id;
      renderDetail(r.app);
      scrollTo(0, 0);
    } else if (r.view === 'notfound') {
      document.title = `Not found — ${store}`;
      renderNotFound();
      scrollTo(0, 0);
    } else {
      if (location.hash === '#') {
        try { history.replaceState(null, '', location.pathname + location.search); } catch {}
      }
      document.title = store;
      const vtBackId = lastView === 'detail' ? lastAppId : null;
      renderHome(vtBackId);
      scrollTo(0, lastView === 'home' ? 0 : homeScrollY);
    }

    lastView = r.view;
  }

  function route() {
    closeZoom(true);
    if (!data) return;
    const seq = ++routeSeq;
    const reduce = prefersReduced();
    if (!reduce && document.startViewTransition) {
      try {
        if (lastView === 'detail' && parseRoute().view === 'home') {
          clearTransitionNames();
          const curIcon = $('.head .icon-box');
          if (curIcon) curIcon.style.viewTransitionName = 'app-icon';
        }
        const vt = document.startViewTransition(() => {
          clearTransitionNames();
          renderView();
          prepViewEntrance();
        });
        const done = () => {
          if (seq !== routeSeq) return;
          clearTransitionNames();
          runViewEntrance();
        };
        vt.finished.then(done, done);
        return;
      } catch {}
    }
    clearTransitionNames();
    renderView();
    runViewEntrance();
  }

  document.addEventListener('error', e => {
    const t = e.target;
    if (t.tagName !== 'IMG') return;
    if (t.id === 'z-img') {
      toast('Couldn’t load screenshot');
      return;
    }
    if (t.dataset.l) {
      const box = t.closest('.icon-box');
      if (box) {
        box.classList.add('fallback');
        box.setAttribute('aria-hidden', 'true');
        box.textContent = t.dataset.l;
      }
    } else {
      const row = t.closest('#shots');
      t.remove();
      if (row && !row.querySelector('img')) row.hidden = true;
    }
  }, true);

  const zoom = $('#zoom');
  const zBack = $('#z-backdrop');
  const zImg = $('#z-img');
  const zCount = $('#z-count');
  const zPrev = $('#z-prev');
  const zNext = $('#z-next');
  const zClose = $('#z-close');

  let lb = { imgs: [], i: 0, opener: null };
  let lbStop = null;
  let lbClosing = false;
  let drag = null;

  function setLbTransform(x, y, s = 1, op = 1) {
    zImg.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
    zImg.style.opacity = String(Math.max(0, Math.min(1, op)));
  }

  function openZoom(imgs, i, opener) {
    lbStop?.();
    lbClosing = false;
    drag = null;
    lb = { imgs, i, opener };
    syncZoom(0);
    zoom.hidden = false;
    document.body.style.overflow = 'hidden';
    zBack.style.opacity = '0';
    setLbTransform(0, 18, 0.9, 0);
    lbStop = animateSpring({
      from: 0,
      to: 1,
      preset: SPRING.default,
      onUpdate: p => {
        zBack.style.opacity = String(Math.min(1, Math.max(0, p * 1.25)));
        setLbTransform(0, (1 - p) * 18, 0.9 + p * 0.1, Math.min(1, p * 1.5));
      },
      onDone: () => {
        zBack.style.opacity = '1';
        setLbTransform(0, 0, 1, 1);
      }
    });
    zClose.focus();
  }

  function syncZoom(enterDir = 0) {
    zImg.src = lb.imgs[lb.i] || '';
    zImg.alt = `Screenshot ${lb.i + 1} of ${lb.imgs.length}`;
    zCount.textContent = `${lb.i + 1} / ${lb.imgs.length}`;
    const single = lb.imgs.length <= 1;
    zPrev.hidden = single;
    zNext.hidden = single;
    zPrev.disabled = lb.i <= 0;
    zNext.disabled = lb.i >= lb.imgs.length - 1;
    if (enterDir) {
      lbStop?.();
      const startX = enterDir * 64;
      lbStop = animateSpring({
        from: startX,
        to: 0,
        preset: SPRING.fast,
        precision: 0.4,
        onUpdate: x => setLbTransform(x, 0, 1, 1 - Math.min(0.4, Math.abs(x) / 180)),
        onDone: () => setLbTransform(0, 0, 1, 1)
      });
    }
  }

  function stepZoom(dir) {
    if (lbClosing) return;
    const next = lb.i + dir;
    if (next < 0 || next >= lb.imgs.length) return;
    lb.i = next;
    syncZoom(dir);
  }

  function closeZoom(instant = false) {
    if (zoom.hidden) return;
    if (lbClosing && !instant) return;
    lbStop?.();
    drag = null;
    const finish = () => {
      lbClosing = false;
      zoom.hidden = true;
      zImg.removeAttribute('src');
      zImg.style.transform = '';
      zImg.style.opacity = '';
      zBack.style.opacity = '';
      document.body.style.overflow = '';
      lb.opener?.focus?.();
      lb.opener = null;
    };
    if (instant || prefersReduced()) { finish(); return; }
    lbClosing = true;
    lbStop = animateSpring({
      from: 1,
      to: 0,
      preset: SPRING.fast,
      precision: 0.02,
      onUpdate: p => {
        zBack.style.opacity = String(Math.max(0, p));
        setLbTransform(0, (1 - p) * 24, 0.92 + p * 0.08, Math.max(0, p));
      },
      onDone: finish
    });
  }

  zImg.addEventListener('pointerdown', e => {
    if (lbClosing || drag || !e.isPrimary || (e.button && e.button !== 0)) return;
    lbStop?.();
    zImg.setPointerCapture?.(e.pointerId);
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: 0, y: 0, vx: 0, vy: 0, axis: null, t: performance.now() };
  });

  zImg.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.t);
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (drag.axis === 'x') {
      const atEdge = (dx > 0 && lb.i === 0) || (dx < 0 && lb.i === lb.imgs.length - 1);
      const nx = atEdge ? dx * 0.28 : dx;
      drag.vx = (nx - drag.x) / dt;
      drag.x = nx;
      setLbTransform(nx, 0, 1, 1);
    } else if (drag.axis === 'y') {
      const ny = dy < 0 ? dy * 0.22 : dy;
      drag.vy = (ny - drag.y) / dt;
      drag.y = ny;
      const prog = Math.min(1, Math.max(0, ny / 280));
      zBack.style.opacity = String(1 - prog * 0.65);
      setLbTransform(0, ny, 1 - prog * 0.14, 1);
    }
    drag.t = now;
  });

  function endLbDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.axis === 'x') {
      const thresh = Math.min(110, window.innerWidth * 0.22);
      if ((d.x < -thresh || d.vx < -0.55) && lb.i < lb.imgs.length - 1) {
        stepZoom(1);
        return;
      }
      if ((d.x > thresh || d.vx > 0.55) && lb.i > 0) {
        stepZoom(-1);
        return;
      }
      lbStop = animateSpring({
        from: d.x,
        to: 0,
        v0: d.vx * 800,
        preset: SPRING.gentle,
        precision: 0.4,
        onUpdate: x => setLbTransform(x, 0, 1, 1),
        onDone: () => setLbTransform(0, 0, 1, 1)
      });
    } else if (d.axis === 'y') {
      if (d.y > 105 || d.vy > 0.65) {
        closeZoom();
        return;
      }
      lbStop = animateSpring({
        from: d.y,
        to: 0,
        v0: d.vy * 800,
        preset: SPRING.gentle,
        precision: 0.4,
        onUpdate: y => {
          const prog = Math.min(1, Math.max(0, y / 280));
          zBack.style.opacity = String(1 - prog * 0.65);
          setLbTransform(0, y, 1 - prog * 0.14, 1);
        },
        onDone: () => {
          zBack.style.opacity = '1';
          setLbTransform(0, 0, 1, 1);
        }
      });
    }
  }
  zImg.addEventListener('pointerup', endLbDrag);
  zImg.addEventListener('pointercancel', endLbDrag);

  document.addEventListener('click', e => {
    const card = e.target.closest('.item');
    if (card) {
      clearTransitionNames();
      const ic = card.querySelector('.icon-box');
      if (ic) ic.style.viewTransitionName = 'app-icon';
    }
    if (e.target.closest('#shots') && e.target.tagName === 'IMG') {
      const nodes = Array.from(document.querySelectorAll('#shots img'));
      const imgs = nodes.map(x => x.src);
      openZoom(imgs, Math.max(0, nodes.indexOf(e.target)), e.target);
    }
  });

  zClose.onclick = () => closeZoom();
  zPrev.onclick = () => stepZoom(-1);
  zNext.onclick = () => stepZoom(1);
  zBack.onclick = () => closeZoom();

  document.addEventListener('keydown', e => {
    if (!zoom.hidden) {
      if (e.key === 'Escape') closeZoom();
      else if (e.key === 'ArrowLeft') stepZoom(-1);
      else if (e.key === 'ArrowRight') stepZoom(1);
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const q = $('#q');
      if (q) { e.preventDefault(); q.focus(); }
    }
  });

  addEventListener('hashchange', route);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // github.com file links are blocked by the browser, so use the raw file address
  const rawUrl = u => String(u).replace(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/(?:(?:blob|raw)\/)?(?!releases\/)(?:(main|master)\/)?(.+?\.(?:json|png|jpe?g|webp|svg|gif))(?:\?raw=true)?$/i,
    (_, user, repo, branch, file) => `https://raw.githubusercontent.com/${user}/${repo}/${branch || 'HEAD'}/${file}`);

  // A plain repo link means: read app.json from that repo
  const appFile = u => String(u).replace(/^(https:\/\/github\.com\/[^/]+\/[^/]+?)(?:\.git)?\/?$/i, '$1/app.json');

  // apps.json may be {apps:[...]}, a list, or a single app
  const appList = d => Array.isArray(d?.apps) ? d.apps : Array.isArray(d) ? d : d && (d.id || d.json || d.name) ? [d] : null;

  // Read each app's own JSON file and merge its details into the listing
  async function loadApp(entry, i) {
    const a = typeof entry === 'string' ? { json: entry } : { ...entry };
    if (a.json) {
      try {
        const base = new URL(rawUrl(appFile(a.json)), location.href);
        const r = await fetch(base, { cache: 'no-cache', signal: AbortSignal.timeout(10000) });
        if (!r.ok) throw Error('HTTP ' + r.status);
        const list = appList(await r.json()) || [];
        const d = list.find(x => x.id === a.id) || list[0];
        if (!d) throw Error('No app in file');
        // Relative image and download paths are relative to the app's JSON file
        const abs = p => { try { return p ? new URL(rawUrl(p), base).href : ''; } catch { return ''; } };
        Object.assign(a, d, { id: a.id || d.id, json: a.json, icon: abs(d.icon), download: abs(d.download), sourceUrl: abs(d.sourceUrl), screenshots: (d.screenshots || []).map(abs).filter(Boolean) });
      } catch (err) {
        console.warn('Could not load', a.json, err);
        a.failed = true;
        a.shortDesc = a.shortDesc || 'Details couldn’t be loaded';
      }
    }
    a.id = a.id || 'app' + (i + 1);
    a.name = a.name || 'App';
    a.shortDesc = a.shortDesc || '';
    return a;
  }

  function loadStore() {
    if (loading) return;
    loading = true;
    // Read apps.json, or app.json if there is no apps.json
    fetch('apps.json', { cache: 'no-cache' })
      .then(r => r.status === 404 ? fetch('app.json', { cache: 'no-cache' }) : r)
      .then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); })
      .then(d => {
        const list = appList(d);
        if (!list) throw Error('Invalid apps.json');
        return Promise.all(list.map(loadApp)).then(apps => {
          const full = { storeName: d.storeName, apps };
          if (!apps.some(a => a.failed)) storeSet('apps:cache', JSON.stringify(full));
          return full;
        });
      })
      .catch(err => {
        try {
          const cached = JSON.parse(storeGet('apps:cache'));
          if (Array.isArray(cached?.apps)) { toast('Offline — showing cached list'); return cached; }
        } catch {}
        throw err;
      })
      .then(d => {
        loading = false;
        data = d;
        route();
        Promise.all(d.apps.map(enrichGitHub)).then(ok => {
          if (!ok.some(Boolean)) return;
          const cur = currentApp();
          if (cur) {
            const st = $('#d-stats');
            if (st) {
              const html = statsHtml(cur);
              st.innerHTML = html;
              st.hidden = !html;
            }
          }
        });
      })
      .catch(e => {
        loading = false;
        $('#app').innerHTML = `
          <div class="state-card">
            <h2>Couldn’t load apps.json</h2>
            <p class="muted">Serve this folder over HTTP (e.g. python3 -m http.server 8000), not file://.</p>
            <p class="muted small">${esc(e.message)}</p>
            <button type="button" class="state-btn" id="retry-load" data-spring="btn">Retry</button>
          </div>`;
        $('#retry-load').onclick = loadStore;
      });
  }

  loadStore();
})();
