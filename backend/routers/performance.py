from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import CampaignWeekActual, PipelineJob, User, Role
from auth_utils import get_current_user

router = APIRouter(prefix="/performance", tags=["performance"])

class WeekActualUpsert(BaseModel):
    actual_spend_egp:    float = 0.0
    actual_leads:        int   = 0
    actual_site_visits:  int   = 0
    actual_reservations: int   = 0
    notes:               Optional[str] = None

def _out(w: CampaignWeekActual) -> dict:
    return {
        "id": w.id, "job_id": w.job_id, "week_num": w.week_num,
        "actual_spend_egp": w.actual_spend_egp, "actual_leads": w.actual_leads,
        "actual_site_visits": w.actual_site_visits, "actual_reservations": w.actual_reservations,
        "notes": w.notes, "recorded_at": w.recorded_at.isoformat() if w.recorded_at else None,
    }

@router.get("/{job_id}")
def get_actuals(job_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        return []
    rows = db.query(CampaignWeekActual).filter(
        CampaignWeekActual.job_id == job_id,
        CampaignWeekActual.company_id == current_user.company_id,
    ).order_by(CampaignWeekActual.week_num).all()
    return [_out(r) for r in rows]

@router.put("/{job_id}/{week_num}")
def upsert_week(job_id: str, week_num: int, body: WeekActualUpsert, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        raise HTTPException(403, "No company associated")
    existing = db.query(CampaignWeekActual).filter(
        CampaignWeekActual.job_id == job_id,
        CampaignWeekActual.week_num == week_num,
        CampaignWeekActual.company_id == current_user.company_id,
    ).first()
    if existing:
        for k, v in body.model_dump(exclude_none=True).items():
            setattr(existing, k, v)
        db.commit()
        return _out(existing)
    row = CampaignWeekActual(
        company_id=current_user.company_id, job_id=job_id, week_num=week_num,
        **body.model_dump()
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _out(row)
