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
from sim_builder import build_sim_payload
from agents import (
    IngestionAgent, ClusteringAgent, PersonaAgent,
    StrategyAgent, ResearchAgent, LeadScoringAgent,
    CampaignAgent, ContentAgent, EmailAgent,
    AnalyticsAgent, InsightsAgent, ReportAgent,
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
        review_callback: Callable[[str, dict], dict | None] | None = None,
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
        units_all = IngestionAgent().run(file_bytes, filename)
        portfolio = self._portfolio_summary(units_all)
        # The whole product is about moving UNSOLD stock — never build a plan
        # around units that are already sold. Market available inventory only.
        available = [u for u in units_all if u.get("is_available", 1)]
        units = available if available else units_all
        if portfolio["sold_units"]:
            notify("ingestion", f"Ingested {len(units_all)} records — marketing {len(units)} available "
                                f"({portfolio['sold_units']:,} already-sold units excluded).")
        else:
            notify("ingestion", f"Ingested {len(units)} records successfully.")

        notify("clustering", f"Running K-Means clustering on {len(units)} records...")
        clusters = ClusteringAgent().run(units, n_clusters=clustering_cfg.get("n_clusters"))
        notify("clustering", f"Found {len(clusters)} clusters.")

        notify("persona", "Generating buyer personas with Claude...")
        personas = PersonaAgent().run(clusters, brief=brief)
        notify("persona", f"Personas: {', '.join(p.get('name','?') for p in personas)}")

        # ── CHECKPOINT 1: "Are these my buyers?" — human reviews/edits the
        # segment foundations before anything is built on top of them.
        if review_callback:
            slim_clusters = [{k: v for k, v in c.items() if k != "units"} for c in clusters]
            edits = review_callback("personas", {"clusters": slim_clusters, "personas": personas})
            if edits and edits.get("personas"):
                EDITABLE = ("name", "messaging_angle", "description", "age_range",
                            "income_level", "budget_range")
                for i, p_edit in enumerate(edits["personas"]):
                    if p_edit and i < len(personas):
                        for k in EDITABLE:
                            v = p_edit.get(k)
                            if isinstance(v, str) and v.strip():
                                personas[i][k] = v.strip()
                personas = PersonaAgent._dedupe_names(personas)
            notify("persona", "Personas approved by reviewer.")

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

        # ── CHECKPOINT 2: "Is this my money split?" — human approves budgets
        # before the calendar, copy and analytics are generated from them.
        if review_callback:
            summary = [{
                "persona_name":      s.get("persona_name"),
                "cluster_id":        s.get("cluster_id"),
                "total_budget":      s.get("total_budget"),
                "budget_allocation": s.get("budget_allocation"),
                "est_leads":         s.get("est_leads"),
                "avg_cpl":           s.get("avg_cpl"),
            } for s in enriched]
            edits = review_callback("budgets", {"strategies": summary, "lead_scores": scores})
            if edits and edits.get("budgets"):
                for i, alloc_edit in enumerate(edits["budgets"]):
                    if alloc_edit and i < len(enriched):
                        alloc = {ch: int(v) for ch, v in alloc_edit.items()
                                 if isinstance(v, (int, float)) and v >= 0}
                        if alloc:
                            total = sum(alloc.values())
                            enriched[i]["budget_allocation"] = alloc
                            enriched[i]["total_budget"]      = total
                            enriched[i]["est_leads"]         = int(total / max(enriched[i].get("avg_cpl", 1000), 1))
            notify("scoring", "Budgets approved by reviewer.")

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

        notify("analytics", "Mining data-driven insights from your portfolio...")
        insights = InsightsAgent().run(units, clusters, enriched,
                                       analytics=analytics, lead_scores=scores,
                                       portfolio=portfolio)

        full_result = {
            "clusters":        clusters,
            "personas":        personas,
            "strategies":      enriched,
            "lead_scores":     scores,
            "campaign_plan":   campaign_plan,
            "content":         content,
            "email_sequences": email_sequences,
            "analytics":       analytics,
            "insights":        insights,
            "portfolio":       portfolio,
        }
        full_result["sim_payload"] = build_sim_payload(full_result)

        notify("report", "Generating PDF report...")
        pdf_bytes = ReportAgent().run(full_result)
        notify("report", "PDF report ready for download.")

        return {**full_result, "report_ready": True}

    @staticmethod
    def _portfolio_summary(units: list) -> dict:
        """Portfolio-level unsold-inventory facts, computed BEFORE sold units are
        dropped — this is the headline the whole thesis rests on."""
        total = len(units)
        avail = [u for u in units if u.get("is_available", 1)]
        sold  = total - len(avail)
        unsold_value = sum(float(u.get("price", 0) or 0) for u in avail)
        doms  = [int(u.get("days_on_market", 0) or 0) for u in avail]
        avg_dom = round(sum(doms) / len(doms)) if doms else 0
        return {
            "total_units":         total,
            "available_units":     len(avail),
            "sold_units":          sold,
            "sold_pct":            round(sold / total * 100, 1) if total else 0.0,
            "unsold_value_egp":    unsold_value,
            "avg_days_on_market":  avg_dom,
            "stale_units_180d":    sum(1 for d in doms if d >= 180),
            "ready_to_move_units": sum(1 for u in avail if u.get("is_ready_to_move", 0)),
        }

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
