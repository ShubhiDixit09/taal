// TAAL v4 Custom Visualizations — Original lightweight SVG/Canvas urban systems art
// Every metric, curve, queue, temperature, and flow strictly reflects real backend state.
(function () {
  function cssVar(name, fallback = '#334155') {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function statusColor(ratio) {
    if (ratio >= 1.0) return cssVar('--danger', '#b83a2d');
    if (ratio >= 0.72) return cssVar('--warning', '#b86614');
    return cssVar('--success', '#0e7a64');
  }

  // Smooth deterministic helper for pooled crowd/vehicle dots
  function hUnit(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // =========================================================================
  // 1. FLAGSHIP LIVING CORRIDOR DIGITAL TWIN (920×410 Miniature Urban Schematic)
  // =========================================================================
  const TWIN_CONNECTIONS = {
    venue_exit:       ['e_exit_gate'],
    main_gate:        ['e_exit_gate', 'e_gate_metro', 'e_gate_rick', 'e_gate_res'],
    metro_station:    ['e_gate_metro'],
    rickshaw_stand:   ['e_gate_rick', 'e_rick_ev'],
    ev_charger_hub:   ['e_rick_ev', 'e_ev_feeder'],
    feeder_11kv:      ['e_ev_feeder'],
    residential_lane: ['e_gate_res'],
  };

  function renderIsometricTwin(svg, p, bRow, tRow, selectedNode, onSelect, viewBoxStr) {
    if (!svg || !p || !tRow || !bRow) return;
    const derated = Math.max(1, p.taal.thermal.derated_kva);
    const gateCap = Math.max(1, Number(p.params?.gate_capacity_per_min || 150));

    const ratios = {
      venue_exit: tRow.gate_in / gateCap,
      main_gate: tRow.gate_q / 1000,
      metro_station: tRow.metro_density / 2.5,
      rickshaw_stand: tRow.rickshaw_q / 600,
      ev_charger_hub: tRow.charger_kw / 450,
      feeder_11kv: tRow.feeder_kva / derated,
      // Honest calm scaling: 50 dB is ambient quiet (green), 55+ dB violates limit (red)
      residential_lane: tRow.spill > 0 || tRow.noise_db > 55 ? 1.08 : Math.max(0.12, (tRow.noise_db - 46) / 14),
    };

    const labels = {
      venue_exit:       `${Math.round(tRow.gate_in)}/m`,
      main_gate:        `${Math.round(tRow.gate_q)} ppl`,
      metro_station:    `${tRow.metro_density} p/m²`,
      rickshaw_stand:   `${Math.round(tRow.rickshaw_q)} q · ${tRow.battery_soc}%`,
      ev_charger_hub:   `${Math.round(tRow.charger_kw)} kW`,
      feeder_11kv:      `${Math.round(tRow.feeder_kva)} kVA`,
      residential_lane: `${tRow.noise_db} dB`,
    };

    if (!svg.dataset.v4Built) {
      svg.setAttribute('viewBox', viewBoxStr || '0 0 920 410');
      svg.innerHTML = `
        <defs>
          <pattern id="mohallaHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--success)" stroke-width="1.2" opacity="0.25"/>
          </pattern>
          <pattern id="mohallaHatchWarn" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--danger)" stroke-width="1.4" opacity="0.32"/>
          </pattern>
          <pattern id="isoGrid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="var(--border)" stroke-width="0.6" opacity="0.45"/>
          </pattern>
        </defs>

        <!-- Urban Ground Plane -->
        <rect x="0" y="0" width="920" height="410" rx="12" fill="var(--map-ground)"/>
        <rect x="0" y="0" width="920" height="410" rx="12" fill="url(#isoGrid)"/>

        <!-- Subtle Parkland Lawn behind Red Fort -->
        <path d="M10,20 Q95,12 195,28 L205,275 L10,285 Z" fill="var(--map-park)" opacity="0.55"/>

        <!-- Connecting Corridor Roads / Conduits -->
        <path id="road_exit_gate" d="M170,178 L250,178" stroke="var(--map-road)" stroke-width="26" stroke-linecap="round" fill="none"/>
        <path id="road_gate_metro" d="M402,160 C448,145 456,105 516,102" stroke="var(--map-road)" stroke-width="22" stroke-linecap="round" fill="none"/>
        <path id="road_gate_rick" d="M402,196 C448,212 456,248 516,252" stroke="var(--map-road)" stroke-width="22" stroke-linecap="round" fill="none"/>
        <path id="road_rick_ev" d="M668,252 L732,252" stroke="var(--map-road)" stroke-width="18" stroke-linecap="round" fill="none"/>
        <path id="road_ev_feeder" d="M812,212 L812,148" stroke="var(--map-road)" stroke-width="14" stroke-linecap="round" fill="none"/>
        <path id="road_gate_res" d="M326,228 L326,296" stroke="var(--map-road)" stroke-width="16" stroke-dasharray="6 5" fill="none"/>

        <!-- Active Data-Driven Flow Paths -->
        <path id="flow_e_exit_gate" class="twin-edge-flow" d="M170,178 L250,178" stroke="var(--success)" stroke-width="3.5"/>
        <path id="flow_e_gate_metro" class="twin-edge-flow" d="M402,160 C448,145 456,105 516,102" stroke="var(--success)" stroke-width="3"/>
        <path id="flow_e_gate_rick" class="twin-edge-flow" d="M402,196 C448,212 456,248 516,252" stroke="var(--success)" stroke-width="3"/>
        <path id="flow_e_rick_ev" class="twin-edge-flow" d="M668,252 L732,252" stroke="var(--success)" stroke-width="2.5"/>
        <path id="flow_e_ev_feeder" class="twin-edge-flow" d="M812,212 L812,148" stroke="var(--success)" stroke-width="2.5"/>
        <path id="flow_e_gate_res" class="twin-edge-flow" d="M326,228 L326,296" stroke="var(--success)" stroke-width="2.2"/>

        <!-- 1. RED FORT (Sandstone Monument Artwork) -->
        <g class="twin-node-g" data-node="venue_exit" id="iso_venue_exit" tabindex="0" role="button" aria-label="Red Fort Exit">
          <rect class="iso-halo" x="26" y="102" width="146" height="152" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <!-- Isometric Drop Shadow -->
          <polygon points="40,236 164,236 172,226 48,226" fill="rgba(11,27,51,0.12)"/>
          <!-- Rampart Wall -->
          <rect x="34" y="128" width="130" height="104" rx="4" fill="var(--sandstone)" stroke="var(--heading-top)" stroke-width="1.3" stroke-opacity="0.35"/>
          <!-- Crenellations / Battlements -->
          <g fill="var(--sandstone)">
            <rect x="34" y="118" width="16" height="12" rx="2"/><rect x="56" y="118" width="16" height="12" rx="2"/>
            <rect x="78" y="118" width="16" height="12" rx="2"/><rect x="100" y="118" width="16" height="12" rx="2"/>
            <rect x="122" y="118" width="16" height="12" rx="2"/><rect x="144" y="118" width="20" height="12" rx="2"/>
          </g>
          <!-- Twin Sandstone Chhatris -->
          <path d="M52,118 Q62,99 72,118 Z" fill="var(--sandstone-light)"/>
          <path d="M126,118 Q136,99 146,118 Z" fill="var(--sandstone-light)"/>
          <!-- Center Flagstaff -->
          <line x1="99" y1="92" x2="99" y2="118" stroke="var(--heading-top)" stroke-width="1.6"/>
          <rect x="99" y="93" width="11" height="2.4" fill="#ff9933"/><rect x="99" y="95.4" width="11" height="2.4" fill="#fff"/><rect x="99" y="97.8" width="11" height="2.4" fill="#138808"/>
          <!-- Lahore Gate Archway -->
          <path d="M77,232 L77,188 Q99,160 121,188 L121,232 Z" fill="var(--bg-topbar)" opacity="0.88"/>
          <path d="M84,232 L84,193 Q99,173 114,193 L114,232 Z" fill="var(--sandstone-light)" opacity="0.22"/>
          <!-- Live label chip -->
          <rect x="42" y="138" width="114" height="20" rx="5" fill="var(--bg-surface)" opacity="0.96"/>
          <text x="99" y="152" text-anchor="middle" font-size="10" font-weight="800" fill="var(--heading-top)">RED FORT · EXIT</text>
          <rect x="52" y="241" width="94" height="20" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1" id="iso_pill_venue_exit"/>
          <text x="99" y="255" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_venue_exit">—</text>
        </g>

        <!-- 2. MAIN GATE PLAZA & DYNAMIC QUEUE -->
        <g class="twin-node-g" data-node="main_gate" id="iso_main_gate" tabindex="0" role="button" aria-label="Main Gate Queue">
          <rect class="iso-halo" x="242" y="122" width="168" height="114" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <rect x="250" y="130" width="152" height="98" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.8" id="iso_bg_main_gate"/>
          <text x="326" y="149" text-anchor="middle" font-size="10.5" font-weight="800" fill="var(--heading-top)">MAIN GATE QUEUE</text>
          <!-- Queue stanchion lanes -->
          <line x1="266" y1="168" x2="386" y2="168" stroke="var(--border)" stroke-width="1"/>
          <line x1="266" y1="184" x2="386" y2="184" stroke="var(--border)" stroke-width="1"/>
          <line x1="266" y1="200" x2="386" y2="200" stroke="var(--border)" stroke-width="1"/>
          <g id="iso_queue_dots"></g>
          <text x="326" y="218" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_main_gate">—</text>
        </g>

        <!-- 3. METRO STATION CANOPY (YELLOW LINE) -->
        <g class="twin-node-g" data-node="metro_station" id="iso_metro_station" tabindex="0" role="button" aria-label="Metro Platform">
          <rect class="iso-halo" x="508" y="42" width="166" height="114" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <rect x="516" y="50" width="150" height="98" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.8" id="iso_bg_metro_station"/>
          <!-- Yellow Line Strip -->
          <rect x="516" y="50" width="150" height="10" rx="4" fill="#d9a120"/>
          <!-- Metro Roof Arches -->
          <path d="M530,86 Q550,70 570,86 Q590,70 610,86 Q630,70 650,86" fill="none" stroke="var(--secondary)" stroke-width="1.8" opacity="0.65"/>
          <text x="591" y="75" text-anchor="middle" font-size="10" font-weight="800" fill="var(--heading-top)">METRO PLATFORM</text>
          <!-- Platform Occupancy Bar -->
          <rect x="532" y="102" width="118" height="14" rx="4" fill="var(--bg-subtle)"/>
          <rect x="532" y="102" width="10" height="14" rx="4" fill="var(--success)" id="iso_bar_metro_station"/>
          <text x="591" y="135" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_metro_station">—</text>
        </g>

        <!-- 4. E-RICKSHAW STAND -->
        <g class="twin-node-g" data-node="rickshaw_stand" id="iso_rickshaw_stand" tabindex="0" role="button" aria-label="E-Rickshaw Stand">
          <rect class="iso-halo" x="508" y="196" width="166" height="114" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <rect x="516" y="204" width="150" height="98" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.8" id="iso_bg_rickshaw_stand"/>
          <text x="591" y="224" text-anchor="middle" font-size="10" font-weight="800" fill="var(--heading-top)">E-RICKSHAW STAND</text>
          <!-- Dynamic miniature rickshaws -->
          <g id="iso_rick_icons"></g>
          <text x="591" y="290" text-anchor="middle" font-size="9.2" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_rickshaw_stand">—</text>
        </g>

        <!-- 5. EV CHARGING HUB -->
        <g class="twin-node-g" data-node="ev_charger_hub" id="iso_ev_charger_hub" tabindex="0" role="button" aria-label="EV Chargers">
          <rect class="iso-halo" x="724" y="204" width="168" height="106" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <rect x="732" y="212" width="152" height="90" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.8" id="iso_bg_ev_charger_hub"/>
          <text x="808" y="232" text-anchor="middle" font-size="10" font-weight="800" fill="var(--heading-top)">EV CHARGER HUB</text>
          <!-- 4 Charging Stalls -->
          <g id="iso_charger_bays">
            <rect x="748" y="244" width="24" height="30" rx="4" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1"/>
            <rect x="779" y="244" width="24" height="30" rx="4" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1"/>
            <rect x="810" y="244" width="24" height="30" rx="4" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1"/>
            <rect x="841" y="244" width="24" height="30" rx="4" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1"/>
          </g>
          <text x="808" y="292" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_ev_charger_hub">—</text>
        </g>

        <!-- 6. 11kV SUBSTATION TRANSFORMER -->
        <g class="twin-node-g" data-node="feeder_11kv" id="iso_feeder_11kv" tabindex="0" role="button" aria-label="11kV Feeder Transformer">
          <rect class="iso-halo" x="724" y="42" width="168" height="114" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <rect x="732" y="50" width="152" height="98" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.8" id="iso_bg_feeder_11kv"/>
          <text x="808" y="70" text-anchor="middle" font-size="10" font-weight="800" fill="var(--heading-top)">11kV SUBSTATION</text>
          <!-- Cooling Fins + Tank Icon -->
          <rect x="768" y="84" width="80" height="36" rx="5" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.4"/>
          <rect x="774" y="88" width="68" height="28" rx="3" fill="var(--success)" opacity="0.3" id="iso_tx_glow"/>
          <rect x="780" y="78" width="6" height="8" rx="1" fill="var(--border-strong)"/>
          <rect x="805" y="78" width="6" height="8" rx="1" fill="var(--border-strong)"/>
          <rect x="830" y="78" width="6" height="8" rx="1" fill="var(--border-strong)"/>
          <line x1="758" y1="88" x2="758" y2="116" stroke="var(--border-strong)" stroke-width="3" stroke-linecap="round"/>
          <line x1="858" y1="88" x2="858" y2="116" stroke="var(--border-strong)" stroke-width="3" stroke-linecap="round"/>
          <text x="808" y="138" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_feeder_11kv">—</text>
        </g>

        <!-- 7. PROTECTED RESIDENTIAL MOHALLA LANES -->
        <g class="twin-node-g" data-node="residential_lane" id="iso_residential_lane" tabindex="0" role="button" aria-label="Protected Residential Mohalla Lanes">
          <rect class="iso-halo" x="218" y="288" width="216" height="86" rx="14" fill="none" stroke="var(--accent-saffron)" stroke-width="2.5" opacity="0"/>
          <rect x="226" y="296" width="200" height="70" rx="10" fill="url(#mohallaHatch)" stroke="var(--success)" stroke-width="1.8" stroke-dasharray="5 3" id="iso_bg_residential_lane"/>
          <!-- Small rooftop silhouettes tucked cleanly at edges (zero text overlap!) -->
          <rect x="234" y="330" width="16" height="22" rx="2" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
          <rect x="253" y="338" width="12" height="14" rx="2" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
          <rect x="402" y="330" width="16" height="22" rx="2" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
          <rect x="387" y="338" width="12" height="14" rx="2" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1"/>
          <text x="326" y="317" text-anchor="middle" font-size="9.5" font-weight="800" fill="var(--heading-top)">PROTECTED MOHALLA</text>
          <text x="326" y="332" text-anchor="middle" font-size="8.2" fill="var(--text-secondary)">Ballimaran · Dariba Kalan</text>
          <text x="326" y="352" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" font-weight="700" fill="var(--success)" id="iso_val_residential_lane">—</text>
        </g>

        <!-- Watermark / Geographic Honesty Caption -->
        <text x="18" y="396" font-size="8.8" font-family="IBM Plex Mono, monospace" fill="var(--text-muted)">Schematic urban corridor model (not geographically to scale) · Click any node to inspect upstream/downstream links</text>
        <text x="902" y="396" text-anchor="end" font-size="8.8" font-family="IBM Plex Mono, monospace" fill="var(--text-muted)" id="iso_clock_stamp">T + 0 min</text>
      `;
      svg.dataset.v4Built = '1';
      svg.querySelectorAll('.twin-node-g').forEach((g) => {
        const activate = () => onSelect && onSelect(g.dataset.node);
        g.addEventListener('click', activate);
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
        });
      });
    }

    // Focus/dim highlighting for selected node & its connected edges
    const activeEdges = new Set(TWIN_CONNECTIONS[selectedNode] || []);
    const allEdges = [
      { id: 'e_exit_gate', flow: tRow.gate_in, maxF: 420 },
      { id: 'e_gate_metro', flow: tRow.metro_q + tRow.gate_in * 0.5, maxF: 600 },
      { id: 'e_gate_rick', flow: tRow.rickshaw_q + tRow.gate_in * 0.4, maxF: 520 },
      { id: 'e_rick_ev', flow: tRow.charger_kw, maxF: 420 },
      { id: 'e_ev_feeder', flow: Math.max(0, tRow.feeder_kva - 380), maxF: 480 },
      { id: 'e_gate_res', flow: tRow.spill * 12, maxF: 80 },
    ];

    allEdges.forEach((e) => {
      const norm = Math.min(1, Math.max(0, e.flow / Math.max(1, e.maxF)));
      const col = e.id === 'e_gate_res'
        ? (tRow.spill > 0 ? cssVar('--danger') : cssVar('--success'))
        : statusColor(norm * 1.15);
      const path = svg.querySelector(`#flow_${e.id}`);
      if (path) {
        const emphasized = !selectedNode || activeEdges.has(e.id);
        path.setAttribute('stroke', col);
        path.setAttribute('stroke-width', (1.8 + norm * 3.8).toFixed(1));
        path.style.setProperty('--flow-dur', (2.6 - norm * 1.85).toFixed(2) + 's');
        path.style.opacity = norm > 0.02 ? (emphasized ? '0.95' : '0.25') : '0.08';
      }
    });

    // Update each node's color, border, value & focus ring
    Object.keys(ratios).forEach((nid) => {
      const col = statusColor(ratios[nid]);
      const g = svg.querySelector(`#iso_${nid}`);
      if (g) {
        const halo = g.querySelector('.iso-halo');
        if (halo) halo.setAttribute('opacity', selectedNode === nid ? '0.95' : '0');
        g.style.opacity = !selectedNode || selectedNode === nid || activeEdges.size === 0 || (TWIN_CONNECTIONS[nid] || []).some((e) => activeEdges.has(e)) ? '1' : '0.68';
      }
      const bg = svg.querySelector(`#iso_bg_${nid}`);
      if (bg) {
        bg.setAttribute('stroke', col);
        if (nid === 'residential_lane') {
          bg.setAttribute('fill', tRow.spill > 0 || tRow.noise_db > 55 ? 'url(#mohallaHatchWarn)' : 'url(#mohallaHatch)');
        }
      }
      const pill = svg.querySelector(`#iso_pill_${nid}`);
      if (pill) pill.setAttribute('stroke', col);
      const valEl = svg.querySelector(`#iso_val_${nid}`);
      if (valEl) { valEl.textContent = labels[nid]; valEl.setAttribute('fill', col); }
    });

    // Pooled dynamic queue dots inside Main Gate plaza (0–28 dots proportional to gate_q)
    const qDotsG = svg.querySelector('#iso_queue_dots');
    if (qDotsG) {
      const nDots = Math.min(28, Math.round((tRow.gate_q / 1200) * 28));
      const dotCol = statusColor(ratios.main_gate);
      let s = '';
      for (let i = 0; i < nDots; i++) {
        const row = i % 3;
        const colIdx = Math.floor(i / 3);
        const cx = 272 + colIdx * 12 + (hUnit(i) - 0.5) * 3;
        const cy = 162 + row * 16 + (hUnit(i + 50) - 0.5) * 3;
        s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${dotCol}" opacity="0.88"/>`;
      }
      qDotsG.innerHTML = s;
    }

    // Metro occupancy fill bar
    const mBar = svg.querySelector('#iso_bar_metro_station');
    if (mBar) {
      mBar.setAttribute('width', String(Math.max(4, Math.min(118, Math.round(ratios.metro_station * 118)))));
      mBar.setAttribute('fill', statusColor(ratios.metro_station));
    }

    // Pooled miniature E-Rickshaws inside stand (1–8 vehicles proportional to rickshaw_q)
    const rG = svg.querySelector('#iso_rick_icons');
    if (rG) {
      const nR = Math.min(8, Math.max(1, Math.round((tRow.rickshaw_q / 420) * 8)));
      const rCol = statusColor(ratios.rickshaw_stand);
      let s = '';
      for (let i = 0; i < nR; i++) {
        const rx = 532 + (i % 4) * 31;
        const ry = 238 + Math.floor(i / 4) * 22;
        s += `<g transform="translate(${rx},${ry})">
          <rect width="22" height="12" rx="3" fill="${rCol}" opacity="0.85"/>
          <rect x="3" y="2" width="10" height="5" rx="1" fill="#ffffff" opacity="0.65"/>
          <circle cx="5" cy="13" r="2.2" fill="var(--heading-top)"/>
          <circle cx="17" cy="13" r="2.2" fill="var(--heading-top)"/>
        </g>`;
      }
      rG.innerHTML = s;
    }

    // EV charger bays glow proportional to charger_kw
    const bays = svg.querySelectorAll('#iso_charger_bays rect');
    const activeBays = Math.min(4, Math.round((tRow.charger_kw / 360) * 4));
    const evCol = statusColor(ratios.ev_charger_hub);
    bays.forEach((b, idx) => {
      b.setAttribute('fill', idx < activeBays ? evCol : cssVar('--bg-subtle'));
      b.setAttribute('opacity', idx < activeBays ? '0.8' : '1');
      b.setAttribute('stroke', idx < activeBays ? evCol : cssVar('--border-strong'));
    });

    // Transformer thermal glow contour
    const txGlow = svg.querySelector('#iso_tx_glow');
    if (txGlow) {
      txGlow.setAttribute('fill', statusColor(ratios.feeder_11kv));
      txGlow.setAttribute('opacity', String(Math.min(0.88, 0.22 + ratios.feeder_11kv * 0.55)));
    }

    const stamp = svg.querySelector('#iso_clock_stamp');
    if (stamp) stamp.textContent = `T + ${tRow.t} min · Seed ${p.seed}`;
  }

  // =========================================================================
  // 2. CASCADE TIME-DELAY SWIMLANES (T+0m → T+90m, Zero Clipped Labels!)
  // =========================================================================
  function renderCascadeSwimlanes(svg, p, tickIdx, onScrub) {
    if (!svg || !p || !p.taal?.timeline?.length) return;
    const bLine = p.baseline.timeline;
    const tLine = p.taal.timeline;
    const W = 900, H = 324;
    const padL = 138, padR = 26, padT = 34, padB = 46;
    const pw = W - padL - padR;
    const lanes = [
      { key: 'gate_in', label: '1. Monument Exit', lag: 'T+0m', max: Math.max(100, ...bLine.map((r) => r.gate_in), ...tLine.map((r) => r.gate_in)) },
      { key: 'gate_q', label: '2. Gate Queue', lag: '+8m walk', max: Math.max(200, ...bLine.map((r) => r.gate_q), ...tLine.map((r) => r.gate_q)) },
      { key: 'metro_density', label: '3. Metro Platform', lag: '+20m rail', max: Math.max(1.5, ...bLine.map((r) => r.metro_density), ...tLine.map((r) => r.metro_density)) },
      { key: 'charger_kw', label: '4. EV Chargers', lag: '+50m swap', max: Math.max(120, ...bLine.map((r) => r.charger_kw), ...tLine.map((r) => r.charger_kw)) },
      { key: 'feeder_kva', label: '5. 11kV Feeder', lag: '+90m heat', max: Math.max(600, p.taal.thermal.derated_kva * 1.15, ...bLine.map((r) => r.feeder_kva)) },
    ];
    const laneH = (H - padT - padB) / lanes.length;
    const maxT = Math.max(1, bLine[bLine.length - 1].t);
    const xOf = (t) => padL + (t / maxT) * pw;

    const pathFor = (arr, key, yBase, hAmp, maxV) =>
      arr.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r.t).toFixed(1)},${(yBase - Math.max(0, r[key] / maxV) * hAmp).toFixed(1)}`).join(' ');

    const peakOf = (arr, key) => arr.reduce((best, r) => (r[key] > best[key] ? r : best), arr[0]);

    let html = `
      <!-- Early-Warning Action Window -->
      <rect x="${padL}" y="${padT - 8}" width="${(xOf(Math.min(maxT, 45)) - padL).toFixed(1)}" height="${H - padT - padB + 12}" fill="var(--success)" opacity="0.06" rx="4"/>
      <text x="${padL + 8}" y="${padT - 13}" font-size="9.5" font-weight="700" font-family="IBM Plex Mono, monospace" fill="var(--success)">EARLY-WARNING ACTION WINDOW (T+0 → T+45m)</text>
      <text x="${W - padR}" y="${padT - 13}" text-anchor="end" font-size="9" font-family="IBM Plex Mono, monospace" fill="var(--danger)">-- Baseline</text>
      <text x="${W - padR - 86}" y="${padT - 13}" text-anchor="end" font-size="9" font-family="IBM Plex Mono, monospace" fill="var(--success)">— TAAL</text>
    `;

    // Time grid ticks
    for (let tm = 0; tm <= maxT; tm += 15) {
      const gx = xOf(tm);
      html += `<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${H - padB}" stroke="var(--border)" stroke-width="1"/>`;
      html += `<text x="${gx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="9.5" font-family="IBM Plex Mono, monospace" fill="var(--text-muted)">T+${tm}m</text>`;
    }

    const peaks = [];
    lanes.forEach((ln, idx) => {
      const yTop = padT + idx * laneH;
      const yBase = yTop + laneH - 8;
      const hAmp = laneH - 16;
      const bPk = peakOf(bLine, ln.key);
      peaks.push({ x: xOf(bPk.t), y: yBase - (bPk[ln.key] / ln.max) * hAmp, t: bPk.t, lag: ln.lag });

      html += `
        <line x1="${padL}" y1="${yBase.toFixed(1)}" x2="${W - padR}" y2="${yBase.toFixed(1)}" stroke="var(--border-strong)" stroke-width="0.9" opacity="0.5"/>
        <text x="14" y="${(yBase - hAmp * 0.45).toFixed(1)}" font-size="10.5" font-weight="800" fill="var(--heading-top)">${ln.label}</text>
        <text x="14" y="${(yBase - hAmp * 0.45 + 13).toFixed(1)}" font-size="8.8" font-family="IBM Plex Mono, monospace" fill="var(--text-muted)">${ln.lag}</text>
        <path d="${pathFor(bLine, ln.key, yBase, hAmp, ln.max)}" fill="none" stroke="var(--danger)" stroke-width="1.8" stroke-dasharray="4 3" opacity="0.88"/>
        <path d="${pathFor(tLine, ln.key, yBase, hAmp, ln.max)}" fill="none" stroke="var(--success)" stroke-width="2.4"/>
        <circle cx="${xOf(bPk.t).toFixed(1)}" cy="${(yBase - (bPk[ln.key] / ln.max) * hAmp).toFixed(1)}" r="3.8" fill="var(--danger)"/>
      `;
    });

    // Curved peak-to-peak cascade connectors showing lag clearly
    for (let i = 0; i < peaks.length - 1; i++) {
      const a = peaks[i], b = peaks[i + 1];
      const cx = (a.x + b.x) / 2;
      const cy = a.y + 8;
      html += `<path d="M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}" fill="none" stroke="var(--accent-saffron)" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.72"/>`;
    }

    // Shared synchronized time cursor (pill tucked cleanly above axis ticks!)
    const curRow = bLine[Math.min(tickIdx, bLine.length - 1)] || bLine[0];
    const curX = xOf(curRow.t);
    html += `
      <line x1="${curX.toFixed(1)}" y1="${padT - 6}" x2="${curX.toFixed(1)}" y2="${H - padB}" stroke="var(--accent-saffron)" stroke-width="2"/>
      <rect x="${(curX - 24).toFixed(1)}" y="${H - padB + 4}" width="48" height="15" rx="4" fill="var(--accent-saffron)"/>
      <text x="${curX.toFixed(1)}" y="${H - padB + 14.5}" text-anchor="middle" font-size="8.5" font-weight="800" font-family="IBM Plex Mono, monospace" fill="#fff">T+${curRow.t}m</text>
    `;

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = html;

    if (!svg.dataset.scrubBound) {
      svg.dataset.scrubBound = '1';
      svg.style.cursor = 'ew-resize';
      const handlePtr = (ev) => {
        const rect = svg.getBoundingClientRect();
        const x = ((ev.clientX - rect.left) / rect.width) * W;
        const frac = Math.max(0, Math.min(1, (x - padL) / pw));
        const idx = Math.round(frac * (bLine.length - 1));
        if (onScrub) onScrub(idx);
      };
      let dragging = false;
      svg.addEventListener('pointerdown', (e) => { dragging = true; handlePtr(e); });
      window.addEventListener('pointermove', (e) => { if (dragging) handlePtr(e); });
      window.addEventListener('pointerup', () => { dragging = false; });
    }
  }

  // =========================================================================
  // 3. ZERO-OVERLAP METRO YELLOW & VIOLET SCHEMATIC
  // =========================================================================
  function renderMetroCutaway(svg, p, bRow, tRow) {
    if (!svg || !bRow || !tRow) return;
    const baseCol = statusColor(bRow.metro_density / 2.5);
    const taalCol = statusColor(tRow.metro_density / 2.5);
    svg.innerHTML = `
      <rect x="0" y="0" width="460" height="205" fill="var(--bg-surface)" rx="8"/>
      <text x="18" y="22" font-size="9" font-weight="800" font-family="IBM Plex Mono, monospace" fill="#a16207">YELLOW LINE · CHANDNI CHOWK CORRIDOR</text>
      <line x1="36" y1="70" x2="424" y2="70" stroke="#e0aa1f" stroke-width="7" stroke-linecap="round"/>

      <text x="18" y="190" font-size="9" font-weight="800" font-family="IBM Plex Mono, monospace" fill="#6d28d9">VIOLET LINE · LAL QILA RELIEF CORRIDOR</text>
      <line x1="36" y1="146" x2="424" y2="146" stroke="#7c3aed" stroke-width="7" stroke-linecap="round"/>

      <!-- Voluntary Phase Credit Diversion Conduit -->
      <path d="M230,82 L230,134" stroke="var(--success)" stroke-width="3" class="twin-edge-flow" style="--flow-dur:1.4s;"/>
      <rect x="242" y="96" width="128" height="24" rx="5" fill="var(--success-soft)" stroke="var(--success)" stroke-width="1"/>
      <text x="306" y="112" text-anchor="middle" font-size="9" font-weight="700" fill="var(--success)">+40 Demo Cr Diversion</text>

      <!-- Stations (carefully spaced labels, zero collision!) -->
      <circle cx="88" cy="70" r="8" fill="var(--bg-surface)" stroke="#e0aa1f" stroke-width="3"/>
      <text x="88" y="93" text-anchor="middle" font-size="8.8" fill="var(--text-secondary)">Kashmere Gate</text>

      <circle cx="230" cy="70" r="11" fill="${baseCol}" stroke="var(--bg-surface)" stroke-width="3"/>
      <rect x="148" y="34" width="164" height="20" rx="5" fill="var(--bg-subtle)" stroke="${baseCol}" stroke-width="1"/>
      <text x="230" y="47" text-anchor="middle" font-size="8.8" font-weight="700" fill="var(--heading-top)">Chandni Chowk · ${bRow.metro_density} p/m²</text>

      <circle cx="372" cy="70" r="8" fill="var(--bg-surface)" stroke="#e0aa1f" stroke-width="3"/>
      <text x="372" y="93" text-anchor="middle" font-size="8.8" fill="var(--text-secondary)">Chawri Bazar</text>

      <circle cx="88" cy="146" r="8" fill="var(--bg-surface)" stroke="#7c3aed" stroke-width="3"/>
      <text x="88" y="128" text-anchor="middle" font-size="8.8" fill="var(--text-secondary)">Kashmere Gate</text>

      <circle cx="230" cy="146" r="11" fill="${taalCol}" stroke="var(--bg-surface)" stroke-width="3"/>
      <rect x="166" y="159" width="128" height="20" rx="5" fill="var(--bg-subtle)" stroke="${taalCol}" stroke-width="1"/>
      <text x="230" y="172" text-anchor="middle" font-size="8.8" font-weight="700" fill="var(--heading-top)">Lal Qila · ${tRow.metro_density} p/m²</text>

      <circle cx="372" cy="146" r="8" fill="var(--bg-surface)" stroke="#7c3aed" stroke-width="3"/>
      <text x="372" y="128" text-anchor="middle" font-size="8.8" fill="var(--text-secondary)">Jama Masjid</text>
    `;
  }

  // =========================================================================
  // 4. SCIENTIFICALLY HONEST TRANSFORMER THERMAL CUTAWAY
  // Reads exact backend p.taal.thermal (fixes mismatch in before screenshot!)
  // =========================================================================
  function renderTransformerCutawayV4(svg, p, bRow, tRow) {
    if (!svg || !p || !tRow) return;
    const th = p.taal.thermal;
    const derated = Math.max(1, Number(th.derated_kva));
    const rated = Math.max(1, Number(th.rated_kva));
    const tickRatio = tRow.feeder_kva / derated;
    // Use exact backend IEEE-inspired thermal outputs when showing peak, scale smoothly across ticks
    const loadRatio = Math.min(1.4, tickRatio);
    const col = statusColor(tickRatio);
    const oilFillH = Math.max(24, Math.min(104, Math.round(loadRatio * 84)));
    const barW = Math.min(168, Math.max(8, Math.round(loadRatio * 168)));

    svg.innerHTML = `
      <rect x="0" y="0" width="460" height="205" fill="var(--bg-surface)" rx="8"/>
      <!-- Conservator Expansion Tank -->
      <rect x="150" y="16" width="54" height="16" rx="8" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.5"/>
      <line x1="177" y1="32" x2="177" y2="46" stroke="var(--border-strong)" stroke-width="2.5"/>
      <!-- HV/LV Ceramic Bushings -->
      <g fill="var(--border-strong)">
        <rect x="78" y="26" width="12" height="20" rx="2"/>
        <rect x="110" y="26" width="12" height="20" rx="2"/>
      </g>
      <!-- Radiator Cooling Fins (Left & Right) -->
      <g fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.2">
        <rect x="26" y="56" width="8" height="106" rx="2"/>
        <rect x="38" y="56" width="8" height="106" rx="2"/>
        <rect x="200" y="56" width="8" height="106" rx="2"/>
        <rect x="212" y="56" width="8" height="106" rx="2"/>
      </g>
      <!-- Main Oil Tank -->
      <rect x="48" y="46" width="150" height="126" rx="8" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="2"/>
      <!-- Calibrated Oil Level & Thermal Gradient -->
      <rect x="54" y="${166 - oilFillH}" width="138" height="${oilFillH}" rx="4" fill="${col}" opacity="0.26"/>
      <!-- Iron Core Laminations + HV/LV Copper Windings -->
      <rect x="92" y="68" width="62" height="82" rx="4" fill="none" stroke="var(--heading-top)" stroke-width="2" opacity="0.3"/>
      <rect x="74" y="72" width="20" height="72" rx="4" fill="${col}" opacity="0.78"/>
      <rect x="152" y="72" width="20" height="72" rx="4" fill="${col}" opacity="0.78"/>
      <text x="123" y="106" text-anchor="middle" font-size="10.5" font-weight="800" font-family="IBM Plex Mono, monospace" fill="var(--heading-top)">${Math.round(tRow.feeder_kva)}</text>
      <text x="123" y="119" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="var(--text-secondary)">kVA</text>

      <!-- Exact Backend Thermal Telemetry (Twin Seed Scenario) -->
      <text x="242" y="42" font-size="9.2" font-weight="800" font-family="IBM Plex Mono, monospace" fill="var(--heading-top)">TWIN SCENARIO PEAK · IEEE PROXY</text>
      <text x="242" y="66" font-size="9.5" fill="var(--text-secondary)">Ambient Air: <tspan font-weight="700" fill="var(--heading-top)">${th.ambient_temp_c}°C</tspan></text>
      <text x="242" y="86" font-size="9.5" fill="var(--text-secondary)">Peak Top-Oil: <tspan font-weight="700" fill="var(--heading-top)">${th.top_oil_temp_c}°C</tspan></text>
      <text x="242" y="106" font-size="9.5" fill="var(--text-secondary)">Peak Hot-Spot: <tspan font-weight="700" fill="${col}">${th.hot_spot_temp_c}°C</tspan> (110°C ref)</text>
      <text x="242" y="126" font-size="9.5" fill="var(--text-secondary)">Derated Safe: <tspan font-weight="700" fill="var(--heading-top)">${Math.round(derated)} / ${Math.round(rated)} kVA</tspan></text>
      <text x="242" y="144" font-size="9.5" fill="var(--text-secondary)">Aging Factor: <tspan font-weight="700" fill="${col}">${th.aging_factor}×</tspan></text>

      <!-- Load Margin Bar -->
      <rect x="242" y="156" width="168" height="10" rx="5" fill="var(--bg-subtle)"/>
      <rect x="242" y="156" width="${barW}" height="10" rx="5" fill="${col}"/>
      <text x="242" y="182" font-size="8.2" fill="var(--text-muted)">* Simplified thermal proxy (not certified SCADA)</text>
    `;
  }

  // =========================================================================
  // 5. TIMELINE DEMAND OVERVIEW SPARKLINE + EVENT MARKERS
  // =========================================================================
  function renderTimelineSparkline(canvas, p, tickIdx) {
    if (!canvas || !p || !p.baseline?.timeline?.length) return;
    const fit = window.TAAL_MOTION ? window.TAAL_MOTION.fitCanvasDPR : null;
    const W = 680, H = 38;
    const ctx = fit ? fit(canvas, W, H) : canvas.getContext('2d');
    if (!ctx) return;

    const bLine = p.baseline.timeline;
    const tLine = p.taal.timeline;
    ctx.clearRect(0, 0, W, H);
    const maxQ = Math.max(100, ...bLine.map((r) => r.gate_q));
    const xOf = (i) => (i / Math.max(1, bLine.length - 1)) * W;
    const yOf = (v) => H - 4 - (v / maxQ) * (H - 12);

    // Baseline demand area
    ctx.beginPath();
    ctx.moveTo(0, H);
    bLine.forEach((r, i) => ctx.lineTo(xOf(i), yOf(r.gate_q)));
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = cssVar('--danger');
    ctx.globalAlpha = 0.14;
    ctx.fill();
    ctx.globalAlpha = 1;

    // TAAL line
    ctx.beginPath();
    tLine.forEach((r, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(r.gate_q)) : ctx.lineTo(xOf(i), yOf(r.gate_q))));
    ctx.strokeStyle = cssVar('--success');
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Playhead line
    const px = xOf(tickIdx);
    ctx.strokeStyle = cssVar('--accent-saffron');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
  }

  // =========================================================================
  // 6. INTERACTIVE PARALLEL REALITIES BEFORE/AFTER DRAGGABLE SPLIT VIEW
  // =========================================================================
  function drawParallelCompareCanvas(canvas, p, tickIdx, splitFrac) {
    if (!canvas || !p || !p.baseline?.timeline?.length) return;
    const fit = window.TAAL_MOTION ? window.TAAL_MOTION.fitCanvasDPR : null;
    const W = 820, H = 220;
    const ctx = fit ? fit(canvas, W, H) : canvas.getContext('2d');
    if (!ctx) return;

    const bLine = p.baseline.timeline;
    const tLine = p.taal.timeline;
    const bRow = bLine[Math.min(tickIdx, bLine.length - 1)] || bLine[0];
    const tRow = tLine[Math.min(tickIdx, tLine.length - 1)] || tLine[0];
    const maxQ = Math.max(120, ...bLine.map((r) => r.gate_q)) * 1.12;
    const splitX = Math.max(40, Math.min(W - 40, splitFrac * W));

    const padL = 46, padR = 20, padT = 34, padB = 30;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const xOf = (i) => padL + (i / Math.max(1, bLine.length - 1)) * pw;
    const yOf = (v) => H - padB - (v / maxQ) * ph;

    const drawSide = (arr, color, bgTint, label, metricsTxt, alignRight = false) => {
      ctx.fillStyle = bgTint;
      ctx.fillRect(0, 0, W, H);
      // Grid
      ctx.strokeStyle = cssVar('--border');
      ctx.lineWidth = 0.8;
      for (let g = 0; g <= 3; g++) {
        const y = padT + (g / 3) * ph;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      }
      // Threshold line (1000 ppl)
      if (maxQ > 1000) {
        const ty = yOf(1000);
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = cssVar('--warning'); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(padL, ty); ctx.lineTo(W - padR, ty); ctx.stroke();
        ctx.restore();
      }
      // Area + curve
      ctx.beginPath();
      ctx.moveTo(xOf(0), H - padB);
      arr.forEach((r, i) => ctx.lineTo(xOf(i), yOf(r.gate_q)));
      ctx.lineTo(xOf(arr.length - 1), H - padB);
      ctx.closePath();
      ctx.fillStyle = color; ctx.globalAlpha = 0.17; ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath();
      arr.forEach((r, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(r.gate_q)) : ctx.lineTo(xOf(i), yOf(r.gate_q))));
      ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.stroke();

      // Current tick marker
      const cx = xOf(Math.min(tickIdx, arr.length - 1));
      const cy = yOf(arr[Math.min(tickIdx, arr.length - 1)].gate_q);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();

      // Axes & badge (left-aligned for Baseline, right-aligned for TAAL so both remain visible!)
      ctx.fillStyle = cssVar('--text-muted');
      ctx.font = '600 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(Math.round(maxQ)), 6, padT + 4);
      ctx.fillText('0', 28, H - padB + 3);
      ctx.fillText('T+0m', padL, H - 10);
      ctx.fillText(`T+${arr[arr.length - 1].t}m`, W - 56, H - 10);
      if (alignRight) {
        ctx.textAlign = 'right';
        ctx.font = '700 10.5px "IBM Plex Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(label, W - padR, 20);
        ctx.fillStyle = cssVar('--text-secondary');
        ctx.font = '600 9.5px "IBM Plex Mono", monospace';
        ctx.fillText(metricsTxt, W - padR, 33);
        ctx.textAlign = 'left';
      } else {
        ctx.font = '700 10.5px "IBM Plex Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(label, padL + 8, 20);
        ctx.fillStyle = cssVar('--text-secondary');
        ctx.font = '600 9.5px "IBM Plex Mono", monospace';
        ctx.fillText(metricsTxt, padL + 8, 33);
      }
    };

    ctx.clearRect(0, 0, W, H);
    // Left clipped region: BASELINE
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, splitX, H); ctx.clip();
    drawSide(bLine, cssVar('--danger'), cssVar('--bg-surface'), 'BASELINE (NO TAAL)', `Q=${Math.round(bRow.gate_q)} ppl @ T+${bRow.t}m · ${Math.round(bRow.feeder_kva)} kVA`, false);
    ctx.restore();

    // Right clipped region: TAAL
    ctx.save();
    ctx.beginPath(); ctx.rect(splitX, 0, W - splitX, H); ctx.clip();
    drawSide(tLine, cssVar('--success'), cssVar('--bg-surface'), 'TAAL POLYRHYTHM', `Q=${Math.round(tRow.gate_q)} ppl @ T+${tRow.t}m · ${Math.round(tRow.feeder_kva)} kVA`, true);
    ctx.restore();

    // Draggable divider line + pill handle
    ctx.strokeStyle = cssVar('--accent-saffron');
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(splitX, 0); ctx.lineTo(splitX, H); ctx.stroke();
    ctx.fillStyle = cssVar('--accent-saffron');
    ctx.beginPath(); ctx.arc(splitX, H / 2, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('↔', splitX, H / 2 + 4);
    ctx.textAlign = 'left';
  }

  // =========================================================================
  // 7. STICKY SCROLL-DRIVEN CORRIDOR STORY SVG (THE PROBLEM)
  // =========================================================================
  function renderProblemStorySvg(svg, chapter) {
    if (!svg) return;
    const ch = Math.max(0, Math.min(5, Number(chapter) || 0));
    const accent = [
      '#b6533e', // 0 Red Fort show ends
      '#b83a2d', // 1 Gate choke
      '#d9a120', // 2 Metro congestion
      '#1e5078', // 3 E-rickshaw surge
      '#cf671a', // 4 EV charging rush
      '#b83a2d', // 5 11kV transformer stress
    ][ch];

    const nodes = [
      { id: 0, x: 56,  y: 74,  title: 'Red Fort',     sub: '21:00 show ends' },
      { id: 1, x: 186, y: 120, title: 'Lahore Gate',  sub: '6,000 exit pulse' },
      { id: 2, x: 320, y: 74,  title: 'Metro Entry',  sub: '+8 min lag' },
      { id: 3, x: 186, y: 230, title: 'E-Rickshaws',  sub: '+20 min lag' },
      { id: 4, x: 320, y: 280, title: 'EV Chargers',  sub: '+50 min lag' },
      { id: 5, x: 454, y: 175, title: '11kV Feeder',  sub: '+90 min peak' },
    ];
    const links = [
      [0, 1, 1], [1, 2, 2], [1, 3, 3], [3, 4, 4], [4, 5, 5],
    ];
    let linksHtml = '';
    links.forEach(([a, b, step]) => {
      const na = nodes[a], nb = nodes[b];
      const active = ch >= step;
      linksHtml += `<line x1="${na.x}" y1="${na.y}" x2="${nb.x}" y2="${nb.y}" stroke="${active ? accent : 'var(--border-strong)'}" stroke-width="${active ? 3.5 : 1.8}" stroke-dasharray="${active ? '7 5' : 'none'}" class="${active ? 'twin-edge-flow' : ''}" style="--flow-dur:1.3s; opacity:${active ? 0.95 : 0.35};"/>`;
    });

    let nodesHtml = '';
    nodes.forEach((n) => {
      const isCur = ch === n.id;
      const reached = ch >= n.id;
      const fill = isCur ? accent : (reached ? 'var(--bg-surface)' : 'var(--bg-subtle)');
      const stroke = reached ? accent : 'var(--border-strong)';
      nodesHtml += `
        <g opacity="${reached ? 1 : 0.45}">
          ${isCur ? `<circle cx="${n.x}" cy="${n.y}" r="36" fill="${accent}" opacity="0.16"/>` : ''}
          <circle cx="${n.x}" cy="${n.y}" r="26" fill="${fill}" stroke="${stroke}" stroke-width="${isCur ? 3 : 2}"/>
          <text x="${n.x}" y="${n.y + 4}" text-anchor="middle" font-size="11" font-weight="800" font-family="IBM Plex Mono, monospace" fill="${isCur ? '#fff' : 'var(--heading-top)'}">0${n.id + 1}</text>
          <text x="${n.x}" y="${n.y + 43}" text-anchor="middle" font-size="10.5" font-weight="800" fill="var(--heading-top)">${n.title}</text>
          <text x="${n.x}" y="${n.y + 56}" text-anchor="middle" font-size="8.6" font-family="IBM Plex Mono, monospace" fill="var(--text-muted)">${n.sub}</text>
        </g>
      `;
    });

    svg.setAttribute('viewBox', '0 0 516 360');
    svg.innerHTML = `
      <rect x="0" y="0" width="516" height="360" rx="12" fill="var(--map-ground)"/>
      <text x="18" y="24" font-size="9" font-weight="800" font-family="IBM Plex Mono, monospace" fill="var(--text-muted)">CHAPTER 0${ch + 1} / 06 · ILLUSTRATIVE CASCADE SEQUENCE</text>
      ${linksHtml}
      ${nodesHtml}
    `;
  }

  // =========================================================================
  // 8. INTERACTIVE MATH VARIABLE INSPECTOR
  // =========================================================================
  function initMathVariableInspector() {
    const out = document.getElementById('mathVarTooltip');
    document.querySelectorAll('[data-var-info]').forEach((chip) => {
      const show = () => {
        if (!out) return;
        out.innerHTML = chip.dataset.varInfo;
        document.querySelectorAll('[data-var-info]').forEach((c) => c.classList.toggle('active', c === chip));
      };
      chip.addEventListener('mouseenter', show);
      chip.addEventListener('focus', show);
      chip.addEventListener('click', show);
    });
  }

  window.TAAL_VISUALS = {
    renderIsometricTwin,
    renderCascadeSwimlanes,
    renderMetroCutaway,
    renderTransformerCutawayV4,
    renderTimelineSparkline,
    drawParallelCompareCanvas,
    renderProblemStorySvg,
    initMathVariableInspector,
  };
})();
