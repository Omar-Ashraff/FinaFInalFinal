"""
PersonaAgent
------------
Uses Claude (claude-sonnet-4-6) to generate a rich buyer persona
for each cluster. Falls back to a rule-based persona if the API key
is missing or a billing/auth error occurs.
"""

import os
import json
import re
import logging
from typing import Any
from anthropic import Anthropic
from dotenv import load_dotenv
from llm import get_llm_client, extract_json
from .prompts import EGYPTIAN_CONTEXT, format_brief

load_dotenv()
logger = logging.getLogger(__name__)

PERSONA_TYPES = {
    # CRM personas
    "Successful Family":       {"name": "Successful Family",        "age": "35–55", "income": "Upper-Middle"},
    "Stability Seeker":        {"name": "Stability Seeker",         "age": "28–45", "income": "Middle"},
    "Strategic Investor":      {"name": "Strategic Investor",       "age": "30–55", "income": "High"},
    "Elite Tycoon":            {"name": "Elite Tycoon",             "age": "40–65", "income": "Ultra High Net Worth"},
    "Old Money / Aristocrat":  {"name": "Old Money / Aristocrat",   "age": "45–70", "income": "Wealthy Asset-Based"},
    "Global Citizen / Expat":  {"name": "Global Citizen / Expat",   "age": "30–55", "income": "Dollar Earner"},
    # Unit-listing personas
    "Luxury Coastal":          {"name": "Luxury Buyers",            "age": "40–60", "income": "Very High"},
    "Ultra-Premium":           {"name": "Ultra HNW Buyers",         "age": "45–65", "income": "Ultra High"},
    "Premium Cairo":           {"name": "Senior Professionals",     "age": "35–50", "income": "High"},
    "Mid-Market Families":     {"name": "Growing Families",         "age": "30–45", "income": "Upper-Middle"},
    "Investment Units":        {"name": "Real Estate Investors",    "age": "28–55", "income": "Variable"},
    "Affordable Starter":      {"name": "Young Professionals",      "age": "24–35", "income": "Middle"},
    "Budget Entry":            {"name": "First-Time Buyers",        "age": "22–32", "income": "Low"},
}

CHANNEL_MAP = {
    # CRM personas
    "Successful Family":       ["Facebook", "Instagram", "Google Ads", "Billboards"],
    "Stability Seeker":        ["Facebook Ads", "SMS Campaign", "Google Ads", "Telesales"],
    "Strategic Investor":      ["LinkedIn", "Property Forums", "Email", "Top Broker"],
    "Elite Tycoon":            ["VIP Event", "Private Broker", "LinkedIn", "Personal Network"],
    "Old Money / Aristocrat":  ["Private Events", "Referral", "Personal Network", "Premium Display Ads"],
    "Global Citizen / Expat":  ["International Portal", "LinkedIn", "Instagram", "Email"],
    # Unit-listing personas
    "Luxury Buyers":           ["Premium Display Ads", "Influencer Partnerships", "LinkedIn", "Email"],
    "Ultra HNW Buyers":        ["Private Events", "LinkedIn", "Premium Display Ads", "Referrals"],
    "Senior Professionals":    ["LinkedIn", "Google Ads", "Email", "Facebook"],
    "Growing Families":        ["Facebook", "Google Ads", "Instagram", "Billboards"],
    "Real Estate Investors":   ["LinkedIn", "Property Forums", "Email", "Google Ads"],
    "Young Professionals":     ["Instagram", "TikTok", "Google Ads", "Facebook"],
    "First-Time Buyers":       ["TikTok", "Facebook", "Instagram", "Google Ads"],
}


class PersonaAgent:
    """Layer 2 - Buyer Persona Generation."""

    def __init__(self):
        self.client = get_llm_client()   # Anthropic > Gemini > None (rule-based)

    def run(self, clusters: list[dict[str, Any]], brief: dict | None = None) -> list[dict[str, Any]]:
        return self._dedupe_names([self._generate_persona(cluster, brief) for cluster in clusters])

    @staticmethod
    def _dedupe_names(personas: list[dict]) -> list[dict]:
        """Each persona comes from an isolated LLM call, so similar clusters can
        get identical names — which breaks persona-keyed tabs, CSV grouping and
        the ad-library edit sync. Suffix repeats with roman numerals."""
        ROMAN = ["", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"]
        seen: dict[str, int] = {}
        for p in personas:
            name = p.get("name") or "Buyer Persona"
            # normalize so "High-Net-Worth Cairo" and "High Net Worth Cairo" collide
            key = "".join(ch for ch in name.lower() if ch.isalnum())
            n = seen.get(key, 0)
            seen[key] = n + 1
            if n:
                p["name"] = f"{name} {ROMAN[min(n, len(ROMAN) - 1)]}"
        return personas

    # ── private ───────────────────────────────────────────────────────────────

    def _generate_persona(self, cluster: dict, brief: dict | None = None) -> dict:
        label    = cluster.get("label", "Unknown")
        centroid = cluster.get("centroid", {})
        n_units  = cluster.get("unit_count", 0)
        # The location histogram is stored on the centroid (clustering_agent
        # _compute_centroid), NOT on the cluster root — reading the wrong key
        # silently defaulted every persona to "Cairo", even for North-Coast clusters.
        locs     = centroid.get("locations") or cluster.get("locations") or {}
        top_loc  = max(locs, key=locs.get) if locs else "Cairo"

        base     = PERSONA_TYPES.get(label, {"name": label or "General Buyer", "age": "25–55", "income": "Varied"})
        channels = CHANNEL_MAP.get(base["name"], CHANNEL_MAP.get(label, ["Facebook", "Google Ads", "Instagram", "Email"]))

        if self.client:
            return self._llm_persona(cluster, label, centroid, n_units, top_loc, base, channels, brief)
        else:
            return self._rule_persona(cluster, label, centroid, n_units, top_loc, base, channels)

    def _llm_persona(self, cluster, label, centroid, n_units, top_loc, base, channels, brief=None):
        brief_str = format_brief(brief or {})
        prompt = f"""You are a real estate marketing expert in Egypt. Generate a detailed buyer persona JSON for this cluster.

Cluster stats:
- Label: {label}
- Units in cluster: {n_units}
- Average price: {centroid.get('avg_price', 0):,.0f} EGP
- Average area: {centroid.get('avg_area', 0):.0f} sqm
- Average price/sqm: {(centroid.get('median_price_per_sqm') or centroid.get('avg_price_per_sqm', 0)):,.0f} EGP
- Primary location: {top_loc}
- North Coast fraction: {centroid.get('avg_is_north_coast', 0):.0%}
- Average discount: {centroid.get('avg_discount', 0):.1f}%
{f"{chr(10)}{brief_str}" if brief_str else ""}
{EGYPTIAN_CONTEXT}
Rules:
- "name" is a segment archetype of 2-4 words (e.g. "Ultra-Premium Cairo Investor"), NEVER a person's name.
- "messaging_angle" is ONE sentence written TO the buyer, like an ad headline they would read
  (e.g. "Own a rare piece of Cairo's most exclusive skyline.") — never advice about how to market.
- "budget_range" uses digits in the form "10,000,000 - 50,000,000 EGP".

Return ONLY valid JSON with these exact keys:
{{
  "name": "segment archetype name",
  "age_range": "age range",
  "income_level": "income level",
  "description": "2-sentence description of this buyer",
  "motivations": ["motivation1", "motivation2", "motivation3"],
  "pain_points": ["pain1", "pain2"],
  "preferred_channels": {json.dumps(channels)},
  "messaging_angle": "single most effective marketing message",
  "budget_range": "min-max EGP range"
}}"""

        try:
            response = self.client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=600,
                messages=[{"role": "user", "content": prompt}],
            )
            text = response.content[0].text.strip()
            data = extract_json(text)
            if data:
                data["cluster_id"]    = cluster["id"]
                data["cluster_label"] = label
                data["unit_count"]    = n_units
                # numeric cluster facts must survive the LLM hop — downstream
                # revenue scoring, budget estimation, analytics and research
                # pricing comparisons depend on them
                data["avg_unit_price"] = centroid.get("avg_price", 0)
                data["avg_price_per_sqm"] = (centroid.get("median_price_per_sqm")
                                             or centroid.get("avg_price_per_sqm", 0))
                data["primary_location"]   = top_loc
                data["avg_days_on_market"] = centroid.get("avg_days_on_market", 0)
                data["stale_share"]        = centroid.get("stale_share", 0)
                data["pct_ready_to_move"]  = centroid.get("pct_ready_to_move", 0)
                return data
        except Exception as e:
            logger.error(f"[PersonaAgent] Claude API error for cluster '{label}': {e}")

        return self._rule_persona(cluster, label, centroid, n_units, top_loc, base, channels)

    def _rule_persona(self, cluster, label, centroid, n_units, top_loc, base, channels):
        avg_price = centroid.get("avg_price", 0)
        avg_psm   = (centroid.get("median_price_per_sqm") or centroid.get("avg_price_per_sqm", 0))

        descriptions = {
            "Luxury Buyers":        "Affluent buyers seeking premium coastal properties as second homes or lifestyle investments. Prioritise exclusivity, sea views, and resort-style amenities.",
            "Ultra HNW Buyers":     "Ultra-high-net-worth individuals acquiring signature properties for prestige, capital preservation, and lifestyle.",
            "Senior Professionals": "Established Cairo professionals upgrading to premium compounds with strong ROI and quality finishes.",
            "Growing Families":     "Upper-middle-class families seeking spacious units in safe, well-serviced compounds near schools and parks.",
            "Real Estate Investors":"Data-driven investors focused on capital appreciation, rental yield, and advantageous payment plans.",
            "Young Professionals":  "Ambitious young earners buying their first home, sensitive to payment plans and proximity to work hubs.",
        }

        motivations_map = {
            "Luxury Buyers":        ["Lifestyle elevation", "Sea view & exclusivity", "Status symbol"],
            "Ultra HNW Buyers":     ["Capital preservation", "Prestige address", "Bespoke experience"],
            "Senior Professionals": ["Capital growth", "Quality upgrade", "Proximity to work"],
            "Growing Families":     ["Safe community", "School proximity", "Space for family"],
            "Real Estate Investors":["High ROI", "Rental yield", "First-mover pricing"],
            "Young Professionals":  ["Affordable entry", "Flexible payment", "Smart location"],
        }

        name = base["name"]

        # Property purchase budget ranges — 2025 Egyptian market tiers (EGP).
        # Tier definitions:
        #   Low          1.2M –  2.5M   (entry-level, social-housing adjacent)
        #   Middle       3M   –  6M     (mid-market compounds)
        #   Upper-Middle 6M   – 11M     (established compounds, sheikh zayed etc.)
        #   High        11M   – 35M     (premium Cairo, New Capital premium)
        #   Above 35M                   (luxury, coastal, ultra-premium)
        income_budget_map = {
            "Low":                   ( 1_200_000,   2_500_000),
            "Middle":                ( 3_000_000,   6_000_000),
            "Middle Class":          ( 3_000_000,   6_000_000),
            "Upper-Middle":          ( 6_000_000,  11_000_000),
            "High Salary":           ( 6_000_000,  11_000_000),
            "Varied":                ( 6_000_000,  11_000_000),
            "High":                  (11_000_000,  35_000_000),
            "High Disposable Income":(11_000_000,  35_000_000),
            "Variable":              (11_000_000,  35_000_000),
            "Very High":             (35_000_000,  65_000_000),
            "Dollar Earner":         (35_000_000,  80_000_000),
            "Wealthy Asset-Based":   (50_000_000, 120_000_000),
            "Ultra High":            (65_000_000, 160_000_000),
            "Ultra High Net Worth":  (80_000_000, 250_000_000),
        }
        if avg_price > 0:
            budget_range = f"{int(avg_price * 0.8):,} \u2013 {int(avg_price * 1.2):,} EGP"
        else:
            lo, hi = income_budget_map.get(base["income"], (500_000, 3_000_000))
            budget_range = f"{lo:,} \u2013 {hi:,} EGP"

        return {
            "cluster_id":        cluster["id"],
            "cluster_label":     label,
            "name":              name,
            "age_range":         base["age"],
            "income_level":      base["income"],
            "unit_count":        n_units,
            "avg_unit_price":    avg_price,
            "avg_price_per_sqm": (centroid.get("median_price_per_sqm")
                                  or centroid.get("avg_price_per_sqm", 0) or avg_psm),
            "description":       descriptions.get(name, f"Real estate buyers in the {label} segment seeking quality properties in {top_loc}."),
            "motivations":       motivations_map.get(name, ["Value for money", "Location", "Quality"]),
            "pain_points":       ["High prices without clear value", "Lack of transparent information"],
            "preferred_channels":channels,
            "messaging_angle":   f"Tailored proposition for {name} in {top_loc}",
            "budget_range":      budget_range,
            "primary_location":  top_loc,
            "avg_days_on_market":centroid.get("avg_days_on_market", 0),
            "stale_share":       centroid.get("stale_share", 0),
            "pct_ready_to_move": centroid.get("pct_ready_to_move", 0),
        }
