"""
MARKESTATE — FastAPI Backend
Run with: uvicorn main:app --reload
"""

import os
import uuid
import io
from typing import Any, Optional

import json
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from orchestrator import Orchestrator
from agents import (
    IngestionAgent, ClusteringAgent, PersonaAgent,
    StrategyAgent, ResearchAgent, CampaignAgent,
    ContentAgent, AnalyticsAgent, ReportAgent,
)

# ── Auth / DB ──────────────────────────────────────────────────────────────────
from database import engine, get_db
import models
from models import User, Company, ModeratorCompany, APIUsage, Role
from auth_utils import get_current_user_optional, hash_password
from routers import auth as auth_router
from routers import admin as admin_router
from routers import moderator as moderator_router
from routers import rep as rep_router

# Create tables
models.Base.metadata.create_all(bind=engine)


def _seed_demo_data():
    """Create demo accounts on first startup if DB is empty."""
    from database import SessionLocal
    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            return  # Already seeded

        # Companies
        internal = Company(name="MARKESTATE Internal", subscription_tier="enterprise",
                           subscription_status="active", api_calls_limit=9999)
        demo_co  = Company(name="Misr Properties", subscription_tier="pro",
                           billing_email="billing@misrprop.com", api_calls_limit=200)
        db.add_all([internal, demo_co])
        db.flush()

        # Users
        users = [
            User(email="admin@markestate.com",    name="Main Admin",    role=Role.MAIN_ADMIN,
                 password_hash=hash_password("Admin123!"),  company_id=internal.id),
            User(email="mod@markestate.com",      name="Sara Moderator", role=Role.MODERATOR,
                 password_hash=hash_password("Demo123!"),  company_id=None),
            User(email="rep@misrprop.com",        name="Ahmed Rep",     role=Role.COMPANY_REP,
                 password_hash=hash_password("Demo123!"),  company_id=demo_co.id),
            User(email="user@misrprop.com",       name="Hana User",     role=Role.COMPANY_USER,
                 password_hash=hash_password("Demo123!"),  company_id=demo_co.id),
        ]
        db.add_all(users)
        db.flush()

        # Assign moderator to demo company
        db.add(ModeratorCompany(moderator_id=users[1].id, company_id=demo_co.id))
        db.commit()
        print("✓ Demo data seeded — admin@markestate.com / Admin123!")
    except Exception as e:
        db.rollback()
        print(f"Seed warning: {e}")
    finally:
        db.close()


_seed_demo_data()

# ── App ────────────────────────────────────────────────────────────────────────
app = FastAPI(title="MARKESTATE API", version="3.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", "http://localhost:3000",
        "http://127.0.0.1:5173", "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────────
app.include_router(auth_router.router)
app.include_router(admin_router.router)
app.include_router(moderator_router.router)
app.include_router(rep_router.router)

# ── In-memory job store ────────────────────────────────────────────────────────
jobs: dict[str, dict[str, Any]] = {}

STEPS = [
    "ingestion", "clustering", "persona", "strategy",
    "research", "campaign", "content", "analytics", "report",
]


# ── Health ─────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "service": "MARKESTATE API v3.1"}


# ── Pipeline ───────────────────────────────────────────────────────────────────

def _run_pipeline_bg(job_id: str, file_bytes: bytes, filename: str, weeks: int,
                     config: dict, user_id: Optional[int], company_id: Optional[int]):
    from database import SessionLocal
    from datetime import datetime

    def on_status(step_key: str, step_idx: int, message: str):
        jobs[job_id].update({
            "status": "running", "current_step": step_idx,
            "step_key": step_key, "step_message": message,
        })
    try:
        result = Orchestrator().run(file_bytes, filename, weeks, on_status, config)
        jobs[job_id].update({
            "status": "completed", "current_step": len(STEPS) - 1,
            "step_message": "All agents completed. PDF report ready.",
            "result": result,
        })
        # Track usage
        db = SessionLocal()
        try:
            usage = APIUsage(
                company_id=company_id, user_id=user_id,
                endpoint="/pipeline/run", tokens_used=0, cost_egp=0.0,
            )
            db.add(usage)
            if company_id:
                co = db.query(Company).filter(Company.id == company_id).first()
                if co:
                    co.api_calls_used = (co.api_calls_used or 0) + 1
            db.commit()
        finally:
            db.close()
    except Exception as e:
        jobs[job_id].update({"status": "failed", "message": str(e)})


@app.post("/pipeline/run")
async def pipeline_run(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    weeks: int = 8,
    config: str = Form("{}"),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    job_id     = str(uuid.uuid4())
    file_bytes = await file.read()
    try:
        config_dict = json.loads(config)
    except Exception:
        config_dict = {}

    jobs[job_id] = {
        "status": "queued", "current_step": -1,
        "step_key": "", "step_message": "Pipeline queued.", "result": None,
    }
    user_id    = current_user.id         if current_user else None
    company_id = current_user.company_id if current_user else None
    background_tasks.add_task(
        _run_pipeline_bg, job_id, file_bytes, file.filename, weeks, config_dict, user_id, company_id
    )
    return {"job_id": job_id, "status": "queued"}


@app.get("/pipeline/status/{job_id}")
def pipeline_status(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    j = jobs[job_id]
    return {
        "job_id": job_id, "status": j["status"],
        "current_step": j["current_step"], "step_key": j.get("step_key", ""),
        "step_message": j.get("step_message", ""), "total_steps": len(STEPS),
        "message": j.get("message", ""),
    }


@app.get("/pipeline/result/{job_id}")
def pipeline_result(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    j = jobs[job_id]
    if j["status"] != "completed":
        raise HTTPException(status_code=400, detail=f"Job not complete: {j['status']}")
    return j["result"]


@app.get("/pipeline/report/{job_id}")
def pipeline_report(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    j = jobs[job_id]
    if j["status"] != "completed":
        raise HTTPException(status_code=400, detail="Job not complete yet")
    result = j.get("result")
    if not result:
        raise HTTPException(status_code=404, detail="No result found")
    try:
        pdf_bytes = ReportAgent().run(result)
        return StreamingResponse(
            io.BytesIO(pdf_bytes), media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=markestate_campaign_report.pdf"},
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {e}")


# ── Individual agent endpoints ─────────────────────────────────────────────────

@app.post("/agents/ingest")
async def agent_ingest(file: UploadFile = File(...)):
    units = IngestionAgent().run(await file.read(), file.filename)
    return {"units": units, "row_count": len(units)}

class ClusterRequest(BaseModel):
    units: list
@app.post("/agents/cluster")
def agent_cluster(body: ClusterRequest):
    return {"clusters": ClusteringAgent().run(body.units)}

class PersonaRequest(BaseModel):
    clusters: list
@app.post("/agents/persona")
def agent_persona(body: PersonaRequest):
    return {"personas": PersonaAgent().run(body.clusters)}

class StrategyRequest(BaseModel):
    personas: list
@app.post("/agents/strategy")
def agent_strategy(body: StrategyRequest):
    return {"strategies": StrategyAgent().run(body.personas)}

class CampaignRequest(BaseModel):
    strategies: list
    units: list
    weeks: int = 8
@app.post("/agents/campaign")
def agent_campaign(body: CampaignRequest):
    return CampaignAgent().run(body.strategies, body.units, body.weeks)


# ── Chat ───────────────────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    message: str
    context: dict = {}
    history: list = []
    api_key: str = ""

@app.post("/chat")
def chat_endpoint(
    body: ChatRequest,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    from anthropic import Anthropic
    api_key = body.api_key or os.getenv("ANTHROPIC_API_KEY", "")
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="No API key provided. Enter your Claude API key in the settings panel.",
        )

    client   = Anthropic(api_key=api_key)
    ctx      = body.context
    personas = ctx.get("personas", [])
    analytics = ctx.get("analytics", {})
    km       = analytics.get("key_metrics", {})
    scores   = ctx.get("lead_scores", [])

    system = f"""You are MARKESTATE AI, an expert real estate marketing analyst.

The user ran the MARKESTATE multi-agent pipeline. Here are the results:
- Buyer segments: {len(ctx.get('clusters', []))}
- Personas: {', '.join(p.get('name', '?') for p in personas[:6])}
- Projected ROI: {km.get('projected_roi', 'N/A')}
- Projected reservations: {km.get('projected_reservations', 'N/A')}
- Cost per lead: {km.get('cost_per_lead', 'N/A')} EGP
- Lead priority ranking: {', '.join(f"{s.get('persona','?')} (#{s.get('rank','?')}, score {s.get('score','?')}/100)" for s in scores[:4])}

Answer questions about this campaign, the personas, budget allocation, strategies, or Egyptian real estate marketing.
Be concise, data-driven, and actionable. Use bullet points where it helps readability."""

    messages = body.history[-10:] + [{"role": "user", "content": body.message}]
    response = client.messages.create(
        model="claude-sonnet-4-6", max_tokens=800, system=system, messages=messages,
    )
    reply = response.content[0].text

    # Track usage
    try:
        usage_record = APIUsage(
            company_id=current_user.company_id if current_user else None,
            user_id=current_user.id if current_user else None,
            endpoint="/chat",
            tokens_used=response.usage.input_tokens + response.usage.output_tokens,
            cost_egp=round((response.usage.input_tokens * 0.003 + response.usage.output_tokens * 0.015) / 1000 * 50, 4),
        )
        db.add(usage_record)
        db.commit()
    except Exception:
        pass  # Non-fatal

    return {"reply": reply}
