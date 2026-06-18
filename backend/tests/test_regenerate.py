from fixtures import make_result
from regenerate import merge_strategies, regenerate_copy


def test_merge_keeps_budgets_replaces_copy():
    old = make_result()["strategies"]
    new = [dict(s, content={"facebook_ad": "NEW"}, total_budget=999,
                budget_allocation={"X": 1}, est_leads=1) for s in old]
    merged = merge_strategies(old, new)
    assert merged[0]["content"]["facebook_ad"] == "NEW"
    assert merged[0]["total_budget"] == 120000
    assert merged[0]["budget_allocation"] == {"Instagram": 80000, "LinkedIn": 40000}
    assert merged[0]["est_leads"] == 120


def test_regenerate_preserves_structure_and_rebuilds_ad_library():
    result = make_result()
    result["campaign_plan"]["weekly_plan"] = [{"week": 1, "phase": "Awareness", "theme": "T",
                                               "creative_brief": "", "strategies": []}]
    out = regenerate_copy(result, brief={"project_name": "Test"})
    assert out["campaign_plan"]["weekly_plan"] == result["campaign_plan"]["weekly_plan"]
    assert out["lead_scores"] == result["lead_scores"]
    assert out["analytics"] == result["analytics"]
    assert [s["total_budget"] for s in out["strategies"]] == [120000, 60000]
    assert len(out["campaign_plan"]["ad_library"]) == 2   # rebuilt from new strategies
    assert len(out["personas"]) == 2 and len(out["email_sequences"]) == 2
