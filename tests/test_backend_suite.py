"""
TAAL Automated Verification Suite
Tests scientific invariants, safety guardrails, persistence, idempotency,
and matched Parallel Realities calculations.
Run with:
    python -m unittest tests/test_backend_suite.py -v
"""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

import db          # noqa: E402
import simulation  # noqa: E402
import store       # noqa: E402
import taal_math   # noqa: E402


class TestTaalScienceAndSafety(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        # Isolate tests inside a temporary SQLite DB so production data/taal.db stays clean
        cls._tmp = tempfile.TemporaryDirectory()
        db.DATA_DIR = Path(cls._tmp.name)
        db.DB_PATH = db.DATA_DIR / "test_taal.db"
        db.init_db()
        store.init_extended_tables()

    @classmethod
    def tearDownClass(cls) -> None:
        cls._tmp.cleanup()

    def test_01_kuramoto_identical_and_uniform(self) -> None:
        identical = taal_math.compute_kuramoto([600.0] * 100, period_sec=3600.0)
        self.assertAlmostEqual(identical["r"], 1.0, places=3)

        uniform = taal_math.compute_kuramoto([i * (3600.0 / 24) for i in range(24)], period_sec=3600.0)
        self.assertLess(uniform["r"], 0.05)

    def test_02_empty_and_insufficient_windows(self) -> None:
        empty = simulation.compute_dpi_diagnostics([], period_sec=3600.0)
        self.assertEqual(empty["status"], "empty_window")
        self.assertEqual(empty["r1"], 0.0)

        tiny = simulation.compute_dpi_diagnostics([10.0, 20.0, 30.0], period_sec=3600.0, min_observations=10)
        self.assertEqual(tiny["status"], "insufficient_data")

    def test_03_bimodal_dpi_cancellation_caught(self) -> None:
        # Two sharp pulses 180° apart cancel in R1, caught by R2 + peak/capacity!
        ts = ([60.0] * 180) + ([1860.0] * 180)
        diag = simulation.compute_dpi_diagnostics(ts, period_sec=3600.0, gate_capacity_per_min=100.0)
        self.assertLess(diag["r1"], 0.1)
        self.assertGreater(diag["r2"], 0.95)
        self.assertTrue(diag["bimodal_cancellation_warning"])

    def test_04_deterministic_replay_and_conservation(self) -> None:
        params = {"crowd_size": 6000, "spread_min": 5.0, "sync_strength": 0.9, "compliance": 0.6, "gate_capacity_per_min": 150}
        r1 = simulation.run_parallel_realities(params, seed=42)
        r2 = simulation.run_parallel_realities(params, seed=42)
        self.assertEqual(r1["baseline"]["metrics"], r2["baseline"]["metrics"])
        self.assertEqual(r1["taal"]["metrics"], r2["taal"]["metrics"])
        self.assertTrue(r1["taal"]["conservation"]["verified"])
        self.assertGreater(r1["taal"]["metrics"]["voluntary_delay_person_min"], 0)

    def test_05_honest_herding_failure_flagged(self) -> None:
        params = {"crowd_size": 6000, "spread_min": 5.0, "sync_strength": 0.9, "compliance": 0.85, "diversity": 0.10, "gate_capacity_per_min": 150}
        res = simulation.run_parallel_realities(params, seed=606)
        self.assertTrue(res["taal"]["metrics"]["herding_risk"])
        self.assertGreater(res["taal"]["metrics"]["hhi"], 0.38)
        self.assertFalse(res["comparison"]["taal_net_beneficial"])

    def test_06_reflexive_solver_convergence_and_oscillation_fallback(self) -> None:
        stable = simulation.solve_reflexive_forecast(0.82, sensitivity=1.5, damping=0.45)
        self.assertTrue(stable["converged"])
        self.assertIsNone(stable["fallback_action"])

        unstable = simulation.solve_reflexive_forecast(0.82, sensitivity=7.5, damping=0.98)
        self.assertFalse(unstable["converged"])
        self.assertIsNotNone(unstable["fallback_action"])

    def test_07_cross_correlation_lag_recovery(self) -> None:
        import math
        up = [20.0 + 180.0 * math.exp(-0.5 * ((t - 25) / 5.0) ** 2) for t in range(120)]
        down = [(up[t - 20] if t >= 20 else 20.0) * 0.8 for t in range(120)]
        res = simulation.estimate_cascade_lag(up, down, max_lag=50, seed=42)
        self.assertTrue(res["sufficient"])
        self.assertAlmostEqual(res["estimated_lag_min"], 20, delta=2)

    def test_08_time_aware_ols_no_leakage(self) -> None:
        import random
        rng = random.Random(7)
        vols, dpis, stresses = [], [], []
        for _ in range(60):
            v = rng.uniform(1000, 6000)
            d = rng.uniform(0.15, 0.90)
            s = 0.01 * v + 150.0 * d + rng.gauss(0, 10)
            vols.append(v); dpis.append(d); stresses.append(s)
        ols = simulation.evaluate_time_aware_ols(vols, dpis, stresses)
        self.assertTrue(ols["sufficient"])
        self.assertGreater(ols["oos_delta_r2"], 0.1)
        self.assertEqual(ols["n_train"] + ols["n_test"], 60)

    def test_09_resident_shield_auto_rejects_and_blocks_approval(self) -> None:
        params = {"crowd_size": 6000, "spread_min": 5.0, "sync_strength": 0.9, "compliance": 0.6, "gate_capacity_per_min": 150, "ambient_temp_c": 46}
        gen = simulation.generate_candidate_interventions(params, seed=42)
        saved = store.store_generated_interventions("chandni-chowk-red-fort", gen["candidates"])
        rejected = [c for c in saved if c["status"] == "auto_rejected"]
        self.assertGreaterEqual(len(rejected), 1)
        with self.assertRaises(ValueError):
            store.decide_intervention(rejected[0]["id"], "approve")

        approved = [c for c in saved if c["status"] == "proposed"]
        self.assertGreaterEqual(len(approved), 1)
        ex = store.decide_intervention(approved[0]["id"], "execute")
        self.assertEqual(ex["status"], "executed")
        rb = store.decide_intervention(approved[0]["id"], "rollback")
        self.assertEqual(rb["status"], "rolled_back")

    def test_10_visitor_idempotency_credits_and_swap_back(self) -> None:
        sess = store.create_visitor_session("chandni-chowk-red-fort", "Tester")
        sid = sess["session_id"]
        offered = sess["credits_offered"]

        s1 = store.respond_visitor_session(sid, "accept")
        s2 = store.respond_visitor_session(sid, "accept")  # duplicate click!
        self.assertEqual(s1["credit_balance"], offered)
        self.assertEqual(s2["credit_balance"], offered)  # NO double credit!

        s3 = store.respond_visitor_session(sid, "swap_back")
        self.assertEqual(s3["credit_balance"], 0)  # reversed cleanly!

        s4 = store.respond_visitor_session(sid, "swap_back")  # duplicate swap-back!
        self.assertEqual(s4["credit_balance"], 0)

    def test_11_sensor_packet_deduplication(self) -> None:
        pkt = {"device_id": "TEST-ESP32-1", "corridor_id": "chandni-chowk-red-fort", "node": "gate_1", "packet_id": "pkt-001", "in_count": 10, "out_count": 50, "timestamp_sec": 75600}
        first = store.ingest_sensor_packet(pkt)
        dup = store.ingest_sensor_packet(pkt)
        self.assertTrue(first["accepted"])
        self.assertFalse(first["duplicate"])
        self.assertFalse(dup["accepted"])
        self.assertTrue(dup["duplicate"])

    def test_12_pii_scrubber_and_scenario_persistence(self) -> None:
        clean, stripped = taal_math.sanitize_pii_keys({"timestamp": "21:00", "count": 50, "phone": "9999999999", "aadhaar": "1234", "email": "a@b.com"})
        self.assertNotIn("phone", clean)
        self.assertNotIn("aadhaar", clean)
        self.assertEqual(set(stripped), {"phone", "aadhaar", "email"})

        saved = store.save_scenario("chandni-chowk-red-fort", "Unit Test Scenario", 77, {"crowd_size": 5100})
        all_s = store.list_scenarios("chandni-chowk-red-fort")
        self.assertTrue(any(s["id"] == saved["id"] for s in all_s))
        self.assertTrue(store.delete_scenario(saved["id"]))

    def test_13_monte_carlo_batch(self) -> None:
        res = simulation.run_monte_carlo_batch({"crowd_size": 6000, "spread_min": 5.0, "compliance": 0.6, "gate_capacity_per_min": 150}, runs=20, base_seed=42)
        self.assertEqual(res["runs"], 20)
        self.assertLessEqual(res["taal_peak_queue"]["p10"], res["taal_peak_queue"]["p50"])
        self.assertLessEqual(res["taal_peak_queue"]["p50"], res["taal_peak_queue"]["p90"])

    def test_14_evaluation_steps_persistence_and_ols_test_points(self) -> None:
        params = {"crowd_size": 6000, "spread_min": 5.0, "sync_strength": 0.9, "compliance": 0.6, "gate_capacity_per_min": 150, "ambient_temp_c": 46}
        par = simulation.run_parallel_realities(params, seed=42)
        self.assertIn("error", par["taal"]["conservation"])
        self.assertLess(par["taal"]["conservation"]["error"], 0.01)

        gen = simulation.generate_candidate_interventions(params, seed=42)
        store.store_generated_interventions("chandni-chowk-red-fort", gen["candidates"])
        listed = store.list_interventions("chandni-chowk-red-fort", limit=10)
        self.assertTrue(len(listed) > 0)
        self.assertEqual(len(listed[0]["evaluation_steps"]), 7)

        import random
        rng = random.Random(11)
        vols, dpis, stresses = [], [], []
        for _ in range(50):
            v = rng.uniform(1000, 5000)
            d = rng.uniform(0.2, 0.85)
            vols.append(v); dpis.append(d); stresses.append(0.01 * v + 120.0 * d + rng.gauss(0, 8))
        ols = simulation.evaluate_time_aware_ols(vols, dpis, stresses)
        self.assertTrue(len(ols["model_a"]["test_points"]) == ols["n_test"])
        self.assertTrue(len(ols["model_b"]["test_points"]) == ols["n_test"])


if __name__ == "__main__":
    unittest.main()
