"""
SQLite Persistence Layer for TAAL
Stores corridors (default + government/operator custom places),
ingested aggregate event timestamps, and ingestion audit logs.
"""

from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
_ENV_DB = os.environ.get("TAAL_DB_PATH", "").strip()
DB_PATH = Path(_ENV_DB) if _ENV_DB else (DATA_DIR / "taal.db")

DEFAULT_CORRIDORS: List[Dict[str, Any]] = [
    {
        "id": "chandni-chowk-red-fort",
        "name": "Chandni Chowk – Red Fort",
        "zone": "Old Delhi · Heritage Corridor",
        "crowd_size": 6000,
        "spread_min": 5.0,
        "gate_capacity_per_min": 150.0,
        "metro_platform_area_m2": 600.0,
        "feeder_rated_kva": 1000.0,
        "base_feeder_kva": 440.0,
        "ambient_temp_c": 46.0,
        "event_time": "21:00",
        "num_waves": 4,
        "wave_gap_min": 12.0,
        "default_compliance": 0.60,
        "bess_shave_kw": 260.0,
        "queue_threshold": 1000.0,
        "protected_lanes": json.dumps(["Ballimaran Mohalla", "Dariba Kalan"]),
        "primary_station": "Chandni Chowk (Yellow Line)",
        "alternate_station": "Lal Qila (Violet Line)",
        "is_builtin": 1,
    },
    {
        "id": "akshardham-water-show",
        "name": "Akshardham Water Show",
        "zone": "East Delhi · Riverfront",
        "crowd_size": 4500,
        "spread_min": 4.5,
        "gate_capacity_per_min": 130.0,
        "metro_platform_area_m2": 520.0,
        "feeder_rated_kva": 850.0,
        "base_feeder_kva": 370.0,
        "ambient_temp_c": 44.0,
        "event_time": "20:15",
        "num_waves": 4,
        "wave_gap_min": 11.0,
        "default_compliance": 0.62,
        "bess_shave_kw": 200.0,
        "queue_threshold": 800.0,
        "protected_lanes": json.dumps(["Pandav Nagar Colony", "Mayur Vihar Phase 1"]),
        "primary_station": "Akshardham (Blue Line)",
        "alternate_station": "Mayur Vihar Ext. (Pink/Blue)",
        "is_builtin": 1,
    },
    {
        "id": "india-gate-evening",
        "name": "India Gate – Kartavya Path",
        "zone": "Central Delhi · Lutyens",
        "crowd_size": 8000,
        "spread_min": 10.0,
        "gate_capacity_per_min": 210.0,
        "metro_platform_area_m2": 820.0,
        "feeder_rated_kva": 1250.0,
        "base_feeder_kva": 540.0,
        "ambient_temp_c": 43.5,
        "event_time": "19:30",
        "num_waves": 4,
        "wave_gap_min": 14.0,
        "default_compliance": 0.58,
        "bess_shave_kw": 300.0,
        "queue_threshold": 1200.0,
        "protected_lanes": json.dumps(["Shahjahan Road", "Prithviraj Lane"]),
        "primary_station": "Central Secretariat (Yellow/Violet)",
        "alternate_station": "Khan Market (Violet Line)",
        "is_builtin": 1,
    },
]


def get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=15000;")
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS corridors (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                zone TEXT NOT NULL,
                crowd_size INTEGER NOT NULL,
                spread_min REAL NOT NULL,
                gate_capacity_per_min REAL NOT NULL,
                metro_platform_area_m2 REAL NOT NULL,
                feeder_rated_kva REAL NOT NULL,
                base_feeder_kva REAL NOT NULL,
                ambient_temp_c REAL NOT NULL,
                event_time TEXT NOT NULL,
                num_waves INTEGER NOT NULL,
                wave_gap_min REAL NOT NULL,
                default_compliance REAL NOT NULL,
                bess_shave_kw REAL NOT NULL,
                queue_threshold REAL NOT NULL,
                protected_lanes TEXT NOT NULL DEFAULT '[]',
                primary_station TEXT NOT NULL DEFAULT 'Primary Station',
                alternate_station TEXT NOT NULL DEFAULT 'Alternate Station',
                is_builtin INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                corridor_id TEXT NOT NULL,
                timestamp_sec REAL NOT NULL,
                node TEXT NOT NULL,
                event_type TEXT NOT NULL,
                count REAL NOT NULL,
                source TEXT NOT NULL,
                dp_applied INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (corridor_id) REFERENCES corridors(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_events_corridor ON events(corridor_id);

            CREATE TABLE IF NOT EXISTS ingest_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                corridor_id TEXT NOT NULL,
                source TEXT NOT NULL,
                records_accepted INTEGER NOT NULL,
                total_count REAL NOT NULL,
                pii_fields_stripped TEXT NOT NULL DEFAULT '[]',
                dp_epsilon REAL,
                notes TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (corridor_id) REFERENCES corridors(id) ON DELETE CASCADE
            );
            """
        )

        now = datetime.now(timezone.utc).isoformat()
        for c in DEFAULT_CORRIDORS:
            conn.execute(
                """
                INSERT OR IGNORE INTO corridors (
                    id, name, zone, crowd_size, spread_min, gate_capacity_per_min,
                    metro_platform_area_m2, feeder_rated_kva, base_feeder_kva,
                    ambient_temp_c, event_time, num_waves, wave_gap_min,
                    default_compliance, bess_shave_kw, queue_threshold,
                    protected_lanes, primary_station, alternate_station,
                    is_builtin, created_at
                ) VALUES (
                    :id, :name, :zone, :crowd_size, :spread_min, :gate_capacity_per_min,
                    :metro_platform_area_m2, :feeder_rated_kva, :base_feeder_kva,
                    :ambient_temp_c, :event_time, :num_waves, :wave_gap_min,
                    :default_compliance, :bess_shave_kw, :queue_threshold,
                    :protected_lanes, :primary_station, :alternate_station,
                    :is_builtin, :created_at
                )
                """,
                {**c, "created_at": now},
            )
        conn.commit()
    finally:
        conn.close()


def _row_to_corridor(row: sqlite3.Row, event_count: int = 0) -> Dict[str, Any]:
    d = dict(row)
    try:
        d["protected_lanes"] = json.loads(d.get("protected_lanes") or "[]")
    except Exception:
        d["protected_lanes"] = []
    d["is_builtin"] = bool(d.get("is_builtin"))
    d["ingested_event_rows"] = event_count
    return d


def list_corridors() -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT c.*, COUNT(e.id) AS ev_cnt
            FROM corridors c
            LEFT JOIN events e ON e.corridor_id = c.id
            GROUP BY c.id
            ORDER BY c.is_builtin DESC, c.created_at ASC
            """
        ).fetchall()
        return [_row_to_corridor(r, int(r["ev_cnt"])) for r in rows]
    finally:
        conn.close()


def get_corridor(corridor_id: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute(
            """
            SELECT c.*, COUNT(e.id) AS ev_cnt
            FROM corridors c
            LEFT JOIN events e ON e.corridor_id = c.id
            WHERE c.id = ?
            GROUP BY c.id
            """,
            (corridor_id,),
        ).fetchone()
        return _row_to_corridor(row, int(row["ev_cnt"])) if row else None
    finally:
        conn.close()


def slugify(text: str) -> str:
    clean = "".join(ch.lower() if ch.isalnum() else "-" for ch in text.strip())
    while "--" in clean:
        clean = clean.replace("--", "-")
    clean = clean.strip("-")
    return clean[:48] or f"place-{uuid.uuid4().hex[:6]}"


def create_corridor(payload: Dict[str, Any]) -> Dict[str, Any]:
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("Corridor / place name is required.")

    base_id = slugify(name)
    corridor_id = base_id
    conn = get_conn()
    try:
        exists = conn.execute("SELECT 1 FROM corridors WHERE id = ?", (corridor_id,)).fetchone()
        if exists:
            corridor_id = f"{base_id}-{uuid.uuid4().hex[:4]}"

        rated_kva = max(50.0, float(payload.get("feeder_rated_kva", 1000.0)))
        protected = payload.get("protected_lanes", [])
        if isinstance(protected, str):
            protected = [p.strip() for p in protected.split(",") if p.strip()]

        now = datetime.now(timezone.utc).isoformat()
        row_data = {
            "id": corridor_id,
            "name": name,
            "zone": str(payload.get("zone", "Custom Municipal Zone")).strip() or "Custom Municipal Zone",
            "crowd_size": max(50, int(payload.get("crowd_size", 4000))),
            "spread_min": max(1.0, float(payload.get("spread_min", 6.0))),
            "gate_capacity_per_min": max(10.0, float(payload.get("gate_capacity_per_min", 120.0))),
            "metro_platform_area_m2": max(50.0, float(payload.get("metro_platform_area_m2", 500.0))),
            "feeder_rated_kva": rated_kva,
            "base_feeder_kva": max(10.0, float(payload.get("base_feeder_kva", rated_kva * 0.44))),
            "ambient_temp_c": max(10.0, min(55.0, float(payload.get("ambient_temp_c", 42.0)))),
            "event_time": str(payload.get("event_time", "20:00")).strip() or "20:00",
            "num_waves": max(2, min(8, int(payload.get("num_waves", 4)))),
            "wave_gap_min": max(4.0, min(45.0, float(payload.get("wave_gap_min", 12.0)))),
            "default_compliance": max(0.0, min(1.0, float(payload.get("default_compliance", 0.60)))),
            "bess_shave_kw": max(0.0, float(payload.get("bess_shave_kw", 200.0))),
            "queue_threshold": max(50.0, float(payload.get("queue_threshold", 800.0))),
            "protected_lanes": json.dumps(protected),
            "primary_station": str(payload.get("primary_station", "Nearest Primary Stop")).strip(),
            "alternate_station": str(payload.get("alternate_station", "Alternate Relief Stop")).strip(),
            "is_builtin": 0,
            "created_at": now,
        }

        conn.execute(
            """
            INSERT INTO corridors (
                id, name, zone, crowd_size, spread_min, gate_capacity_per_min,
                metro_platform_area_m2, feeder_rated_kva, base_feeder_kva,
                ambient_temp_c, event_time, num_waves, wave_gap_min,
                default_compliance, bess_shave_kw, queue_threshold,
                protected_lanes, primary_station, alternate_station,
                is_builtin, created_at
            ) VALUES (
                :id, :name, :zone, :crowd_size, :spread_min, :gate_capacity_per_min,
                :metro_platform_area_m2, :feeder_rated_kva, :base_feeder_kva,
                :ambient_temp_c, :event_time, :num_waves, :wave_gap_min,
                :default_compliance, :bess_shave_kw, :queue_threshold,
                :protected_lanes, :primary_station, :alternate_station,
                :is_builtin, :created_at
            )
            """,
            row_data,
        )
        conn.commit()
    finally:
        conn.close()

    return get_corridor(corridor_id)  # type: ignore[return-value]


def delete_corridor(corridor_id: str) -> bool:
    conn = get_conn()
    try:
        row = conn.execute("SELECT is_builtin FROM corridors WHERE id = ?", (corridor_id,)).fetchone()
        if not row:
            return False
        if row["is_builtin"]:
            raise ValueError("Built-in benchmark corridors cannot be deleted.")
        conn.execute("DELETE FROM corridors WHERE id = ?", (corridor_id,))
        conn.commit()
        return True
    finally:
        conn.close()


def insert_events(
    corridor_id: str,
    records: List[Dict[str, Any]],
    source: str,
    pii_stripped: List[str],
    dp_epsilon: Optional[float] = None,
    notes: str = "",
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    dp_flag = 1 if dp_epsilon is not None else 0
    total_cnt = sum(float(r["count"]) for r in records)

    conn = get_conn()
    try:
        conn.executemany(
            """
            INSERT INTO events (
                corridor_id, timestamp_sec, node, event_type, count, source, dp_applied, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    corridor_id,
                    float(r["timestamp_sec"]),
                    str(r.get("node", "main_gate")),
                    str(r.get("event_type", "exit")),
                    float(r["count"]),
                    source,
                    dp_flag,
                    now,
                )
                for r in records
            ],
        )
        conn.execute(
            """
            INSERT INTO ingest_log (
                corridor_id, source, records_accepted, total_count,
                pii_fields_stripped, dp_epsilon, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                corridor_id,
                source,
                len(records),
                total_cnt,
                json.dumps(sorted(set(pii_stripped))),
                dp_epsilon,
                notes,
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return {
        "corridor_id": corridor_id,
        "records_accepted": len(records),
        "total_count": round(total_cnt, 1),
        "pii_fields_stripped": sorted(set(pii_stripped)),
        "dp_epsilon": dp_epsilon,
    }


def get_events(corridor_id: str, limit: int = 5000) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT timestamp_sec, node, event_type, count, source, dp_applied, created_at
            FROM events
            WHERE corridor_id = ?
            ORDER BY timestamp_sec ASC
            LIMIT ?
            """,
            (corridor_id, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_ingest_logs(corridor_id: Optional[str] = None, limit: int = 15) -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        if corridor_id:
            rows = conn.execute(
                """
                SELECT * FROM ingest_log
                WHERE corridor_id = ?
                ORDER BY id DESC LIMIT ?
                """,
                (corridor_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM ingest_log ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            try:
                d["pii_fields_stripped"] = json.loads(d.get("pii_fields_stripped") or "[]")
            except Exception:
                d["pii_fields_stripped"] = []
            out.append(d)
        return out
    finally:
        conn.close()


def clear_events(corridor_id: str) -> int:
    conn = get_conn()
    try:
        cur = conn.execute("DELETE FROM events WHERE corridor_id = ?", (corridor_id,))
        conn.commit()
        return cur.rowcount
    finally:
        conn.close()
