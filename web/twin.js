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
      const nodes = [
        { id: 'venue_exit', x: 30, y: 80, w: 120, h: 64, title: 'Red Fort Exit', b: `${Math.round(bRow.gate_in)}/m`, t: `${Math.round(tRow.gate_in)}/m`, ratio: tRow.gate_in / Math.max(1, twinState.params.gate_capacity_per_min) },
        { id: 'main_gate', x: 195, y: 80, w: 130, h: 64, title: 'Main Gate Q', b: `${Math.round(bRow.gate_q)}`, t: `${Math.round(tRow.gate_q)}`, ratio: tRow.gate_q / 1000 },
        { id: 'metro_station', x: 375, y: 20, w: 135, h: 64, title: 'Metro Platform', b: `${bRow.metro_density} p/m²`, t: `${tRow.metro_density} p/m²`, ratio: tRow.metro_density / 2.5 },
        { id: 'rickshaw_stand', x: 375, y: 140, w: 135, h: 64, title: 'E-Rickshaw Q', b: `${Math.round(bRow.rickshaw_q)}`, t: `${Math.round(tRow.rickshaw_q)}`, ratio: tRow.rickshaw_q / 600 },
        { id: 'ev_charger_hub', x: 560, y: 140, w: 130, h: 64, title: 'EV Chargers', b: `${Math.round(bRow.charger_kw)} kW`, t: `${Math.round(tRow.charger_kw)} kW`, ratio: tRow.charger_kw / 450 },
        { id: 'feeder_11kv', x: 560, y: 20, w: 130, h: 64, title: '11kV Feeder', b: `${Math.round(bRow.feeder_kva)} kVA`, t: `${Math.round(tRow.feeder_kva)} kVA`, ratio: tRow.feeder_kva / Math.max(1, p.taal.thermal.derated_kva) },
        { id: 'residential_lane', x: 195, y: 190, w: 130, h: 52, title: 'Mohalla Lanes', b: `${bRow.noise_db} dB`, t: `${tRow.noise_db} dB`, ratio: tRow.noise_db / 55.0 },
      ];

      const edges = [
        [150, 112, 195, 112],
        [325, 100, 375, 52],
        [325, 124, 375, 172],
        [510, 172, 560, 172],
        [625, 140, 625, 84],
        [260, 144, 260, 190],
      ];

      let html = '';
      for (const [x1, y1, x2, y2] of edges) {
        html += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--border-strong)" stroke-width="2.5" stroke-dasharray="6,4" />`;
      }
      for (const n of nodes) {
        const stroke = twinState.selectedNode === n.id ? 'var(--accent)' : nodeColor(n.ratio);
        html += `
          <g class="twin-node-g" data-node="${n.id}">
            <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" fill="var(--bg-surface)" stroke="${stroke}" stroke-width="${twinState.selectedNode === n.id ? 3 : 2}" />
            <text x="${n.x + n.w / 2}" y="${n.y + 18}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--heading-top)">${n.title}</text>
            <text x="${n.x + n.w / 2}" y="${n.y + 36}" text-anchor="middle" font-size="10" font-family="JetBrains Mono, monospace" fill="var(--text-secondary)">TAAL: ${n.t}</text>
            <text x="${n.x + n.w / 2}" y="${n.y + 50}" text-anchor="middle" font-size="9.5" font-family="JetBrains Mono, monospace" fill="var(--text-muted)">Base: ${n.b}</text>
          </g>
        `;
      }
      svg.innerHTML = html;
      svg.querySelectorAll('.twin-node-g').forEach((g) => {
        g.addEventListener('click', () => {
          twinState.selectedNode = g.dataset.node;
          renderTwinTick();
        });
      });
    }

    const insp = el('twinNodeInspector');
    if (insp) {
      const descMap = {
        venue_exit: `Arrivals entering gate now — Baseline: ${bRow.gate_in}/min vs TAAL: ${tRow.gate_in}/min`,
        main_gate: `Queue waiting at Main Gate — Baseline: ${bRow.gate_q} vs TAAL: ${tRow.gate_q} people`,
        metro_station: `Platform density — Baseline: ${bRow.metro_density} p/m² vs TAAL: ${tRow.metro_density} p/m² (safe < 2.5 p/m²)`,
        rickshaw_stand: `Stand queue & avg battery SoC — Queue Base ${bRow.rickshaw_q} vs TAAL ${tRow.rickshaw_q} · SoC ${tRow.battery_soc}%`,
        ev_charger_hub: `Charging draw — Baseline: ${bRow.charger_kw} kW vs TAAL: ${tRow.charger_kw} kW`,
        feeder_11kv: `Feeder load vs ${Math.round(p.taal.thermal.derated_kva)} kVA derated limit — Baseline ${bRow.feeder_kva} kVA vs TAAL ${tRow.feeder_kva} kVA`,
        residential_lane: `Noise proxy & spillover — Base ${bRow.noise_db} dB (${bRow.spill} spill) vs TAAL ${tRow.noise_db} dB (${tRow.spill} spill)`,
      };
      insp.innerHTML = `<strong>Inspecting: ${esc(twinState.selectedNode)}</strong> — ${esc(descMap[twinState.selectedNode] || '')}`;
    }
  }

  function renderParallelTable(res) {
    const c = res.comparison;
    const bm = res.baseline.metrics;
    const tm = res.taal.metrics;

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
