"""
CampaignAgent
-------------
Campaign Planning Automation:
  - Scores and prioritises units by attractiveness
  - Builds week-by-week plan with phase objectives, creative briefs, action items
  - Generates an ad library (all 5 ad formats) per persona
  - Produces an executive campaign summary (LLM or rule-based)
"""

import os
import json
import re
import logging
from typing import Any
from anthropic import Anthropic
from dotenv import load_dotenv
from .prompts import format_brief

load_dotenv()
logger = logging.getLogger(__name__)

PHASE_NAMES = {1:"Awareness",2:"Awareness",3:"Consideration",4:"Consideration",5:"Intent",6:"Intent",7:"Conversion",8:"Conversion",9:"Retention",10:"Retention",11:"Reactivation",12:"Reactivation"}
PHASE_CHANNELS = {"Awareness":["Instagram","Facebook","TikTok","Billboards"],"Consideration":["Facebook","Google Ads","LinkedIn","Email"],"Intent":["Google Ads","Email","Property Forums","Remarketing"],"Conversion":["Email","Direct Call","WhatsApp","Private Events"],"Retention":["Email","WhatsApp","Referrals"],"Reactivation":["Email","Facebook","Instagram"]}
PHASE_GOALS = {"Awareness":"Build broad brand awareness and top-of-mind recall across all target segments","Consideration":"Move qualified prospects from awareness to active research and listing engagement","Intent":"Identify and capture high-intent buyers with targeted performance campaigns","Conversion":"Convert warm pipeline into reservations through direct engagement and events","Retention":"Maintain momentum with existing leads via personalised nurture sequences","Reactivation":"Re-engage dormant leads with refreshed offers and urgency triggers"}
PHASE_CREATIVES = {"Awareness":"Brand video (30-45 sec), lifestyle photography, aerial footage of property","Consideration":"Virtual tour clips, feature highlight carousels, testimonial snippets","Intent":"Payment plan infographics, comparison ads, lead-form campaigns","Conversion":"Personal video messages, exclusive offer PDFs, invitation to site visit","Retention":"Progress update emails, referral incentive flyers, milestone announcements","Reactivation":"Price-drop alerts, new availability notifications, last chance messaging"}


class CampaignAgent:
    """Layer 4 - Campaign Planning & Automation."""

    def __init__(self):
        api_key = os.getenv("ANTHROPIC_API_KEY", "")
        self.client = Anthropic(api_key=api_key) if api_key else None

    def run(self, strategies: list[dict], units: list[dict[str, Any]], weeks: int = 8, brief: dict | None = None) -> dict[str, Any]:
        prioritised  = self._prioritise_units(units)
        phases       = self._describe_phases(weeks)
        weekly_plan  = self._build_weekly_plan(strategies, prioritised, weeks)
        ad_library   = self._build_ad_library(strategies)
        total_budget = sum(s.get("total_budget", 0) for s in strategies)
        total_leads  = sum(s.get("est_leads", 0) for s in strategies)
        exec_summary = self._executive_summary(strategies, weeks, phases, total_budget, total_leads, brief)

        return {
            "total_weeks":         weeks,
            "total_budget":        total_budget,
            "total_est_leads":     total_leads,
            "personas_targeted":   len(strategies),
            "total_units_planned": len(prioritised),
            "phases":              phases,
            "executive_summary":   exec_summary,
            "weekly_plan":         weekly_plan,
            "ad_library":          ad_library,
            "priority_units":      prioritised[:20],
        }

    # ── executive summary ─────────────────────────────────────────────────────

    def _executive_summary(self, strategies, weeks, phases, total_budget, total_leads, brief=None) -> dict:
        personas     = [s["persona_name"] for s in strategies]
        all_channels = list({ch for s in strategies for ch in s.get("channels", [])})
        phase_names  = [p["phase"] for p in phases]

        if self.client:
            try:
                return self._llm_summary(personas, all_channels, phase_names, weeks, total_budget, total_leads, strategies, brief)
            except Exception as e:
                logger.error(f"[CampaignAgent] Claude API error (summary): {e}")

        return self._rule_summary(personas, all_channels, phase_names, weeks, total_budget, total_leads)

    def _llm_summary(self, personas, channels, phase_names, weeks, budget, leads, strategies, brief=None) -> dict:
        persona_details = "\n".join(
            f"- {s['persona_name']}: {s.get('total_budget',0):,} EGP budget, "
            f"est. {s.get('est_leads',0)} leads, channels: {', '.join(s.get('channels',[])[:3])}"
            for s in strategies
        )
        brief_str = format_brief(brief or {})
        prompt = f"""You are a senior real estate marketing strategist in Egypt. Write a professional campaign executive summary.
{f"{chr(10)}{brief_str}" if brief_str else ""}
Campaign details:
- Duration: {weeks} weeks
- Total budget: {budget:,} EGP
- Total estimated leads: {leads}
- Phases: {', '.join(phase_names)}
- Target personas:
{persona_details}
- All channels: {', '.join(channels)}

Return ONLY valid JSON:
{{
  "headline": "one punchy campaign headline under 12 words",
  "overview": "3-sentence strategic overview explaining approach, why these personas, and what success looks like",
  "key_insight": "the single most important market insight driving this campaign",
  "success_metrics": ["metric1: description", "metric2: description", "metric3: description"],
  "risk_mitigation": "one sentence on main risk and how campaign mitigates it",
  "recommended_budget_split": "brief recommendation on budget split across phases"
}}"""
        response = self.client.messages.create(
            model="claude-sonnet-4-6", max_tokens=800,
            messages=[{"role": "user", "content": prompt}],
        )
        text  = response.content[0].text.strip()
        match = re.search(r'\{.*\}', text, re.DOTALL)
        if match:
            return json.loads(match.group())
        return self._rule_summary([], [], [], 0, 0, 0)

    def _rule_summary(self, personas, channels, phase_names, weeks, budget, leads) -> dict:
        return {
            "headline": f"{weeks}-Week AI-Powered Campaign - {len(personas)} Persona Tracks",
            "overview": (
                f"This {weeks}-week campaign targets {len(personas)} buyer persona{'s' if len(personas)!=1 else ''} "
                f"identified through ML clustering, delivering personalised messaging across "
                f"{len(channels)} channels. The strategy progresses from broad awareness to direct conversion, "
                f"ensuring every EGP of the {budget:,} EGP budget reaches the right audience at the right time."
            ),
            "key_insight": (
                "AI-driven persona segmentation enables hyper-targeted messaging that outperforms "
                "generic broadcast campaigns by matching unit attributes to buyer psychology."
            ),
            "success_metrics": [
                f"Lead volume: {leads}+ qualified leads across all personas",
                "Cost per lead: track against per-channel benchmarks weekly",
                "Conversion rate: target 3.5% from lead to reservation",
            ],
            "risk_mitigation": (
                "Budget is allocated proportionally across phases, with 40% reserved for Conversion "
                "weeks so spend scales with qualified pipeline."
            ),
            "recommended_budget_split": (
                "Awareness 20% - Consideration 20% - Intent 25% - Conversion 35%. "
                "Shift budget towards Conversion if early lead quality exceeds targets."
            ),
        }

    # ── ad library ────────────────────────────────────────────────────────────

    def _build_ad_library(self, strategies: list) -> list:
        return [
            {
                "persona":           s["persona_name"],
                "cluster_id":        s.get("cluster_id"),
                "total_budget":      s.get("total_budget", 0),
                "est_leads":         s.get("est_leads", 0),
                "channels":          s.get("channels", []),
                "budget_allocation": s.get("budget_allocation", {}),
                "messaging":         s.get("messaging", {}),
                "market_research":   s.get("market_research", {}),
                "facebook_ad":       s.get("content", {}).get("facebook_ad", ""),
                "instagram_caption": s.get("content", {}).get("instagram_caption", ""),
                "video_script":      s.get("content", {}).get("video_script", ""),
                "email_subject":     s.get("content", {}).get("email_subject", ""),
                "whatsapp_message":  s.get("content", {}).get("whatsapp_message", ""),
            }
            for s in strategies
        ]

    # ── weekly plan ───────────────────────────────────────────────────────────

    def _build_weekly_plan(self, strategies, units, weeks) -> list:
        units_per_week = max(len(units) // weeks, 1)
        plan = []
        for week in range(1, weeks + 1):
            phase     = PHASE_NAMES.get(week, "Conversion")
            phase_chs = PHASE_CHANNELS.get(phase, ["Facebook"])
            week_units = units[(week-1)*units_per_week : week*units_per_week] or units[-units_per_week:]
            mode      = week_units[0].get("_mode", "units") if week_units else "units"
            id_field  = "lead_id" if mode == "crm" else "unit_id"

            per_persona = []
            for s in strategies:
                merged_chs = list(dict.fromkeys(phase_chs + s.get("channels", phase_chs)))[:4]
                unit_ids   = [u.get(id_field, f"rec-{i}") for i, u in enumerate(week_units)][:4]
                weekly_budget = round(s.get("total_budget", 50_000) / weeks)
                per_persona.append({
                    "persona":       s["persona_name"],
                    "cluster_id":    s.get("cluster_id"),
                    "channels":      merged_chs,
                    "units":         unit_ids,
                    "budget":        weekly_budget,
                    "objective":     self._week_objective(week, phase, s["persona_name"]),
                    "kpi":           self._week_kpi(phase),
                    "ad_copy_note":  self._week_copy_note(phase, s["persona_name"]),
                })

            plan.append({
                "week":          week,
                "phase":         phase,
                "theme":         self._week_theme(week, phase),
                "creative_brief":PHASE_CREATIVES.get(phase, "Standard creative assets"),
                "action_items":  self._week_actions(week, phase, per_persona),
                "strategies":    per_persona,
            })
        return plan

    # ── phases ────────────────────────────────────────────────────────────────

    def _describe_phases(self, weeks: int) -> list:
        seen = {}
        for w in range(1, weeks + 1):
            phase = PHASE_NAMES.get(w, "Conversion")
            if phase not in seen:
                seen[phase] = {"phase": phase, "weeks": [], "goal": PHASE_GOALS[phase], "channels": PHASE_CHANNELS.get(phase, []), "creatives": PHASE_CREATIVES.get(phase, "")}
            seen[phase]["weeks"].append(w)
        return list(seen.values())

    # ── unit scoring ──────────────────────────────────────────────────────────

    def _prioritise_units(self, units: list) -> list:
        mode = units[0].get("_mode", "units") if units else "units"
        scored = [{**u, "priority_score": round(self._score(u, mode), 2)} for u in units]
        return sorted(scored, key=lambda x: x["priority_score"], reverse=True)

    def _score(self, unit: dict, mode: str) -> float:
        if mode == "crm":
            return (float(unit.get("lead_quality_score",50) or 50)/100*40 + float(unit.get("income_score",2) or 2)/6*25 + float(unit.get("motivation_score",2) or 2)/6*20 + float(unit.get("is_cash",0) or 0)*10 + float(unit.get("source_score",2) or 2)/6*5)
        price_norm = min(float(unit.get("price_per_sqm",10000) or 10000)/50000, 1.0)
        return (price_norm*30 + float(unit.get("view_score",1) or 1)*20 + float(unit.get("quality_score",2) or 2)*10 + float(unit.get("discount",0) or 0)*1.5 + float(unit.get("is_north_coast",0) or 0)*15)

    # ── helpers ───────────────────────────────────────────────────────────────

    def _week_theme(self, week, phase):
        themes = {"Awareness":f"Week {week}: Launch - build brand awareness","Consideration":f"Week {week}: Engage - drive prospects deeper","Intent":f"Week {week}: Capture - lock in high-intent leads","Conversion":f"Week {week}: Close - convert pipeline to reservations","Retention":f"Week {week}: Nurture - keep pipeline warm","Reactivation":f"Week {week}: Reactivate - win back cold leads"}
        return themes.get(phase, f"Week {week}: Campaign execution")

    def _week_objective(self, week, phase, persona):
        objs = {"Awareness":f"Maximise reach among {persona} audiences - target 1M+ impressions","Consideration":f"Drive {persona} prospects to listings and virtual tours","Intent":f"Capture {persona} lead form submissions - target CPL under benchmark","Conversion":f"Book site visits and private viewings with warm {persona} leads","Retention":f"Personalised follow-up sequence for {persona} leads in pipeline","Reactivation":f"Re-engage {persona} leads with a new offer or availability update"}
        return objs.get(phase, f"Week {week}: execute {persona} campaign")

    def _week_kpi(self, phase):
        return {"Awareness":"Impressions, Reach, Video Views, CPM","Consideration":"CTR, Engagement Rate, Sessions, Time on Site","Intent":"Lead Form Submissions, CPL, Quality Score","Conversion":"Site Visits Booked, Reservations, Conversion Rate","Retention":"Email Open Rate, WhatsApp Response Rate, Re-engagement %","Reactivation":"Reactivated Leads, Callback Rate, Pipeline Recovery %"}.get(phase, "Conversions")

    def _week_copy_note(self, phase, persona):
        notes = {"Awareness":f"Use brand video and lifestyle photography - lead with the emotional angle from the {persona} ad library","Consideration":f"Serve feature carousels and payment plan infographics - use the Facebook ad from the {persona} ad library","Intent":f"Switch to direct-response copy - use the WhatsApp message and email subject from the {persona} ad library","Conversion":f"Personalise outreach - use the email subject and direct call script from the {persona} ad library","Retention":f"Send progress updates and referral incentives - personalise using {persona} persona data","Reactivation":f"Deploy Instagram caption with new offer hook - reference the {persona} messaging framework"}
        return notes.get(phase, f"Deploy {persona} ad library assets for this phase")

    def _week_actions(self, week, phase, per_persona):
        base = {"Awareness":["Launch video ads across Instagram and Facebook for all persona tracks","Set up pixel tracking and audience segmentation before spend goes live","Brief creative team: ensure all assets are approved and scheduled","Enable retargeting audiences for future Consideration phase campaigns"],"Consideration":["Activate lead-gen forms on Facebook and Google - link to CRM","Deploy carousel ads featuring unit specs, amenities, and payment plans","Launch Google Search campaigns targeting high-intent keywords","Schedule email drip sequence for all form submissions"],"Intent":["Run lead qualification calls for all submissions collected so far","Increase budget on top-performing ad sets by 20-30%","Launch remarketing campaigns to website visitors and video viewers","Set up WhatsApp broadcast for warm leads with exclusive offer"],"Conversion":["Assign dedicated sales agent to each warm lead in the pipeline","Send personalised video walkthrough to top 20% priority leads","Host on-site launch event or private VIP viewing session","Deploy urgency-based ad copy: limited units, payment deadline"],"Retention":["Send weekly pipeline update email to all active leads","Deploy WhatsApp touchpoints for leads that attended site visits","Activate referral programme - offer incentive for introductions","Pause underperforming ad sets; reallocate budget to direct outreach"],"Reactivation":["Pull cold lead list from CRM - segment by original persona","Deploy reactivation email with subject line from ad library","Run social retargeting to dormant visitors with new creative","Offer limited-time payment plan or price incentive to re-engage"]}.get(phase, [f"Execute Week {week} campaign activities"])
        if per_persona:
            names = ", ".join(s["persona"] for s in per_persona[:3])
            base.append(f"Review per-persona performance for: {names} - adjust spend allocation accordingly")
        return base
