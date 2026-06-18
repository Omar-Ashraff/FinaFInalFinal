"""
LeadScoringAgent
----------------
Scores and ranks each persona by conversion potential.
Pure rule-based calculation — no LLM needed.
Score (0–100) drives priority badges in the frontend and
can optionally nudge budget allocation toward high-potential segments.
"""

import re
from typing import Any


PRIORITY_LABELS = [
    (80, "HIGH"),
    (60, "MEDIUM-HIGH"),
    (40, "MEDIUM"),
    (0,  "LOW"),
]


class LeadScoringAgent:
    """Layer 5.5 — Lead Priority Scoring."""

    def run(
        self,
        personas:   list[dict[str, Any]],
        strategies: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        paired  = list(zip(personas, strategies))
        # revenue is scored RELATIVE to the portfolio's largest segment, so
        # luxury portfolios don't saturate an absolute cap into a flat ranking
        max_rev = max((p.get("unit_count", 0) or 0) * (p.get("avg_unit_price", 0) or 0)
                      for p, _ in paired) if paired else 0
        results = [self._score(p, s, max_rev) for p, s in paired]
        ranked  = sorted(results, key=lambda x: x["score"], reverse=True)
        for i, r in enumerate(ranked):
            r["rank"] = i + 1
        return ranked

    # ── scoring ───────────────────────────────────────────────────────────────

    def _score(self, persona: dict, strategy: dict, max_rev: float = 0) -> dict:
        bd = {}

        # 1. Revenue opportunity (30 pts) — share of the portfolio's money at stake
        unit_count  = persona.get("unit_count", 0)
        avg_price   = persona.get("avg_unit_price", 0)
        revenue     = unit_count * avg_price
        bd["revenue_opportunity"] = int(30 * revenue / max_rev) if max_rev else 0

        # 2. Budget fit (25 pts) — does unit price land inside buyer's buying power
        bd["budget_fit"] = self._price_fit(avg_price, persona.get("budget_range", ""))

        # 3. Channel efficiency (20 pts) — qualified leads per million EGP of spend
        budget = max(strategy.get("total_budget", 1), 1)
        leads  = strategy.get("est_leads", 0)
        eff    = (leads / budget) * 1_000_000
        bd["channel_efficiency"] = min(20, max(0, int(eff * 3)))

        # 4. Competitive advantage (15 pts) — how much cheaper are we vs competition
        research    = strategy.get("research", {})
        competitors = research.get("competitor_analysis", [])
        bd["competitive_advantage"] = self._comp_score(competitors)

        # 5. Market demand (10 pts) — demand trend growth percentage
        demand_trend = strategy.get("market_research", {}).get("demand_trend", "")
        m = re.search(r"\+(\d+)", demand_trend)
        pct = int(m.group(1)) if m else 5
        bd["market_demand"] = min(10, max(3, pct // 3))

        total = min(100, sum(bd.values()))
        priority = next(label for lo, label in PRIORITY_LABELS if total >= lo)

        return {
            "persona":    persona.get("name", "Unknown"),
            "cluster_id": persona.get("cluster_id"),
            "score":      total,
            "priority":   priority,
            "rank":       0,
            "breakdown":  bd,
            "rationale":  self._rationale(bd, priority),
        }

    def _price_fit(self, avg_price: float, budget_range: str) -> int:
        if not avg_price or not budget_range:
            return 10
        nums = re.findall(r"[\d]+", budget_range.replace(",", ""))
        if len(nums) < 2:
            return 10
        try:
            # Budget range strings look like "6,000,000 – 11,000,000 EGP"
            # or "6M – 11M EGP" — normalise to raw EGP
            scale = 1_000_000 if avg_price > 100_000 else 1
            lo = int(nums[0]) * scale
            hi = int(nums[1]) * scale
            if lo <= avg_price <= hi:
                return 25
            gap = min(abs(avg_price - lo), abs(avg_price - hi)) / max(avg_price, 1)
            if gap < 0.25:
                return 18
            if gap < 0.5:
                return 10
            return 4
        except Exception:
            return 10

    def _comp_score(self, competitors: list) -> int:
        if not competitors:
            return 8
        # pricing_gap format from ResearchAgent: "+15%" = we're 15% more expensive,
        # "-12%" = we're 12% cheaper vs that competitor.
        diffs = []
        for c in competitors:
            m = re.search(r"([+-]?\d+)", c.get("pricing_gap", ""))
            if m:
                diffs.append(int(m.group(1)))
        if not diffs:
            return 8
        avg = sum(diffs) / len(diffs)
        # Negative avg = cheaper on average = strong competitive advantage
        if avg <= -15: return 15
        if avg <= -10: return 12
        if avg <= -5:  return 9
        if avg <=  5:  return 8   # similar pricing
        if avg <= 15:  return 6   # somewhat more expensive
        return 4                   # significantly more expensive

    def _rationale(self, bd: dict, priority: str) -> str:
        top = sorted(bd.items(), key=lambda x: x[1], reverse=True)[:2]
        reasons = [k.replace("_", " ") for k, v in top if v > 0]
        return f"{priority} priority — driven by {' and '.join(reasons)}"
