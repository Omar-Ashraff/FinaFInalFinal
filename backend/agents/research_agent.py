"""
ResearchAgent
-------------
Enriches each persona strategy with deeper market intelligence:
  - Competitor pricing and positioning analysis
  - Channel ROI benchmarks from market data
  - Location demand forecast and supply constraints
  - Recommended targeting windows and spend timing
Uses rule-based data with optional LLM narrative synthesis.
"""

import os
import json
import re
import logging
from typing import Any
from anthropic import Anthropic
from dotenv import load_dotenv
from llm import get_llm_client
from .prompts import EGYPTIAN_CONTEXT, format_brief

load_dotenv()
logger = logging.getLogger(__name__)

COMPETITOR_DB = {
    "Cairo": {
        "SODIC":          {"avg_psm": 18_000, "strength": "Master-planned compounds, strong brand", "weakness": "Premium pricing, long delivery"},
        "Emaar Misr":     {"avg_psm": 22_000, "strength": "International brand trust, Uptown Cairo", "weakness": "Very high price point"},
        "Mountain View":  {"avg_psm": 14_000, "strength": "Value positioning, multiple locations", "weakness": "Less brand prestige"},
        "Palm Hills":     {"avg_psm": 16_000, "strength": "Established communities, golf courses", "weakness": "Older stock in some compounds"},
    },
    "North Coast": {
        "Hacienda Bay":   {"avg_psm": 32_000, "strength": "Established resort brand, luxury amenities", "weakness": "High service charges"},
        "Marassi":        {"avg_psm": 35_000, "strength": "Emaar brand, Mediterranean design", "weakness": "Ultra-premium pricing"},
        "Telal":          {"avg_psm": 28_000, "strength": "Strong ROI track record", "weakness": "Limited availability"},
    },
    "New Administrative Capital": {
        "SODIC East":     {"avg_psm": 20_000, "strength": "First-mover brand, premium NAC address", "weakness": "Far from existing urban centers"},
        "IL Bosco":       {"avg_psm": 22_000, "strength": "Greenery-led design, strong community", "weakness": "Premium pricing vs NAC average"},
        "Ora (Soleil)":   {"avg_psm": 18_000, "strength": "Infrastructure-led, strong ROI history", "weakness": "Still developing amenities"},
        "Midtown Solo":   {"avg_psm": 14_000, "strength": "Affordable NAC entry, strong rental demand", "weakness": "Lower brand prestige"},
    },
    "Sheikh Zayed": {
        "Beverly Hills":  {"avg_psm": 12_000, "strength": "Established luxury brand, strong secondary market", "weakness": "Older stock, higher maintenance"},
        "Westown":        {"avg_psm": 15_000, "strength": "Mixed-use lifestyle hub, SODIC quality", "weakness": "Traffic and congestion concerns"},
        "Zayed Dunes":    {"avg_psm": 10_000, "strength": "Affordable entry in premium location", "weakness": "Lower brand recognition"},
    },
    "6th of October": {
        "Dreamland":      {"avg_psm": 9_000, "strength": "Established community, affordable pricing", "weakness": "Aging infrastructure"},
        "Hadayek October":{"avg_psm": 8_000, "strength": "Value pricing, government-supported area", "weakness": "Less prestigious address"},
    },
    "Maadi": {
        "Maadi Degla":    {"avg_psm": 13_000, "strength": "Expat-preferred, strong rental yield", "weakness": "Limited new supply"},
        "New Maadi":      {"avg_psm": 11_000, "strength": "Quieter lifestyle, established community", "weakness": "Lower capital appreciation vs New Cairo"},
    },
    "Alexandria": {
        "San Stefano":    {"avg_psm": 14_000, "strength": "Premium sea-view address, strong demand", "weakness": "Limited new development"},
        "Sidi Gaber":     {"avg_psm": 10_000, "strength": "Central, well-connected", "weakness": "Older buildings, congestion"},
        "Borg Al Arab":   {"avg_psm": 7_000,  "strength": "Affordable entry, near New Alamein", "weakness": "Infrastructure still developing"},
    },
}

CHANNEL_ROI = {
    "Facebook":              {"avg_cpl": 600,   "avg_ctr": "2.1%", "lead_quality": "Medium",      "best_for": "Families, middle-market segments"},
    "Instagram":             {"avg_cpl": 800,   "avg_ctr": "3.4%", "lead_quality": "Medium-High", "best_for": "Young professionals, lifestyle aspirants"},
    "Google Ads":            {"avg_cpl": 1200,  "avg_ctr": "5.2%", "lead_quality": "High",        "best_for": "High-intent buyers actively searching"},
    "LinkedIn":              {"avg_cpl": 1500,  "avg_ctr": "1.8%", "lead_quality": "Very High",   "best_for": "Investors, senior professionals, expats"},
    "Email":                 {"avg_cpl": 200,   "avg_ctr": "4.5%", "lead_quality": "High",        "best_for": "Re-engagement, warm pipeline"},
    "WhatsApp":              {"avg_cpl": 300,   "avg_ctr": "8.2%", "lead_quality": "Very High",   "best_for": "Direct conversion, appointment booking"},
    "Private Events":        {"avg_cpl": 6000,  "avg_ctr": "N/A",  "lead_quality": "Ultra High",  "best_for": "UHNW, elite tycoon segments"},
    "Influencer Partnerships":{"avg_cpl": 4000, "avg_ctr": "2.8%", "lead_quality": "Medium",      "best_for": "Brand awareness, luxury positioning"},
}

TIMING_WINDOWS = {
    "Awareness":    {"best_days": "Tue-Thu", "best_hours": "18:00-22:00", "rationale": "Post-work browsing, higher engagement on weekday evenings"},
    "Consideration":{"best_days": "Wed-Sun", "best_hours": "12:00-14:00 & 20:00-23:00", "rationale": "Lunch research and evening deep-dives"},
    "Intent":       {"best_days": "Mon-Wed", "best_hours": "09:00-11:00", "rationale": "Decision-making in morning work hours"},
    "Conversion":   {"best_days": "Thu-Fri", "best_hours": "Flexible - personal outreach", "rationale": "Pre-weekend urgency drives reservations"},
}


class ResearchAgent:
    """Layer 5 - Market Intelligence & Research."""

    def __init__(self):
        self.client = get_llm_client()   # Anthropic > Gemini > None (rule-based)

    def run(self, strategies: list[dict[str, Any]], brief: dict | None = None) -> list[dict[str, Any]]:
        return [self._enrich(strategy, brief) for strategy in strategies]

    def _enrich(self, strategy: dict, brief: dict | None = None) -> dict:
        mr       = strategy.get("market_research", {})
        location = mr.get("location", "Cairo")
        channels = strategy.get("channels", [])
        persona  = strategy.get("persona_name", "Buyer")

        competitor_analysis = self._competitor_analysis(location, strategy)
        channel_benchmarks  = self._channel_benchmarks(channels)
        timing              = self._timing_recommendations()
        narrative           = self._llm_narrative(strategy, competitor_analysis, channel_benchmarks, brief) if self.client else self._rule_narrative(persona, location, competitor_analysis)

        return {
            **strategy,
            "research": {
                "competitor_analysis": competitor_analysis,
                "channel_benchmarks":  channel_benchmarks,
                "timing_windows":      timing,
                "research_narrative":  narrative,
                "data_sources":        ["Egypt Real Estate Market Report 2024", "Competitor public listings", "Digital marketing benchmarks MENA"],
            }
        }

    def _competitor_analysis(self, location: str, strategy: dict) -> list[dict]:
        db = COMPETITOR_DB.get(location, COMPETITOR_DB["Cairo"])
        our_psm = (strategy.get("actual_price_psm")
                   or strategy.get("market_research", {}).get("avg_price_psm", 0) or 0)
        results = []
        for name, data in db.items():
            entry = {
                "competitor":     name,
                "their_strength": data["strength"],
                "their_weakness": data["weakness"],
            }
            # Only show a numeric price gap when our data is on the SAME scale as the
            # market reference. A cross-scale comparison (e.g. synthetic-inflated
            # EGP/sqm vs the reference) would produce a meaningless "-90% cheaper" —
            # so suppress the number rather than present a fabricated gap.
            their = data["avg_psm"]
            if our_psm and 0.3 <= (their / our_psm) <= 3.5:
                gap = ((their - our_psm) / our_psm) * 100
                entry["their_psm"]   = their
                entry["our_psm"]     = int(our_psm)
                entry["pricing_gap"] = f"{gap:+.0f}%"
                entry["positioning"] = ("They're cheaper" if gap < -5
                                        else "They're pricier" if gap > 5 else "Similar pricing")
            else:
                entry["positioning"] = "Qualitative comparison"
            results.append(entry)
        return results

    def _channel_benchmarks(self, channels: list) -> list[dict]:
        results = []
        for ch in channels:
            if ch in CHANNEL_ROI:
                b = CHANNEL_ROI[ch]
                results.append({"channel": ch, **b})
        return results

    def _timing_recommendations(self) -> dict:
        return TIMING_WINDOWS

    def _llm_narrative(self, strategy, competitors, benchmarks, brief=None) -> str:
        top_comp  = competitors[0] if competitors else {}
        brief_str = format_brief(brief or {})
        prompt = f"""You are a real estate market analyst in Egypt. Write a 3-sentence market intelligence summary for this campaign.
{f"{chr(10)}{brief_str}" if brief_str else ""}
{EGYPTIAN_CONTEXT}
Persona: {strategy.get('persona_name')}
Location: {strategy.get('market_research', {}).get('location', 'Cairo')}
Inventory signal: {strategy.get('market_research', {}).get('demand_trend', 'mixed')}
Top competitor: {top_comp.get('competitor', 'N/A')} — strength: {top_comp.get('their_strength', 'N/A')}; weakness we can exploit: {top_comp.get('their_weakness', 'N/A')}
Our segment avg price/sqm: {strategy.get('market_research', {}).get('avg_price_psm', 0):,} EGP

Write exactly 3 sentences grounded ONLY in the facts above (do not invent growth %, prices, or sales figures):
(1) the market opportunity for this segment, (2) competitive positioning vs the named competitor, (3) recommended focus.
Return ONLY the narrative text, no JSON."""
        try:
            response = self.client.messages.create(
                model="claude-sonnet-4-6", max_tokens=300,
                messages=[{"role": "user", "content": prompt}],
            )
            return response.content[0].text.strip()
        except Exception as e:
            logger.error(f"[ResearchAgent] Claude error: {e}")
        return self._rule_narrative(strategy.get("persona_name",""), strategy.get("market_research",{}).get("location","Cairo"), competitors)

    def _rule_narrative(self, persona, location, competitors) -> str:
        top = competitors[0] if competitors else {}
        return (
            f"The {location} market has live, addressable inventory that rewards "
            f"well-targeted campaigns over broad spend. "
            f"Against the leading competitor {top.get('competitor','in the market')}, "
            f"our offering presents a clear {top.get('positioning','competitive').lower()} value proposition "
            f"with differentiated strengths: {top.get('their_weakness','limited by their constraints')}. "
            f"The {persona} segment responds best to direct-response and high-trust channels; "
            f"prioritise quality leads over volume and nurture aggressively through conversion."
        )
