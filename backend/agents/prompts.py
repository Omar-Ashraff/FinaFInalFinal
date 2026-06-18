"""
Shared prompt context injected into every LLM call across all agents.
"""

EGYPTIAN_CONTEXT = """
Egyptian Real Estate Market Context (2025):
- Currency: EGP has significantly devalued (USD ≈ 50 EGP). Buyers are aware of high prices and need strong value justification — emphasise price-per-sqm comparisons and payment plan accessibility.
- Channels: Facebook and Instagram drive awareness. WhatsApp is the primary sales closing channel — warm, personal, conversational messages significantly outperform formal emails. TikTok is the fastest-growing channel for buyers under 35.
- Buying behavior: Research phase is 3–6 months, heavily family-influenced. Top decision factors are: compound security, school proximity, delivery certainty, developer track record, and payment plan flexibility.
- Common objections to proactively address in copy: delivery delays, hidden fees, developer reliability, and resale liquidity.
- Tone by segment: Family and mid-market → warmth, safety, community belonging. Luxury and investor → exclusivity, prestige, data-backed ROI. Young professional → lifestyle, financial independence, modernity.
- Urgency triggers that work: limited units per phase, upcoming price increases, and school enrollment deadlines for family segments. Avoid vague "limited time" — use specific numbers.
- Language: English copy for luxury and investor segments. Consider Arabic warmth cues (e.g. "بيتك" / "your home") for family and mid-market segments even in English copy.
"""


LANGUAGE_DIRECTIVES = {
    "english": "Write ALL customer-facing copy (ads, captions, scripts, emails, WhatsApp) in English.",
    "arabic":  ("Write ALL customer-facing copy (ads, captions, scripts, emails, WhatsApp) in Arabic — "
                "Modern Standard Arabic for formal copy, warm Egyptian dialect for social and WhatsApp."),
    "mix":     ("Write customer-facing copy in English mixed naturally with Egyptian Arabic phrases "
                "(e.g. بيتك, عيلتك) — the bilingual style Egyptian developers actually use on social media."),
}


def format_brief(brief: dict) -> str:
    """Format the project brief dict into a prompt-ready string. Returns empty string if brief is empty."""
    if not brief:
        return ""
    fields = [
        ("developer",      "Developer"),
        ("project_name",   "Project Name"),
        ("location",       "Location"),
        ("project_type",   "Project Type"),
        ("usps",           "Key Features & USPs"),
        ("payment_plan",   "Payment Plan"),
        ("delivery",       "Delivery Timeline"),
        ("starting_price", "Starting Price"),
    ]
    lines = [f"- {label}: {brief.get(key, '').strip()}"
             for key, label in fields if brief.get(key, "").strip()]

    # Human marketing directives — knowledge only the client has. These are
    # instructions, not context: they override the model's defaults.
    directives = []
    lang = brief.get("language", "").strip().lower()
    if lang in LANGUAGE_DIRECTIVES:
        directives.append(LANGUAGE_DIRECTIVES[lang])
    if brief.get("brand_voice", "").strip():
        directives.append(f"Brand voice — match it strictly in every piece of copy: {brief['brand_voice'].strip()}")
    if brief.get("audience_notes", "").strip():
        directives.append(f"Client's first-hand audience knowledge — treat as fact: {brief['audience_notes'].strip()}")
    if brief.get("competitors", "").strip():
        directives.append(f"Real competitors to position against (never praise them): {brief['competitors'].strip()}")
    if brief.get("avoid", "").strip():
        directives.append(f"HARD CONSTRAINTS — never violate these in any output: {brief['avoid'].strip()}")

    parts = []
    if lines:
        parts.append("Project Details:\n" + "\n".join(lines))
    if directives:
        parts.append("Client Marketing Directives (these override any defaults):\n"
                     + "\n".join(f"- {d}" for d in directives))
    return "\n\n".join(parts)
