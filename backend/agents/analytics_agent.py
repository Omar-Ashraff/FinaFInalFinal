"""
AnalyticsAgent
--------------
Performance Metrics & Revenue Forecasting:
  - Baseline vs AI-Optimized scenario comparison
  - Revenue forecast (conservative / base / optimistic)
  - ROI, CPA, conversion rate projections
  - Payback period and break-even analysis
"""

import logging
from typing import Any

logger = logging.getLogger(__name__)

CONVERSION_BENCHMARKS = {
    "Awareness":    0.025,
    "Consideration":0.045,
    "Intent":       0.080,
    "Conversion":   0.150,
}

BASELINE_ASSUMPTIONS = {
    "lead_to_visit_rate":        0.18,
    "visit_to_reservation_rate": 0.08,
    "reservation_to_sale_rate":  0.65,
    "avg_commission_pct":        0.025,
    "baseline_cpl":              2500,
    "baseline_conversion_rate":  0.012,
}

AI_UPLIFT = {
    "lead_to_visit_rate":        0.28,
    "visit_to_reservation_rate": 0.14,
    "reservation_to_sale_rate":  0.72,
    "cpl_reduction_pct":         0.38,
    "conversion_rate_lift_pct":  0.42,
}


class AnalyticsAgent:
    """Layer 7 - Performance Metrics & Revenue Forecasting."""

    def run(self, campaign_plan: dict[str, Any], strategies: list[dict[str, Any]]) -> dict[str, Any]:
        total_budget  = campaign_plan.get("total_budget", 0)
        total_leads   = campaign_plan.get("total_est_leads", 0)
        weeks         = campaign_plan.get("total_weeks", 8)
        personas      = len(strategies)
        avg_unit_price= self._avg_unit_price(strategies)

        baseline   = self._baseline_scenario(total_budget, avg_unit_price)
        optimized  = self._optimized_scenario(total_budget, total_leads, avg_unit_price)
        uplift     = self._calculate_uplift(baseline, optimized)
        forecast   = self._revenue_forecast(optimized, avg_unit_price)
        weekly     = self._weekly_metrics(total_budget, total_leads, weeks)
        per_persona= self._per_persona_metrics(strategies)

        return {
            "total_budget":        total_budget,
            "total_est_leads":     total_leads,
            "avg_unit_price":      avg_unit_price,
            "baseline_scenario":   baseline,
            "optimized_scenario":  optimized,
            "uplift":              uplift,
            "revenue_forecast":    forecast,
            "weekly_metrics":      weekly,
            "per_persona_metrics": per_persona,
            "key_metrics": {
                "projected_roi":         f"{optimized['roi_pct']:.0f}%",
                "projected_reservations":optimized["reservations"],
                "projected_revenue":     optimized["projected_revenue"],
                "cost_per_lead":         optimized["cpl"],
                "cost_per_reservation":  optimized["cost_per_reservation"],
                "payback_weeks":         self._payback_weeks(total_budget, optimized["projected_revenue"], weeks),
            },
        }

    def _avg_unit_price(self, strategies: list) -> int:
        prices = []
        for s in strategies:
            actual = s.get("avg_unit_price", 0)
            if actual > 0:
                prices.append(actual)
            else:
                # Fallback: PSM × assumed 120 sqm when no real price is available
                psm = s.get("market_research", {}).get("avg_price_psm", 15_000)
                prices.append(psm * 120)
        return int(sum(prices) / len(prices)) if prices else 3_000_000

    def _baseline_scenario(self, budget: int, unit_price: int) -> dict:
        b         = BASELINE_ASSUMPTIONS
        leads     = int(budget / b["baseline_cpl"])
        visits    = int(leads * b["lead_to_visit_rate"])
        reserves  = int(visits * b["visit_to_reservation_rate"])
        sales     = int(reserves * b["reservation_to_sale_rate"])
        revenue   = int(sales * unit_price * b["avg_commission_pct"])
        roi       = ((revenue - budget) / budget * 100) if budget else 0
        return {
            "label":               "Baseline (Traditional Marketing)",
            "total_spend":         budget,
            "leads":               leads,
            "site_visits":         visits,
            "reservations":        reserves,
            "sales":               sales,
            "projected_revenue":   revenue,
            "roi_pct":             roi,
            "cpl":                 b["baseline_cpl"],
            "conversion_rate":     f"{b['baseline_conversion_rate']*100:.1f}%",
            "cost_per_reservation":int(budget / max(reserves, 1)),
        }

    def _optimized_scenario(self, budget: int, leads: int, unit_price: int) -> dict:
        b         = BASELINE_ASSUMPTIONS
        ai        = AI_UPLIFT
        visits    = int(leads * ai["lead_to_visit_rate"])
        reserves  = int(visits * ai["visit_to_reservation_rate"])
        sales     = int(reserves * ai["reservation_to_sale_rate"])
        revenue   = int(sales * unit_price * b["avg_commission_pct"])
        roi       = ((revenue - budget) / budget * 100) if budget else 0
        cpl       = int(budget / max(leads, 1))
        conv_rate = reserves / max(leads, 1)
        return {
            "label":               "AI-Optimized (MARKESTATE)",
            "total_spend":         budget,
            "leads":               leads,
            "site_visits":         visits,
            "reservations":        reserves,
            "sales":               sales,
            "projected_revenue":   revenue,
            "roi_pct":             roi,
            "cpl":                 cpl,
            "conversion_rate":     f"{conv_rate*100:.1f}%",
            "cost_per_reservation":int(budget / max(reserves, 1)),
        }

    def _calculate_uplift(self, baseline: dict, optimized: dict) -> dict:
        def pct(a, b): return f"+{((a-b)/max(b,1)*100):.0f}%" if a >= b else f"{((a-b)/max(b,1)*100):.0f}%"
        return {
            "leads_uplift":        pct(optimized["leads"],        baseline["leads"]),
            "visits_uplift":       pct(optimized["site_visits"],  baseline["site_visits"]),
            "reservations_uplift": pct(optimized["reservations"],  baseline["reservations"]),
            "revenue_uplift":      pct(optimized["projected_revenue"], baseline["projected_revenue"]),
            "roi_uplift":          pct(optimized["roi_pct"],      baseline["roi_pct"]),
            "cpl_improvement":     pct(baseline["cpl"],           optimized["cpl"]),
        }

    def _revenue_forecast(self, optimized: dict, unit_price: int) -> dict:
        base_rev  = optimized["projected_revenue"]
        return {
            "conservative": int(base_rev * 0.65),
            "base":         base_rev,
            "optimistic":   int(base_rev * 1.45),
            "currency":     "EGP",
            "basis":        "Commission revenue (2.5% of unit sale price)",
        }

    def _weekly_metrics(self, budget: int, leads: int, weeks: int) -> list[dict]:
        weekly_spend = budget // weeks
        phase_leads  = [0.08, 0.10, 0.14, 0.16, 0.14, 0.12, 0.14, 0.12]
        result       = []
        cumulative   = 0
        for i in range(weeks):
            w_fraction = phase_leads[i % len(phase_leads)]
            w_leads    = int(leads * w_fraction)
            cumulative += w_leads
            result.append({
                "week":            i + 1,
                "spend":           weekly_spend,
                "est_leads":       w_leads,
                "cumulative_leads":cumulative,
            })
        return result

    def _per_persona_metrics(self, strategies: list) -> list[dict]:
        results = []
        for s in strategies:
            budget    = s.get("total_budget", 0)
            leads     = s.get("est_leads", 0)
            reserves  = int(leads * AI_UPLIFT["lead_to_visit_rate"] * AI_UPLIFT["visit_to_reservation_rate"])
            results.append({
                "persona":       s.get("persona_name",""),
                "budget":        budget,
                "est_leads":     leads,
                "est_visits":    int(leads * AI_UPLIFT["lead_to_visit_rate"]),
                "est_reservations": reserves,
                "cpl":           int(budget / max(leads, 1)),
                "cost_per_reservation": int(budget / max(reserves, 1)),
            })
        return results

    def _payback_weeks(self, budget: int, revenue: int, weeks: int) -> str:
        if revenue <= 0:
            return "N/A"
        weekly_rev = revenue / weeks
        payback    = budget / max(weekly_rev, 1)
        return f"{payback:.1f} weeks"
