(() => {
  const SCENES = window.__LEGENDA_SCENES__ || {};
  const REAL_PHOTOS = window.__LEGENDA_REAL__ || {};
  const TG_URL = 'https://t.me/bannyechany74';
  let tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  let isInsideTg = Boolean(tg && tg.initData && tg.initData.length > 0);
  let tgMainBtnBound = false;

  const MODELS = {
    iremel: { name: 'Иремель', people: '2-4 чел', volume: '1 100 л', dims: '1800 x 920 мм', facets: '8 граней' },
    taganay: { name: 'Таганай', people: '4-6 чел', volume: '1 400 л', dims: '2000 x 970 мм', facets: '8 граней' },
    semigor: { name: 'Семигор', people: '7-10 чел', volume: '1 900 л', dims: '2350 x 1150 мм', facets: '10 граней' },
  };

  const HEAT_KEYS = ['embed', 'stand', 'wind', 'stove', 'welded'];
  const HEAT_TYPES = {
    embed: { name: 'Для встраивания', desc: 'Чаша под террасу и самоотделку', scene: 'embed', prices: { aisi430: { iremel: 85000, taganay: 85000, semigor: 140000 }, aisi304: { iremel: 105000, taganay: 105000, semigor: 151000 } } },
    stand: { name: 'На подставке', desc: 'Лиственница, открытый огонь', scene: 'stand', prices: { aisi430: { iremel: 117000, taganay: 117000, semigor: 176000 }, aisi304: { iremel: 137000, taganay: 137000, semigor: 187000 } } },
    wind: { name: 'С ветрозащитой', desc: 'Защита огня от ветра + дымоход', scene: 'wind', prices: { aisi430: { iremel: 136500, taganay: 136500, semigor: 197500 }, aisi304: { iremel: 156500, taganay: 156500, semigor: 208500 } } },
    stove: { name: 'На стационарной печи', desc: 'Быстрый нагрев + дымоход', scene: 'stove', prices: { aisi430: { iremel: 154500, taganay: 154500, semigor: 233500 }, aisi304: { iremel: 174500, taganay: 174500, semigor: 244500 } } },
    welded: { name: 'С приварной печью', desc: 'Интегрированная топка + дымоход', scene: 'welded', prices: { aisi430: { iremel: 190500, taganay: 190500, semigor: 263000 }, aisi304: { iremel: 210500, taganay: 210500, semigor: 274000 } } },
  };

  const OPTIONS = [
    { key: 'cover', label: 'Термокрышка', price: 17000 },
    { key: 'led', label: 'Подсветка LED RGB', price: 9800 },
    { key: 'table_post', label: 'Столик на опоре', price: 9800 },
    { key: 'stairs_metal', label: 'Лестница с площадкой', price: 15600 },
    { key: 'stairs_wood', label: 'Лестница с поручнем', price: 6500 },
    { key: 'table_float', label: 'Плавающий столик', price: 2700 },
    { key: 'paddle', label: 'Весло', price: 3500 },
    { key: 'emblem', label: 'Эмблема заказчика', price: 6500 },
  ];

  const REAL_CAPTIONS = {
    winter: 'Парение в хвойном лесу · сибирская лиственница и дымоход',
    iremel: 'Малый чан «Иремель» · чёрный матовый корпус и лестница',
  };

  const state = {
    model: 'taganay',
    steel: 'aisi304',
    heat: 'stove',
    sceneOverride: null,
    opts: new Set(),
    city: 'Екатеринбург / Челябинск',
    theme: 'dark',
    mobileSim: false,
  };

  const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function haptic() {
    try { if (isInsideTg && tg && tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) tg.HapticFeedback?.selectionChanged?.(); } catch {}
  }

  let toastT = 0;
  function showToast(msg) {
    const el = $('#appToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('is-show'), 2400);
  }

  function bootTelegramWebApp() {
    tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
    isInsideTg = Boolean(tg && tg.initData && tg.initData.length > 0);
    if (tg) {
      try { tg.ready(); tg.expand(); } catch {}
    }
    if (isInsideTg) {
      document.body.classList.add('is-tg-webapp');
      try {
        const hex = state.theme === 'dark' ? '#0f0e0d' : '#f8f3ed';
        tg.setHeaderColor?.(hex);
        tg.setBackgroundColor?.(hex);
      } catch {}
      if (tg.MainButton && !tgMainBtnBound) {
        tgMainBtnBound = true;
        document.body.classList.add('has-tg-mainbtn');
        try {
          tg.MainButton.onClick(() => {
            const href = buildTgLink();
            if (tg.openTelegramLink) tg.openTelegramLink(href);
            else window.open(href, '_blank');
          });
        } catch {}
      }
      if (typeof renderCalc === 'function') renderCalc();
    }
  }
  bootTelegramWebApp();
  const looksLikeTg = /tgWebApp/i.test(location.hash + location.search) || /Telegram/i.test(navigator.userAgent) || typeof window.TelegramWebviewProxy !== 'undefined';
  if (looksLikeTg && !(window.Telegram && window.Telegram.WebApp)) {
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.async = true;
    s.onload = bootTelegramWebApp;
    document.head.appendChild(s);
  }

  function applyTheme(t) {
    state.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    const btn = $('#themeToggleBtn');
    const SUN_SVG = '<svg class="theme-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    const MOON_SVG = '<svg class="theme-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    if (btn) btn.innerHTML = t === 'dark' ? SUN_SVG : MOON_SVG;
    try {
      if (isInsideTg && tg) {
        const hex = t === 'dark' ? '#0f0e0d' : '#f8f3ed';
        tg.setHeaderColor?.(hex);
        tg.setBackgroundColor?.(hex);
      }
    } catch {}
  }
  $('#themeToggleBtn')?.addEventListener('click', () => {
    haptic();
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });
  applyTheme('dark');

  const mobBtn = $('#mobileSimBtn');
  mobBtn?.addEventListener('click', () => {
    state.mobileSim = !state.mobileSim;
    document.body.classList.toggle('is-mobile-sim', state.mobileSim);
    mobBtn.classList.toggle('is-active', state.mobileSim);
    mobBtn.textContent = state.mobileSim ? '🖥 Десктоп' : '📱 Мобильная';
    window.dispatchEvent(new Event('resize'));
  });

  const scrollBar = $('#scrollBar');
  window.addEventListener('scroll', () => {
    if (!scrollBar) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    scrollBar.style.transform = `scaleX(${h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0})`;
  }, { passive: true });

  // === EXACT 1-TO-1 02_mebel-demo GSAP STAGGERED MENU ===
  function initStaggeredMenu() {
    const scope = $('#smScope');
    const panel = $('#smPanel');
    const backdrop = $('#smBackdrop');
    const preLayers = $$('#smPreLayers .sm-prelayer');
    const toggleBtn = $('#smToggleBtn');
    const closeInside = $('#smCloseInside');
    const textInner = $('#smToggleText');
    const plusH = $('#smPlusH');
    const plusV = $('#smPlusV');
    if (!scope || !panel || !toggleBtn) return;

    let isOpen = false;
    const hasGsap = typeof window.gsap !== 'undefined';

    if (hasGsap) {
      window.gsap.set([panel, ...preLayers], { xPercent: 100 });
    } else {
      [panel, ...preLayers].forEach((el) => {
        el.style.transition = 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)';
        el.style.transform = 'translateX(100%)';
      });
    }

    function setOpen(next) {
      if (next === isOpen) return;
      isOpen = next;
      haptic();
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      scope.setAttribute('aria-hidden', String(!isOpen));
      scope.classList.toggle('is-open', isOpen);
      backdrop?.classList.toggle('is-open', isOpen);

      const labels = $$('.sm-label', panel);
      if (hasGsap) {
        const g = window.gsap;
        g.killTweensOf([panel, ...preLayers, ...labels, textInner, plusH, plusV]);
        if (isOpen) {
          scope.classList.add('is-visible');
          g.set(labels, { yPercent: 120, rotate: 4 });
          const tl = g.timeline();
          preLayers.forEach((layer, idx) => tl.to(layer, { xPercent: 0, duration: 0.52, ease: 'power4.out' }, idx * 0.07));
          tl.to(panel, { xPercent: 0, duration: 0.68, ease: 'power4.out' }, 0.14);
          tl.to(labels, { yPercent: 0, rotate: 0, duration: 0.8, ease: 'power4.out', stagger: 0.06 }, 0.24);
          if (textInner) g.to(textInner, { yPercent: -50, duration: 0.42, ease: 'power4.out' });
          if (plusH) g.to(plusH, { rotate: 45, duration: 0.42, ease: 'power4.out' });
          if (plusV) g.to(plusV, { rotate: 135, duration: 0.42, ease: 'power4.out' });
        } else {
          g.to([...preLayers, panel], {
            xPercent: 100,
            duration: 0.36,
            ease: 'power3.in',
            stagger: { each: 0.04, from: 'end' },
            onComplete: () => { if (!isOpen) scope.classList.remove('is-visible'); },
          });
          if (textInner) g.to(textInner, { yPercent: 0, duration: 0.36, ease: 'power3.out' });
          if (plusH) g.to(plusH, { rotate: 0, duration: 0.36, ease: 'power3.out' });
          if (plusV) g.to(plusV, { rotate: 0, duration: 0.36, ease: 'power3.out' });
        }
      } else {
        if (isOpen) scope.classList.add('is-visible');
        [panel, ...preLayers].forEach((el) => { el.style.transform = isOpen ? 'translateX(0)' : 'translateX(100%)'; });
        if (!isOpen) setTimeout(() => { if (!isOpen) scope.classList.remove('is-visible'); }, 420);
      }
    }

    toggleBtn.addEventListener('click', () => setOpen(!isOpen));
    closeInside?.addEventListener('click', () => setOpen(false));
    backdrop?.addEventListener('click', () => setOpen(false));
    panel.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen) setOpen(false); });
  }

  function bindTabs(containerSel) {
    const root = $(containerSel);
    if (!root) return;
    const tabs = $$('.hub-tab', root);
    const panes = $$('.hub-pane', root);
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        haptic();
        const id = tab.dataset.tab;
        tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        panes.forEach((p) => p.classList.toggle('is-active', p.dataset.pane === id));
      });
    });
  }

  let activeLayer = 0;
  let currentSrc = '';
  const layerA = $('#stageImgA');
  const layerB = $('#stageImgB');

  function resolveSceneKey() {
    if (state.sceneOverride && SCENES[state.sceneOverride]) return state.sceneOverride;
    return HEAT_TYPES[state.heat]?.scene || 'stove';
  }

  function updateStage() {
    const key = resolveSceneKey();
    const next = SCENES[key] || SCENES.stove;
    if (!next || next === currentSrc) return;
    currentSrc = next;
    const inc = activeLayer === 0 ? layerB : layerA;
    const out = activeLayer === 0 ? layerA : layerB;
    activeLayer = activeLayer === 0 ? 1 : 0;
    inc.src = next;
    inc.classList.remove('is-under');
    inc.classList.add('is-active');
    out.classList.remove('is-active');
    out.classList.add('is-under');
  }

  function calcTotal() {
    const base = HEAT_TYPES[state.heat].prices[state.steel][state.model];
    let optsSum = 0;
    OPTIONS.forEach((o) => { if (state.opts.has(o.key)) optsSum += o.price; });
    return { base, optsSum, total: base + optsSum };
  }

  function buildTgLink() {
    const m = MODELS[state.model];
    const h = HEAT_TYPES[state.heat];
    const picked = OPTIONS.filter((o) => state.opts.has(o.key)).map((o) => o.label);
    const { total } = calcTotal();
    const txt = `Здравствуйте! Подобрал банный чан «Легенда Урала»: ${m.name} (${m.people}, ${m.volume}), сталь ${state.steel.toUpperCase()}, ${h.name}${picked.length ? ', опции: ' + picked.join(', ') : ''}, город: ${state.city}. Расчёт: ${fmt(total)} ₽.`;
    return `${TG_URL}?text=${encodeURIComponent(txt)}`;
  }

  let drumNodes = [];
  function renderHeatDrum() {
    const idx = HEAT_KEYS.indexOf(state.heat);
    const n = HEAT_KEYS.length;
    const dx = [0, -6, -16, -28], bl = [0, 1.3, 3.0, 5.5], op = [1, 0.48, 0.22, 0];
    drumNodes.forEach((node, i) => {
      let d = i - idx;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      const c = Math.min(Math.abs(d), 3);
      node.style.transform = `translate3d(${dx[c]}px, ${d * 38}px, 0) rotate(${d * 3}deg) scale(${1 - c * 0.08})`;
      node.style.opacity = op[c];
      node.style.filter = bl[c] ? `blur(${bl[c]}px)` : 'none';
      node.classList.toggle('is-center', d === 0);
    });
    const cur = HEAT_TYPES[state.heat];
    const basePrice = cur.prices[state.steel][state.model];
    $('#drumDesc').textContent = cur.desc;
    const minHeatPrice = HEAT_TYPES.embed.prices[state.steel][state.model]; const diff = basePrice - minHeatPrice; $('#drumPrice').textContent = diff <= 0 ? 'База' : `+${fmt(diff)} ₽ к базе`;
  }

  function stepHeat(delta) {
    const curIdx = HEAT_KEYS.indexOf(state.heat);
    const nextIdx = (curIdx + delta + HEAT_KEYS.length) % HEAT_KEYS.length;
    state.heat = HEAT_KEYS[nextIdx];
    state.sceneOverride = null;
    haptic();
    renderCalc();
  }

  function initHeatDrum() {
    const track = $('#heatDrumTrack');
    const stage = $('#heatDrumStage');
    if (!track || !stage) return;

    drumNodes = HEAT_KEYS.map((key) => {
      const el = document.createElement('div');
      el.className = 'pwheel-item';
      el.textContent = HEAT_TYPES[key].name;
      el.addEventListener('click', () => {
        if (state.heat !== key) {
          state.heat = key;
          state.sceneOverride = null;
          haptic();
          renderCalc();
        }
      });
      track.appendChild(el);
      return el;
    });

        
    $('#drumPrev')?.addEventListener('click', (e) => { e.stopPropagation(); stepHeat(-1); });
    $('#drumNext')?.addEventListener('click', (e) => { e.stopPropagation(); stepHeat(1); });

    let lock = 0;
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (Date.now() - lock < 180) return;
      lock = Date.now();
      stepHeat(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    let startY = null;
    stage.addEventListener('pointerdown', (e) => { startY = e.clientY; });
    stage.addEventListener('pointerup', (e) => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      startY = null;
      if (Math.abs(dy) > 22) stepHeat(dy < 0 ? 1 : -1);
    });
  }

  function renderCalc() {
    const m = MODELS[state.model];
    const h = HEAT_TYPES[state.heat];
    const { total } = calcTotal();

    $$('[data-model]').forEach((b) => b.classList.toggle('is-active', b.dataset.model === state.model));
    $$('[data-steel]').forEach((b) => b.classList.toggle('is-active', b.dataset.steel === state.steel));
    $$('[data-opt]').forEach((b) => b.classList.toggle('is-on', state.opts.has(b.dataset.opt)));
    const optsTabBtn = $('#calcPanelTabs .hub-tab[data-tab="opts"]');
    if (optsTabBtn) optsTabBtn.textContent = state.opts.size ? `2. Опции · ${state.opts.size}` : '2. Опции';
    $$('.mode-pill[data-mode]').forEach((b) => {
      const mode = b.dataset.mode;
      b.classList.toggle('is-on', (mode === 'auto' && !state.sceneOverride) || state.sceneOverride === mode);
    });

    const priceStr = `${state.model === 'iremel' ? '' : 'от '}${fmt(total)} ₽`;
    $('#hudModel').textContent = `${m.name} · ${m.people} · ${m.volume}`;
    $('#hudScene').textContent = state.sceneOverride === 'led' ? 'Вечер · LED RGB' : state.sceneOverride === 'cover' ? 'С термокрышкой' : state.sceneOverride === 'empty' ? 'Пустая терраса' : h.name;
    $('#sumTotal').textContent = priceStr;
    $('#mobTotal').textContent = priceStr;

    const tgHref = buildTgLink();
    $$('.js-tg-order').forEach((a) => { a.href = tgHref; });

    if (isInsideTg && tg?.MainButton) {
      try {
        tg.MainButton.setText(`Написать в Telegram · ${priceStr}`);
        tg.MainButton.color = '#229ed9';
        tg.MainButton.textColor = '#ffffff';
        tg.MainButton.show();
      } catch {}
    }

    renderHeatDrum();
    updateStage();
  }

  if (isInsideTg && tg?.MainButton) {
    try {
      tg.MainButton.onClick(() => {
        const href = buildTgLink();
        if (tg.openTelegramLink) tg.openTelegramLink(href);
        else window.open(href, '_blank');
      });
    } catch {}
  }

  function initCalc() {
    $$('[data-model]').forEach((b) => b.addEventListener('click', () => { state.model = b.dataset.model; haptic(); renderCalc(); }));
    $$('[data-steel]').forEach((b) => b.addEventListener('click', () => { state.steel = b.dataset.steel; haptic(); renderCalc(); }));
    $$('[data-opt]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.opt;
      if (state.opts.has(k)) { state.opts.delete(k); if (state.sceneOverride === k) state.sceneOverride = null; }
      else { state.opts.add(k); if (k === 'led' || k === 'cover') state.sceneOverride = k; }
      haptic();
      renderCalc();
    }));
    $$('.mode-pill[data-mode]').forEach((b) => b.addEventListener('click', () => {
      state.sceneOverride = b.dataset.mode === 'auto' ? null : b.dataset.mode;
      haptic();
      renderCalc();
    }));
    $('#citySelect')?.addEventListener('change', (e) => { state.city = e.target.value; renderCalc(); });
    $('#copySpecBtn')?.addEventListener('click', async () => {
      const url = new URL(buildTgLink());
      try { await navigator.clipboard.writeText(url.searchParams.get('text') || ''); showToast('Расчёт скопирован'); } catch { showToast('Готово'); }
    });
  }

  function initRealPhotos() {
    const img = $('#realPhotoImg');
    const cap = $('#realPhotoCap');
    const btns = $$('[data-real]');
    if (!img || !btns.length) return;
    btns.forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.real;
        if (!REAL_PHOTOS[k]) return;
        haptic();
        btns.forEach((x) => x.classList.toggle('is-on', x === b));
        img.src = REAL_PHOTOS[k];
        if (cap) cap.textContent = REAL_CAPTIONS[k] || '';
      });
    });
  }

  function initBA() {
    const wrap = $('#baWrap'), clip = $('#baClip'), line = $('#baLine'), handle = $('#baHandle'), before = $('#baBeforeImg');
    if (!wrap || !clip) return;
    let drag = false;
    const setP = (p) => {
      const c = Math.max(5, Math.min(95, p));
      clip.style.width = `${c}%`; line.style.left = `${c}%`; handle.style.left = `${c}%`;
      if (before) before.style.width = `${wrap.offsetWidth}px`;
    };
    const move = (x) => { const r = wrap.getBoundingClientRect(); setP(((x - r.left) / r.width) * 100); };
    wrap.addEventListener('pointerdown', (e) => { drag = true; wrap.setPointerCapture(e.pointerId); move(e.clientX); });
    wrap.addEventListener('pointermove', (e) => { if (drag) move(e.clientX); });
    wrap.addEventListener('pointerup', () => { drag = false; });
    wrap.addEventListener('pointercancel', () => { drag = false; });
    if (window.ResizeObserver) {
      new ResizeObserver(() => { if (before) before.style.width = `${wrap.offsetWidth}px`; }).observe(wrap);
    }
    window.addEventListener('resize', () => { if (before) before.style.width = `${wrap.offsetWidth}px`; });
    setP(48);
  }

  bindTabs('#calcPanelTabs');
  bindTabs('#infoHubTabs');
  initHeatDrum();
  initCalc();
  renderCalc();
  initRealPhotos();
  initBA();
  initStaggeredMenu();

  function preloadAllScenes() {
    const urls = [...Object.values(SCENES), ...Object.values(REAL_PHOTOS)];
    urls.forEach((u) => { if (u) { const im = new Image(); im.decoding = 'async'; im.src = u; } });
  }
  if ('requestIdleCallback' in window) requestIdleCallback(preloadAllScenes, { timeout: 1200 });
  else setTimeout(preloadAllScenes, 600);

  // Direct tap-to-call handler for Telegram Mini App & mobile browsers
  $$('a[href^="tel:"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      haptic();
      const raw = a.getAttribute('href') || 'tel:+79085772797';
      const num = '+7 (908) 577-27-97';
      try { navigator.clipboard?.writeText?.('+79085772797'); } catch {}
      if (isInsideTg && tg) {
        e.preventDefault();
        try { window.location.href = raw; } catch {}
        showToast('Вызов ' + num);
        return;
      }
      showToast('Номер ' + num + ' скопирован');
    });
  });


  // v9: Hide sticky bottom bar whenever main summary-strip Telegram CTA is already in view
  const sumStrip = $('.summary-strip');
  if (sumStrip && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      const visible = entries[0] && entries[0].isIntersecting;
      document.body.classList.toggle('hide-bottom-bar', Boolean(visible));
    }, { threshold: 0.25 }).observe(sumStrip);
  }

})();