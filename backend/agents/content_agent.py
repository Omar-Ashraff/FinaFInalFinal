"""
ContentAgent
------------
Creative Production - Layer 7 (after CampaignAgent).
Adapts messaging from Strategy to each campaign phase and generates:
  - Phase-aware ad copy variants (Awareness vs Conversion tone differs)
  - Extended 60-sec video scripts with full scene-by-scene breakdown
  - Multi-caption Instagram variants per persona
  - Facebook/Google/LinkedIn targeting lists (audience segments, keywords, filters)
  - WhatsApp sequence (3-message drip, not just a single broadcast)
  - Targeting lists for digital ad platforms
Uses Claude if available; rule-based fallback otherwise.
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

# ── Targeting database ────────────────────────────────────────────────────────

FACEBOOK_INTERESTS = {
    "Luxury Buyers": [
        "Luxury real estate", "Yacht ownership", "Private aviation", "High-end interior design",
        "Forbes", "Bloomberg", "Golf", "Five-star hotels", "Sotheby's International Realty",
    ],
    "Ultra HNW Buyers": [
        "Ultra high net worth", "Private banking", "Art collecting", "Luxury brands",
        "Private equity", "Christie's", "Rolls-Royce", "Hermès",
    ],
    "Senior Professionals": [
        "Real estate investment", "Business management", "Leadership", "Financial planning",
        "The Economist", "Harvard Business Review", "Property investment", "Compound living",
    ],
    "Growing Families": [
        "Family activities", "Parenting", "International schools Egypt", "Compound lifestyle",
        "Family home", "Child education", "Safe neighborhoods", "Family travel",
    ],
    "Real Estate Investors": [
        "Real estate investing", "Stock market", "Rental properties", "Passive income",
        "Madaain Property", "SODIC", "Property portals", "ROI", "Capital gains",
    ],
    "Young Professionals": [
        "Career development", "Startup culture", "Urban living", "Personal finance",
        "Millennial lifestyle", "First home buyer", "Coworking spaces", "Fintech",
    ],
    "Successful Family": [
        "Family lifestyle", "Premium schools", "Home ownership", "Community living",
        "Egyptian real estate", "Family investment", "Residential compounds",
    ],
    "Elite Tycoon": [
        "Business magnate", "Private wealth", "Philanthropy", "Trophy assets",
        "Ultra luxury", "Exclusive memberships", "VIP experiences",
    ],
}

GOOGLE_KEYWORDS = {
    "Luxury Buyers": [
        "luxury beachfront villas Egypt", "North Coast premium units", "exclusive resort properties",
        "buy villa Hacienda Bay", "luxury sea view apartments North Coast",
    ],
    "Ultra HNW Buyers": [
        "ultra luxury properties Egypt", "signature villas Egypt", "most expensive homes Cairo",
        "private compound Egypt luxury",
    ],
    "Senior Professionals": [
        "premium compound units Cairo", "investment apartments New Cairo", "buy apartment compound",
        "real estate Cairo professionals",
    ],
    "Growing Families": [
        "family compound apartment Cairo", "buy apartment near school Egypt",
        "safe compound Cairo families", "spacious apartment compound Egypt",
    ],
    "Real Estate Investors": [
        "real estate investment Egypt", "high yield property Egypt", "buy off-plan Cairo",
        "ROI real estate Egypt 2024", "rental property investment Cairo",
    ],
    "Young Professionals": [
        "first home buyer Cairo", "affordable apartment Egypt", "studio apartment New Cairo",
        "10% down payment apartment Egypt",
    ],
    "Successful Family": [
        "mid-market compound Cairo", "family apartment Egypt buy", "residential compound Cairo",
    ],
    "Elite Tycoon": [
        "ultra premium villas Egypt", "penthouse Cairo", "trophy property Egypt",
    ],
}

LINKEDIN_FILTERS = {
    "Luxury Buyers":        {"job_titles": ["CEO", "Managing Director", "Chairman"], "industries": ["Finance", "Oil & Gas", "Construction"], "seniority": ["C-Suite", "Partner"]},
    "Ultra HNW Buyers":     {"job_titles": ["Founder", "Board Member", "Chairman"], "industries": ["Banking", "Private Equity", "Holding Companies"], "seniority": ["C-Suite", "Owner"]},
    "Senior Professionals": {"job_titles": ["Director", "VP", "General Manager", "Head of"], "industries": ["Technology", "Healthcare", "Banking", "Engineering"], "seniority": ["Director", "VP"]},
    "Growing Families":     {"job_titles": ["Manager", "Engineer", "Doctor", "Consultant"], "industries": ["Healthcare", "Engineering", "Education", "FMCG"], "seniority": ["Manager", "Senior"]},
    "Real Estate Investors":{"job_titles": ["Investor", "Portfolio Manager", "Entrepreneur", "CFO"], "industries": ["Finance", "Real Estate", "Investment"], "seniority": ["Director", "C-Suite", "Owner"]},
    "Young Professionals":  {"job_titles": ["Engineer", "Analyst", "Marketing Manager", "Software Developer"], "industries": ["Technology", "Banking", "Media", "Consulting"], "seniority": ["Entry Level", "Senior", "Manager"]},
    "Successful Family":    {"job_titles": ["Manager", "Director", "Business Owner"], "industries": ["Trade", "Manufacturing", "Retail", "Services"], "seniority": ["Manager", "Director"]},
    "Elite Tycoon":         {"job_titles": ["CEO", "Chairman", "Founder", "Owner"], "industries": ["Conglomerates", "Finance", "Real Estate", "Energy"], "seniority": ["C-Suite", "Owner", "Partner"]},
}

PHASE_TONE = {
    "Awareness":    "aspirational and emotional — paint the dream, no hard sell",
    "Consideration":"informative and benefit-led — answer objections, build desire",
    "Intent":       "specific and urgent — pricing, payment plans, limited availability",
    "Conversion":   "direct and personal — one clear action, remove all friction",
    "Retention":    "warm and reassuring — progress updates, community belonging",
    "Reactivation": "re-ignite curiosity — new angle, new offer, FOMO",
}


class ContentAgent:
    """Layer 7 - Creative Production & Targeting."""

    def __init__(self):
        self.client = get_llm_client()   # Anthropic > Gemini > None (rule-based)

    def run(
        self,
        strategies: list[dict[str, Any]],
        campaign_plan: dict[str, Any],
        formats: list[str] | None = None,
        brief: dict | None = None,
    ) -> dict[str, Any]:
        if formats is None:
            formats = ["video", "whatsapp", "instagram"]
        phases  = [p["phase"] for p in campaign_plan.get("phases", [])]
        library = [self._produce(s, phases, formats, brief) for s in strategies]
        return {
            "total_personas":   len(library),
            "phases_covered":   phases,
            "content_library":  library,
            "total_assets":     sum(self._count_assets(c) for c in library),
        }

    # ── per-persona production ────────────────────────────────────────────────

    def _produce(self, strategy: dict, phases: list, formats: list, brief: dict | None = None) -> dict:
        persona  = strategy.get("persona_name", "Buyer")
        name     = persona
        msg      = strategy.get("messaging", {})
        channels = strategy.get("channels", [])

        loc        = (strategy.get("market_research", {}) or {}).get("location", "")
        targeting  = self._build_targeting(name, channels, strategy.get("cluster_label", ""), loc)
        phase_copy = self._build_phase_copy(strategy, phases, brief)
        video      = self._build_video_script(strategy, brief)   if "video"    in formats else None
        whatsapp   = self._build_whatsapp_sequence(strategy) if "whatsapp" in formats else []
        captions   = self._build_instagram_variants(strategy) if "instagram" in formats else []

        return {
            "persona":          persona,
            "cluster_id":       strategy.get("cluster_id"),
            "targeting":        targeting,
            "phase_copy":       phase_copy,
            "video_script":     video,
            "whatsapp_sequence":whatsapp,
            "instagram_variants":captions,
            "messaging":        msg,
            "channels":         channels,
        }

    # ── targeting lists ───────────────────────────────────────────────────────

    @staticmethod
    def _targeting_key(persona_name: str, cluster_label: str) -> str:
        if persona_name in FACEBOOK_INTERESTS:
            return persona_name
        from .persona_agent import PERSONA_TYPES
        label = (cluster_label or "").strip()
        meta = PERSONA_TYPES.get(label)
        if meta is None:  # labels may carry suffixes, e.g. "Ultra-Premium A"
            for lbl, m in PERSONA_TYPES.items():
                if label.startswith(lbl):
                    meta = m
                    break
        base = (meta or {}).get("name", "")
        return base if base in FACEBOOK_INTERESTS else persona_name

    def _build_targeting(self, persona_name: str, channels: list, cluster_label: str = "", location: str = "") -> dict:
        # LLM-generated persona names never match the curated targeting tables;
        # fall back through the cluster label's archetype so ultra-premium
        # segments get HNW interests/filters instead of the generic set.
        key = self._targeting_key(persona_name, cluster_label)
        fb_interests = FACEBOOK_INTERESTS.get(key, [
            "Real estate Egypt", "Home ownership", "Property investment",
        ])
        google_kws   = GOOGLE_KEYWORDS.get(key, [
            "buy property Egypt", "real estate Cairo",
        ])
        linkedin     = LINKEDIN_FILTERS.get(key, {
            "job_titles": ["Manager", "Director"],
            "industries": ["Finance", "Real Estate"],
            "seniority":  ["Manager", "Director"],
        })

        return {
            "facebook": {
                "interests":       fb_interests,
                "age_range":       self._age_from_persona(persona_name),
                "location":        self._geo_targets(location, cluster_label),
                "lookalike_source":"Past buyers and high-intent leads list",
                "custom_audiences":["Website visitors 180d", "Video viewers 75%+", "Lead form openers"],
            },
            "google": {
                "keywords":        google_kws,
                "match_types":     "Phrase and exact match priority",
                "negative_kws":    ["free", "cheap", "rent", "rental", "secondhand"],
                "audiences":       ["In-market: Real Estate", "Custom intent based on keyword list"],
            },
            "linkedin": linkedin,
            "tiktok": {
                "interests":       ["Real Estate", "Interior Design", "Finance", "Lifestyle"],
                "age_range":       "24-40",
                "behavioral":      ["Engaged with real estate content", "Financial services users"],
            },
        }

    @staticmethod
    def _geo_targets(location: str, cluster_label: str) -> list:
        """Data-driven ad geo: coastal segments target the coast, others target
        their real zone + nearby demand hubs — never a blanket Cairo list."""
        loc = (location or "").lower()
        lbl = (cluster_label or "").lower()
        if "coast" in lbl or any(k in loc for k in ["coast", "gouna", "sahel", "sokhna", "alamein", "marina"]):
            return ["North Coast", "El Gouna", "Sahel", "Cairo (summer buyers)"]
        if location:
            return list(dict.fromkeys([location, "New Cairo", "Sheikh Zayed", "New Capital"]))[:5]
        return ["Cairo", "Giza", "New Cairo", "Sheikh Zayed"]

    def _age_from_persona(self, name: str) -> str:
        ages = {
            "Young Professionals": "24-34", "Growing Families": "30-45",
            "Senior Professionals": "35-54", "Real Estate Investors": "28-55",
            "Successful Family": "35-55", "Elite Tycoon": "40-65",
            "Luxury Buyers": "40-60", "Ultra HNW Buyers": "45-65",
        }
        return ages.get(name, "28-55")

    # ── phase-aware ad copy ───────────────────────────────────────────────────

    def _build_phase_copy(self, strategy: dict, phases: list, brief: dict | None = None) -> list[dict]:
        results = []
        for phase in phases:
            if self.client:
                copy = self._llm_phase_copy(strategy, phase, brief)
            else:
                copy = self._rule_phase_copy(strategy, phase)
            results.append({"phase": phase, **copy})
        return results

    def _llm_phase_copy(self, strategy: dict, phase: str, brief: dict | None = None) -> dict:
        persona   = strategy.get("persona_name", "Buyer")
        msg       = strategy.get("messaging", {})
        mr        = strategy.get("market_research", {})
        tone      = PHASE_TONE.get(phase, "balanced")
        brief_str = format_brief(brief or {})
        loc   = mr.get("location", "Egypt")
        psm   = strategy.get("actual_price_psm", 0) or mr.get("avg_price_psm", 0) or 0
        ready = mr.get("pct_ready_to_move", 0) or 0
        dom   = mr.get("avg_days_on_market", 0) or 0
        facts = (f"- Location: {loc}\n- Average price per sqm: {psm:,.0f} EGP\n"
                 f"- Ready-to-move share: {ready:.0%}\n- Average days on market: {dom:.0f}")
        prompt = f"""You are a real estate copywriter in Egypt. Write phase-specific ad copy.
{f"{chr(10)}{brief_str}" if brief_str else ""}
{EGYPTIAN_CONTEXT}
Persona: {persona}
Campaign Phase: {phase}
Tone for this phase: {tone}
Emotional angle: {msg.get('emotional', '')}
Rational angle: {msg.get('rational', '')}

REAL FIGURES FOR THIS SEGMENT (the ONLY numbers you may cite):
{facts}

STRICT RULES — graduation-defense demo, fabricated data will be caught:
- Use ONLY the real figures above. Do NOT invent unit counts ("only 20 units left"),
  reservation/sold %, price-increase %, ROI, or deadlines ("closing Friday"). Omit any number you lack.
- The location must be {loc}.

Return ONLY valid JSON:
{{
  "headline": "punchy 8-word headline for this phase",
  "body":     "40-50 word body copy matching the phase tone exactly, no invented scarcity",
  "cta":      "4-6 word call to action button text"
}}"""
        try:
            resp  = self.client.messages.create(
                model="claude-sonnet-4-6", max_tokens=400,
                messages=[{"role": "user", "content": prompt}],
            )
            data  = extract_json(resp.content[0].text.strip())
            if data:
                return data
        except Exception as e:
            logger.error(f"[ContentAgent] Claude error (phase copy {phase}): {e}")
        return self._rule_phase_copy(strategy, phase)

    def _rule_phase_copy(self, strategy: dict, phase: str) -> dict:
        persona = strategy.get("persona_name", "Buyer")
        msg     = strategy.get("messaging", {})
        copies  = {
            "Awareness": {
                "headline": f"A new standard of living awaits",
                "body":     msg.get("emotional", "Discover the life you deserve.") + " Be the first to experience it.",
                "cta":      "Explore the development",
            },
            "Consideration": {
                "headline": f"Why {persona}s choose this address",
                "body":     msg.get("rational", "Smart investment.") + " Flexible payment plans from 10% down. Trusted developer, proven track record.",
                "cta":      "Download full brochure",
            },
            "Intent": {
                "headline": "Find the unit that fits you",
                "body":     (msg.get("rational", "Flexible payment plans available.") +
                             " Ready-to-move and off-plan options — speak to an advisor to match a unit "
                             "to your budget and timeline."),
                "cta":      "Request availability & pricing",
            },
            "Conversion": {
                "headline": "One step from owning it.",
                "body":     f"Your consultant is ready. Book a 15-minute call and we will walk you through pricing, availability, and your personalised payment plan - no commitment required.",
                "cta":      "Book a private viewing",
            },
            "Retention": {
                "headline": "Your community is taking shape.",
                "body":     "Construction is progressing ahead of schedule. Your neighbours are moving in. Join our community WhatsApp to stay updated and refer a friend for an exclusive benefit.",
                "cta":      "Join the community",
            },
            "Reactivation": {
                "headline": "We saved something for you.",
                "body":     "Availability for this community was just updated. Reply and we will send you the "
                            "current options and payment plans within the hour — no obligation.",
                "cta":      "See what is available",
            },
        }
        return copies.get(phase, {"headline": "Discover your new home", "body": "Contact us today.", "cta": "Learn more"})

    # ── 60-sec video script ───────────────────────────────────────────────────

    def _build_video_script(self, strategy: dict, brief: dict | None = None) -> dict:
        persona   = strategy.get("persona_name", "Buyer")
        msg       = strategy.get("messaging", {})
        brief_str = format_brief(brief or {})

        if self.client:
            prompt = f"""Write a detailed 60-second real estate video script for Egypt.
{f"{chr(10)}{brief_str}" if brief_str else ""}
{EGYPTIAN_CONTEXT}
Persona: {persona}
Emotional angle: {msg.get('emotional', '')}
Rational angle:  {msg.get('rational', '')}
Lifestyle angle: {msg.get('lifestyle', '')}

Return ONLY valid JSON with key "scenes" as an array of objects:
{{
  "title": "short video title",
  "duration": "60 seconds",
  "scenes": [
    {{"id": 1, "duration": "0-8s",  "scene": "visual description", "vo": "voiceover text",    "text_on_screen": "overlay text"}},
    {{"id": 2, "duration": "8-20s", "scene": "visual description", "vo": "voiceover text",    "text_on_screen": "overlay text"}},
    {{"id": 3, "duration": "20-35s","scene": "visual description", "vo": "voiceover text",    "text_on_screen": "overlay text"}},
    {{"id": 4, "duration": "35-50s","scene": "visual description", "vo": "voiceover text",    "text_on_screen": "overlay text"}},
    {{"id": 5, "duration": "50-60s","scene": "logo lock-up",       "vo": "final CTA voiceover","text_on_screen": "CTA + contact"}}
  ]
}}"""
            try:
                resp  = self.client.messages.create(
                    model="claude-sonnet-4-6", max_tokens=800,
                    messages=[{"role": "user", "content": prompt}],
                )
                data  = extract_json(resp.content[0].text.strip())
                if data:
                    return data
            except Exception as e:
                logger.error(f"[ContentAgent] Claude error (video script): {e}")

        # Rule-based fallback
        emotional = msg.get("emotional", "This is the home you deserve.")
        rational  = msg.get("rational",  "Smart investment, proven returns.")
        lifestyle = msg.get("lifestyle", "A community built around you.")
        return {
            "title":    f"{persona} - 60s Brand Video",
            "duration": "60 seconds",
            "scenes": [
                {"id": 1, "duration": "0-8s",   "scene": "Aerial drone sweeping across the development at golden hour", "vo": emotional, "text_on_screen": "MARKESTATE"},
                {"id": 2, "duration": "8-22s",  "scene": "Interior walkthrough: entrance hall, open-plan kitchen, master suite with natural light", "vo": f"Every detail crafted for the way {persona}s live.", "text_on_screen": "Premium finishes. Delivered."},
                {"id": 3, "duration": "22-38s", "scene": "Lifestyle shots: family at the pool, couple on terrace, children playing in landscaped gardens", "vo": lifestyle, "text_on_screen": "Your community. Your life."},
                {"id": 4, "duration": "38-52s", "scene": "Split screen: site progress vs finished renders. Payment plan graphic animates on screen.", "vo": rational, "text_on_screen": "From 10% down. Flexible over 7 years."},
                {"id": 5, "duration": "52-60s", "scene": "Logo lock-up on white/black, phone number and website URL", "vo": "Book a private viewing today.", "text_on_screen": "REGISTER NOW | [PHONE] | [WEBSITE]"},
            ],
        }

    # ── WhatsApp sequence ─────────────────────────────────────────────────────

    def _build_whatsapp_sequence(self, strategy: dict) -> list[dict]:
        persona = strategy.get("persona_name", "Buyer")
        msg     = strategy.get("messaging", {})
        emotional = msg.get("emotional", "This is the home you deserve.")

        return [
            {
                "message_number": 1,
                "timing":         "Day 1 - Initial outreach",
                "type":           "Introduction",
                "text":           f"Hello! We noticed your interest in premium real estate. {emotional[:60]}... We have exclusive units available with flexible payment plans. Reply YES to receive full details and pricing.",
            },
            {
                "message_number": 2,
                "timing":         "Day 3 - Follow-up if no response",
                "type":           "Value add",
                "text":           f"Hi again - just wanted to share something relevant for {persona}s in your position. We have prepared a short breakdown of available units, payment plans, and projected returns. No obligation - reply DETAILS and I will send it over.",
            },
            {
                "message_number": 3,
                "timing":         "Day 7 - Urgency trigger",
                "type":           "Urgency",
                "text":           "Final reminder: the unit we reserved for your review has a 48-hour hold. After that it goes back to the open list. Reply HOLD to keep it, or STOP to unsubscribe. We respect your time.",
            },
        ]

    # ── Instagram variants ────────────────────────────────────────────────────

    def _build_instagram_variants(self, strategy: dict) -> list[dict]:
        persona = strategy.get("persona_name", "Buyer")
        msg     = strategy.get("messaging", {})

        label    = (strategy.get("cluster_label", "") or "")
        loc      = (strategy.get("market_research", {}) or {}).get("location", "")
        is_coast = "coast" in label.lower() or any(k in loc.lower() for k in ["coast", "gouna", "sahel", "sokhna", "alamein"])
        location_tag = "#NorthCoast" if is_coast else "#Cairo #NewCairo"

        return [
            {
                "variant": "Lifestyle",
                "caption": f"{msg.get('lifestyle', 'A life worth living.')} This is what home should feel like. Swipe to see inside. Link in bio to register your interest. {location_tag} #RealEstate #Egypt #LuxuryLiving #Investment",
            },
            {
                "variant": "Emotional",
                "caption": f"{msg.get('emotional', 'You deserve the best.')} Every morning here is different. Every evening is yours. DM us for an exclusive walkthrough. {location_tag} #HomeGoals #EgyptProperty #DreamHome",
            },
            {
                "variant": "Rational",
                "caption": f"{msg.get('rational', 'Smart investment.')} Payment plans from 10% down. Developer with a proven track record. Tap the link in bio for full pricing. {location_tag} #PropertyInvestment #SmartMoney #Egypt",
            },
        ]

    # ── helpers ───────────────────────────────────────────────────────────────

    def _count_assets(self, content: dict) -> int:
        return (
            len(content.get("phase_copy", []))
            + len(content.get("whatsapp_sequence", []))
            + len(content.get("instagram_variants", []))
            + (1 if content.get("video_script") else 0)
            + 4  # targeting lists (FB, Google, LinkedIn, TikTok)
        )
