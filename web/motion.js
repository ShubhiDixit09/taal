// TAAL v4 Motion Engine — Reusable choreography, spring counters, sliding indicators,
// centralized rAF lifecycle & View Transitions fallback.
(function () {
  const prefersReduced = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // Smooth numeric counter transition with brief emphasis (never blocks readability)
  const numAnims = new WeakMap();
  function animateNumber(el, targetVal, fmtFn, durationMs = 420) {
    if (!el || typeof targetVal !== 'number' || !Number.isFinite(targetVal)) return;
    const prevAnim = numAnims.get(el);
    if (prevAnim) cancelAnimationFrame(prevAnim);

    const prevRaw = el.dataset.numVal !== undefined ? Number(el.dataset.numVal) : targetVal;
    el.dataset.numVal = String(targetVal);

    if (prefersReduced() || Math.abs(targetVal - prevRaw) < 1e-4 || durationMs <= 0) {
      el.textContent = fmtFn(targetVal);
      return;
    }

    const t0 = performance.now();
    el.classList.remove('is-num-updated');
    // Force micro reflow only on actual value change
    if (Math.abs(targetVal - prevRaw) > 0.01) {
      void el.offsetWidth;
      el.classList.add('is-num-updated');
    }

    const step = (now) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const val = prevRaw + (targetVal - prevRaw) * easeOutExpo(p);
      el.textContent = fmtFn(p < 1 ? val : targetVal);
      if (p < 1) {
        numAnims.set(el, requestAnimationFrame(step));
      } else {
        numAnims.delete(el);
      }
    };
    numAnims.set(el, requestAnimationFrame(step));
  }

  // Sliding underline indicator for the horizontal navbar
  function syncNavIndicator(navEl, activeBtn) {
    if (!navEl) return;
    let ind = navEl.querySelector('.nav-sliding-indicator');
    if (!ind) {
      ind = document.createElement('span');
      ind.className = 'nav-sliding-indicator';
      ind.setAttribute('aria-hidden', 'true');
      navEl.appendChild(ind);
    }
    if (!activeBtn || activeBtn.classList.contains('nav-side-btn')) {
      ind.style.opacity = '0';
      return;
    }
    const navRect = navEl.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    if (btnRect.width < 4) {
      ind.style.opacity = '0';
      return;
    }
    const left = btnRect.left - navRect.left + navEl.scrollLeft;
    ind.style.opacity = '1';
    ind.style.width = `${Math.round(btnRect.width)}px`;
    ind.style.transform = `translateX(${Math.round(left)}px)`;
  }

  // Smooth sliding pill indicator inside any .segmented-control
  function syncSegmentedIndicator(segEl) {
    if (!segEl) return;
    const activeBtn = segEl.querySelector('.btn-segment.active');
    let pill = segEl.querySelector('.seg-sliding-pill');
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'seg-sliding-pill';
      pill.setAttribute('aria-hidden', 'true');
      segEl.prepend(pill);
      segEl.classList.add('has-sliding-pill');
    }
    if (!activeBtn) { pill.style.opacity = '0'; return; }
    const sRect = segEl.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    if (bRect.width < 4) return;
    pill.style.opacity = '1';
    pill.style.width = `${bRect.width}px`;
    pill.style.height = `${bRect.height}px`;
    pill.style.transform = `translate(${bRect.left - sRect.left - 3}px, ${bRect.top - sRect.top - 3}px)`;
  }

  function refreshAllSegmentedIndicators() {
    document.querySelectorAll('.segmented-control').forEach(syncSegmentedIndicator);
  }

  // Safe View Transitions wrapper for tab/mode changes
  function withViewTransition(fn) {
    if (prefersReduced() || typeof document.startViewTransition !== 'function') {
      fn();
      return;
    }
    try {
      document.startViewTransition(() => fn());
    } catch (_) {
      fn();
    }
  }

  // Scale canvas sharply on Retina / HiDPI screens
  function fitCanvasDPR(canvas, logicalW, logicalH) {
    if (!canvas) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(logicalW * dpr) || canvas.height !== Math.round(logicalH * dpr)) {
      canvas.width = Math.round(logicalW * dpr);
      canvas.height = Math.round(logicalH * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  window.addEventListener('resize', () => {
    refreshAllSegmentedIndicators();
    const nav = document.getElementById('navLinks');
    const act = nav?.querySelector('.nav-tab.active');
    syncNavIndicator(nav, act);
  }, { passive: true });

  window.TAAL_MOTION = {
    prefersReduced,
    easeOutExpo,
    easeInOutCubic,
    animateNumber,
    syncNavIndicator,
    syncSegmentedIndicator,
    refreshAllSegmentedIndicators,
    withViewTransition,
    fitCanvasDPR,
  };
})();
