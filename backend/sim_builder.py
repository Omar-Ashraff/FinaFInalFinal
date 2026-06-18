"""Derives the agent-based-model payload (sim_payload) from a completed pipeline
result. Uses only clustering / scoring / budget fields -> identical output on
rule-based (no-API-key) runs."""
from typing import Any


def build_sim_payload(result: dict[str, Any]) -> dict[str, Any]:
    clusters   = result.get("clusters") or []
    strategies = result.get("strategies") or []
    scores     = result.get("lead_scores") or []

    unit_counts = {c.get("id"): int(c.get("unit_count", 0) or 0) for c in clusters}
    score_map   = {s.get("cluster_id"): max(float(s.get("score", 50) or 50), 1.0) for s in scores}
    total_score = sum(score_map.get(s.get("cluster_id"), 50.0) for s in strategies) or 1.0

    segments: list[dict[str, Any]] = []
    channels_total: dict[str, float] = {}
    for s in strategies:
        cid   = s.get("cluster_id")
        alloc = {k: float(v or 0) for k, v in (s.get("budget_allocation") or {}).items()}
        for ch, amt in alloc.items():
            channels_total[ch] = channels_total.get(ch, 0.0) + amt
        segments.append({
            "cluster_id":      cid,
            "name":            s.get("persona_name") or f"Segment {cid}",
            "unit_count":      unit_counts.get(cid, 0),
            "priority_weight": round(score_map.get(cid, 50.0) / total_score, 4),
            "est_leads":       int(s.get("est_leads", 0) or 0),
            "avg_cpl":         float(s.get("avg_cpl", 1000) or 1000),
            "channels":        {k: int(v) for k, v in alloc.items()},
        })

    weeks = (result.get("campaign_plan") or {}).get("total_weeks", 8) or 8
    return {
        "segments":     segments,
        "channels":     {k: int(v) for k, v in channels_total.items()},
        "total_budget": int(sum(channels_total.values())),
        "assumptions": {
            "base_conversion_rate": 0.06,
            "weekly_spawn_share":   round(1 / max(weeks, 1), 4),
            "note": "Illustrative assumptions — editable in the sandbox; not a forecast.",
        },
    }
