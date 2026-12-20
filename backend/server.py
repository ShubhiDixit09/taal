"""
TAAL Full-Stack Local Server (Competition-Ready v3)
====================================================
Serves:
  - Operator civic portal (`web/index.html` at `/`)
  - Mobile visitor QR experience (`web/visitor.html` at `/visitor`)
  - Full REST API + Server-Sent Events (`GET /api/stream`)
  - Background Monte Carlo worker threads (up to 200 seeded runs)
  - Persistent SQLite database (`data/taal.db`)

Run from repo root:
    python backend/server.py
"""

from __future__ import annotations

import csv
import gzip
import io
import json
import mimetypes
import os
import queue
import random
import re
import socket
import sys
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlparse

BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent
WEB_DIR = ROOT_DIR / "web"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import db          # noqa: E402
import simulation  # noqa: E402
import store       # noqa: E402
import taal_math   # noqa: E402

_IS_CLOUD = bool(os.environ.get("RENDER") or os.environ.get("PORT"))
HOST = os.environ.get("TAAL_HOST") or ("0.0.0.0" if _IS_CLOUD else "127.0.0.1")
PORT = int(os.environ.get("TAAL_PORT") or os.environ.get("PORT") or "8000")

CSV_TEMPLATE = """timestamp,node,event_type,count
20:54,lahore_gate,exit,140
20:56,lahore_gate,exit,320
20:58,lahore_gate,exit,680
21:00,lahore_gate,exit,1120
21:02,lahore_gate,exit,940
21:04,lahore_gate,exit,580
21:06,lahore_gate,exit,310
21:09,chandni_chowk_metro,boarding,420
21:14,chandni_chowk_metro,boarding,650
21:22,rickshaw_stand,queue,290
21:48,ev_hub,charge,180
"""

# ---------------- Lightweight SSE Broker & Background Job Store ----------------
_SSE_LOCK = threading.Lock()
_SSE_CLIENTS: List["queue.Queue[str]"] = []
_MC_LOCK = threading.Lock()
_MC_JOBS: Dict[str, Dict[str, Any]] = {}


def broadcast_event(event_type: str, payload: Dict[str, Any]) -> None:
    msg = f"event: {event_type}\ndata: {json.dumps(payload)}\n\n"
    with _SSE_LOCK:
        dead = []
        for q in _SSE_CLIENTS:
            try:
                q.put_nowait(msg)
            except queue.Full:
                dead.append(q)
        for q in dead:
            _SSE_CLIENTS.remove(q)


def _start_mc_job(params: Dict[str, Any], runs: int, seed: int) -> str:
    job_id = f"mc-{uuid.uuid4().hex[:8]}"
    with _MC_LOCK:
        # Keep memory bounded across long-running cloud uptime
        if len(_MC_JOBS) >= 50:
            done_keys = [k for k, v in _MC_JOBS.items() if v.get("status") != "running"]
            for k in done_keys[:20]:
                _MC_JOBS.pop(k, None)
        _MC_JOBS[job_id] = {"job_id": job_id, "status": "running", "runs": runs, "result": None, "error": None}

    def _worker() -> None:
        try:
            res = simulation.run_monte_carlo_batch(params, runs=runs, base_seed=seed)
            with _MC_LOCK:
                _MC_JOBS[job_id]["status"] = "completed"
                _MC_JOBS[job_id]["result"] = res
            broadcast_event("mc_completed", {"job_id": job_id, "runs": runs})
        except Exception as exc:
            with _MC_LOCK:
                _MC_JOBS[job_id]["status"] = "failed"
                _MC_JOBS[job_id]["error"] = str(exc)

    threading.Thread(target=_worker, daemon=True).start()
    return job_id


def _parse_timestamp_to_sec(raw: Any) -> float:
    if isinstance(raw, (int, float)):
        return float(raw) % 86400.0
    s = str(raw or "").strip()
    if not s:
        raise ValueError("Empty timestamp value.")
    try:
        return float(s) % 86400.0
    except ValueError:
        pass
    m_iso = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", s)
    if m_iso:
        h = int(m_iso.group(1)) % 24
        mi = int(m_iso.group(2)) % 60
        se = int(m_iso.group(3) or 0) % 60
        return float(h * 3600 + mi * 60 + se)
    raise ValueError(f"Unrecognized timestamp format: '{s}'")


def _normalize_event_records(raw_records: List[Dict[str, Any]], dp_epsilon: Optional[float] = None) -> Tuple[List[Dict[str, Any]], List[str]]:
    clean_events: List[Dict[str, Any]] = []
    stripped_all: List[str] = []
    rng = random.Random()
    for rec in raw_records:
        if not isinstance(rec, dict):
            continue
        sanitized, stripped = taal_math.sanitize_pii_keys(rec)
        stripped_all.extend(stripped)
        ts_raw = sanitized.get("timestamp") or sanitized.get("time") or sanitized.get("timestamp_sec") or sanitized.get("ts")
        if ts_raw is None:
            continue
        ts_sec = _parse_timestamp_to_sec(ts_raw)
        count_val = max(0.0, float(sanitized.get("count") or sanitized.get("visitors") or sanitized.get("value") or 1.0))
        if dp_epsilon is not None and dp_epsilon > 0:
            count_val = max(0.0, round(count_val + taal_math.laplace_noise(1.0 / dp_epsilon, rng=rng), 1))
        clean_events.append({
            "timestamp_sec": ts_sec,
            "node": str(sanitized.get("node") or sanitized.get("location") or "main_gate").strip(),
            "event_type": str(sanitized.get("event_type") or sanitized.get("type") or "exit").strip(),
            "count": count_val,
        })
    return clean_events, stripped_all


def _parse_csv_text(csv_text: str) -> List[Dict[str, Any]]:
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    return [dict(row) for row in reader if any(str(v or "").strip() for v in row.values())]


def _merged_params(corridor: Optional[Dict[str, Any]], overrides: Dict[str, Any]) -> Dict[str, Any]:
    base = {
        "crowd_size": 6000,
        "spread_min": 5.0,
        "sync_strength": 0.90,
        "compliance": 0.60,
        "gate_capacity_per_min": 150.0,
        "diversity": 0.88,
        "num_waves": 4,
        "wave_gap_min": 12.0,
        "rickshaw_fleet": 140,
        "charging_demand_kw_per_vehicle": 3.2,
        "ambient_temp_c": 46.0,
        "feeder_rated_kva": 1000.0,
        "base_feeder_kva": 440.0,
        "metro_platform_area_m2": 600.0,
        "resident_noise_limit_db": 55.0,
        "resident_spill_limit": 250,
    }
    if corridor:
        for k in ("crowd_size", "spread_min", "gate_capacity_per_min", "num_waves", "wave_gap_min", "ambient_temp_c", "feeder_rated_kva", "base_feeder_kva", "metro_platform_area_m2"):
            if k in corridor:
                base[k] = corridor[k]
        if "default_compliance" in corridor:
            base["compliance"] = corridor["default_compliance"]
    base.update({k: v for k, v in overrides.items() if v is not None})
    return base


class TaalRequestHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        sys.stdout.write(f"[TAAL] {self.address_string()} - {format % args}\n")

    def _accepts_gzip(self) -> bool:
        enc = self.headers.get("Accept-Encoding", "")
        return "gzip" in enc.lower()

    def _add_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")

    def _write_body(self, body: bytes) -> None:
        if getattr(self, "_head_only", False):
            return
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass

    def _send_json(self, payload: Any, status: int = 200) -> None:
        body = json.dumps(payload).encode("utf-8")
        use_gz = len(body) >= 1024 and self._accepts_gzip()
        if use_gz:
            body = gzip.compress(body, compresslevel=5)
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self._add_security_headers()
        self.end_headers()
        self._write_body(body)

    def _send_text(self, text: str, content_type: str, status: int = 200, download_name: Optional[str] = None) -> None:
        body = text.encode("utf-8")
        use_gz = len(body) >= 1024 and self._accepts_gzip() and not download_name
        if use_gz:
            body = gzip.compress(body, compresslevel=5)
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if download_name:
            self.send_header("Content-Disposition", f'attachment; filename="{download_name}"')
        self._add_security_headers()
        self.end_headers()
        self._write_body(body)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > 10 * 1024 * 1024:
            raise ValueError("Payload exceeds 10 MB limit.")
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def _serve_static(self, rel_path: str) -> None:
        clean = rel_path.lstrip("/")
        if clean == "" or clean == "/":
            clean = "index.html"
        elif clean in ("visitor", "visitor/"):
            clean = "visitor.html"
        elif clean == "favicon.ico":
            clean = "favicon.svg"
        target = (WEB_DIR / clean).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            if rel_path.lstrip("/") == "favicon.ico":
                self.send_response(204)
                self.end_headers()
                return
            self._send_json({"error": "Not found"}, 404)
            return
        ext = target.suffix.lower()
        mime, _ = mimetypes.guess_type(str(target))
        if ext == ".svg":
            content_type = "image/svg+xml"
        else:
            content_type = mime or "application/octet-stream"
        is_text = content_type.startswith("text/") or content_type in ("application/json", "application/javascript", "image/svg+xml")
        if is_text and "charset=" not in content_type and ext != ".svg":
            content_type += "; charset=utf-8"
        data = target.read_bytes()
        use_gz = is_text and len(data) >= 1024 and self._accepts_gzip()
        if use_gz:
            data = gzip.compress(data, compresslevel=5)
        if ext in (".jpg", ".jpeg", ".png", ".webp", ".svg", ".ico"):
            cache_ctrl = "public, max-age=86400"
        elif ext in (".css", ".js"):
            cache_ctrl = "public, max-age=300"
        else:
            cache_ctrl = "no-cache"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache_ctrl)
        self._add_security_headers()
        self.end_headers()
        self._write_body(data)

    def _handle_sse(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "keep-alive")
        self.send_header("Access-Control-Allow-Origin", "*")
        self._add_security_headers()
        self.end_headers()
        if getattr(self, "_head_only", False):
            return

        client_q: "queue.Queue[str]" = queue.Queue(maxsize=32)
        with _SSE_LOCK:
            _SSE_CLIENTS.append(client_q)
        try:
            self.wfile.write(b"event: connected\ndata: {\"status\":\"ok\"}\n\n")
            self.wfile.flush()
            while True:
                try:
                    msg = client_q.get(timeout=15)
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        finally:
            with _SSE_LOCK:
                if client_q in _SSE_CLIENTS:
                    _SSE_CLIENTS.remove(client_q)

    def do_HEAD(self) -> None:
        self._head_only = True
        try:
            self.do_GET()
        finally:
            self._head_only = False

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, HEAD")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        try:
            if path == "/api/stream":
                self._handle_sse()
                return

            if path == "/api/health":
                self._send_json({
                    "status": "ok",
                    "engine": "TAAL Competition Backend v3 (SQLite + SSE + Digital Twin)",
                    "version": "3.0",
                    "external_apis": "none (100% local offline capable)",
                })
                return

            if path == "/api/network-info":
                # Prefer public HTTPS URL when running behind a cloud reverse proxy (e.g. Render)
                render_ext = os.environ.get("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
                fwd_proto = self.headers.get("X-Forwarded-Proto", "").split(",")[0].strip().lower()
                fwd_host = (self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or "").split(",")[0].strip()
                host_only = fwd_host.split(":")[0].lower()
                is_local_host = host_only in ("", "127.0.0.1", "localhost", "0.0.0.0", "::1")

                if render_ext:
                    public_url = f"{render_ext}/visitor"
                    self._send_json({
                        "host": HOST,
                        "port": PORT,
                        "is_public": True,
                        "visitor_url_local": public_url,
                        "visitor_url_lan": public_url,
                        "lan_exposed": True,
                    })
                    return

                if not is_local_host and not host_only.startswith(("10.", "192.168.", "172.")):
                    proto = fwd_proto if fwd_proto in ("http", "https") else "https"
                    public_url = f"{proto}://{fwd_host}/visitor"
                    self._send_json({
                        "host": HOST,
                        "port": PORT,
                        "is_public": True,
                        "visitor_url_local": public_url,
                        "visitor_url_lan": public_url,
                        "lan_exposed": True,
                    })
                    return

                # Local / same-Wi-Fi LAN discovery
                lan_ip = "127.0.0.1"
                try:
                    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                    s.connect(("8.8.8.8", 80))
                    lan_ip = s.getsockname()[0]
                    s.close()
                except Exception:
                    pass
                self._send_json({
                    "host": HOST,
                    "port": PORT,
                    "is_public": False,
                    "lan_ip": lan_ip,
                    "visitor_url_local": f"http://127.0.0.1:{PORT}/visitor",
                    "visitor_url_lan": f"http://{lan_ip}:{PORT}/visitor",
                    "lan_exposed": HOST in ("0.0.0.0", "::"),
                })
                return

            if path == "/api/template/csv":
                self._send_text(CSV_TEMPLATE, "text/csv; charset=utf-8", 200, download_name="taal_events_template.csv")
                return

            if path == "/api/corridors":
                self._send_json({"corridors": db.list_corridors()})
                return

            if path == "/api/scenarios/presets":
                self._send_json({"presets": simulation.SCENARIO_PRESETS})
                return

            if path == "/api/scenarios":
                cid = qs.get("corridor_id", [None])[0]
                self._send_json({"scenarios": store.list_scenarios(cid)})
                return

            if path == "/api/ingest/logs":
                cid = qs.get("corridor_id", [None])[0]
                self._send_json({"logs": db.get_ingest_logs(cid, limit=20)})
                return

            if path == "/api/audit-log":
                cid = qs.get("corridor_id", [None])[0]
                self._send_json({"logs": store.list_audit_logs(cid, limit=40)})
                return

            if path == "/api/interventions":
                cid = qs.get("corridor_id", ["chandni-chowk-red-fort"])[0]
                self._send_json({"interventions": store.list_interventions(cid, limit=20)})
                return

            if path == "/api/credits/ledger":
                cid = qs.get("corridor_id", ["chandni-chowk-red-fort"])[0]
                self._send_json(store.get_visitor_stats(cid))
                return

            if path == "/api/sensors/devices":
                self._send_json({"devices": store.list_sensor_devices()})
                return

            m_mc = re.match(r"^/api/mc/([^/]+)$", path)
            if m_mc:
                jid = m_mc.group(1)
                with _MC_LOCK:
                    job = _MC_JOBS.get(jid)
                if not job:
                    self._send_json({"error": "Monte Carlo job not found."}, 404)
                    return
                self._send_json(job)
                return

            m_vis = re.match(r"^/api/visitor/session/([^/]+)$", path)
            if m_vis:
                sess = store.get_visitor_session(m_vis.group(1))
                if not sess:
                    self._send_json({"error": "Visitor session not found."}, 404)
                    return
                self._send_json({"session": sess})
                return

            m_analysis = re.match(r"^/api/corridors/([^/]+)/analysis$", path)
            if m_analysis:
                cid = m_analysis.group(1)
                corridor = db.get_corridor(cid)
                if not corridor:
                    self._send_json({"error": f"Corridor '{cid}' not found."}, 404)
                    return
                mode = qs.get("mode", ["unison"])[0]
                if mode not in ("unison", "polyrhythm"):
                    mode = "unison"
                comp_ov = max(0.0, min(1.0, float(qs["compliance"][0]))) if "compliance" in qs else None
                amb_ov = max(10.0, min(55.0, float(qs["ambient"][0]))) if "ambient" in qs else None
                events = db.get_events(cid)
                self._send_json(taal_math.analyze_corridor(corridor, mode=mode, compliance_override=comp_ov, ambient_override=amb_ov, ingested_events=events))
                return

            m_events = re.match(r"^/api/corridors/([^/]+)/events$", path)
            if m_events:
                self._send_json({"events": db.get_events(m_events.group(1), limit=200)})
                return

            m_report = re.match(r"^/api/corridors/([^/]+)/report$", path)
            if m_report:
                cid = m_report.group(1)
                corridor = db.get_corridor(cid)
                if not corridor:
                    self._send_json({"error": f"Corridor '{cid}' not found."}, 404)
                    return
                events = db.get_events(cid)
                report = {
                    "unison": taal_math.analyze_corridor(corridor, mode="unison", ingested_events=events),
                    "polyrhythm": taal_math.analyze_corridor(corridor, mode="polyrhythm", ingested_events=events),
                    "parallel_realities": simulation.run_parallel_realities(_merged_params(corridor, {}), seed=42),
                }
                self._send_text(json.dumps(report, indent=2), "application/json; charset=utf-8", 200, download_name=f"taal_report_{cid}.json")
                return

            if path.startswith("/api/"):
                self._send_json({"error": "Unknown API endpoint."}, 404)
                return

            self._serve_static(path)
        except ValueError as exc:
            self._send_json({"error": str(exc)}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json_body()

            if path == "/api/corridors":
                created = db.create_corridor(body)
                store.log_audit(created["id"], "operator", "CORRIDOR_CREATED", f"Created corridor '{created['name']}'", created)
                broadcast_event("corridor_created", {"corridor_id": created["id"]})
                self._send_json({"corridor": created}, 201)
                return

            if path == "/api/scenarios":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort"))
                saved = store.save_scenario(cid, str(body.get("name", "Custom Scenario")), int(body.get("seed", 42)), dict(body.get("params", {})))
                self._send_json({"scenario": saved}, 201)
                return

            if path == "/api/twin/parallel":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort"))
                corridor = db.get_corridor(cid)
                params = _merged_params(corridor, dict(body.get("params", {})))
                seed = int(body.get("seed", 42))
                v_stats = store.get_visitor_stats(cid)
                accepted_live = v_stats["counts"]["accepted"] * 150.0  # Each demo QR acceptance represents a coach/family group (~150 in 6k pilot scale)
                res = simulation.run_parallel_realities(params, seed=seed, extra_accepted_visitors=accepted_live)
                res["live_visitor_acceptances"] = v_stats["counts"]["accepted"]
                self._send_json(res)
                return

            if path == "/api/mc/start":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort"))
                corridor = db.get_corridor(cid)
                params = _merged_params(corridor, dict(body.get("params", {})))
                runs = max(10, min(200, int(body.get("runs", 100))))
                seed = int(body.get("seed", 42))
                jid = _start_mc_job(params, runs=runs, seed=seed)
                self._send_json({"job_id": jid, "status": "running", "runs": runs}, 202)
                return

            if path == "/api/science/diagnostics":
                # 1. Bimodal DPI cancellation test (2 sharp opposite waves: t=0m & t=30m!)
                bimodal_ts = ([60.0] * 150) + ([1860.0] * 150)
                bimodal_res = simulation.compute_dpi_diagnostics(bimodal_ts, period_sec=3600.0, gate_capacity_per_min=100.0)
                # 2. Damped vs oscillating reflexive forecast
                ref_stable = simulation.solve_reflexive_forecast(0.82, sensitivity=1.5, damping=0.45)
                ref_unstable = simulation.solve_reflexive_forecast(0.82, sensitivity=6.5, damping=0.98)
                # 3. Cross-correlation lag recovery on synthetic lagged series
                rng = random.Random(42)
                up = [max(0.0, 20.0 + 180.0 * (2.718 ** (-0.5 * ((t - 25) / 5.0) ** 2)) + rng.gauss(0, 3)) for t in range(120)]
                down = [max(0.0, (up[t - 20] if t >= 20 else 20.0) * 0.8 + rng.gauss(0, 4)) for t in range(120)]
                lag_res = simulation.estimate_cascade_lag(up, down, max_lag=50, seed=42)
                # 4. Time-aware train/test OLS (strictly chronological, zero leakage)
                vols, dpis, strs = [], [], []
                for i in range(60):
                    v = rng.uniform(900, 6500)
                    d = rng.uniform(0.15, 0.92)
                    s = max(0.0, 0.012 * v + 140.0 * d + rng.gauss(0, 12.0))
                    vols.append(v); dpis.append(d); strs.append(s)
                ols_res = simulation.evaluate_time_aware_ols(vols, dpis, strs)
                self._send_json({
                    "bimodal_dpi_test": bimodal_res,
                    "reflexive_stable": ref_stable,
                    "reflexive_unstable_demo": ref_unstable,
                    "cascade_lag_estimate": lag_res,
                    "time_aware_ols": ols_res,
                })
                return

            if path == "/api/interventions/generate":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort"))
                corridor = db.get_corridor(cid)
                params = _merged_params(corridor, dict(body.get("params", {})))
                seed = int(body.get("seed", 42))
                gen = simulation.generate_candidate_interventions(params, seed=seed)
                saved = store.store_generated_interventions(cid, gen["candidates"])
                broadcast_event("interventions_updated", {"corridor_id": cid})
                self._send_json({"recommended_key": gen["recommended_key"], "trigger_metrics": gen["trigger_metrics"], "interventions": saved}, 201)
                return

            m_int_dec = re.match(r"^/api/interventions/([^/]+)/decision$", path)
            if m_int_dec:
                res = store.decide_intervention(m_int_dec.group(1), str(body.get("action", "")), str(body.get("actor", "operator")), str(body.get("reason", "")))
                broadcast_event("interventions_updated", res)
                self._send_json(res)
                return

            if path == "/api/visitor/session":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort"))
                sess = store.create_visitor_session(cid, str(body.get("visitor_label", "Visitor")))
                broadcast_event("visitor_update", {"corridor_id": cid, "session_id": sess["session_id"], "status": "pending"})
                self._send_json({"session": sess}, 201)
                return

            if path == "/api/visitor/respond":
                sess = store.respond_visitor_session(str(body.get("session_id", "")), str(body.get("decision", "")))
                broadcast_event("visitor_update", {"corridor_id": sess["corridor_id"], "session_id": sess["session_id"], "status": sess["status"]})
                self._send_json({"session": sess})
                return

            if path == "/api/visitor/redeem":
                sess = store.redeem_visitor_credits(str(body.get("session_id", "")), int(body.get("amount", 0)), str(body.get("merchant", "Paranthe Wali Gali (Demo)")))
                broadcast_event("visitor_update", {"corridor_id": sess["corridor_id"], "session_id": sess["session_id"], "status": sess["status"]})
                self._send_json({"session": sess})
                return

            if path == "/api/sensors/ingest":
                res = store.ingest_sensor_packet(body)
                if res["accepted"]:
                    broadcast_event("sensor_packet", res)
                self._send_json(res, 201 if res["accepted"] else 200)
                return

            if path == "/api/sensors/simulate-tick":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort"))
                pkt = {
                    "device_id": "SIM-ESP32-GATE1",
                    "corridor_id": cid,
                    "node": "lahore_gate",
                    "kind": "simulated",
                    "timestamp_sec": 75600 + random.randint(-300, 600),
                    "in_count": random.randint(20, 80),
                    "out_count": random.randint(180, 420),
                }
                res = store.ingest_sensor_packet(pkt)
                broadcast_event("sensor_packet", res)
                self._send_json({**res, "packet": pkt}, 201)
                return

            if path == "/api/ingest/events":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort")).strip()
                if not db.get_corridor(cid):
                    self._send_json({"error": f"Corridor '{cid}' not found."}, 404)
                    return
                raw_events = body.get("events", [])
                if not isinstance(raw_events, list) or not raw_events:
                    self._send_json({"error": "Provide a non-empty 'events' array."}, 400)
                    return
                dp_eps = 0.5 if body.get("apply_dp") else None
                clean, stripped = _normalize_event_records(raw_events, dp_epsilon=dp_eps)
                if not clean:
                    self._send_json({"error": "No valid timestamped records found."}, 400)
                    return
                summary = db.insert_events(cid, clean, source="api", pii_stripped=stripped, dp_epsilon=dp_eps, notes=str(body.get("notes", "Live API batch ingest")))
                broadcast_event("data_ingested", summary)
                self._send_json(summary, 201)
                return

            if path == "/api/ingest/upload":
                cid = str(body.get("corridor_id", "chandni-chowk-red-fort")).strip()
                if not db.get_corridor(cid):
                    self._send_json({"error": f"Corridor '{cid}' not found."}, 404)
                    return
                fmt = str(body.get("format", "csv")).lower().strip()
                content = str(body.get("content", "")).strip()
                if not content:
                    self._send_json({"error": "Uploaded content is empty."}, 400)
                    return
                replace_existing = bool(body.get("replace", True))
                dp_eps = 0.5 if body.get("apply_dp") else None
                if fmt == "json":
                    parsed_json = json.loads(content)
                    raw_records = parsed_json["events"] if isinstance(parsed_json, dict) and "events" in parsed_json else parsed_json
                else:
                    raw_records = _parse_csv_text(content)
                clean, stripped = _normalize_event_records(raw_records, dp_epsilon=dp_eps)
                if not clean:
                    self._send_json({"error": "Could not parse any valid rows. Expected columns: timestamp, node, event_type, count."}, 400)
                    return
                if replace_existing:
                    db.clear_events(cid)
                summary = db.insert_events(cid, clean, source=fmt, pii_stripped=stripped, dp_epsilon=dp_eps, notes=str(body.get("filename", f"Uploaded {fmt.upper()}")))
                broadcast_event("data_ingested", summary)
                self._send_json(summary, 201)
                return

            m_clear = re.match(r"^/api/corridors/([^/]+)/clear-events$", path)
            if m_clear:
                cid = m_clear.group(1)
                deleted = db.clear_events(cid)
                broadcast_event("data_ingested", {"corridor_id": cid, "deleted": deleted})
                self._send_json({"corridor_id": cid, "deleted_events": deleted})
                return

            self._send_json({"error": "Unknown API endpoint."}, 404)
        except KeyError as exc:
            self._send_json({"error": str(exc)}, 404)
        except ValueError as exc:
            self._send_json({"error": str(exc)}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        m_del = re.match(r"^/api/corridors/([^/]+)$", parsed.path)
        if m_del:
            try:
                ok = db.delete_corridor(m_del.group(1))
                if not ok:
                    self._send_json({"error": "Corridor not found."}, 404)
                    return
                self._send_json({"deleted": m_del.group(1)})
            except ValueError as exc:
                self._send_json({"error": str(exc)}, 400)
            return

        m_scen = re.match(r"^/api/scenarios/([^/]+)$", parsed.path)
        if m_scen:
            ok = store.delete_scenario(m_scen.group(1))
            self._send_json({"deleted": m_scen.group(1)} if ok else {"error": "Scenario not found."}, 200 if ok else 404)
            return

        self._send_json({"error": "Unknown endpoint."}, 404)


def run() -> None:
    db.init_db()
    store.init_extended_tables()
    server = ThreadingHTTPServer((HOST, PORT), TaalRequestHandler)
    print("============================================================")
    print("  TAAL Competition Backend v3 running (Offline Capable)")
    print(f"  Operator Portal:  http://{HOST}:{PORT}/")
    print(f"  Mobile Visitor:   http://{HOST}:{PORT}/visitor")
    print(f"  SSE Live Stream:  http://{HOST}:{PORT}/api/stream")
    print(f"  Database:         {db.DB_PATH}")
    print("============================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down TAAL server.")
        server.server_close()


if __name__ == "__main__":
    run()
