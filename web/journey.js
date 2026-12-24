// TAAL Unified Guided Interactive Storytelling Controller
// Coordinates all 10 chapters, target-based smooth scrolling, IntersectionObserver
// dwell triggers, single reusable contextual callouts, and isolated preview playback.
// Never mutates saved user data, never creates persistent records, never fights the user.
(function () {
  const STORE_KEY = 'taal_journey_v1';

  const CHAPTERS = [
    { id: 'overview',   label: 'Overview' },
    { id: 'problem',    label: 'The Problem' },
    { id: 'twin',       label: 'Corridor Twin' },
    { id: 'cascade',    label: 'Cascade' },
    { id: 'dpi',        label: 'DPI Dial' },
    { id: 'math',       label: 'How Math Works' },
    { id: 'systems',    label: 'Transit & Energy' },
    { id: 'places',     label: 'Places & Gallery' },
    { id: 'validation', label: 'Validation' },
    { id: 'data',       label: 'Add Data' },
  ];

  // Exact copy & navigation links for every chapter transition
  const CALLOUTS = {
    overview_to_problem: {
      eyebrow: 'Chapter 1 → 2',
      title: 'Every journey begins with a problem.',
      body: 'Discover how one crowded monument exit can affect transport and electricity across an entire neighbourhood.',
      cta: 'See what the problem is',
      targetNav: 'problem',
      nextTab: 'problem',
    },
    problem_to_twin: {
      eyebrow: 'Chapter 2 → 3',
      title: 'What if we could see all of this happening together?',
      body: 'Watch the same problem unfold through a working digital twin of the Chandni Chowk–Red Fort corridor.',
      cta: 'Watch the Digital Twin',
      targetNav: 'twin',
      nextTab: 'twin',
    },
    twin_to_parallel: {
      eyebrow: 'Corridor Twin · Moment 2',
      title: 'Same city. Same crowd. Two different outcomes.',
      body: 'Compare the baseline and TAAL at the exact same moment to see how timing changes the result.',
      cta: 'Compare both scenarios',
      targetEl: '#compareCurtainWrap',
      actionType: 'parallel_demo',
    },
    twin_to_shield: {
      eyebrow: 'Corridor Twin · Moment 3',
      title: 'A solution should protect the neighbourhood too.',
      body: 'Explore how TAAL evaluates interventions while accounting for the impact on local residents. You can also test live visitor QR recommendations below.',
      cta: 'Explore Resident Shield',
      targetEl: '#interventionsList',
      actionType: 'shield_focus',
    },
    twin_to_cascade: {
      eyebrow: 'Chapter 3 → 4',
      title: "The impact doesn't happen everywhere at once.",
      body: 'Follow the delay between the crowd release and its effects on transport and electricity.',
      cta: 'Follow the Cascade',
      targetNav: 'cascade',
      nextTab: 'cascade',
    },
    cascade_to_dpi: {
      eyebrow: 'Chapter 4 → 5',
      title: 'Why does timing make such a difference?',
      body: 'Discover how TAAL measures the synchronization of human decisions.',
      cta: 'Explore the DPI Dial',
      targetNav: 'dpi',
      nextTab: 'dpi',
    },
    dpi_to_math: {
      eyebrow: 'Chapter 5 → 6',
      title: 'Behind every number is a reason.',
      body: "Explore the mathematics that powers TAAL's predictions and decisions.",
      cta: 'See how the math works',
      targetNav: 'math',
      nextTab: 'math',
    },
    math_to_systems: {
      eyebrow: 'Chapter 6 → 7',
      title: 'Now see the engineering behind the numbers.',
      body: 'Explore how transport capacity, charging demand and the electricity grid interact.',
      cta: 'Explore Transit & Energy',
      targetNav: 'systems',
      nextTab: 'systems',
    },
    systems_to_places: {
      eyebrow: 'Chapter 7 → 8',
      title: 'Urban systems are ultimately about people.',
      body: 'Discover the heritage locations, local streets and community spaces that TAAL is designed around.',
      cta: "Explore Delhi's places",
      targetNav: 'places',
      nextTab: 'places',
    },
    places_to_validation: {
      eyebrow: 'Chapter 8 → 9',
      title: 'How do we evaluate whether TAAL works?',
      body: 'Inspect the scientific comparisons, model diagnostics and measured simulation outcomes.',
      cta: 'Explore the validation',
      targetNav: 'validation',
      nextTab: 'validation',
    },
    validation_to_data: {
      eyebrow: 'Chapter 9 → 10',
      title: 'Could TAAL work beyond this one corridor?',
      body: 'Explore how new locations, datasets and edge-counter feeds can be introduced into the prototype.',
      cta: 'See how TAAL adapts',
      targetNav: 'data',
      nextTab: 'data',
    },
    journey_complete: {
      eyebrow: 'Journey Complete · 10 of 10',
      title: "You've followed a city's rhythm.",
      body: "From one synchronized crowd release to connected transport, energy and community protection, you've explored how TAAL aims to coordinate urban demand.",
      cta: 'Explore the Digital Twin again',
      actionType: 'complete',
    },
  };

  // ---------------- Preferences Persistence ----------------
  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return {
        dismissed: Boolean(raw.dismissed),
        completed: Boolean(raw.completed),
        seen: raw.seen && typeof raw.seen === 'object' ? raw.seen : {},
      };
    } catch (_) {
      return { dismissed: false, completed: false, seen: {} };
    }
  }
  function savePrefs(p) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch (_) {}
  }

  const state = {
    prefs: loadPrefs(),
    active: false,        // True once visitor accepts welcome or restarts tour
    paused: false,        // True when visitor pauses progress
    welcomeHandled: false, // Suppresses re-showing Overview pointer within the same page open
    chapterIdx: 0,
    currentCalloutKey: null,
    userInteractingAt: 0,
    lastManualScrollAt: 0,
    pendingTimers: new Set(),
    pendingRafs: new Set(),
    observers: [],
    scrollRaf: null,
    previewOwned: false,
    captionTimer: null,
    dividerAnimRaf: null,
    sliderAnimTimer: null,
    currentTab: 'overview',
  };

  const prefersReduced = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function addTimer(fn, ms) {
    const id = setTimeout(() => {
      state.pendingTimers.delete(id);
      if (!state.paused && !window.TAAL_TWIN_API?.isDemoActive?.()) fn();
    }, ms);
    state.pendingTimers.add(id);
    return id;
  }

  function clearAllPending() {
    state.pendingTimers.forEach((id) => clearTimeout(id));
    state.pendingTimers.clear();
    state.pendingRafs.forEach((id) => cancelAnimationFrame(id));
    state.pendingRafs.clear();
    if (state.scrollRaf) { cancelAnimationFrame(state.scrollRaf); state.scrollRaf = null; }
    if (state.dividerAnimRaf) { cancelAnimationFrame(state.dividerAnimRaf); state.dividerAnimRaf = null; }
    if (state.sliderAnimTimer) { clearInterval(state.sliderAnimTimer); state.sliderAnimTimer = null; }
    state.observers.forEach((o) => { try { o.disconnect(); } catch (_) {} });
    state.observers = [];
    hideLiveCaption();
    clearNodeSpotlights();
  }

  function isUserBusy() {
    const now = Date.now();
    if (now - state.userInteractingAt < 1200) return true;
    const ae = document.activeElement;
    if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return true;
    return false;
  }

  // ---------------- Interruptible Target-Based Smooth Scroller ----------------
  function cancelAutoScroll() {
    if (state.scrollRaf) {
      cancelAnimationFrame(state.scrollRaf);
      state.scrollRaf = null;
    }
  }

  function smoothScrollToTarget(targetEl, options = {}) {
    if (!targetEl) return Promise.resolve();
    cancelAutoScroll();
    const header = document.querySelector('.gov-header-shell');
    const headerH = header ? header.getBoundingClientRect().height : 96;
    const rect = targetEl.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const availH = Math.max(240, vh - headerH - 20);
    const padTop = options.padTop ?? (rect.height <= availH ? Math.max(12, Math.round((availH - rect.height) * 0.25)) : 12);
    const destY = Math.max(0, rect.top + window.scrollY - headerH - padTop);
    const startY = window.scrollY;
    const dist = destY - startY;

    if (Math.abs(dist) < 18 || prefersReduced()) {
      window.scrollTo({ top: destY, behavior: 'auto' });
      return Promise.resolve();
    }

    const duration = Math.max(800, Math.min(1500, Math.abs(dist) * 1.15));
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    return new Promise((resolve) => {
      const step = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        window.scrollTo({ top: startY + dist * ease(p), behavior: 'auto' });
        if (p < 1 && state.scrollRaf !== null) {
          state.scrollRaf = requestAnimationFrame(step);
        } else {
          state.scrollRaf = null;
          resolve();
        }
      };
      state.scrollRaf = requestAnimationFrame(step);
    });
  }

  // ---------------- Single Reusable Contextual Callout ----------------
  const calloutEl = () => document.getElementById('journeyCallout');
  const progressEl = () => document.getElementById('journeyProgress');

  function clearNodeSpotlights() {
    document.querySelectorAll('.journey-focus-ring').forEach((el) => el.classList.remove('journey-focus-ring'));
    document.querySelectorAll('.nav-tab.is-journey-next, .nav-side-btn.is-journey-next').forEach((b) => b.classList.remove('is-journey-next'));
  }

  function hideCallout() {
    const c = calloutEl();
    if (c) {
      c.hidden = true;
      c.classList.remove('is-visible', 'is-bottom-dock');
    }
    state.currentCalloutKey = null;
    document.querySelectorAll('.nav-tab.is-journey-next, .nav-side-btn.is-journey-next').forEach((b) => b.classList.remove('is-journey-next'));
  }

  function positionCallout(cfg) {
    const c = calloutEl();
    if (!c || c.hidden) return;
    const arrow = c.querySelector('.jc-svg-arrow');
    const isNarrow = window.innerWidth < 860;
    let anchor = null;
    if (cfg.targetNav) {
      anchor = document.querySelector(`[data-tab="${cfg.targetNav}"]`);
    } else if (cfg.targetEl) {
      anchor = document.querySelector(cfg.targetEl);
    }

    if (isNarrow || !anchor || !cfg.targetNav) {
      c.classList.add('is-bottom-dock');
      c.style.top = '';
      c.style.left = '';
      c.style.right = '';
      if (arrow) arrow.style.display = 'none';
      return;
    }

    c.classList.remove('is-bottom-dock');
    const rect = anchor.getBoundingClientRect();
    if (rect.width < 12 || rect.right < 20 || rect.left > window.innerWidth - 20) {
      c.classList.add('is-bottom-dock');
      if (arrow) arrow.style.display = 'none';
      return;
    }

    const cardW = c.offsetWidth || 292;
    const margin = 14;
    let desiredLeft = rect.left + rect.width / 2 - cardW / 2;
    const top = Math.round(rect.bottom + 38);
    // Avoid overlapping the Overview hero's Pause button directly below "The Problem"
    const pauseBtn = state.currentTab === 'overview' ? document.getElementById('btnPulseToggle') : null;
    if (pauseBtn) {
      const pr = pauseBtn.getBoundingClientRect();
      if (pr.width > 0 && pr.top < top + 160 && pr.bottom > top - 12 && desiredLeft + cardW > pr.left - 10) {
        desiredLeft = pr.left - cardW - 10;
      }
    }
    const left = Math.max(margin, Math.min(window.innerWidth - cardW - margin, desiredLeft));
    const arrowX = Math.max(24, Math.min(cardW - 24, rect.left + rect.width / 2 - left));

    c.style.top = `${top}px`;
    c.style.left = `${Math.round(left)}px`;
    c.style.right = 'auto';
    if (arrow) {
      arrow.style.display = 'block';
      c.style.setProperty('--jc-arrow-left', `${Math.round(arrowX)}px`);
      // Restart gentle stroke draw animation
      const path = arrow.querySelector('.jc-arrow-stroke');
      if (path && !prefersReduced()) {
        path.style.animation = 'none';
        void path.getBoundingClientRect();
        path.style.animation = '';
      }
    }
  }

  function showCallout(key, opts = {}) {
    if (window.TAAL_TWIN_API?.isDemoActive?.()) return;
    if (!opts.force && isUserBusy()) {
      addTimer(() => showCallout(key, opts), 900);
      return;
    }
    if (!opts.force && state.prefs.seen[key]) return;
    const cfg = CALLOUTS[key];
    const c = calloutEl();
    if (!cfg || !c) return;

    hideCallout();
    state.currentCalloutKey = key;
    c.querySelector('.jc-eyebrow').textContent = cfg.eyebrow;
    c.querySelector('.jc-title').textContent = cfg.title;
    c.querySelector('.jc-body').textContent = cfg.body;

    const actions = c.querySelector('.jc-actions');
    if (cfg.actionType === 'complete') {
      actions.innerHTML = `
        <button type="button" class="jc-cta" data-jc-act="twin">Explore Digital Twin</button>
        <button type="button" class="jc-sec" data-jc-act="jury">Start 6-Act Demo</button>
        <button type="button" class="jc-sec" data-jc-act="overview">Overview</button>
      `;
      actions.querySelector('[data-jc-act="twin"]').onclick = () => { hideCallout(); window.TAAL_API?.goToTab('twin'); };
      actions.querySelector('[data-jc-act="jury"]').onclick = () => { hideCallout(); window.TAAL_TWIN_API?.startJuryDemo(); };
      actions.querySelector('[data-jc-act="overview"]').onclick = () => { hideCallout(); window.TAAL_API?.goToTab('overview'); };
      state.prefs.completed = true;
      savePrefs(state.prefs);
    } else {
      actions.innerHTML = `<button type="button" class="jc-cta" id="jcPrimaryBtn">${cfg.cta} →</button>`;
      actions.querySelector('#jcPrimaryBtn').onclick = () => onCalloutAction(key, cfg);
    }

    c.hidden = false;
    requestAnimationFrame(() => {
      c.classList.add('is-visible');
      positionCallout(cfg);
    });
    if (cfg.targetNav) {
      document.querySelector(`[data-tab="${cfg.targetNav}"]`)?.classList.add('is-journey-next');
    }
  }

  function onCalloutAction(key, cfg) {
    state.prefs.seen[key] = true;
    state.active = true;
    state.paused = false;
    state.prefs.dismissed = false;
    savePrefs(state.prefs);
    hideCallout();
    updateProgressPill();

    if (cfg.actionType === 'parallel_demo') {
      runParallelDividerMoment();
      return;
    }
    if (cfg.actionType === 'shield_focus') {
      const target = document.querySelector('#interventionsList');
      if (target) {
        smoothScrollToTarget(target.closest('.panel') || target).then(() => {
          target.classList.add('journey-focus-ring');
          addTimer(() => target.classList.remove('journey-focus-ring'), 2800);
          observeOnce('#interventionsList', 0.45, 2200, () => showCallout('twin_to_cascade'));
        });
      }
      return;
    }
    if (cfg.nextTab) {
      window.TAAL_API?.goToTab(cfg.nextTab);
    }
  }

  // ---------------- Live Single Caption Bar (Corridor Twin / Cascade) ----------------
  function showLiveCaption(text, nodeLabel = '') {
    const cap = document.getElementById('journeyLiveCaption');
    if (!cap) return;
    cap.innerHTML = nodeLabel ? `<span class="jlc-tag">${nodeLabel}</span><span>${text}</span>` : `<span>${text}</span>`;
    cap.hidden = false;
  }
  function hideLiveCaption() {
    const cap = document.getElementById('journeyLiveCaption');
    if (cap) cap.hidden = true;
  }

  // ---------------- Progress Pill (Bottom-Left, Discreet) ----------------
  function updateProgressPill() {
    const idx = CHAPTERS.findIndex((ch) => ch.id === state.currentTab);
    if (idx >= 0) state.chapterIdx = idx;
    const p = progressEl();
    if (!p) return;
    if (!state.active || window.TAAL_TWIN_API?.isDemoActive?.()) {
      p.hidden = true;
      return;
    }
    p.hidden = false;
    const lbl = p.querySelector('.jp-label');
    if (lbl) lbl.textContent = `Exploring TAAL · ${state.chapterIdx + 1} of ${CHAPTERS.length}`;
    const pauseBtn = p.querySelector('[data-jp="pause"]');
    if (pauseBtn) pauseBtn.textContent = state.paused ? '▶' : '⏸';
    const nextBtn = p.querySelector('[data-jp="next"]');
    if (nextBtn) nextBtn.disabled = state.chapterIdx >= CHAPTERS.length - 1;
  }

  // ---------------- IntersectionObserver Dwell Helper ----------------
  function observeOnce(selector, threshold, dwellMs, callback) {
    const target = document.querySelector(selector);
    if (!target || !('IntersectionObserver' in window)) return;
    let dwellTimer = null;
    let fired = false;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (fired) return;
        if (entry.isIntersecting && entry.intersectionRatio >= Math.min(threshold, 0.45)) {
          if (!dwellTimer) {
            dwellTimer = setTimeout(() => {
              if (fired || state.paused) return;
              fired = true;
              obs.disconnect();
              callback();
            }, dwellMs);
            state.pendingTimers.add(dwellTimer);
          }
        } else if (dwellTimer) {
          clearTimeout(dwellTimer);
          state.pendingTimers.delete(dwellTimer);
          dwellTimer = null;
        }
      });
    }, { threshold: [0.25, 0.45, 0.65] });
    obs.observe(target);
    state.observers.push(obs);
  }

  // ---------------- Smooth Slider Preview Helper (Always Yield to User) ----------------
  function animateValueRange(from, to, durationMs, onStep, onDone) {
    if (prefersReduced()) { onStep(to); if (onDone) onDone(); return; }
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => {
      const p = Math.min(1, (now - t0) / durationMs);
      onStep(from + (to - from) * ease(p));
      if (p < 1 && state.dividerAnimRaf !== null) {
        state.dividerAnimRaf = requestAnimationFrame(step);
      } else {
        state.dividerAnimRaf = null;
        if (onDone) onDone();
      }
    };
    state.dividerAnimRaf = requestAnimationFrame(step);
  }

  // ---------------- Chapter Entry Orchestration ----------------
  function enterChapter(tabId) {
    clearAllPending();
    hideCallout();
    state.currentTab = tabId;
    updateProgressPill();
    if (window.TAAL_TWIN_API?.isDemoActive?.()) return;

    // Overview welcome pointer: show once per page open/refresh (never nags again after clicking or closing during this visit)
    if (tabId === 'overview') {
      if (!state.welcomeHandled) {
        addTimer(() => {
          if (state.currentTab === 'overview' && !state.welcomeHandled) {
            state.welcomeHandled = true;
            showCallout('overview_to_problem', { force: true });
          }
        }, 1800);
      }
      return;
    }

    if (!state.active) return; // Respect manual free-browse mode once tour isn't active

    if (tabId === 'problem') {
      const scrollyPanel = document.querySelector('.problem-scrolly-panel');
      if (scrollyPanel) {
        addTimer(() => {
          smoothScrollToTarget(scrollyPanel, { padTop: 14 }).then(() => {
            // Slow gentle preview across the 6 chapters (stops immediately on user scroll!)
            if (!prefersReduced() && state.currentTab === 'problem') {
              let ch = 0;
              window.TAAL_API?.setStoryChapter?.(0);
              const advance = () => {
                if (state.currentTab !== 'problem' || state.paused || Date.now() - state.lastManualScrollAt < 4000) return;
                ch += 1;
                if (ch <= 5) {
                  window.TAAL_API?.setStoryChapter?.(ch);
                  addTimer(advance, 1900);
                }
              };
              addTimer(advance, 1900);
            }
          });
        }, 350);
      }
      observeOnce('#intervalBars', 0.45, 1600, () => showCallout('problem_to_twin'));
      return;
    }

    if (tabId === 'twin') {
      runTwinGuidedChapter();
      return;
    }

    if (tabId === 'cascade') {
      const panel = document.querySelector('#cascadeFlowSvg')?.closest('.panel');
      addTimer(async () => {
        if (state.currentTab !== 'cascade') return;
        await window.TAAL_TWIN_API?.ensureParallelLoaded?.();
        if (panel) await smoothScrollToTarget(panel, { padTop: 14 });
        const ev = window.TAAL_TWIN_API?.getEventsSummary?.();
        if (ev && !prefersReduced() && state.currentTab === 'cascade') {
          window.TAAL_TWIN_API.setTick(0);
          window.TAAL_TWIN_API.playGuided(
            320,
            (idx) => {
              if (idx === ev.releaseIdx) showLiveCaption('Crowd release begins at the monument exit.', 'T+' + ev.tOf(idx) + 'm');
              else if (idx === ev.peakGateIdx) showLiveCaption('Gate bottleneck peaks shortly after release.', 'T+' + ev.tOf(idx) + 'm');
              else if (idx === ev.evPeakIdx) showLiveCaption('EV charging & feeder peak arrives tens of minutes later.', 'T+' + ev.tOf(idx) + 'm');
            },
            () => {
              addTimer(() => showCallout('cascade_to_dpi'), 1100);
            },
            Math.min(ev.len - 1, Math.max(ev.feederPeakIdx + 6, 46))
          );
        } else {
          observeOnce('#cascadeFlowSvg', 0.45, 1800, () => showCallout('cascade_to_dpi'));
        }
      }, 320);
      return;
    }

    if (tabId === 'dpi') {
      const panel = document.querySelector('#kuramotoCanvas')?.closest('.panel');
      const prevComp = window.TAAL_API?.getState?.()?.compliance ?? 0.6;
      addTimer(async () => {
        if (panel) await smoothScrollToTarget(panel, { padTop: 14 });
        if (!prefersReduced() && state.currentTab === 'dpi') {
          window.TAAL_API?.setMode('unison');
          showLiveCaption('High synchronization (Unison) aligns visitor vectors toward peak overload.', 'DPI Preview');
          addTimer(() => {
            if (state.currentTab !== 'dpi') return;
            window.TAAL_API?.setMode('polyrhythm');
            showLiveCaption('Polyrhythm spreads visitor phases, shrinking resultant vector R₁. Try Bimodal test too!', 'DPI Preview');
            addTimer(() => {
              if (state.currentTab !== 'dpi') return;
              window.TAAL_API?.setCompliancePreview(prevComp);
              hideLiveCaption();
              showCallout('dpi_to_math');
            }, 3200);
          }, 2600);
        } else {
          observeOnce('#queueCanvas', 0.45, 1800, () => showCallout('dpi_to_math'));
        }
      }, 320);
      return;
    }

    if (tabId === 'math') {
      const playPanel = document.querySelector('#miniDpiSvg')?.closest('.panel');
      addTimer(async () => {
        if (playPanel) await smoothScrollToTarget(playPanel, { padTop: 14 });
        if (!prefersReduced() && state.currentTab === 'math') {
          animateValueRange(75, 22, 1600, (v) => window.TAAL_API?.setMiniDpiPreview?.(Math.round(v)), () => {
            addTimer(() => {
              animateValueRange(22, 75, 1400, (v) => window.TAAL_API?.setMiniDpiPreview?.(Math.round(v)));
            }, 700);
          });
        }
      }, 350);
      observeOnce('#herdDemoBars', 0.45, 1800, () => showCallout('math_to_systems'));
      return;
    }

    if (tabId === 'systems') {
      const metroPanel = document.querySelector('#metroSchematicSvg')?.closest('.panel');
      addTimer(() => { if (metroPanel) smoothScrollToTarget(metroPanel, { padTop: 14 }); }, 350);
      observeOnce('#depotVppGrid', 0.45, 1800, () => showCallout('systems_to_places'));
      return;
    }

    if (tabId === 'places') {
      observeOnce('#shadeCompareSlider', 0.55, 700, () => {
        if (!prefersReduced() && state.currentTab === 'places' && !isUserBusy()) {
          animateValueRange(10, 85, 1800, (v) => window.TAAL_API?.setShadePreview?.(Math.round(v)));
        }
      });
      observeOnce('#shadeCompareSlider', 0.45, 2600, () => showCallout('places_to_validation'));
      return;
    }

    if (tabId === 'validation') {
      const olsCard = document.querySelector('#regAR2')?.closest('.panel');
      addTimer(() => { if (olsCard) smoothScrollToTarget(olsCard, { padTop: 14 }); }, 350);
      observeOnce('#scorecardBody', 0.4, 2000, () => showCallout('validation_to_data'));
      return;
    }

    if (tabId === 'data') {
      observeOnce('#ingestLogBody', 0.35, 1800, () => showCallout('journey_complete', { force: true }));
    }
  }

  // ---------------- Corridor Twin Flagship Guided Sequence ----------------
  async function runTwinGuidedChapter() {
    const api = window.TAAL_TWIN_API;
    if (!api) return;
    const twinPanel = document.querySelector('#twinGraphSvg')?.closest('.panel');
    await api.prepareIsolatedDemo();
    state.previewOwned = true;
    if (state.currentTab !== 'twin') return;
    if (twinPanel) await smoothScrollToTarget(twinPanel, { padTop: 10 });

    const ev = api.getEventsSummary();
    if (!ev || prefersReduced()) {
      observeOnce('#compareCurtainWrap', 0.45, 1500, () => showCallout('twin_to_parallel'));
      return;
    }

    // Play calmly across the active event window (~38-48s pace!)
    const endTick = Math.min(ev.len - 1, Math.max(ev.feederPeakIdx + 6, 48));
    const intervalMs = Math.max(420, Math.round(44000 / Math.max(12, endTick)));
    showLiveCaption('Visitors begin leaving Red Fort together.', 'T+0m · Release');
    api.focusNode('venue_exit');

    api.playGuided(
      intervalMs,
      (idx) => {
        if (state.currentTab !== 'twin') return;
        const t = ev.tOf(idx);
        if (idx === Math.max(1, ev.releaseIdx - 2)) {
          showLiveCaption('Visitors begin leaving Red Fort together.', `T+${t}m · Release`);
          api.focusNode('venue_exit');
        } else if (idx === ev.peakGateIdx) {
          showLiveCaption('Concentrated arrivals create pressure at the main gate.', `T+${t}m · Peak Gate Q`);
          api.focusNode('main_gate');
        } else if (idx === ev.rickshawIdx) {
          showLiveCaption('The same crowd now affects Metro and last-mile transport.', `T+${t}m · Transport`);
          api.focusNode('rickshaw_stand');
        } else if (idx === ev.evPeakIdx) {
          showLiveCaption('Transport demand creates a delayed EV charging peak.', `T+${t}m · EV Surge`);
          api.focusNode('ev_charger_hub');
        } else if (idx === ev.feederPeakIdx) {
          showLiveCaption('A crowd event eventually influences 11kV electricity infrastructure.', `T+${t}m · Grid Load`);
          api.focusNode('feeder_11kv');
        }
      },
      () => {
        if (state.currentTab !== 'twin') return;
        showLiveCaption('Preview complete — scrub freely or compare both scenarios below.', 'Complete');
        addTimer(() => showCallout('twin_to_parallel'), 1800);
      },
      endTick
    );

    // Also allow advancing naturally if the visitor scrolls straight to Parallel Realities / Shield
    observeOnce('#compareCurtainWrap', 0.55, 1600, () => {
      if (!state.currentCalloutKey) showCallout('twin_to_parallel');
    });
    observeOnce('#interventionsList', 0.45, 2200, () => {
      showCallout('twin_to_shield');
    });
  }

  function runParallelDividerMoment() {
    const api = window.TAAL_TWIN_API;
    const wrap = document.querySelector('#compareCurtainWrap');
    if (!api || !wrap) return;
    api.stop();
    const ev = api.getEventsSummary();
    if (ev) api.setTick(ev.peakGateIdx);
    smoothScrollToTarget(wrap.closest('.panel') || wrap, { padTop: 14 }).then(() => {
      if (prefersReduced()) {
        api.setCompareSplit(50);
        addTimer(() => showCallout('twin_to_shield'), 1800);
        return;
      }
      api.setCompareSplit(25);
      animateValueRange(25, 75, 1750, (v) => api.setCompareSplit(v), () => {
        animateValueRange(75, 50, 1500, (v) => api.setCompareSplit(v), () => {
          observeOnce('#interventionsList', 0.4, 1500, () => showCallout('twin_to_shield'));
        });
      });
    });
  }

  // ---------------- Public Control API ----------------
  function startJourney(fromBeginning = true) {
    state.active = true;
    state.paused = false;
    state.welcomeHandled = true;
    state.prefs.dismissed = false;
    state.prefs.seen = {};
    savePrefs(state.prefs);
    updateProgressPill();
    if (fromBeginning) {
      window.TAAL_API?.goToTab('overview');
      addTimer(() => showCallout('overview_to_problem', { force: true }), 900);
    } else {
      enterChapter(state.currentTab);
    }
  }

  function endJourney(restore = true) {
    clearAllPending();
    hideCallout();
    state.active = false;
    state.paused = false;
    state.welcomeHandled = true;
    state.prefs.dismissed = true;
    savePrefs(state.prefs);
    if (restore && state.previewOwned) {
      state.previewOwned = false;
      window.TAAL_TWIN_API?.restoreUserState?.();
    }
    updateProgressPill();
  }

  function nextChapter() {
    const nextIdx = Math.min(CHAPTERS.length - 1, state.chapterIdx + 1);
    window.TAAL_API?.goToTab(CHAPTERS[nextIdx].id);
  }

  // ---------------- Event Wiring (Single Clean Listener Set) ----------------
  function bindEvents() {
    const c = calloutEl();
    c?.querySelector('.jc-close')?.addEventListener('click', () => {
      if (state.currentCalloutKey) state.prefs.seen[state.currentCalloutKey] = true;
      if (state.currentCalloutKey === 'overview_to_problem') {
        state.welcomeHandled = true;
        if (!state.active) state.prefs.dismissed = true;
      }
      savePrefs(state.prefs);
      hideCallout();
    });

    const p = progressEl();
    p?.querySelector('[data-jp="pause"]')?.addEventListener('click', () => {
      state.paused = !state.paused;
      if (state.paused) window.TAAL_TWIN_API?.stop?.();
      updateProgressPill();
    });
    p?.querySelector('[data-jp="next"]')?.addEventListener('click', nextChapter);
    p?.querySelector('[data-jp="restart"]')?.addEventListener('click', () => startJourney(true));
    p?.querySelector('[data-jp="end"]')?.addEventListener('click', () => endJourney(true));

    document.getElementById('btnRestartTour')?.addEventListener('click', () => startJourney(true));
    document.getElementById('btnHeaderTour')?.addEventListener('click', () => startJourney(true));

    // User interaction guards: cancel programmatic scrolling & divider animation immediately
    ['wheel', 'touchstart'].forEach((evt) => {
      window.addEventListener(evt, () => {
        state.lastManualScrollAt = Date.now();
        state.userInteractingAt = Date.now();
        cancelAutoScroll();
      }, { passive: true });
    });
    window.addEventListener('pointerdown', (e) => {
      state.userInteractingAt = Date.now();
      if (e.target.closest('#compareCurtainWrap') && state.dividerAnimRaf) {
        cancelAnimationFrame(state.dividerAnimRaf);
        state.dividerAnimRaf = null;
      }
      if (e.target.closest('#twinPlayBtn, #twinResetBtn, #twinScrubber, #twinSpeedSel, #cascadePlayBtn, #cascadeScrubber')) {
        hideLiveCaption();
      }
    }, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.currentCalloutKey) hideCallout();
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) {
        state.lastManualScrollAt = Date.now();
        cancelAutoScroll();
      }
    });
    window.addEventListener('resize', () => {
      if (state.currentCalloutKey) positionCallout(CALLOUTS[state.currentCalloutKey]);
    }, { passive: true });
    window.addEventListener('scroll', () => {
      if (state.currentCalloutKey) positionCallout(CALLOUTS[state.currentCalloutKey]);
    }, { passive: true });

    window.addEventListener('taal:tabchange', (e) => {
      enterChapter(e.detail?.tab || 'overview');
    });
  }

  window.TAAL_JOURNEY = {
    isActive: () => state.active,
    start: () => startJourney(true),
    end: () => endJourney(true),
    next: nextChapter,
    CHAPTERS,
  };

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    const initialTab = window.location.hash.replace('#', '') || 'overview';
    enterChapter(CHAPTERS.some((c) => c.id === initialTab) ? initialTab : 'overview');
  });
})();
