from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
from models import PropertyUnit, User, Role
from auth_utils import get_current_user

router = APIRouter(prefix="/units", tags=["units"])

STATUSES = ["available", "reserved", "sold"]

class UnitCreate(BaseModel):
    name:       str
    ref:        Optional[str]   = None
    cluster:    Optional[str]   = None
    price_egp:  Optional[float] = None
    area_sqm:   Optional[float] = None
    location:   Optional[str]   = None
    unit_type:  Optional[str]   = None
    status:     str             = "available"
    priority:   Optional[str]   = None
    notes:      Optional[str]   = None
    job_id:     Optional[str]   = None

class UnitUpdate(BaseModel):
    name:       Optional[str]   = None
    ref:        Optional[str]   = None
    cluster:    Optional[str]   = None
    price_egp:  Optional[float] = None
    area_sqm:   Optional[float] = None
    location:   Optional[str]   = None
    unit_type:  Optional[str]   = None
    status:     Optional[str]   = None
    priority:   Optional[str]   = None
    notes:      Optional[str]   = None

class BulkUnitCreate(BaseModel):
    units: List[UnitCreate]

def _out(u: PropertyUnit) -> dict:
    return {
        "id": u.id, "name": u.name, "ref": u.ref, "cluster": u.cluster,
        "price_egp": u.price_egp, "area_sqm": u.area_sqm, "location": u.location,
        "unit_type": u.unit_type, "status": u.status, "priority": u.priority,
        "notes": u.notes, "job_id": u.job_id, "company_id": u.company_id,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }

@router.get("")
def list_units(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        return []
    units = db.query(PropertyUnit).filter(PropertyUnit.company_id == current_user.company_id)\
               .order_by(PropertyUnit.created_at.desc()).all()
    return [_out(u) for u in units]

@router.post("", status_code=201)
def create_unit(body: UnitCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        raise HTTPException(403, "No company associated")
    if body.status not in STATUSES:
        raise HTTPException(400, f"Invalid status")
    unit = PropertyUnit(company_id=current_user.company_id, **body.model_dump())
    db.add(unit)
    db.commit()
    db.refresh(unit)
    return _out(unit)

@router.post("/bulk", status_code=201)
def bulk_create_units(body: BulkUnitCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.company_id:
        raise HTTPException(403, "No company associated")
    created = []
    for u in body.units:
        if u.status not in STATUSES:
            raise HTTPException(400, f"Invalid status '{u.status}' on unit '{u.name}'")
        unit = PropertyUnit(company_id=current_user.company_id, **u.model_dump())
        db.add(unit)
        created.append(unit)
    db.commit()
    return {"created": len(created)}

@router.patch("/{unit_id}")
def update_unit(unit_id: int, body: UnitUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    unit = db.query(PropertyUnit).filter(PropertyUnit.id == unit_id, PropertyUnit.company_id == current_user.company_id).first()
    if not unit:
        raise HTTPException(404, "Unit not found")
    if current_user.role == Role.COMPANY_USER:
        raise HTTPException(403, "Only reps and admins can edit units")
    if body.status and body.status not in STATUSES:
        raise HTTPException(400, "Invalid status")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(unit, k, v)
    db.commit()
    return _out(unit)

@router.delete("/{unit_id}")
def delete_unit(unit_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    unit = db.query(PropertyUnit).filter(PropertyUnit.id == unit_id, PropertyUnit.company_id == current_user.company_id).first()
    if not unit:
        raise HTTPException(404, "Unit not found")
    if current_user.role == Role.COMPANY_USER:
        raise HTTPException(403, "Access denied")
    db.delete(unit)
    db.commit()
    return {"message": "Deleted"}
