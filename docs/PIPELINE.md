# MARKESTATE Pipeline — Detailed Technical Walkthrough

How a raw spreadsheet becomes a complete marketing campaign, agent by agent.

This document traces one pipeline run from upload to PDF, showing the exact data
that flows between the 11 agents, the configuration knobs at each stage, the
feedback loop, and the resilience model.

---

> **Update — merged build (June 2026).** The 11-stage flow below is unchanged, with
> these additions: ingestion now computes a **portfolio summary and drops already-sold
> units** (markets available stock only); an **InsightsAgent** runs after analytics to
> mine data-grounded findings; the orchestrator accepts an optional **`review_callback`**
> for two human checkpoints (personas, budgets); every result now carries
> **`insights`**, **`portfolio`**, and a **`sim_payload`** (for the NetLogo sim); and all
> LLM calls go through the provider-agnostic `llm.py` (Anthropic → Groq → Gemini →
> rule-based). Copy can be re-generated post-run via `regenerate.py`.

## 0. Entry point and execution model

```
POST /pipeline/run  (multipart: file + weeks + config JSON + name)
        │
        ├─ validate extension (.csv/.xlsx/.xls) and size (≤20 MB)
        ├─ sanitize filename, parse config JSON
        ├─ create PipelineJob row  (status="queued")
        ├─ register in-memory job   jobs[job_id]
        └─ schedule background task ── returns {job_id, status:"queued"} immediately
                    │
                    ▼
        _run_pipeline_bg()  →  Orchestrator().run(...)
                    │
        each agent calls on_status(step_key, idx, message)
                    │
        ┌───────────┴────────────┐
        ▼                        ▼
  WebSocket /ws/pipeline/{id}   PipelineJob row updated
  pushes progress @ 0.5s        on completion (result JSON saved)
```

The run is **asynchronous**. The HTTP call returns instantly with a `job_id`; the
frontend then opens a WebSocket to stream live progress, and finally calls
`GET /pipeline/result/{job_id}` once status is `completed`. Jobs are persisted, so
progress survives a server restart (the WebSocket falls back to the DB).

**Configuration object** (all optional, sensible defaults):

```json
{
  "clustering":    { "n_clusters": null },
  "strategy":      { "total_budget": null, "tone": "balanced", "refine": false },
  "content":       { "formats": ["video", "whatsapp", "instagram"] },
  "campaign":      { "weeks": 8 },
  "project_brief": { "developer": "", "project_name": "", "location": "",
                     "project_type": "", "usps": "", "payment_plan": "",
                     "delivery": "", "starting_price": "" }
}
```

---

## 1. The flow at a glance

```
 raw file
    │
    ▼
┌─────────────┐   records[]        ┌──────────────┐  clusters[]   ┌─────────────┐
│ 1 INGESTION │ ─────────────────► │ 2 CLUSTERING │ ────────────► │ 3 PERSONA   │
│ pandas      │  +_mode tag        │ K-Means      │  +sil/dbi     │ LLM         │
└─────────────┘                    └──────────────┘               └──────┬──────┘
                                                                  personas[]│
       ┌──────────────────────────────────────────────────────────────────┘
       ▼
┌─────────────┐  strategies[]   ┌─────────────┐  +research{}   ┌──────────────┐
│ 4 STRATEGY  │ ──────────────► │ 5 RESEARCH  │ ─────────────► │ 6 SCORING    │
│ LLM + costs │  budgets,copy   │ KB + LLM    │  competitors   │ rule-based   │
└─────────────┘                 └─────────────┘                └──────┬───────┘
                                                                scores[]│
       ┌───────── FEEDBACK LOOP (see §8) ───────────────────────────────┘
       ▼  budget rebalanced by score + HIGH personas auto-refined
┌─────────────┐  campaign_plan  ┌─────────────┐  content{}   ┌──────────────┐
│ 7 CAMPAIGN  │ ──────────────► │ 8 CONTENT   │ ───────────► │ 9 EMAIL      │
│ phase gates │  weekly plan    │ LLM creative│  assets      │ LLM 5-email  │
└─────────────┘                 └─────────────┘              └──────┬───────┘
                                                       email_sequences[]│
       ┌───────────────────────────────────────────────────────────────┘
       ▼
┌─────────────┐  analytics{}    ┌─────────────┐
│ 10 ANALYTICS│ ──────────────► │ 11 REPORT   │ ──► PDF bytes
│ funnel model│  ROI,forecast   │ ReportLab   │
└─────────────┘                 └─────────────┘
```

Final assembled result (the JSON saved to the job and returned to the frontend):

```json
{
  "clusters": [...], "personas": [...], "strategies": [...],
  "lead_scores": [...], "campaign_plan": {...}, "content": {...},
  "email_sequences": [...], "analytics": {...}, "report_ready": true
}
```

---

## 2. Stage 1 — Ingestion Agent

**Technique:** pure pandas, deterministic. No LLM.

**Job:** read any CSV/XLSX and normalize it into a list of record dicts the rest of
the pipeline understands, regardless of column naming.

**Format auto-detection** — scores the header against signal sets:

| Mode | Trigger signals (column names) | Feature columns produced |
|---|---|---|
| `crm` | lead_id, client_name, assigned_persona, income_class, purchase_motivation, lead_quality_score | age, income_score, motivation_score, source_score, lead_quality_score, is_cash, interest_count |
| `units` | price, area, price_egp, area_sqm, view, quality, delivery_year | price_per_sqm, area, view_score, quality_score, years_to_delivery, is_north_coast, discount |
| `generic` | anything else | all numeric columns + label-encoded categoricals |

**Column aliasing:** each canonical field has a list of accepted aliases (e.g.
`price` ← {price, price_egp, total_price, asking_price}), so messy real-world headers
still map correctly.

**Categorical encoding:** known ordinal fields are scored, e.g.

```
income_class:  "middle class"→1  "high salary"→2 … "ultra high net worth"→6
motivation:    mapped to motivation_score
lead_source:   mapped to source_score
```

**Output:** `list[dict]`, every record carrying a `_mode` tag (and `_feature_cols`
/ `_label_hint` for generic mode) so downstream agents self-configure.

---

## 3. Stage 2 — Clustering Agent

**Technique:** scikit-learn K-Means with z-score standardization. Deterministic
(`random_state=42`). No LLM.

**Steps:**
1. Select features from the `_mode` tag (CRM vs units vs generic feature list).
2. Build matrix `X`, drop invalid rows, `StandardScaler` to zero mean / unit variance.
3. **Auto-select K**: if the user did not force `n_clusters`, sweep K = 2…min(6, n/2),
   fit K-Means at each, pick the K with the highest **Silhouette score**.
4. Refit at best K, compute final **Silhouette** and **Davies-Bouldin index**.
5. Build cluster objects, assign human-readable labels from centroid heuristics,
   deduplicate collisions (`Luxury Coastal A`, `Luxury Coastal B`).

**Label heuristics (examples):**

```
CRM:    income≥5 & motivation≥5 → "Elite Tycoon"
        income≥4               → "Global Citizen / Expat"
        motivation≥4           → "Strategic Investor"   …
Units:  psm≥25k & coastal      → "Luxury Coastal"
        psm≥20k                → "Ultra-Premium"
        psm≥12k & inland       → "Premium Cairo"        …
```

**Output per cluster:**

```json
{
  "id": 0, "label": "Luxury Coastal", "unit_count": 47,
  "units": [ ...member records... ],
  "centroid": { "avg_price": 8200000, "avg_area": 210, "locations": {...} },
  "silhouette_score": 0.58, "davies_bouldin": 0.74
}
```

> The Silhouette and Davies-Bouldin values are the **real cluster-quality metrics**
> for the run. They are currently computed but not surfaced on the Metrics page (see
> project analysis, item 3b).

---

## 4. Stage 3 — Persona Agent

**Technique:** Claude (`claude-sonnet-4-6`) grounded in cluster statistics +
Egyptian market context. Rule-based fallback (13 archetype templates).

**Prompt grounding:** the LLM receives the cluster label, unit count, average price,
area, price/sqm, primary location, coastal fraction, and the project brief, then is
asked for **strict JSON** with fixed keys. A regex extracts the JSON; on any failure
it falls back to a templated persona.

**Output per persona:**

```json
{
  "name": "Coastal Lifestyle Seekers",
  "age_range": "40-60", "income_level": "Very High",
  "description": "2-sentence buyer description",
  "motivations": ["...", "...", "..."],
  "pain_points": ["...", "..."],
  "preferred_channels": ["Premium Display Ads", "Instagram", "LinkedIn", "Email"],
  "messaging_angle": "single most effective message",
  "budget_range": "6,000,000 - 11,000,000 EGP",
  "cluster_id": 0, "cluster_label": "Luxury Coastal", "unit_count": 47
}
```

---

## 5. Stage 4 — Strategy Agent

**Technique:** Claude + deterministic cost/market models. Fallback rule-based copy.

**Produces per persona:**
- **Market research block**: demand trend, avg price/sqm, top competitors, demand
  drivers (from a 7-location Egyptian `MARKET_DATA` table: Cairo, North Coast, NAC,
  Sheikh Zayed, 6th October, Maadi, Alexandria).
- **Channel selection + budget allocation**: spreads `total_budget` across the
  persona's channels using a 23-channel cost model (`CHANNEL_COSTS`, EGP CPL).
- **Messaging framework**: emotional / rational / lifestyle angles.
- **Seed ad copy**: Facebook, Instagram, 45-sec video script, email, WhatsApp.
- **`avg_cpl`, `est_leads`, `total_budget`** per persona (drive scoring + analytics).

`tone` ("balanced" / others) and `refine` (extra LLM polish pass) are config knobs.

---

## 6. Stage 5 — Research Agent

**Technique:** domain knowledge base + LLM narrative synthesis. Partial LLM.

Enriches each strategy with a `research` block:

| Field | Source |
|---|---|
| `competitor_analysis` | `COMPETITOR_DB` (20+ named Egyptian developers by location) — computes our price/sqm vs each competitor, a signed `pricing_gap` (e.g. "-12%"), positioning, and their strength/weakness |
| `channel_benchmarks` | `CHANNEL_ROI` table — avg CPL, CTR, lead quality, best-for, per channel |
| `timing_windows` | `TIMING_WINDOWS` — best days/hours per funnel phase with rationale |
| `research_narrative` | 3-sentence LLM market summary (rule-based fallback) |
| `data_sources` | citation list |

> This is curated-knowledge lookup, not document retrieval. The "RAG" label in the UI
> is aspirational until a retriever is added (project analysis, item 3a).

---

## 7. Stage 6 — Lead Scoring Agent

**Technique:** weighted multi-criteria model, 0-100. Deterministic, fully explainable.

Pairs each persona with its strategy and scores it:

| Criterion | Max | Driver |
|---|---|---|
| Revenue opportunity | 30 | unit_count × avg_unit_price (30 pts ≈ 1.2B EGP) |
| Budget fit | 25 | unit price inside persona budget_range (decays with gap) |
| Channel efficiency | 20 | est_leads per million EGP of spend |
| Competitive advantage | 15 | avg pricing_gap vs competitors (cheaper = higher) |
| Market demand | 10 | location demand-trend % ÷ 3 |

Ranks personas by total, assigns priority (**HIGH ≥80 / MEDIUM-HIGH ≥60 / MEDIUM ≥40
/ LOW**), and writes a human-readable `rationale` naming the top two drivers.

**Output per persona:**

```json
{
  "persona": "Coastal Lifestyle Seekers", "cluster_id": 0,
  "score": 84, "priority": "HIGH", "rank": 1,
  "breakdown": { "revenue_opportunity": 30, "budget_fit": 25, ... },
  "rationale": "HIGH priority — driven by revenue opportunity and budget fit"
}
```

---

## 8. The feedback loop (the methodology highlight)

After scoring, the pipeline **loops back** before campaign planning. This is what
makes it a coordinated system, not a linear chain:

```
scores ──► _rebalance_by_score(strategies, scores)
              weight_i = max(score_i, 10) ** 0.5      (√-damping)
              new_budget_i = total_budget × weight_i / Σweights
              → reallocates each channel split + recomputes est_leads
              → high scorers get more budget, but √-damping prevents
                low-scoring segments from being starved to zero
                (total budget is preserved exactly)

scores ──► auto-refine
              high_ids = { clusters with score ≥ 80 }
              for each HIGH strategy: StrategyAgent.refine_one(...)
              → a second LLM pass sharpens copy for top segments only
                (cost-controlled: only the personas that matter most)
```

The rebalanced, refined `strategies` (now called `enriched`) are what flow into
campaign planning. Budget follows opportunity; LLM spend follows priority.

---

## 9. Stage 7 — Campaign Agent

**Technique:** phase-gated funnel planner + ad-library builder. LLM exec summary only.

- **Unit prioritization**: scores and ranks units by attractiveness.
- **Phase gating**: weeks map to funnel phases —
  `Awareness → Consideration → Intent → Conversion → Retention → Reactivation`,
  each with goals, recommended channels, and creative briefs.
- **Weekly plan**: per-week objective, channels, creative direction, action items.
- **Ad library**: all 5 ad formats per persona.
- **Executive summary**: LLM (rule-based fallback).

**Output (top level):**

```json
{
  "total_weeks": 8, "total_budget": 4200000, "total_est_leads": 1850,
  "personas_targeted": 4, "total_units_planned": 120,
  "weekly_plan": [ { "week": 1, "phase": "Awareness", ... } ],
  "ad_library": {...}, "executive_summary": "..."
}
```

---

## 10. Stage 8 — Content Agent

**Technique:** Claude phase-aware creative production + targeting database. Fallback.

Adapts messaging to each campaign phase (Awareness tone ≠ Conversion tone) and
generates:
- Phase-aware ad-copy variants
- Extended 60-sec video scripts (scene-by-scene)
- Multi-caption Instagram variants per persona
- Facebook / Google / LinkedIn **targeting lists** (interest audiences, keywords,
  filters from a curated `FACEBOOK_INTERESTS` DB)
- WhatsApp 3-message drip sequences

Config knob: `formats` selects which asset types to produce. Returns a `content`
object with a `total_assets` count.

---

## 11. Stage 9 — Email Agent

**Technique:** Claude 5-email nurture sequence per persona. Structured fallback.

Fixed cadence:

| # | Type | Day | Intent |
|---|---|---|---|
| 1 | introduction | 1 | warm welcome, introduce project |
| 2 | value_prop | 3 | payment plan + key features |
| 3 | social_proof | 7 | developer track record, units selling |
| 4 | market_insight | 14 | why buy now in Egypt |
| 5 | urgency_close | 21 | limited units, price-increase warning, CTA |

> Generates email **content** only. There is no SMTP send integration for campaign
> emails (SMTP is wired for password reset only).

---

## 12. Stage 10 — Analytics Agent

**Technique:** deterministic funnel + revenue model. No LLM.

Builds two scenarios and compares them:

| Funnel rate | Baseline | AI-optimized |
|---|---|---|
| Lead → site visit | 18% | 28% |
| Visit → reservation | 8% | 14% |
| Reservation → sale | 65% | 72% |
| Cost per lead | 2,500 EGP | −38% |
| Conversion rate | 1.2% | +42% |

**Output (`analytics` object):** `baseline_scenario`, `optimized_scenario`, uplift
deltas, a 3-tier `revenue_forecast` (conservative / base / optimistic), `weekly`
projections, `per_persona` metrics, and a `key_metrics` summary (projected ROI,
reservations, cost per lead) used across the dashboards and chat.

---

## 13. Stage 11 — Report Agent

**Technique:** ReportLab PDF assembly. Deterministic.

Consumes the full result and renders a branded A4 PDF with 8 sections: cover,
executive summary, clustering analysis, personas, market research & strategy,
campaign plan, content & targeting, analytics & ROI. Served on demand via
`GET /pipeline/report/{job_id}` (regenerated from the stored result, access-scoped).

---

## 14. Resilience model

Every LLM-dependent agent (Persona, Strategy, Research, Campaign summary, Content,
Email) is wrapped:

```
if self.client:        # ANTHROPIC_API_KEY present
    try LLM call → regex-extract JSON → validate
    on ANY failure (auth, billing, rate, malformed) → log → fall through
fall back to rule-based generation
```

Consequence: **the pipeline always produces a complete result**, even with no API
key. The trade-off is that without a real key the output is the deterministic
skeleton (templates + curated data), not genuine LLM content.

---

## 15. Progress reporting

Each stage calls `notify(step_key, message)` → `status_callback` → updates the
in-memory job. The orchestrator's `STEPS` list is the single source of truth for step
order and is imported by both `main.py` and the frontend step list:

```
ingestion → clustering → persona → strategy → research → scoring
→ campaign → content → email → analytics → report
```

The WebSocket pushes `{status, current_step, step_key, step_message, total_steps}`
every 0.5s; the frontend renders the live step list with per-step ETAs and lets the
user click any completed step to inspect its raw output.

---

*Generated from source analysis of `backend/orchestrator.py` and `backend/agents/*.py`.*
