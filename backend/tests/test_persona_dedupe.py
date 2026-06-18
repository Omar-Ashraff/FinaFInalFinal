"""Each persona is generated in an isolated LLM call, so similar clusters can
get identical names — which breaks persona-keyed UI tabs, CSV grouping, and the
ad-library edit sync. The agent must return unique names."""
from agents.persona_agent import PersonaAgent


def _cluster(cid):
    return {"id": cid, "label": "Ultra-Premium", "unit_count": 100,
            "centroid": {"avg_price": 10_000_000, "avg_area": 200, "avg_price_psm": 50_000},
            "locations": {"Cairo": 100}, "unit_types": {"Villa": 100}}


def test_duplicate_persona_names_get_suffixes():
    # rule-based path (no key in tests): identical clusters -> identical raw names
    personas = PersonaAgent().run([_cluster(0), _cluster(1), _cluster(2)])
    names = [p["name"] for p in personas]
    assert len(set(names)) == 3, f"names not unique: {names}"
    # first keeps its clean name; later ones get readable suffixes
    assert names[1] != names[0] and names[0] in names[1]


def test_unique_names_untouched():
    a, b = _cluster(0), _cluster(1)
    b["label"] = "Luxury Coastal"            # different label -> different name
    names = [p["name"] for p in PersonaAgent().run([a, b])]
    assert len(set(names)) == 2
    assert not names[0].endswith("II") and not names[1].endswith("II")
