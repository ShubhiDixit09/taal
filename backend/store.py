"""
Extended SQLite Store for TAAL Competition-Grade Operations
=============================================================
Persists:
  - Saved What-If scenarios (reproducible seeds & parameters)
  - Candidate interventions & Resident Shield decisions (approve/reject/execute/rollback)
  - Mobile visitor QR sessions (diversified lottery allocation & swap-back)
  - Idempotent Phase Credits demonstration ledger (earn / reverse / redeem)
  - Edge-counter sensor devices (ESP32 / simulator with duplicate detection)
  - Immutable decision & guardrail audit log
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import db

# Diversified heritage alternatives for visitor lottery allocation (EDS >= 0.82)
VISITOR_OPTIONS = [
    {"id": "opt_sunder", "title": "Wave 2 · Sunder Nursery Canal Walk", "delay_min": 12, "credits": 40, "capacity": 1200, "perk": "Shaded Mughal gardens & café"},
    {"id": "opt_humayun", "title": "Wave 3 · Humayun's Tomb Twilight", "delay_min": 24, "credits": 45, "capacity": 1100, "perk": "Illuminated Charbagh arches"},
    {"id": "opt_katra", "title": "Wave 2 · Chatta Chowk & Sherbet Break", "delay_min": 12, "credits": 35, "capacity": 1500, "perk": "Cool vaulted arcade (-5.6°C shade)"},
    {"id": "opt_lalqila_metro", "title": "Wave 4 · Lal Qila Violet Line Exit", "delay_min": 36, "credits": 50, "capacity": 1400, "perk": "Shorter walk, 1 min platform wait"},
]


def init_extended_tables() -> None:
    conn = db.get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS scenarios (
                id TEXT PRIMARY KEY,
                corridor_id TEXT NOT NULL,
                name TEXT NOT NULL,
                seed INTEGER NOT NULL,
                params_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS interventions (
                id TEXT PRIMARY KEY,
                corridor_id TEXT NOT NULL,
                key TEXT NOT NULL,
                title TEXT NOT NULL,
                action TEXT NOT NULL,
                trigger_text TEXT NOT NULL,
                expected_benefit TEXT NOT NULL,
                inconvenience TEXT NOT NULL,
                constraint_status TEXT NOT NULL,
                failed_rules_json TEXT NOT NULL,
                status TEXT NOT NULL,
                score REAL NOT NULL,
                metrics_json TEXT NOT NULL,
                overrides_json TEXT NOT NULL,
                evaluation_steps_json TEXT NOT NULL DEFAULT '[]',
                confidence TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS visitor_sessions (
                session_id TEXT PRIMARY KEY,
                corridor_id TEXT NOT NULL,
                visitor_label TEXT NOT NULL,
                option_id TEXT NOT NULL,
                option_title TEXT NOT NULL,
                delay_min INTEGER NOT NULL,
                credits_offered INTEGER NOT NULL,
                perk TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                response_key TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS credit_ledger (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                tx_type TEXT NOT NULL,
                amount INTEGER NOT NULL,
                idempotency_key TEXT UNIQUE NOT NULL,
                reason TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sensor_devices (
                device_id TEXT PRIMARY KEY,
                corridor_id TEXT NOT NULL,
                node TEXT NOT NULL,
                kind TEXT NOT NULL DEFAULT 'simulated',
                status TEXT NOT NULL DEFAULT 'online',
                total_in REAL NOT NULL DEFAULT 0,
                total_out REAL NOT NULL DEFAULT 0,
                last_seen TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sensor_packets (
                packet_id TEXT PRIMARY KEY,
                device_id TEXT NOT NULL,
                corridor_id TEXT NOT NULL,
                timestamp_sec REAL NOT NULL,
                in_count REAL NOT NULL,
                out_count REAL NOT NULL,
                received_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS decision_audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                corridor_id TEXT NOT NULL,
                actor TEXT NOT NULL,
                action TEXT NOT NULL,
                summary TEXT NOT NULL,
                details_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def log_audit(corridor_id: str, actor: str, action: str, summary: str, details: Optional[Dict[str, Any]] = None) -> None:
    conn = db.get_conn()
    try:
        conn.execute(
            """
            INSERT INTO decision_audit_log (corridor_id, actor, action, summary, details_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (corridor_id, actor, action, summary, json.dumps(details or {}), _now()),
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()


def list_audit_logs(corridor_id: Optional[str] = None, limit: int = 40) -> List[Dict[str, Any]]:
    conn = db.get_conn()
    try:
        if corridor_id:
            rows = conn.execute(
                "SELECT * FROM decision_audit_log WHERE corridor_id = ? ORDER BY id DESC LIMIT ?",
                (corridor_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM decision_audit_log ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            try:
                d["details"] = json.loads(d.pop("details_json") or "{}")
            except Exception:
                d["details"] = {}
            out.append(d)
        return out
    finally:
        conn.close()


# ----------------------- Scenarios CRUD -----------------------
def save_scenario(corridor_id: str, name: str, seed: int, params: Dict[str, Any]) -> Dict[str, Any]:
    sid = f"scen-{uuid.uuid4().hex[:8]}"
    now = _now()
    conn = db.get_conn()
    try:
        conn.execute(
            "INSERT INTO scenarios (id, corridor_id, name, seed, params_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (sid, corridor_id, name.strip() or "Custom Scenario", int(seed), json.dumps(params), now),
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()
    log_audit(corridor_id, "operator", "SCENARIO_SAVED", f"Saved scenario '{name}' (seed={seed})", {"id": sid})
    return {"id": sid, "corridor_id": corridor_id, "name": name, "seed": int(seed), "params": params, "created_at": now}


def list_scenarios(corridor_id: Optional[str] = None) -> List[Dict[str, Any]]:
    conn = db.get_conn()
    try:
        if corridor_id:
            rows = conn.execute("SELECT * FROM scenarios WHERE corridor_id = ? ORDER BY created_at DESC", (corridor_id,)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM scenarios ORDER BY created_at DESC").fetchall()
        return [
            {
                "id": r["id"],
                "corridor_id": r["corridor_id"],
                "name": r["name"],
                "seed": r["seed"],
                "params": json.loads(r["params_json"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    finally:
        conn.close()


def delete_scenario(scenario_id: str) -> bool:
    conn = db.get_conn()
    try:
        cur = conn.execute("DELETE FROM scenarios WHERE id = ?", (scenario_id,))
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ----------------------- Interventions -----------------------
def store_generated_interventions(corridor_id: str, candidates: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    now = _now()
    saved = []
    conn = db.get_conn()
    try:
        for c in candidates:
            iid = f"int-{uuid.uuid4().hex[:8]}"
            init_status = "auto_rejected" if c["constraint_status"] == "REJECTED" else ("baseline" if c["constraint_status"] == "BASELINE" else "proposed")
            conn.execute(
                """
                INSERT INTO interventions (
                    id, corridor_id, key, title, action, trigger_text, expected_benefit,
                    inconvenience, constraint_status, failed_rules_json, status, score,
                    metrics_json, overrides_json, evaluation_steps_json, confidence, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    iid, corridor_id, c["key"], c["title"], c["action"], c["trigger"],
                    c["expected_benefit"], c["inconvenience"], c["constraint_status"],
                    json.dumps(c["failed_rules"]), init_status, float(c["score"]),
                    json.dumps(c["metrics"]), json.dumps(c["overrides"]),
                    json.dumps(c.get("evaluation_steps", [])), c["confidence"], now, now,
                ),
            )
            saved.append({**c, "id": iid, "status": init_status, "created_at": now})
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()

    rejected_cnt = sum(1 for x in saved if x["status"] == "auto_rejected")
    log_audit(
        corridor_id,
        "intervention_engine",
        "INTERVENTIONS_GENERATED",
        f"Evaluated {len(saved)} candidates; Resident Shield auto-rejected {rejected_cnt}.",
        {"ids": [x["id"] for x in saved]},
    )
    return saved


def list_interventions(corridor_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    conn = db.get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM interventions WHERE corridor_id = ? ORDER BY rowid DESC LIMIT ?",
            (corridor_id, limit),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["failed_rules"] = json.loads(d.pop("failed_rules_json") or "[]")
            d["metrics"] = json.loads(d.pop("metrics_json") or "{}")
            d["overrides"] = json.loads(d.pop("overrides_json") or "{}")
            d["evaluation_steps"] = json.loads(d.pop("evaluation_steps_json", "[]") or "[]")
            out.append(d)
        return out
    finally:
        conn.close()


def decide_intervention(intervention_id: str, action: str, actor: str = "operator", reason: str = "") -> Dict[str, Any]:
    allowed = {"approve", "reject", "execute", "rollback", "cancel"}
    if action not in allowed:
        raise ValueError(f"Unsupported action '{action}'.")

    conn = db.get_conn()
    try:
        row = conn.execute("SELECT * FROM interventions WHERE id = ?", (intervention_id,)).fetchone()
        if not row:
            raise KeyError("Intervention not found.")
        if row["constraint_status"] == "REJECTED" and action in ("approve", "execute"):
            raise ValueError("Blocked by Resident Shield: cannot approve or execute an auto-rejected intervention.")

        status_map = {
            "approve": "approved",
            "reject": "rejected",
            "execute": "executed",
            "rollback": "rolled_back",
            "cancel": "cancelled",
        }
        new_status = status_map[action]
        conn.execute(
            "UPDATE interventions SET status = ?, updated_at = ? WHERE id = ?",
            (new_status, _now(), intervention_id),
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
        corridor_id = row["corridor_id"]
        title = row["title"]
    finally:
        conn.close()

    log_audit(corridor_id, actor, f"INTERVENTION_{new_status.upper()}", f"{title} -> {new_status}", {"id": intervention_id, "reason": reason})
    return {"id": intervention_id, "status": new_status, "title": title, "corridor_id": corridor_id}


# ----------------------- Visitor Sessions & Idempotent Phase Credits -----------------------
def _pick_diversified_option(corridor_id: str) -> Dict[str, Any]:
    """Allocate the least-assigned option to enforce anti-herding diversity floor."""
    conn = db.get_conn()
    try:
        counts = {opt["id"]: 0 for opt in VISITOR_OPTIONS}
        rows = conn.execute(
            "SELECT option_id, COUNT(*) AS cnt FROM visitor_sessions WHERE corridor_id = ? GROUP BY option_id",
            (corridor_id,),
        ).fetchall()
        for r in rows:
            if r["option_id"] in counts:
                counts[r["option_id"]] = int(r["cnt"])
        chosen_id = min(counts.keys(), key=lambda oid: counts[oid])
        return next(o for o in VISITOR_OPTIONS if o["id"] == chosen_id)
    finally:
        conn.close()


def create_visitor_session(corridor_id: str, visitor_label: str = "Visitor") -> Dict[str, Any]:
    sid = f"vis-{uuid.uuid4().hex[:8]}"
    opt = _pick_diversified_option(corridor_id)
    now = _now()
    conn = db.get_conn()
    try:
        conn.execute(
            """
            INSERT INTO visitor_sessions (
                session_id, corridor_id, visitor_label, option_id, option_title,
                delay_min, credits_offered, perk, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
            """,
            (sid, corridor_id, visitor_label.strip()[:40] or "Visitor", opt["id"], opt["title"], opt["delay_min"], opt["credits"], opt["perk"], now, now),
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()
    log_audit(corridor_id, sid, "VISITOR_SESSION_CREATED", f"Assigned '{opt['title']}' via diversity lottery.", {"session_id": sid})
    return get_visitor_session(sid)  # type: ignore[return-value]


def get_visitor_balance(session_id: str) -> int:
    conn = db.get_conn()
    try:
        row = conn.execute("SELECT COALESCE(SUM(amount), 0) AS bal FROM credit_ledger WHERE session_id = ?", (session_id,)).fetchone()
        return int(row["bal"]) if row else 0
    finally:
        conn.close()


def get_visitor_session(session_id: str) -> Optional[Dict[str, Any]]:
    conn = db.get_conn()
    try:
        row = conn.execute("SELECT * FROM visitor_sessions WHERE session_id = ?", (session_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["credit_balance"] = get_visitor_balance(session_id)
        txs = conn.execute(
            "SELECT tx_type, amount, reason, created_at FROM credit_ledger WHERE session_id = ? ORDER BY id DESC LIMIT 15",
            (session_id,),
        ).fetchall()
        d["transactions"] = [dict(t) for t in txs]
        return d
    finally:
        conn.close()


def respond_visitor_session(session_id: str, decision: str) -> Dict[str, Any]:
    """
    Idempotent visitor response: accept | reject | swap_back.
    Accepting twice NEVER double-credits. Swapping back reverses earned credits cleanly!
    """
    if decision not in ("accept", "reject", "swap_back"):
        raise ValueError("Decision must be 'accept', 'reject', or 'swap_back'.")

    conn = db.get_conn()
    try:
        row = conn.execute("SELECT * FROM visitor_sessions WHERE session_id = ?", (session_id,)).fetchone()
        if not row:
            raise KeyError("Visitor session not found.")

        now = _now()
        cid = row["corridor_id"]
        offered = int(row["credits_offered"])
        prev_status = row["status"]
        credit_event = None

        if decision == "accept":
            conn.execute("UPDATE visitor_sessions SET status = 'accepted', updated_at = ? WHERE session_id = ?", (now, session_id))
            try:
                conn.execute(
                    "INSERT INTO credit_ledger (session_id, tx_type, amount, idempotency_key, reason, created_at) VALUES (?, 'EARN', ?, ?, ?, ?)",
                    (session_id, offered, f"earn:{session_id}", f"Accepted {row['option_title']}", now),
                )
                credit_event = f"+{offered} demo credits awarded"
            except sqlite3.IntegrityError:
                credit_event = "Already awarded (duplicate prevented)"
        elif decision == "swap_back":
            conn.execute("UPDATE visitor_sessions SET status = 'swapped_back', updated_at = ? WHERE session_id = ?", (now, session_id))
            # Only reverse if earned and not already reversed
            if prev_status == "accepted":
                try:
                    conn.execute(
                        "INSERT INTO credit_ledger (session_id, tx_type, amount, idempotency_key, reason, created_at) VALUES (?, 'REVERSAL', ?, ?, ?, ?)",
                        (session_id, -offered, f"reverse:{session_id}", f"Swap-back guarantee invoked for {row['option_title']}", now),
                    )
                    credit_event = f"-{offered} demo credits reversed (swap-back)"
                except sqlite3.IntegrityError:
                    credit_event = "Already reversed"
        else:
            conn.execute("UPDATE visitor_sessions SET status = 'rejected', updated_at = ? WHERE session_id = ?", (now, session_id))

        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()

    log_audit(cid, session_id, f"VISITOR_{decision.upper()}", f"Visitor decision: {decision} ({credit_event or 'no credit change'})", {"session_id": session_id})
    return get_visitor_session(session_id)  # type: ignore[return-value]


def redeem_visitor_credits(session_id: str, amount: int, merchant: str = "Demo Local Trader") -> Dict[str, Any]:
    if amount <= 0:
        raise ValueError("Redemption amount must be positive.")
    bal = get_visitor_balance(session_id)
    if amount > bal:
        raise ValueError(f"Insufficient balance ({bal} available, tried to redeem {amount}).")
    conn = db.get_conn()
    try:
        conn.execute(
            "INSERT INTO credit_ledger (session_id, tx_type, amount, idempotency_key, reason, created_at) VALUES (?, 'REDEEM_DEMO', ?, ?, ?, ?)",
            (session_id, -int(amount), f"redeem:{session_id}:{uuid.uuid4().hex[:6]}", f"Simulated demo voucher at {merchant}", _now()),
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()
    return get_visitor_session(session_id)  # type: ignore[return-value]


def get_visitor_stats(corridor_id: str) -> Dict[str, Any]:
    conn = db.get_conn()
    try:
        rows = conn.execute(
            "SELECT status, COUNT(*) AS cnt FROM visitor_sessions WHERE corridor_id = ? GROUP BY status",
            (corridor_id,),
        ).fetchall()
        counts = {"pending": 0, "accepted": 0, "rejected": 0, "swapped_back": 0}
        for r in rows:
            if r["status"] in counts:
                counts[r["status"]] = int(r["cnt"])
        led = conn.execute("SELECT * FROM credit_ledger ORDER BY id DESC LIMIT 20").fetchall()
        return {
            "corridor_id": corridor_id,
            "counts": counts,
            "ledger_recent": [dict(x) for x in led],
        }
    finally:
        conn.close()


# ----------------------- Sensors (ESP32 / Simulated with Dedup) -----------------------
def ingest_sensor_packet(payload: Dict[str, Any]) -> Dict[str, Any]:
    device_id = str(payload.get("device_id", "")).strip()
    corridor_id = str(payload.get("corridor_id", "chandni-chowk-red-fort")).strip()
    node = str(payload.get("node", "main_gate")).strip()
    kind = str(payload.get("kind", "simulated")).strip()
    in_count = max(0.0, float(payload.get("in_count", 0)))
    out_count = max(0.0, float(payload.get("out_count", 0)))
    ts_sec = float(payload.get("timestamp_sec", 75600.0)) % 86400.0
    packet_id = str(payload.get("packet_id") or f"{device_id}:{int(ts_sec)}:{int(in_count)}:{int(out_count)}")
    now = _now()

    if not device_id:
        raise ValueError("device_id is required.")

    conn = db.get_conn()
    duplicate = False
    try:
        conn.execute(
            """
            INSERT INTO sensor_devices (device_id, corridor_id, node, kind, status, total_in, total_out, last_seen)
            VALUES (?, ?, ?, ?, 'online', 0, 0, ?)
            ON CONFLICT(device_id) DO UPDATE SET last_seen = excluded.last_seen, status = 'online', kind = excluded.kind
            """,
            (device_id, corridor_id, node, kind, now),
        )
        try:
            conn.execute(
                "INSERT INTO sensor_packets (packet_id, device_id, corridor_id, timestamp_sec, in_count, out_count, received_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (packet_id, device_id, corridor_id, ts_sec, in_count, out_count, now),
            )
            conn.execute(
                "UPDATE sensor_devices SET total_in = total_in + ?, total_out = total_out + ? WHERE device_id = ?",
                (in_count, out_count, device_id),
            )
        except sqlite3.IntegrityError:
            duplicate = True
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(interventions)").fetchall()]
        if "evaluation_steps_json" not in cols:
            conn.execute("ALTER TABLE interventions ADD COLUMN evaluation_steps_json TEXT NOT NULL DEFAULT '[]'")
        conn.commit()
    finally:
        conn.close()

    if not duplicate and out_count > 0:
        db.insert_events(
            corridor_id,
            [{"timestamp_sec": ts_sec, "node": node, "event_type": "sensor_exit", "count": out_count}],
            source="api",
            pii_stripped=[],
            dp_epsilon=None,
            notes=f"Sensor {device_id} ({kind})",
        )

    return {"device_id": device_id, "packet_id": packet_id, "duplicate": duplicate, "accepted": not duplicate}


def list_sensor_devices() -> List[Dict[str, Any]]:
    conn = db.get_conn()
    try:
        rows = conn.execute("SELECT * FROM sensor_devices ORDER BY last_seen DESC").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()
