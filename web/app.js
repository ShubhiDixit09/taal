// TAAL Interface Engine — Navigation, Themes, Mode Control & Kuramoto Dial
(function () {
  const VALID_TABS = ['overview', 'cascade', 'systems', 'community', 'validation'];
  const VALID_THEMES = ['sandstone', 'yamuna', 'charbagh', 'haveli'];
  const THEME_STORAGE_KEY = 'taal_theme';

  // ---------------- Theme Management ----------------
  const root = document.documentElement;
  const themeButtons = document.querySelectorAll('[data-theme-set]');

  function applyTheme(theme) {
    const next = VALID_THEMES.includes(theme) ? theme : 'sandstone';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (_) {
      // Ignore storage errors in restricted environments
    }

    themeButtons.forEach((btn) => {
      const isActive = btn.dataset.themeSet === next;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  let savedTheme = 'sandstone';
  try {
    savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'sandstone';
  } catch (_) {}
  applyTheme(savedTheme);

  themeButtons.forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeSet));
  });

  // ---------------- Tab Navigation ----------------
  const navTabs = Array.from(document.querySelectorAll('.nav-tab'));
  const viewSections = Array.from(document.querySelectorAll('.view-section'));
  const navLinks = document.getElementById('navLinks');
  const menuToggle = document.getElementById('menuToggle');

  function activateTab(tabId, updateHash = true) {
    const target = VALID_TABS.includes(tabId) ? tabId : 'overview';

    navTabs.forEach((tab) => {
      const isActive = tab.dataset.tab === target;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    viewSections.forEach((section) => {
      section.classList.toggle('active', section.id === `view-${target}`);
    });

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }

    // Close mobile nav if open
    if (navLinks) navLinks.classList.remove('open');
    if (menuToggle) menuToggle.setAttribute('aria-expanded', 'false');

    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  // Quick-jump cards and brand link
  document.querySelectorAll('[data-jump], [data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      activateTab(el.dataset.jump || el.dataset.nav);
    });
  });

  // Mobile menu toggle
  if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  // Initial route from URL hash
  const initialHash = window.location.hash.replace('#', '');
  activateTab(VALID_TABS.includes(initialHash) ? initialHash : 'overview', false);

  window.addEventListener('hashchange', () => {
    const hashTab = window.location.hash.replace('#', '');
    if (VALID_TABS.includes(hashTab)) activateTab(hashTab, false);
  });

  // ---------------- Operating Mode Toggle ----------------
  let currentMode = 'unison';

  const btnUnison = document.getElementById('btnUnison');
  const btnPolyrhythm = document.getElementById('btnPolyrhythm');
  const modeNote = document.getElementById('modeNote');

  const valDpi = document.getElementById('valDpi');
  const capDpi = document.getElementById('capDpi');
  const barDpi = document.getElementById('barDpi');

  const valGate = document.getElementById('valGate');
  const capGate = document.getElementById('capGate');
  const barGate = document.getElementById('barGate');

  const valFeeder = document.getElementById('valFeeder');
  const capFeeder = document.getElementById('capFeeder');
  const barFeeder = document.getElementById('barFeeder');

  const valCapacity = document.getElementById('valCapacity');
  const capCapacity = document.getElementById('capCapacity');
  const barCapacity = document.getElementById('barCapacity');

  const mapGate = document.getElementById('mapGate');
  const mapMetro = document.getElementById('mapMetro');
  const mapBattery = document.getElementById('mapBattery');

  function updateMode(mode) {
    currentMode = mode;
    const isUnison = mode === 'unison';

    btnUnison.classList.toggle('active', isUnison);
    btnUnison.setAttribute('aria-pressed', String(isUnison));
    btnPolyrhythm.classList.toggle('active', !isUnison);
    btnPolyrhythm.setAttribute('aria-pressed', String(!isUnison));

    if (isUnison) {
      modeNote.textContent = 'Showing lockstep exit surge after 21:00 show end.';

      valDpi.textContent = '0.80';
      capDpi.textContent = 'Lockstep unison';
      barDpi.style.width = '80%';
      barDpi.className = 'bar-fill alert';

      valGate.textContent = '8.4 min';
      capGate.textContent = 'Lahore Gate bottleneck';
      barGate.style.width = '70%';
      barGate.className = 'bar-fill alert';

      valFeeder.textContent = '100.1%';
      capFeeder.textContent = '1,001 kVA · Overloaded';
      barFeeder.style.width = '100%';
      barFeeder.className = 'bar-fill alert';

      valCapacity.textContent = 'Baseline';
      capCapacity.textContent = 'Threshold breached';
      barCapacity.style.width = '55%';
      barCapacity.className = 'bar-fill warning';

      if (mapGate) mapGate.textContent = 'Wait: 8.4m';
      if (mapMetro) mapMetro.textContent = 'Platform: 0.48 p/m²';
      if (mapBattery) mapBattery.textContent = 'BESS: Standby';
    } else {
      modeNote.textContent = 'Showing 4 staggered waves with BESS & credit nudges.';

      valDpi.textContent = '0.01';
      capDpi.textContent = 'Decorrelated polyrhythm';
      barDpi.style.width = '5%';
      barDpi.className = 'bar-fill success';

      valGate.textContent = '0.0 min';
      capGate.textContent = 'Rolling waves · No queue';
      barGate.style.width = '5%';
      barGate.className = 'bar-fill success';

      valFeeder.textContent = '50.5%';
      capFeeder.textContent = '505 kVA · Safe headroom';
      barFeeder.style.width = '50%';
      barFeeder.className = 'bar-fill success';

      valCapacity.textContent = '+68.4%';
      capCapacity.textContent = 'Throughput gained';
      barCapacity.style.width = '95%';
      barCapacity.className = 'bar-fill success';

      if (mapGate) mapGate.textContent = 'Wait: 0.0m (4 waves)';
      if (mapMetro) mapMetro.textContent = 'Platform: 0.29 p/m²';
      if (mapBattery) mapBattery.textContent = 'BESS: Active (300 kW)';
    }
  }

  btnUnison.addEventListener('click', () => updateMode('unison'));
  btnPolyrhythm.addEventListener('click', () => updateMode('polyrhythm'));

  // ---------------- Theme-Aware Kuramoto Phase Dial ----------------
  const canvas = document.getElementById('kuramotoCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const NUM_PARTICLES = 140;
  const particles = [];

  for (let i = 0; i < NUM_PARTICLES; i++) {
    const basePhase = 5.5; // ~21:00 on 24-hr clock
    const unisonPhase = basePhase + (Math.random() - 0.5) * 0.42;
    const wave = i % 4;
    const polyPhase = wave * (Math.PI / 2) + (Math.random() - 0.5) * 0.24;

    particles.push({
      unisonPhase,
      polyPhase,
      currentPhase: unisonPhase,
      wave,
      radius: 112 + (Math.random() - 0.5) * 18
    });
  }

  function cssVar(name) {
    return getComputedStyle(root).getPropertyValue(name).trim();
  }

  function drawClock() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 12;
    const R_MAIN = 122;

    const ringColor = cssVar('--canvas-ring');
    const tickColor = cssVar('--canvas-tick');
    const pivotColor = cssVar('--canvas-pivot');
    const dangerColor = cssVar('--danger');
    const successColor = cssVar('--success');
    const textColor = cssVar('--text-primary');
    const waveColors = [
      cssVar('--wave-1'),
      cssVar('--wave-2'),
      cssVar('--wave-3'),
      cssVar('--wave-4')
    ];

    // Subtle inner concentric guide
    ctx.beginPath();
    ctx.arc(cx, cy, R_MAIN * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Outer clock ring
    ctx.beginPath();
    ctx.arc(cx, cy, R_MAIN, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 24-hour markers
    ctx.fillStyle = tickColor;
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let hr = 0; hr < 24; hr += 4) {
      const angle = (hr / 24) * Math.PI * 2 - Math.PI / 2;
      const x = cx + (R_MAIN + 22) * Math.cos(angle);
      const y = cy + (R_MAIN + 22) * Math.sin(angle);
      ctx.fillText(`${String(hr).padStart(2, '0')}:00`, x, y);
    }

    // Particles + Kuramoto order vector
    let sumCos = 0;
    let sumSin = 0;

    for (const p of particles) {
      const target = currentMode === 'unison' ? p.unisonPhase : p.polyPhase;
      p.currentPhase += (target - p.currentPhase) * 0.08;

      sumCos += Math.cos(p.currentPhase);
      sumSin += Math.sin(p.currentPhase);

      const px = cx + p.radius * Math.cos(p.currentPhase - Math.PI / 2);
      const py = cy + p.radius * Math.sin(p.currentPhase - Math.PI / 2);

      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = currentMode === 'unison' ? dangerColor : waveColors[p.wave];
      ctx.globalAlpha = 0.9;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const rParam = Math.sqrt(sumCos * sumCos + sumSin * sumSin) / NUM_PARTICLES;
    const psi = Math.atan2(sumSin, sumCos);
    const arrowLen = Math.max(8, rParam * R_MAIN);
    const arrowX = cx + arrowLen * Math.cos(psi - Math.PI / 2);
    const arrowY = cy + arrowLen * Math.sin(psi - Math.PI / 2);

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(arrowX, arrowY);
    ctx.strokeStyle = currentMode === 'unison' ? dangerColor : successColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = pivotColor;
    ctx.fill();

    // Order parameter readout
    ctx.fillStyle = textColor;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`R(t) = ${rParam.toFixed(2)}`, cx, h - 18);

    requestAnimationFrame(drawClock);
  }

  drawClock();
})();
