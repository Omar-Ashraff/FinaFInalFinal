"""
EmailAgent
----------
Generates a 5-email nurture sequence per persona.
Email types: Introduction → Value Proposition → Social Proof → Market Insight → Urgency Close
Uses Claude if available; structured rule-based fallback otherwise.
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

EMAIL_SEQUENCE = [
    {"type": "introduction",    "day": 1,  "subject_hint": "warm welcome, introduce project"},
    {"type": "value_prop",      "day": 3,  "subject_hint": "highlight payment plan and key features"},
    {"type": "social_proof",    "day": 7,  "subject_hint": "developer track record, units selling"},
    {"type": "market_insight",  "day": 14, "subject_hint": "why now is the right time to buy in Egypt"},
    {"type": "urgency_close",   "day": 21, "subject_hint": "limited units, price increase warning, final CTA"},
]


class EmailAgent:
    """Layer 8.5 — Email Drip Sequence Generation."""

    def __init__(self):
        self.client = get_llm_client()   # Anthropic > Gemini > None (rule-based)

    def run(
        self,
        strategies: list[dict[str, Any]],
        brief:      dict | None = None,
    ) -> list[dict[str, Any]]:
        return [self._generate(s, brief) for s in strategies]

    # ── per-persona ───────────────────────────────────────────────────────────

    def _generate(self, strategy: dict, brief: dict | None = None) -> dict:
        persona = strategy.get("persona_name", "Buyer")
        msg     = strategy.get("messaging", {})
        budget  = strategy.get("total_budget", 0)
        leads   = strategy.get("est_leads", 0)

        if self.client:
            emails = self._llm_sequence(strategy, brief)
        else:
            emails = self._rule_sequence(strategy, brief)

        return {
            "persona":        persona,
            "total_emails":   len(emails),
            "sequence":       emails,
            "recommended_tool": "Mailchimp / Brevo / HubSpot",
        }

    # ── LLM ──────────────────────────────────────────────────────────────────

    def _llm_sequence(self, strategy: dict, brief: dict | None) -> list[dict]:
        persona   = strategy.get("persona_name", "Buyer")
        msg       = strategy.get("messaging", {})
        mr        = strategy.get("market_research", {})
        brief_str = format_brief(brief or {})
        loc   = mr.get("location", "Egypt")
        psm   = strategy.get("actual_price_psm", 0) or mr.get("avg_price_psm", 0) or 0
        ready = mr.get("pct_ready_to_move", 0) or 0
        dom   = mr.get("avg_days_on_market", 0) or 0
        facts = (f"- Location: {loc}\n- Average price per sqm: {psm:,.0f} EGP\n"
                 f"- Ready-to-move share: {ready:.0%}\n- Average days on market: {dom:.0f}")

        prompt = f"""You are an email marketing specialist for Egyptian real estate. Write a 5-email nurture sequence.
{f"{chr(10)}{brief_str}" if brief_str else ""}
{EGYPTIAN_CONTEXT}
Persona (segment archetype — NOT the recipient's name): {persona}
Emotional angle: {msg.get('emotional', '')}
Rational angle:  {msg.get('rational', '')}
Lifestyle angle: {msg.get('lifestyle', '')}

REAL FIGURES FOR THIS SEGMENT (the ONLY numbers you may cite):
{facts}

STRICT RULES — graduation-defense demo, fabricated data will be caught:
- Greet the reader with the literal merge tag {{{{FirstName}}}} — never the segment archetype above.
- Use ONLY the real figures above. Do NOT invent reservation %, units-sold counts, price-increase %,
  delivery dates, or scarcity ("only 3 units left", "closing Friday"). Omit any number you do not have.
- Do NOT leave bracketed placeholders like [Name], [price], [date] in the output — write finished text.
- The location must be {loc}.

Write exactly 5 emails. Return ONLY valid JSON array:
[
  {{
    "type": "introduction",
    "day": 1,
    "subject": "compelling subject line under 55 chars",
    "preview_text": "inbox preview text under 90 chars",
    "body": "150-word email body — warm, personal, no hard sell",
    "cta_text": "CTA button label",
    "cta_url": "[WEBSITE_URL]"
  }},
  {{
    "type": "value_prop",
    "day": 3,
    "subject": "...",
    "preview_text": "...",
    "body": "150-word email — highlight payment plan and 2-3 key features",
    "cta_text": "...",
    "cta_url": "[WEBSITE_URL]"
  }},
  {{
    "type": "social_proof",
    "day": 7,
    "subject": "...",
    "preview_text": "...",
    "body": "150-word email — developer track record, sold units, community",
    "cta_text": "...",
    "cta_url": "[WEBSITE_URL]"
  }},
  {{
    "type": "market_insight",
    "day": 14,
    "subject": "...",
    "preview_text": "...",
    "body": "150-word email — Egyptian market insight, why now is the right time",
    "cta_text": "...",
    "cta_url": "[WEBSITE_URL]"
  }},
  {{
    "type": "urgency_close",
    "day": 21,
    "subject": "...",
    "preview_text": "...",
    "body": "150-word email — limited units, upcoming price increase, clear final CTA",
    "cta_text": "Reserve Now",
    "cta_url": "[WEBSITE_URL]"
  }}
]"""
        try:
            resp  = self.client.messages.create(
                model="claude-sonnet-4-6", max_tokens=2000,
                messages=[{"role": "user", "content": prompt}],
            )
            text  = resp.content[0].text.strip()
            data  = extract_json(text)
            if data:
                return data
        except Exception as e:
            logger.error(f"[EmailAgent] Claude error for '{strategy.get('persona_name')}': {e}")

        return self._rule_sequence(strategy, brief)

    # ── Rule-based fallback ───────────────────────────────────────────────────

    def _rule_sequence(self, strategy: dict, brief: dict | None) -> list[dict]:
        persona = strategy.get("persona_name", "Buyer")
        msg     = strategy.get("messaging", {})
        mr      = strategy.get("market_research", {})
        b       = brief or {}
        project = b.get("project_name") or "this development"
        dev     = b.get("developer")    or "our team"
        plan    = b.get("payment_plan") or "flexible installment plans"
        loc     = b.get("location")     or mr.get("location", "Cairo")
        price   = b.get("starting_price") or "competitive pricing"
        delivery= b.get("delivery")     or "on the published schedule"
        # Real, data-derived lines — no invented reservations / scarcity / price hikes.
        greeting   = "{{FirstName}}"     # a real mail-merge tag, never the segment label
        ready      = mr.get("pct_ready_to_move", 0) or 0
        dom        = mr.get("avg_days_on_market", 0) or 0
        ready_line = (f"{ready:.0%} of the available units in {loc} are ready to move"
                      if ready else f"units in {loc} are available now")
        market_line= (f"units are selling in about {dom:.0f} days on average, and {ready_line}"
                      if dom else ready_line)

        return [
            {
                "type":         "introduction",
                "day":          1,
                "subject":      f"Welcome — Your exclusive look at {project}",
                "preview_text": f"We saved something for you in {loc}.",
                "body":         (
                    f"Dear {greeting},\n\n"
                    f"Thank you for your interest in {project}.\n\n"
                    f"{msg.get('emotional', 'This is a home worth waiting for.')}\n\n"
                    f"We are based in {loc} and this project represents one of the most compelling opportunities we have brought to market this year.\n\n"
                    f"In the next few days I will share more details about pricing, the payment plan, and what makes this project stand out.\n\n"
                    f"Feel free to reply to this email if you have any immediate questions — I am happy to help."
                ),
                "cta_text":  "View the Project",
                "cta_url":   "[WEBSITE_URL]",
            },
            {
                "type":         "value_prop",
                "day":          3,
                "subject":      f"{project}: Payment plan & key features inside",
                "preview_text": f"{plan} — here is exactly how it works.",
                "body":         (
                    f"Dear {greeting},\n\n"
                    f"Here is what makes {project} stand out for buyers like you:\n\n"
                    f"• Starting from {price}\n"
                    f"• Payment plan: {plan}\n"
                    f"• Delivery: {delivery}\n\n"
                    f"{msg.get('rational', 'Smart investment with proven returns.')}\n\n"
                    f"The payment plan is designed so that your monthly instalments are predictable and manageable — no surprises.\n\n"
                    f"Would you like me to send you a personalised payment breakdown based on your preferred unit size?"
                ),
                "cta_text":  "Get My Payment Breakdown",
                "cta_url":   "[WEBSITE_URL]",
            },
            {
                "type":         "social_proof",
                "day":          7,
                "subject":      f"Why buyers like you are choosing {project}",
                "preview_text": f"A closer look at {project} and its community.",
                "body":         (
                    f"Dear {greeting},\n\n"
                    f"I wanted to share why {project} is resonating with buyers who match your profile.\n\n"
                    f"{ready_line.capitalize()}, so you can plan your move with confidence.\n\n"
                    f"The developer, {dev}, focuses on delivering on schedule and to specification.\n\n"
                    f"{msg.get('lifestyle', 'A community built around what matters most.')}\n\n"
                    f"I would love to arrange a private site visit at a time that suits you. "
                    f"Seeing it in person changes everything."
                ),
                "cta_text":  "Book a Site Visit",
                "cta_url":   "[WEBSITE_URL]",
            },
            {
                "type":         "market_insight",
                "day":          14,
                "subject":      f"The {loc} market today — what you need to know",
                "preview_text": f"Where {project} sits in the current {loc} market.",
                "body":         (
                    f"Dear {greeting},\n\n"
                    f"A quick, data-based update relevant to your decision.\n\n"
                    f"Across the available inventory in {loc}, {market_line}.\n\n"
                    f"Key drivers in this area: {', '.join(mr.get('demand_drivers', ['urban expansion', 'limited supply'])[:3])}.\n\n"
                    f"Happy to share the full breakdown for your preferred unit type whenever it is useful."
                ),
                "cta_text":  "Send Me the Market Brief",
                "cta_url":   "[WEBSITE_URL]",
            },
            {
                "type":         "urgency_close",
                "day":          21,
                "subject":      f"Ready to take the next step on {project}?",
                "preview_text": f"Ready-to-move options in {loc} and a no-risk way to hold one.",
                "body":         (
                    f"Dear {greeting},\n\n"
                    f"I want to be direct and helpful.\n\n"
                    f"{ready_line.capitalize()} — so if one fits what you are looking for, you can move on your own timeline.\n\n"
                    f"I can hold a unit in your name for 48 hours with a fully refundable reservation deposit, "
                    f"giving you time to complete due diligence without losing your preferred unit.\n\n"
                    f"Reply YES and I will send the details within the hour."
                ),
                "cta_text":  "Reserve My Unit",
                "cta_url":   "[WEBSITE_URL]",
            },
        ]
