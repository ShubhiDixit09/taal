# TAAL | ताल

**Turning Delhi's unison into polyrhythm.**

A community-first decision-support platform for coordinating the timing of urban crowds, public transport and local energy demand.

> A city does not always struggle because too many people are moving. Sometimes, it struggles because everyone moves at the same time. TAAL asks whether changing *when* people move can make the same infrastructure work better.

**Team ShriHarivansh · Delhi Technological University (DTU)**  
Seva First Innovation Challenge 2026 · Local Community-Level Innovation  
Proposed pilot: Chandni Chowk and Red Fort heritage corridor, Old Delhi

[Live prototype](https://taal-uznh.onrender.com/) · [Visitor Pass](https://taal-uznh.onrender.com/visitor) · [Watch the Hindi demo](https://youtu.be/AvT05BO6oPg)

---

## Explore TAAL

| Resource | What you will find |
| :--- | :--- |
| [**Live operator dashboard**](https://taal-uznh.onrender.com/) | Interactive digital twin, analytics, interventions and scenario experiments |
| [**Mobile Visitor Pass**](https://taal-uznh.onrender.com/visitor) | Try a staggered exit recommendation, Phase Credits and swap-back |
| [**Prototype walkthrough on YouTube**](https://youtu.be/AvT05BO6oPg) | A 4-minute-46-second Hindi presentation of the problem, science and working prototype |
| [**Problem evidence & research gallery**](https://drive.google.com/drive/folders/1bR1C2LlpCtMnvl53bjZH0i8wfN_oqA08?usp=sharing) | Secondary research, public evidence, photographs and supporting context |
| [**Engineering architecture & conceptual model**](https://drive.google.com/file/d/1UZlnDjphnNYWVYWhoXUaWeUSwcpWqDDp/view?usp=sharing) | Visual explanation of TAAL's design and proposed system |
| [**Implementation audit**](CHECKLIST.md) | Feature-by-feature comparison, backend connectivity and integration status |

[![Watch the TAAL prototype demo](https://i.ytimg.com/vi/AvT05BO6oPg/hqdefault.jpg)](https://youtu.be/AvT05BO6oPg)

**Project status:** Working research prototype (TRL 2–3, targeting TRL 4). The software is functional with synthetic and uploaded aggregate data. Field calibration and authorized live integrations are planned, not completed.

[Problem](#1-the-problem-we-identified) · [Our approach](#2-what-taal-does-differently) · [Architecture](#3-system-architecture) · [Features](#4-inside-the-working-prototype) · [Science](#5-the-science-behind-taal) · [Local setup](#6-run-it-locally) · [Validation](#8-verification-and-validation)

## 1. The problem we identified

Imagine an evening at the Red Fort. A show ends and thousands of visitors decide to leave together. The gate becomes crowded, nearby Metro stations experience a surge, and e-rickshaw demand rises. Later, concentrated battery charging may place additional pressure on the local electricity network.

These systems are usually considered separately, even though the same burst of human decisions can affect all of them.

```mermaid
flowchart TD
    A["Monument exit: Visitors leave together"] --> B["Metro congestion: Queues and platform pressure"]
    B --> C["E-rickshaw demand: Last-mile travel rush"]
    C --> D["Charging demand: Concentrated battery charging"]
    D --> E["Electricity infrastructure: Additional feeder and transformer load"]
    classDef start fill:#0c4a6e,stroke:#075985,color:#ffffff
    classDef transport fill:#eff6ff,stroke:#60a5fa,color:#172554
    classDef energy fill:#fff7ed,stroke:#f59e0b,color:#7c2d12
    class A start
    class B,C transport
    class D,E energy
```

| Monument exit | Metro congestion | E-rickshaw demand | Charging demand | Electricity infrastructure |
| :---: | :---: | :---: | :---: | :---: |
| <img src="web/images/flow-monument-exit.png" width="130" alt="Monument exit"> | <img src="web/images/flow-metro-congestion.png" width="130" alt="Metro congestion"> | <img src="web/images/flow-erickshaw-demand.png" width="130" alt="E-rickshaw demand"> | <img src="web/images/flow-charging-demand.png" width="130" alt="Charging demand"> | <img src="web/images/flow-electricity-infra.png" width="130" alt="Electricity infrastructure"> |

*Illustrative problem sequence; the transport-to-grid relationship is a research hypothesis to be tested with field data, not a proven causal chain.*

### Who is affected?

- **Residents and local traders:** congested lanes, noise and possible spillover into residential neighbourhoods.
- **Daily commuters and visitors:** unpredictable queues, uncomfortable waits and crowded transport.
- **E-rickshaw drivers:** uneven demand, waiting time and recurring charging bottlenecks.
- **Transport and electricity operators:** demand peaks that may be easier to manage with earlier, coordinated information.

Our starting point is an illustrative **6,000-visitor scenario**, not a measured attendance count. Instead of assuming more gates, trains or transformers are always the first answer, we investigate the timing of existing demand.

## 2. What TAAL does differently

TAAL measures synchronization, forecasts how a demand pulse might travel through connected systems, and evaluates voluntary ways to redistribute it.

Think of *unison* as everyone acting on the same beat. *Polyrhythm* means several smaller groups moving on different beats, with the same total number of people.

```mermaid
flowchart LR
    A["Same visitors: Same infrastructure"] --> B["Unison: Concentrated exits"]
    A --> C["Polyrhythm: Staggered exits"]
    B --> D["Demand peaks and queues"]
    C --> E["Distributed demand"]
    D --> F["Compare outcomes"]
    E --> F
    classDef baseline fill:#fff1f2,stroke:#fb7185,color:#881337
    classDef taal fill:#ecfdf5,stroke:#34d399,color:#064e3b
    class B,D baseline
    class C,E taal
```

| Design choice | Why it matters |
| :--- | :--- |
| **Measure timing, not just volume** | Two crowds of equal size can create very different levels of stress. |
| **Connect mobility and energy** | A transport surge may have delayed effects on charging demand and local feeders. |
| **Compare fair counterfactuals** | Baseline and TAAL scenarios share the same external demand, infrastructure and random seed. |
| **Account for behavioural feedback** | Recommending one alternative to everyone can create a new bottleneck. |
| **Protect residents first** | Unsafe diversions and excessive concentration can be rejected by the backend, not merely flagged on screen. |
| **Keep participation voluntary** | Visitors can accept, decline or reverse a recommendation; voluntarily delayed time is counted in evaluations. |

TAAL is a decision-support tool, not a replacement for civic authorities or emergency crowd-management systems.

## 3. System architecture

The prototype connects a browser-based interface to a Python simulation and analytics engine, a REST API, Server-Sent Events (SSE) and SQLite. It does not require a paid AI service or external API key to run its core workflows.

```mermaid
flowchart TD
    A["Aggregate CSV / JSON uploads"] --> C["Data ingestion: Validation and PII field removal"]
    B["API and simulated edge counters"] --> C
    C --> D["SQLite: Corridors and event records"]
    D --> E["Analytics engine: DPI, queues, cascade and thermal models"]
    E --> F["Digital twin: Baseline vs. TAAL"]
    F --> G["Candidate interventions"]
    G --> H{"Resident Shield and anti-herding checks"}
    H -->|Rejected| I["Persist reason and audit"]
    H -->|Eligible| J["Operator decision"]
    J --> O
    V["Visitor request"] --> K["Visitor Pass: Voluntary recommendations"]
    K --> L["Accept, decline or swap back"]
    L --> M["SQLite sessions and credit ledger"]
    M --> N["SSE updates and twin feedback"]
    N --> F
    I --> O["Operator dashboard"]
    F --> O
    N --> O
    classDef data fill:#eff6ff,stroke:#60a5fa,color:#172554
    classDef engine fill:#f0fdfa,stroke:#14b8a6,color:#134e4a
    classDef guard fill:#fffbeb,stroke:#f59e0b,color:#78350f
    class C,D,M data
    class E,F,N engine
    class H,I guard
```

This is a logical overview of the decision-support workflow. Operator actions and visitor sessions are separate prototype API operations; they do not send commands to real public infrastructure.

### Technology stack

| Layer | Implementation |
| :--- | :--- |
| Frontend | HTML, CSS, vanilla JavaScript, custom SVG and Canvas visualizations |
| Backend | Python 3.10+ standard library, threaded HTTP server and REST endpoints |
| Simulation | Discrete-minute digital twin, circular statistics, queue models and Monte Carlo |
| Storage | SQLite for events, scenarios, interventions, audit logs and credit transactions |
| Live updates | SSE and asynchronous Monte Carlo workers |
| Deployment | Render, configured through [`render.yaml`](render.yaml) |
| Optional reference engine | C++20, separate from the Python web application |

## 4. Inside the working prototype

| Module | What you can actually do |
| :--- | :--- |
| **Overview and guided journey** | Explore the animated unison-to-polyrhythm transition and follow a guided narrative through the platform. |
| **The Problem** | Follow the scroll-driven Red Fort cascade and the five-stage visual evidence flow. |
| **DPI Observatory** | Inspect phase alignment, bimodal cancellation, burstiness and changing queue trajectories. |
| **Corridor Digital Twin** | Play, pause, scrub and inspect nodes in a time-stepped transport-to-energy simulation. |
| **Parallel Realities** | Compare baseline and TAAL on a matched seed. Inspect queue, waiting-time, energy and conservation metrics. |
| **Cascade Lag Map** | Explore delayed demand propagation and the potential early-warning window. |
| **Intervention Engine & Resident Shield** | Generate and score alternatives, inspect seven-step evaluation traces, approve eligible candidates or roll back recorded decisions. |
| **What-If Scenario Lab** | Change crowd size, timing, compliance and infrastructure parameters; save scenarios and run 100–200 seeded Monte Carlo trials. |
| **Transit & Energy Systems** | Explore Metro Yellow/Violet Line alternatives, transformer thermal behavior and modeled battery-swap hubs. |
| **Mobile Visitor Pass** | Get a diversified recommendation, accept or decline it, earn demo credits, redeem them or invoke swap-back. |
| **Places & Cool Corridors** | Explore alternate heritage experiences, shade-aware routes and illustrative local merchant incentives. |
| **Scientific Validation** | Compare volume-only vs. volume-plus-DPI predictions, inspect lag and convergence diagnostics, and export reports. |
| **Data Studio** | Create custom corridors, preview CSV/JSON uploads, inspect privacy flags, commit data and simulate ESP32 counter packets. |
| **Accessibility** | Four themes, adjustable font sizes and English/Hindi/Punjabi voice-assisted TAAL Sahayak. |

### Parallel Realities: measuring the trade-off

```mermaid
flowchart TD
    A["Identical demand, capacity, weather and seed"] --> B["Baseline: Natural exit timing"]
    A --> C["TAAL: Voluntary exit waves"]
    B --> D["Simulate queues,: transport and energy"]
    C --> E["Simulate queues,: transport and energy"]
    D --> F["Compare matched metrics"]
    E --> F
    F --> G["Waiting + delay, queue, p95 and feeder load"]
    G --> H["Conservation check: Export comparison JSON"]
    classDef input fill:#eff6ff,stroke:#60a5fa,color:#172554
    classDef result fill:#ecfdf5,stroke:#34d399,color:#064e3b
    class A input
    class F,G,H result
```

A reduction in forced queues is not automatically a successful result. If the extra voluntary waiting outweighs the benefit, the comparison reports that trade-off instead of hiding it. Seed `42` is the default for reproducible demonstrations.

### Resident Shield: a safeguard, not an afterthought

A proposal that appears efficient for visitors may be unacceptable for the neighbourhood. The backend evaluates candidates, including staggered exits, conservative alternatives and a deliberately aggressive residential-alley diversion.

```mermaid
flowchart TD
    A["Generate and simulate candidates"] --> B{"Protected lane or: spillover violation?"}
    B -->|Yes| X["Hard veto"]
    B -->|No| C{"Excessive herding?: HHI greater than 0.38"}
    C -->|Yes| X
    C -->|No| D["Review forecast, thermal warnings: and visitor inconvenience"]
    D --> E["Rank eligible candidates"]
    X --> F["Record failed rules"]
    E --> G["Operator review"]
    G -->|Approve or reject| H["Persist decision and audit"]
    G -->|Rollback| H
    F --> H
    classDef reject fill:#fff1f2,stroke:#fb7185,color:#881337
    classDef accept fill:#ecfdf5,stroke:#34d399,color:#064e3b
    class X,F reject
    class D,E accept
```

The decision API blocks approval or execution of auto-rejected interventions. The HHI threshold and corridor limits are prototype parameters, not field-certified safety thresholds. Modeled feeder overloads are surfaced as warnings. The audit trail records the decision and its reason.

### Visitor feedback closes the loop

```mermaid
sequenceDiagram
    participant V as Visitor
    participant P as Visitor Pass
    participant B as Backend
    participant O as Operator dashboard
    V->>P: Request an exit recommendation
    P->>B: Create session
    B-->>P: Diversified option and demo credits
    V->>P: Accept or keep original
    P->>B: Record choice
    B-->>O: SSE update
    opt Accepted visitor chooses swap-back
        V->>P: Reverse acceptance
        P->>B: Update session and reverse credits
        B-->>O: Updated feedback
    end
```

The twin reads accepted visitor sessions as modeled participation (one demo acceptance represents 150 visitors at pilot scale). Phase Credits are demonstration points, not money or real rewards. The allocation and idempotent ledger work in the prototype; real merchant participation would require separate agreements.

## 5. The science behind TAAL

### Decision-Phase Index (DPI)

TAAL adapts the Kuramoto order parameter to estimate how aligned decision timestamps are within an observation period.

For timestamp $t_j$, observation period $P$ and aggregate count weight $w_j$:

$$
\theta_j = 2\pi\frac{t_j\bmod P}{P}
$$

$$
R_k=\left|\frac{\sum_j w_j e^{ik\theta_j}}{\sum_j w_j}\right|,\qquad k\in\{1,2\}
$$

- **R1 near 1:** decisions are tightly aligned in phase.
- **R1 near 0:** the first harmonic suggests dispersed or cancelling phases. It alone does not prove the absence of congestion.
- **R2:** helps identify two opposing clusters that can cancel out in R1.
- Mean phase, circular variance, peak-to-capacity ratio and burstiness provide additional context.

The **How Math Works** playground makes these concepts interactive instead of treating them as black-box scores.

### From arrival pulses to infrastructure stress

The queue model updates demand minute by minute:

$$
Q_{t+1}=\max(0,\ Q_t+A_t-C_t)
$$

Here $Q_t$ is the existing queue, $A_t$ is arrivals and $C_t$ is modeled service capacity. The simulation couples demand profiles with transport alternatives, delayed charging and an engineering-inspired transformer thermal model.

| Method | Purpose |
| :--- | :--- |
| Circular statistics and harmonic DPI | Detect synchronized and bimodal demand |
| Queue simulation and effective-capacity search | Quantify queues and capacity-equivalent benefit |
| Cross-correlation lag analysis | Estimate the timing of related demand pulses, with resampling-based uncertainty |
| Damped reflexive forecasting | Model the risk that guidance itself changes demand; detect oscillation and use a bounded fallback |
| HHI and normalized entropy | Measure concentration and recommendation diversity |
| IEEE C57.91-inspired thermal model | Explore ambient-temperature derating and modeled transformer stress |
| Seeded Monte Carlo | Report p10/p50/p90 outcome bands instead of relying on one lucky scenario |

### Testing the central hypothesis

Does adding timing information improve stress prediction beyond visitor volume alone?

```mermaid
flowchart TD
    A["Chronological observation series"] --> B["First 70%: training"]
    A --> C["Last 30%: held-out test"]
    B --> D["Model A: Volume only"]
    B --> E["Model B: Volume + DPI"]
    D --> F["Predict held-out stress"]
    E --> F
    C --> G["Compare against observed stress"]
    F --> G
    G --> H["RMSE, MAE, R-squared: and actual vs. predicted plots"]
```

The prototype performs an out-of-sample ordinary least-squares comparison, without shuffling the time series. Synthetic experiments verify the method's implementation; they do not establish the hypothesis in Old Delhi. Cross-correlation is not proof of causation.

## 6. Run it locally

**Requirements:** Python 3.10 or newer and a modern web browser. No pip packages are required for the Python web application.

```bash
git clone https://github.com/ShubhiDixit09/taal.git
cd taal
python backend/server.py
```

Windows PowerShell alternative:

```powershell
.\start.ps1
```

| Local URL | Purpose |
| :--- | :--- |
| [http://127.0.0.1:8000/](http://127.0.0.1:8000/) | Operator dashboard |
| [http://127.0.0.1:8000/visitor](http://127.0.0.1:8000/visitor) | Mobile Visitor Pass |
| [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health) | Health check |
| [http://127.0.0.1:8000/api/stream](http://127.0.0.1:8000/api/stream) | SSE event stream |

The core works locally without internet access; external fonts and linked resources may need a connection. The server reads `TAAL_HOST`, `TAAL_PORT` and optional `TAAL_DB_PATH` from the environment. See [`.env.example`](.env.example). SQLite uses `data/taal.db` by default.

The optional C++20 reference engine can be compiled with [`build.ps1`](build.ps1) using GCC 11+ with PowerShell; it is not required for the web demo.

### Try your own data

Upload aggregate event records through **Data Studio**. Start with one of the included synthetic samples:

- [Red Fort exit surge](data/samples/red_fort_surge_sample.csv)
- [Bimodal two-wave demand](data/samples/bimodal_two_wave_sample.csv)

Example input format:

```csv
timestamp,node,event_type,count
20:54,lahore_gate,exit,140
20:56,lahore_gate,exit,320
```

The ingestion pipeline strips known personal-information fields, supports optional Laplace noise on aggregate counts, and records ingestion activity. Use only authorized aggregate data. The privacy mechanism is a prototype, not a formal privacy or regulatory certification.

## 7. Repository map

```text
taal/
├── backend/
│   ├── server.py             REST API, SSE and static serving
│   ├── taal_math.py          Statistical, queue and thermal models
│   ├── simulation.py         Digital twin, forecasting and interventions
│   ├── db.py                 Corridor data and ingestion
│   └── store.py              Scenarios, decisions, sessions and ledger
├── web/
│   ├── index.html            Operator portal
│   ├── visitor.html          Mobile visitor experience
│   ├── app.js                Analytics and data studio
│   ├── twin.js               Simulations and jury walkthrough
│   ├── journey.js            Guided interactive storytelling
│   ├── visuals.js            Visual storytelling and schematics
│   ├── assistant.js          TAAL Sahayak
│   ├── motion.js             Motion utilities
│   ├── styles.css            Interface styling
│   └── tokens.css            Theme design tokens
├── data/samples/             Synthetic upload examples
├── src/ and include/         Optional C++20 reference engine
├── tests/                    Automated verification
├── render.yaml               Render deployment configuration
├── start.ps1                 Local launcher
└── CHECKLIST.md              Feature and integration audit
```

### Key backend endpoints

| API | Purpose |
| :--- | :--- |
| `GET /api/corridors` | List built-in and custom corridors |
| `GET /api/corridors/{id}/analysis` | Retrieve corridor analytics |
| `POST /api/ingest/upload` | Import CSV/JSON data |
| `POST /api/sensors/ingest` | Accept aggregate counter packets |
| `POST /api/twin/parallel` | Run matched baseline and TAAL simulations |
| `POST /api/science/diagnostics` | Run advanced scientific diagnostics |
| `POST /api/mc/start` | Start background Monte Carlo trials |
| `GET /api/mc/{id}` | Retrieve Monte Carlo job status and results |
| `POST /api/interventions/generate` | Generate and evaluate candidates |
| `POST /api/interventions/{id}/decision` | Record operator decisions |
| `POST /api/visitor/session`, `/api/visitor/respond`, `/api/visitor/redeem` | Visitor recommendation and credit workflow |
| `GET /api/stream` | Real-time event updates |
| `GET /api/corridors/{id}/report` | Export reproducible comparison report |

## 8. Verification and validation

Run the backend suite:

```bash
python -m unittest discover -s tests -p "test_backend_suite.py" -v
```

**Latest README audit: 14/14 automated backend tests passed.** Tests cover:

- DPI edge cases and bimodal cancellation.
- Deterministic replay, mass conservation and honest reporting of herding failure.
- Reflexive convergence, oscillation fallback and cascade lag recovery.
- Chronological OLS evaluation and held-out predictions.
- Resident Shield veto enforcement and persisted evaluation steps.
- Visitor credit idempotency and swap-back reversal.
- Sensor deduplication, PII scrubbing, scenario persistence and Monte Carlo percentiles.

Testing uses an isolated temporary SQLite database. No production records are required.

### What is working today, and what is next?

| Implemented and demonstrable | Simulated or still to validate |
| :--- | :--- |
| REST API, SSE, SQLite and data processing | Actual event-release demand and travel patterns |
| Mathematical models and reproducible twin | Real-world cascade timing and impact on the electricity grid |
| Intervention generation, vetoes and audit logs | Calibrated, authority-approved live policies |
| Functional visitor sessions and demo ledger | Merchant partnerships, real incentives and public adoption |
| CSV/JSON imports and sensor packet processing | Physical ESP32 deployment and authorized transport/utility feeds |

Our research to date relies on publicly available news, photographs and secondary data. The next phase is on-ground observation, permission-based aggregate measurements, stakeholder conversations, calibration and a small supervised pilot. The system would also need authentication, operational security and deployment hardening before public-sector production use.

## 9. Follow the demo

Open the [live prototype](https://taal-uznh.onrender.com/) and follow the guided journey, or choose **6-Act Jury Demo**.

1. **The Problem:** see the original five-stage cascade.
2. **The Cascade:** inspect when downstream demand may arrive.
3. **The Discovery:** explore DPI and the bimodal counterexample.
4. **The Intervention:** generate candidates and see the residential diversion veto.
5. **The Difference:** compare matched baseline and TAAL scenarios, including voluntary delay.
6. **Evidence & Community:** inspect scientific diagnostics and open the Visitor Pass in a second tab or on a phone to observe feedback.

You can also watch the complete [Hindi prototype walkthrough](https://youtu.be/AvT05BO6oPg).

---

## The bigger idea

TAAL is our attempt to make infrastructure coordination more human. We want to explore how visitors can make small, voluntary choices that ease collective pressure without passing the cost on to the people who live and work in the area.

**Built by Team ShriHarivansh at Delhi Technological University**  
*Seva First Innovation Challenge 2026 | Local Community-Level Innovation*
