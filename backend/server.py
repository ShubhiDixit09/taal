"""
TAAL Full-Stack Local Server
=============================
Serves the static `web/` dashboard AND provides a real REST API backed by
SQLite (`data/taal.db`) and the real mathematical engine (`backend/taal_math.py`).

Run from repo root:
    python backend/server.py
"""

from __future__ import annotations

import csv
import io
import json
import mimetypes
import os
import random
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlparse

# Ensure backend package imports work regardless of working directory
BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent
WEB_DIR = ROOT_DIR / "web"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import db  # noqa: E402
import taal_math  # noqa: E402

HOST = os.environ.get("TAAL_HOST", "127.0.0.1")
PORT = int(os.environ.get("TAAL_PORT", "8000"))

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


def _parse_timestamp_to_sec(raw: Any) -> float:
    """Accept HH:MM, HH:MM:SS, ISO datetime, or numeric seconds."""
    if isinstance(raw, (int, float)):
        return float(raw) % 86400.0
    s = str(raw or "").strip()
    if not s:
        raise ValueError("Empty timestamp value.")
    # Numeric string
    try:
        return float(s) % 86400.0
    except ValueError:
        pass
    # ISO datetime (extract time portion)
    m_iso = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", s)
    if m_iso:
        h = int(m_iso.group(1)) % 24
        mi = int(m_iso.group(2)) % 60
        se = int(m_iso.group(3) or 0) % 60
        return float(h * 3600 + mi * 60 + se)
    raise ValueError(f"Unrecognized timestamp format: '{s}'")


def _normalize_event_records(
    raw_records: List[Dict[str, Any]],
    dp_epsilon: Optional[float] = None,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Validate, scrub PII, and optionally apply Laplace DP noise to event counts."""
    clean_events: List[Dict[str, Any]] = []
    stripped_all: List[str] = []
    rng = random.Random()

    for idx, rec in enumerate(raw_records):
        if not isinstance(rec, dict):
            continue
        sanitized, stripped = taal_math.sanitize_pii_keys(rec)
        stripped_all.extend(stripped)

        ts_raw = (
            sanitized.get("timestamp")
            or sanitized.get("time")
            or sanitized.get("timestamp_sec")
            or sanitized.get("ts")
        )
        if ts_raw is None:
            continue
        ts_sec = _parse_timestamp_to_sec(ts_raw)
        count_val = float(sanitized.get("count") or sanitized.get("visitors") or sanitized.get("value") or 1.0)
        count_val = max(0.0, count_val)

        if dp_epsilon is not None and dp_epsilon > 0:
            noise = taal_math.laplace_noise(1.0 / dp_epsilon, rng=rng)
            count_val = max(0.0, round(count_val + noise, 1))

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


class TaalRequestHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        # Concise server logging
        sys.stdout.write(f"[TAAL] {self.address_string()} - {format % args}\n")

    def _send_json(self, payload: Any, status: int = 200) -> None:
        body = json.dumps(payload, indent=None).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, text: str, content_type: str, status: int = 200, download_name: Optional[str] = None) -> None:
        body = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if download_name:
            self.send_header("Content-Disposition", f'attachment; filename="{download_name}"')
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > 10 * 1024 * 1024:
            raise ValueError("Payload exceeds 10 MB limit.")
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def _serve_static(self, rel_path: str) -> None:
        clean = rel_path.lstrip("/")
        if clean == "" or clean == "/":
            clean = "index.html"
        target = (WEB_DIR / clean).resolve()
        if not str(target).startswith(str(WEB_DIR.resolve())) or not target.is_file():
            self._send_json({"error": "Not found"}, 404)
            return
        mime, _ = mimetypes.guess_type(str(target))
        content_type = mime or "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/json", "application/javascript"):
            content_type += "; charset=utf-8"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        try:
            if path == "/api/health":
                self._send_json({"status": "ok", "engine": "TAAL Real Math + SQLite", "version": "2.0"})
                return

            if path == "/api/template/csv":
                self._send_text(CSV_TEMPLATE, "text/csv; charset=utf-8", 200, download_name="taal_events_template.csv")
                return

            if path == "/api/corridors":
                corridors = db.list_corridors()
                self._send_json({"corridors": corridors})
                return

            if path == "/api/ingest/logs":
                cid = qs.get("corridor_id", [None])[0]
                self._send_json({"logs": db.get_ingest_logs(cid, limit=20)})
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
                comp_str = qs.get("compliance", [None])[0]
                amb_str = qs.get("ambient", [None])[0]
                comp_ov = float(comp_str) if comp_str is not None else None
                amb_ov = float(amb_str) if amb_str is not None else None
                events = db.get_events(cid)
                result = taal_math.analyze_corridor(
                    corridor,
                    mode=mode,
                    compliance_override=comp_ov,
                    ambient_override=amb_ov,
                    ingested_events=events,
                )
                self._send_json(result)
                return

            m_events = re.match(r"^/api/corridors/([^/]+)/events$", path)
            if m_events:
                cid = m_events.group(1)
                self._send_json({"events": db.get_events(cid, limit=200)})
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
                }
                self._send_text(
                    json.dumps(report, indent=2),
                    "application/json; charset=utf-8",
                    200,
                    download_name=f"taal_report_{cid}.json",
                )
                return

            if path.startswith("/api/"):
                self._send_json({"error": "Unknown API endpoint."}, 404)
                return

            self._serve_static(path)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json_body()

            if path == "/api/corridors":
                created = db.create_corridor(body)
                self._send_json({"corridor": created}, 201)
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
                dp_eps = float(body["dp_epsilon"]) if body.get("apply_dp") and body.get("dp_epsilon") else (0.5 if body.get("apply_dp") else None)
                clean, stripped = _normalize_event_records(raw_events, dp_epsilon=dp_eps)
                if not clean:
                    self._send_json({"error": "No valid timestamped records found."}, 400)
                    return
                summary = db.insert_events(
                    cid, clean, source="api", pii_stripped=stripped,
                    dp_epsilon=dp_eps, notes=str(body.get("notes", "Live API batch ingest"))
                )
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
                    if isinstance(parsed_json, dict) and "events" in parsed_json:
                        raw_records = parsed_json["events"]
                    elif isinstance(parsed_json, list):
                        raw_records = parsed_json
                    else:
                        raise ValueError("JSON must be an array of event objects or { \"events\": [...] }.")
                else:
                    raw_records = _parse_csv_text(content)

                clean, stripped = _normalize_event_records(raw_records, dp_epsilon=dp_eps)
                if not clean:
                    self._send_json({"error": "Could not parse any valid rows. Expected columns: timestamp, node, event_type, count."}, 400)
                    return

                if replace_existing:
                    db.clear_events(cid)

                summary = db.insert_events(
                    cid,
                    clean,
                    source=fmt,
                    pii_stripped=stripped,
                    dp_epsilon=dp_eps,
                    notes=str(body.get("filename", f"Uploaded {fmt.upper()} document")),
                )
                self._send_json(summary, 201)
                return

            m_clear = re.match(r"^/api/corridors/([^/]+)/clear-events$", path)
            if m_clear:
                cid = m_clear.group(1)
                deleted = db.clear_events(cid)
                self._send_json({"corridor_id": cid, "deleted_events": deleted})
                return

            self._send_json({"error": "Unknown API endpoint."}, 404)
        except ValueError as exc:
            self._send_json({"error": str(exc)}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        m_del = re.match(r"^/api/corridors/([^/]+)$", parsed.path)
        if not m_del:
            self._send_json({"error": "Unknown endpoint."}, 404)
            return
        try:
            cid = m_del.group(1)
            ok = db.delete_corridor(cid)
            if not ok:
                self._send_json({"error": f"Corridor '{cid}' not found."}, 404)
                return
            self._send_json({"deleted": cid})
        except ValueError as exc:
            self._send_json({"error": str(exc)}, 400)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)


def run() -> None:
    db.init_db()
    server = ThreadingHTTPServer((HOST, PORT), TaalRequestHandler)
    print(f"============================================================")
    print(f"  TAAL Live Backend + Dashboard running")
    print(f"  URL:       http://{HOST}:{PORT}")
    print(f"  Database:  {db.DB_PATH}")
    print(f"  API Docs:  /api/corridors, /api/ingest/upload, /api/ingest/events")
    print(f"============================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down TAAL server.")
        server.server_close()


if __name__ == "__main__":
    run()
