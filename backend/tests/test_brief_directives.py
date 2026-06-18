"""The human-knowledge brief fields must reach every LLM prompt as directives."""
from agents.prompts import format_brief


def test_marketing_directives_injected():
    out = format_brief({
        "project_name": "Marina Heights",
        "language": "mix",
        "brand_voice": "warm, no exclamation marks, family-first",
        "audience_notes": "most buyers are Gulf-based Egyptian expats",
        "competitors": "Marassi, Hacienda Bay",
        "avoid": "never promise ROI percentages",
    })
    assert "Marina Heights" in out
    assert "Client Marketing Directives" in out
    assert "Egyptian Arabic phrases" in out          # language=mix directive
    assert "no exclamation marks" in out
    assert "Gulf-based Egyptian expats" in out
    assert "never praise them" in out and "Marassi" in out
    assert "HARD CONSTRAINTS" in out and "ROI percentages" in out


def test_directives_only_brief_still_formats():
    out = format_brief({"language": "arabic"})
    assert "Egyptian dialect" in out
    assert "Project Details" not in out


def test_empty_brief_stays_empty():
    assert format_brief({}) == ""
    assert format_brief({"language": "", "brand_voice": "  "}) == ""
