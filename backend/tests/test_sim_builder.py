from fixtures import make_result
from sim_builder import build_sim_payload


def test_segments_carry_real_unit_counts_and_weights():
    p = build_sim_payload(make_result())
    assert [s["unit_count"] for s in p["segments"]] == [18, 42]
    assert abs(sum(s["priority_weight"] for s in p["segments"]) - 1.0) < 0.01
    # score 80 vs 40 -> first segment weighted higher
    assert p["segments"][0]["priority_weight"] > p["segments"][1]["priority_weight"]


def test_channels_merge_across_strategies_and_sum_to_total():
    p = build_sim_payload(make_result())
    assert p["channels"] == {"Instagram": 80000, "LinkedIn": 40000,
                             "Facebook": 40000, "WhatsApp": 20000}
    assert p["total_budget"] == 180000


def test_assumptions_present_and_editable_shaped():
    p = build_sim_payload(make_result())
    assert 0 < p["assumptions"]["base_conversion_rate"] < 1
    assert p["assumptions"]["weekly_spawn_share"] == 0.125


def test_empty_result_does_not_crash():
    p = build_sim_payload({})
    assert p["segments"] == [] and p["total_budget"] == 0
