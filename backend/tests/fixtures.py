"""Canned pipeline result matching the real result-JSON shapes."""


def make_result():
    return {
        "clusters": [
            {"id": 0, "label": "Luxury", "unit_count": 18},
            {"id": 1, "label": "Family", "unit_count": 42},
        ],
        "lead_scores": [
            {"cluster_id": 0, "persona": "Luxury Buyers", "score": 80, "rank": 1},
            {"cluster_id": 1, "persona": "Growing Families", "score": 40, "rank": 2},
        ],
        "strategies": [
            {"cluster_id": 0, "persona_name": "Luxury Buyers", "avg_cpl": 1000,
             "total_budget": 120000, "est_leads": 120, "channels": ["Instagram", "LinkedIn"],
             "budget_allocation": {"Instagram": 80000, "LinkedIn": 40000},
             "content": {"facebook_ad": "old fb", "instagram_caption": "old ig",
                         "video_script": "old vid", "email_subject": "old subj",
                         "whatsapp_message": "old wa"},
             "messaging": {"emotional": "e", "rational": "r", "lifestyle": "l"}},
            {"cluster_id": 1, "persona_name": "Growing Families", "avg_cpl": 500,
             "total_budget": 60000, "est_leads": 120, "channels": ["Facebook", "WhatsApp"],
             "budget_allocation": {"Facebook": 40000, "WhatsApp": 20000},
             "content": {"facebook_ad": "old fb2", "instagram_caption": "old ig2",
                         "video_script": "old vid2", "email_subject": "old subj2",
                         "whatsapp_message": "old wa2"},
             "messaging": {"emotional": "e2", "rational": "r2", "lifestyle": "l2"}},
        ],
        "campaign_plan": {"total_weeks": 8, "weekly_plan": [], "ad_library": []},
        "personas": [], "content": {}, "email_sequences": [], "analytics": {},
    }
