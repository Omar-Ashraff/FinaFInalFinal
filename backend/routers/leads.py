from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import Lead, User, Role
from auth_utils import get_current_user

router = APIRouter(prefix="/leads", tags=["leads"])

STAGES = ["awareness", "contacted", "qualified", "site_visit", "reserved", "sold", "lost"]

class LeadCreate(BaseModel):
    name:         str
    email:        Optional[str]   = None
    phone:        Optional[str]   = None
    source:       Optional[str]   = None
    stage:        str             = "awareness"
    persona_name: Optional[str]   = None
    budget_egp:   Optional[float] = None
    notes:        Optional[str]   = None
    priority:     str             = "medium"
    unit_ref:     Optional[str]   = None

class LeadUpdate(BaseModel):
    name:         Optional[str]   = None
    email:        Optional[str]   = None
    phone:        Optional[str]   = None
    source:       Optional[str]   = None
    stage:        Optional[str]   = None
    persona_name: Optional[str]   = None
    budget_egp:   Optional[float] = None
    notes:        Optional[str]   = None
    priority:     Optional[str]   = None
    unit_ref:     Optional[str]   = None

def _out(l: Lead) -> dict:
    return {
        "id": l.id, "name": l.name, "email": l.email, "phone": l.phone,
        "source": l.source, "stage": l.stage, "persona_name": l.persona_name,
        "budget_egp": l.budget_egp, "notes": l.notes, "priority": l.priority,
        "unit_ref": l.unit_ref, "company_id": l.company_id, "created_by": l.created_by,
        "created_at": l.created_at.isoformat() if l.created_at else None,
        "updated_at": l.updated_at.isoformat() if l.updated_at else None,
    }

@router.get("")
def list_leads(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        return []
    q = db.query(Lead).filter(Lead.company_id == current_user.company_id)
    if current_user.role == Role.COMPANY_USER:
        q = q.filter(Lead.created_by == current_user.id)
    return [_out(l) for l in q.order_by(Lead.created_at.desc()).all()]

@router.post("", status_code=201)
def create_lead(body: LeadCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        raise HTTPException(403, "No company associated")
    if body.stage not in STAGES:
        raise HTTPException(400, f"Invalid stage. Must be one of: {STAGES}")
    lead = Lead(company_id=current_user.company_id, created_by=current_user.id, **body.model_dump())
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return _out(lead)

@router.patch("/{lead_id}")
def update_lead(lead_id: int, body: LeadUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.company_id == current_user.company_id).first()
    if not lead:
        raise HTTPException(404, "Lead not found")
    if current_user.role == Role.COMPANY_USER and lead.created_by != current_user.id:
        raise HTTPException(403, "Access denied")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(lead, k, v)
    lead.updated_at = datetime.utcnow()
    db.commit()
    return _out(lead)

@router.delete("/{lead_id}")
def delete_lead(lead_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.company_id == current_user.company_id).first()
    if not lead:
        raise HTTPException(404, "Lead not found")
    if current_user.role == Role.COMPANY_USER and lead.created_by != current_user.id:
        raise HTTPException(403, "Access denied")
    db.delete(lead)
    db.commit()
    return {"message": "Deleted"}
