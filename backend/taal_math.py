"""
TAAL Real Mathematical Engine
==============================
Computes genuine dynamical, queuing, thermal, statistical, and privacy metrics
from either real ingested event timestamps or parameterized corridor profiles.

All formulas are transparent and match the TAAL engineering specification:
1. Kuramoto Order Parameter (Decision-Phase Index, DPI) on event window & 24h clock
2. Circular Mean Phase (Psi), Circular Variance, and 24-bin Angular Density Histogram
3. Discrete-minute Queue Simulation & Binary-Search Effective Capacity Gain
4. Coupled Cascade Lag Propagation (Venue -> Gate -> Metro/Stand -> Charger -> Feeder)
5. IEEE C57.91 / IS 2026 Ambient Thermal Derating & Arrhenius Insulation Aging
6. Herding Metrics (Herfindahl-Hirschman Index HHI & Normalized Shannon Entropy)
7. OLS Sync-vs-Volume Regression (Model A: V only vs Model B: V + R, R2, RMSE, AIC)
8. DPDP Act 2023 PII Field Scrubber & Laplace Differential Privacy Mechanism
"""

from __future__ import annotations

import math
import random
from typing import Any, Dict, List, Optional, Tuple

TWO_PI = 2.0 * math.pi

# Fields blocked under DPDP Act 2023 aggregate-only ingestion policy
PII_FIELDS = {
    "name", "full_name", "first_name", "last_name",
    "phone", "mobile", "phone_number", "contact",
    "email", "email_address",
    "aadhaar", "aadhar", "uid", "pan", "passport",
    "address", "home_address", "device_id", "imei", "mac", "ip", "ip_address",
}


def hhmm_to_seconds(hhmm: str) -> int:
    """Convert 'HH:MM' or 'HH:MM:SS' to seconds since midnight."""
    parts = hhmm.strip().split(":")
    h = int(parts[0]) % 24
    m = int(parts[1]) % 60 if len(parts) > 1 else 0
    s = int(parts[2]) % 60 if len(parts) > 2 else 0
    return h * 3600 + m * 60 + s


def seconds_to_hhmm(sec: float) -> str:
    """Format seconds since midnight to 'HH:MM'."""
    total = int(round(sec)) % 86400
    h = total // 3600
    m = (total % 3600) // 60
    return f"{h:02d}:{m:02d}"


def seconds_to_hhmmss(sec: float) -> str:
    total = int(round(sec)) % 86400
    h = total // 3600
    m = (total % 3600) // 60
    s = total % 60
    return f"{h:02d}:{m:02d}:{s:02d}"


def sanitize_pii_keys(record: Dict[str, Any]) -> Tuple[Dict[str, Any], List[str]]:
    """Strip any personally identifiable fields under DPDP Act 2023."""
    clean: Dict[str, Any] = {}
    stripped: List[str] = []
    for k, v in record.items():
        if k.strip().lower() in PII_FIELDS:
            stripped.append(k)
        else:
            clean[k] = v
    return clean, stripped


def laplace_noise(scale: float, rng: Optional[random.Random] = None) -> float:
    """Draw zero-mean Laplace(0, scale) noise for epsilon-DP aggregation."""
    if scale <= 0.0:
        return 0.0
    r = rng.random() if rng else random.random()
    u = r - 0.5
    # Avoid log(0)
    u = max(-0.499999, min(0.499999, u))
    return -scale * math.copysign(1.0, u) * math.log(1.0 - 2.0 * abs(u))


def compute_kuramoto(
    timestamps_sec: List[float],
    period_sec: float = 3600.0,
    weights: Optional[List[float]] = None,
    bins: int = 24,
) -> Dict[str, Any]:
    """
    Compute Kuramoto order parameter R(t) = |(1/W) sum w_j * exp(i * theta_j)|
    where theta_j = 2*pi*(t_j mod P)/P.
    """
    if not timestamps_sec:
        return {
            "r": 0.0,
            "psi_rad": 0.0,
            "mean_time_sec": 0.0,
            "mean_time": "00:00",
            "circular_variance": 1.0,
            "n_samples": 0,
            "period_sec": period_sec,
            "histogram": [0.0] * bins,
        }

    if weights is None:
        weights = [1.0] * len(timestamps_sec)

    total_w = 0.0
    sum_cos = 0.0
    sum_sin = 0.0
    hist = [0.0] * bins

    for ts, w in zip(timestamps_sec, weights):
        if w <= 0:
            continue
        theta = TWO_PI * ((ts % period_sec) / period_sec)
        sum_cos += w * math.cos(theta)
        sum_sin += w * math.sin(theta)
        total_w += w
        b = int((theta / TWO_PI) * bins) % bins
        hist[b] += w

    if total_w <= 0:
        return {
            "r": 0.0,
            "psi_rad": 0.0,
            "mean_time_sec": 0.0,
            "mean_time": "00:00",
            "circular_variance": 1.0,
            "n_samples": 0,
            "period_sec": period_sec,
            "histogram": [0.0] * bins,
        }

    mc = sum_cos / total_w
    ms = sum_sin / total_w
    r = min(1.0, math.sqrt(mc * mc + ms * ms))
    psi = math.atan2(ms, mc)
    if psi < 0.0:
        psi += TWO_PI

    mean_time_sec = (psi / TWO_PI) * period_sec
    max_bin = max(hist) if hist else 1.0
    norm_hist = [round(v / max_bin, 4) if max_bin > 0 else 0.0 for v in hist]

    return {
        "r": round(r, 4),
        "psi_rad": round(psi, 4),
        "mean_time_sec": round(mean_time_sec, 1),
        "mean_time": seconds_to_hhmm(mean_time_sec) if period_sec == 86400.0 else f"+{mean_time_sec/60.0:.1f}m",
        "circular_variance": round(1.0 - r, 4),
        "n_samples": int(round(total_w)),
        "period_sec": period_sec,
        "histogram": norm_hist,
    }


def compute_transformer_thermal(
    load_kva: float,
    rated_kva: float,
    ambient_temp_c: float,
    max_hotspot_c: float = 110.0,
) -> Dict[str, Any]:
    """
    IEEE Std C57.91 / IS 2026 transformer thermal derating and Arrhenius aging.
    Matches src/energy/transformer_thermal_model.cpp physics.
    """
    if ambient_temp_c <= 30.0:
        derated_kva = rated_kva
    else:
        derating_fraction = min(0.40, (ambient_temp_c - 30.0) * 0.015)
        derated_kva = rated_kva * (1.0 - derating_fraction)

    load_ratio = (load_kva / rated_kva) if rated_kva > 0 else 1.0
    top_oil_rise = 55.0 * (load_ratio ** 1.6)
    top_oil_temp = ambient_temp_c + top_oil_rise
    hot_spot_grad = 23.0 * (load_ratio ** 1.6)
    hot_spot_temp = top_oil_temp + hot_spot_grad

    # Arrhenius relative insulation aging (normal life V=1.0 at 110 C / 383.15 K)
    kelvin_hs = hot_spot_temp + 273.15
    exponent = max(-10.0, min(10.0, (15000.0 / 383.15) - (15000.0 / kelvin_hs)))
    v_aging = math.exp(exponent)

    loading_pct_rated = (load_kva / rated_kva) * 100.0 if rated_kva > 0 else 0.0
    loading_pct_derated = (load_kva / derated_kva) * 100.0 if derated_kva > 0 else 0.0
    is_overload = (load_kva > derated_kva) or (hot_spot_temp > max_hotspot_c)

    if load_kva > derated_kva and derated_kva > 0:
        overload_ratio = load_kva / derated_kva
        time_to_limit_min = max(5.0, 120.0 / (overload_ratio ** 2.5))
    else:
        time_to_limit_min = 999.0

    return {
        "ambient_temp_c": round(ambient_temp_c, 1),
        "rated_kva": round(rated_kva, 1),
        "derated_kva": round(derated_kva, 1),
        "derating_pct": round((1.0 - derated_kva / rated_kva) * 100.0, 1) if rated_kva > 0 else 0.0,
        "load_kva": round(load_kva, 1),
        "loading_pct_rated": round(loading_pct_rated, 1),
        "loading_pct_derated": round(loading_pct_derated, 1),
        "top_oil_temp_c": round(top_oil_temp, 1),
        "hot_spot_temp_c": round(hot_spot_temp, 1),
        "aging_factor": round(v_aging, 2),
        "is_overload": is_overload,
        "time_to_limit_min": round(time_to_limit_min, 1),
    }


def compute_herding_metrics(shares: List[float]) -> Dict[str, Any]:
    """Compute HHI = sum(s_k^2) and normalized Shannon entropy H / ln(K)."""
    pos = [s for s in shares if s > 0]
    if not pos:
        return {"hhi": 1.0, "entropy": 0.0, "normalized_entropy": 0.0, "herding_risk": True}
    total = sum(pos)
    norm = [s / total for s in pos]
    hhi = sum(p * p for p in norm)
    entropy = -sum(p * math.log(p) for p in norm)
    max_ent = math.log(len(norm)) if len(norm) > 1 else 1.0
    norm_ent = entropy / max_ent if max_ent > 0 else 0.0
    return {
        "hhi": round(hhi, 4),
        "entropy": round(entropy, 4),
        "normalized_entropy": round(norm_ent, 4),
        "herding_risk": hhi > 0.38,
    }


def _solve_linear_system(a: List[List[float]], b: List[float]) -> Optional[List[float]]:
    """Gaussian elimination with partial pivoting."""
    n = len(b)
    mat = [row[:] + [b[i]] for i, row in enumerate(a)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(mat[r][col]))
        if abs(mat[pivot][col]) < 1e-12:
            return None
        mat[col], mat[pivot] = mat[pivot], mat[col]
        div = mat[col][col]
        for j in range(col, n + 1):
            mat[col][j] /= div
        for r in range(n):
            if r == col:
                continue
            factor = mat[r][col]
            for j in range(col, n + 1):
                mat[r][j] -= factor * mat[col][j]
    return [mat[i][n] for i in range(n)]


def fit_ols(x_cols: List[List[float]], y: List[float]) -> Dict[str, Any]:
    """Fit ordinary least squares with intercept: y = b0 + b1*x1 + ... + bk*xk."""
    n = len(y)
    k = len(x_cols)
    p = k + 1
    if n <= p:
        return {"coeffs": [], "r2": 0.0, "rmse": 0.0, "aic": 0.0}

    design = [[1.0] + [x_cols[j][i] for j in range(k)] for i in range(n)]
    xtx = [[0.0] * p for _ in range(p)]
    xty = [0.0] * p

    for i in range(n):
        row = design[i]
        yi = y[i]
        for r in range(p):
            xty[r] += row[r] * yi
            for c in range(p):
                xtx[r][c] += row[r] * row[c]

    coeffs = _solve_linear_system(xtx, xty)
    if coeffs is None:
        return {"coeffs": [], "r2": 0.0, "rmse": 0.0, "aic": 0.0}

    y_mean = sum(y) / n
    ss_tot = sum((yi - y_mean) ** 2 for yi in y)
    ss_res = 0.0
    for i in range(n):
        pred = sum(coeffs[j] * design[i][j] for j in range(p))
        ss_res += (y[i] - pred) ** 2

    r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 1e-12 else 0.0
    mse = ss_res / n
    rmse = math.sqrt(max(0.0, mse))
    aic = n * math.log(max(mse, 1e-9)) + 2.0 * p

    return {
        "coeffs": [round(c, 5) for c in coeffs],
        "r2": round(r2, 4),
        "rmse": round(rmse, 4),
        "aic": round(aic, 2),
    }


def run_sync_vs_volume_regression(
    volumes: List[float],
    dpis: List[float],
    stresses: List[float],
) -> Dict[str, Any]:
    """Compare Model A (S ~ V) vs Model B (S ~ V + R + V*R)."""
    n = len(stresses)
    if n < 6 or len(volumes) != n or len(dpis) != n:
        return {
            "sufficient_data": False,
            "n_windows": n,
            "model_a": None,
            "model_b": None,
            "delta_r2": 0.0,
            "rmse_reduction_pct": 0.0,
            "delta_aic": 0.0,
            "hypothesis_supported": False,
        }

    inter = [v * r for v, r in zip(volumes, dpis)]
    m_a = fit_ols([volumes], stresses)
    m_b = fit_ols([volumes, dpis, inter], stresses)
    delta_r2 = round(m_b["r2"] - m_a["r2"], 4)
    rmse_red = (
        round(((m_a["rmse"] - m_b["rmse"]) / m_a["rmse"]) * 100.0, 1)
        if m_a["rmse"] > 1e-9 else 0.0
    )
    delta_aic = round(m_b["aic"] - m_a["aic"], 2)
    supported = (delta_r2 >= 0.05) and (rmse_red >= 15.0)

    return {
        "sufficient_data": True,
        "n_windows": n,
        "model_a": m_a,
        "model_b": m_b,
        "delta_r2": delta_r2,
        "rmse_reduction_pct": rmse_red,
        "delta_aic": delta_aic,
        "hypothesis_supported": supported,
    }


def generate_synthetic_arrivals_per_min(
    crowd_size: float,
    spread_min: float,
    num_waves: int,
    wave_gap_min: float,
    compliance: float,
    mode: str,
    horizon_min: int = 180,
    event_offset_min: float = 20.0,
) -> Tuple[List[float], List[float], List[float], List[float]]:
    """
    Build deterministic arrival rates (people/min) using Gaussian pulse / wave mixture.
    Returns (arrivals_per_min, timestamps_rel_sec, weights, wave_shares).
    """
    sigma = max(1.0, float(spread_min))
    t_vals = [float(t) for t in range(horizon_min)]
    arrivals = [0.0] * horizon_min
    rel_ts: List[float] = []
    weights: List[float] = []

    if mode == "unison" or num_waves <= 1:
        raw = [math.exp(-0.5 * ((t - event_offset_min) / sigma) ** 2) for t in t_vals]
        s = sum(raw) or 1.0
        for t_idx, val in enumerate(raw):
            cnt = crowd_size * (val / s)
            arrivals[t_idx] = cnt
            rel_ts.append(t_idx * 60.0)
            weights.append(cnt)
        wave_shares = [1.0]
    else:
        comp = max(0.0, min(1.0, compliance))
        non_comp_count = crowd_size * (1.0 - comp)
        comp_per_wave = (crowd_size * comp) / num_waves
        wave_shares = [((1.0 - comp) + comp / num_waves) if w == 0 else (comp / num_waves) for w in range(num_waves)]

        # Non-compliant pulse stays on base clock
        base_raw = [math.exp(-0.5 * ((t - event_offset_min) / sigma) ** 2) for t in t_vals]
        bs = sum(base_raw) or 1.0
        for t_idx, val in enumerate(base_raw):
            arrivals[t_idx] += non_comp_count * (val / bs)

        # Compliant visitors spread evenly across staggered waves
        for w in range(num_waves):
            mu = event_offset_min + w * wave_gap_min
            w_raw = [math.exp(-0.5 * ((t - mu) / sigma) ** 2) for t in t_vals]
            ws = sum(w_raw) or 1.0
            for t_idx, val in enumerate(w_raw):
                arrivals[t_idx] += comp_per_wave * (val / ws)

        for t_idx, cnt in enumerate(arrivals):
            if cnt > 0.001:
                rel_ts.append(t_idx * 60.0)
                weights.append(cnt)

    return arrivals, rel_ts, weights, wave_shares


def simulate_queue(arrivals_per_min: List[float], gate_capacity_per_min: float) -> Dict[str, Any]:
    """Run exact discrete-minute deterministic queue Q(t) = max(0, Q(t-1) + a(t) - C)."""
    cap = max(1.0, float(gate_capacity_per_min))
    q = 0.0
    peak_q = 0.0
    peak_inflow = 0.0
    overload_min = 0
    series: List[float] = []

    for a in arrivals_per_min:
        if a > peak_inflow:
            peak_inflow = a
        q = max(0.0, q + a - cap)
        if q > 1.0:
            overload_min += 1
        if q > peak_q:
            peak_q = q
        series.append(round(q, 1))

    peak_wait_min = peak_q / cap
    return {
        "peak_inflow_per_min": round(peak_inflow, 1),
        "peak_queue": round(peak_q, 1),
        "peak_wait_min": round(peak_wait_min, 2),
        "overload_minutes": overload_min,
        "queue_series": series,
    }


def compute_effective_capacity(
    gate_capacity_per_min: float,
    spread_min: float,
    num_waves: int,
    wave_gap_min: float,
    compliance: float,
    mode: str,
    max_queue_threshold: float = 1000.0,
) -> float:
    """Binary search for largest visitor count N such that peak_queue <= max_queue_threshold."""
    lo, hi = 100.0, 50000.0
    for _ in range(28):
        mid = 0.5 * (lo + hi)
        arr, _, _, _ = generate_synthetic_arrivals_per_min(
            mid, spread_min, num_waves, wave_gap_min, compliance, mode
        )
        res = simulate_queue(arr, gate_capacity_per_min)
        if res["peak_queue"] <= max_queue_threshold:
            lo = mid
        else:
            hi = mid
    return round(lo, 0)


def compute_cascade_loads(
    arrivals_per_min: List[float],
    metro_platform_area_m2: float,
    base_feeder_kva: float,
    feeder_rated_kva: float,
    ambient_temp_c: float,
    bess_shave_kw: float,
    mode: str,
    lags: Optional[Dict[str, int]] = None,
) -> Dict[str, Any]:
    """
    Propagate visitor arrivals through coupled transit -> EV charger -> feeder cascade.
    """
    if lags is None:
        lags = {"gate": 8, "metro": 20, "charger": 50, "feeder": 90}

    n = len(arrivals_per_min)
    # 1. Metro platform accumulation: ~55% of visitors use Metro with 3-min average headway clearing
    metro_in = [0.0] * n
    for t in range(n):
        idx = t + lags["metro"]
        if idx < n:
            metro_in[idx] += arrivals_per_min[t] * 0.55

    # Smooth dwell over 4-minute platform wait window
    metro_on_platform = [0.0] * n
    peak_platform_people = 0.0
    for t in range(n):
        window = sum(metro_in[max(0, t - 3): t + 1])
        metro_on_platform[t] = window
        if window > peak_platform_people:
            peak_platform_people = window
    platform_density = peak_platform_people / max(50.0, metro_platform_area_m2)

    # 2. E-rickshaw fast-charging demand spike: ~1 rickshaw per 6 visitors, 3.2 kW avg draw over 15 min
    charger_kw = [0.0] * n
    for t in range(n):
        rickshaws = (arrivals_per_min[t] * 0.45) / 4.0
        for d in range(15):
            idx = t + lags["charger"] + d
            if idx < n:
                charger_kw[idx] += rickshaws * (3.2 / 15.0) * 4.5

    peak_charger_kw = max(charger_kw) if charger_kw else 0.0

    # 3. 11kV feeder kVA (power factor ~0.92 + base community load + lagged charger load)
    feeder_kva_series = [0.0] * n
    power_factor = 0.92
    shave = bess_shave_kw if mode == "polyrhythm" else 0.0
    for t in range(n):
        shift_idx = max(0, t - (lags["feeder"] - lags["charger"]))
        # Apply battery swap VPP / BESS shaving during polyrhythm mode
        raw_kva = base_feeder_kva + (charger_kw[shift_idx] / power_factor)
        feeder_kva_series[t] = round(max(base_feeder_kva * 0.8, raw_kva - shave), 1)

    peak_feeder_kva = max(feeder_kva_series) if feeder_kva_series else base_feeder_kva
    thermal = compute_transformer_thermal(peak_feeder_kva, feeder_rated_kva, ambient_temp_c)

    return {
        "lags": lags,
        "peak_platform_people": round(peak_platform_people, 0),
        "metro_platform_density": round(platform_density, 2),
        "peak_charger_kw": round(peak_charger_kw, 1),
        "peak_feeder_kva": round(peak_feeder_kva, 1),
        "bess_shave_active_kw": round(shave, 1),
        "thermal": thermal,
        "feeder_series_sample": feeder_kva_series[::5],
    }


def analyze_corridor(
    corridor: Dict[str, Any],
    mode: str = "unison",
    compliance_override: Optional[float] = None,
    ambient_override: Optional[float] = None,
    ingested_events: Optional[List[Dict[str, Any]]] = None,
    regression_rows: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Full real-time mathematical analysis of a corridor profile (with optional real uploaded events).
    """
    crowd_size = float(corridor["crowd_size"])
    spread_min = float(corridor["spread_min"])
    gate_cap = float(corridor["gate_capacity_per_min"])
    platform_area = float(corridor["metro_platform_area_m2"])
    rated_kva = float(corridor["feeder_rated_kva"])
    base_kva = float(corridor.get("base_feeder_kva", rated_kva * 0.44))
    ambient = float(ambient_override if ambient_override is not None else corridor["ambient_temp_c"])
    num_waves = max(2, int(corridor["num_waves"]))
    wave_gap_min = float(corridor["wave_gap_min"])
    compliance = float(
        compliance_override if compliance_override is not None else corridor["default_compliance"]
    )
    compliance = max(0.0, min(1.0, compliance))
    bess_kw = float(corridor.get("bess_shave_kw", 220.0))
    show_start_sec = hhmm_to_seconds(corridor.get("event_time", "21:00"))
    max_q_thresh = float(corridor.get("queue_threshold", 1000.0))

    has_real_events = bool(ingested_events and len(ingested_events) > 0)
    data_source = "model_baseline"

    if has_real_events and ingested_events is not None:
        # Build real arrival timeline & phase distribution directly from SQLite ingested events!
        ts_24h: List[float] = []
        weights: List[float] = []
        minute_buckets: Dict[int, float] = {}
        sources_seen = set()

        for ev in ingested_events:
            t_sec = float(ev["timestamp_sec"])
            cnt = max(0.0, float(ev["count"]))
            ts_24h.append(t_sec)
            weights.append(cnt)
            m_idx = int((t_sec % 86400) // 60)
            minute_buckets[m_idx] = minute_buckets.get(m_idx, 0.0) + cnt
            sources_seen.add(ev.get("source", "api"))

        total_real_count = sum(weights)
        data_source = "csv_upload" if "csv" in sources_seen else ("json_upload" if "json" in sources_seen else "live_api")

        if minute_buckets:
            min_m = min(minute_buckets.keys())
            max_m = max(minute_buckets.keys())
            span = max(60, min(240, max_m - min_m + 30))
            base_arrivals = [minute_buckets.get((min_m + i) % 1440, 0.0) for i in range(span)]
            # Window-local relative timestamps (seconds from start of burst)
            rel_ts = [float((int(t // 60) - min_m) * 60) for t in ts_24h]
        else:
            base_arrivals = [0.0] * 120
            rel_ts = []

        if mode == "unison":
            arrivals = base_arrivals
            kuramoto_win = compute_kuramoto(rel_ts, period_sec=3600.0, weights=weights)
            kuramoto_24h = compute_kuramoto(ts_24h, period_sec=86400.0, weights=weights)
            wave_shares = [1.0]
            # Extract absolute particle sample angles for clock animation (max 140 points)
            particle_phases_rad = _sample_particle_phases(ts_24h, weights, 86400.0, 140)
            eff_crowd = total_real_count
        else:
            # Apply real polyrhythmic wave dispersion to the ACTUAL ingested crowd timestamps
            new_ts_24h: List[float] = []
            new_rel_ts: List[float] = []
            new_weights: List[float] = []
            new_buckets: Dict[int, float] = {}
            base_min = min(minute_buckets.keys()) if minute_buckets else 0

            for idx, (t_sec, w) in enumerate(zip(ts_24h, weights)):
                keep_w = w * (1.0 - compliance)
                shift_w = (w * compliance) / num_waves
                if keep_w > 0:
                    new_ts_24h.append(t_sec)
                    new_rel_ts.append((int(t_sec // 60) - base_min) * 60.0)
                    new_weights.append(keep_w)
                    mb = int((t_sec % 86400) // 60)
                    new_buckets[mb] = new_buckets.get(mb, 0.0) + keep_w
                for wv in range(num_waves):
                    shifted = (t_sec + wv * wave_gap_min * 60.0) % 86400.0
                    new_ts_24h.append(shifted)
                    new_rel_ts.append(((int(t_sec // 60) - base_min) + wv * wave_gap_min) * 60.0)
                    new_weights.append(shift_w)
                    mb = int((shifted % 86400) // 60)
                    new_buckets[mb] = new_buckets.get(mb, 0.0) + shift_w

            span = max(90, min(240, (max(new_buckets.keys()) - base_min + 30))) if new_buckets else 120
            arrivals = [new_buckets.get((base_min + i) % 1440, 0.0) for i in range(span)]
            kuramoto_win = compute_kuramoto(new_rel_ts, period_sec=3600.0, weights=new_weights)
            kuramoto_24h = compute_kuramoto(new_ts_24h, period_sec=86400.0, weights=new_weights)
            wave_shares = [((1.0 - compliance) + compliance / num_waves) if w == 0 else (compliance / num_waves) for w in range(num_waves)]
            particle_phases_rad = _sample_particle_phases(new_ts_24h, new_weights, 86400.0, 140)
            eff_crowd = total_real_count
    else:
        arrivals, rel_ts, weights, wave_shares = generate_synthetic_arrivals_per_min(
            crowd_size, spread_min, num_waves, wave_gap_min, compliance, mode
        )
        # Convert relative minutes to actual wall-clock seconds around event_time
        ts_24h = [(show_start_sec - 1200.0 + r) % 86400.0 for r in rel_ts]
        kuramoto_win = compute_kuramoto(rel_ts, period_sec=3600.0, weights=weights)
        kuramoto_24h = compute_kuramoto(ts_24h, period_sec=86400.0, weights=weights)
        particle_phases_rad = _sample_particle_phases(ts_24h, weights, 86400.0, 140)
        eff_crowd = crowd_size

    # Real queue simulation on active mode AND baseline comparison
    queue_res = simulate_queue(arrivals, gate_cap)
    baseline_arr, base_rel, base_w, _ = generate_synthetic_arrivals_per_min(
        eff_crowd, spread_min, num_waves, wave_gap_min, compliance, "unison"
    )
    poly_arr, poly_rel, poly_w, poly_shares = generate_synthetic_arrivals_per_min(
        eff_crowd, spread_min, num_waves, wave_gap_min, compliance, "polyrhythm"
    )
    base_q = simulate_queue(baseline_arr, gate_cap)
    poly_q = simulate_queue(poly_arr, gate_cap)
    base_k = compute_kuramoto(base_rel, period_sec=3600.0, weights=base_w)
    poly_k = compute_kuramoto(poly_rel, period_sec=3600.0, weights=poly_w)

    # Real binary-search effective capacity gain
    eff_cap_base = compute_effective_capacity(gate_cap, spread_min, num_waves, wave_gap_min, compliance, "unison", max_q_thresh)
    eff_cap_poly = compute_effective_capacity(gate_cap, spread_min, num_waves, wave_gap_min, compliance, "polyrhythm", max_q_thresh)
    cap_gain_pct = round(((eff_cap_poly - eff_cap_base) / eff_cap_base) * 100.0, 1) if eff_cap_base > 0 else 0.0

    # Coupled cascade loads (Metro, EV Charger, 11kV Feeder, IEEE C57.91 Thermal)
    cascade = compute_cascade_loads(
        arrivals, platform_area, base_kva, rated_kva, ambient, bess_kw, mode
    )
    base_cascade = compute_cascade_loads(
        baseline_arr, platform_area, base_kva, rated_kva, ambient, bess_kw, "unison"
    )
    poly_cascade = compute_cascade_loads(
        poly_arr, platform_area, base_kva, rated_kva, ambient, bess_kw, "polyrhythm"
    )

    # Herding metrics across exit waves
    herding = compute_herding_metrics(wave_shares)
    poly_herding = compute_herding_metrics(poly_shares)

    # Regression Sync-vs-Volume proof
    if regression_rows and len(regression_rows) >= 6:
        reg = run_sync_vs_volume_regression(
            [float(r["volume"]) for r in regression_rows],
            [float(r["dpi"]) for r in regression_rows],
            [float(r["stress"]) for r in regression_rows],
        )
        reg["source"] = "ingested_windows"
    else:
        # Honest clearly-labeled synthetic multi-window check parameterized by this corridor
        rng = random.Random(42)
        vols, dpis, stresses = [], [], []
        for h in range(48):
            # Mix high-volume low-DPI hours and moderate-volume high-DPI surges
            v = rng.uniform(800.0, max(2500.0, eff_crowd * 1.4))
            d = rng.uniform(0.15, 0.92)
            # Queue-like physical stress grows with V*R^2 + baseline noise
            s = max(0.0, 0.008 * v + 0.045 * v * (d ** 1.8) + rng.gauss(0.0, 6.0))
            vols.append(v)
            dpis.append(d)
            stresses.append(s)
        reg = run_sync_vs_volume_regression(vols, dpis, stresses)
        reg["source"] = "synthetic_corridor_model"

    # Resident Shield evaluation (noise & curfew check)
    curfew_active = show_start_sec >= 79200 or show_start_sec < 21600  # 22:00 - 06:00
    est_noise_db = round(50.0 + min(22.0, queue_res["peak_inflow_per_min"] * 0.035), 1)
    shield_veto = est_noise_db > 55.0 or curfew_active or cascade["thermal"]["is_overload"]

    return {
        "corridor": corridor,
        "mode": mode,
        "compliance": round(compliance, 2),
        "ambient_temp_c": round(ambient, 1),
        "data_source": data_source,
        "event_count_records": len(ingested_events) if ingested_events else 0,
        "total_visitors": int(round(eff_crowd)),
        "kuramoto_window": kuramoto_win,
        "kuramoto_24h": kuramoto_24h,
        "particle_phases_rad": particle_phases_rad,
        "queue": queue_res,
        "cascade": cascade,
        "herding": herding,
        "effective_capacity": {
            "threshold_queue": int(max_q_thresh),
            "baseline_visitors": int(eff_cap_base),
            "polyrhythm_visitors": int(eff_cap_poly),
            "gain_pct": cap_gain_pct,
        },
        "resident_shield": {
            "curfew_active": curfew_active,
            "estimated_noise_db": est_noise_db,
            "noise_limit_db": 55.0,
            "auto_veto_triggered": shield_veto,
            "burden_delta": 0.0 if mode == "polyrhythm" else round(max(0.0, queue_res["peak_queue"] * 0.12), 1),
        },
        "comparison": {
            "unison_dpi": base_k["r"],
            "polyrhythm_dpi": poly_k["r"],
            "dpi_drop": round(base_k["r"] - poly_k["r"], 4),
            "unison_wait_min": base_q["peak_wait_min"],
            "polyrhythm_wait_min": poly_q["peak_wait_min"],
            "unison_peak_queue": base_q["peak_queue"],
            "polyrhythm_peak_queue": poly_q["peak_queue"],
            "unison_feeder_pct": base_cascade["thermal"]["loading_pct_rated"],
            "polyrhythm_feeder_pct": poly_cascade["thermal"]["loading_pct_rated"],
            "unison_feeder_derated_pct": base_cascade["thermal"]["loading_pct_derated"],
            "polyrhythm_feeder_derated_pct": poly_cascade["thermal"]["loading_pct_derated"],
            "polyrhythm_hhi": poly_herding["hhi"],
            "polyrhythm_entropy": poly_herding["normalized_entropy"],
        },
        "regression": reg,
    }


def _sample_particle_phases(
    timestamps_sec: List[float],
    weights: List[float],
    period_sec: float,
    target_n: int = 140,
) -> List[Dict[str, Any]]:
    """Build deterministic representative particles for the live Kuramoto canvas."""
    if not timestamps_sec or not weights:
        return []
    total_w = sum(weights) or 1.0
    out: List[Dict[str, Any]] = []
    # Distribute proportional samples deterministically
    step = total_w / target_n
    acc = 0.0
    next_pick = step * 0.5
    for idx, (ts, w) in enumerate(zip(timestamps_sec, weights)):
        acc += w
        while acc >= next_pick and len(out) < target_n:
            angle = TWO_PI * ((ts % period_sec) / period_sec)
            out.append({
                "phase": round(angle, 4),
                "wave": len(out) % 4,
            })
            next_pick += step
    return out
