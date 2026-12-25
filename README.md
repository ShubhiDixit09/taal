# TAAL ताल — Turning Delhi's Unison into Polyrhythm

> **Live Prototype:** [https://taal-uznh.onrender.com/](https://taal-uznh.onrender.com/) · **Mobile Visitor Pass:** [https://taal-uznh.onrender.com/visitor](https://taal-uznh.onrender.com/visitor) · **Demo Video:** [https://youtu.be/AvT05BO6oPg](https://youtu.be/AvT05BO6oPg)  
> **Delhi Technological University (DTU)** · Team ShriHarivansh  
> **Seva First Innovation Challenge 2026** · Theme: *Local Community-Level Innovation*  
> **Pilot Corridor:** Chandni Chowk – Red Fort Heritage Corridor, Old Delhi  
> **Status:** Working research prototype (`TRL 2–3 → target TRL 4`). Real field counts & authorized DMRC/DISCOM feeds remain pending for Days 1–30.

---

## Core Hypothesis
Urban infrastructure stress is driven not just by **how many** visitors arrive, but by **how tightly synchronized** their decisions are in time. TAAL measures phase coherence (`DPI`), forecasts cascading transport-to-energy stress, tests voluntary interventions in a digital twin, enforces hard **Resident Shield** guardrails, and closes the loop with a mobile visitor interface.

---

## Quick Start (100% Local & Offline-Capable)

Requirements: **Python 3.10+** (zero pip packages needed — stdlib + SQLite!).

```powershell
# Start full-stack server (Operator Portal + Mobile Visitor + REST + SSE)
.\start.ps1
# or:
python backend/server.py
```

- **Operator Portal:** `http://127.0.0.1:8000/`
- **Mobile Visitor Pass:** `http://127.0.0.1:8000/visitor`
- **Live SSE Stream:** `http://127.0.0.1:8000/api/stream`
- **Health Check:** `http://127.0.0.1:8000/api/health`

*(Optional C++20 reference engine: run `.\build.ps1` with MSYS2 GCC 11+ / Clang / MSVC.)*

---

## Running Automated Tests

```powershell
python -m unittest tests/test_backend_suite.py -v
```

Latest verified run: **14/14 tests passed**, covering Kuramoto `R1`/`R2`, bimodal cancellation warning, empty windows, deterministic replay, conservation error check, honest herding failure detection, reflexive fixed-point convergence + oscillation fallback, cross-correlation lag recovery, chronological 70/30 OLS with test scatter points, Resident Shield auto-veto & persisted 7-step trace rollback, idempotent visitor credits & swap-back reversal, sensor packet deduplication, PII scrubbing, scenario persistence, and Monte Carlo percentiles.

---

## End-to-End Architecture

```
DATA INGESTION (CSV / JSON / API / Simulated ESP32)
  → DPDP PII Scrubber & Optional Laplace DP (ε = 0.5)
  → Kuramoto DPI (R1, R2 harmonic, Ψ, variance, burstiness)
  → Living Digital Twin & Parallel Realities (Baseline vs. TAAL, matched seed)
  → Candidate Intervention Engine & Resident Shield Hard Auto-Veto
  → Mobile Visitor Pass (/visitor) — Anti-Herding Lottery & Demo Credit Ledger
  → Real-Time SSE Broadcast → Operator Dashboard & Decision Audit Trail
  → Exportable JSON Comparison Reports
```

### Key Modules
- `backend/taal_math.py` — Kuramoto `R(t)`, queue `Q(t)`, binary-search effective capacity, IEEE C57.91 transformer derating, HHI/entropy, OLS, DPDP PII scrubber + Laplace noise.
- `backend/simulation.py` — Time-stepped conservation-verified Digital Twin, Parallel Realities (honestly counting voluntary exit delay), bimodal DPI diagnostics, damped Reflexive Forecast solver, cross-correlation cascade lag with bootstrap CI, time-aware 70/30 OLS, Monte Carlo batch runner, and Intervention Engine.
- `backend/db.py` & `backend/store.py` — Persistent SQLite storage (`data/taal.db`) for corridors, events, scenarios, interventions, visitor sessions, idempotent demo credit ledger, sensor devices/packets, and audit logs.
- `backend/server.py` — REST API, SSE real-time stream, background Monte Carlo threads, CSV/JSON upload, and static asset serving.
- `web/` — Dharti-inspired civic portal (`Inter` + `Noto Sans Devanagari` + `Noto Sans Gurmukhi` + `JetBrains Mono`), 4 accessible themes, `A-/A/A+` font scaling, 8 core pages + separated `The Problem` (with 5-stage visual photo flowchart) and `How Math Works` (interactive DPI/HHI playgrounds), mobile `/visitor` page, and offline EN/HI/PA voice-assisted **TAAL Sahayak**.
- `data/samples/` — Ready-to-upload synthetic CSV samples (`red_fort_surge_sample.csv`, `bimodal_two_wave_sample.csv`).

---

## 6-Act Jury Demonstration Guide
1. Open **`https://taal-uznh.onrender.com/`** (or `http://127.0.0.1:8000/` locally) and click **`▶ 6-Act Jury Demo`**.
2. **Act 1 — The Problem:** 6,000-visitor exit surge & 5-stage cascade flowchart.
3. **Act 2 — Consequences & DPI:** Unison `R₁` spike + toggle **Bimodal Cancellation (`R₁ vs R₂`)**.
4. **Act 3 — Intervention Intelligence:** live `POST /api/interventions/generate`, Resident Shield auto-veto & persisted 7-step trace.
5. **Act 4 — Transformation:** matched Parallel Realities (Seed 42), honest stacked forced-vs-voluntary waiting trade-off, live mass conservation.
6. **Act 5 — Research Evidence:** 70/30 out-of-sample OLS scatter, reflexive convergence SVG, synthetic-data disclosure.
7. **Act 6 — Human Feedback Loop:** simulated ESP32 edge-counter tick + QR/HTTPS modal for live `/visitor` SSE acceptance & swap-back reversal.

---

## Reproducibility
- Set any integer seed in the What-If Scenario Lab (`seed = 42` default) and save scenarios directly to SQLite.
- Export matched comparison JSON via **Export Comparison JSON** on `Corridor Twin` or `GET /api/corridors/<id>/report`.
- Environment configuration template: see [`.env.example`](.env.example).

---

## Real vs. Simulated Disclosure
- **Real working engineering:** backend API, SQLite persistence, SSE real-time loop, math/simulation engine, PII scrubbing, idempotent credit ledger, sensor deduplication, CSV/JSON upload, automated tests.
- **Simulated / illustrative (not live field data):** exogenous arrival profiles, assumed cascade lag timings, battery-swap depots, ESP32 simulator packets, demo Phase Credits (not real money), and WhatsApp/IVR channel interface.
- See [`CHECKLIST.md`](CHECKLIST.md) for the complete audit and feature-to-backend connectivity matrix.
