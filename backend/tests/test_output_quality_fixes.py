"""Regression tests for output-quality fixes found in real-run review."""
from agents.persona_agent import PersonaAgent
from agents.content_agent import ContentAgent
from agents.analytics_agent import AnalyticsAgent
from agents.lead_scoring_agent import LeadScoringAgent
from agents.research_agent import ResearchAgent


def test_dedupe_catches_hyphen_variants():
    personas = [{"name": "High Net Worth Cairo"}, {"name": "High-Net-Worth Cairo"}]
    out = PersonaAgent._dedupe_names(personas)
    assert out[0]["name"] == "High Net Worth Cairo"
    assert out[1]["name"].endswith("II")


def test_targeting_falls_back_through_cluster_label():
    # unknown LLM name + suffixed cluster label -> curated HNW targeting key
    assert ContentAgent._targeting_key("Ultra-Premium Cairo Elite", "Ultra-Premium B") == "Ultra HNW Buyers"
    # known template names pass straight through
    assert ContentAgent._targeting_key("Luxury Buyers", "") == "Luxury Buyers"


def test_luxury_factor_scales_funnel():
    assert AnalyticsAgent._luxury_factor(65_000_000) == 0.25
    assert AnalyticsAgent._luxury_factor(1_500_000) == 1.0
    opt = AnalyticsAgent()._optimized_scenario(30_000_000, 50_000, 65_000_000)
    assert opt["roi_pct"] < 1500   # was ~10,898% with mass-market rates


def test_revenue_scoring_is_relative_to_portfolio():
    personas = [
        {"name": "Big", "cluster_id": 0, "unit_count": 10_000, "avg_unit_price": 20_000_000, "budget_range": ""},
        {"name": "Small", "cluster_id": 1, "unit_count": 500, "avg_unit_price": 20_000_000, "budget_range": ""},
    ]
    strategies = [{"cluster_id": i, "total_budget": 1_000_000, "est_leads": 1000,
                   "research": {}, "market_research": {}} for i in range(2)]
    scores = {s["persona"]: s["breakdown"]["revenue_opportunity"] for s in LeadScoringAgent().run(personas, strategies)}
    assert scores["Big"] == 30
    assert scores["Small"] == 1       # 5% of the big segment
    assert scores["Big"] > scores["Small"]


def test_competitor_gap_described_from_their_side():
    strategy = {"actual_price_psm": 85_000, "channels": [],
                "market_research": {"location": "North Coast", "avg_price_psm": 85_000}}
    rows = ResearchAgent()._competitor_analysis("North Coast", strategy)
    for r in rows:
        if r["their_psm"] < 85_000 * 0.95:
            assert r["positioning"] == "They're cheaper"
            assert r["pricing_gap"].startswith("-")
