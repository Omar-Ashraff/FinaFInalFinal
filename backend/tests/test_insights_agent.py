"""InsightsAgent mines the user's own data for decision-grade findings.
Every insight must be computed from real fields (no LLM required) and carry
a concrete action."""
from agents.insights_agent import InsightsAgent


def _clusters():
    return [
        {"id": 0, "label": "Ultra-Premium A", "unit_count": 14427,
         "centroid": {"avg_price": 12_000_000, "avg_price_per_sqm": 21_000,
                      "median_price_per_sqm": 20_000, "avg_discount": 2.0}},
        {"id": 1, "label": "Luxury Coastal A", "unit_count": 524,
         "centroid": {"avg_price": 9_000_000, "avg_price_per_sqm": 62_000,
                      "median_price_per_sqm": 60_000, "avg_discount": 14.0}},
        {"id": 2, "label": "Mid Cairo", "unit_count": 1200,
         "centroid": {"avg_price": 3_000_000, "avg_price_per_sqm": 12_500,
                      "median_price_per_sqm": 12_000, "avg_discount": 1.0}},
    ]


def _strategies():
    return [
        {"cluster_id": 0, "persona_name": "Ultra-Premium Buyer", "total_budget": 300_000,
         "est_leads": 500, "avg_cpl": 600, "budget_allocation": {"Instagram": 300_000},
         "market_research": {"location": "Cairo", "avg_price_psm": 15_000, "demand_trend": "+12% YoY"}},
        {"cluster_id": 1, "persona_name": "Luxury Coastal Buyer", "total_budget": 300_000,
         "est_leads": 500, "avg_cpl": 600, "budget_allocation": {"Facebook": 300_000},
         "market_research": {"location": "North Coast", "avg_price_psm": 28_000, "demand_trend": "+18% YoY"}},
        {"cluster_id": 2, "persona_name": "Mid Buyer", "total_budget": 300_000,
         "est_leads": 500, "avg_cpl": 600, "budget_allocation": {"Billboards": 300_000},
         "market_research": {"location": "Cairo", "avg_price_psm": 15_000, "demand_trend": "+12% YoY"}},
    ]


def _run(units=None):
    return InsightsAgent().run(units, _clusters(), _strategies(), analytics={})


def _titles(out):
    return [i["title"] for i in out["insights"]]


def test_concentration_warning_when_one_segment_dominates():
    out = _run()
    hit = [i for i in out["insights"] if "concentration" in i["title"].lower()]
    assert hit and hit[0]["severity"] == "warning"
    assert "89%" in hit[0]["finding"]            # 14427 / 16151
    assert hit[0]["action"]


def test_pricing_compared_to_portfolio_norm_aggregated():
    # portfolio weighted-median psm = 20K (the 14,427-unit cluster dominates)
    out = _run()
    prem = [i for i in out["insights"] if "above your portfolio" in i["title"].lower()]
    assert len(prem) == 1 and prem[0]["severity"] == "warning"
    assert "Luxury Coastal Buyer" in prem[0]["finding"]   # 60K vs 20K norm = 3.0x
    assert "20,000" in prem[0]["finding"]

    val = [i for i in out["insights"] if "value-priced" in i["title"].lower()]
    assert len(val) == 1 and val[0]["severity"] == "opportunity"
    assert "Mid Buyer" in val[0]["finding"]               # 12K vs 20K norm = 0.6x


def test_budget_inventory_mismatch_flagged():
    # cluster 0 holds ~96% of revenue potential but only ~33% of budget
    out = _run()
    mis = [i for i in out["insights"] if "budget" in i["title"].lower() and "match" in i["title"].lower()]
    assert mis and mis[0]["severity"] == "warning"
    assert "Ultra-Premium Buyer" in mis[0]["finding"]


def test_absorption_feasibility_computed():
    out = _run()
    ab = [i for i in out["insights"] if "absorb" in i["title"].lower()]
    assert ab
    # 1500 leads x 4% = 60 reservations vs 16,151 units -> far under 30%
    assert ab[0]["severity"] == "warning"
    assert ab[0]["action"]


def test_discount_distress_flagged():
    out = _run()
    d = [i for i in out["insights"] if "discount" in i["title"].lower()]
    assert d and "Luxury Coastal A" in d[0]["finding"]   # 14% avg discount


def test_outlier_pricing_from_units():
    units = ([{"price_per_sqm": 20_000}] * 96) + ([{"price_per_sqm": 200_000}] * 4)
    out = _run(units=units)
    o = [i for i in out["insights"] if "outlier" in i["title"].lower()]
    assert o and "4" in o[0]["finding"]


def test_no_units_no_crash_and_summary_present():
    out = _run(units=None)
    assert out["summary"]["total_units"] == 16151
    assert out["summary"]["total_budget"] == 900_000
    assert all(set(i) >= {"severity", "title", "finding", "action"} for i in out["insights"])
