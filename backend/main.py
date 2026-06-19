"""
MARKESTATE — FastAPI Backend
Run with: uvicorn main:app --reload
"""

import asyncio
import json
import os
import pathlib
import threading
import uuid
import io
from datetime import datetime
from typing import Any, Optional

from dotenv import load_dotenv
load_dotenv()  # must run before auth_utils reads JWT_SECRET

MAX_UPLOAD_BYTES   = int(os.getenv("MAX_UPLOAD_MB", "20")) * 1024 * 1024
ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks, Depends, WebSocket, WebSocketDisconnect, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from rate_limit import check_limit, get_rate_stats

from orchestrator import Orchestrator, STEPS
from agents import (
    IngestionAgent, ClusteringAgent, PersonaAgent,
    StrategyAgent, ResearchAgent, CampaignAgent,
    ContentAgent, AnalyticsAgent, ReportAgent,
)

# ── Auth / DB ──────────────────────────────────────────────────────────────────
from database import engine, get_db
import models
from models import User, Company, ModeratorCompany, APIUsage, PipelineJob, Role
from auth_utils import get_current_user, get_current_user_optional, hash_password, require_admin
from routers import auth as auth_router
from routers import admin as admin_router
from routers import moderator as moderator_router
from routers import rep as rep_router
from routers import leads as leads_router
from routers import units as units_router
from routers import performance as performance_router

# Create tables
models.Base.metadata.create_all(bind=engine)

# ── DB migrations (additive only — safe to run every startup) ──────────────────
def _run_migrations():
    from sqlalchemy import text
    with engine.connect() as conn:
        for stmt in [
            "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE pipeline_jobs ADD COLUMN name TEXT",
            "ALTER TABLE pipeline_jobs ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'",
            "ALTER TABLE pipeline_jobs ADD COLUMN result_original TEXT",
        ]:
            try:
                conn.execute(text(stmt))
                conn.commit()
            except Exception:
                pass  # Column already exists

_run_migrations()


def _seed_demo_data():
    """Create demo accounts on first startup if DB is empty."""
    from database import SessionLocal
    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            return
        internal = Company(name="MARKESTATE Internal", subscription_tier="enterprise",
                           subscription_status="active", api_calls_limit=9999)
        demo_co  = Company(name="Misr Properties", subscription_tier="pro",
                           billing_email="billing@misrprop.com", api_calls_limit=200)
        db.add_all([internal, demo_co])
        db.flush()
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
app = FastAPI(title="MARKESTATE API", version="3.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", "http://localhost:3000",
        "http://127.0.0.1:5173", "http://127.0.0.1:3000",
        "http://localhost:4173", "http://127.0.0.1:4173",   # vite preview (prod build)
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
app.include_router(leads_router.router)
app.include_router(units_router.router)
app.include_router(performance_router.router)

# ── In-memory job store ────────────────────────────────────────────────────────
jobs: dict[str, dict[str, Any]] = {}


# ── Health ─────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "service": "MARKESTATE API v3.2"}


@app.get("/health/detailed")
def health_detailed(current_user: User = Depends(require_admin)):
    from database import SessionLocal
    from sqlalchemy import text

    # DB connectivity
    db_status = "ok"
    try:
        db = SessionLocal()
        db.execute(text("SELECT 1"))
        db.close()
    except Exception as e:
        db_status = f"error: {e}"

    # LLM provider presence (we don't make a live call to avoid cost)
    from llm import llm_provider_name
    provider = llm_provider_name()
    api_key_configured = provider != "rule-based"

    # Active / queued jobs in memory
    active_jobs   = sum(1 for j in jobs.values() if j["status"] in ("queued", "running"))
    total_in_mem  = len(jobs)

    # DB stats
    db = SessionLocal()
    try:
        today = datetime.utcnow().date()
        today_start = datetime(today.year, today.month, today.day)
        today_runs   = db.query(PipelineJob).filter(PipelineJob.created_at >= today_start).count()
        today_calls  = db.query(APIUsage).filter(APIUsage.created_at >= today_start).count()
        total_runs   = db.query(PipelineJob).count()
        last_job     = db.query(PipelineJob).order_by(PipelineJob.created_at.desc()).first()
    finally:
        db.close()

    return {
        "db":                db_status,
        "api_key":           "configured" if api_key_configured else "missing",
        "llm_provider":      provider,
        "active_jobs":       active_jobs,
        "jobs_in_memory":    total_in_mem,
        "today_pipeline_runs": today_runs,
        "today_api_calls":   today_calls,
        "total_pipeline_runs": total_runs,
        "last_run_at":       last_job.created_at.isoformat() if last_job else None,
        "rate_limits":       get_rate_stats(),
    }


# ── Pipeline ───────────────────────────────────────────────────────────────────

def _run_pipeline_bg(job_id: str, file_bytes: bytes, filename: str, weeks: int,
                     config: dict, user_id: Optional[int], company_id: Optional[int]):
    from database import SessionLocal

    def on_status(step_key: str, step_idx: int, message: str):
        jobs[job_id].update({
            "status": "running", "current_step": step_idx,
            "step_key": step_key, "step_message": message,
        })

    # Optional human-in-the-loop: pause at checkpoints until the reviewer
    # approves (or 30 min pass — a demo must never hang on a forgotten gate).
    review_callback = None
    if config.get("review_mode"):
        review_event = threading.Event()
        jobs[job_id]["_review_event"] = review_event

        def review_callback(stage: str, payload: dict):
            review_event.clear()
            jobs[job_id].pop("_review_edits", None)
            jobs[job_id].update({
                "status": "awaiting_review",
                "review": {"stage": stage, "data": payload},
                "step_message": ("Checkpoint: review the buyer segments, then approve to continue."
                                 if stage == "personas" else
                                 "Checkpoint: review the budget split, then approve to continue."),
            })
            review_event.wait(timeout=1800)
            edits = jobs[job_id].pop("_review_edits", None)
            jobs[job_id].update({"status": "running", "review": None})
            return edits

    try:
        result = Orchestrator().run(file_bytes, filename, weeks, on_status, config,
                                    review_callback=review_callback)
        jobs[job_id].update({
            "status": "completed", "current_step": len(STEPS) - 1,
            "step_message": "All agents completed. PDF report ready.",
            "result": result,
        })

        db = SessionLocal()
        try:
            # Persist completed job
            db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
            if db_job:
                db_job.status       = "completed"
                db_job.current_step = len(STEPS) - 1
                db_job.step_message = "All agents completed. PDF report ready."
                db_job.result       = json.dumps(result)
                db_job.completed_at = datetime.utcnow()

            # Track API usage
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
        db = SessionLocal()
        try:
            db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
            if db_job:
                db_job.status = "failed"
                db_job.error  = str(e)
                db_job.completed_at = datetime.utcnow()
            db.commit()
        finally:
            db.close()


@app.post("/pipeline/run")
async def pipeline_run(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    weeks: int = 8,
    config: str = Form("{}"),
    name: str = Form(""),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    check_limit("pipeline", request, current_user.id if current_user else None)

    # Validate extension
    ext = pathlib.Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"Invalid file type '{ext or 'none'}'. Only .csv and .xlsx files are accepted.")

    # Read and enforce size cap
    file_bytes = await file.read()
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File too large. Maximum is {MAX_UPLOAD_BYTES // 1024 // 1024} MB.")

    # Sanitize filename — strip any path components
    safe_filename = pathlib.Path(file.filename or "upload").name
    run_name = name.strip()[:80] if name else ""
    job_id = str(uuid.uuid4())
    try:
        config_dict = json.loads(config)
    except Exception:
        config_dict = {}

    user_id    = current_user.id         if current_user else None
    company_id = current_user.company_id if current_user else None

    # Persist job record to DB immediately
    db_job = PipelineJob(
        id=job_id, user_id=user_id, company_id=company_id,
        status="queued", name=run_name or None, filename=safe_filename, weeks=weeks,
    )
    db.add(db_job)
    db.commit()

    jobs[job_id] = {
        "status": "queued", "current_step": -1,
        "step_key": "", "step_message": "Pipeline queued.", "result": None,
    }
    background_tasks.add_task(
        _run_pipeline_bg, job_id, file_bytes, safe_filename, weeks, config_dict, user_id, company_id
    )
    return {"job_id": job_id, "status": "queued"}


@app.get("/pipeline/status/{job_id}")
def pipeline_status(job_id: str, db: Session = Depends(get_db)):
    # Check in-memory first (running job), fall back to DB (after restart)
    if job_id in jobs:
        j = jobs[job_id]
        return {
            "job_id": job_id, "status": j["status"],
            "current_step": j["current_step"], "step_key": j.get("step_key", ""),
            "step_message": j.get("step_message", ""), "total_steps": len(STEPS),
            "message": j.get("message", ""),
            "review": j.get("review"),
        }
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not db_job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {
        "job_id": job_id, "status": db_job.status,
        "current_step": db_job.current_step, "step_key": db_job.step_key or "",
        "step_message": db_job.step_message or "", "total_steps": len(STEPS),
        "message": db_job.error or "",
        "review": None,
    }


class ReviewApproval(BaseModel):
    personas: list | None = None   # per-index partial edits (None = unchanged)
    budgets:  list | None = None   # per-index {channel: amount} overrides


@app.post("/pipeline/review/{job_id}")
def pipeline_review_approve(
    job_id: str,
    body: ReviewApproval,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """Approve the current checkpoint (optionally with inline edits) and resume."""
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not _can_view_job(current_user, db_job, db):
        raise HTTPException(status_code=403, detail="You don't have access to this run")
    j = jobs.get(job_id)
    if not j:
        raise HTTPException(status_code=404, detail="Job not found or not running")
    if j.get("status") != "awaiting_review":
        raise HTTPException(status_code=400, detail="Job is not waiting for review")
    event = j.get("_review_event")
    if event is None:
        raise HTTPException(status_code=400, detail="Job has no active checkpoint")
    edits = {}
    if body.personas:
        edits["personas"] = body.personas
    if body.budgets:
        edits["budgets"] = body.budgets
    j["_review_edits"] = edits or None
    event.set()
    return {"ok": True}


def _can_view_job(user: Optional[User], db_job: Optional[PipelineJob], db: Session) -> bool:
    """Mirror the scoping rules of /pipeline/history for single-job access."""
    if db_job is None:
        return True  # legacy in-memory job with no DB record — nothing to scope by
    if not db_job.user_id and not db_job.company_id:
        return True  # anonymous run
    if not user:
        return False
    if user.role in (Role.MAIN_ADMIN, Role.ADMIN) or db_job.user_id == user.id:
        return True
    if user.role == Role.COMPANY_REP:
        return db_job.company_id == user.company_id
    if user.role == Role.MODERATOR:
        return db.query(ModeratorCompany).filter(
            ModeratorCompany.moderator_id == user.id,
            ModeratorCompany.company_id == db_job.company_id,
        ).first() is not None
    # company_user: only runs shared with the company
    return db_job.company_id == user.company_id and db_job.visibility == "company"


def _ensure_sim_payload(result):
    """Backfill derived sections for runs that predate them (no LLM calls)."""
    if isinstance(result, dict):
        if "sim_payload" not in result:
            from sim_builder import build_sim_payload
            result["sim_payload"] = build_sim_payload(result)
        if "insights" not in result:
            from agents import InsightsAgent
            agent = InsightsAgent()
            agent.client = None   # backfill must stay instant — facts only, no narrative
            result["insights"] = agent.run(None, result.get("clusters"),
                                           result.get("strategies"),
                                           analytics=result.get("analytics"),
                                           lead_scores=result.get("lead_scores"))
    return result


@app.get("/pipeline/result/{job_id}")
def pipeline_result(
    job_id: str,
    original: bool = False,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not _can_view_job(current_user, db_job, db):
        raise HTTPException(status_code=403, detail="You don't have access to this run")

    if not original and job_id in jobs:
        j = jobs[job_id]
        if j["status"] != "completed":
            raise HTTPException(status_code=400, detail=f"Job not complete: {j['status']}")
        return _ensure_sim_payload(j["result"])

    if not db_job:
        raise HTTPException(status_code=404, detail="Job not found")
    if db_job.status != "completed":
        raise HTTPException(status_code=400, detail=f"Job not complete: {db_job.status}")
    raw = (db_job.result_original or db_job.result) if original else db_job.result
    return _ensure_sim_payload(json.loads(raw))


class ResultPatchRequest(BaseModel):
    result: dict


MAX_RESULT_BYTES = 10 * 1024 * 1024


@app.patch("/pipeline/result/{job_id}")
def patch_pipeline_result(
    job_id: str,
    body: ResultPatchRequest,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """Persist user edits to a completed run. The first edit snapshots the
    pristine AI draft into result_original so it stays revertable."""
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not _can_view_job(current_user, db_job, db):
        raise HTTPException(status_code=403, detail="You don't have access to this run")
    raw = json.dumps(body.result)
    if len(raw) > MAX_RESULT_BYTES:
        raise HTTPException(status_code=413, detail="Edited result too large.")
    if not db_job:
        raise HTTPException(status_code=404, detail="Job not found")
    if db_job.status != "completed":
        raise HTTPException(status_code=400, detail=f"Job not complete: {db_job.status}")
    if db_job.result_original is None and db_job.result:
        db_job.result_original = db_job.result
    db_job.result = raw
    db.commit()
    if job_id in jobs and jobs[job_id].get("status") == "completed":
        jobs[job_id]["result"] = body.result        # keep memory cache consistent
    return {"ok": True}


# ── Copy-only regeneration ─────────────────────────────────────────────────────

class RegenerateRequest(BaseModel):
    project_brief: dict = {}


def _run_regenerate_bg(job_id: str, brief: dict):
    from database import SessionLocal
    from regenerate import regenerate_copy, REGEN_STEPS
    key = f"regen:{job_id}"

    def on_status(step, msg):
        jobs[key].update({"status": "running",
                          "current_step": REGEN_STEPS.index(step) if step in REGEN_STEPS else 0,
                          "step_key": step, "step_message": msg})

    db = SessionLocal()
    try:
        db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
        result = json.loads(db_job.result)
        new_result = regenerate_copy(result, brief=brief, notify=on_status)
        if db_job.result_original is None and db_job.result:
            db_job.result_original = db_job.result
        db_job.result = json.dumps(new_result)
        db.commit()
        if job_id in jobs and jobs[job_id].get("status") == "completed":
            jobs[job_id]["result"] = new_result
        jobs[key].update({"status": "completed", "current_step": len(REGEN_STEPS) - 1,
                          "step_message": "Copy regenerated."})
    except Exception as e:
        jobs[key].update({"status": "failed", "message": str(e)})
    finally:
        db.close()


@app.post("/pipeline/regenerate/{job_id}")
def pipeline_regenerate(
    job_id: str,
    body: RegenerateRequest,
    background_tasks: BackgroundTasks,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """Re-run only the copy/persona LLM steps against existing segments —
    budgets (incl. user overrides), lead scores, calendar, analytics are kept."""
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not _can_view_job(current_user, db_job, db):
        raise HTTPException(status_code=403, detail="You don't have access to this run")
    if not db_job:
        raise HTTPException(status_code=404, detail="Job not found")
    if db_job.status != "completed":
        raise HTTPException(status_code=400, detail=f"Job not complete: {db_job.status}")
    jobs[f"regen:{job_id}"] = {"status": "queued", "current_step": -1,
                               "step_key": "", "step_message": "Regeneration queued."}
    background_tasks.add_task(_run_regenerate_bg, job_id, body.project_brief)
    return {"job_id": job_id, "status": "queued"}


@app.get("/pipeline/regenerate/status/{job_id}")
def pipeline_regenerate_status(
    job_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not _can_view_job(current_user, db_job, db):
        raise HTTPException(status_code=403, detail="You don't have access to this run")
    j = jobs.get(f"regen:{job_id}")
    if not j:
        raise HTTPException(status_code=404, detail="No regeneration in progress for this job")
    return {"job_id": job_id, **{k: v for k, v in j.items() if not k.startswith("_")}, "total_steps": 4}


@app.get("/pipeline/history")
def pipeline_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(PipelineJob).filter(PipelineJob.status == "completed")
    if current_user.role in [Role.MAIN_ADMIN, Role.ADMIN]:
        pass  # see all
    elif current_user.role == Role.COMPANY_REP:
        query = query.filter(PipelineJob.company_id == current_user.company_id)
    elif current_user.role == Role.MODERATOR:
        from models import ModeratorCompany
        assigned = [mc.company_id for mc in db.query(ModeratorCompany).filter(ModeratorCompany.moderator_id == current_user.id).all()]
        query = query.filter(PipelineJob.company_id.in_(assigned))
    else:  # company_user
        query = query.filter(
            PipelineJob.company_id == current_user.company_id,
            PipelineJob.visibility == "company",
        )
    rows = query.order_by(PipelineJob.created_at.desc()).limit(50).all()
    return [
        {
            "job_id":       r.id,
            "name":         r.name or "",
            "filename":     r.filename,
            "weeks":        r.weeks,
            "status":       r.status,
            "visibility":   r.visibility or "private",
            "created_at":   r.created_at.isoformat() if r.created_at else None,
            "completed_at": r.completed_at.isoformat() if r.completed_at else None,
        }
        for r in rows
    ]


@app.patch("/pipeline/{job_id}/visibility")
def set_visibility(
    job_id: str,
    visibility: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if visibility not in ("private", "company"):
        raise HTTPException(400, "visibility must be 'private' or 'company'")
    if current_user.role not in [Role.MAIN_ADMIN, Role.ADMIN, Role.COMPANY_REP]:
        raise HTTPException(403, "Only reps and admins can change visibility")
    job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    if current_user.role == Role.COMPANY_REP and job.company_id != current_user.company_id:
        raise HTTPException(403, "Access denied")
    job.visibility = visibility
    db.commit()
    return {"job_id": job_id, "visibility": visibility}


@app.get("/pipeline/report/{job_id}")
def pipeline_report(
    job_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
    if not _can_view_job(current_user, db_job, db):
        raise HTTPException(status_code=403, detail="You don't have access to this run")

    result = None
    if job_id in jobs:
        j = jobs[job_id]
        if j["status"] != "completed":
            raise HTTPException(status_code=400, detail="Job not complete yet")
        result = j.get("result")
    else:
        if not db_job:
            raise HTTPException(status_code=404, detail="Job not found")
        if db_job.status != "completed":
            raise HTTPException(status_code=400, detail="Job not complete yet")
        result = json.loads(db_job.result) if db_job.result else None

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


# ── WebSocket: real-time pipeline progress ─────────────────────────────────────

@app.websocket("/ws/pipeline/{job_id}")
async def ws_pipeline(websocket: WebSocket, job_id: str):
    await websocket.accept()
    try:
        while True:
            if job_id in jobs:
                j = jobs[job_id]
                await websocket.send_json({
                    "job_id":       job_id,
                    "status":       j["status"],
                    "current_step": j["current_step"],
                    "step_key":     j.get("step_key", ""),
                    "step_message": j.get("step_message", ""),
                    "total_steps":  len(STEPS),
                    "message":      j.get("message", ""),
                    "review":       j.get("review"),
                })
                if j["status"] in ("completed", "failed"):
                    break
            else:
                # Job not in memory — check DB (e.g., after restart)
                from database import SessionLocal
                db = SessionLocal()
                try:
                    db_job = db.query(PipelineJob).filter(PipelineJob.id == job_id).first()
                    if db_job:
                        await websocket.send_json({
                            "job_id":       job_id,
                            "status":       db_job.status,
                            "current_step": db_job.current_step,
                            "step_key":     db_job.step_key or "",
                            "step_message": db_job.step_message or "",
                            "total_steps":  len(STEPS),
                            "message":      db_job.error or "",
                        })
                        break
                    else:
                        await websocket.send_json({"status": "not_found", "job_id": job_id})
                        break
                finally:
                    db.close()

            await asyncio.sleep(0.5)
    except WebSocketDisconnect:
        pass


# ── Individual agent endpoints ─────────────────────────────────────────────────

@app.post("/agents/ingest")
async def agent_ingest(request: Request, file: UploadFile = File(...),
                       current_user: Optional[User] = Depends(get_current_user_optional)):
    check_limit("pipeline", request, current_user.id if current_user else None)
    units = IngestionAgent().run(await file.read(), file.filename)
    return {"units": units, "row_count": len(units)}

class ClusterRequest(BaseModel):
    units: list
@app.post("/agents/cluster")
def agent_cluster(request: Request, body: ClusterRequest,
                  current_user: Optional[User] = Depends(get_current_user_optional)):
    check_limit("pipeline", request, current_user.id if current_user else None)
    return {"clusters": ClusteringAgent().run(body.units)}

class PersonaRequest(BaseModel):
    clusters: list
@app.post("/agents/persona")
def agent_persona(request: Request, body: PersonaRequest,
                  current_user: Optional[User] = Depends(get_current_user_optional)):
    check_limit("pipeline", request, current_user.id if current_user else None)
    return {"personas": PersonaAgent().run(body.clusters)}

class StrategyRequest(BaseModel):
    personas: list
@app.post("/agents/strategy")
def agent_strategy(request: Request, body: StrategyRequest,
                   current_user: Optional[User] = Depends(get_current_user_optional)):
    check_limit("pipeline", request, current_user.id if current_user else None)
    return {"strategies": StrategyAgent().run(body.personas)}

class CampaignRequest(BaseModel):
    strategies: list
    units: list
    weeks: int = 8
@app.post("/agents/campaign")
def agent_campaign(request: Request, body: CampaignRequest,
                   current_user: Optional[User] = Depends(get_current_user_optional)):
    check_limit("pipeline", request, current_user.id if current_user else None)
    return CampaignAgent().run(body.strategies, body.units, body.weeks)


# ── Chat (SSE streaming) ───────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    message: str
    context: dict = {}
    history: list = []
    api_key: str = ""

@app.post("/chat")
def chat_endpoint(
    request: Request,
    body: ChatRequest,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    check_limit("chat", request, current_user.id if current_user else None)
    from llm import get_llm_client
    if body.api_key:
        from anthropic import Anthropic
        client = Anthropic(api_key=body.api_key)
    else:
        client = get_llm_client()
    if client is None:
        raise HTTPException(
            status_code=400,
            detail="No LLM configured. Set ANTHROPIC_API_KEY, GROQ_API_KEY or GEMINI_API_KEY in backend/.env, or enter a Claude key in the settings panel.",
        )

    ctx       = body.context
    personas  = ctx.get("personas", [])
    analytics = ctx.get("analytics", {})
    km        = analytics.get("key_metrics", {})
    scores    = ctx.get("lead_scores", [])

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

    def generate():
        total_input  = 0
        total_output = 0
        with client.messages.stream(
            model="claude-sonnet-4-6", max_tokens=800, system=system, messages=messages,
        ) as stream:
            for text in stream.text_stream:
                yield f"data: {json.dumps({'text': text})}\n\n"
            final = stream.get_final_message()
            total_input  = final.usage.input_tokens
            total_output = final.usage.output_tokens

        yield f"data: {json.dumps({'done': True})}\n\n"

        # Track usage after stream ends
        try:
            usage_record = APIUsage(
                company_id=current_user.company_id if current_user else None,
                user_id=current_user.id if current_user else None,
                endpoint="/chat",
                tokens_used=total_input + total_output,
                cost_egp=round((total_input * 0.003 + total_output * 0.015) / 1000 * 50, 4),
            )
            db.add(usage_record)
            db.commit()
        except Exception:
            pass

    return StreamingResponse(generate(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
