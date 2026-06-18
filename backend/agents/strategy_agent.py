"""
StrategyAgent
-------------
Handles Market Research & Strategy per persona:
  - Market intelligence (demand, competitors, drivers)
  - Channel selection and budget allocation
  - Messaging framework (emotional / rational / lifestyle)
  - Ad copy: Facebook, Instagram, 45-sec video script, email, WhatsApp
Uses Claude if available; logs errors and falls back to rule-based content.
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

CHANNEL_COSTS = {
    "Instagram": 800, "Facebook": 600, "TikTok": 400,
    "LinkedIn": 1500, "Google Ads": 1200, "Billboards": 5000,
    "Email": 200, "Property Forums": 900, "WhatsApp": 300,
    "Premium Display Ads": 3000, "Influencer Partnerships": 4000,
    "Private Events": 6000, "Referrals": 2500,
    "Direct Call": 500, "Remarketing": 700,
    "VIP Event": 6000, "Private Broker": 4000,
    "SMS Campaign": 300, "Telesales": 500,
    "International Portal": 2000, "Top Broker": 3500,
    "Personal Network": 2000, "Referral": 2500,
}

# avg_price_psm values are indicative 2026 EGP/sqm (post-devaluation market);
# shown as reference context only — insights compare segments to the user's own data.
MARKET_DATA = {
    "Cairo": {
        "demand_trend":    "+12% YoY",
        "avg_price_psm":   45_000,
        "top_competitors": ["SODIC", "Emaar Misr", "Mountain View", "Palm Hills"],
        "demand_drivers":  ["Urban expansion", "Rising rents", "New Administrative Capital"],
    },
    "North Coast": {
        "demand_trend":    "+18% YoY",
        "avg_price_psm":   85_000,
        "top_competitors": ["Hacienda Bay", "Marassi", "Sidi Abdel Rahman developers"],
        "demand_drivers":  ["Summer tourism boom", "Year-round resort lifestyle", "Limited coastal supply"],
    },
    "New Administrative Capital": {
        "demand_trend":    "+22% YoY",
        "avg_price_psm":   55_000,
        "top_competitors": ["SODIC East", "IL Bosco", "Ora (Soleil)", "Midtown Solo"],
        "demand_drivers":  ["Government relocation drive", "New urban hub investment", "First-mover premium", "NAC infrastructure spend"],
    },
    "Sheikh Zayed": {
        "demand_trend":    "+10% YoY",
        "avg_price_psm":   40_000,
        "top_competitors": ["Beverly Hills", "Westown", "Zayed Dunes"],
        "demand_drivers":  ["West Cairo expansion", "Proximity to 6th of October", "Established expat community"],
    },
    "6th of October": {
        "demand_trend":    "+8% YoY",
        "avg_price_psm":   28_000,
        "top_competitors": ["Dreamland", "Hadayek October"],
        "demand_drivers":  ["Affordable housing demand", "University proximity", "West Cairo growth corridor"],
    },
    "Maadi": {
        "demand_trend":    "+9% YoY",
        "avg_price_psm":   38_000,
        "top_competitors": ["Maadi Degla", "New Maadi"],
        "demand_drivers":  ["Expat rental demand", "Embassy district proximity", "Mature community infrastructure"],
    },
    "Alexandria": {
        "demand_trend":    "+14% YoY",
        "avg_price_psm":   33_000,
        "top_competitors": ["San Stefano", "Sidi Gaber", "Borg Al Arab"],
        "demand_drivers":  ["Summer tourism boom", "Mediterranean lifestyle", "Second-home demand", "New Alamein spillover"],
    },
}

MESSAGING_TEMPLATES = {
    "Luxury Buyers":        {"emotional": "Your family deserves a life where every morning begins with the sound of waves.", "rational": "North Coast properties have appreciated 18% YoY - the numbers speak.", "lifestyle": "Live where the world's most discerning families spend their summers."},
    "Ultra HNW Buyers":     {"emotional": "This is not just a property. It is a statement of who you are.", "rational": "A trophy asset with capital preservation and generational value built in.", "lifestyle": "The rarest addresses for those who accept nothing less."},
    "Senior Professionals": {"emotional": "You have built your career. Now build the life that rewards it.", "rational": "Premium Cairo compounds deliver 12-15% annual appreciation.", "lifestyle": "Where productivity meets luxury - 20 minutes from everything that matters."},
    "Growing Families":     {"emotional": "Your family's next chapter begins in a community built for them.", "rational": "Spacious units with schools, parks, and security - all within budget.", "lifestyle": "A home where your children grow safely and your family thrives."},
    "Real Estate Investors":{"emotional": "The opportunity window is closing - early investors always win.", "rational": "20% ROI in 3 years backed by market data and proven track record.", "lifestyle": "Cairo's fastest-growing corridors, first-mover pricing."},
    "Young Professionals":  {"emotional": "Stop renting someone else's dream. Start owning yours.", "rational": "Pay 10% down, move in this year - flexible plans built for you.", "lifestyle": "Modern design, prime location, your first step to financial freedom."},
    "First-Time Buyers":   {"emotional": "Your first key. Your first home. Your first real step forward.", "rational": "Units from 1.2M EGP with 5% down and 10-year installment plans — the most accessible entry point in the market.", "lifestyle": "A small but smart space that is completely, finally, yours."},
    "Successful Family":    {"emotional": "Everything your family has worked for, in one address.", "rational": "Mid-market units with the best value-to-quality ratio in Cairo.", "lifestyle": "A safe, connected community where your children grow and your investment grows."},
    "Stability Seeker":     {"emotional": "Security is not a luxury - it is a right your family deserves.", "rational": "Stable asset with low risk and flexible entry payment.", "lifestyle": "A dependable home in a community built for the long term."},
    "Strategic Investor":   {"emotional": "The best investors move before the market does.", "rational": "High-yield unit in Cairo's fastest-appreciating corridor.", "lifestyle": "A calculated addition to a growing real estate portfolio."},
    "Elite Tycoon":         {"emotional": "Only a handful of addresses in Egypt match the life you have built.", "rational": "A prestige asset with unmatched capital preservation and exclusivity.", "lifestyle": "The finest residences for those who have earned the finest things."},
    "Old Money / Aristocrat":{"emotional": "Legacy properties for families whose names have stood the test of time.", "rational": "A prestigious asset that appreciates in value and in reputation.", "lifestyle": "Where heritage meets modernity, for those who understand both."},
    "Global Citizen / Expat":{"emotional": "Wherever you are in the world, home is where Egypt's finest await you.", "rational": "Dollar-priced returns with EGP-denominated assets - natural currency hedge.", "lifestyle": "A base in Cairo that matches the international standard you live by."},
}

COMPETITIVE_ADVANTAGES = {
    "Luxury Buyers":        "Exclusive beachfront access unavailable from competitors",
    "Ultra HNW Buyers":     "Signature units with bespoke finishing packages and concierge service",
    "Senior Professionals": "Prime compound location with proven capital growth track record",
    "Growing Families":     "Family-first infrastructure: schools, parks, and clinics on-site",
    "Real Estate Investors":"Below-market entry pricing with strong rental demand and payment flexibility",
    "Young Professionals":  "Lowest down payment in the corridor with smart, efficient layouts",
    "Successful Family":    "Best value-to-quality ratio in the mid-market Cairo segment",
    "Elite Tycoon":         "Ultra-premium address with limited supply and unmatched prestige",
    "Strategic Investor":   "Early-mover pricing in Cairo's highest-growth corridor",
    "Stability Seeker":     "Safe, established compound with proven developer track record",
    "Global Citizen / Expat":"International-grade finishing with seamless ownership for overseas buyers",
    "Old Money / Aristocrat":"Heritage brand with multigenerational ownership pedigree",
}

# Monthly digital marketing campaign budgets — 2025 Egyptian market.
# Mirrors the property tier structure; higher-ticket segments need larger
# budgets because CPLs on LinkedIn/OOH/premium placements are much higher.
BUDGET_BY_INCOME = {
    "Low":                    40_000,
    "Middle":                 80_000,
    "Middle Class":           80_000,
    "Upper-Middle":          160_000,
    "High Salary":           160_000,
    "Varied":                160_000,
    "High":                  320_000,
    "High Disposable Income":320_000,
    "Variable":              300_000,
    "Very High":             600_000,
    "Dollar Earner":         700_000,
    "Wealthy Asset-Based":   900_000,
    "Ultra High":          1_000_000,
    "Ultra High Net Worth":1_200_000,
}


class StrategyAgent:
    """Layer 3 - Market Research & Strategy."""

    def __init__(self):
        self.client = get_llm_client()   # Anthropic > Gemini > None (rule-based)

    def run(self, personas: list[dict[str, Any]], total_budget: int | None = None, tone: str = "balanced", brief: dict | None = None, refine: bool = False) -> list[dict[str, Any]]:
        strategies = [self._build_strategy(persona, tone=tone, brief=brief, refine=refine) for persona in personas]
        if total_budget:
            strategies = self._redistribute_budget(strategies, total_budget)
        return strategies

    def _redistribute_budget(self, strategies: list, total_budget: int) -> list:
        defaults     = [s["total_budget"] for s in strategies]
        total_default = sum(defaults) or 1
        for i, s in enumerate(strategies):
            ratio      = defaults[i] / total_default
            new_budget = int(total_budget * ratio)
            s["total_budget"]      = new_budget
            s["budget_allocation"] = self._allocate_budget(s["channels"], new_budget)
            s["est_leads"]         = int(new_budget / max(self._avg_cpl(s["channels"]), 1))
        return strategies

    def _build_strategy(self, persona: dict, tone: str = "balanced", brief: dict | None = None, refine: bool = False) -> dict:
        name      = persona.get("name", "Buyer")
        mr        = self._market_research(persona, brief)
        templates = MESSAGING_TEMPLATES.get(name)
        if templates is None:
            # LLM-named personas never match the curated table — build the
            # framework from the persona's own generated angle/motivations and
            # the segment's market data instead of one identical generic line.
            angle       = (persona.get("messaging_angle") or "").strip()
            motivations = [m for m in (persona.get("motivations") or []) if m]
            templates = {
                "emotional": angle or "Find your perfect space - built for the life you envision.",
                "rational":  (f"{mr.get('location', 'This community')}: "
                              f"{mr.get('pct_ready_to_move', 0):.0%} ready-to-move at "
                              f"{int(mr.get('avg_price_psm', 0) or 0):,} EGP/sqm, with flexible payment plans."),
                "lifestyle": (f"A community built around {', '.join(m.lower() for m in motivations[:2])}."
                              if motivations else "A community designed around what matters most to you."),
            }
        channels = persona.get("preferred_channels", ["Facebook", "Google Ads"])
        budget   = self._estimate_budget(persona)

        if self.client:
            content = self._llm_content(persona, templates, channels, tone=tone, brief=brief)
            if refine:
                content = self._refine_content(content, persona, tone)
        else:
            content = self._rule_content(persona, templates, channels)

        return {
            "persona_name":      name,
            "cluster_id":        persona.get("cluster_id"),
            "cluster_label":     persona.get("cluster_label", ""),
            "avg_unit_price":    persona.get("avg_unit_price", 0),
            "actual_price_psm":  persona.get("avg_price_per_sqm", 0),
            "market_research":   mr,
            "messaging":         templates,
            "content":           content,
            "channels":          channels,
            "budget_allocation": self._allocate_budget(channels, budget),
            "total_budget":      budget,
            "avg_cpl":           round(self._avg_cpl(channels)),
            "est_leads":         int(budget / max(self._avg_cpl(channels), 1)),
        }

    def refine_one(self, strategy: dict, persona_name: str, tone: str = "balanced") -> dict:
        """Public: second Claude pass on a single already-built strategy (content only)."""
        if not self.client:
            return strategy
        refined_content = self._refine_content(strategy.get("content", {}), {"name": persona_name}, tone)
        return {**strategy, "content": refined_content}

    def _estimate_budget(self, persona: dict) -> int:
        unit_count = persona.get("unit_count", 0)
        avg_price  = persona.get("avg_unit_price", 0)

        if avg_price > 0 and unit_count > 0:
            # Marketing budget = 0.1% of this persona's total revenue potential.
            # Rationale: Egyptian developers typically allocate 0.1–0.3% of the
            # inventory value they're actively trying to sell per campaign cycle.
            # Using per-persona revenue potential (units × avg price) keeps the
            # budget proportional to how much money is actually at stake per segment.
            revenue_potential = unit_count * avg_price
            budget = int(revenue_potential * 0.001)
            return max(50_000, min(budget, 5_000_000))

        # Fallback when no price data is available (e.g. CRM-only input)
        income = persona.get("income_level", "Middle")
        return BUDGET_BY_INCOME.get(income, 80_000)

    def _allocate_budget(self, channels: list, budget: int) -> dict:
        if not channels:
            return {}
        weights = [35, 25] + [40 // max(len(channels) - 2, 1)] * max(len(channels) - 2, 0)
        weights = weights[:len(channels)]
        total_w = sum(weights)
        return {ch: int(budget * w / total_w) for ch, w in zip(channels, weights)}

    def _avg_cpl(self, channels: list) -> float:
        costs = [CHANNEL_COSTS.get(c, 1000) for c in channels]
        return sum(costs) / len(costs) if costs else 1000

    def _market_research(self, persona: dict, brief: dict | None = None) -> dict:
        label     = persona.get("cluster_label", "") or persona.get("name", "")
        brief_loc = (brief or {}).get("location", "")
        combined  = f"{label} {brief_loc}".lower()

        loc_key = "Cairo"  # default
        if any(k in combined for k in ["north coast", "sahel", "coastal", "coast"]):
            loc_key = "North Coast"
        elif any(k in combined for k in ["new capital", "administrative capital", "nac", "new admin"]):
            loc_key = "New Administrative Capital"
        elif any(k in combined for k in ["sheikh zayed", "zayed", "6th of october", "october city", "6 october"]):
            loc_key = "Sheikh Zayed"
        elif any(k in combined for k in ["maadi"]):
            loc_key = "Maadi"
        elif any(k in combined for k in ["alexandria", "alex "]):
            loc_key = "Alexandria"

        data = MARKET_DATA.get(loc_key, MARKET_DATA["Cairo"])
        # Use the segment's OWN real figures from the file — not the indicative
        # table. demand_trend is replaced by a real days-on-market / ready-to-move
        # signal (the old "+18% YoY" was hardcoded and never computed from data).
        real_psm = int(persona.get("avg_price_per_sqm", 0) or 0)
        avg_dom  = persona.get("avg_days_on_market", 0) or 0
        stale    = persona.get("stale_share", 0) or 0
        ready    = persona.get("pct_ready_to_move", 0) or 0
        demand_signal = (f"avg {avg_dom:.0f} days on market · {ready:.0%} ready-to-move "
                         f"· {stale:.0%} unsold 180+ days")
        return {
            "location":              persona.get("primary_location") or loc_key,
            "demand_trend":          demand_signal,
            "avg_price_psm":         real_psm or data["avg_price_psm"],
            "avg_days_on_market":    round(avg_dom),
            "stale_share":           stale,
            "pct_ready_to_move":     ready,
            "top_competitors":       data["top_competitors"],
            "demand_drivers":        data["demand_drivers"],
            "competitive_advantage": self._segment_advantage(ready, stale),
        }

    @staticmethod
    def _segment_advantage(ready: float, stale: float) -> str:
        """Real, data-derived positioning line (no invented superlatives)."""
        if ready >= 0.6:
            return "Move-in ready units — immediate handover, no construction wait"
        if stale >= 0.3:
            return "Established inventory with motivated, negotiable pricing"
        return "Flexible payment plans on in-demand, fast-moving stock"

    def _refine_content(self, content: dict, persona: dict, tone: str) -> dict:
        """Second Claude pass — critique and rewrite the two highest-visibility formats."""
        refine_keys = ["facebook_ad", "instagram_caption"]
        items = {k: content[k] for k in refine_keys if k in content}
        if not items:
            return content
        prompt = (
            f"You are a senior real estate copywriter reviewing ad copy for {persona.get('name')}. "
            f"Tone target: {tone}. "
            f"For each piece of copy below, identify one weakness and rewrite it to be stronger, "
            f"more specific, and more compelling. Return ONLY valid JSON with the same keys.\n\n"
            + json.dumps(items, ensure_ascii=False)
        )
        try:
            resp  = self.client.messages.create(
                model="claude-sonnet-4-6", max_tokens=800,
                messages=[{"role": "user", "content": prompt}],
            )
            text    = resp.content[0].text.strip()
            refined = extract_json(text)
            if refined:
                return {**content, **refined}
        except Exception as e:
            logger.error(f"[StrategyAgent] Refine error for '{persona.get('name')}': {e}")
        return content

    def _llm_content(self, persona: dict, templates: dict, channels: list, tone: str = "balanced", brief: dict | None = None) -> dict:
        _tone_dir = {
            "emotional": "Write with strong emotional appeal — focus on dreams, family aspirations, and lifestyle desire. Minimize data and statistics.",
            "balanced":  "Balance emotional appeal with rational benefits — mix lifestyle language with key facts and value propositions.",
            "rational":  "Write with a data-driven, logical approach — emphasize ROI, price comparisons, payment terms, and concrete benefits. Minimize emotional language.",
        }
        brief_str = format_brief(brief or {})
        loc   = persona.get("primary_location", "Egypt")
        price = persona.get("avg_unit_price", 0) or 0
        psm   = persona.get("avg_price_per_sqm", 0) or 0
        ready = persona.get("pct_ready_to_move", 0) or 0
        dom   = persona.get("avg_days_on_market", 0) or 0
        facts = (f"- Location: {loc}\n"
                 f"- Average unit price: {price:,.0f} EGP\n"
                 f"- Average price per sqm: {psm:,.0f} EGP\n"
                 f"- Ready-to-move share: {ready:.0%}\n"
                 f"- Average days on market: {dom:.0f}")
        prompt = f"""You are a senior real estate marketing copywriter in Egypt. Write compelling ad content for this buyer persona.

Tone directive: {_tone_dir.get(tone, _tone_dir['balanced'])}
{f"{chr(10)}{brief_str}" if brief_str else ""}
{EGYPTIAN_CONTEXT}
Persona: {persona.get('name')}
Age Range: {persona.get('age_range')}
Income Level: {persona.get('income_level')}
Description: {persona.get('description')}
Key Motivations: {', '.join((persona.get('motivations') or ['Value'])[:2])}
Emotional Angle: {templates['emotional']}

REAL FIGURES FOR THIS SEGMENT (the ONLY numbers you may cite):
{facts}

STRICT RULES — this is a graduation-defense demo, fabricated numbers will be caught:
- Use ONLY the real figures above. Do NOT invent prices, price/sqm, ROI or appreciation
  percentages, YoY growth, unit counts, or scarcity claims ("only 20 units left", "selling fast").
  If you have no real number for a claim, leave it out.
- The location MUST be the segment location above — never substitute another city.

Write ONLY valid JSON with these exact keys:
{{
  "facebook_ad": "120-word Facebook ad: hook, exactly ONE real figure from the list above, clear CTA",
  "instagram_caption": "65-word Instagram caption ending with 4 relevant hashtags",
  "video_script": "45-second video script with [SCENE], [VO], and [TEXT ON SCREEN] markers for 4 beats: hook, problem, solution, CTA",
  "email_subject": "compelling email subject line under 60 characters",
  "whatsapp_message": "40-word WhatsApp broadcast message with a single clear action (no fake urgency)"
}}"""
        try:
            response = self.client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=1200,
                messages=[{"role": "user", "content": prompt}],
            )
            text  = response.content[0].text.strip()
            data  = extract_json(text)
            if data:
                return data
        except Exception as e:
            logger.error(f"[StrategyAgent] Claude API error for '{persona.get('name')}': {e}")
        return self._rule_content(persona, templates, channels)

    def _rule_content(self, persona: dict, templates: dict, channels: list) -> dict:
        name      = persona.get("name", "Buyer")
        angle     = templates["emotional"]
        rational  = templates["rational"]
        lifestyle = templates["lifestyle"]
        label     = persona.get("cluster_label", "")
        is_coast  = any(k in label.lower() for k in ["coast", "coastal"])
        psm       = persona.get("avg_price_per_sqm", 0) or 0
        price_line = f"From {psm:,.0f} EGP/sqm" if psm else "Flexible payment plans available"

        return {
            "facebook_ad": (
                f"{angle}\n\n"
                f"{rational}\n\n"
                f"{lifestyle}\n\n"
                f"Premium units now available.\n"
                f"Flexible payment plans from 10% down.\n"
                f"Register your interest today - limited availability."
            ),
            "instagram_caption": (
                f"{lifestyle} "
                f"Discover units designed for those who demand the very best. "
                f"Limited availability - DM for an exclusive walkthrough.\n"
                f"#RealEstate #Egypt #{'NorthCoast' if is_coast else 'Cairo'} #Investment"
            ),
            "video_script": (
                f"[SCENE: Aerial drone shot of property exterior]\n"
                f"[VO]: {angle}\n\n"
                f"[SCENE: Interior walkthrough - kitchen, living room, master suite]\n"
                f"[VO]: {rational}\n"
                f"[TEXT ON SCREEN]: {price_line}\n\n"
                f"[SCENE: Lifestyle shots - family, pool, community]\n"
                f"[VO]: {lifestyle}\n\n"
                f"[SCENE: Logo lock-up]\n"
                f"[TEXT ON SCREEN]: Register Now - Limited Units Available\n"
                f"[VO]: Call or WhatsApp today to book your private viewing."
            ),
            "email_subject": f"Your exclusive {name} opportunity - units now available",
            "whatsapp_message": (
                f"{angle[:60]}... "
                f"Exclusive units with flexible payment plans. "
                f"Reply YES for full details."
            ),
        }
