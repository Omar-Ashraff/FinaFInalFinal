from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import User, Company, ModeratorCompany, Role
from auth_utils import get_current_user

router = APIRouter(prefix="/moderator", tags=["moderator"])


def _check_access(current_user: User, company_id: int, db: Session):
    if current_user.role in [Role.MAIN_ADMIN, Role.ADMIN]:
        return
    assignment = db.query(ModeratorCompany).filter(
        ModeratorCompany.moderator_id == current_user.id,
        ModeratorCompany.company_id == company_id,
    ).first()
    if not assignment:
        raise HTTPException(status_code=403, detail="Not assigned to this company")


@router.get("/companies")
def my_companies(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in [Role.MAIN_ADMIN, Role.ADMIN, Role.MODERATOR]:
        raise HTTPException(status_code=403, detail="Moderator access required")

    if current_user.role in [Role.MAIN_ADMIN, Role.ADMIN]:
        companies = db.query(Company).all()
    else:
        ids = [a.company_id for a in db.query(ModeratorCompany).filter(ModeratorCompany.moderator_id == current_user.id).all()]
        companies = db.query(Company).filter(Company.id.in_(ids)).all()

    return [
        {
            "id": c.id, "name": c.name,
            "subscription_tier": c.subscription_tier,
            "subscription_status": c.subscription_status,
            "api_calls_used": c.api_calls_used,
            "api_calls_limit": c.api_calls_limit,
            "user_count": db.query(User).filter(User.company_id == c.id).count(),
        }
        for c in companies
    ]


@router.get("/companies/{company_id}/users")
def company_users(company_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role not in [Role.MAIN_ADMIN, Role.ADMIN, Role.MODERATOR]:
        raise HTTPException(status_code=403, detail="Moderator access required")
    _check_access(current_user, company_id, db)
    users = db.query(User).filter(User.company_id == company_id).all()
    return [
        {"id": u.id, "email": u.email, "name": u.name, "role": u.role, "is_active": u.is_active}
        for u in users
    ]
