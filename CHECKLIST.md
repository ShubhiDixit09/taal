# TAAL Implementation Checklist & Repository Audit

## Audit Summary (Before vs. After Upgrade)
| Capability | Original State | Current State | Backend Connectivity |
|---|---|---|---|
| Decision-Phase Index (DPI) | Hardcoded UI / toy C++ | Live `R1`, `R2` harmonic, `Ψ`, variance, burstiness, bimodal check | `GET /api/corridors/:id/analysis`, `POST /api/science/diagnostics` |
| Queue & Capacity Model | Hardcoded `8.4 → 0.0 min` | Discrete-minute `Q(t)` + binary-search capacity gain | `backend/taal_math.py`, `backend/simulation.py` |
| Living Digital Twin | 6 static node cards | Time-stepped SVG graph, Play/Pause/Reset/Speed/Scrubber, Node Inspector, conservation check | `POST /api/twin/parallel` |
| Parallel Realities | Single mode toggle | Matched-seed Baseline vs. TAAL incl. p95 wait & **voluntary delay** honesty + export | `POST /api/twin/parallel` |
| What-If Scenario Lab | 2 sliders | 8 presets + 6 live sliders + SQLite save/load/delete + 100–200 run Monte Carlo worker | `GET/POST/DELETE /api/scenarios`, `POST /api/mc/start` |
| Scientific Diagnostics | Unbound synthetic `ΔR²=0.84` | Bimodal test, damped/oscillating reflexive solver, lag CI, chronological 70/30 OLS | `POST /api/science/diagnostics` |
| Interventions & Resident Shield | Informational card | Candidate scoring, hard auto-veto, Approve/Execute/Rollback, persistent audit log | `POST /api/interventions/generate`, `POST /api/interventions/:id/decision` |
| Visitor Feedback & Phase Credits | Missing | Mobile `/visitor` page, anti-herding allocation, idempotent earn/swap-back/redeem ledger | `POST /api/visitor/*`, `GET /api/credits/ledger`, SSE `/api/stream` |
| ESP32 Sensor Ingestion | C++ spec only | Device registry, duplicate `packet_id` guard, simulator button | `POST /api/sensors/ingest`, `POST /api/sensors/simulate-tick` |
| Custom Place & CSV/JSON Upload | Missing | Full CRUD + drag-drop upload + DPDP PII scrubber + Laplace DP `ε=0.5` | `POST /api/corridors`, `POST /api/ingest/upload` |
| Accessibility & Localization | Static dark-blue page | Dharti civic portal, 4 themes, `A-/A/A+`, EN/HI/PA Nikki-style voice assistant | `web/styles.css`, `web/assistant.js` |

## Real vs. Simulated Integrations
- **Real (local working)**: SQLite persistence, REST + SSE API, Kuramoto/queue/thermal/OLS/reflexive/Monte Carlo math, PII scrubber + Laplace DP, idempotent visitor sessions & demo credit ledger, sensor packet dedup, CSV/JSON upload.
- **Simulated (clearly labeled)**: Corridor demand baselines, Red Fort→feeder lag hypotheses, e-rickshaw battery swap hubs, ESP32 sensor simulator ticks, Phase Credits redemption (demo points, NOT real money), WhatsApp/IVR channel placeholder.
- **Pending field work (Days 1–30)**: Authorized DMRC/SLDC/DISCOM feeds, physical ESP32 deployment, 150+30 visitor surveys & interviews, patent prior-art search.
