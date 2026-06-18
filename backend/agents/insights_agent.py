"""InsightsAgent — decision-grade findings mined from the user's OWN data.

Every insight is computed from real fields (unit counts, prices, budgets,
benchmarks) — never hallucinated. An optional LLM pass turns the computed
facts into a short executive narrative; without a key the facts stand alone.

Insight shape: {severity: warning|opportunity|info, title, finding, action}
"""
import logging
from statistics import median
from typing import Any

from llm import get_llm_client

logger = logging.getLogger(__name__)

RESERVATION_RATE = 0.04   # illustrative lead->reservation benchmark, surfaced in copy


class InsightsAgent:
    """Derives portfolio/budget insights after analytics."""

    def __init__(self):
        self.client = get_llm_client()

    def run(self, units, clusters, strategies, analytics=None, lead_scores=None,
            portfolio=None) -> dict[str, Any]:
        clusters   = clusters or []
        strategies = strategies or []
        insights: list[dict] = []

        # 0 ── unsold inventory headline (the thesis) ─────────────────────────
        # The single most important fact in the dataset: how much stock is still
        # unsold, how stale it is, and that we excluded the already-sold units.
        if portfolio and portfolio.get("available_units"):
            val_b = (portfolio.get("unsold_value_egp", 0) or 0) / 1e9
            insights.append({
                "severity": "warning",
                "title": "Unsold inventory to move",
                "finding": (f"{portfolio['available_units']:,} units worth {val_b:,.0f}B EGP are still unsold "
                            f"(avg {portfolio.get('avg_days_on_market', 0)} days on market; "
                            f"{portfolio.get('stale_units_180d', 0):,} stuck 180+ days). "
                            f"{portfolio.get('sold_units', 0):,} already-sold units "
                            f"({portfolio.get('sold_pct', 0):.0f}%) were excluded from this plan."),
                "action": ("Aim budget at the stalest segments first — the Lead Scores tab ranks them by "
                           "days-on-market and capital at stake."),
            })

        total_units  = sum(int(c.get("unit_count", 0) or 0) for c in clusters)
        total_budget = sum(int(s.get("total_budget", 0) or 0) for s in strategies)
        total_leads  = sum(int(s.get("est_leads", 0) or 0) for s in strategies)
        by_cluster   = {c.get("id"): c for c in clusters}

        # 1 ── inventory concentration ────────────────────────────────────────
        if total_units > 0 and clusters:
            top = max(clusters, key=lambda c: c.get("unit_count", 0))
            share = top.get("unit_count", 0) / total_units
            if share >= 0.5:
                insights.append({
                    "severity": "warning",
                    "title": "Inventory concentration risk",
                    "finding": (f"{share:.0%} of all units ({top.get('unit_count', 0):,}) sit in one segment "
                                f"({top.get('label', '?')}). The campaign's success depends almost entirely on it."),
                    "action": ("Give this segment first claim on budget and creative testing, and consider "
                               "re-running the pipeline with more clusters to split it into sharper sub-audiences."),
                })
            elif share >= 0.35:
                insights.append({
                    "severity": "info",
                    "title": "Moderate inventory concentration",
                    "finding": f"{share:.0%} of units sit in {top.get('label', '?')}.",
                    "action": "Watch this segment's CPL weekly — it moves your totals more than any other.",
                })

        # 2 ── segment pricing vs the portfolio's own typical EGP/sqm ─────────
        # Comparing segments to each other (not to external benchmarks, which
        # age fast in EGP terms) keeps this defensible: it is the user's data.
        typical = self._portfolio_typical_psm(clusters)
        if typical > 0:
            premium, value = [], []
            for s in strategies:
                c = by_cluster.get(s.get("cluster_id")) or {}
                cen = c.get("centroid", {}) or {}
                psm = (cen.get("median_price_per_sqm") or cen.get("avg_price_per_sqm")
                       or cen.get("avg_price_psm") or 0)
                if not psm:
                    continue
                ratio = psm / typical
                if ratio >= 1.5:
                    premium.append((s.get("persona_name", "?"), psm, ratio))
                elif ratio <= 0.67:
                    value.append((s.get("persona_name", "?"), psm, ratio))
            if premium:
                premium.sort(key=lambda x: -x[2])
                listed = ", ".join(f"{n} ({p:,.0f} EGP/sqm, {r:.1f}x)" for n, p, r in premium[:3])
                insights.append({
                    "severity": "warning",
                    "title": "Segments priced far above your portfolio norm",
                    "finding": (f"{len(premium)} segment(s) sit well above your portfolio's typical "
                                f"{typical:,.0f} EGP/sqm: {listed}."),
                    "action": ("These need premium-justification creative (finishes, location, payment plan) "
                               "and longer sales cycles — don't judge them on week-2 CPL. "
                               "If the gap looks wrong, audit those listings' price/area data first."),
                })
            if value:
                value.sort(key=lambda x: x[2])
                listed = ", ".join(f"{n} ({p:,.0f} EGP/sqm)" for n, p, _ in value[:3])
                insights.append({
                    "severity": "opportunity",
                    "title": "Value-priced segments in the portfolio",
                    "finding": (f"{len(value)} segment(s) are priced well below your portfolio's typical "
                                f"{typical:,.0f} EGP/sqm: {listed}."),
                    "action": "Lead with price in these segments' ads — a provable advantage that converts fastest.",
                })

        # 3 ── budget vs revenue-at-stake alignment ───────────────────────────
        if total_budget > 0:
            stakes = []
            for s in strategies:
                c = by_cluster.get(s.get("cluster_id")) or {}
                cen = c.get("centroid", {}) or {}
                rev = (c.get("unit_count", 0) or 0) * (cen.get("avg_price", 0) or 0)
                stakes.append((s, rev))
            total_rev = sum(r for _, r in stakes)
            if total_rev > 0:
                worst, gap = None, 0.0
                for s, rev in stakes:
                    diff = rev / total_rev - (s.get("total_budget", 0) / total_budget)
                    if diff > gap:
                        worst, gap = (s, rev), diff
                if worst and gap >= 0.15:
                    s, rev = worst
                    insights.append({
                        "severity": "warning",
                        "title": "Budget does not match revenue at stake",
                        "finding": (f"{s.get('persona_name', '?')} holds {rev / total_rev:.0%} of the revenue "
                                    f"potential ({rev / 1e9:.1f}B EGP) but only "
                                    f"{s.get('total_budget', 0) / total_budget:.0%} of the budget."),
                        "action": ("Shift budget toward it in the Strategy tab, or stress-test the reallocation "
                                   "in the Simulation tab before committing."),
                    })

        # 4 ── absorption feasibility ─────────────────────────────────────────
        if total_units > 0 and total_leads > 0:
            reservations = total_leads * RESERVATION_RATE
            absorption = reservations / total_units
            if absorption < 0.3:
                insights.append({
                    "severity": "warning",
                    "title": "Campaign cannot absorb the inventory",
                    "finding": (f"~{total_leads:,} leads at a {RESERVATION_RATE:.0%} reservation benchmark ≈ "
                                f"{reservations:,.0f} reservations — only {absorption:.1%} of {total_units:,} units."),
                    "action": ("This budget is a first phase, not a sell-out plan: extend the timeline, raise budget, "
                               "or release inventory in phases sized to ~25x your lead volume."),
                })
            elif absorption >= 0.8:
                insights.append({
                    "severity": "opportunity",
                    "title": "Budget can clear most of the inventory",
                    "finding": (f"~{total_leads:,} leads ≈ {reservations:,.0f} reservations vs {total_units:,} units "
                                f"({absorption:.0%} coverage at a {RESERVATION_RATE:.0%} benchmark)."),
                    "action": "Negotiate launch-phase pricing power — scarcity messaging is credible here.",
                })

        # 5 ── discount distress ──────────────────────────────────────────────
        for c in clusters:
            disc = (c.get("centroid", {}) or {}).get("avg_discount", 0) or 0
            if disc >= 10:
                insights.append({
                    "severity": "info",
                    "title": "Heavy discounting detected",
                    "finding": f"{c.get('label', '?')} units carry an average {disc:.0f}% discount.",
                    "action": ("Investigate before advertising: either reposition the price openly "
                               "(an honest hook) or fix the discounting — ads amplify whichever story exists."),
                })

        # 6 ── channel cost concentration ─────────────────────────────────────
        channel_totals: dict[str, float] = {}
        for s in strategies:
            for ch, amt in (s.get("budget_allocation") or {}).items():
                channel_totals[ch] = channel_totals.get(ch, 0) + (amt or 0)
        if channel_totals and total_budget > 0:
            top_ch, top_amt = max(channel_totals.items(), key=lambda kv: kv[1])
            if top_amt / total_budget >= 0.4:
                insights.append({
                    "severity": "info",
                    "title": "Spend concentrated in one channel",
                    "finding": f"{top_ch} takes {top_amt / total_budget:.0%} of the total budget.",
                    "action": ("Test a 20-30% reallocation in the Simulation tab — if clearance holds, "
                               "diversifying reduces dependence on one auction's prices."),
                })

        # 7 ── demand tailwind ────────────────────────────────────────────────
        best = None
        for s in strategies:
            trend = (s.get("market_research", {}) or {}).get("demand_trend", "")
            # Only the legacy "+X% YoY" growth string is a demand-tailwind signal.
            # The real data-derived signal (days-on-market / ready-to-move) must NOT
            # be mis-parsed into a fabricated "demand growing X% YoY" claim.
            if "yoy" not in trend.lower():
                continue
            digits = "".join(ch for ch in trend if ch.isdigit())
            pct = int(digits) if digits else 0
            if pct >= 15 and (best is None or pct > best[1]):
                best = (s, pct)
        if best:
            s, pct = best
            loc = (s.get("market_research", {}) or {}).get("location", "?")
            insights.append({
                "severity": "opportunity",
                "title": "Demand tailwind",
                "finding": f"{loc} demand is growing {pct}% YoY — the strongest market among your segments.",
                "action": f"Front-load {s.get('persona_name', '?')} spend into the Awareness weeks to ride the trend.",
            })

        # 8 ── pricing outliers (needs raw units) ─────────────────────────────
        if units:
            psms = [u.get("price_per_sqm", 0) or 0 for u in units if (u.get("price_per_sqm") or 0) > 0]
            if len(psms) >= 20:
                med = median(psms)
                outliers = [p for p in psms if p > 3 * med or p < med / 3]
                if outliers:
                    insights.append({
                        "severity": "info",
                        "title": "Pricing outliers in the dataset",
                        "finding": (f"{len(outliers)} units ({len(outliers) / len(psms):.1%}) are priced more than 3x "
                                    f"away from the typical {med:,.0f} EGP/sqm."),
                        "action": "Review them before advertising — mispriced listings burn clicks and erode trust.",
                    })

        order = {"warning": 0, "opportunity": 1, "info": 2}
        insights.sort(key=lambda i: order.get(i["severity"], 3))

        summary = {"total_units": total_units, "total_budget": total_budget,
                   "total_leads": total_leads, "segments": len(clusters),
                   "reservation_rate_assumption": RESERVATION_RATE}

        return {"insights": insights, "summary": summary,
                "narrative": self._narrative(insights, summary)}

    @staticmethod
    def _portfolio_typical_psm(clusters) -> float:
        """Weighted median of per-cluster median EGP/sqm — the portfolio norm."""
        pairs = []
        for c in clusters:
            cen = c.get("centroid", {}) or {}
            psm = (cen.get("median_price_per_sqm") or cen.get("avg_price_per_sqm")
                   or cen.get("avg_price_psm") or 0)
            n = int(c.get("unit_count", 0) or 0)
            if psm and n:
                pairs.append((float(psm), n))
        if not pairs:
            return 0.0
        pairs.sort()
        half = sum(n for _, n in pairs) / 2
        acc = 0
        for psm, n in pairs:
            acc += n
            if acc >= half:
                return psm
        return pairs[-1][0]

    # ── optional LLM executive brief, grounded in the computed facts ─────────
    def _narrative(self, insights, summary):
        if not self.client or not insights:
            return None
        facts = "\n".join(f"- [{i['severity']}] {i['title']}: {i['finding']}" for i in insights[:8])
        prompt = (
            "You are a senior Egyptian real-estate marketing strategist. Based ONLY on these "
            f"computed facts about a client's portfolio and campaign plan:\n{facts}\n\n"
            f"Portfolio: {summary['total_units']:,} units, {summary['total_budget']:,} EGP budget, "
            f"~{summary['total_leads']:,} estimated leads.\n"
            "Write a 90-120 word executive brief: what is the single biggest risk, the single "
            "biggest opportunity, and the one move to make this week. Plain text, no headings."
        )
        try:
            resp = self.client.messages.create(model="claude-sonnet-4-6", max_tokens=400,
                                               messages=[{"role": "user", "content": prompt}])
            return resp.content[0].text.strip()
        except Exception as e:
            logger.warning(f"[InsightsAgent] narrative LLM failed: {e}")
            return None
