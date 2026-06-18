# MARKESTATE — Full System Analysis & Methodology

Multi-Agent AI Marketing Framework for Real Estate · NGU Graduation Project 2025
Team: Mohamed El-Sayed, Salma Tawfik, Youssef Aboelezz, Omar Ashraf

---

> **Update — merged build (June 2026).** This document's core remains accurate; the
> following capabilities were added by merging the v7 fork: a **provider-agnostic LLM
> client** (Anthropic → Groq → Gemini → rule-based, `backend/llm.py`); a new
> **InsightsAgent** mining decision-grade facts from the user's own data; **sold-unit
> exclusion** + a portfolio-summary headline; **human-in-the-loop review checkpoints**
> (approve/edit personas and budgets mid-run); **editable results** + copy
> **regeneration** with a revertable original; a **NetLogo agent-based Simulation**
> (replacing the canvas funnel — see SIMULATION.md); and a full visual redesign. The
> operational layer (CRM/units/tracker/etc.) and security model below are unchanged. A
> **pytest suite (36 tests)** now covers the backend. Limitations §10 updated inline.

## 1. Abstract

MARKESTATE is a full-stack, multi-tenant SaaS platform that automates the entire real-estate marketing workflow. A user uploads a raw unit inventory or CRM export (CSV/XLSX); an orchestrated pipeline of **11 specialized agents** combines unsupervised machine learning (K-Means clustering), large language models (Claude Sonnet 4.6), and deterministic domain models to produce buyer segments, rich personas, market research, lead-priority scores, a week-by-week campaign plan, multi-channel ad creative, email nurture sequences, ROI forecasts, and a branded PDF report. The platform wraps this AI core in a role-based workspace (admin / moderator / company rep / company user) with a lead CRM, unit inventory manager, campaign performance tracker, content calendar, and financial calculators — closing the gap between AI-generated strategy and day-to-day sales operations in the Egyptian real-estate market.

---

## 2. System Architecture

```
┌──────────────────────── FRONTEND · React 18 + Vite ────────────────────────┐
│                                                                             │
│  /login ── role-based routing (react-router-dom 7)                          │
│     │                                                                       │
│     ├── /app        Company workspace: Overview · Pipeline · Agents ·       │
│     │               Simulation · Run Pipeline · Run History · Tools ·       │
│     │               Metrics  (+ AI Chat panel, Budget Simulator)            │
│     ├── /admin      Platform admin: users, companies, moderators,           │
│     │               API usage analytics, system health                      │
│     ├── /moderator  Read-only oversight of assigned companies + runs        │
│     └── /rep        Company management: team, subscription, usage           │
│                                                                             │
└───────────────┬─────────────────────────────────────────────────────────────┘
                │   REST (JSON) · SSE (chat stream) · WebSocket (pipeline
                │   progress) — all authenticated with JWT Bearer tokens
┌───────────────┴───────────────── BACKEND · FastAPI ─────────────────────────┐
│                                                                             │
│  Routers: /auth /admin /moderator /rep /leads /units /performance           │
│           /pipeline /agents /chat /health                                   │
│                                                                             │
│  Cross-cutting: JWT auth (token versioning) · sliding-window rate limiter   │
│  · role-scoped data access · additive migrations · demo seeding             │
│                                                                             │
│  ┌──────────────────── ORCHESTRATOR (11 agents) ──────────────────────┐     │
│  │ Ingestion → Clustering → Persona → Strategy → Research → Scoring   │     │
│  │ → Campaign → Content → Email → Analytics → Report                  │     │
│  └────────────────────────────────────────────────────────────────────┘     │
│         │                                  │                                │
└─────────┼──────────────────────────────────┼────────────────────────────────┘
          ▼                                  ▼
   SQLite (SQLAlchemy ORM)          Anthropic API (claude-sonnet-4-6)
   9 tables · jobs persisted        7 of 11 agents · rule-based fallback
```

---

## 3. Technology Stack

| Layer | Technology | Version | Role |
|---|---|---|---|
| Frontend framework | React | 18.3 | Component UI, hooks-based state |
| Build tool | Vite | 5.4 | Dev server (HMR), production bundling |
| Routing | react-router-dom | 7.15 | Role-based route guards |
| Styling | CSS Modules + design tokens | — | Dual light/dark theme, OKLCH-tuned warm neutrals, teal accent |
| Typography | DM Sans (UI) + Bebas Neue (display) | — | Two-register hierarchy |
| Backend framework | FastAPI | ≥0.115 | Async REST API, WebSocket, SSE, OpenAPI docs |
| ASGI server | Uvicorn | ≥0.30 | Production server |
| Data processing | pandas + numpy + openpyxl | 2.2 / 2.0 | CSV/XLSX parsing, feature engineering |
| Machine learning | scikit-learn | ≥1.6 | K-Means, StandardScaler, Silhouette, Davies-Bouldin |
| LLM | Anthropic Claude Sonnet 4.6 | API | Persona/strategy/content/email generation, chat |
| ORM / DB | SQLAlchemy 2 + SQLite | — | 9-table relational schema |
| Auth | python-jose (JWT HS256) + passlib (bcrypt) | — | Stateless auth + token versioning |
| PDF | ReportLab | ≥4.0 | Branded multi-section campaign report |
| Validation | Pydantic v2 | ≥2.8 | Request schemas, field validators |

**Languages:** Python 3.12 (backend) · JavaScript/JSX (frontend). **Total:** ~25 frontend components/pages, 12 agent modules, 7 routers.

---

## 4. The 11-Agent Pipeline (Methodology Core)

### 4.1 Agent inventory

| # | Agent | Technique | Input → Output | LLM? | Fallback |
|---|---|---|---|---|---|
| 1 | **Ingestion** | Heuristic format detection, column aliasing, categorical encoding (pandas) | Raw CSV/XLSX → normalized records (`crm` / `units` / `generic` mode) | No | — (deterministic) |
| 2 | **Clustering** | K-Means with z-score scaling; auto-K selection by Silhouette + Davies-Bouldin | Records → labeled buyer/unit clusters with centroid stats | No | — (deterministic) |
| 3 | **Persona** | LLM generation grounded in cluster statistics + Egyptian market context | Clusters → named personas (demographics, motivations, budget range, channels, quote) | Yes | Rule-based persona templates (13 archetypes) |
| 4 | **Strategy** | LLM + market database (7 Egyptian locations); channel-cost model (23 channels) | Personas → budget allocation, messaging framework, seed ad copy (FB/IG/video/email/WhatsApp) | Yes | Rule-based copy + cost tables |
| 5 | **Research** | Domain knowledge base (competitor DB: 20+ developers; channel benchmarks; timing windows) + LLM narrative | Strategies → competitor pricing gaps, channel ROI benchmarks, timing recommendations | Partial | Rule-based narrative |
| 6 | **Lead Scoring** | Weighted multi-criteria scoring model, 0–100 (see §4.3) | Personas + strategies → ranked priority list with rationale | No | — (deterministic) |
| 7 | **Campaign** | Phase-gated funnel planner (Awareness→Reactivation), unit prioritization, ad library | Strategies + units + weeks → week-by-week plan with objectives, creatives, action items | Yes (exec summary) | Rule-based summary |
| 8 | **Content** | LLM phase-aware creative production + targeting database | Plan → 60-sec video scripts, IG caption variants, FB/Google/LinkedIn targeting lists, 3-message WhatsApp drips | Yes | Rule-based variants |
| 9 | **Email** | LLM 5-email nurture sequence per persona (Intro → Value → Social Proof → Insight → Urgency; days 1/3/7/14/21) | Strategies → persona-matched drip sequences | Yes | Structured templates |
| 10 | **Analytics** | Deterministic funnel model: baseline vs AI-optimized scenarios, 3-tier revenue forecast | Plan + strategies → ROI, CPL, reservations, payback, weekly projections | No | — (deterministic) |
| 11 | **Report** | ReportLab document assembly (8 sections, branded) | Full result → downloadable PDF | No | — (deterministic) |

### 4.2 Inter-agent feedback loop

The pipeline is not purely linear — scoring feeds back into strategy:

```
Strategy ──► Research ──► Lead Scoring
                              │
              ┌───────────────┴───────────────┐
              ▼                               ▼
   Budget rebalancing                Auto-refinement
   (√-damped by score:               (personas scoring ≥80
   weight = max(score,10)^0.5,       get a second LLM pass
   preserves total budget,           on their strategy)
   prevents segment starvation)
              │                               │
              └───────────────┬───────────────┘
                              ▼
                       Campaign Planning
```

### 4.3 Lead scoring model (deterministic, explainable)

| Criterion | Max pts | Formula |
|---|---|---|
| Revenue opportunity | 30 | `min(30, unit_count × avg_price / 40M EGP)` — 30 pts ≈ 1.2B EGP at stake |
| Budget fit | 25 | 25 if avg unit price inside persona budget range; decays with gap (18 / 10 / 4) |
| Channel efficiency | 20 | `min(20, leads-per-million-EGP × 3)` |
| Competitive advantage | 15 | Avg pricing gap vs competitors: ≤−15% → 15 pts … ≥+15% → 4 pts |
| Market demand | 10 | Demand trend % ÷ 3, clamped [3, 10] |

Priority labels: **HIGH ≥80 · MEDIUM-HIGH ≥60 · MEDIUM ≥40 · LOW <40**. Every score ships with a human-readable rationale (top two drivers).

### 4.4 Analytics funnel model

| Stage rate | Baseline | AI-optimized | Source of uplift |
|---|---|---|---|
| Lead → site visit | 18% | 28% | Persona-matched targeting |
| Visit → reservation | 8% | 14% | Channel timing + message fit |
| Reservation → sale | 65% | 72% | Lead-score prioritization |
| Cost per lead | 2,500 EGP | −38% | Budget rebalancing |
| Conversion rate | 1.2% | +42% | Compound funnel effect |

Outputs: baseline vs optimized scenario, conservative/base/optimistic revenue forecast, payback period, per-week and per-persona projections.

### 4.5 Clustering quality control

- Standardized features (z-score) per detected mode: CRM (age, income score, motivation, source, quality, cash, interests) or Units (price/sqm, area, view, quality, delivery, coastal flag, discount).
- K is selected automatically by maximizing Silhouette score and checking Davies-Bouldin index across candidate K values (user can force K).
- Clusters get human-readable labels from centroid heuristics (e.g. "Luxury Coastal", "Strategic Investor") and are deduplicated.

### 4.6 Resilience design

Every LLM-dependent agent has a rule-based fallback: **the pipeline always completes**, even with no API key, billing failure, or malformed LLM output (JSON extraction with regex recovery). This was a deliberate methodology choice: deterministic skeleton, LLM enrichment.

---

## 5. Data & Persistence

### 5.1 Schema (9 tables)

```
companies 1──* users                    users 1──* pipeline_jobs
companies 1──* moderator_companies *──1 users (moderators)
companies 1──* api_usage *──1 users
companies 1──* leads          (created_by → users)
companies 1──* property_units (job_id → pipeline_jobs, optional)
companies 1──* campaign_week_actuals (job_id → pipeline_jobs)
users     1──* password_reset_tokens
```

| Table | Purpose | Notable fields |
|---|---|---|
| `companies` | Tenant + subscription | tier, status, api_calls_limit/used, billing_email |
| `users` | Accounts | role, bcrypt hash, **token_version** (revocation), is_active |
| `moderator_companies` | M:N moderator assignments | composite PK |
| `pipeline_jobs` | Persisted runs | UUID PK, status, step, **result JSON**, name, **visibility** (private/company) |
| `api_usage` | Cost tracking | endpoint, tokens, cost_egp |
| `leads` | CRM | 7-stage funnel, persona_name, budget, priority, source |
| `property_units` | Inventory | price, area, type, status cycle, AI priority, cluster link |
| `campaign_week_actuals` | Plan-vs-actual | spend, leads, visits, reservations per week |
| `password_reset_tokens` | Recovery | 1-hour expiry, single-use |

Job lifecycle: queued → running (in-memory + DB) → completed/failed (DB survives restart; WebSocket falls back to DB after restart).

---

## 6. Security Model

### 6.1 RBAC matrix

| Capability | main_admin | admin | moderator | company_rep | company_user |
|---|:-:|:-:|:-:|:-:|:-:|
| Manage admins | ✓ | — | — | — | — |
| Manage users/companies | ✓ | ✓ | — | — | — |
| Assign moderators | ✓ | ✓ | — | — | — |
| Platform usage analytics + health | ✓ | ✓ | — | — | — |
| View assigned companies (read-only) | ✓ | ✓ | ✓ | — | — |
| Manage own company team | ✓ | ✓ | — | ✓ | — |
| Run pipeline | ✓ | ✓ | ✓ | ✓ | ✓ |
| See all company runs / share runs | ✓ | ✓ | assigned | ✓ | shared only |
| CRM / units (write) | ✓ | ✓ | — | ✓ | own leads; read units |

### 6.2 Controls

| Control | Implementation |
|---|---|
| Authentication | JWT HS256, 24 h expiry, bcrypt password hashing |
| Session revocation | `token_version` claim — logout/password change invalidates all tokens |
| Login protection | Dual rate limit: 20/15min per IP + 10/15min per email; no email enumeration |
| API rate limiting | Sliding window: pipeline 10/h, chat 60/h (per user or IP) |
| Upload safety | Extension allowlist (.csv/.xlsx/.xls), 20 MB cap, filename sanitization |
| Data scoping | Every query filtered by company_id/role; run results require ownership or share |
| Password reset | Single-use tokens, 1 h expiry, old sessions invalidated |
| Frontend session | Auto-logout + redirect on any 401 |

---

## 7. Feature Inventory (Frontend)

### 7.1 Company workspace (`/app`, 8 tabs)

| Tab | Features |
|---|---|
| Overview | Project landing: framework summary, team, navigation shortcuts |
| Pipeline | Architecture visualization of the agent layers |
| Agents | Per-agent configuration: cluster K, budget, tone, refine pass, content formats, campaign weeks, **project brief** (developer, USPs, payment plan…) |
| Simulation | Agent-based funnel simulation on canvas: AI vs baseline modes, persona-colored agents, live KPIs, conversion rates loadable **from real run data** |
| Run Pipeline | Upload (drag-drop) → live 11-step progress (WebSocket) with ETA → inspectable per-step output → results dashboards: personas (avatar cards), strategies, campaign weeks, content library, email sequences, analytics (SVG charts, forecast), **budget simulator** (diminishing-returns ROI), **baseline comparison** (save a run as baseline, diff configs), CSV exports, copy-to-clipboard, PDF download, **sample demo mode** (no upload needed), **AI chat** grounded in results (SSE streaming) |
| Run History | All visible runs; per-run analytics summary; restore into pipeline view; **share/unshare with company** |
| Tools | 5 sub-tools: **Lead CRM** (7-stage kanban, priorities, persona tags), **Unit Inventory** (CRUD, status cycle, bulk import from run clusters), **Financial Calculators** (installments, ROI, commission), **Campaign Tracker** (AI-projected vs actual weekly performance with variance pills), **Content Calendar** (week-by-week content schedule) |
| Metrics | Project metrics dashboard |

### 7.2 Role dashboards

| Route | Audience | Content |
|---|---|---|
| `/admin` | Platform admins | User CRUD (role-guarded), company CRUD + subscription tiers, moderator assignment, 30-day API usage + cost (EGP) with daily chart, detailed health (DB, API key, jobs, rate limits) |
| `/moderator` | Moderators | Oversight stats, assigned-company rows with usage meters, team tables, recent pipeline runs (read-only) |
| `/rep` | Company reps | Company profile + subscription usage meter, team invite/deactivate/remove |

### 7.3 Platform-wide

Dark/light theme (persisted), toast notification system, two-click destructive confirms, click-to-fill demo accounts, password reset flow (dev link without SMTP), reduced-motion support, custom-branded PDF export.

---

## 8. API Surface (~45 endpoints)

| Router | Endpoints | Highlights |
|---|---|---|
| `/auth` | 5 | login, me, logout (revokes), forgot/reset password |
| `/pipeline` | 6 | run (multipart + config JSON), status, result, history, visibility, PDF report |
| `/ws` | 1 | WebSocket live progress (0.5 s cadence, DB fallback) |
| `/agents` | 5 | Standalone per-agent endpoints (ingest/cluster/persona/strategy/campaign) |
| `/chat` | 1 | SSE-streaming Claude chat grounded in run context |
| `/admin` | 12 | users, companies, assignments, api-usage, stats, health/detailed |
| `/moderator` | 2 | assigned companies, company users |
| `/rep` | 5 | company, team CRUD |
| `/leads` | 4 | CRM CRUD (role-scoped) |
| `/units` | 5 | inventory CRUD + bulk import |
| `/performance` | 2 | weekly actuals get/upsert |

---

## 9. Evaluation & Quality Signals

| Aspect | Mechanism |
|---|---|
| Clustering quality | Silhouette score + Davies-Bouldin index reported per run; auto-K |
| Forecast honesty | Explicit baseline assumptions vs uplift factors; conservative/base/optimistic bands |
| Plan vs reality | Campaign Tracker captures actual weekly spend/leads/visits/reservations and computes variance against AI projections — a built-in evaluation loop |
| Cost accounting | Token usage and EGP cost recorded per chat call; per-company API quotas |
| Resilience | Rule-based fallback for all 7 LLM call sites; pipeline never hard-fails on LLM errors |

---

## 10. Limitations & Future Work

| Limitation | Planned direction |
|---|---|
| Market/competitor data is a static curated knowledge base (2024 snapshot) | Retrieval-augmented research over refreshable document store (TF-IDF lexical RAG designed; embedding-swappable) |
| Chat sees only a result summary, not full campaign detail | RAG chat over chunked pipeline output with visible source citations |
| AI output → operations link is manual (unit import exists; persona tags freetext) | "Send to Workspace" completion flow; CRM persona dropdown + AI score badges on leads |
| English-only creative | Arabic / bilingual content generation toggle (market fit for Egyptian channels) |
| SQLite + in-memory rate limiter | Postgres + Redis for multi-process deployment |
| Uplift factors are benchmark-derived constants | Calibrate from accumulated Campaign Tracker actuals (closing the data flywheel) |

---

*Generated from full source analysis, June 2026.*
