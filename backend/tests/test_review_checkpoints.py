"""Human-in-the-loop checkpoints: the pipeline pauses at 'personas' and
'budgets', surfaces the intermediate data, and applies the reviewer's edits
before continuing."""
import pathlib

from orchestrator import Orchestrator

SAMPLE = pathlib.Path(__file__).resolve().parents[1] / "data" / "sample_units.csv"


def test_checkpoints_fire_and_edits_apply():
    seen = []

    def reviewer(stage, payload):
        seen.append((stage, payload))
        if stage == "personas":
            assert payload["personas"], "personas payload empty"
            assert "units" not in (payload["clusters"][0] if payload["clusters"] else {}), \
                "raw units must not be shipped to the review UI"
            edits = [None] * len(payload["personas"])
            edits[0] = {"name": "REVIEWED SEGMENT NAME", "messaging_angle": "Reviewed angle."}
            return {"personas": edits}
        if stage == "budgets":
            assert payload["strategies"][0]["budget_allocation"], "budgets payload empty"
            edits = [None] * len(payload["strategies"])
            edits[0] = {ch: 1000 for ch in payload["strategies"][0]["budget_allocation"]}
            return {"budgets": edits}
        return None

    result = Orchestrator().run(SAMPLE.read_bytes(), "sample_units.csv", weeks=4,
                                config={}, review_callback=reviewer)

    assert [s for s, _ in seen] == ["personas", "budgets"]
    assert result["personas"][0]["name"] == "REVIEWED SEGMENT NAME"
    assert result["strategies"][0]["persona_name"] == "REVIEWED SEGMENT NAME"
    s0 = result["strategies"][0]
    assert all(v == 1000 for v in s0["budget_allocation"].values())
    assert s0["total_budget"] == 1000 * len(s0["budget_allocation"])
    assert s0["est_leads"] == int(s0["total_budget"] / max(s0["avg_cpl"], 1))


def test_no_callback_means_no_pauses():
    result = Orchestrator().run(SAMPLE.read_bytes(), "sample_units.csv", weeks=4, config={})
    assert result.get("report_ready") is True
