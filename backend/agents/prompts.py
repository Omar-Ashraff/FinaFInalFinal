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
    if not lines:
        return ""
    return "Project Details:\n" + "\n".join(lines)
