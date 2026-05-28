from datetime import datetime
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, ForeignKey
from sqlalchemy.orm import relationship
from database import Base


class Role:
    MAIN_ADMIN   = "main_admin"
    ADMIN        = "admin"
    MODERATOR    = "moderator"
    COMPANY_REP  = "company_rep"
    COMPANY_USER = "company_user"
    ALL = [MAIN_ADMIN, ADMIN, MODERATOR, COMPANY_REP, COMPANY_USER]
    ADMIN_ROLES = [MAIN_ADMIN, ADMIN]


class Company(Base):
    __tablename__ = "companies"
    id                  = Column(Integer, primary_key=True, index=True)
    name                = Column(String, nullable=False)
    subscription_tier   = Column(String, default="starter")   # starter | pro | enterprise
    subscription_status = Column(String, default="active")    # active | suspended | cancelled
    billing_email       = Column(String, nullable=True)
    api_calls_limit     = Column(Integer, default=100)
    api_calls_used      = Column(Integer, default=0)
    created_at          = Column(DateTime, default=datetime.utcnow)

    users      = relationship("User", back_populates="company", foreign_keys="User.company_id")
    moderators = relationship("ModeratorCompany", back_populates="company")
    api_usage  = relationship("APIUsage", back_populates="company")


class User(Base):
    __tablename__ = "users"
    id            = Column(Integer, primary_key=True, index=True)
    email         = Column(String, unique=True, nullable=False, index=True)
    name          = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    role          = Column(String, nullable=False)
    company_id    = Column(Integer, ForeignKey("companies.id"), nullable=True)
    is_active     = Column(Boolean, default=True)
    created_at    = Column(DateTime, default=datetime.utcnow)

    company  = relationship("Company", back_populates="users", foreign_keys=[company_id])
    moderated = relationship("ModeratorCompany", back_populates="moderator")
    api_usage = relationship("APIUsage", back_populates="user")


class ModeratorCompany(Base):
    __tablename__ = "moderator_companies"
    moderator_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    company_id   = Column(Integer, ForeignKey("companies.id"), primary_key=True)
    assigned_at  = Column(DateTime, default=datetime.utcnow)

    moderator = relationship("User", back_populates="moderated")
    company   = relationship("Company", back_populates="moderators")


class APIUsage(Base):
    __tablename__ = "api_usage"
    id          = Column(Integer, primary_key=True, index=True)
    company_id  = Column(Integer, ForeignKey("companies.id"), nullable=True)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=True)
    endpoint    = Column(String, nullable=False)
    tokens_used = Column(Integer, default=0)
    cost_egp    = Column(Float, default=0.0)
    created_at  = Column(DateTime, default=datetime.utcnow)

    company = relationship("Company", back_populates="api_usage")
    user    = relationship("User", back_populates="api_usage")
