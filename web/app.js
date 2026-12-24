// TAAL Live Interface Engine
// Connects every metric, animation, and form directly to the real Python + SQLite math backend.
(function () {
  const VALID_TABS = ['overview', 'dpi', 'cascade', 'twin', 'systems', 'places', 'validation', 'data', 'problem', 'math'];
  const VALID_THEMES = ['nic-classic', 'forest-civic', 'royal-plum', 'midnight-gov'];
  const THEME_STORAGE_KEY = 'taal_theme_v3';
  const FONT_SCALE_KEY = 'taal_font_scale';

  const CORRIDOR_MEDIA = {
    'chandni-chowk-red-fort': {
      hero: 'images/red-fort.jpg',
      banner: 'images/chandni-chowk.jpg',
      title: 'Red Fort · Lahore Gate',
      sub: 'Old Delhi · Sound & Light Exit Pilot',
    },
    'akshardham-water-show': {
      hero: 'images/akshardham.jpg',
      banner: 'images/akshardham.jpg',
      title: 'Akshardham Complex',
      sub: 'East Delhi · Evening Water Show Exit',
    },
    'india-gate-evening': {
      hero: 'images/india-gate.jpg',
      banner: 'images/india-gate.jpg',
      title: 'India Gate · Kartavya Path',
      sub: 'Central Delhi · Post-Heat Promenade',
    },
  };

  const root = document.documentElement;
  const API_BASE = '';

  const state = {
    corridors: [],
    activeCorridorId: 'chandni-chowk-red-fort',
    mode: 'unison',
    compliance: 0.60,
    ambientTemp: 46.0,
    analysis: null,
    selectedFile: null,
    // Animated Kuramoto clock state
    particles: [],
    targetHist: new Array(24).fill(0),
    currentHist: new Array(24).fill(0),
    targetVecR: 0.0,
    currentVecR: 0.0,
    targetVecPsi: 0.0,
    currentVecPsi: 0.0,
    rippleAlpha: 0.0,
    rippleRadius: 0.0,
    displayWinR: 0.0,
    displayPsiText: '00:00',
    activeTab: 'overview',
    bimodalDemo: false,
    baselineVecR: 0.87,
    baselineVecPsi: 0.0,
    analysisSeq: 0,
    analysisAbort: null,
  };
  window.TAAL_STATE = state;

  // Seed 140 smooth particle tracks (positions come from real backend particle_phases_rad!)
  for (let i = 0; i < 140; i++) {
    state.particles.push({
      current: 5.5,
      target: 5.5,
      wave: i % 4,
      jitter: (Math.sin(i * 12.9898) * 43758.5453) % 1,
    });
  }

  // ---------------- Utility Helpers ----------------
  function cssVar(name) {
    return getComputedStyle(root).getPropertyValue(name).trim();
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function shortestAngleDelta(from, to) {
    let diff = (to - from) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  function triggerRipple() {
    state.rippleRadius = 18;
    state.rippleAlpha = 0.65;
  }

  function formatSourceLabel(src) {
    switch (src) {
      case 'csv_upload': return 'Real CSV Data';
      case 'json_upload': return 'Real JSON Data';
      case 'live_api': return 'Live API Feed';
      default: return 'Model Baseline';
    }
  }

  // ---------------- Theme Switcher ----------------
  const themeButtons = document.querySelectorAll('[data-theme-set]');

  function applyTheme(theme) {
    const next = VALID_THEMES.includes(theme) ? theme : 'nic-classic';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (_) {}
    themeButtons.forEach((btn) => {
      const isActive = btn.dataset.themeSet === next;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
    if (state.analysis) drawQueueChart(state.analysis.queue.queue_series, state.analysis.effective_capacity.threshold_queue);
  }

  let savedTheme = 'nic-classic';
  try { savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'nic-classic'; } catch (_) {}
  applyTheme(savedTheme);
  themeButtons.forEach((btn) => btn.addEventListener('click', () => applyTheme(btn.dataset.themeSet)));

  // ---------------- Accessibility Font Scale (A- / A / A+) ----------------
  const scaleButtons = document.querySelectorAll('[data-font-scale]');
  function applyFontScale(scale) {
    const val = Math.max(0.85, Math.min(1.18, Number(scale) || 1));
    root.style.setProperty('--page-font-scale', String(val));
    try { localStorage.setItem(FONT_SCALE_KEY, String(val)); } catch (_) {}
    scaleButtons.forEach((btn) => {
      btn.classList.toggle('active', Math.abs(Number(btn.dataset.fontScale) - val) < 0.01);
    });
  }
  let savedScale = 1;
  try { savedScale = Number(localStorage.getItem(FONT_SCALE_KEY)) || 1; } catch (_) {}
  applyFontScale(savedScale);
  scaleButtons.forEach((btn) => btn.addEventListener('click', () => applyFontScale(btn.dataset.fontScale)));

  // ---------------- Scroll Effects (Progress Bar + Reveal Observer) ----------------
  const scrollProgress = document.getElementById('scrollProgress');
  function updateScrollBar() {
    if (!scrollProgress) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    scrollProgress.style.transform = `scaleX(${ratio})`;
  }
  window.addEventListener('scroll', updateScrollBar, { passive: true });
  updateScrollBar();

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
        }
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
  );

  function observeRevealsIn(container) {
    container.querySelectorAll('.reveal').forEach((el) => {
      el.classList.remove('is-visible');
      revealObserver.observe(el);
    });
    // Guarantee above-the-fold items animate in immediately on tab switch
    requestAnimationFrame(() => {
      container.querySelectorAll('.reveal').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 40) el.classList.add('is-visible');
      });
    });
  }

  // ---------------- Tab Navigation ----------------
  const navTabs = Array.from(document.querySelectorAll('.nav-tab, .nav-side-btn'));
  const viewSections = Array.from(document.querySelectorAll('.view-section'));
  const navLinks = document.getElementById('navLinks');
  const menuToggle = document.getElementById('menuToggle');

  function activateTab(tabId, updateHash = true) {
    const target = VALID_TABS.includes(tabId) ? tabId : 'overview';
    state.activeTab = target;

    navTabs.forEach((tab) => {
      const isActive = tab.dataset.tab === target;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    let activeSection = null;
    viewSections.forEach((section) => {
      const show = section.id === `view-${target}`;
      section.classList.toggle('active', show);
      if (show) activeSection = section;
    });

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }

    if (navLinks) navLinks.classList.remove('open');
    if (menuToggle) menuToggle.setAttribute('aria-expanded', 'false');

    cancelProblemAutoScroll();
    if (target === 'problem') {
      dismissProblemSpotter(true);
      if (!window.TAAL_JOURNEY?.isActive?.()) {
        window.scrollTo({ top: 0, behavior: 'auto' });
        scheduleProblemFlowchartScroll();
      }
    } else {
      // Legacy #problemSpotter stays permanently hidden; journey.js owns all callouts.
      if (problemSpotter) problemSpotter.hidden = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    updateScrollBar();
    if (activeSection) observeRevealsIn(activeSection);
    if (target === 'data') {
      loadIngestLogs();
    }
    if (target === 'dpi' && state.analysis) {
      drawQueueChart(state.analysis.queue.queue_series, state.analysis.effective_capacity.threshold_queue);
      kickKuramotoLoop();
    }
    if (target === 'overview') {
      kickOverviewPulseLoop();
    }
    const navEl = document.getElementById('navLinks');
    const actBtn = navEl?.querySelector(`.nav-tab[data-tab="${target}"]`);
    window.TAAL_MOTION?.syncNavIndicator(navEl, actBtn);
    requestAnimationFrame(() => window.TAAL_MOTION?.refreshAllSegmentedIndicators());
    window.dispatchEvent(new CustomEvent('taal:tabchange', { detail: { tab: target } }));
  }

  navTabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activateTab(tab.dataset.tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = navTabs[(idx + 1) % navTabs.length];
        next.focus();
        activateTab(next.dataset.tab);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = navTabs[(idx - 1 + navTabs.length) % navTabs.length];
        prev.focus();
        activateTab(prev.dataset.tab);
      }
    });
  });

  document.querySelectorAll('[data-jump], [data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      activateTab(el.dataset.jump || el.dataset.nav);
    });
  });

  if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  // ---------------- API Calls ----------------
  async function apiFetch(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function loadCorridors(selectId = null) {
    const data = await apiFetch('/api/corridors');
    state.corridors = data.corridors || [];
    if (selectId && state.corridors.some((c) => c.id === selectId)) {
      state.activeCorridorId = selectId;
    } else if (!state.corridors.some((c) => c.id === state.activeCorridorId) && state.corridors.length) {
      state.activeCorridorId = state.corridors[0].id;
    }

    const selectEl = document.getElementById('corridorSelect');
    if (selectEl) {
      selectEl.innerHTML = state.corridors
        .map((c) => `<option value="${c.id}" ${c.id === state.activeCorridorId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
        .join('');
    }

    renderSavedPlaces();
    await loadAnalysis();
  }

  async function loadAnalysis() {
    const seq = ++state.analysisSeq;
    if (state.analysisAbort) state.analysisAbort.abort();
    const ctrl = new AbortController();
    state.analysisAbort = ctrl;
    const url = `/api/corridors/${encodeURIComponent(state.activeCorridorId)}/analysis?mode=${state.mode}&compliance=${state.compliance.toFixed(2)}&ambient=${state.ambientTemp.toFixed(1)}`;
    try {
      const data = await apiFetch(url, { signal: ctrl.signal });
      if (seq !== state.analysisSeq) return; // Discard stale out-of-order response
      state.analysis = data;
      applyAnalysisToUI(data);
      triggerRipple();
    } catch (err) {
      if (err.name === 'AbortError') return;
      throw err;
    }
  }

  async function loadIngestLogs() {
    try {
      const data = await apiFetch('/api/ingest/logs');
      const body = document.getElementById('ingestLogBody');
      if (!body) return;
      if (!data.logs || !data.logs.length) {
        body.innerHTML = '<tr><td colspan="7">No uploads or API events ingested yet.</td></tr>';
        return;
      }
      body.innerHTML = data.logs
        .map((row) => `
          <tr>
            <td><strong>${escapeHtml(row.corridor_id)}</strong></td>
            <td><span class="tag">${escapeHtml(row.source.toUpperCase())}</span></td>
            <td>${row.records_accepted}</td>
            <td>${Math.round(row.total_count).toLocaleString()}</td>
            <td>${row.pii_fields_stripped.length ? escapeHtml(row.pii_fields_stripped.join(', ')) : 'None'}</td>
            <td>${row.dp_epsilon != null ? row.dp_epsilon : 'Off'}</td>
            <td>${escapeHtml(row.notes || '—')}</td>
          </tr>
        `)
        .join('');
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------------- Bind Real Backend Math to Every View ----------------
  function applyAnalysisToUI(d) {
    const c = d.corridor;
    const kw = d.kuramoto_window;
    const k24 = d.kuramoto_24h;
    const q = d.queue;
    const cas = d.cascade;
    const th = cas.thermal;
    const eff = d.effective_capacity;
    const cmp = d.comparison;
    const reg = d.regression;
    const sh = d.resident_shield;
    const isReal = d.data_source !== 'model_baseline';

    // Nav & Header
    setText('navCorridorSub', c.name);
    const media = CORRIDOR_MEDIA[c.id] || {
      hero: 'images/chandni-chowk.jpg',
      banner: 'images/chandni-chowk.jpg',
      title: c.name,
      sub: c.zone || 'Custom Municipal Corridor',
    };
    const heroImg = document.getElementById('heroCorridorImg');
    if (heroImg && heroImg.getAttribute('src') !== media.hero) heroImg.setAttribute('src', media.hero);
    const casPhoto = document.getElementById('cascadePhoto');
    if (casPhoto && casPhoto.getAttribute('src') !== media.hero) casPhoto.setAttribute('src', media.hero);
    const twinImg = document.getElementById('twinBannerImg');
    if (twinImg && twinImg.getAttribute('src') !== media.banner) twinImg.setAttribute('src', media.banner);
    setText('heroImgTitle', media.title);
    setText('heroImgSub', media.sub);
    setText('twinBannerTitle', `${c.name} — live Baseline vs. TAAL comparison on identical seed and demand.`);
    const badge = document.getElementById('dataSourceBadge');
    if (badge) {
      badge.textContent = isReal ? `${formatSourceLabel(d.data_source)} (${d.event_count_records} ${d.event_count_records === 1 ? 'row' : 'rows'})` : 'Model Baseline';
      badge.classList.toggle('real-data', isReal);
    }
    const hdrChip = document.getElementById('headerSourceChip');
    if (hdrChip) {
      hdrChip.textContent = isReal ? `● ${formatSourceLabel(d.data_source)}` : '● Synthetic SQLite';
    }

    const modeNote = document.getElementById('modeNote');
    if (modeNote) {
      modeNote.textContent = d.mode === 'unison'
        ? `Lockstep exit pulse (${d.total_visitors.toLocaleString()} visitors, ${c.event_time}).`
        : `${c.num_waves} staggered waves, ${c.wave_gap_min}m apart (${Math.round(d.compliance * 100)}% compliance).`;
    }
    const heroLead = document.getElementById('heroLeadDesc');
    if (heroLead) {
      heroLead.innerHTML = `Destinations choke when <strong>${d.total_visitors.toLocaleString()} visitors</strong> act at the exact same minute. Watch the same modeled crowd shift from one synchronized spike into staggered calm waves.`;
    }

    // Curl snippet reflects active corridor
    const curl = document.getElementById('curlSnippet');
    if (curl) {
      curl.textContent = `curl -X POST ${window.location.origin}/api/ingest/events \\\n  -H "Content-Type: application/json" \\\n  -d '{"corridor_id":"${c.id}","events":[{"timestamp":"${c.event_time}","node":"main_gate","count":450}]}'`;
    }

    // Report download link
    const dlBtn = document.getElementById('downloadReportBtn');
    if (dlBtn) dlBtn.href = `/api/corridors/${encodeURIComponent(c.id)}/report`;

    // KPI Cards (smooth spring counter transitions with tabular numerals!)
    const anim = window.TAAL_MOTION?.animateNumber;
    if (anim) {
      anim(document.getElementById('valDpi'), kw.r, (v) => v.toFixed(2));
      anim(document.getElementById('valGate'), q.peak_wait_min, (v) => `${v.toFixed(1)} min`);
      anim(document.getElementById('valFeeder'), th.loading_pct_derated, (v) => `${v.toFixed(1)}%`);
    } else {
      setText('valDpi', kw.r.toFixed(2));
      setText('valGate', `${q.peak_wait_min.toFixed(1)} min`);
      setText('valFeeder', `${th.loading_pct_derated.toFixed(1)}%`);
    }
    setText('capDpi', kw.r > 0.65 ? 'High phase synchrony' : (kw.r > 0.4 ? 'Moderate spread' : 'Low synchrony (calm)'));
    setBar('barDpi', Math.round(kw.r * 100), kw.r > 0.65 ? 'alert' : (kw.r > 0.4 ? 'warning' : 'success'));

    setText('capGate', `Peak queue: ${Math.round(q.peak_queue).toLocaleString()} people`);
    setBar('barGate', Math.min(100, Math.round((q.peak_wait_min / 25) * 100)), q.peak_wait_min > 10 ? 'alert' : (q.peak_wait_min > 3 ? 'warning' : 'success'));

    setText('capFeeder', `${Math.round(th.load_kva)} / ${Math.round(th.derated_kva)} kVA (derated)`);
    setBar('barFeeder', Math.min(100, Math.round(th.loading_pct_derated)), th.is_overload ? 'alert' : (th.loading_pct_derated > 80 ? 'warning' : 'success'));

    const capLabel = eff.gain_pct >= 0 ? `+${eff.gain_pct.toFixed(1)}%` : `${eff.gain_pct.toFixed(1)}%`;
    setText('valCapacity', d.mode === 'polyrhythm' ? capLabel : `${eff.baseline_visitors.toLocaleString()}`);
    setText('capCapacity', d.mode === 'polyrhythm' ? `${eff.polyrhythm_visitors.toLocaleString()} served vs ${eff.baseline_visitors.toLocaleString()}` : `Max before Q > ${eff.threshold_queue}`);
    setBar('barCapacity', d.mode === 'polyrhythm' ? Math.min(100, 50 + eff.gain_pct * 0.5) : 50, d.mode === 'polyrhythm' ? 'success' : 'warning');

    setText('valShield', sh.auto_veto_triggered ? 'Veto ON' : 'Nominal');
    const shieldEl = document.getElementById('valShield');
    if (shieldEl) shieldEl.className = `kpi-value ${sh.auto_veto_triggered ? 'text-danger' : 'text-success'}`;
    setText('capShield', `Est. noise ${sh.estimated_noise_db} dB · Δ=${sh.burden_delta}`);
    setBar('barShield', 100, sh.auto_veto_triggered ? 'alert' : 'success');

    // Observatory Panel (Feature 1)
    setText('dpiTag', isReal ? `Feature 1 · ${formatSourceLabel(d.data_source)}` : 'Feature 1 · Live Math');
    setText('obsWinR', kw.r.toFixed(3));
    setText('obsDayR', k24.r.toFixed(3));
    setText('obsPsi', k24.mean_time);
    setText('obsVar', kw.circular_variance.toFixed(3));
    setText('obsN', d.total_visitors.toLocaleString());
    setText('obsHhi', `${d.herding.hhi.toFixed(3)} ${d.herding.herding_risk ? '(Risk)' : '(OK)'}`);

    // Keep baseline vector for comparison overlay on DPI dial
    if (d.mode === 'unison') {
      state.baselineVecR = kw.r;
      state.baselineVecPsi = kw.psi_rad;
    }

    // Cool-corridor interactive heat bars (Places view)
    const openT = Number(d.ambient_temp_c || 46) + 3.5;
    const shadeT = Number(d.ambient_temp_c || 46) - 6.2;
    const openBar = document.getElementById('coolOpenBar');
    const shadeBar = document.getElementById('coolShadeBar');
    if (openBar) openBar.style.width = `${Math.min(100, Math.max(20, (openT / 55) * 100))}%`;
    if (shadeBar) shadeBar.style.width = `${Math.min(100, Math.max(15, (shadeT / 55) * 100))}%`;

    // Overview pulse badge update (don't clobber live auto-cycle badge while auto-playing)
    const pBadge = document.getElementById('pulseStageBadge');
    const pMeta = document.getElementById('pulseStageMeta');
    if (pBadge && !opAutoPlay) {
      pBadge.textContent = d.mode === 'unison' ? `UNISON · R=${kw.r.toFixed(2)}` : `POLYRHYTHM · R=${kw.r.toFixed(2)}`;
    }
    if (pMeta) pMeta.textContent = `${d.total_visitors.toLocaleString()} visitors · Peak Q ${Math.round(q.peak_queue).toLocaleString()}`;

    if (!state.bimodalDemo) {
      // Compute approximate R2 from histogram when not in bimodal demo
      const hist = kw.histogram && kw.histogram.length === 24 ? kw.histogram : new Array(24).fill(0);
      let c2 = 0, s2 = 0, wSum = 0;
      hist.forEach((v, idx) => {
        const ang = (idx / 24) * Math.PI * 2;
        c2 += v * Math.cos(2 * ang);
        s2 += v * Math.sin(2 * ang);
        wSum += v;
      });
      const r2Approx = wSum > 0 ? Math.hypot(c2, s2) / wSum : 0;
      setText('obsR2', r2Approx.toFixed(3));
      const bBox = document.getElementById('bimodalAlertBox');
      if (bBox) bBox.style.display = 'none';

      // Feed real 60-min pacemaker-window animation targets to Kuramoto Canvas
      state.targetVecR = kw.r;
      state.targetVecPsi = kw.psi_rad;
      state.displayWinR = kw.r;
      state.displayPsiText = k24.mean_time;
      state.targetHist = hist;

      const pList = d.particle_phases_rad || [];
      if (pList.length) {
        state.particles.forEach((p, idx) => {
          const src = pList[idx % pList.length];
          p.target = src.phase;
          p.wave = src.wave;
        });
      }
    }

    // Queue chart
    setText('queueOverloadTag', `${q.overload_minutes} min overload`);
    setText('queueSummary', `Peak inflow: ${q.peak_inflow_per_min}/min vs gate capacity ${c.gate_capacity_per_min}/min · Peak queue: ${Math.round(q.peak_queue).toLocaleString()} people · Max wait: ${q.peak_wait_min} min.`);
    drawQueueChart(q.queue_series, eff.threshold_queue);

    // View 2: Cascade & Twin
    setText('cascadeSubtitle', `${c.name} — propagation from ${c.event_time} release to feeder thermal peak.`);
    setText('casRelease', `${d.total_visitors.toLocaleString()} visitors exiting ${c.name} (${d.mode}).`);
    setText('casGate', `Peak inflow ${q.peak_inflow_per_min}/min · Max wait ${q.peak_wait_min} min.`);
    setText('casMetro', `Peak platform ${cas.peak_platform_people.toLocaleString()} people (${cas.metro_platform_density} p/m²).`);
    setText('casCharger', `E-rickshaw charging surge: ${cas.peak_charger_kw} kW peak.`);
    setText('casFeeder', `${th.load_kva} kVA peak (${th.loading_pct_derated}% of ${Math.round(th.derated_kva)} kVA derated).`);

    setText('twinTitle', `${c.name} Twin`);
    setText('mapVenueName', c.name);
    setText('mapRedFort', `Crowd: ${d.total_visitors.toLocaleString()}`);
    setText('mapGate', `Wait: ${q.peak_wait_min} min`);
    setText('mapPrimaryStation', c.primary_station);
    setText('mapMetro', `Density: ${cas.metro_platform_density} p/m²`);
    setText('mapLane1', c.protected_lanes[0] || 'Residential Lane A');
    setText('mapLane2', c.protected_lanes[1] || 'Residential Lane B');
    setText('mapNoiseChip', `EST: ${sh.estimated_noise_db} dB`);
    setText('mapBattery', cas.bess_shave_active_kw > 0 ? `BESS: -${cas.bess_shave_active_kw} kW` : 'BESS: Standby');
    const sc = document.getElementById('shieldCallout');
    if (sc) {
      sc.className = `callout ${sh.auto_veto_triggered ? '' : 'success'}`;
      sc.innerHTML = sh.auto_veto_triggered
        ? `<strong>Auto-Veto Triggered:</strong> ${sh.curfew_active ? 'Curfew active (22:00–06:00). ' : ''}${th.is_overload ? 'Transformer thermal overload detected. ' : ''}${sh.estimated_noise_db > 55 ? `Estimated noise ${sh.estimated_noise_db} dB exceeds 55 dB limit.` : ''} Diverting away from residential lanes.`
        : `<strong>Resident Shield Clear:</strong> Estimated noise ${sh.estimated_noise_db} dB (limit 55 dB), zero spillover onto ${escapeHtml(c.protected_lanes.join(' & ') || 'residential lanes')}.`;
    }

    // View 3: Transit & Energy
    setText('sysPrimaryName', c.primary_station);
    setText('sysAltName', c.alternate_station);
    setText('sysPrimaryPeople', `${cas.peak_platform_people.toLocaleString()} people`);
    setText('sysPrimaryDensity', `${cas.metro_platform_density} p/m²`);
    const pStat = document.getElementById('sysPrimaryStatus');
    if (pStat) {
      const crowded = cas.metro_platform_density > 1.8;
      pStat.textContent = crowded ? 'Crowded' : 'Manageable';
      pStat.className = `station-badge ${crowded ? 'badge-danger' : 'badge-success'}`;
    }
    setText('sysModeLabel', d.mode === 'polyrhythm' ? 'Polyrhythm Active' : 'Unison Baseline');
    setText('sysTransitCallout', `With ${d.mode} exits at ${c.name}, redirecting part of the surge to ${c.alternate_station} with Phase Credits cuts single-station platform crowding.`);

    setText('thAmbient', `${th.ambient_temp_c.toFixed(1)}°C`);
    setText('thDeratePct', `-${th.derating_pct}% capacity loss`);
    setText('thDeratedKva', `${Math.round(th.derated_kva)} kVA`);
    setText('thRatedKva', `of ${Math.round(th.rated_kva)} kVA rated`);
    setText('thHotspot', `${th.hot_spot_temp_c.toFixed(1)}°C`);
    setText('thTopOil', `Top-oil ${th.top_oil_temp_c.toFixed(1)}°C`);
    setText('thAging', `${th.aging_factor.toFixed(2)}×`);
    setText('thLimitTime', th.is_overload ? `~${th.time_to_limit_min} min margin` : 'Within safe limit');
    const hsEl = document.getElementById('thHotspot');
    if (hsEl) hsEl.className = `mini-stat-value ${th.hot_spot_temp_c > 110 ? 'text-danger' : 'text-success'}`;

    const thCall = document.getElementById('thStatusCallout');
    if (thCall) {
      thCall.className = `callout ${th.is_overload ? '' : 'success'}`;
      thCall.innerHTML = th.is_overload
        ? `<strong>Thermal Overload Risk:</strong> Load ${th.load_kva} kVA exceeds derated ${th.derated_kva} kVA limit at ${th.ambient_temp_c}°C. Arrhenius aging is <strong>${th.aging_factor}×</strong> normal rate — trigger BESS peak shaving.`
        : `<strong>Transformer Safe:</strong> Load ${th.load_kva} kVA stays within derated ${th.derated_kva} kVA capacity (hot-spot ${th.hot_spot_temp_c}°C ≤ 110°C limit).`;
    }

    // View 4: Cool-Corridor responds to live ambient temp slider
    const openPerc = (th.ambient_temp_c + 3.5).toFixed(1);
    const shadePerc = (th.ambient_temp_c - 6.2).toFixed(1);
    const coolOpen = document.getElementById('coolOpenTemp');
    const coolShade = document.getElementById('coolShadeTemp');
    if (coolOpen) coolOpen.innerHTML = `${openPerc}°C <span>perceived</span>`;
    if (coolShade) coolShade.innerHTML = `${shadePerc}°C <span>perceived (-9.7°C vs open)</span>`;

    // View 5: OLS Regression & Scorecard
    setText('scorecardPlaceTag', c.name);
    // Live formula pills inside "How Math Works"
    setText('mathDataBadge', isReal ? formatSourceLabel(d.data_source) : 'Model Baseline');
    setText('mLiveDpi', `Live R(t): ${kw.r.toFixed(3)} (${d.mode})`);
    setText('mLivePsi', `Live Ψ: ${k24.mean_time}  |  1−R: ${kw.circular_variance.toFixed(3)}`);
    setText('mLiveQueue', `Live Peak Q: ${Math.round(q.peak_queue)}  |  Wait: ${q.peak_wait_min} min`);
    setText('mLiveCap', `Live Gain: +${eff.gain_pct.toFixed(1)}% (${eff.baseline_visitors} → ${eff.polyrhythm_visitors})`);
    setText('mLiveTherm', `Live Safe Limit: ${Math.round(th.derated_kva)} kVA @ ${th.ambient_temp_c}°C`);
    if (reg && reg.sufficient_data) {
      setText('mLiveOls', `Live ΔR²: +${reg.delta_r2.toFixed(3)} (${reg.rmse_reduction_pct.toFixed(1)}% lower RMSE)`);
    }
    if (reg && reg.sufficient_data) {
      setText('regSourceTag', reg.source === 'ingested_windows' ? `Real Windows (n=${reg.n_windows})` : `Simulated Check (n=${reg.n_windows})`);
      setText('regAR2', `R² = ${reg.model_a.r2.toFixed(3)}`);
      setText('regAMeta', `RMSE ${reg.model_a.rmse.toFixed(2)} · AIC ${reg.model_a.aic.toFixed(1)}`);
      setText('regBR2', `R² = ${reg.model_b.r2.toFixed(3)}`);
      setText('regBMeta', `RMSE ${reg.model_b.rmse.toFixed(2)} · AIC ${reg.model_b.aic.toFixed(1)}`);
      setText('regDeltaR2', `+${reg.delta_r2.toFixed(3)} R²`);
      setText('regRmseRed', `${reg.rmse_reduction_pct.toFixed(1)}% error drop · ΔAIC ${reg.delta_aic}`);
    }

    const body = document.getElementById('scorecardBody');
    if (body) {
      body.innerHTML = `
        <tr>
          <td><strong>Window DPI R(t)</strong></td>
          <td>Synchrony broken across exit waves</td>
          <td>R = ${cmp.unison_dpi.toFixed(3)}</td>
          <td>R = ${cmp.polyrhythm_dpi.toFixed(3)}</td>
          <td><span class="status-pass">−${cmp.dpi_drop.toFixed(3)} drop</span></td>
        </tr>
        <tr>
          <td><strong>Peak Gate Wait</strong></td>
          <td>Queue time at ${escapeHtml(c.name)}</td>
          <td>${cmp.unison_wait_min.toFixed(2)} min</td>
          <td>${cmp.polyrhythm_wait_min.toFixed(2)} min</td>
          <td><span class="status-pass">${Math.round(cmp.unison_peak_queue)} → ${Math.round(cmp.polyrhythm_peak_queue)} queue</span></td>
        </tr>
        <tr>
          <td><strong>Feeder Loading (Derated)</strong></td>
          <td>11kV load at ${th.ambient_temp_c}°C ambient</td>
          <td>${cmp.unison_feeder_derated_pct.toFixed(1)}%</td>
          <td>${cmp.polyrhythm_feeder_derated_pct.toFixed(1)}%</td>
          <td><span class="status-pass">${cmp.polyrhythm_feeder_derated_pct <= 100 ? 'Protected' : 'Needs More BESS'}</span></td>
        </tr>
        <tr>
          <td><strong>Effective Capacity</strong></td>
          <td>Max crowd with Q ≤ ${eff.threshold_queue}</td>
          <td>${eff.baseline_visitors.toLocaleString()}</td>
          <td>${eff.polyrhythm_visitors.toLocaleString()}</td>
          <td><span class="status-pass">${eff.gain_pct >= 0 ? '+' : ''}${eff.gain_pct.toFixed(1)}%</span></td>
        </tr>
        <tr>
          <td><strong>Anti-Herding (HHI)</strong></td>
          <td>Diversity across exit waves</td>
          <td>HHI = 1.000</td>
          <td>HHI = ${cmp.polyrhythm_hhi.toFixed(3)}</td>
          <td><span class="status-pass">Entropy ${(cmp.polyrhythm_entropy * 100).toFixed(0)}%</span></td>
        </tr>
      `;
    }
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function setBar(id, pct, variant) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.width = `${Math.max(3, Math.min(100, pct))}%`;
    el.className = `bar-fill ${variant}`;
  }

  // ---------------- Controls Wiring ----------------
  document.getElementById('btnUnison')?.addEventListener('click', () => {
    state.mode = 'unison';
    setOverviewAutoPlay(false);
    document.getElementById('btnUnison').classList.add('active');
    document.getElementById('btnPolyrhythm').classList.remove('active');
    document.getElementById('btnUnison').setAttribute('aria-pressed', 'true');
    document.getElementById('btnPolyrhythm').setAttribute('aria-pressed', 'false');
    window.TAAL_MOTION?.refreshAllSegmentedIndicators();
    setText('modeNote', 'Loading Unison baseline…');
    loadAnalysis().catch((e) => showToast(e.message));
  });

  document.getElementById('btnPolyrhythm')?.addEventListener('click', () => {
    state.mode = 'polyrhythm';
    setOverviewAutoPlay(false);
    document.getElementById('btnPolyrhythm').classList.add('active');
    document.getElementById('btnUnison').classList.remove('active');
    document.getElementById('btnPolyrhythm').setAttribute('aria-pressed', 'true');
    document.getElementById('btnUnison').setAttribute('aria-pressed', 'false');
    window.TAAL_MOTION?.refreshAllSegmentedIndicators();
    setText('modeNote', 'Loading Polyrhythm wave schedule…');
    loadAnalysis().catch((e) => showToast(e.message));
  });

  document.getElementById('corridorSelect')?.addEventListener('change', (e) => {
    state.activeCorridorId = e.target.value;
    const found = state.corridors.find((c) => c.id === state.activeCorridorId);
    if (found) {
      state.ambientTemp = found.ambient_temp_c;
      state.compliance = found.default_compliance;
      const sAmb = document.getElementById('sliderAmbient');
      const sComp = document.getElementById('sliderCompliance');
      if (sAmb) { sAmb.value = state.ambientTemp; setText('lblAmbient', `${state.ambientTemp}°C`); }
      if (sComp) { sComp.value = Math.round(state.compliance * 100); setText('lblCompliance', `${Math.round(state.compliance * 100)}%`); }
    }
    renderSavedPlaces();
    loadAnalysis().catch((err) => showToast(err.message));
  });

  let sliderDebounce = null;
  document.getElementById('sliderCompliance')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.compliance = val / 100;
    setText('lblCompliance', `${val}%`);
    clearTimeout(sliderDebounce);
    sliderDebounce = setTimeout(() => loadAnalysis().catch(() => {}), 90);
  });

  document.getElementById('sliderAmbient')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.ambientTemp = val;
    setText('lblAmbient', `${val}°C`);
    clearTimeout(sliderDebounce);
    sliderDebounce = setTimeout(() => loadAnalysis().catch(() => {}), 90);
  });

  // ---------------- Government Data Studio Wiring ----------------
  function renderSavedPlaces() {
    const wrap = document.getElementById('savedPlacesList');
    const countTag = document.getElementById('placeCountTag');
    if (countTag) countTag.textContent = `${state.corridors.length} Places`;
    if (!wrap) return;

    wrap.innerHTML = state.corridors
      .map((c) => `
        <div class="place-row ${c.id === state.activeCorridorId ? 'active' : ''}">
          <div>
            <strong>${escapeHtml(c.name)}</strong>
            <div class="place-row-meta">${escapeHtml(c.zone)} · ${c.crowd_size.toLocaleString()} crowd · ${c.ingested_event_rows || 0} ingested rows</div>
          </div>
          <div class="btn-row">
            <button class="btn-secondary" data-open-place="${c.id}">Open</button>
            ${c.is_builtin ? '' : `<button class="btn-danger-ghost" data-del-place="${c.id}">Delete</button>`}
          </div>
        </div>
      `)
      .join('');

    wrap.querySelectorAll('[data-open-place]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCorridorId = btn.dataset.openPlace;
        const sel = document.getElementById('corridorSelect');
        if (sel) sel.value = state.activeCorridorId;
        renderSavedPlaces();
        loadAnalysis().then(() => {
          showToast('Switched active corridor.');
          activateTab('overview');
        });
      });
    });

    wrap.querySelectorAll('[data-del-place]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/corridors/${encodeURIComponent(btn.dataset.delPlace)}`, { method: 'DELETE' });
          showToast('Custom corridor deleted.');
          await loadCorridors();
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  document.getElementById('createCorridorForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const payload = {
      name: form.name.value.trim(),
      zone: form.zone.value.trim() || 'Custom Municipal Zone',
      event_time: form.event_time.value || '20:30',
      crowd_size: Number(form.crowd_size.value),
      spread_min: Number(form.spread_min.value),
      gate_capacity_per_min: Number(form.gate_capacity_per_min.value),
      feeder_rated_kva: Number(form.feeder_rated_kva.value),
      metro_platform_area_m2: Number(form.metro_platform_area_m2.value),
      ambient_temp_c: Number(form.ambient_temp_c.value),
      num_waves: Number(form.num_waves.value),
      wave_gap_min: Number(form.wave_gap_min.value),
      protected_lanes: form.protected_lanes.value,
    };

    try {
      const res = await apiFetch('/api/corridors', { method: 'POST', body: JSON.stringify(payload) });
      form.reset();
      await loadCorridors(res.corridor.id);
      showToast(`Created "${res.corridor.name}" and computed live metrics!`);
      activateTab('overview');
    } catch (err) {
      showToast(`Error: ${err.message}`);
    }
  });

  // Dropzone & Upload
  const dropzone = document.getElementById('uploadDropzone');
  const fileInput = document.getElementById('fileInput');
  const dropLabel = document.getElementById('dropzoneLabel');

  // In-page confirmation modal (replaces native confirm())
  function openConfirm(title, message) {
    return new Promise((resolve) => {
      const modal = document.getElementById('confirmModal');
      if (!modal) { resolve(window.confirm(message)); return; }
      const t = document.getElementById('confirmTitle');
      const m = document.getElementById('confirmMessage');
      const ok = document.getElementById('confirmOk');
      const cancel = document.getElementById('confirmCancel');
      if (t) t.textContent = title;
      if (m) m.textContent = message;
      modal.hidden = false;
      const cleanup = (val) => {
        modal.hidden = true;
        ok.onclick = null;
        cancel.onclick = null;
        resolve(val);
      };
      ok.onclick = () => cleanup(true);
      cancel.onclick = () => cleanup(false);
    });
  }
  window.TAAL_CONFIRM = openConfirm;

  function setPipelineStep(stepNum) {
    document.querySelectorAll('#dataPipelineBar .pipe-step').forEach((el) => {
      const n = Number(el.dataset.step);
      el.classList.toggle('done', n < stepNum);
      el.classList.toggle('active', n === stepNum);
    });
  }

  const PII_RE = /^(name|full_?name|phone|mobile|email|aadhaar|aadhar|pan|ip|ip_?address|user_?id|device_?mac)$/i;

  async function previewSelectedFile(file) {
    const wrap = document.getElementById('csvPreviewWrap');
    const meta = document.getElementById('csvPreviewMeta');
    const tbl = document.getElementById('csvPreviewTable');
    if (!file || !wrap || !meta || !tbl) return;
    setPipelineStep(2);
    try {
      const raw = await file.text();
      let headers = [];
      let rows = [];
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed : (parsed.events || []);
        if (arr.length) {
          headers = Object.keys(arr[0]);
          rows = arr.slice(0, 6).map((obj) => headers.map((h) => String(obj[h] ?? '')));
        }
      } else {
        const lines = raw.split(/\r?\n/).filter((l) => l.trim());
        if (lines.length) {
          headers = lines[0].split(',').map((s) => s.trim());
          rows = lines.slice(1, 7).map((l) => l.split(',').map((s) => s.trim()));
        }
      }
      const piiCols = headers.filter((h) => PII_RE.test(h));
      meta.innerHTML = `Previewing <strong>${rows.length}</strong> sample rows · ${piiCols.length ? `<span class="pii-col-flag">PII flagged to strip: ${escapeHtml(piiCols.join(', '))}</span>` : '<span class="text-success">No common PII column names detected</span>'}`;
      tbl.innerHTML = `<thead><tr>${headers.map((h) => `<th class="${PII_RE.test(h) ? 'pii-col-flag' : ''}">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>`;
      wrap.style.display = 'block';
      setPipelineStep(3);
    } catch (err) {
      meta.innerHTML = `<span class="text-danger">Preview parse error: ${escapeHtml(err.message)}</span>`;
      tbl.innerHTML = '';
      wrap.style.display = 'block';
    }
  }

  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      state.selectedFile = e.target.files[0] || null;
      if (dropLabel) dropLabel.textContent = state.selectedFile ? `Selected: ${state.selectedFile.name}` : 'Click to choose a CSV / JSON file, or drag & drop here';
      if (state.selectedFile) previewSelectedFile(state.selectedFile);
    });
  }
  if (dropzone) {
    ['dragover', 'dragenter'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); }));
    dropzone.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) {
        state.selectedFile = f;
        if (dropLabel) dropLabel.textContent = `Selected: ${f.name}`;
        previewSelectedFile(f);
      }
    });
  }

  document.getElementById('btnUploadSubmit')?.addEventListener('click', async () => {
    if (!state.selectedFile) {
      showToast('Please select a CSV or JSON file first.');
      return;
    }
    const replace = document.getElementById('chkReplace')?.checked ?? true;
    if (replace) {
      const ok = await openConfirm('Replace existing events?', `Uploading "${state.selectedFile.name}" will replace all previously uploaded events for the active corridor. Continue?`);
      if (!ok) return;
    }
    setPipelineStep(4);
    try {
      const text = await state.selectedFile.text();
      const fmt = state.selectedFile.name.toLowerCase().endsWith('.json') ? 'json' : 'csv';
      const applyDp = document.getElementById('chkDp')?.checked || false;

      const res = await apiFetch('/api/ingest/upload', {
        method: 'POST',
        body: JSON.stringify({
          corridor_id: state.activeCorridorId,
          format: fmt,
          content: text,
          filename: state.selectedFile.name,
          apply_dp: applyDp,
          replace,
        }),
      });
      setPipelineStep(5);
      const box = document.getElementById('uploadResultBox');
      if (box) {
        box.style.display = 'block';
        box.className = 'callout success';
        box.innerHTML = `<strong>Uploaded ${res.records_accepted} rows (${res.total_count} visitors).</strong>${res.pii_fields_stripped.length ? ` Stripped PII fields: ${escapeHtml(res.pii_fields_stripped.join(', '))}.` : ' Zero PII columns matched.'}${res.dp_epsilon ? ` Laplace DP applied (ε=${res.dp_epsilon}).` : ''}`;
      }
      await loadCorridors(state.activeCorridorId);
      await loadIngestLogs();
      setPipelineStep(6);
      showToast('Document ingested and dashboard recalculated!');
    } catch (err) {
      showToast(`Upload failed: ${err.message}`);
      setPipelineStep(3);
    }
  });

  document.getElementById('btnClearEvents')?.addEventListener('click', async () => {
    const ok = await openConfirm('Reset corridor to model baseline?', 'This clears all uploaded CSV/JSON and API events for this corridor. Saved scenarios remain intact.');
    if (!ok) return;
    try {
      await apiFetch(`/api/corridors/${encodeURIComponent(state.activeCorridorId)}/clear-events`, { method: 'POST' });
      const box = document.getElementById('uploadResultBox');
      if (box) box.style.display = 'none';
      const prev = document.getElementById('csvPreviewWrap');
      if (prev) prev.style.display = 'none';
      setPipelineStep(1);
      await loadCorridors(state.activeCorridorId);
      showToast('Reset to corridor model baseline.');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('btnPushLiveBurst')?.addEventListener('click', async () => {
    try {
      const c = state.corridors.find((x) => x.id === state.activeCorridorId);
      const baseTime = (c?.event_time || '21:00').split(':');
      const baseH = Number(baseTime[0]) || 21;
      const baseM = Number(baseTime[1]) || 0;

      const events = [-4, -2, 0, 2, 4, 6, 8].map((offset) => {
        const totalMin = (baseH * 60 + baseM + offset + 1440) % 1440;
        const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
        const mm = String(totalMin % 60).padStart(2, '0');
        return {
          timestamp: `${hh}:${mm}`,
          node: offset <= 2 ? 'main_gate' : 'metro_concourse',
          event_type: offset <= 2 ? 'exit' : 'boarding',
          count: Math.round(180 + Math.random() * 420),
        };
      });

      await apiFetch('/api/ingest/events', {
        method: 'POST',
        body: JSON.stringify({
          corridor_id: state.activeCorridorId,
          events,
          apply_dp: document.getElementById('chkDp')?.checked || false,
          notes: 'Live edge-counter test burst',
        }),
      });
      await loadCorridors(state.activeCorridorId);
      await loadIngestLogs();
      showToast(`Pushed ${events.length} live edge events to backend!`);
    } catch (err) {
      showToast(err.message);
    }
  });

  // ---------------- Queue Trajectory Canvas ----------------
  function drawQueueChart(series, threshold) {
    const canvas = document.getElementById('queueCanvas');
    if (!canvas || !series || !series.length) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = { top: 14, right: 14, bottom: 24, left: 42 };
    const cw = w - pad.left - pad.right;
    const ch = h - pad.top - pad.bottom;
    const maxY = Math.max(threshold * 1.15, ...series, 100);

    const gridColor = cssVar('--border');
    const textColor = cssVar('--text-muted');
    const lineColor = state.mode === 'unison' ? cssVar('--danger') : cssVar('--success');
    const softColor = state.mode === 'unison' ? cssVar('--danger-soft') : cssVar('--success-soft');

    // Threshold line
    const ty = pad.top + ch * (1 - threshold / maxY);
    ctx.strokeStyle = cssVar('--warning');
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, ty);
    ctx.lineTo(w - pad.right, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = textColor;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round(threshold), pad.left - 6, ty + 3);
    ctx.fillText(Math.round(maxY), pad.left - 6, pad.top + 8);
    ctx.fillText('0', pad.left - 6, pad.top + ch);

    // Area + line
    ctx.beginPath();
    series.forEach((val, idx) => {
      const x = pad.left + (idx / Math.max(1, series.length - 1)) * cw;
      const y = pad.top + ch * (1 - val / maxY);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.lineTo(w - pad.right, pad.top + ch);
    ctx.lineTo(pad.left, pad.top + ch);
    ctx.closePath();
    ctx.fillStyle = softColor;
    ctx.fill();

    // X axis labels
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.fillText('0 min', pad.left + 14, h - 6);
    ctx.fillText(`${Math.round(series.length / 2)} min`, pad.left + cw / 2, h - 6);
    ctx.fillText(`${series.length} min`, w - pad.right - 16, h - 6);
  }

  // ---------------- Upgraded Animated Kuramoto Observatory Canvas ----------------
  const kCanvas = document.getElementById('kuramotoCanvas');
  const kCtx = kCanvas ? kCanvas.getContext('2d') : null;
  let animTime = 0;

  function drawKuramoto() {
    if (!kCtx || !kCanvas) return;
    animTime += 0.035;

    const w = kCanvas.width;
    const h = kCanvas.height;
    kCtx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 4;
    const R_MAIN = 122;

    const ringColor = cssVar('--canvas-ring');
    const tickColor = cssVar('--canvas-tick');
    const pivotColor = cssVar('--canvas-pivot');
    const dangerColor = cssVar('--danger');
    const successColor = cssVar('--success');
    const accentColor = cssVar('--accent');
    const textColor = cssVar('--text-primary');
    const mutedColor = cssVar('--text-muted');
    const waveColors = [cssVar('--wave-1'), cssVar('--wave-2'), cssVar('--wave-3'), cssVar('--wave-4')];

    // 1. Expanding mode-change / live-ingest shockwave ripple
    if (state.rippleAlpha > 0.01) {
      kCtx.beginPath();
      kCtx.arc(cx, cy, state.rippleRadius, 0, Math.PI * 2);
      kCtx.strokeStyle = state.mode === 'unison' ? dangerColor : successColor;
      kCtx.globalAlpha = state.rippleAlpha;
      kCtx.lineWidth = 2;
      kCtx.stroke();
      kCtx.globalAlpha = 1;
      state.rippleRadius += 3.2;
      state.rippleAlpha *= 0.94;
    }

    // 2. Concentric guide rings (R = 0.33, 0.66)
    [0.33, 0.66].forEach((frac) => {
      kCtx.beginPath();
      kCtx.arc(cx, cy, R_MAIN * frac, 0, Math.PI * 2);
      kCtx.strokeStyle = ringColor;
      kCtx.globalAlpha = 0.38;
      kCtx.lineWidth = 1;
      kCtx.setLineDash([3, 5]);
      kCtx.stroke();
    });
    kCtx.setLineDash([]);
    kCtx.globalAlpha = 1;

    // 3. Radial Angular Density Histogram Petals (real backend 24-bin distribution!)
    const bins = 24;
    const binAngle = (Math.PI * 2) / bins;
    for (let b = 0; b < bins; b++) {
      state.currentHist[b] += (state.targetHist[b] - state.currentHist[b]) * 0.1;
      const mag = state.currentHist[b];
      if (mag < 0.01) continue;
      const start = b * binAngle - Math.PI / 2;
      const end = start + binAngle * 0.82;
      const outer = R_MAIN + 8 + mag * 34;

      kCtx.beginPath();
      kCtx.arc(cx, cy, outer, start, end);
      kCtx.arc(cx, cy, R_MAIN + 6, end, start, true);
      kCtx.closePath();
      kCtx.fillStyle = state.mode === 'unison' ? dangerColor : accentColor;
      kCtx.globalAlpha = 0.22 + mag * 0.42;
      kCtx.fill();
    }
    kCtx.globalAlpha = 1;

    // 4. Outer clock ring & 24-hour markers
    kCtx.beginPath();
    kCtx.arc(cx, cy, R_MAIN, 0, Math.PI * 2);
    kCtx.strokeStyle = ringColor;
    kCtx.lineWidth = 2.5;
    kCtx.stroke();

    kCtx.fillStyle = tickColor;
    kCtx.font = '500 11px "JetBrains Mono", monospace';
    kCtx.textAlign = 'center';
    kCtx.textBaseline = 'middle';
    for (let m = 0; m < 60; m += 10) {
      const ang = (m / 60) * Math.PI * 2 - Math.PI / 2;
      const tx = cx + (R_MAIN + 50) * Math.cos(ang);
      const ty = cy + (R_MAIN + 50) * Math.sin(ang);
      kCtx.fillText(`+${m}m`, tx, ty);

      // Tick mark
      kCtx.beginPath();
      kCtx.moveTo(cx + (R_MAIN - 4) * Math.cos(ang), cy + (R_MAIN - 4) * Math.sin(ang));
      kCtx.lineTo(cx + (R_MAIN + 4) * Math.cos(ang), cy + (R_MAIN + 4) * Math.sin(ang));
      kCtx.strokeStyle = ringColor;
      kCtx.lineWidth = 1.5;
      kCtx.stroke();
    }

    // 5. Smooth shortest-arc particles
    for (const p of state.particles) {
      p.current += shortestAngleDelta(p.current, p.target) * 0.09;
      const wobble = Math.sin(animTime * 1.4 + p.wave * 1.7 + p.jitter * 6.0) * 1.8;
      const rad = R_MAIN - 14 + p.jitter * 10 + wobble;
      const px = cx + rad * Math.cos(p.current - Math.PI / 2);
      const py = cy + rad * Math.sin(p.current - Math.PI / 2);

      kCtx.beginPath();
      kCtx.arc(px, py, 3.8, 0, Math.PI * 2);
      kCtx.fillStyle = state.mode === 'unison' ? dangerColor : waveColors[p.wave];
      kCtx.globalAlpha = 0.86;
      kCtx.fill();
    }
    kCtx.globalAlpha = 1;

    // 6. Baseline dashed reference vector (only when comparing Polyrhythm vs Unison)
    if (state.mode === 'polyrhythm' && !state.bimodalDemo && state.baselineVecR > 0.05) {
      const bLen = Math.max(12, state.baselineVecR * (R_MAIN - 16));
      const bx = cx + bLen * Math.cos(state.baselineVecPsi - Math.PI / 2);
      const by = cy + bLen * Math.sin(state.baselineVecPsi - Math.PI / 2);
      kCtx.save();
      kCtx.setLineDash([5, 4]);
      kCtx.beginPath();
      kCtx.moveTo(cx, cy);
      kCtx.lineTo(bx, by);
      kCtx.strokeStyle = mutedColor;
      kCtx.lineWidth = 2.4;
      kCtx.stroke();
      kCtx.beginPath();
      kCtx.arc(bx, by, 4, 0, Math.PI * 2);
      kCtx.stroke();
      kCtx.restore();
    }

    // 7. Animated Kuramoto Order Vector R * exp(i * Psi) with glowing tip
    state.currentVecR += (state.targetVecR - state.currentVecR) * 0.09;
    state.currentVecPsi += shortestAngleDelta(state.currentVecPsi, state.targetVecPsi) * 0.09;

    const vecLen = Math.max(12, state.currentVecR * (R_MAIN - 16));
    const vx = cx + vecLen * Math.cos(state.currentVecPsi - Math.PI / 2);
    const vy = cy + vecLen * Math.sin(state.currentVecPsi - Math.PI / 2);
    const vecColor = state.displayWinR > 0.65 ? dangerColor : (state.bimodalDemo ? cssVar('--warning') : successColor);

    // Glow halo around tip
    const pulse = 8 + Math.sin(animTime * 3.0) * 3;
    kCtx.beginPath();
    kCtx.arc(vx, vy, pulse, 0, Math.PI * 2);
    kCtx.fillStyle = vecColor;
    kCtx.globalAlpha = 0.22;
    kCtx.fill();
    kCtx.globalAlpha = 1;

    kCtx.beginPath();
    kCtx.moveTo(cx, cy);
    kCtx.lineTo(vx, vy);
    kCtx.strokeStyle = vecColor;
    kCtx.lineWidth = 4;
    kCtx.lineCap = 'round';
    kCtx.stroke();

    kCtx.beginPath();
    kCtx.arc(vx, vy, 5.5, 0, Math.PI * 2);
    kCtx.fillStyle = vecColor;
    kCtx.fill();

    // Center hub + crisp readout badge
    kCtx.beginPath();
    kCtx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    kCtx.fillStyle = pivotColor;
    kCtx.fill();

    kCtx.fillStyle = textColor;
    kCtx.font = '700 13px "JetBrains Mono", monospace';
    kCtx.fillText(`R = ${state.displayWinR.toFixed(2)}  ·  Ψ ${state.displayPsiText}`, cx, h - 14);

    kCtx.fillStyle = mutedColor;
    kCtx.font = '500 10px "Inter", sans-serif';
    kCtx.fillText(state.bimodalDemo ? 'Bimodal test: opposite waves cancel in R₁!' : 'Outer petals = 60-min wave density', cx, 14);

    kuramotoRafRunning = false;
    if (state.activeTab === 'dpi' && !document.hidden) {
      kuramotoRafRunning = true;
      requestAnimationFrame(drawKuramoto);
    }
  }

  let kuramotoRafRunning = false;
  function kickKuramotoLoop() {
    if (!kuramotoRafRunning && kCtx && state.activeTab === 'dpi') {
      kuramotoRafRunning = true;
      requestAnimationFrame(drawKuramoto);
    }
  }

  // Bimodal cancellation demonstration button (R1 ~ 0.02, R2 ~ 0.99!)
  document.getElementById('btnToggleBimodal')?.addEventListener('click', (e) => {
    state.bimodalDemo = !state.bimodalDemo;
    const btn = e.currentTarget;
    btn.classList.toggle('active', state.bimodalDemo);
    btn.setAttribute('aria-pressed', String(state.bimodalDemo));
    const bBox = document.getElementById('bimodalAlertBox');
    if (state.bimodalDemo) {
      state.particles.forEach((p, idx) => {
        p.target = (idx % 2 === 0 ? 0.12 : Math.PI + 0.12) + Math.sin(idx) * 0.09;
        p.wave = idx % 2 === 0 ? 0 : 2;
      });
      state.targetHist = new Array(24).fill(0);
      state.targetHist[0] = 0.95; state.targetHist[1] = 0.45;
      state.targetHist[12] = 0.95; state.targetHist[13] = 0.45;
      state.targetVecR = 0.03;
      state.displayWinR = 0.02;
      state.displayPsiText = 'CANCELLED';
      setText('obsWinR', '0.020');
      setText('obsR2', '0.985');
      if (bBox) {
        bBox.style.display = 'block';
        bBox.innerHTML = '<strong>Bimodal Cancellation Alert (Illustrative):</strong> Two intense waves 30 min (180°) apart cancel inside the 1st harmonic (<strong>R₁ ≈ 0.02</strong>). That does <em>not</em> mean the crowd is safe — the 2nd harmonic (<strong>R₂ ≈ 0.99</strong>) and peak-to-capacity ratio expose both surges.';
      }
      triggerRipple();
      kickKuramotoLoop();
    } else if (state.analysis) {
      applyAnalysisToUI(state.analysis);
      triggerRipple();
    }
  });

  // ---------------- Signature Overview UNISON -> POLYRHYTHM Morph Canvas ----------------
  const opCanvas = document.getElementById('overviewPulseCanvas');
  const opCtx = opCanvas ? opCanvas.getContext('2d') : null;
  const prefersReducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let opMorph = prefersReducedMotion ? 1 : 0; // 0 = unison, 1 = polyrhythm
  let opRafRunning = false;
  let opTime = 0;
  let opAutoPlay = !prefersReducedMotion;
  let opCycleSec = 0;
  let opLastTs = 0;
  const OP_CYCLE_LEN = 6.6; // seconds per full Unison -> Polyrhythm -> Unison showcase

  function easeInOutCubic(x) {
    const t = Math.max(0, Math.min(1, x));
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function hashUnit(seed) {
    const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return v - Math.floor(v);
  }

  // Natural deterministic scatter inside each wave (avoids spiral patterns)
  const opDots = Array.from({ length: 120 }, (_, i) => ({
    uOffset: (hashUnit(i + 1) - 0.5) * 0.145,
    wave: i % 4,
    pOffset: (hashUnit(i + 201) - 0.5) * 0.11,
    ySeed: 0.12 + hashUnit(i + 503) * 0.78,
  }));

  function syncPulseToggleUI() {
    const btn = document.getElementById('btnPulseToggle');
    if (!btn) return;
    btn.textContent = opAutoPlay ? '⏸ Pause' : '▶ Play';
    btn.setAttribute('aria-pressed', String(opAutoPlay));
    btn.setAttribute('title', opAutoPlay ? 'Pause automatic Unison to Polyrhythm conversion' : 'Resume automatic Unison to Polyrhythm conversion');
    btn.classList.toggle('paused', !opAutoPlay);
  }

  function setOverviewAutoPlay(enabled) {
    opAutoPlay = Boolean(enabled);
    opLastTs = 0;
    syncPulseToggleUI();
    if (opAutoPlay) {
      opCycleSec = opMorph * 2.2;
      kickOverviewPulseLoop();
    } else if (state.analysis) {
      const pBadge = document.getElementById('pulseStageBadge');
      if (pBadge) {
        pBadge.textContent = state.mode === 'unison'
          ? `UNISON · R=${state.analysis.kuramoto_window.r.toFixed(2)}`
          : `POLYRHYTHM · R=${state.analysis.kuramoto_window.r.toFixed(2)}`;
      }
      kickOverviewPulseLoop();
    }
  }

  document.getElementById('btnPulseToggle')?.addEventListener('click', () => {
    setOverviewAutoPlay(!opAutoPlay);
  });
  syncPulseToggleUI();

  function drawCurvedArrow(ctx, x0, y0, cx, cy, x1, y1, color, alpha, width, progress, dashOffset) {
    if (alpha <= 0.01 || progress <= 0.02) return;
    const steps = 24;
    const maxStep = Math.max(1, Math.round(steps * Math.min(1, progress)));
    const pt = (t) => {
      const u = 1 - t;
      return {
        x: u * u * x0 + 2 * u * t * cx + t * t * x1,
        y: u * u * y0 + 2 * u * t * cy + t * t * y1,
      };
    };

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = dashOffset;
    ctx.beginPath();
    const start = pt(0);
    ctx.moveTo(start.x, start.y);
    for (let s = 1; s <= maxStep; s++) {
      const p = pt(s / steps);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp triangular arrowhead at current tip
    const tTip = maxStep / steps;
    const tip = pt(tTip);
    const prev = pt(Math.max(0, tTip - 0.08));
    const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const headLen = 6.5;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - headLen * Math.cos(ang - 0.52), tip.y - headLen * Math.sin(ang - 0.52));
    ctx.lineTo(tip.x - headLen * Math.cos(ang + 0.52), tip.y - headLen * Math.sin(ang + 0.52));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawOverviewPulse(ts) {
    if (!opCtx || !opCanvas) { opRafRunning = false; return; }
    const now = typeof ts === 'number' ? ts : performance.now();
    const dt = opLastTs ? Math.min(0.06, Math.max(0.001, (now - opLastTs) / 1000)) : 0.016;
    opLastTs = now;
    opTime += dt * 1.9;

    const pBadge = document.getElementById('pulseStageBadge');
    let arrowAlpha = 0;
    let arrowProgress = 1;

    if (opAutoPlay) {
      opCycleSec = (opCycleSec + dt) % OP_CYCLE_LEN;
      if (opCycleSec < 1.15) {
        // Hold Unison spike briefly
        opMorph = 0;
        arrowAlpha = 0.25 + (opCycleSec / 1.15) * 0.45;
        arrowProgress = 0.35 + (opCycleSec / 1.15) * 0.65;
        if (pBadge) pBadge.textContent = 'PREVIEW · UNISON SPIKE';
      } else if (opCycleSec < 3.45) {
        // Smooth Unison -> Polyrhythm conversion with full animated arrows
        const k = (opCycleSec - 1.15) / 2.3;
        opMorph = easeInOutCubic(k);
        arrowAlpha = 0.96;
        arrowProgress = Math.min(1, 0.25 + k * 0.95);
        if (pBadge) pBadge.textContent = 'PREVIEW · UNISON → POLYRHYTHM';
      } else if (opCycleSec < 5.35) {
        // Hold Polyrhythm with clear ghost spike + conversion arrow
        opMorph = 1;
        arrowAlpha = 0.85;
        arrowProgress = 1;
        if (pBadge) pBadge.textContent = 'PREVIEW · POLYRHYTHM (4 WAVES)';
      } else {
        // Smooth reset back to Unison to replay conversion
        const k = (opCycleSec - 5.35) / 1.25;
        opMorph = 1 - easeInOutCubic(k);
        arrowAlpha = 0.85 * (1 - k);
        arrowProgress = 1;
        if (pBadge) pBadge.textContent = 'PREVIEW · REPLAYING…';
      }
    } else {
      const targetMorph = state.mode === 'polyrhythm' ? 1 : 0;
      opMorph += (targetMorph - opMorph) * 0.1;
      // Keep the helpful conversion arrow visible when inspecting Polyrhythm
      arrowAlpha = opMorph > 0.15 ? Math.min(0.85, opMorph) : 0;
      arrowProgress = 1;
    }

    const w = opCanvas.width;
    const h = opCanvas.height;
    opCtx.clearRect(0, 0, w, h);

    const padX = 28;
    const baseY = h - 30;
    const plotW = w - padX * 2;
    const plotH = h - 62;
    const danger = cssVar('--danger');
    const success = cssVar('--success');
    const warning = cssVar('--warning');
    const muted = cssVar('--text-muted');
    const border = cssVar('--border');
    const accent = cssVar('--accent-saffron') || warning;
    const heading = cssVar('--heading-top');
    const waveCols = [cssVar('--wave-1'), cssVar('--wave-2'), cssVar('--wave-3'), cssVar('--wave-4')];

    // Grid lines
    opCtx.strokeStyle = border;
    opCtx.lineWidth = 1;
    for (let gy = 0; gy <= 3; gy++) {
      const y = baseY - (gy / 3) * plotH;
      opCtx.beginPath();
      opCtx.moveTo(padX, y);
      opCtx.lineTo(w - padX, y);
      opCtx.stroke();
    }

    // Gate capacity dashed line
    const capY = baseY - plotH * 0.42;
    opCtx.save();
    opCtx.setLineDash([5, 4]);
    opCtx.strokeStyle = warning;
    opCtx.lineWidth = 1.6;
    opCtx.beginPath();
    opCtx.moveTo(padX, capY);
    opCtx.lineTo(w - padX, capY);
    opCtx.stroke();
    opCtx.restore();
    opCtx.fillStyle = warning;
    opCtx.font = '700 9.5px "JetBrains Mono", monospace';
    opCtx.fillText('GATE CAPACITY', w - padX - 82, capY - 5);

    const unisonAt = (t) => Math.exp(-0.5 * Math.pow((t - 0.36) / 0.065, 2));
    const polyAt = (t) =>
      0.32 * Math.exp(-0.5 * Math.pow((t - 0.22) / 0.065, 2)) +
      0.34 * Math.exp(-0.5 * Math.pow((t - 0.41) / 0.065, 2)) +
      0.34 * Math.exp(-0.5 * Math.pow((t - 0.60) / 0.065, 2)) +
      0.30 * Math.exp(-0.5 * Math.pow((t - 0.79) / 0.065, 2));

    const peakX = padX + 0.36 * plotW;
    const peakY = baseY - 0.92 * plotH;

    // Ghost outline of original Unison spike so conversion drop is unmistakable
    if (opMorph > 0.04) {
      opCtx.save();
      opCtx.setLineDash([4, 4]);
      opCtx.strokeStyle = danger;
      opCtx.globalAlpha = Math.min(0.42, opMorph * 0.45);
      opCtx.lineWidth = 1.5;
      opCtx.beginPath();
      for (let i = 0; i <= 70; i++) {
        const t = i / 70;
        const px = padX + t * plotW;
        const py = baseY - unisonAt(t) * plotH * 0.92;
        if (i === 0) opCtx.moveTo(px, py);
        else opCtx.lineTo(px, py);
      }
      opCtx.stroke();
      opCtx.restore();
    }

    // Main morphing density curve
    opCtx.beginPath();
    opCtx.moveTo(padX, baseY);
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      const val = unisonAt(t) * (1 - opMorph) + polyAt(t) * opMorph;
      const px = padX + t * plotW;
      const py = baseY - val * plotH * 0.92;
      opCtx.lineTo(px, py);
    }
    opCtx.lineTo(w - padX, baseY);
    opCtx.closePath();
    opCtx.fillStyle = opMorph < 0.5 ? danger : success;
    opCtx.globalAlpha = 0.16;
    opCtx.fill();
    opCtx.globalAlpha = 1;

    opCtx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      const val = unisonAt(t) * (1 - opMorph) + polyAt(t) * opMorph;
      const px = padX + t * plotW;
      const py = baseY - val * plotH * 0.92;
      if (i === 0) opCtx.moveTo(px, py);
      else opCtx.lineTo(px, py);
    }
    opCtx.strokeStyle = opMorph < 0.5 ? danger : success;
    opCtx.lineWidth = 2.6;
    opCtx.stroke();

    // Aggregated visitor particles (same 120 dots = 6,000 people conserved!)
    opDots.forEach((pt, idx) => {
      const uT = 0.36 + pt.uOffset;
      const pT = [0.22, 0.41, 0.60, 0.79][pt.wave] + pt.pOffset;
      const t = uT * (1 - opMorph) + pT * opMorph;
      const curveVal = unisonAt(t) * (1 - opMorph) + polyAt(t) * opMorph;
      const drift = Math.sin(opTime * 1.4 + idx * 0.9) * 1.6;
      const px = padX + Math.min(0.98, Math.max(0.02, t)) * plotW;
      const py = baseY - pt.ySeed * curveVal * plotH * 0.86 - 3 + drift;
      opCtx.beginPath();
      opCtx.arc(px, py, 2.5, 0, Math.PI * 2);
      opCtx.fillStyle = opMorph < 0.42 ? danger : waveCols[pt.wave];
      opCtx.globalAlpha = 0.84;
      opCtx.fill();
    });
    opCtx.globalAlpha = 1;

    // Animated conversion arrows showing Unison peak splitting into 4 staggered waves
    if (arrowAlpha > 0.02) {
      const dashOff = -opTime * 14;
      const waveTargets = [
        { t: 0.22, yOff: 0.36, cxOff: -48, cyOff: 12 },
        { t: 0.41, yOff: 0.38, cxOff: 18, cyOff: 20 },
        { t: 0.60, yOff: 0.38, cxOff: 56, cyOff: -6 },
        { t: 0.79, yOff: 0.35, cxOff: 112, cyOff: -24 },
      ];
      waveTargets.forEach((wt) => {
        const tx = padX + wt.t * plotW;
        const ty = baseY - wt.yOff * plotH * 0.92 - 8;
        drawCurvedArrow(
          opCtx,
          peakX,
          peakY + 4,
          peakX + wt.cxOff,
          peakY + wt.cyOff,
          tx,
          ty,
          accent,
          arrowAlpha * 0.9,
          1.9,
          arrowProgress,
          dashOff
        );
      });

      // Clear primary label badge placed on left clear sky (avoids navbar pointer overlap!)
      opCtx.save();
      opCtx.globalAlpha = Math.min(1, arrowAlpha + 0.05);
      const pillX = padX + 8;
      const pillY = 12;
      const pillW = 196;
      const pillH = 22;
      opCtx.fillStyle = cssVar('--bg-surface') || '#ffffff';
      opCtx.strokeStyle = accent;
      opCtx.lineWidth = 1.4;
      opCtx.beginPath();
      if (opCtx.roundRect) opCtx.roundRect(pillX, pillY, pillW, pillH, 999);
      else opCtx.rect(pillX, pillY, pillW, pillH);
      opCtx.fill();
      opCtx.stroke();

      opCtx.font = '800 9.5px "JetBrains Mono", monospace';
      opCtx.fillStyle = danger;
      opCtx.fillText('UNISON', pillX + 12, pillY + 14.5);
      opCtx.fillStyle = accent;
      opCtx.fillText('──►', pillX + 58, pillY + 14.5);
      opCtx.fillStyle = success;
      opCtx.fillText('POLYRHYTHM', pillX + 94, pillY + 14.5);

      // Compute peak drop directly from drawn curves (honest, never hardcoded)
      let polyPeakVal = 0;
      for (let i = 0; i <= 100; i++) polyPeakVal = Math.max(polyPeakVal, polyAt(i / 100));
      const peakDropPct = Math.round((1 - polyPeakVal) * 100);
      opCtx.fillStyle = heading;
      opCtx.font = '700 8.5px "JetBrains Mono", monospace';
      opCtx.fillText(`−${peakDropPct}% PEAK`, peakX - 24, Math.max(12, peakY - 7));
      opCtx.restore();
    }

    // Interactive hover tooltip inspection line
    if (opHoverT !== null) {
      const hx = padX + opHoverT * plotW;
      const uVal = unisonAt(opHoverT);
      const pVal = polyAt(opHoverT);
      opCtx.save();
      opCtx.strokeStyle = heading;
      opCtx.lineWidth = 1.2;
      opCtx.setLineDash([3, 3]);
      opCtx.beginPath(); opCtx.moveTo(hx, 38); opCtx.lineTo(hx, baseY); opCtx.stroke();
      opCtx.setLineDash([]);
      const tipTxt = `T+${Math.round(opHoverT * 60)}m · Unison ${Math.round(uVal * 100)}% vs Poly ${Math.round(pVal * 100)}%`;
      const tx = Math.min(w - 220, Math.max(padX, hx - 90));
      opCtx.fillStyle = heading;
      opCtx.fillRect(tx, baseY - plotH - 6, 206, 18);
      opCtx.fillStyle = cssVar('--bg-surface') || '#ffffff';
      opCtx.font = '700 9px "IBM Plex Mono", monospace';
      opCtx.fillText(tipTxt, tx + 7, baseY - plotH + 6);
      opCtx.restore();
    }

    // Axis ticks
    opCtx.fillStyle = muted;
    opCtx.font = '600 10px "IBM Plex Mono", monospace';
    ['T+0m', 'T+15m', 'T+30m', 'T+45m', 'T+60m'].forEach((lbl, idx) => {
      opCtx.fillText(lbl, padX + (idx / 4) * (plotW - 34), h - 10);
    });

    opRafRunning = false;
    if (state.activeTab === 'overview' && !document.hidden) {
      opRafRunning = true;
      requestAnimationFrame(drawOverviewPulse);
    }
  }

  function kickOverviewPulseLoop() {
    if (!opRafRunning && opCtx && state.activeTab === 'overview') {
      opRafRunning = true;
      requestAnimationFrame(drawOverviewPulse);
    }
  }

  // ---------------- Creative Page Demos: Problem Bars, DPI Playground, HHI Bars ----------------
  function renderProblemBars(mode) {
    const wrap = document.getElementById('intervalBars');
    const cap = document.getElementById('intervalCaption');
    if (!wrap) return;
    const vals = mode === 'spread' ? [750, 750, 750, 750, 750, 750, 750, 750] : [0, 0, 0, 6000, 0, 0, 0, 0];
    const maxV = 6000;
    wrap.innerHTML = vals
      .map((v, i) => {
        const pct = v > 0 ? Math.max(4, Math.round((v / maxV) * 100)) : 2;
        return `
          <div class="ibar-col">
            <span class="ibar-val">${v > 0 ? v.toLocaleString() : '0'}</span>
            <div class="ibar-fill ${mode === 'spread' ? 'calm' : ''}" style="height: ${pct}%;"></div>
            <span class="ibar-label">T${i + 1}</span>
          </div>
        `;
      })
      .join('');
    if (cap) {
      cap.innerHTML = mode === 'spread'
        ? '<strong>Distributed:</strong> Same <strong>6,000</strong> visitors spread evenly across 8 intervals (<strong>750 per interval</strong>). Peak drops by <strong>87.5%</strong>—gates, Metro, and e-rickshaws breathe!'
        : '<strong>Synchronized:</strong> All <strong>6,000</strong> visitors hit interval 4 at once (peak = 6,000 in one window). Gates, Metro, and e-rickshaw stands drown immediately.';
    }
    document.getElementById('probSyncBtn')?.classList.toggle('active', mode !== 'spread');
    document.getElementById('probSpreadBtn')?.classList.toggle('active', mode === 'spread');
  }
  document.getElementById('probSyncBtn')?.addEventListener('click', () => renderProblemBars('sync'));
  document.getElementById('probSpreadBtn')?.addEventListener('click', () => renderProblemBars('spread'));
  renderProblemBars('sync');

  function updateMiniDpi(alignPct) {
    const dotsEl = document.getElementById('miniDots');
    const vecEl = document.getElementById('miniVec');
    const rValEl = document.getElementById('miniRVal');
    const rLabEl = document.getElementById('miniRLabel');
    const alEl = document.getElementById('miniAlignLabel');
    if (!dotsEl || !vecEl) return;

    const a = alignPct / 100;
    const spreadArc = (1 - a) * Math.PI * 2;
    const n = 20;
    let sumC = 0, sumS = 0;
    let svgDots = '';
    for (let i = 0; i < n; i++) {
      const frac = n > 1 ? i / (n - 1) - 0.5 : 0;
      const theta = frac * spreadArc; // centered at 0 rad (right side)
      sumC += Math.cos(theta);
      sumS += Math.sin(theta);
      const x = 90 + 72 * Math.cos(theta);
      const y = 90 + 72 * Math.sin(theta);
      svgDots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="var(--success)" stroke="var(--bg-surface)" stroke-width="1" />`;
    }
    dotsEl.innerHTML = svgDots;
    const mc = sumC / n, ms = sumS / n;
    const r = Math.min(1, Math.sqrt(mc * mc + ms * ms));
    const vx = 90 + r * 66 * (mc / (r || 1));
    const vy = 90 + r * 66 * (ms / (r || 1));
    vecEl.setAttribute('x2', (r < 0.02 ? 90 : vx).toFixed(1));
    vecEl.setAttribute('y2', (r < 0.02 ? 90 : vy).toFixed(1));
    vecEl.setAttribute('stroke', r > 0.7 ? 'var(--danger)' : (r > 0.4 ? 'var(--warning)' : 'var(--success)'));

    if (rValEl) rValEl.textContent = r.toFixed(2);
    if (alEl) alEl.textContent = `Alignment: ${alignPct}%`;
    if (rLabEl) rLabEl.textContent = r > 0.7 ? 'High alignment (surge risk)' : (r > 0.4 ? 'Moderate spread' : 'Well dispersed (calm)');
  }
  document.getElementById('miniDpiSlider')?.addEventListener('input', (e) => updateMiniDpi(Number(e.target.value)));
  updateMiniDpi(75);

  function renderHerdBars(skewed) {
    const wrap = document.getElementById('herdDemoBars');
    const cap = document.getElementById('herdCaption');
    if (!wrap) return;
    const shares = skewed ? [0.85, 0.05, 0.05, 0.05] : [0.25, 0.25, 0.25, 0.25];
    const hhi = shares.reduce((acc, s) => acc + s * s, 0);
    wrap.innerHTML = shares
      .map((s, idx) => `
        <div class="herd-row">
          <span>Option ${idx + 1}</span>
          <div class="herd-track"><div class="herd-fill ${skewed ? 'skew' : ''}" style="width: ${Math.round(s * 100)}%;"></div></div>
          <span>${Math.round(s * 100)}%</span>
        </div>
      `)
      .join('');
    if (cap) {
      cap.innerHTML = skewed
        ? `<strong>H = ${hhi.toFixed(3)}</strong> — Concentration spike! Pushing 85% onto Option 1 creates a brand-new jam (above the 0.38 limit).`
        : `<strong>H = ${hhi.toFixed(3)}</strong> — Distributed evenly across 4 options (0.25² × 4 = 0.25). Safe, no recommendation herding.`;
    }
    document.getElementById('herdBalancedBtn')?.classList.toggle('active', !skewed);
    document.getElementById('herdSkewBtn')?.classList.toggle('active', skewed);
  }
  document.getElementById('herdBalancedBtn')?.addEventListener('click', () => renderHerdBars(false));
  document.getElementById('herdSkewBtn')?.addEventListener('click', () => renderHerdBars(true));
  renderHerdBars(false);

  // ---------------- Local Assistant Bridge ----------------
    window.TAAL_API = {
    goToTab: (tab) => activateTab(tab),
    setTheme: (theme) => applyTheme(theme),
    setMode: (mode) => {
      const target = mode === 'polyrhythm' ? 'polyrhythm' : 'unison';
      state.mode = target;
      setOverviewAutoPlay(false);
      document.getElementById('btnUnison')?.classList.toggle('active', target === 'unison');
      document.getElementById('btnPolyrhythm')?.classList.toggle('active', target === 'polyrhythm');
      document.getElementById('btnUnison')?.setAttribute('aria-pressed', String(target === 'unison'));
      document.getElementById('btnPolyrhythm')?.setAttribute('aria-pressed', String(target === 'polyrhythm'));
      window.TAAL_MOTION?.refreshAllSegmentedIndicators();
      loadAnalysis().catch((e) => showToast(e.message));
    },
    setOverviewAutoPlay: (on) => setOverviewAutoPlay(on),
    setStoryChapter: (ch) => setStoryChapter(ch),
    setCompliancePreview: (val) => {
      const sl = document.getElementById('sliderCompliance');
      const v = Math.max(0.2, Math.min(1.0, Number(val)));
      state.compliance = v;
      if (sl) sl.value = String(Math.round(v * 100));
      setText('lblCompliance', `${Math.round(v * 100)}%`);
      loadAnalysis().catch(() => {});
    },
    setMiniDpiPreview: (pct) => {
      const sl = document.getElementById('miniDpiSlider');
      if (sl) sl.value = String(pct);
      updateMiniDpi(Number(pct));
    },
    setShadePreview: (pct) => {
      const sl = document.getElementById('shadeCompareSlider');
      if (sl) sl.value = String(pct);
      updateShadeComparison();
    },
    getAnalysis: () => state.analysis,
    getState: () => state,
  };

  // ---------------- Guided "The Problem" Pop-Up & Smooth Flowchart Auto-Scroll ----------------
  const problemSpotter = document.getElementById('problemSpotter');
  const problemNavBtn = document.querySelector('.nav-side-btn.problem-btn');
  let problemSpotterDismissed = false;
  let problemScrollTimer = null;
  let problemScrollRaf = null;
  let problemHighlightTimer = null;

  function cancelProblemAutoScroll() {
    if (problemScrollTimer) { clearTimeout(problemScrollTimer); problemScrollTimer = null; }
    if (problemScrollRaf) { cancelAnimationFrame(problemScrollRaf); problemScrollRaf = null; }
  }

  // Stop auto-scrolling immediately if the user takes over manually
  ['wheel', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, cancelProblemAutoScroll, { passive: true });
  });
  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) {
      cancelProblemAutoScroll();
    }
  });

  function scheduleProblemFlowchartScroll() {
    const panel = document.getElementById('problemFlowchartPanel');
    if (!panel) return;
    cancelProblemAutoScroll();
    panel.classList.remove('is-focus-highlight');

    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const computeTargetY = () => {
      const header = document.querySelector('.gov-header-shell');
      const headerH = header ? header.getBoundingClientRect().height : 96;
      const rect = panel.getBoundingClientRect();
      return Math.max(0, rect.top + window.scrollY - headerH - 14);
    };

    const flashPanel = () => {
      panel.classList.add('is-focus-highlight');
      clearTimeout(problemHighlightTimer);
      problemHighlightTimer = setTimeout(() => panel.classList.remove('is-focus-highlight'), 1800);
    };

    if (reduced) {
      problemScrollTimer = setTimeout(() => {
        if (state.activeTab !== 'problem') return;
        window.scrollTo({ top: computeTargetY(), behavior: 'auto' });
        flashPanel();
      }, 150);
      return;
    }

    // Gentle pause so visitors register the story headline before gliding down
    problemScrollTimer = setTimeout(() => {
      problemScrollTimer = null;
      if (state.activeTab !== 'problem') return;
      const startY = window.scrollY;
      const targetY = computeTargetY();
      const distance = targetY - startY;
      if (Math.abs(distance) < 24) { flashPanel(); return; }

      const durationMs = 1350;
      const t0 = performance.now();
      const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

      const step = (now) => {
        if (state.activeTab !== 'problem') { problemScrollRaf = null; return; }
        const progress = Math.min(1, (now - t0) / durationMs);
        window.scrollTo({ top: startY + distance * ease(progress), behavior: 'auto' });
        if (progress < 1) {
          problemScrollRaf = requestAnimationFrame(step);
        } else {
          problemScrollRaf = null;
          flashPanel();
        }
      };
      problemScrollRaf = requestAnimationFrame(step);
    }, 650);
  }

  function positionProblemSpotter() {
    if (!problemSpotter || !problemNavBtn || problemSpotter.hidden) return;
    const rect = problemNavBtn.getBoundingClientRect();
    // Hide gracefully if button is scrolled out of view or collapsed on narrow mobile
    if (rect.width < 10 || rect.right < 20 || rect.left > window.innerWidth - 20) {
      problemSpotter.style.opacity = '0';
      problemSpotter.style.pointerEvents = 'none';
      return;
    }
    problemSpotter.style.opacity = '1';
    problemSpotter.style.pointerEvents = 'auto';

    const cardW = problemSpotter.offsetWidth || 278;
    const margin = 12;
    const desiredLeft = rect.right - cardW + 8;
    const clampedLeft = Math.max(margin, Math.min(window.innerWidth - cardW - margin, desiredLeft));
    // Leave 42px below the button so the upward SVG arrow visibly connects into "The Problem"
    const topPx = Math.round(rect.bottom + 42);
    const arrowLeft = Math.max(24, Math.min(cardW - 24, rect.left + rect.width / 2 - clampedLeft));

    problemSpotter.style.top = `${topPx}px`;
    problemSpotter.style.left = `${Math.round(clampedLeft)}px`;
    problemSpotter.style.right = 'auto';
    problemSpotter.style.setProperty('--arrow-left', `${Math.round(arrowLeft)}px`);
  }

  function dismissProblemSpotter() {
    problemSpotterDismissed = true;
    if (problemSpotter) problemSpotter.hidden = true;
    problemNavBtn?.classList.remove('is-spotlighted');
  }

  function maybeShowProblemSpotter() {
    // Unified TAAL Guided Journey (journey.js) owns all contextual callouts.
    return;
  }

  document.getElementById('btnDismissProblemTip')?.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissProblemSpotter(true);
  });
  document.getElementById('btnGoProblemTip')?.addEventListener('click', () => {
    dismissProblemSpotter(true);
    activateTab('problem');
  });
  problemSpotter?.addEventListener('click', (e) => {
    if (e.target.closest('.problem-spotter-close') || e.target.closest('.problem-spotter-cta')) return;
    dismissProblemSpotter(true);
    activateTab('problem');
  });
  window.addEventListener('resize', positionProblemSpotter, { passive: true });
  window.addEventListener('scroll', positionProblemSpotter, { passive: true });

  let opHoverT = null;
  if (opCanvas) {
    opCanvas.addEventListener('pointermove', (e) => {
      const rect = opCanvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * opCanvas.width;
      opHoverT = Math.max(0, Math.min(1, (x - 28) / (opCanvas.width - 56)));
      kickOverviewPulseLoop();
    });
    opCanvas.addEventListener('pointerleave', () => { opHoverT = null; kickOverviewPulseLoop(); });
  }

  // ---------------- Interactive Shade Slider (Places & Gallery) ----------------
  function updateShadeComparison() {
    const sl = document.getElementById('shadeCompareSlider');
    if (!sl) return;
    const pct = Number(sl.value);
    const amb = Number(state.ambientTemp || 46);
    const openTemp = amb + 3.5;
    const coolTemp = amb - 6.2;
    const blend = openTemp - (pct / 100) * (openTemp - coolTemp);
    const diff = blend - openTemp;
    setText('shadePctLbl', `${pct}% shade`);
    setText('shadeBlendTemp', `${blend.toFixed(1)}°C`);
    setText('shadeReliefLbl', `${diff.toFixed(1)}°C vs exposed`);
  }
  document.getElementById('shadeCompareSlider')?.addEventListener('input', updateShadeComparison);
  updateShadeComparison();

  // ---------------- Sticky Scroll-Driven Problem Story ----------------
  const storySvg = document.getElementById('problemStorySvg');
  const storySteps = Array.from(document.querySelectorAll('#problemScrollyChapters .scrolly-step'));
  let activeStoryCh = 0;
  function setStoryChapter(ch) {
    activeStoryCh = Math.max(0, Math.min(5, Number(ch) || 0));
    storySteps.forEach((el) => el.classList.toggle('active', Number(el.dataset.chapter) === activeStoryCh));
    window.TAAL_VISUALS?.renderProblemStorySvg(storySvg, activeStoryCh);
  }
  storySteps.forEach((st) => st.addEventListener('click', () => setStoryChapter(st.dataset.chapter)));
  if (storySteps.length && 'IntersectionObserver' in window) {
    const scrollyObs = new IntersectionObserver((entries) => {
      entries.forEach((ent) => {
        if (ent.isIntersecting) setStoryChapter(ent.target.dataset.chapter);
      });
    }, { rootMargin: '-32% 0px -48% 0px', threshold: 0.1 });
    storySteps.forEach((st) => scrollyObs.observe(st));
  }
  setStoryChapter(0);

  // ---------------- Math Variable Inspector ----------------
  window.TAAL_VISUALS?.initMathVariableInspector();

  // ---------------- Boot ----------------
  const initialHash = window.location.hash.replace('#', '');
  activateTab(VALID_TABS.includes(initialHash) ? initialHash : 'overview', false);
  requestAnimationFrame(() => {
    window.TAAL_MOTION?.refreshAllSegmentedIndicators();
    const navEl = document.getElementById('navLinks');
    window.TAAL_MOTION?.syncNavIndicator(navEl, navEl?.querySelector('.nav-tab.active'));
  });
  kickOverviewPulseLoop();
  kickKuramotoLoop();
  maybeShowProblemSpotter();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      kickOverviewPulseLoop();
      kickKuramotoLoop();
    }
  });
  loadCorridors().catch((err) => {
    showToast(`Backend connection issue: ${err.message}`);
  });
})();
