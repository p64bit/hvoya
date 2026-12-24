(() => {
  const SCENES = window.__LEGENDA_SCENES__ || {};
  const TG_URL = 'https://t.me/bannyechany74';
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const isInsideTg = Boolean(tg && tg.initData && tg.initData.length > 0);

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

  const BA_PRESETS = {
    terrace: { before: 'empty', after: 'ba_after', left: 'До · пустая терраса', right: 'После · с чаном' },
    night: { before: 'ba_after', after: 'led', left: 'День · огонь и пар', right: 'Вечер · LED RGB' },
    cover: { before: 'ba_after', after: 'cover', left: 'Открытый чан', right: 'С термокрышкой' },
  };

  const state = {
    model: 'taganay',
    steel: 'aisi304',
    heat: 'stove',
    sceneOverride: null,
    opts: new Set(),
    city: 'Екатеринбург / Челябинск',
    theme: 'dark',
    tgFrame: !isInsideTg && window.innerWidth > 480,
  };

  const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function haptic() {
    try {
      if (tg && tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) {
        tg.HapticFeedback?.selectionChanged?.();
      }
    } catch {}
  }

  let toastT = 0;
  function showToast(msg) {
    const el = $('#appToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('is-show'), 2300);
  }

  if (tg) {
    try { tg.ready(); tg.expand(); } catch {}
  }
  if (isInsideTg) {
    document.body.classList.add('is-tg-webapp');
    document.body.classList.remove('is-tg-frame');
  } else {
    document.body.classList.toggle('is-tg-frame', state.tgFrame);
  }

  const frameToggleBtn = $('#frameToggleBtn');
  frameToggleBtn?.addEventListener('click', () => {
    state.tgFrame = !state.tgFrame;
    document.body.classList.toggle('is-tg-frame', state.tgFrame);
    frameToggleBtn.textContent = state.tgFrame ? 'Во весь экран' : 'Рамка Telegram';
    window.dispatchEvent(new Event('resize'));
  });

  function applyTheme(t) {
    state.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    const btn = $('#themeToggleBtn');
    if (btn) btn.textContent = t === 'dark' ? '☀ Светлая' : '☾ Тёмная';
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

  const scrollBar = $('#scrollBar');
  window.addEventListener('scroll', () => {
    if (!scrollBar) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    scrollBar.style.transform = `scaleX(${h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0})`;
  }, { passive: true });

  function initStaggeredMenu() {
    const scope = $('#smScope');
    const panel = $('#smPanel');
    const backdrop = $('#smBackdrop');
    const preLayers = $$('#smPreLayers .sm-prelayer');
    const toggleBtn = $('#smToggleBtn');
    const closeInside = $('#smCloseInside');
    const toggleText = $('#smToggleText');
    const plusH = $('#smPlusH');
    const plusV = $('#smPlusV');
    const labels = $$('.sm-label', panel);
    const links = $$('.sm-link', panel);
    if (!scope || !panel || !toggleBtn) return;

    let isOpen = false;
    let activeTl = null;
    const hasGsap = typeof window.gsap !== 'undefined';

    if (hasGsap) {
      gsap.set([panel, ...preLayers], { xPercent: 100 });
      gsap.set(labels, { yPercent: 120, opacity: 0 });
    } else {
      panel.style.transform = 'translateX(100%)';
    }

    function openMenu() {
      if (isOpen) return;
      isOpen = true;
      haptic();
      scope.classList.add('is-open');
      scope.setAttribute('aria-hidden', 'false');
      backdrop?.classList.add('is-open');
      toggleBtn.setAttribute('aria-expanded', 'true');
      if (!hasGsap) { panel.style.transform = 'translateX(0)'; return; }
      activeTl?.kill();
      gsap.set([panel, ...preLayers], { xPercent: 100 });
      gsap.set(labels, { yPercent: 120, opacity: 0 });
      const tl = gsap.timeline();
      preLayers.forEach((layer, i) => tl.to(layer, { xPercent: 0, duration: 0.45, ease: 'power4.out' }, i * 0.06));
      tl.to(panel, { xPercent: 0, duration: 0.56, ease: 'power4.out' }, 0.12);
      tl.to(labels, { yPercent: 0, opacity: 1, duration: 0.52, ease: 'power3.out', stagger: 0.045 }, 0.24);
      if (plusH && plusV) {
        gsap.to(plusH, { rotate: 45, duration: 0.35, ease: 'power3.out' });
        gsap.to(plusV, { rotate: -45, duration: 0.35, ease: 'power3.out' });
      }
      if (toggleText) gsap.to(toggleText, { yPercent: -50, duration: 0.35, ease: 'power3.out' });
      activeTl = tl;
    }

    function closeMenu() {
      if (!isOpen) return;
      isOpen = false;
      haptic();
      toggleBtn.setAttribute('aria-expanded', 'false');
      backdrop?.classList.remove('is-open');
      if (!hasGsap) {
        panel.style.transform = 'translateX(100%)';
        scope.classList.remove('is-open');
        scope.setAttribute('aria-hidden', 'true');
        return;
      }
      activeTl?.kill();
      const tl = gsap.timeline({
        onComplete: () => {
          scope.classList.remove('is-open');
          scope.setAttribute('aria-hidden', 'true');
        },
      });
      tl.to([panel, ...preLayers.slice().reverse()], { xPercent: 100, duration: 0.36, ease: 'power3.in', stagger: 0.03 });
      if (plusH && plusV) {
        gsap.to(plusH, { rotate: 0, duration: 0.3, ease: 'power3.out' });
        gsap.to(plusV, { rotate: 90, duration: 0.3, ease: 'power3.out' });
      }
      if (toggleText) gsap.to(toggleText, { yPercent: 0, duration: 0.3, ease: 'power3.out' });
      activeTl = tl;
    }

    toggleBtn.addEventListener('click', () => (isOpen ? closeMenu() : openMenu()));
    closeInside?.addEventListener('click', closeMenu);
    backdrop?.addEventListener('click', closeMenu);
    links.forEach((a) => a.addEventListener('click', closeMenu));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen) closeMenu(); });
  }
  initStaggeredMenu();

  function initTabs(rootSelector) {
    const root = $(rootSelector);
    if (!root) return;
    const tabs = $$('.hub-tab', root);
    const panes = $$('.hub-pane', root);
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        haptic();
        const key = tab.dataset.tab;
        tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        panes.forEach((p) => p.classList.toggle('is-active', p.dataset.pane === key));
      });
    });
  }
  initTabs('#calcPanelTabs');

  let activeStageSlot = 'A';
  let currentStageKey = null;
  function setStageScene(sceneKey) {
    const src = SCENES[sceneKey];
    if (!src || currentStageKey === sceneKey) return;
    currentStageKey = sceneKey;
    const imgA = $('#stageImgA');
    const imgB = $('#stageImgB');
    if (!imgA || !imgB) return;
    const incoming = activeStageSlot === 'A' ? imgB : imgA;
    const outgoing = activeStageSlot === 'A' ? imgA : imgB;
    incoming.src = src;
    incoming.classList.remove('is-under');
    incoming.classList.add('is-active');
    outgoing.classList.remove('is-active');
    outgoing.classList.add('is-under');
    activeStageSlot = activeStageSlot === 'A' ? 'B' : 'A';
  }

  function calcTotal() {
    const base = HEAT_TYPES[state.heat].prices[state.steel][state.model];
    let optsSum = 0;
    OPTIONS.forEach((o) => { if (state.opts.has(o.key)) optsSum += o.price; });
    return { base, optsSum, total: base + optsSum };
  }

  function buildOrderText() {
    const m = MODELS[state.model];
    const h = HEAT_TYPES[state.heat];
    const { total } = calcTotal();
    const steelName = state.steel === 'aisi304' ? 'AISI 304 (пищевая)' : 'AISI 430 (техническая)';
    const chosenOpts = OPTIONS.filter((o) => state.opts.has(o.key)).map((o) => o.label);
    return [
      'Здравствуйте! Хочу рассчитать банный чан «Легенда Урала»:',
      `Модель: ${m.name} (${m.people}, ${m.volume})`,
      `Сталь: ${steelName}`,
      `Установка и нагрев: ${h.name}`,
      `Опции: ${chosenOpts.length ? chosenOpts.join(', ') : 'базовая комплектация'}`,
      `Город доставки: ${state.city}`,
      `Ориентир по каталогу: от ${fmt(total)} ₽`,
    ].join('\n');
  }

  function updateUI() {
    const m = MODELS[state.model];
    const h = HEAT_TYPES[state.heat];
    const { base, total } = calcTotal();

    const hudScene = $('#hudScene');
    const hudModel = $('#hudModel');
    if (hudScene) {
      if (state.sceneOverride === 'led') hudScene.textContent = 'Вечерний режим · LED RGB';
      else if (state.sceneOverride === 'cover') hudScene.textContent = 'С термокрышкой';
      else if (state.sceneOverride === 'empty') hudScene.textContent = 'Участок до установки';
      else hudScene.textContent = h.name;
    }
    if (hudModel) hudModel.textContent = `${m.name} · ${m.people} · ${m.volume}`;

    setStageScene(state.sceneOverride || h.scene);

    const drumDesc = $('#drumDesc');
    const drumPrice = $('#drumPrice');
    if (drumDesc) drumDesc.textContent = h.desc;
    if (drumPrice) drumPrice.textContent = `от ${fmt(base)} ₽`;

    const sumTotal = $('#sumTotal');
    if (sumTotal) sumTotal.textContent = `от ${fmt(total)} ₽`;

    const steelShort = state.steel === 'aisi304' ? 'AISI 304' : 'AISI 430';
    const finalSpec = $('#finalSpecSummary');
    if (finalSpec) {
      const optCount = state.opts.size ? ` · +${state.opts.size} опц.` : '';
      finalSpec.textContent = `${m.name} (${m.people}) · ${steelShort} · ${h.name}${optCount} · от ${fmt(total)} ₽`;
    }

    const mainBtn = $('#tgMainBtnText');
    if (mainBtn) mainBtn.textContent = `Отправить расчёт · от ${fmt(total)} ₽`;
    const finalOrderBtn = $('#finalOrderBtn');
    if (finalOrderBtn) finalOrderBtn.textContent = `Отправить расчёт · от ${fmt(total)} ₽`;

    $$('[data-model]').forEach((b) => b.classList.toggle('is-active', b.dataset.model === state.model));
    $$('[data-steel]').forEach((b) => b.classList.toggle('is-active', b.dataset.steel === state.steel));
    $$('[data-opt]').forEach((b) => b.classList.toggle('is-on', state.opts.has(b.dataset.opt)));
    $$('[data-opt-sync]').forEach((b) => {
      const on = state.opts.has(b.dataset.optSync);
      b.classList.toggle('is-on', on);
      const badge = b.querySelector('.acc-tile-foot span:last-child');
      if (badge) badge.textContent = on ? '✓' : '+';
    });

    const activeMode = state.sceneOverride || 'auto';
    $$('.stage-modes [data-mode]').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === activeMode));

    const tgHref = `${TG_URL}?text=${encodeURIComponent(buildOrderText())}`;
    $$('.js-tg-order').forEach((a) => a.setAttribute('href', tgHref));

    if (isInsideTg && tg && tg.MainButton) {
      try {
        tg.MainButton.setText(`Отправить расчёт · от ${fmt(total)} ₽`);
        tg.MainButton.show();
      } catch {}
    }
  }

  if (isInsideTg && tg && tg.MainButton) {
    try {
      tg.MainButton.onClick(() => {
        const href = `${TG_URL}?text=${encodeURIComponent(buildOrderText())}`;
        if (tg.openTelegramLink) tg.openTelegramLink(href);
        else window.open(href, '_blank', 'noopener');
      });
    } catch {}
  }

  let drumIndex = HEAT_KEYS.indexOf(state.heat);
  const drumTrack = $('#heatDrumTrack');
  const drumStage = $('#heatDrumStage');
  const drumItems = [];

  if (drumTrack) {
    HEAT_KEYS.forEach((key, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pwheel-item';
      btn.textContent = HEAT_TYPES[key].name;
      btn.addEventListener('click', () => setDrum(idx));
      drumTrack.appendChild(btn);
      drumItems.push(btn);
    });
  }

  function renderDrum() {
    const n = HEAT_KEYS.length;
    const dx = [0, -6, -16, -28];
    const bl = [0, 1.3, 3.0, 5.5];
    const op = [1, 0.48, 0.22, 0];
    drumItems.forEach((el, i) => {
      let diff = i - drumIndex;
      if (diff > n / 2) diff -= n;
      if (diff < -n / 2) diff += n;
      const c = Math.min(Math.abs(diff), 3);
      el.style.transform = `translate3d(${dx[c]}px, ${diff * 38}px, 0) rotate(${diff * 3}deg) scale(${1 - c * 0.08})`;
      el.style.opacity = String(op[c]);
      el.style.filter = bl[c] ? `blur(${bl[c]}px)` : 'none';
      el.classList.toggle('is-center', diff === 0);
    });
  }

  function setDrum(nextIdx) {
    const n = HEAT_KEYS.length;
    drumIndex = ((nextIdx % n) + n) % n;
    state.heat = HEAT_KEYS[drumIndex];
    state.sceneOverride = null;
    haptic();
    renderDrum();
    updateUI();
  }

  $('#drumPrev')?.addEventListener('click', () => setDrum(drumIndex - 1));
  $('#drumNext')?.addEventListener('click', () => setDrum(drumIndex + 1));

  if (drumStage) {
    let startY = 0;
    let dragging = false;
    drumStage.addEventListener('pointerdown', (e) => {
      dragging = true;
      startY = e.clientY;
      drumStage.setPointerCapture?.(e.pointerId);
    });
    drumStage.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 22) setDrum(drumIndex + (dy < 0 ? 1 : -1));
    });
    drumStage.addEventListener('wheel', (e) => {
      e.preventDefault();
      setDrum(drumIndex + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });
  }

  $$('[data-model]').forEach((btn) => btn.addEventListener('click', () => { state.model = btn.dataset.model; haptic(); updateUI(); }));
  $$('[data-steel]').forEach((btn) => btn.addEventListener('click', () => { state.steel = btn.dataset.steel; haptic(); updateUI(); }));
  $$('.stage-modes [data-mode]').forEach((btn) => btn.addEventListener('click', () => {
    const m = btn.dataset.mode;
    state.sceneOverride = m === 'auto' ? null : m;
    haptic();
    updateUI();
  }));

  function toggleOpt(key) {
    if (state.opts.has(key)) state.opts.delete(key);
    else state.opts.add(key);
    if (key === 'led' && state.opts.has('led')) state.sceneOverride = 'led';
    else if (key === 'cover' && state.opts.has('cover')) state.sceneOverride = 'cover';
    haptic();
    updateUI();
  }

  $$('[data-opt]').forEach((btn) => btn.addEventListener('click', () => toggleOpt(btn.dataset.opt)));
  $$('[data-opt-sync]').forEach((btn) => btn.addEventListener('click', () => {
    toggleOpt(btn.dataset.optSync);
    showToast(state.opts.has(btn.dataset.optSync) ? 'Опция добавлена в расчёт' : 'Опция убрана из расчёта');
  }));

  $$('.js-pick-model').forEach((btn) => btn.addEventListener('click', () => {
    state.model = btn.dataset.pickModel;
    haptic();
    updateUI();
    $('#calc')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Выбрана модель ${MODELS[state.model].name}`);
  }));
  $$('.js-pick-heat').forEach((btn) => btn.addEventListener('click', () => {
    const idx = HEAT_KEYS.indexOf(btn.dataset.pickHeat);
    if (idx >= 0) setDrum(idx);
    $('#calc')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Показан тип: ${HEAT_TYPES[state.heat].name}`);
  }));

  $('#citySelect')?.addEventListener('change', (e) => { state.city = e.target.value; updateUI(); });
  $('#copySpecBtn')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(buildOrderText()); showToast('Расчёт скопирован в буфер'); }
    catch { showToast('Готово · отправьте расчёт в Telegram'); }
  });

  const baWrap = $('#baWrap');
  const baClip = $('#baClip');
  const baLine = $('#baLine');
  const baHandle = $('#baHandle');
  const baBeforeImg = $('#baBeforeImg');
  const baAfterImg = $('#baAfterImg');
  const baLabelLeft = $('#baLabelLeft');
  const baLabelRight = $('#baLabelRight');

  function syncBaImgWidth() { if (baWrap && baBeforeImg) baBeforeImg.style.width = `${baWrap.clientWidth}px`; }
  function setBaPct(pct) {
    const c = Math.max(6, Math.min(94, pct));
    if (baClip) baClip.style.width = `${c}%`;
    if (baLine) baLine.style.left = `${c}%`;
    if (baHandle) baHandle.style.left = `${c}%`;
  }
  if (baWrap) {
    let baDown = false;
    const move = (clientX) => { const r = baWrap.getBoundingClientRect(); setBaPct(((clientX - r.left) / r.width) * 100); };
    baWrap.addEventListener('pointerdown', (e) => { baDown = true; baWrap.setPointerCapture?.(e.pointerId); move(e.clientX); });
    baWrap.addEventListener('pointermove', (e) => { if (baDown) move(e.clientX); });
    baWrap.addEventListener('pointerup', () => { baDown = false; });
    window.addEventListener('resize', syncBaImgWidth);
    syncBaImgWidth();
    setBaPct(50);
  }

  $$('[data-ba-preset]').forEach((btn) => btn.addEventListener('click', () => {
    const p = BA_PRESETS[btn.dataset.baPreset];
    if (!p) return;
    haptic();
    $$('[data-ba-preset]').forEach((b) => b.classList.toggle('is-on', b === btn));
    if (baBeforeImg && SCENES[p.before]) baBeforeImg.src = SCENES[p.before];
    if (baAfterImg && SCENES[p.after]) baAfterImg.src = SCENES[p.after];
    if (baLabelLeft) baLabelLeft.textContent = p.left;
    if (baLabelRight) baLabelRight.textContent = p.right;
    setBaPct(50);
  }));

  $$('.faq-item').forEach((item) => {
    $('.faq-q', item)?.addEventListener('click', () => {
      haptic();
      const willOpen = !item.classList.contains('is-open');
      $$('.faq-item').forEach((x) => x.classList.remove('is-open'));
      if (willOpen) item.classList.add('is-open');
    });
  });

  renderDrum();
  updateUI();
})();
