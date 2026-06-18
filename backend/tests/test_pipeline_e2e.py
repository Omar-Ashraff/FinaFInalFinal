"""End-to-end pipeline run on the bundled sample CSV (rule-based, no API key
required) — the exact path a defense-day demo machine exercises."""
import pathlib

from orchestrator import Orchestrator
from regenerate import regenerate_copy
from agents import ReportAgent

SAMPLE = pathlib.Path(__file__).resolve().parents[1] / "data" / "sample_units.csv"


def _run_pipeline():
    return Orchestrator().run(SAMPLE.read_bytes(), "sample_units.csv", weeks=4)


def test_full_run_produces_sim_payload_and_all_sections():
    result = _run_pipeline()
    for key in ("clusters", "personas", "strategies", "lead_scores",
                "campaign_plan", "content", "email_sequences", "analytics",
                "sim_payload", "insights"):
        assert key in result, f"missing {key}"
    assert isinstance(result["insights"].get("insights"), list)
    assert result["insights"]["summary"]["total_units"] > 0
    sp = result["sim_payload"]
    assert len(sp["segments"]) == len(result["strategies"])
    assert sp["total_budget"] > 0
    assert all(s["unit_count"] >= 0 for s in sp["segments"])
    assert abs(sum(s["priority_weight"] for s in sp["segments"]) - 1.0) < 0.02


def test_pdf_generates_from_edited_result():
    result = _run_pipeline()
    result["strategies"][0]["content"]["facebook_ad"] = "USER EDITED AD COPY 123"
    pdf = ReportAgent().run(result)
    assert pdf[:4] == b"%PDF"
    assert len(pdf) > 10_000


def test_regenerate_on_real_result_preserves_overrides():
    result = _run_pipeline()
    # simulate a user budget override
    s0 = result["strategies"][0]
    s0["budget_allocation"] = {k: v * 2 for k, v in s0["budget_allocation"].items()}
    s0["total_budget"] = sum(s0["budget_allocation"].values())
    override = dict(s0["budget_allocation"])

    out = regenerate_copy(result, brief={"project_name": "Demo Towers"})
    assert out["strategies"][0]["budget_allocation"] == override
    assert out["campaign_plan"]["weekly_plan"] == result["campaign_plan"]["weekly_plan"]
    assert len(out["campaign_plan"]["ad_library"]) == len(out["strategies"])
