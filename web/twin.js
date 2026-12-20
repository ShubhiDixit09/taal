// TAAL Living Digital Twin, Parallel Realities, Scenario Lab, Interventions,
// Live Visitor SSE Loop, Sensors & Scientific Diagnostics Controller
(function () {
  const twinState = {
    corridorId: 'chandni-chowk-red-fort',
    seed: 42,
    params: {
      crowd_size: 6000,
      spread_min: 5.0,
      sync_strength: 0.90,
      compliance: 0.60,
      gate_capacity_per_min: 150,
      diversity: 0.88,
      num_waves: 4,
      wave_gap_min: 12,
      ambient_temp_c: 46,
      rickshaw_fleet: 140,
      charging_demand_kw_per_vehicle: 3.2,
    },
    presets: [],
    activePresetId: 'event-conclusion',
    parallel: null,
    tickIdx: 0,
    playing: false,
    speed: 4,
    timer: null,
    selectedNode: 'main_gate',
  };

  function el(id) { return document.getElementById(id); }

  function activeCorridor() {
    const sel = el('corridorSelect');
    return (sel && sel.value) ? sel.value : 'chandni-chowk-red-fort';
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function deltaCell(obj, unit = '', lowerIsBetter = true) {
    if (!obj) return '—';
    const d = obj.abs_delta;
    const good = lowerIsBetter ? d < -0.01 : d > 0.01;
    const bad = lowerIsBetter ? d > 0.01 : d < -0.01;
    const cls = good ? 'delta-good' : (bad ? 'delta-bad' : 'delta-neutral');
    const sign = d > 0 ? '+' : '';
    return `<span class="${cls}">${sign}${d}${unit} (${sign}${obj.pct_delta}%)</span>`;
  }

  // ---------------- Parallel Realities Run ----------------
  async function runParallel() {
    twinState.corridorId = activeCorridor();
    const res = await api('/api/twin/parallel', {
      method: 'POST',
      body: JSON.stringify({
        corridor_id: twinState.corridorId,
        seed: Number(twinState.seed),
        params: twinState.params,
      }),
    });
    twinState.parallel = res;
    const scrub = el('twinScrubber');
    const maxIdx = Math.max(0, res.baseline.timeline.length - 1);
    if (scrub) {
      scrub.max = String(maxIdx);
      if (twinState.tickIdx > maxIdx) twinState.tickIdx = 0;
      scrub.value = String(twinState.tickIdx);
    }
    renderTwinTick();
    renderParallelTable(res);
  }

  function nodeColor(loadRatio) {
    if (loadRatio >= 1.0) return 'var(--danger)';
    if (loadRatio >= 0.7) return 'var(--warning)';
    return 'var(--success)';
  }

  function renderTwinTick() {
    const p = twinState.parallel;
    if (!p) return;
    const bRow = p.baseline.timeline[twinState.tickIdx] || p.baseline.timeline[0];
    const tRow = p.taal.timeline[twinState.tickIdx] || p.taal.timeline[0];
    if (!bRow || !tRow) return;

    const lbl = el('twinClockLbl');
    if (lbl) lbl.textContent = `T + ${tRow.t} min`;
    const scrub = el('twinScrubber');
    if (scrub) scrub.value = String(twinState.tickIdx);

    const cons = p.taal.conservation;
    const cBadge = el('twinConservation');
    if (cBadge) {
      cBadge.textContent = `Conservation: ${Math.round(cons.total_arrivals)} in = ${Math.round(cons.served_plus_alt)} served + ${Math.round(cons.queued_end + cons.in_transit_end)} active`;
    }

    const svg = el('twinGraphSvg');
    if (svg) {
      const deratedKva = Math.max(1, p.taal.thermal.derated_kva);
      const nodes = [
        { id: 'venue_exit', x: 18, y: 82, w: 132, h: 78, title: 'Red Fort Exit', t: `${Math.round(tRow.gate_in)}/m`, b: `${Math.round(bRow.gate_in)}/m`, ratio: tRow.gate_in / Math.max(1, twinState.params.gate_capacity_per_min) },
        { id: 'main_gate', x: 204, y: 82, w: 136, h: 78, title: 'Main Gate Queue', t: `${Math.round(tRow.gate_q)} ppl`, b: `${Math.round(bRow.gate_q)} ppl`, ratio: tRow.gate_q / 1000 },
        { id: 'metro_station', x: 404, y: 20, w: 146, h: 76, title: 'Metro Platform', t: `${tRow.metro_density} p/m²`, b: `${bRow.metro_density} p/m²`, ratio: tRow.metro_density / 2.5 },
        { id: 'rickshaw_stand', x: 404, y: 150, w: 146, h: 76, title: 'E-Rickshaw Stand', t: `${Math.round(tRow.rickshaw_q)} q · ${tRow.battery_soc}%`, b: `${Math.round(bRow.rickshaw_q)} q`, ratio: tRow.rickshaw_q / 600 },
        { id: 'ev_charger_hub', x: 618, y: 150, w: 148, h: 76, title: 'EV Chargers', t: `${Math.round(tRow.charger_kw)} kW`, b: `${Math.round(bRow.charger_kw)} kW`, ratio: tRow.charger_kw / 450 },
        { id: 'feeder_11kv', x: 618, y: 20, w: 148, h: 76, title: '11kV Feeder', t: `${Math.round(tRow.feeder_kva)} kVA`, b: `${Math.round(bRow.feeder_kva)} kVA`, ratio: tRow.feeder_kva / deratedKva },
        { id: 'residential_lane', x: 204, y: 192, w: 136, h: 62, title: 'Mohalla Lanes', t: `${tRow.noise_db} dB`, b: `${bRow.noise_db} dB`, ratio: tRow.noise_db / 55.0 },
      ];

      const edges = [
        { id: 'e_exit_gate', d: 'M150,121 C175,121 180,121 204,121', flow: tRow.gate_in, maxF: 400 },
        { id: 'e_gate_metro', d: 'M340,108 C372,92 374,60 404,58', flow: tRow.metro_q + tRow.gate_in * 0.5, maxF: 600 },
        { id: 'e_gate_rick', d: 'M340,134 C372,150 374,186 404,188', flow: tRow.rickshaw_q + tRow.gate_in * 0.4, maxF: 500 },
        { id: 'e_rick_ev', d: 'M550,188 C582,188 588,188 618,188', flow: tRow.charger_kw, maxF: 400 },
        { id: 'e_ev_feeder', d: 'M692,150 C692,126 692,118 692,96', flow: tRow.feeder_kva - 400, maxF: 500 },
        { id: 'e_gate_res', d: 'M272,160 C272,172 272,180 272,192', flow: tRow.spill * 10, maxF: 100 },
      ];

      // Build persistent SVG DOM once so CSS flow animations never reset/stutter between ticks
      if (!svg.dataset.initialized) {
        let html = '';
        for (const e of edges) {
          html += `<path id="base_${e.id}" d="${e.d}" stroke="var(--border)" stroke-width="2" fill="none" />`;
          html += `<path id="flow_${e.id}" d="${e.d}" class="twin-edge-flow" stroke="var(--success)" stroke-width="2" style="--flow-dur:1.8s; opacity:0;" />`;
        }
        for (const n of nodes) {
          html += `
            <g class="twin-node-g" data-node="${n.id}" id="node_${n.id}">
              <rect id="ring_${n.id}" class="twin-alert-ring" x="${n.x - 3}" y="${n.y - 3}" width="${n.w + 6}" height="${n.h + 6}" rx="11" fill="none" stroke="var(--danger)" stroke-width="2" style="display:none;" />
              <rect id="bg_${n.id}" class="twin-node-card-bg" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.8" />
              <circle id="dot_${n.id}" cx="${n.x + n.w - 13}" cy="${n.y + 14}" r="3.5" fill="var(--success)" />
              <text x="${n.x + 10}" y="${n.y + 18}" font-size="10.5" font-weight="800" fill="var(--heading-top)">${n.title}</text>
              <text id="taal_${n.id}" x="${n.x + 10}" y="${n.y + 34}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700" fill="var(--success)"></text>
              <text id="bval_${n.id}" x="${n.x + 10}" y="${n.y + 47}" font-size="8.8" font-family="JetBrains Mono, monospace" fill="var(--text-muted)"></text>
              <rect x="${n.x + 10}" y="${n.y + n.h - 14}" width="${n.w - 20}" height="5" rx="2.5" fill="var(--bg-subtle)" />
              <rect id="bar_${n.id}" x="${n.x + 10}" y="${n.y + n.h - 14}" width="4" height="5" rx="2.5" fill="var(--success)" style="transition: width 0.22s ease, fill 0.25s ease;" />
            </g>
          `;
        }
        svg.innerHTML = html;
        svg.dataset.initialized = '1';
        svg.querySelectorAll('.twin-node-g').forEach((g) => {
          g.addEventListener('click', () => {
            twinState.selectedNode = g.dataset.node;
            renderTwinTick();
          });
        });
      }

      // Smooth in-place updates preserve running dash/pulse animations at 60 FPS
      for (const e of edges) {
        const norm = Math.min(1, Math.max(0, e.flow / Math.max(1, e.maxF)));
        const strokeW = (1.6 + norm * 3.0).toFixed(1);
        const color = norm > 0.78 ? 'var(--danger)' : (norm > 0.4 ? 'var(--warning)' : 'var(--success)');
        const dur = norm > 0.04 ? (2.6 - norm * 1.9).toFixed(2) + 's' : '3s';
        const basePath = svg.querySelector(`#base_${e.id}`);
        const flowPath = svg.querySelector(`#flow_${e.id}`);
        if (basePath) basePath.setAttribute('stroke-width', strokeW);
        if (flowPath) {
          flowPath.setAttribute('stroke', color);
          flowPath.setAttribute('stroke-width', strokeW);
          flowPath.style.setProperty('--flow-dur', dur);
          flowPath.style.opacity = norm > 0.03 ? '1' : '0';
        }
      }

      for (const n of nodes) {
        const clamped = Math.min(1, Math.max(0, n.ratio));
        const isSel = twinState.selectedNode === n.id;
        const statusCol = nodeColor(n.ratio);
        const stroke = isSel ? 'var(--accent)' : statusCol;
        const barW = Math.max(4, Math.round(clamped * (n.w - 20)));
        const ring = svg.querySelector(`#ring_${n.id}`);
        const bg = svg.querySelector(`#bg_${n.id}`);
        const dot = svg.querySelector(`#dot_${n.id}`);
        const tTxt = svg.querySelector(`#taal_${n.id}`);
        const bTxt = svg.querySelector(`#bval_${n.id}`);
        const bar = svg.querySelector(`#bar_${n.id}`);
        if (ring) ring.style.display = n.ratio >= 1.0 ? 'inline' : 'none';
        if (bg) {
          bg.setAttribute('stroke', stroke);
          bg.setAttribute('stroke-width', isSel ? '2.8' : '1.8');
        }
        if (dot) dot.setAttribute('fill', statusCol);
        if (tTxt) {
          tTxt.setAttribute('fill', statusCol);
          tTxt.textContent = `TAAL: ${n.t}`;
        }
        if (bTxt) bTxt.textContent = `Base: ${n.b}`;
        if (bar) {
          bar.setAttribute('width', String(barW));
          bar.setAttribute('fill', statusCol);
        }
      }
    }

    const insp = el('twinNodeInspector');
    if (insp) {
      const derated = Math.round(p.taal.thermal.derated_kva);
      const info = {
        venue_exit: { label: 'Red Fort Exit', t: `${Math.round(tRow.gate_in)} / min`, b: `${Math.round(bRow.gate_in)} / min`, cap: `${twinState.params.gate_capacity_per_min} / min`, note: 'Exogenous visitor release entering gate queue.' },
        main_gate: { label: 'Main Gate Queue', t: `${Math.round(tRow.gate_q)} ppl`, b: `${Math.round(bRow.gate_q)} ppl`, cap: '1,000 ppl threshold', note: 'Forced waiting queue when arrival rate exceeds gate throughput.' },
        metro_station: { label: 'Metro Platform', t: `${tRow.metro_density} p/m²`, b: `${bRow.metro_density} p/m²`, cap: '< 2.5 p/m² safe', note: 'Lagged +8 min platform crowding proxy.' },
        rickshaw_stand: { label: 'E-Rickshaw Stand', t: `${Math.round(tRow.rickshaw_q)} ppl`, b: `${Math.round(bRow.rickshaw_q)} ppl`, cap: `Fleet SoC ${tRow.battery_soc}%`, note: 'Lagged +20 min last-mile queue & fleet battery state.' },
        ev_charger_hub: { label: 'EV Charger Hub', t: `${Math.round(tRow.charger_kw)} kW`, b: `${Math.round(bRow.charger_kw)} kW`, cap: '450 kW peak ref', note: 'Lagged +50 min fleet recharge surge.' },
        feeder_11kv: { label: '11kV Feeder', t: `${Math.round(tRow.feeder_kva)} kVA`, b: `${Math.round(bRow.feeder_kva)} kVA`, cap: `${derated} kVA derated`, note: 'IEEE C57.91 safe limit adjusted for ambient heat.' },
        residential_lane: { label: 'Mohalla Lanes', t: `${tRow.noise_db} dB`, b: `${bRow.noise_db} dB`, cap: '55 dB veto limit', note: `Spillover proxy: TAAL ${tRow.spill} vs Base ${bRow.spill}.` },
      }[twinState.selectedNode] || { label: 'Node', t: '—', b: '—', cap: '—', note: '' };
      insp.innerHTML = `
        <span class="node-role">Live Node Inspector</span>
        <h3>${esc(info.label)}</h3>
        <div class="insp-row"><span>Clock</span><strong>T + ${tRow.t} min</strong></div>
        <div class="insp-row"><span>TAAL Policy</span><strong>${esc(info.t)}</strong></div>
        <div class="insp-row"><span>Baseline</span><strong>${esc(info.b)}</strong></div>
        <div class="insp-row"><span>Limit / Ref</span><strong>${esc(info.cap)}</strong></div>
        <p style="font-size:0.78rem;color:var(--text-secondary);margin-top:4px;">${esc(info.note)}</p>
      `;
    }
  }

  function renderParallelTable(res) {
    const c = res.comparison;
    const bm = res.baseline.metrics;
    const tm = res.taal.metrics;

    const kStrip = el('parallelKpiStrip');
    if (kStrip) {
      kStrip.innerHTML = `
        <div class="pk-chip"><span>Peak Queue</span><strong class="${c.peak_queue.abs_delta < 0 ? 'text-success' : 'text-danger'}">${c.peak_queue.pct_delta > 0 ? '+' : ''}${c.peak_queue.pct_delta}%</strong></div>
        <div class="pk-chip"><span>p95 Wait</span><strong class="${c.p95_wait_min.abs_delta < 0 ? 'text-success' : 'text-danger'}">${c.p95_wait_min.pct_delta > 0 ? '+' : ''}${c.p95_wait_min.pct_delta}%</strong></div>
        <div class="pk-chip"><span>Mohalla Spillover</span><strong class="${c.resident_spillover_total.abs_delta <= 0 ? 'text-success' : 'text-danger'}">${c.resident_spillover_total.pct_delta > 0 ? '+' : ''}${c.resident_spillover_total.pct_delta}%</strong></div>
        <div class="pk-chip"><span>HHI Concentration</span><strong class="${tm.herding_risk ? 'text-danger' : 'text-success'}">${tm.hhi}</strong></div>
      `;
    }

    const verdict = el('parallelVerdict');
    if (verdict) {
      if (tm.herding_risk) {
        verdict.className = 'callout';
        verdict.innerHTML = `<strong>HONEST WARNING — Herding Failure:</strong> Under these parameters, concentration reached <strong>HHI = ${tm.hhi}</strong> (&gt;0.38 limit). TAAL suspended/flagged this policy rather than pretending it helped.`;
      } else if (c.net_wait_saved_after_voluntary_pmin < 0) {
        verdict.className = 'callout';
        verdict.innerHTML = `<strong>HONEST RESULT — Net Waiting Increased:</strong> Forced queue dropped, but voluntary wave delay exceeded forced savings (net <strong>${c.net_wait_saved_after_voluntary_pmin} person-min</strong>). Consider fewer/closer waves or higher gate capacity.`;
      } else {
        verdict.className = 'callout success';
        verdict.innerHTML = `<strong>Net Benefit Verified (Seed ${res.seed}):</strong> Saves <strong>${c.forced_wait_saved_person_min.toLocaleString()}</strong> forced wait person-min and <strong>${c.net_wait_saved_after_voluntary_pmin.toLocaleString()}</strong> net person-min even <em>after</em> counting voluntary exit delays! Live QR visitor acceptances included: <strong>${res.live_visitor_acceptances || 0}</strong>.`;
      }
    }

    const tbody = el('parallelBody');
    if (!tbody) return;
    tbody.innerHTML = `
      <tr><td><strong>Peak Queue</strong></td><td>${bm.peak_queue}</td><td>${tm.peak_queue}</td><td>${deltaCell(c.peak_queue, ' ppl', true)}</td></tr>
      <tr><td><strong>Avg / Median / p95 Wait</strong></td><td>${bm.avg_wait_min} / ${bm.median_wait_min} / ${bm.p95_wait_min} m</td><td>${tm.avg_wait_min} / ${tm.median_wait_min} / ${tm.p95_wait_min} m</td><td>${deltaCell(c.p95_wait_min, ' m p95', true)}</td></tr>
      <tr><td><strong>Forced Wait (person-min)</strong></td><td>${bm.forced_wait_person_min.toLocaleString()}</td><td>${tm.forced_wait_person_min.toLocaleString()}</td><td>${deltaCell(c.forced_wait_person_min, '', true)}</td></tr>
      <tr><td><strong>Voluntary Delay (honestly counted)</strong></td><td>0</td><td>${tm.voluntary_delay_person_min.toLocaleString()}</td><td><span class="delta-neutral">+${tm.voluntary_delay_person_min.toLocaleString()}</span></td></tr>
      <tr><td><strong>Total Wait incl. Voluntary</strong></td><td>${bm.total_wait_incl_voluntary_pmin.toLocaleString()}</td><td>${tm.total_wait_incl_voluntary_pmin.toLocaleString()}</td><td>${deltaCell(c.total_wait_incl_voluntary_pmin, '', true)}</td></tr>
      <tr><td><strong>Overload Duration</strong></td><td>${bm.overload_minutes} min</td><td>${tm.overload_minutes} min</td><td>${deltaCell(c.overload_minutes, ' min', true)}</td></tr>
      <tr><td><strong>DPI (R1 / R2 harmonic)</strong></td><td>${bm.peak_dpi_r1} / ${bm.peak_dpi_r2}</td><td>${tm.peak_dpi_r1} / ${tm.peak_dpi_r2}</td><td>${deltaCell(c.peak_dpi_r1, '', true)}</td></tr>
      <tr><td><strong>Peak 11kV Feeder Load</strong></td><td>${bm.peak_feeder_kva} kVA (${bm.feeder_loading_derated_pct}%)</td><td>${tm.peak_feeder_kva} kVA (${tm.feeder_loading_derated_pct}%)</td><td>${deltaCell(c.peak_feeder_kva, ' kVA', true)}</td></tr>
      <tr><td><strong>Resident Spillover Proxy</strong></td><td>${bm.resident_spillover_total}</td><td>${tm.resident_spillover_total}</td><td>${deltaCell(c.resident_spillover_total, '', true)}</td></tr>
      <tr><td><strong>Anti-Herding (HHI / Entropy)</strong></td><td>${bm.hhi} / ${(bm.normalized_entropy * 100).toFixed(0)}%</td><td>${tm.hhi} / ${(tm.normalized_entropy * 100).toFixed(0)}%</td><td><span class="${tm.herding_risk ? 'delta-bad' : 'delta-good'}">${tm.herding_risk ? 'HERDING RISK' : 'Safe ≤ 0.38'}</span></td></tr>
    `;
  }

  // Playback Controls
  function stopPlay() {
    twinState.playing = false;
    if (twinState.timer) clearInterval(twinState.timer);
    twinState.timer = null;
    const btn = el('twinPlayBtn');
    if (btn) btn.textContent = '▶ Play';
  }

  function startPlay() {
    if (!twinState.parallel) return;
    stopPlay();
    twinState.playing = true;
    const btn = el('twinPlayBtn');
    if (btn) btn.textContent = '⏸ Pause';
    const intervalMs = Math.max(40, Math.round(360 / twinState.speed));
    twinState.timer = setInterval(() => {
      const len = twinState.parallel.baseline.timeline.length;
      if (twinState.tickIdx >= len - 1) {
        stopPlay();
        return;
      }
      twinState.tickIdx += 1;
      renderTwinTick();
    }, intervalMs);
  }

  // ---------------- Scenario Lab ----------------
  async function loadPresetsAndScenarios() {
    const pData = await api('/api/scenarios/presets');
    twinState.presets = pData.presets || [];
    const wrap = el('presetStrip');
    if (wrap) {
      wrap.innerHTML = twinState.presets.map((pr) =>
        `<button type="button" class="preset-chip ${pr.id === twinState.activePresetId ? 'active' : ''}" data-preset="${pr.id}" title="${esc(pr.description)}">${esc(pr.name)}</button>`
      ).join('');
      wrap.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = twinState.presets.find((x) => x.id === btn.dataset.preset);
          if (!found) return;
          twinState.activePresetId = found.id;
          twinState.seed = found.seed;
          twinState.params = { ...twinState.params, ...found };
          syncLabInputs();
          wrap.querySelectorAll('.preset-chip').forEach((c) => c.classList.toggle('active', c.dataset.preset === found.id));
          runParallel().catch(() => {});
        });
      });
    }
    syncLabInputs();
    loadSavedScenarios();
  }

  function syncLabInputs() {
    const map = {
      labCrowd: ['crowd_size', 'labCrowdLbl', ''],
      labCompliance: ['compliance', 'labCompLbl', '%', 100],
      labDiversity: ['diversity', 'labDivLbl', '%', 100],
      labGateCap: ['gate_capacity_per_min', 'labGateLbl', '/m'],
      labAmbient: ['ambient_temp_c', 'labAmbLbl', '°C'],
      labSeed: ['_seed', null, ''],
    };
    for (const [id, [key, lblId, unit, mult]] of Object.entries(map)) {
      const inp = el(id);
      if (!inp) continue;
      const val = key === '_seed' ? twinState.seed : twinState.params[key];
      inp.value = String(mult ? Math.round(val * mult) : val);
      if (lblId && el(lblId)) el(lblId).textContent = `${mult ? Math.round(val * mult) : val}${unit}`;
    }
  }

  async function loadSavedScenarios() {
    const data = await api('/api/scenarios');
    const wrap = el('savedScenariosList');
    if (!wrap) return;
    const rows = data.scenarios || [];
    wrap.innerHTML = rows.length
      ? rows.map((s) => `
          <div class="place-row">
            <div><strong>${esc(s.name)}</strong><div class="place-row-meta">Seed ${s.seed} · Crowd ${s.params.crowd_size} · Comp ${Math.round((s.params.compliance || 0.6) * 100)}%</div></div>
            <div class="btn-row">
              <button type="button" class="btn-secondary" data-load-scen="${s.id}">Load</button>
              <button type="button" class="btn-danger-ghost" data-del-scen="${s.id}">Delete</button>
            </div>
          </div>`).join('')
      : '<div class="place-row-meta">No saved custom scenarios yet.</div>';

    wrap.querySelectorAll('[data-load-scen]').forEach((b) => {
      b.addEventListener('click', () => {
        const found = rows.find((x) => x.id === b.dataset.loadScen);
        if (!found) return;
        twinState.seed = found.seed;
        twinState.params = { ...twinState.params, ...found.params };
        syncLabInputs();
        runParallel();
      });
    });
    wrap.querySelectorAll('[data-del-scen]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api(`/api/scenarios/${encodeURIComponent(b.dataset.delScen)}`, { method: 'DELETE' });
        loadSavedScenarios();
      });
    });
  }

  // ---------------- Monte Carlo Background Job ----------------
  async function runMonteCarlo() {
    const box = el('mcResultBox');
    if (box) { box.style.display = 'block'; box.innerHTML = 'Running 100 seeded Monte Carlo simulations in background…'; }
    const start = await api('/api/mc/start', {
      method: 'POST',
      body: JSON.stringify({ corridor_id: activeCorridor(), params: twinState.params, runs: 100, seed: Number(twinState.seed) }),
    });
    const poll = setInterval(async () => {
      const st = await api(`/api/mc/${encodeURIComponent(start.job_id)}`);
      if (st.status === 'completed' && st.result) {
        clearInterval(poll);
        const r = st.result;
        if (box) {
          box.className = 'callout success';
          box.innerHTML = `<strong>Monte Carlo (${r.runs} seeded runs, base=${r.base_seed}):</strong>
            Peak queue p10/p50/p90 — Base <strong>${r.baseline_peak_queue.p10} / ${r.baseline_peak_queue.p50} / ${r.baseline_peak_queue.p90}</strong> vs
            TAAL <strong>${r.taal_peak_queue.p10} / ${r.taal_peak_queue.p50} / ${r.taal_peak_queue.p90}</strong>.
            TAAL achieved lower peak queue in <strong>${r.taal_lower_peak_queue_pct}%</strong> of runs.`;
        }
      } else if (st.status === 'failed') {
        clearInterval(poll);
        if (box) box.innerHTML = `Monte Carlo failed: ${esc(st.error)}`;
      }
    }, 500);
  }

  // ---------------- Interventions & Resident Shield ----------------
  async function loadInterventions() {
    const cid = activeCorridor();
    const data = await api(`/api/interventions?corridor_id=${encodeURIComponent(cid)}`);
    renderInterventions(data.interventions || []);
    loadAuditLog();
  }

  function renderInterventions(list) {
    const wrap = el('interventionsList');
    if (!wrap) return;
    if (!list.length) {
      wrap.innerHTML = '<p class="panel-desc">Click <strong>Generate &amp; Evaluate Candidates</strong> to test interventions against Resident Shield hard constraints.</p>';
      return;
    }
    wrap.innerHTML = list.map((it) => {
      const cls = it.status === 'auto_rejected' ? 'rejected' : (it.status === 'executed' ? 'executed' : '');
      const fails = (it.failed_rules || []).length
        ? `<ul class="int-fail-list">${it.failed_rules.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`
        : '';
      const actions = it.constraint_status === 'REJECTED'
        ? `<span class="veto-chip">BLOCKED BY RESIDENT SHIELD</span>`
        : (it.constraint_status === 'BASELINE'
            ? `<span class="tag">Baseline Reference</span>`
            : `<div class="btn-row">
                <button type="button" class="btn-secondary" data-int-act="approve" data-int-id="${it.id}">Approve</button>
                <button type="button" class="btn-primary" data-int-act="execute" data-int-id="${it.id}">Execute in Twin</button>
                <button type="button" class="btn-danger-ghost" data-int-act="rollback" data-int-id="${it.id}">Rollback</button>
               </div>`);
      return `
        <div class="int-card ${cls}">
          <div class="int-card-head">
            <strong>${esc(it.title)}</strong>
            <span class="tag">${esc(it.status.toUpperCase())} · Score ${it.score}</span>
          </div>
          <p class="panel-desc">${esc(it.action)}</p>
          <div class="place-row-meta"><strong>Benefit:</strong> ${esc(it.expected_benefit)} · <strong>Trade-off:</strong> ${esc(it.inconvenience)}</div>
          ${fails}
          ${actions}
        </div>`;
    }).join('');

    wrap.querySelectorAll('[data-int-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/interventions/${encodeURIComponent(btn.dataset.intId)}/decision`, {
            method: 'POST',
            body: JSON.stringify({ action: btn.dataset.intAct }),
          });
          await loadInterventions();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  async function loadAuditLog() {
    const data = await api(`/api/audit-log?corridor_id=${encodeURIComponent(activeCorridor())}`);
    const body = el('auditLogBody');
    if (!body) return;
    const rows = data.logs || [];
    body.innerHTML = rows.length
      ? rows.slice(0, 15).map((r) => `<tr><td><code>${esc(r.action)}</code></td><td>${esc(r.actor)}</td><td>${esc(r.summary)}</td><td>${esc((r.created_at || '').slice(11, 19))}</td></tr>`).join('')
      : '<tr><td colspan="4">No decisions logged yet.</td></tr>';
  }

  // ---------------- Live Visitor Feedback + Sensors + SSE ----------------
  async function loadVisitorAndSensors() {
    const cid = activeCorridor();
    const vs = await api(`/api/credits/ledger?corridor_id=${encodeURIComponent(cid)}`);
    if (el('vcPending')) el('vcPending').textContent = vs.counts.pending;
    if (el('vcAccepted')) el('vcAccepted').textContent = vs.counts.accepted;
    if (el('vcRejected')) el('vcRejected').textContent = vs.counts.rejected;
    if (el('vcSwapped')) el('vcSwapped').textContent = vs.counts.swapped_back;

    const sens = await api('/api/sensors/devices');
    const sBox = el('sensorDevicesList');
    if (sBox) {
      const devs = sens.devices || [];
      sBox.innerHTML = devs.length
        ? devs.map((d) => `<div class="place-row"><div><strong>${esc(d.device_id)}</strong> <span class="tag">${esc(d.kind)}</span><div class="place-row-meta">${esc(d.node)} · In ${Math.round(d.total_in)} · Out ${Math.round(d.total_out)}</div></div><span class="source-pill real-data">${esc(d.status)}</span></div>`).join('')
        : '<div class="place-row-meta">No sensor packets received yet. Click <strong>Simulate ESP32 Tick</strong> to test the hardware ingestion pathway.</div>';
    }
  }

  async function loadScienceDiagnostics() {
    const box = el('scienceDiagBox');
    if (!box) return;
    const d = await api('/api/science/diagnostics', { method: 'POST', body: '{}' });
    const bi = d.bimodal_dpi_test;
    const rs = d.reflexive_stable;
    const ru = d.reflexive_unstable_demo;
    const lag = d.cascade_lag_estimate;
    const ols = d.time_aware_ols;
    box.innerHTML = `
      <div class="formula-card">
        <span class="node-role">Bimodal DPI Failure Check</span>
        <div class="formula-expr">R1 = ${bi.r1} &nbsp;|&nbsp; R2 = ${bi.r2}</div>
        <p>${bi.bimodal_cancellation_warning ? '⚠️ <strong>Detected!</strong> Two opposite waves cancelled in R1 while R2 &amp; peak/cap (' + bi.peak_to_capacity + '×) caught the real surge.' : 'Normal unimodal distribution.'}</p>
      </div>
      <div class="formula-card">
        <span class="node-role">Reflexive Fixed-Point Solver</span>
        <div class="formula-expr">${rs.status} (${rs.iterations} iters)</div>
        <p>Damped: p*=${rs.fixed_point_share_a}. Unstable test: <strong>${ru.status}</strong> → ${esc(ru.fallback_action || '—')}</p>
      </div>
      <div class="formula-card">
        <span class="node-role">Cross-Correlation Cascade Lag</span>
        <div class="formula-expr">${lag.estimated_lag_min} min (90% CI ${lag.ci_90_min[0]}–${lag.ci_90_min[1]}m)</div>
        <p>r = ${lag.max_correlation_r}. Correlation ≠ causation; validate in field trials.</p>
      </div>
      <div class="formula-card">
        <span class="node-role">Time-Aware 70/30 OLS Test</span>
        <div class="formula-expr">OOS R²: ${ols.model_a.test.r2} → ${ols.model_b.test.r2}</div>
        <p>RMSE drop: <strong>${ols.oos_rmse_reduction_pct}%</strong> (MAE ${ols.model_a.test.mae} → ${ols.model_b.test.mae}). <em>${esc(ols.source)}</em>.</p>
      </div>
    `;
  }

  function connectSSE() {
    if (!window.EventSource) return;
    try {
      const es = new EventSource('/api/stream');
      es.addEventListener('connected', () => { if (el('sseStatus')) el('sseStatus').textContent = 'LIVE SSE'; });
      es.addEventListener('visitor_update', () => { loadVisitorAndSensors(); runParallel().catch(() => {}); });
      es.addEventListener('sensor_packet', () => { loadVisitorAndSensors(); });
      es.addEventListener('interventions_updated', () => { loadInterventions(); });
      es.onerror = () => { if (el('sseStatus')) el('sseStatus').textContent = 'RECONNECTING'; };
    } catch (_) {}
  }

  // ---------------- Wire Controls on Boot ----------------
  function bindEvents() {
    el('twinPlayBtn')?.addEventListener('click', () => (twinState.playing ? stopPlay() : startPlay()));
    el('twinResetBtn')?.addEventListener('click', () => { stopPlay(); twinState.tickIdx = 0; renderTwinTick(); });
    el('twinSpeedSel')?.addEventListener('change', (e) => { twinState.speed = Number(e.target.value); if (twinState.playing) startPlay(); });
    el('twinScrubber')?.addEventListener('input', (e) => { stopPlay(); twinState.tickIdx = Number(e.target.value); renderTwinTick(); });

    el('btnExportParallel')?.addEventListener('click', () => {
      if (!twinState.parallel) return;
      const blob = new Blob([JSON.stringify(twinState.parallel, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `taal_parallel_realities_seed_${twinState.seed}.json`;
      a.click();
    });

    const labDebounce = { t: null };
    const onLabInput = () => {
      twinState.params.crowd_size = Number(el('labCrowd')?.value || 6000);
      twinState.params.compliance = Number(el('labCompliance')?.value || 60) / 100;
      twinState.params.diversity = Number(el('labDiversity')?.value || 88) / 100;
      twinState.params.gate_capacity_per_min = Number(el('labGateCap')?.value || 150);
      twinState.params.ambient_temp_c = Number(el('labAmbient')?.value || 46);
      twinState.seed = Number(el('labSeed')?.value || 42);
      syncLabInputs();
      clearTimeout(labDebounce.t);
      labDebounce.t = setTimeout(() => runParallel().catch(() => {}), 140);
    };
    ['labCrowd', 'labCompliance', 'labDiversity', 'labGateCap', 'labAmbient', 'labSeed'].forEach((id) => {
      el(id)?.addEventListener('input', onLabInput);
    });

    el('btnSaveScenario')?.addEventListener('click', async () => {
      const name = prompt('Name this reproducible scenario:', `Scenario (seed ${twinState.seed})`);
      if (!name) return;
      await api('/api/scenarios', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor(), name, seed: twinState.seed, params: twinState.params }) });
      loadSavedScenarios();
    });

    el('btnRunMC')?.addEventListener('click', () => runMonteCarlo().catch((e) => alert(e.message)));

    el('btnGenInterventions')?.addEventListener('click', async () => {
      await api('/api/interventions/generate', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor(), seed: twinState.seed, params: twinState.params }) });
      await loadInterventions();
    });

    el('btnSimSensor')?.addEventListener('click', async () => {
      await api('/api/sensors/simulate-tick', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor() }) });
      await loadVisitorAndSensors();
    });

    // One-click real guided 3-minute Jury Demo (exercises REAL APIs!)
    el('btnRunJuryDemo')?.addEventListener('click', async () => {
      const btn = el('btnRunJuryDemo');
      if (btn) btn.textContent = 'Running real demo…';
      try {
        twinState.seed = 42;
        twinState.params = { ...twinState.params, crowd_size: 6000, spread_min: 5.0, compliance: 0.60, diversity: 0.88, ambient_temp_c: 46.0 };
        syncLabInputs();
        await runParallel();
        await api('/api/interventions/generate', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor(), seed: 42, params: twinState.params }) });
        await loadInterventions();
        await api('/api/sensors/simulate-tick', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor() }) });
        await loadVisitorAndSensors();
        twinState.tickIdx = 0;
        startPlay();
      } finally {
        if (btn) btn.textContent = '▶ Run 3-Min Jury Demo';
      }
    });

    el('corridorSelect')?.addEventListener('change', () => {
      runParallel().catch(() => {});
      loadInterventions().catch(() => {});
      loadVisitorAndSensors().catch(() => {});
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadPresetsAndScenarios().catch(() => {});
    runParallel().catch(() => {});
    loadInterventions().catch(() => {});
    loadVisitorAndSensors().catch(() => {});
    loadScienceDiagnostics().catch(() => {});
    connectSSE();
  });
})();
