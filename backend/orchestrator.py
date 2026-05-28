"""
Orchestrator — 9-agent pipeline:
  1. Ingestion   - parse and clean the dataset
  2. Clustering  - ML segmentation into buyer clusters
  3. Persona     - LLM-generated buyer personas per cluster
  4. Strategy    - market research, messaging, seed ad copy
  5. Research    - competitor analysis, channel benchmarks, timing
  6. Campaign    - week-by-week campaign plan with full ad library
  7. Content     - phase-aware copy, targeting lists, video scripts
  8. Analytics   - ROI, revenue forecast, baseline vs optimized
  9. Report      - full branded PDF report of all outputs
"""

from typing import Any, Callable
from agents import (
    IngestionAgent, ClusteringAgent, PersonaAgent,
    StrategyAgent, ResearchAgent, LeadScoringAgent,
    CampaignAgent, ContentAgent, EmailAgent,
    AnalyticsAgent, ReportAgent,
)

STEPS = [
    "ingestion", "clustering", "persona", "strategy",
    "research", "scoring", "campaign", "content",
    "email", "analytics", "report",
]


class Orchestrator:
    def run(
        self,
        file_bytes: bytes,
        filename: str,
        weeks: int = 8,
        status_callback: Callable[[str, int, str], None] | None = None,
        config: dict | None = None,
    ) -> dict[str, Any]:
        config          = config or {}
        clustering_cfg  = config.get("clustering", {})
        strategy_cfg    = config.get("strategy", {})
        content_cfg     = config.get("content", {})
        campaign_cfg    = config.get("campaign", {})
        brief           = config.get("project_brief", {})
        weeks           = campaign_cfg.get("weeks", weeks)  # user override beats caller default

        def notify(step_key: str, message: str):
            if status_callback:
                idx = STEPS.index(step_key) if step_key in STEPS else 0
                status_callback(step_key, idx, message)

        notify("ingestion", "Cleaning and validating dataset...")
        units = IngestionAgent().run(file_bytes, filename)
        notify("ingestion", f"Ingested {len(units)} records successfully.")

        notify("clustering", f"Running K-Means clustering on {len(units)} records...")
        clusters = ClusteringAgent().run(units, n_clusters=clustering_cfg.get("n_clusters"))
        notify("clustering", f"Found {len(clusters)} clusters.")

        notify("persona", "Generating buyer personas with Claude...")
        personas = PersonaAgent().run(clusters, brief=brief)
        notify("persona", f"Personas: {', '.join(p.get('name','?') for p in personas)}")

        notify("strategy", "Building strategy and ad copy with Claude...")
        strategies = StrategyAgent().run(
            personas,
            total_budget=strategy_cfg.get("total_budget"),
            tone=strategy_cfg.get("tone", "balanced"),
            brief=brief,
            refine=strategy_cfg.get("refine", False),
        )
        notify("strategy", f"Strategy ready for {len(strategies)} personas.")

        notify("research", "Running competitor analysis and channel benchmarks...")
        enriched = ResearchAgent().run(strategies, brief=brief)
        notify("research", f"Market intelligence complete for {len(enriched)} personas.")

        notify("scoring", "Scoring and ranking personas by conversion potential...")
        scores = LeadScoringAgent().run(personas, enriched)

        # Rebalance budgets proportionally to lead scores (sqrt-damped to avoid starving any segment)
        enriched = self._rebalance_by_score(enriched, scores)

        # Auto-refine HIGH-priority personas (score >= 80) when global refine is off
        if not strategy_cfg.get("refine"):
            sa       = StrategyAgent()
            high_ids = {s["cluster_id"] for s in scores if s["score"] >= 80}
            tone     = strategy_cfg.get("tone", "balanced")
            if high_ids and sa.client:
                for i, strategy in enumerate(enriched):
                    if strategy.get("cluster_id") in high_ids:
                        enriched[i] = sa.refine_one(strategy, strategy.get("persona_name", ""), tone)

        top = scores[0] if scores else {}
        notify("scoring", f"Top priority: {top.get('persona','?')} (score {top.get('score','?')}/100)")

        notify("campaign", f"Building {weeks}-week campaign plan...")
        campaign_plan = CampaignAgent().run(enriched, units, weeks, brief=brief)
        notify("campaign", f"{weeks}-week plan complete.")

        notify("content", "Generating creative assets and targeting lists...")
        content = ContentAgent().run(
            enriched, campaign_plan,
            formats=content_cfg.get("formats"),
            brief=brief,
        )
        notify("content", f"{content.get('total_assets', 0)} assets produced.")

        notify("email", "Generating email nurture sequences...")
        email_sequences = EmailAgent().run(enriched, brief=brief)
        notify("email", f"Email sequences ready for {len(email_sequences)} personas.")

        notify("analytics", "Calculating ROI projections and revenue forecast...")
        analytics = AnalyticsAgent().run(campaign_plan, enriched)
        notify("analytics", f"Forecast ready - projected ROI: {analytics.get('key_metrics',{}).get('projected_roi','N/A')}")

        full_result = {
            "clusters":        clusters,
            "personas":        personas,
            "strategies":      enriched,
            "lead_scores":     scores,
            "campaign_plan":   campaign_plan,
            "content":         content,
            "email_sequences": email_sequences,
            "analytics":       analytics,
        }

        notify("report", "Generating PDF report...")
        pdf_bytes = ReportAgent().run(full_result)
        notify("report", "PDF report ready for download.")

        return {**full_result, "report_ready": True}

    @staticmethod
    def _rebalance_by_score(strategies: list, scores: list) -> list:
        if len(strategies) <= 1:
            return strategies
        score_map   = {s["cluster_id"]: s["score"] for s in scores}
        # Square-root dampening keeps high scorers ahead without starving low-scorers
        weights     = [max(score_map.get(s.get("cluster_id"), 50), 10) ** 0.5 for s in strategies]
        total_w     = sum(weights)
        total_budget = sum(s.get("total_budget", 0) for s in strategies)
        if total_budget == 0:
            return strategies
        result = []
        for s, w in zip(strategies, weights):
            old_budget  = s.get("total_budget", 1) or 1
            new_budget  = int(total_budget * w / total_w)
            ratio       = new_budget / old_budget
            new_alloc   = {ch: int(v * ratio) for ch, v in s.get("budget_allocation", {}).items()}
            new_leads   = int(new_budget / max(s.get("avg_cpl", 1000), 1))
            result.append({**s, "total_budget": new_budget, "budget_allocation": new_alloc, "est_leads": new_leads})
        return result
