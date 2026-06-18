# MARKESTATE

**Multi-Agent AI Marketing Framework for Real Estate** · NGU Graduation Project 2025
Team: Mohamed El-Sayed, Salma Tawfik, Youssef Aboelezz, Omar Ashraf

Upload a real estate inventory (CSV/XLSX) and an 11-agent pipeline turns it into buyer
segments, personas, market research, lead scores, a week-by-week campaign plan,
multi-channel ad creative, email sequences, ROI forecasts, data-driven insights, and a
branded PDF — wrapped in a role-based workspace with a CRM, unit manager, campaign
tracker, content calendar, financial tools, and a NetLogo decision sandbox.

## Stack

- **Frontend:** React 18 + Vite, react-router, CSS Modules, Lenis, NetLogo Web
- **Backend:** FastAPI + Uvicorn, SQLAlchemy + SQLite, scikit-learn (K-Means), ReportLab
- **LLM:** provider-agnostic — Anthropic, Groq, or Gemini (falls back to rule-based)

## Prerequisites

- Python 3.12+
- Node.js 18+

## Run it (two terminals)

**1. Backend** (http://127.0.0.1:8000)
```bash
cd backend
python -m venv .venv && .venv\Scripts\activate      # Windows
# python -m venv .venv && source .venv/bin/activate # macOS/Linux
pip install -r requirements.txt
copy .env.example .env                               # then edit .env (see below)
python -m uvicorn main:app --reload
```

**2. Frontend** (http://localhost:5173)
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** and sign in with a demo account.

## Demo accounts

| Email | Password | Role |
|---|---|---|
| admin@markestate.com | Admin123! | Main Admin |
| mod@markestate.com | Demo123! | Moderator |
| rep@misrprop.com | Demo123! | Company Rep |
| user@misrprop.com | Demo123! | Company User |

(Seeded automatically on first startup.)

## LLM configuration (`backend/.env`)

Set **one** provider key. With none set, the pipeline still runs end to end using
rule-based fallbacks (no AI text). **Groq and Gemini have free tiers.**

```env
ANTHROPIC_API_KEY=          # priority 1
GROQ_API_KEY=               # priority 2 (free tier; GROQ_MODEL=llama-3.3-70b-versatile)
GEMINI_API_KEY=             # priority 3 (free tier; GEMINI_MODEL=gemini-2.5-flash-lite)
JWT_SECRET=...              # generate: python -c "import secrets; print(secrets.token_hex(32))"
```

A sample dataset is provided at `backend/data/sample_units.csv`.

## Tests

```bash
cd backend
python -m pytest          # 36 backend tests
```

## Documentation

In-depth write-ups live in [`docs/`](docs/):

- [`PROJECT_ANALYSIS.md`](docs/PROJECT_ANALYSIS.md) — full system analysis & methodology
- [`PIPELINE.md`](docs/PIPELINE.md) — the 11-agent pipeline, stage by stage
- [`SECURITY.md`](docs/SECURITY.md) — auth, RBAC, rate limiting, data isolation
- [`SIMULATION.md`](docs/SIMULATION.md) — the NetLogo agent-based decision sandbox
