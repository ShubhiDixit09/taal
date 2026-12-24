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

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#334155';
  }

  function goTab(tab) {
    if (window.TAAL_API && typeof window.TAAL_API.goToTab === 'function') {
      window.TAAL_API.goToTab(tab);
    }
  }

  // ---------------- Parallel Realities Run (with stale-response guard) ----------------
  let parallelSeq = 0;
  async function runParallel() {
    const seq = ++parallelSeq;
    twinState.corridorId = activeCorridor();
    const res = await api('/api/twin/parallel', {
      method: 'POST',
      body: JSON.stringify({
        corridor_id: twinState.corridorId,
        seed: Number(twinState.seed),
        params: twinState.params,
      }),
    });
    if (seq !== parallelSeq) return; // Discard stale response
    twinState.parallel = res;
    window.TAAL_TWIN_STATE = twinState;
    const maxIdx = Math.max(0, res.baseline.timeline.length - 1);
    ['twinScrubber', 'cascadeScrubber'].forEach((id) => {
      const s = el(id);
      if (s) {
        s.max = String(maxIdx);
        if (twinState.tickIdx > maxIdx) twinState.tickIdx = 0;
        s.value = String(twinState.tickIdx);
      }
    });
    renderTwinTick();
    renderParallelTable(res);
    renderStackedWaitChart(res);
    drawParallelTimeSeries(res);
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
    const cScrub = el('cascadeScrubber');
    if (cScrub) cScrub.value = String(twinState.tickIdx);
    if (el('cascadeClockLbl')) el('cascadeClockLbl').textContent = `T + ${tRow.t} min`;
    if (el('metroSyncClock')) el('metroSyncClock').textContent = `T + ${tRow.t} min`;

    const cons = p.taal.conservation;
    const cBadge = el('twinConservation');
    if (cBadge) {
      const ok = Boolean(cons.verified);
      cBadge.className = `source-pill ${ok ? 'real-data' : ''}`;
      cBadge.textContent = `${ok ? '✓' : '⚠'} Mass: ${Math.round(cons.total_arrivals)} in = ${Math.round(cons.served_plus_alt)} out + ${Math.round(cons.queued_end + cons.in_transit_end)} active (err ${cons.error ?? 0})`;
    }

    const svg = el('twinGraphSvg');
    if (svg && window.TAAL_VISUALS?.renderIsometricTwin) {
      window.TAAL_VISUALS.renderIsometricTwin(
        svg,
        p,
        bRow,
        tRow,
        twinState.selectedNode,
        (nid) => {
          twinState.selectedNode = nid;
          renderTwinTick();
        },
        '0 0 920 410'
      );
    }

    const insp = el('twinNodeInspector');
    if (insp) {
      const derated = Math.round(p.taal.thermal.derated_kva);
      const tLine = p.taal.timeline || [];
      const bLine = p.baseline.timeline || [];
      const nodeMap = {
        venue_exit:       { key: 'gate_in', label: 'Red Fort Exit', t: `${Math.round(tRow.gate_in)} / min`, b: `${Math.round(bRow.gate_in)} / min`, delta: `${Math.round(tRow.gate_in - bRow.gate_in)} /m`, cap: `${twinState.params.gate_capacity_per_min} / min`, note: 'Exogenous visitor release entering gate queue.' },
        main_gate:        { key: 'gate_q', label: 'Main Gate Queue', t: `${Math.round(tRow.gate_q)} ppl`, b: `${Math.round(bRow.gate_q)} ppl`, delta: `${Math.round(tRow.gate_q - bRow.gate_q)} ppl`, cap: '1,000 ppl threshold', note: 'Forced waiting queue when arrival rate exceeds gate throughput.' },
        metro_station:    { key: 'metro_density', label: 'Metro Platform', t: `${tRow.metro_density} p/m²`, b: `${bRow.metro_density} p/m²`, delta: `${(tRow.metro_density - bRow.metro_density).toFixed(2)} p/m²`, cap: '< 2.5 p/m² safe', note: 'Lagged +8 min platform crowding proxy.' },
        rickshaw_stand:   { key: 'rickshaw_q', label: 'E-Rickshaw Stand', t: `${Math.round(tRow.rickshaw_q)} ppl`, b: `${Math.round(bRow.rickshaw_q)} ppl`, delta: `${Math.round(tRow.rickshaw_q - bRow.rickshaw_q)} ppl`, cap: `Fleet SoC ${tRow.battery_soc}%`, note: 'Lagged +20 min last-mile queue & fleet battery state.' },
        ev_charger_hub:   { key: 'charger_kw', label: 'EV Charger Hub', t: `${Math.round(tRow.charger_kw)} kW`, b: `${Math.round(bRow.charger_kw)} kW`, delta: `${Math.round(tRow.charger_kw - bRow.charger_kw)} kW`, cap: '450 kW peak ref', note: 'Lagged +50 min fleet recharge surge.' },
        feeder_11kv:      { key: 'feeder_kva', label: '11kV Substation', t: `${Math.round(tRow.feeder_kva)} kVA`, b: `${Math.round(bRow.feeder_kva)} kVA`, delta: `${Math.round(tRow.feeder_kva - bRow.feeder_kva)} kVA`, cap: `${derated} kVA derated`, note: 'IEEE C57.91-inspired safe limit adjusted for ambient heat.' },
        residential_lane: { key: 'noise_db', label: 'Protected Mohalla', t: `${tRow.noise_db} dB`, b: `${bRow.noise_db} dB`, delta: `${(tRow.noise_db - bRow.noise_db).toFixed(1)} dB`, cap: '55 dB veto limit', note: `Spillover proxy: TAAL ${tRow.spill} vs Base ${bRow.spill}.` },
      };
      const info = nodeMap[twinState.selectedNode] || nodeMap.main_gate;
      const maxS = Math.max(1, ...bLine.map((r) => r[info.key]), ...tLine.map((r) => r[info.key]));
      const pathS = (arr) => arr.map((r, i) => `${i === 0 ? 'M' : 'L'}${(i / Math.max(1, arr.length - 1) * 210).toFixed(1)},${(44 - (r[info.key] / maxS) * 38).toFixed(1)}`).join(' ');
      const px = (twinState.tickIdx / Math.max(1, tLine.length - 1)) * 210;
      insp.innerHTML = `
        <span class="node-role">Live Node Inspector</span>
        <h3>${esc(info.label)}</h3>
        <div class="insp-row"><span>Clock</span><strong>T + ${tRow.t} min</strong></div>
        <div class="insp-row"><span>TAAL Policy</span><strong>${esc(info.t)}</strong></div>
        <div class="insp-row"><span>Baseline</span><strong>${esc(info.b)}</strong></div>
        <div class="insp-row"><span>Difference</span><strong>${esc(info.delta)}</strong></div>
        <div class="insp-row"><span>Limit / Ref</span><strong>${esc(info.cap)}</strong></div>
        <svg viewBox="0 0 210 48" style="width:100%;height:48px;background:var(--bg-surface);border:1px solid var(--border);border-radius:6px;margin-top:4px;" aria-label="Node trend sparkline">
          <path d="${pathS(bLine)}" fill="none" stroke="var(--danger)" stroke-width="1.5" stroke-dasharray="3 2" opacity="0.8"/>
          <path d="${pathS(tLine)}" fill="none" stroke="var(--success)" stroke-width="2"/>
          <line x1="${px.toFixed(1)}" y1="2" x2="${px.toFixed(1)}" y2="46" stroke="var(--accent-saffron)" stroke-width="1.5"/>
        </svg>
        <p style="font-size:0.76rem;color:var(--text-secondary);margin-top:2px;">${esc(info.note)}</p>
      `;
    }

    // Keep ALL synchronized visualizations in step with the single Twin clock
    window.TAAL_VISUALS?.renderCascadeSwimlanes(el('cascadeFlowSvg'), p, twinState.tickIdx, (idx) => {
      stopPlay();
      twinState.tickIdx = idx;
      renderTwinTick();
    });
    if (el('cascadeReadoutBar')) {
      el('cascadeReadoutBar').innerHTML = `<strong>At T+${tRow.t} min:</strong> Gate Q <strong>${Math.round(tRow.gate_q)}</strong> (Base ${Math.round(bRow.gate_q)}) · Metro <strong>${tRow.metro_density} p/m²</strong> · EV chargers <strong>${Math.round(tRow.charger_kw)} kW</strong> · 11kV feeder <strong>${Math.round(tRow.feeder_kva)} / ${Math.round(p.taal.thermal.derated_kva)} kVA</strong>.`;
    }
    window.TAAL_VISUALS?.renderMetroCutaway(el('metroSchematicSvg'), p, bRow, tRow);
    window.TAAL_VISUALS?.renderTransformerCutawayV4(el('transformerCutawaySvg'), p, bRow, tRow);
    window.TAAL_VISUALS?.renderTimelineSparkline(el('timelineOverviewCanvas'), p, twinState.tickIdx);
    renderTimelineMarkers(p);
    const splitVal = Number(el('compareSplitRange')?.value || 50) / 100;
    window.TAAL_VISUALS?.drawParallelCompareCanvas(el('parallelCompareCanvas'), p, twinState.tickIdx, splitVal);
    updateDepotVppBars(p, tRow);
    drawParallelTimeSeries(p);
  }

  function renderTimelineMarkers(p) {
    const wrap = el('timelineMarkers');
    if (!wrap || wrap.dataset.seed === `${p.seed}-${p.baseline.metrics.peak_queue}`) return;
    wrap.dataset.seed = `${p.seed}-${p.baseline.metrics.peak_queue}`;
    const bLine = p.baseline.timeline || [];
    if (!bLine.length) return;
    const idxOfMax = (k) => bLine.reduce((best, r, i) => (r[k] > bLine[best][k] ? i : best), 0);
    const maxMetro = Math.max(...bLine.map((r) => r.metro_density));
    const markers = [
      { label: 'Release', idx: idxOfMax('gate_in') },
      { label: 'Peak Gate Q', idx: idxOfMax('gate_q') },
      ...(maxMetro > 0.01 ? [{ label: 'Metro Peak', idx: idxOfMax('metro_density') }] : []),
      { label: 'EV Peak', idx: idxOfMax('charger_kw') },
      { label: 'Feeder Peak', idx: idxOfMax('feeder_kva') },
    ];
    wrap.innerHTML = markers.map((m) =>
      `<button type="button" class="tl-marker-btn" data-jump-tick="${m.idx}" title="Jump to ${m.label} (T+${bLine[m.idx].t}m)">${m.label} · T+${bLine[m.idx].t}m</button>`
    ).join('');
    wrap.querySelectorAll('[data-jump-tick]').forEach((b) => {
      b.addEventListener('click', () => {
        stopPlay();
        twinState.tickIdx = Number(b.dataset.jumpTick);
        renderTwinTick();
      });
    });
  }

  // ---------------- Synchronized Cascade Flow SVG ----------------
  function renderCascadeFlowSvg(p, bRow, tRow) {
    const svg = el('cascadeFlowSvg');
    if (!svg) return;
    const derated = Math.max(1, p.taal.thermal.derated_kva);
    const stages = [
      { id: 'c_exit', x: 18, label: 'Monument Exit', lag: 'T+0m', val: `${Math.round(tRow.gate_in)}/m`, base: `${Math.round(bRow.gate_in)}/m`, r: tRow.gate_in / Math.max(1, twinState.params.gate_capacity_per_min) },
      { id: 'c_gate', x: 192, label: 'Gate Queue', lag: '+8m walk', val: `${Math.round(tRow.gate_q)} ppl`, base: `${Math.round(bRow.gate_q)} ppl`, r: tRow.gate_q / 1000 },
      { id: 'c_metro', x: 366, label: 'Metro Platform', lag: '+20m rail', val: `${tRow.metro_density} p/m²`, base: `${bRow.metro_density} p/m²`, r: tRow.metro_density / 2.5 },
      { id: 'c_ev', x: 540, label: 'EV Chargers', lag: '+50m swap', val: `${Math.round(tRow.charger_kw)} kW`, base: `${Math.round(bRow.charger_kw)} kW`, r: tRow.charger_kw / 450 },
      { id: 'c_grid', x: 714, label: '11kV Feeder', lag: '+90m heat', val: `${Math.round(tRow.feeder_kva)} kVA`, base: `${Math.round(bRow.feeder_kva)} kVA`, r: tRow.feeder_kva / derated },
    ];
    if (!svg.dataset.initialized) {
      let html = '';
      for (let i = 0; i < stages.length - 1; i++) {
        const a = stages[i], b = stages[i + 1];
        const d = `M${a.x + 144},82 L${b.x},82`;
        html += `<path d="${d}" stroke="var(--border)" stroke-width="4" fill="none" />`;
        html += `<path id="cf_edge_${i}" d="${d}" class="twin-edge-flow" stroke="var(--success)" stroke-width="3" style="--flow-dur:1.8s;" />`;
        html += `<text x="${(a.x + 144 + b.x) / 2}" y="68" text-anchor="middle" font-size="9" font-family="JetBrains Mono, monospace" fill="var(--text-muted)">${b.lag}</text>`;
      }
      for (const s of stages) {
        html += `<g>
          <rect id="cf_bg_${s.id}" x="${s.x}" y="38" width="144" height="88" rx="9" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="2" />
          <text x="${s.x + 12}" y="60" font-size="11" font-weight="800" fill="var(--heading-top)">${s.label}</text>
          <text id="cf_val_${s.id}" x="${s.x + 12}" y="82" font-size="11" font-family="JetBrains Mono, monospace" font-weight="700" fill="var(--success)"></text>
          <text id="cf_base_${s.id}" x="${s.x + 12}" y="99" font-size="9.5" font-family="JetBrains Mono, monospace" fill="var(--text-muted)"></text>
          <rect x="${s.x + 12}" y="110" width="120" height="6" rx="3" fill="var(--bg-subtle)" />
          <rect id="cf_bar_${s.id}" x="${s.x + 12}" y="110" width="8" height="6" rx="3" fill="var(--success)" />
        </g>`;
      }
      svg.innerHTML = html;
      svg.dataset.initialized = '1';
    }
    stages.forEach((s, i) => {
      const col = nodeColor(s.r);
      const clamped = Math.min(1, Math.max(0.04, s.r));
      const bg = svg.querySelector(`#cf_bg_${s.id}`);
      const vt = svg.querySelector(`#cf_val_${s.id}`);
      const bt = svg.querySelector(`#cf_base_${s.id}`);
      const br = svg.querySelector(`#cf_bar_${s.id}`);
      if (bg) bg.setAttribute('stroke', col);
      if (vt) { vt.textContent = `TAAL: ${s.val}`; vt.setAttribute('fill', col); }
      if (bt) bt.textContent = `Base: ${s.base}`;
      if (br) { br.setAttribute('width', String(Math.round(clamped * 120))); br.setAttribute('fill', col); }
      if (i < stages.length - 1) {
        const edge = svg.querySelector(`#cf_edge_${i}`);
        if (edge) {
          edge.setAttribute('stroke', col);
          edge.setAttribute('stroke-width', (2 + clamped * 3.5).toFixed(1));
          edge.style.setProperty('--flow-dur', (2.6 - clamped * 1.8).toFixed(2) + 's');
        }
      }
    });
    const rd = el('cascadeReadoutBar');
    if (rd) {
      rd.innerHTML = `<strong>At T+${tRow.t} min:</strong> Gate queue <strong>${Math.round(tRow.gate_q)}</strong> (vs Base ${Math.round(bRow.gate_q)}) · Metro <strong>${tRow.metro_density} p/m²</strong> · EV chargers <strong>${Math.round(tRow.charger_kw)} kW</strong> · 11kV feeder <strong>${Math.round(tRow.feeder_kva)} / ${Math.round(derated)} kVA</strong>. <em>Charger surge lags ~50 min behind gate release.</em>`;
    }
  }

  // ---------------- Honest Stacked Waiting-Time SVG ----------------
  function renderStackedWaitChart(res) {
    const svg = el('stackedWaitSvg');
    if (!svg) return;
    const bf = res.baseline.metrics.forced_wait_person_min;
    const tf = res.taal.metrics.forced_wait_person_min;
    const tv = res.taal.metrics.voluntary_delay_person_min;
    const maxVal = Math.max(1, bf, tf + tv) * 1.12;
    const bw = 96;
    const barBase = 140;
    const plotH = 104;
    const hBf = Math.max(2, (bf / maxVal) * plotH);
    const hTf = Math.max(2, (tf / maxVal) * plotH);
    const hTv = Math.max(2, (tv / maxVal) * plotH);

    svg.innerHTML = `
      <line x1="36" y1="${barBase}" x2="395" y2="${barBase}" stroke="var(--border-strong)" stroke-width="1.5" />
      <rect x="78" y="${barBase - hBf}" width="${bw}" height="${hBf}" rx="4" fill="var(--danger)" opacity="0.88" />
      <text x="${78 + bw / 2}" y="${barBase - hBf - 6}" text-anchor="middle" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="var(--heading-top)">${Math.round(bf).toLocaleString()}</text>
      <text x="${78 + bw / 2}" y="${barBase + 16}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--text-primary)">Baseline</text>

      <rect x="236" y="${barBase - hTf}" width="${bw}" height="${hTf}" rx="2" fill="var(--success)" opacity="0.9" />
      <rect x="236" y="${barBase - hTf - hTv}" width="${bw}" height="${hTv}" rx="4" fill="var(--warning)" opacity="0.85" />
      <text x="${236 + bw / 2}" y="${barBase - hTf - hTv - 6}" text-anchor="middle" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700" fill="var(--heading-top)">${Math.round(tf + tv).toLocaleString()}</text>
      <text x="${236 + bw / 2}" y="${barBase + 16}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--text-primary)">TAAL Total</text>

      <rect x="36" y="10" width="10" height="10" rx="2" fill="var(--danger)" />
      <text x="50" y="19" font-size="9" fill="var(--text-secondary)">Base Forced</text>
      <rect x="130" y="10" width="10" height="10" rx="2" fill="var(--success)" />
      <text x="144" y="19" font-size="9" fill="var(--text-secondary)">TAAL Forced (${Math.round(tf).toLocaleString()})</text>
      <rect x="276" y="10" width="10" height="10" rx="2" fill="var(--warning)" />
      <text x="290" y="19" font-size="9" fill="var(--text-secondary)">Voluntary (${Math.round(tv).toLocaleString()})</text>
    `;
  }

  // ---------------- Synchronized Dual Time-Series Canvas ----------------
  function drawParallelTimeSeries(res) {
    const cv = el('parallelTsCanvas');
    if (!cv || !res) return;
    const ctx = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);

    const bLine = res.baseline.timeline || [];
    const tLine = res.taal.timeline || [];
    if (!bLine.length) return;
    const padL = 42, padR = 12, padT = 22, padB = 26;
    const pw = w - padL - padR, ph = h - padT - padB;
    const maxQ = Math.max(100, ...bLine.map((r) => r.gate_q), ...tLine.map((r) => r.gate_q)) * 1.1;

    ctx.strokeStyle = cssVar('--border');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, h - padB); ctx.lineTo(w - padR, h - padB);
    ctx.stroke();

    const drawSeries = (arr, field, col, dashed = false) => {
      ctx.save();
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      arr.forEach((r, idx) => {
        const x = padL + (idx / Math.max(1, arr.length - 1)) * pw;
        const y = h - padB - (r[field] / maxQ) * ph;
        if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = col;
      ctx.lineWidth = dashed ? 1.8 : 2.3;
      ctx.stroke();
      ctx.restore();
    };

    drawSeries(bLine, 'gate_q', cssVar('--danger'), true);
    drawSeries(tLine, 'gate_q', cssVar('--success'), false);

    // Moving playhead synced to Twin scrubber
    const px = padL + (twinState.tickIdx / Math.max(1, bLine.length - 1)) * pw;
    ctx.strokeStyle = cssVar('--accent-saffron');
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, padT); ctx.lineTo(px, h - padB);
    ctx.stroke();

    ctx.fillStyle = cssVar('--text-muted');
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillText('0', 28, h - padB + 3);
    ctx.fillText(String(Math.round(maxQ)), 4, padT + 6);
    ctx.fillText('T+0m', padL, h - 8);
    ctx.fillText(`T+${bLine[bLine.length - 1].t}m`, w - 48, h - 8);
    ctx.fillStyle = cssVar('--danger'); ctx.fillText('-- Base Q', padL + 8, 13);
    ctx.fillStyle = cssVar('--success'); ctx.fillText('— TAAL Q', padL + 78, 13);
    ctx.fillStyle = cssVar('--accent-saffron'); ctx.fillText(`● T+${twinState.tickIdx}m`, w - 62, 13);
  }

  // ---------------- Metro Yellow & Violet Line Schematic ----------------
  function renderMetroSchematic(p, bRow, tRow) {
    const svg = el('metroSchematicSvg');
    if (!svg) return;
    const baseD = Math.min(1, bRow.metro_density / 2.8);
    const taalD = Math.min(1, tRow.metro_density / 2.8);
    const cPrim = nodeColor(baseD);
    const cAlt = nodeColor(taalD * 0.72);
    svg.innerHTML = `
      <rect x="0" y="0" width="460" height="190" fill="var(--bg-surface)" rx="6" />
      <!-- Yellow Line -->
      <line x1="36" y1="62" x2="424" y2="62" stroke="#eab308" stroke-width="7" stroke-linecap="round" />
      <text x="20" y="42" font-size="9.5" font-weight="800" fill="#a16207">YELLOW LINE · CHANDNI CHOWK CORRIDOR</text>
      <!-- Violet Line -->
      <line x1="36" y1="138" x2="424" y2="138" stroke="#7c3aed" stroke-width="7" stroke-linecap="round" />
      <text x="20" y="168" font-size="9.5" font-weight="800" fill="#6d28d9">VIOLET LINE · LAL QILA RELIEF CORRIDOR</text>
      <!-- Transfer arrow showing credit shift -->
      <path d="M230,72 L230,126" stroke="var(--success)" stroke-width="3" stroke-dasharray="5 4" class="twin-edge-flow" style="--flow-dur:1.3s;" />
      <rect x="240" y="88" width="118" height="22" rx="4" fill="var(--success-soft)" stroke="var(--success)" />
      <text x="299" y="102" text-anchor="middle" font-size="9" font-weight="700" fill="var(--success)">+40 Cr Shift Option</text>
      <!-- Stations -->
      <circle cx="90" cy="62" r="9" fill="var(--bg-surface)" stroke="#eab308" stroke-width="3" />
      <text x="90" y="84" text-anchor="middle" font-size="9" fill="var(--text-secondary)">Kashmere Gate</text>
      <circle cx="230" cy="62" r="12" fill="${cPrim}" stroke="var(--bg-surface)" stroke-width="3" />
      <text x="230" y="34" text-anchor="middle" font-size="9.5" font-weight="800" fill="var(--heading-top)">Chandni Chowk (${bRow.metro_density} p/m² Base)</text>
      <circle cx="370" cy="62" r="9" fill="var(--bg-surface)" stroke="#eab308" stroke-width="3" />
      <text x="370" y="84" text-anchor="middle" font-size="9" fill="var(--text-secondary)">Chawri Bazar</text>

      <circle cx="90" cy="138" r="9" fill="var(--bg-surface)" stroke="#7c3aed" stroke-width="3" />
      <text x="90" y="122" text-anchor="middle" font-size="9" fill="var(--text-secondary)">Kashmere Gate</text>
      <circle cx="230" cy="138" r="12" fill="${cAlt}" stroke="var(--bg-surface)" stroke-width="3" />
      <text x="230" y="182" text-anchor="middle" font-size="9.5" font-weight="800" fill="var(--heading-top)">Lal Qila (${tRow.metro_density} p/m² TAAL)</text>
      <circle cx="370" cy="138" r="9" fill="var(--bg-surface)" stroke="#7c3aed" stroke-width="3" />
      <text x="370" y="122" text-anchor="middle" font-size="9" fill="var(--text-secondary)">Jama Masjid</text>
    `;
  }

  // ---------------- IEEE C57.91-Inspired Transformer Thermal Cutaway ----------------
  function renderTransformerCutaway(p, bRow, tRow) {
    const svg = el('transformerCutawaySvg');
    if (!svg) return;
    const derated = Math.max(1, p.taal.thermal.derated_kva);
    const loadRatio = tRow.feeder_kva / derated;
    const oilTemp = Math.round(twinState.params.ambient_temp_c + loadRatio * 34);
    const hotSpot = Math.round(oilTemp + loadRatio * 26);
    const fillPct = Math.min(1, Math.max(0.18, loadRatio));
    const col = loadRatio >= 1 ? '#dc2626' : (loadRatio >= 0.8 ? '#d97706' : '#0d9488');
    const barW = Math.round(fillPct * 150);

    svg.innerHTML = `
      <rect x="0" y="0" width="460" height="190" fill="var(--bg-surface)" rx="6" />
      <!-- Cooling Fins -->
      <rect x="44" y="48" width="16" height="106" rx="3" fill="var(--bg-subtle)" stroke="var(--border-strong)" />
      <rect x="200" y="48" width="16" height="106" rx="3" fill="var(--bg-subtle)" stroke="var(--border-strong)" />
      <!-- Transformer Tank -->
      <rect x="60" y="38" width="140" height="126" rx="8" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="2.2" />
      <!-- Calibrated Oil Heat Level -->
      <rect x="66" y="${158 - Math.round(fillPct * 108)}" width="128" height="${Math.round(fillPct * 108)}" rx="4" fill="${col}" opacity="0.28" />
      <!-- HV/LV Copper Windings -->
      <rect x="86" y="64" width="26" height="74" rx="4" fill="${col}" opacity="0.82" />
      <rect x="148" y="64" width="26" height="74" rx="4" fill="${col}" opacity="0.82" />
      <line x1="112" y1="74" x2="148" y2="74" stroke="var(--heading-top)" stroke-width="2" />
      <line x1="112" y1="128" x2="148" y2="128" stroke="var(--heading-top)" stroke-width="2" />
      <!-- Bushings -->
      <rect x="93" y="18" width="12" height="20" rx="2" fill="var(--border-strong)" />
      <rect x="155" y="18" width="12" height="20" rx="2" fill="var(--border-strong)" />
      <text x="130" y="106" text-anchor="middle" font-size="10.5" font-weight="800" fill="var(--heading-top)">${Math.round(tRow.feeder_kva)} kVA</text>
      <text x="130" y="120" text-anchor="middle" font-size="8.5" font-family="JetBrains Mono, monospace" fill="var(--text-secondary)">${Math.round(loadRatio * 100)}% derated</text>
      <!-- Telemetry Readout Panel -->
      <text x="242" y="48" font-size="10" font-weight="800" fill="var(--heading-top)">THERMAL STATE (T+${tRow.t}m)</text>
      <text x="242" y="72" font-size="9.5" fill="var(--text-secondary)">Ambient: <tspan font-weight="700" fill="var(--heading-top)">${twinState.params.ambient_temp_c}°C</tspan></text>
      <text x="242" y="92" font-size="9.5" fill="var(--text-secondary)">Est. Top-Oil: <tspan font-weight="700" fill="var(--heading-top)">${oilTemp}°C</tspan></text>
      <text x="242" y="112" font-size="9.5" fill="var(--text-secondary)">Est. Hot-Spot: <tspan font-weight="700" fill="${col}">${hotSpot}°C</tspan> (110°C ref)</text>
      <text x="242" y="132" font-size="9.5" fill="var(--text-secondary)">Safe Derated: <tspan font-weight="700" fill="var(--heading-top)">${Math.round(derated)} kVA</tspan></text>
      <rect x="242" y="146" width="150" height="10" rx="5" fill="var(--bg-subtle)" />
      <rect x="242" y="146" width="${barW}" height="10" rx="5" fill="${col}" />
      <text x="242" y="172" font-size="8.5" fill="var(--text-muted)">* Simplified thermal proxy (not certified SCADA)</text>
    `;
  }

  function updateDepotVppBars(p, tRow) {
    const soc = Number(tRow.battery_soc || 72);
    const loadPct = Math.round((tRow.feeder_kva / Math.max(1, p.taal.thermal.derated_kva)) * 100);
    const curt = loadPct >= 85;
    const d1 = el('depot1Bar'), d2 = el('depot2Bar'), d3 = el('depot3Bar');
    if (d1) d1.style.width = `${Math.max(15, Math.min(100, soc))}%`;
    if (d2) d2.style.width = `${Math.max(20, Math.min(100, soc + 8))}%`;
    if (d3) d3.style.width = `${Math.max(20, Math.min(100, curt ? 90 : 58))}%`;
    if (el('depot3State')) el('depot3State').textContent = curt ? 'Curtailing!' : 'Standby';
    if (el('depot1Text')) el('depot1Text').textContent = `${Math.round(soc)}% fleet SoC · charger draw ${Math.round(tRow.charger_kw)} kW.`;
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
    if (el('twinPlayBtn')) el('twinPlayBtn').textContent = '▶ Play';
    if (el('cascadePlayBtn')) el('cascadePlayBtn').textContent = '▶ Play';
  }

  function startPlay() {
    if (!twinState.parallel) return;
    stopPlay();
    twinState.playing = true;
    if (el('twinPlayBtn')) el('twinPlayBtn').textContent = '⏸ Pause';
    if (el('cascadePlayBtn')) el('cascadePlayBtn').textContent = '⏸ Pause';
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
          const b = r.baseline_peak_queue, t = r.taal_peak_queue;
          const maxM = Math.max(1, b.p90, t.p90) * 1.08;
          const row = (lbl, obj, col) => {
            const l = (obj.p10 / maxM) * 100;
            const w = Math.max(2, ((obj.p90 - obj.p10) / maxM) * 100);
            const m = (obj.p50 / maxM) * 100;
            return `<div class="mc-bar-row"><strong>${lbl}</strong><div class="mc-track"><div class="mc-range-band" style="left:${l}%;width:${w}%;background:${col};"></div><div class="mc-median-pin" style="left:${m}%;background:${col};"></div></div><span>${obj.p10}–${obj.p90}</span></div>`;
          };
          box.className = 'mc-result-wrap';
          box.innerHTML = `<div><strong>Monte Carlo Uncertainty (${r.runs} seeded runs, base=${r.base_seed}):</strong> TAAL achieved lower peak queue in <strong>${r.taal_lower_peak_queue_pct}%</strong> of runs (p10–p90 band, median pin).</div>
            ${row('Baseline', b, 'var(--danger)')}
            ${row('TAAL', t, 'var(--success)')}`;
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
      const steps = Array.isArray(it.evaluation_steps) && it.evaluation_steps.length
        ? `<div class="eval-trace-strip">${it.evaluation_steps.map((st) => `<div class="eval-step-chip ${esc(st.status || 'neutral')}"><strong>${esc(st.step)}</strong><span>${esc(st.detail)}</span></div>`).join('')}</div>`
        : '';
      return `
        <div class="int-card ${cls}">
          <div class="int-card-head">
            <strong>${esc(it.title)}</strong>
            <span class="tag">${esc(it.status.toUpperCase())} · Score ${it.score}</span>
          </div>
          <p class="panel-desc">${esc(it.action)}</p>
          <div class="place-row-meta"><strong>Benefit:</strong> ${esc(it.expected_benefit)} · <strong>Trade-off:</strong> ${esc(it.inconvenience)}</div>
          ${fails}
          ${steps}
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
    drawOlsScatter(ols);
    drawReflexiveConvergenceSvg(rs, ru);
  }

  function drawOlsScatter(ols) {
    const cv = el('olsScatterCanvas');
    if (!cv || !ols || !ols.model_a?.test_points?.length) return;
    const ctx = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    const padL = 42, padR = 14, padT = 20, padB = 28;
    const pw = w - padL - padR, ph = h - padT - padB;
    const ptsA = ols.model_a.test_points;
    const ptsB = ols.model_b.test_points;
    const allVals = [...ptsA, ...ptsB].flatMap((pt) => [pt.actual, pt.pred]);
    const minV = Math.min(...allVals) * 0.9;
    const maxV = Math.max(...allVals) * 1.05;
    const mapX = (v) => padL + ((v - minV) / Math.max(1e-6, maxV - minV)) * pw;
    const mapY = (v) => h - padB - ((v - minV) / Math.max(1e-6, maxV - minV)) * ph;

    // 45-degree ideal line
    ctx.strokeStyle = cssVar('--border-strong');
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(padL, h - padB); ctx.lineTo(w - padR, padT); ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = cssVar('--border');
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, h - padB); ctx.lineTo(w - padR, h - padB); ctx.stroke();

    ptsA.forEach((pt) => {
      ctx.fillStyle = cssVar('--warning');
      ctx.globalAlpha = 0.72;
      ctx.beginPath(); ctx.arc(mapX(pt.actual), mapY(pt.pred), 3.6, 0, Math.PI * 2); ctx.fill();
    });
    ptsB.forEach((pt) => {
      ctx.fillStyle = cssVar('--success');
      ctx.globalAlpha = 0.92;
      ctx.beginPath(); ctx.arc(mapX(pt.actual), mapY(pt.pred), 4.0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = cssVar('--warning'); ctx.fillText('● Model A (Vol)', padL + 8, 12);
    ctx.fillStyle = cssVar('--success'); ctx.fillText('● Model B (Vol+DPI)', padL + 112, 12);
    ctx.fillStyle = cssVar('--text-muted'); ctx.fillText('Actual Stress →', w / 2 - 36, h - 8);
  }

  function drawReflexiveConvergenceSvg(rs, ru) {
    const svg = el('reflexiveConvSvg');
    if (!svg) return;
    const tStable = rs.trace || [];
    const tUnstable = ru.trace || [];
    const mapX = (i, n) => 38 + (i / Math.max(1, n - 1)) * 380;
    const mapY = (v) => 176 - Math.min(1, Math.max(0, v)) * 138;
    const pathOf = (arr) => arr.map((pt, i) => `${i === 0 ? 'M' : 'L'}${mapX(i, arr.length).toFixed(1)},${mapY(pt.p_a ?? pt.share_a ?? 0.5).toFixed(1)}`).join(' ');
    svg.innerHTML = `
      <line x1="38" y1="38" x2="38" y2="176" stroke="var(--border)" stroke-width="1.2" />
      <line x1="38" y1="176" x2="418" y2="176" stroke="var(--border)" stroke-width="1.2" />
      <line x1="38" y1="${mapY(0.5)}" x2="418" y2="${mapY(0.5)}" stroke="var(--border-strong)" stroke-dasharray="3 3" />
      ${tUnstable.length ? `<path d="${pathOf(tUnstable)}" fill="none" stroke="var(--danger)" stroke-width="2" opacity="0.82" />` : ''}
      ${tStable.length ? `<path d="${pathOf(tStable)}" fill="none" stroke="var(--success)" stroke-width="2.6" />` : ''}
      <text x="46" y="20" font-size="9.5" font-weight="700" fill="var(--success)">— Damped Stable (${rs.status})</text>
      <text x="230" y="20" font-size="9.5" font-weight="700" fill="var(--danger)">— Unstable Demo (${ru.status})</text>
      <text x="8" y="42" font-size="9" font-family="JetBrains Mono, monospace" fill="var(--text-muted)">1.0</text>
      <text x="8" y="179" font-size="9" font-family="JetBrains Mono, monospace" fill="var(--text-muted)">0.0</text>
      <text x="228" y="196" text-anchor="middle" font-size="9" font-family="JetBrains Mono, monospace" fill="var(--text-muted)">Fixed-Point Iteration →</text>
    `;
  }

  // ---------------- Visitor Portal Reachability Modal ----------------
  async function openQrModal() {
    const modal = el('qrModal');
    if (!modal) return;
    modal.hidden = false;
    const sameTabUrl = new URL('/visitor', window.location.origin).href;
    const host = window.location.hostname.toLowerCase();
    const isLoopback = ['localhost', '127.0.0.1', '[::1]', '::1', '0.0.0.0'].includes(host);
    const isHosted = !isLoopback && window.location.protocol === 'https:';
    let phoneUrl = sameTabUrl;
    let reachable = !isLoopback;

    // Render and other hostnames already have a browser-reachable origin.
    // Only discover the server's LAN address when opened on a local machine.
    if (isLoopback) {
      try {
        const info = await api('/api/network-info');
        reachable = Boolean(info.lan_exposed);
        if (reachable && info.visitor_url_lan) phoneUrl = info.visitor_url_lan;
      } catch (_) {
        // Keep the working same-browser URL if LAN discovery is unavailable.
      }
    }

    const description = modal.querySelector('.panel-desc');
    if (description) description.textContent = isHosted
      ? 'Open or share the public HTTPS visitor link on any phone, even on a different network.'
      : 'Open the visitor portal in a second tab, or use the phone link on the same Wi-Fi.';
    const urlEl = el('qrLanUrl');
    if (urlEl) {
      urlEl.textContent = phoneUrl;
      if (urlEl.previousElementSibling) {
        urlEl.previousElementSibling.textContent = isHosted ? 'Public Visitor URL' : 'Phone Visitor URL';
      }
    }
    if (el('qrLocalLink')) el('qrLocalLink').href = sameTabUrl;
    const badge = el('qrExposureBadge');
    if (badge) badge.textContent = isHosted ? 'Public HTTPS' : (reachable ? 'LAN Reachable' : 'Localhost Only');
    if (el('qrHintText')) {
      el('qrHintText').textContent = isHosted
        ? 'Share this public link to test recommendations, demo credits and live operator feedback.'
        : reachable
          ? 'Open this link on a phone connected to the same Wi-Fi to participate live.'
          : 'Server bound to localhost only; use the second-tab fallback or restart with TAAL_HOST=0.0.0.0 for same-Wi-Fi phone demos.';
    }
    const copyBtn = el('btnCopyLanUrl');
    if (copyBtn) {
      const copyLabel = 'Copy Visitor URL';
      copyBtn.textContent = copyLabel;
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(phoneUrl);
          copyBtn.textContent = 'Copied!';
        } catch (_) {
          copyBtn.textContent = 'Copy the URL shown above';
        }
        setTimeout(() => { copyBtn.textContent = copyLabel; }, 1600);
      };
    }
  }

  // ---------------- 6-Act Orchestrated Jury Demo Stepper (with State Restore & Keys) ----------------
  const JURY_ACTS = [
    { tab: 'problem', title: 'ACT 1 — THE PROBLEM', note: 'Same 6,000 people exiting Red Fort at 21:00 create a synchronized cascade across Metro, e-rickshaws, chargers, and 11kV feeders.', action: () => {} },
    { tab: 'cascade', title: 'ACT 2 — THE CASCADE', note: 'Time-delay swimlanes show WHEN stress hits (+8m gate, +20m Metro, +50m EV chargers, +90m thermal feeder) and the early-warning window.', action: async () => { await runParallel(); } },
    { tab: 'dpi', title: 'ACT 3 — THE DISCOVERY (DPI)', note: 'Decision-Phase Index R₁ spikes in Unison. Toggle Bimodal test to verify why R₂ catches dual-wave cancellation.', action: () => { window.TAAL_API?.setMode('unison'); } },
    { tab: 'twin', title: 'ACT 4 — THE INTERVENTION', note: 'Miniature Digital Twin + candidate generation enforcing hard Resident Shield & HHI ≤ 0.38 vetoes (unsafe alleys auto-rejected).', action: async () => { twinState.seed = 42; twinState.params = { ...twinState.params, crowd_size: 6000, spread_min: 5.0, compliance: 0.60, diversity: 0.88, ambient_temp_c: 46.0 }; syncLabInputs(); await runParallel(); await api('/api/interventions/generate', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor(), seed: 42, params: twinState.params }) }); await loadInterventions(); twinState.tickIdx = 0; startPlay(); } },
    { tab: 'twin', title: 'ACT 5 — THE DIFFERENCE', note: 'Drag the Parallel Realities split curtain to compare Baseline vs. TAAL honestly — including voluntary delay trade-offs.', action: () => { el('compareCurtainWrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } },
    { tab: 'validation', title: 'ACT 6 — EVIDENCE & COMMUNITY', note: 'Inspect 70/30 OOS OLS scatter, reflexive convergence curve, and open the QR/HTTPS visitor loop for live SSE participation.', action: async () => { await loadScienceDiagnostics(); await api('/api/sensors/simulate-tick', { method: 'POST', body: JSON.stringify({ corridor_id: activeCorridor() }) }); await loadVisitorAndSensors(); } },
  ];
  let demoIdx = -1;
  let demoPlaying = false;
  let demoTimer = null;
  let demoBackup = null;

  function renderDemoBar() {
    const bar = el('juryDemoBar');
    if (!bar) return;
    if (demoIdx < 0) { bar.hidden = true; return; }
    bar.hidden = false;
    const act = JURY_ACTS[demoIdx];
    const pills = el('juryActPills');
    if (pills) {
      pills.innerHTML = JURY_ACTS.map((_, i) => `<button type="button" class="jury-act-pill ${i === demoIdx ? 'active' : (i < demoIdx ? 'done' : '')}" data-jd-go="${i}">Act ${i + 1}</button>`).join('');
      pills.querySelectorAll('[data-jd-go]').forEach((b) => b.addEventListener('click', () => jumpDemoAct(Number(b.dataset.jdGo))));
    }
    if (el('jdTitle')) el('jdTitle').textContent = act.title;
    if (el('jdNote')) el('jdNote').textContent = act.note;
    if (el('jdPlay')) el('jdPlay').textContent = demoPlaying ? '⏸ Pause' : '▶ Auto-Advance';
  }

  async function jumpDemoAct(idx) {
    demoIdx = Math.max(0, Math.min(JURY_ACTS.length - 1, idx));
    const act = JURY_ACTS[demoIdx];
    goTab(act.tab);
    renderDemoBar();
    try {
      await act.action();
    } catch (err) {
      if (el('jdNote')) el('jdNote').textContent = `Recovery notice: ${err.message}`;
    }
  }

  function stopDemoAuto() {
    demoPlaying = false;
    if (demoTimer) clearInterval(demoTimer);
    demoTimer = null;
    renderDemoBar();
  }

  function startDemo() {
    if (!demoBackup) {
      demoBackup = { seed: twinState.seed, params: { ...twinState.params }, tab: window.TAAL_STATE?.activeTab || 'overview' };
    }
    demoPlaying = true;
    jumpDemoAct(0);
    if (demoTimer) clearInterval(demoTimer);
    demoTimer = setInterval(() => {
      if (!demoPlaying) return;
      if (demoIdx >= JURY_ACTS.length - 1) { stopDemoAuto(); return; }
      jumpDemoAct(demoIdx + 1);
    }, 15000);
  }

  function exitDemo() {
    stopDemoAuto();
    demoIdx = -1;
    renderDemoBar();
    if (demoBackup) {
      twinState.seed = demoBackup.seed;
      twinState.params = demoBackup.params;
      syncLabInputs();
      goTab(demoBackup.tab);
      demoBackup = null;
      runParallel().catch(() => {});
    }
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
    el('cascadePlayBtn')?.addEventListener('click', () => (twinState.playing ? stopPlay() : startPlay()));
    el('twinResetBtn')?.addEventListener('click', () => { stopPlay(); twinState.tickIdx = 0; renderTwinTick(); });
    el('twinSpeedSel')?.addEventListener('change', (e) => { twinState.speed = Number(e.target.value); if (twinState.playing) startPlay(); });
    el('twinScrubber')?.addEventListener('input', (e) => { stopPlay(); twinState.tickIdx = Number(e.target.value); renderTwinTick(); });
    el('cascadeScrubber')?.addEventListener('input', (e) => { stopPlay(); twinState.tickIdx = Number(e.target.value); renderTwinTick(); });
    el('btnShowQrModal')?.addEventListener('click', () => openQrModal());
    el('btnOpenQrFromCard')?.addEventListener('click', () => openQrModal());
    el('btnCloseQrModal')?.addEventListener('click', () => { if (el('qrModal')) el('qrModal').hidden = true; });
    el('btnLaunchDemoOverview')?.addEventListener('click', () => startDemo());
    el('jdPrev')?.addEventListener('click', () => { stopDemoAuto(); jumpDemoAct(demoIdx - 1); });
    el('jdNext')?.addEventListener('click', () => { stopDemoAuto(); jumpDemoAct(demoIdx + 1); });
    el('jdPlay')?.addEventListener('click', () => {
      if (demoPlaying) { stopDemoAuto(); } else { demoPlaying = true; renderDemoBar(); if (!demoTimer) demoTimer = setInterval(() => { if (demoIdx >= JURY_ACTS.length - 1) stopDemoAuto(); else jumpDemoAct(demoIdx + 1); }, 18000); }
    });
    el('jdExit')?.addEventListener('click', exitDemo);

    // Keyboard shortcuts during Jury Demo
    window.addEventListener('keydown', (e) => {
      if (demoIdx < 0) return;
      if (e.key === 'ArrowRight') { stopDemoAuto(); jumpDemoAct(demoIdx + 1); }
      else if (e.key === 'ArrowLeft') { stopDemoAuto(); jumpDemoAct(demoIdx - 1); }
      else if (e.key === 'Escape') { exitDemo(); }
    });

    // Twin schematic zoom controls (+ / - / Fit)
    let twinZoom = 1.0;
    const applyTwinZoom = () => {
      const svg = el('twinGraphSvg');
      if (svg) svg.style.transform = `scale(${twinZoom.toFixed(2)})`;
    };
    el('twinZoomIn')?.addEventListener('click', () => { twinZoom = Math.min(1.8, twinZoom + 0.2); applyTwinZoom(); });
    el('twinZoomOut')?.addEventListener('click', () => { twinZoom = Math.max(0.8, twinZoom - 0.2); applyTwinZoom(); });
    el('twinZoomFit')?.addEventListener('click', () => { twinZoom = 1.0; applyTwinZoom(); });

    // Draggable Parallel Realities split curtain (mouse, touch & keyboard)
    const curtainWrap = el('compareCurtainWrap');
    const splitInput = el('compareSplitRange');
    const updateSplit = (pct) => {
      const clamped = Math.max(10, Math.min(90, pct));
      if (splitInput) splitInput.value = String(clamped);
      if (twinState.parallel) {
        window.TAAL_VISUALS?.drawParallelCompareCanvas(el('parallelCompareCanvas'), twinState.parallel, twinState.tickIdx, clamped / 100);
      }
    };
    if (curtainWrap) {
      let dragging = false;
      const fromEv = (ev) => {
        const rect = curtainWrap.getBoundingClientRect();
        updateSplit(((ev.clientX - rect.left) / rect.width) * 100);
      };
      curtainWrap.addEventListener('pointerdown', (e) => { dragging = true; fromEv(e); });
      window.addEventListener('pointermove', (e) => { if (dragging) fromEv(e); });
      window.addEventListener('pointerup', () => { dragging = false; });
    }
    splitInput?.addEventListener('input', (e) => updateSplit(Number(e.target.value)));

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

    // One-click real guided 6-Act Jury Demo (exercises REAL APIs!)
    el('btnRunJuryDemo')?.addEventListener('click', () => startDemo());

    el('corridorSelect')?.addEventListener('change', () => {
      runParallel().catch(() => {});
      loadInterventions().catch(() => {});
      loadVisitorAndSensors().catch(() => {});
    });
  }

  // ---------------- Clean Read/Control Bridge for Guided Journey ----------------
  let journeyBackup = null;
  window.TAAL_TWIN_API = {
    getState: () => ({
      corridorId: twinState.corridorId,
      seed: twinState.seed,
      params: { ...twinState.params },
      tickIdx: twinState.tickIdx,
      speed: twinState.speed,
      playing: twinState.playing,
      parallel: twinState.parallel,
      selectedNode: twinState.selectedNode,
    }),
    isDemoActive: () => demoIdx >= 0,
    startJuryDemo: () => startDemo(),
    stop: () => stopPlay(),
    setTick: (idx) => {
      if (!twinState.parallel) return;
      const maxIdx = Math.max(0, twinState.parallel.baseline.timeline.length - 1);
      twinState.tickIdx = Math.max(0, Math.min(maxIdx, Number(idx) || 0));
      renderTwinTick();
    },
    focusNode: (nid) => {
      twinState.selectedNode = nid;
      renderTwinTick();
    },
    setCompareSplit: (pct) => {
      const clamped = Math.max(10, Math.min(90, Number(pct)));
      const sl = el('compareSplitRange');
      if (sl) sl.value = String(clamped);
      if (twinState.parallel) {
        window.TAAL_VISUALS?.drawParallelCompareCanvas(el('parallelCompareCanvas'), twinState.parallel, twinState.tickIdx, clamped / 100);
      }
    },
    getEventsSummary: () => {
      const p = twinState.parallel;
      if (!p || !p.baseline?.timeline?.length) return null;
      const b = p.baseline.timeline;
      const maxIdx = (k) => b.reduce((best, r, i) => (r[k] > b[best][k] ? i : best), 0);
      return {
        len: b.length,
        releaseIdx: maxIdx('gate_in'),
        peakGateIdx: maxIdx('gate_q'),
        metroIdx: Math.max(...b.map((r) => r.metro_density)) > 0.01 ? maxIdx('metro_density') : Math.min(b.length - 1, maxIdx('gate_q') + 4),
        rickshawIdx: maxIdx('rickshaw_q'),
        evPeakIdx: maxIdx('charger_kw'),
        feederPeakIdx: maxIdx('feeder_kva'),
        tOf: (idx) => (b[Math.min(idx, b.length - 1)] || b[0]).t,
      };
    },
    prepareIsolatedDemo: async () => {
      if (!journeyBackup) {
        journeyBackup = { seed: twinState.seed, params: { ...twinState.params }, tickIdx: twinState.tickIdx, speed: twinState.speed };
      }
      stopPlay();
      twinState.seed = 42;
      twinState.params = {
        ...twinState.params,
        crowd_size: 6000,
        spread_min: 5.0,
        sync_strength: 0.90,
        compliance: 0.60,
        diversity: 0.88,
        ambient_temp_c: 46.0,
      };
      twinState.tickIdx = 0;
      syncLabInputs();
      await runParallel();
      return twinState.parallel;
    },
    restoreUserState: async () => {
      if (!journeyBackup) return;
      const b = journeyBackup;
      journeyBackup = null;
      stopPlay();
      twinState.seed = b.seed;
      twinState.params = b.params;
      twinState.tickIdx = b.tickIdx;
      twinState.speed = b.speed;
      syncLabInputs();
      await runParallel().catch(() => {});
    },
    playGuided: (intervalMs = 520, onTick = null, onComplete = null, maxTick = null) => {
      if (!twinState.parallel) return;
      stopPlay();
      twinState.playing = true;
      if (el('twinPlayBtn')) el('twinPlayBtn').textContent = '⏸ Pause';
      if (el('cascadePlayBtn')) el('cascadePlayBtn').textContent = '⏸ Pause';
      const limit = maxTick !== null ? Math.min(maxTick, twinState.parallel.baseline.timeline.length - 1) : (twinState.parallel.baseline.timeline.length - 1);
      twinState.timer = setInterval(() => {
        if (!twinState.playing) return;
        if (twinState.tickIdx >= limit) {
          stopPlay();
          if (onComplete) onComplete();
          return;
        }
        twinState.tickIdx += 1;
        renderTwinTick();
        if (onTick) onTick(twinState.tickIdx);
      }, Math.max(80, intervalMs));
    },
    ensureParallelLoaded: async () => {
      if (!twinState.parallel) await runParallel();
      return twinState.parallel;
    },
    generateInterventionsPreview: async () => {
      await loadInterventions();
    },
  };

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
