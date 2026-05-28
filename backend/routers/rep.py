from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import User, Company, Role
from auth_utils import get_current_user, hash_password
from schemas import CreateUserRequest

router = APIRouter(prefix="/rep", tags=["rep"])

REP_ROLES = [Role.MAIN_ADMIN, Role.ADMIN, Role.COMPANY_REP]


def _get_company(current_user: User, db: Session) -> Company:
    if not current_user.company_id:
        raise HTTPException(status_code=400, detail="No company assigned to this account")
    company = db.query(Company).filter(Company.id == current_user.company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    return company


@router.get("/company")
def my_company(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in REP_ROLES:
        raise HTTPException(status_code=403, detail="Rep access required")
    company = _get_company(current_user, db)
    return {
        "id": company.id, "name": company.name,
        "subscription_tier": company.subscription_tier,
        "subscription_status": company.subscription_status,
        "billing_email": company.billing_email,
        "api_calls_used": company.api_calls_used,
        "api_calls_limit": company.api_calls_limit,
        "user_count": db.query(User).filter(User.company_id == company.id).count(),
        "created_at": company.created_at.isoformat(),
    }


@router.get("/company/users")
def company_users(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in REP_ROLES:
        raise HTTPException(status_code=403, detail="Rep access required")
    company = _get_company(current_user, db)
    users = db.query(User).filter(User.company_id == company.id).all()
    return [
        {
            "id": u.id, "email": u.email, "name": u.name, "role": u.role,
            "is_active": u.is_active, "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.post("/company/users", status_code=201)
def invite_user(body: CreateUserRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in REP_ROLES:
        raise HTTPException(status_code=403, detail="Rep access required")
    if body.role not in [Role.COMPANY_USER, Role.COMPANY_REP]:
        raise HTTPException(status_code=403, detail="Can only create company_user or company_rep accounts")
    company = _get_company(current_user, db)
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        email=body.email.lower(),
        name=body.name,
        password_hash=hash_password(body.password),
        role=body.role,
        company_id=company.id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role}


@router.patch("/company/users/{user_id}/toggle")
def toggle_user(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in REP_ROLES:
        raise HTTPException(status_code=403, detail="Rep access required")
    company = _get_company(current_user, db)
    user = db.query(User).filter(User.id == user_id, User.company_id == company.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found in your company")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")
    user.is_active = not user.is_active
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.delete("/company/users/{user_id}")
def remove_user(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in REP_ROLES:
        raise HTTPException(status_code=403, detail="Rep access required")
    company = _get_company(current_user, db)
    user = db.query(User).filter(User.id == user_id, User.company_id == company.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found in your company")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot remove yourself")
    db.delete(user)
    db.commit()
    return {"message": "User removed"}
