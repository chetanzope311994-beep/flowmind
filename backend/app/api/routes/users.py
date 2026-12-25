from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db
from app.core.security import hash_password
from app.db.models import User, UsageLog
from app.schemas.user import UserRead, UserUpdate

router = APIRouter()


@router.get("/me", response_model=UserRead)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserRead)
async def update_me(
    payload: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.full_name:
        current_user.full_name = payload.full_name
    if payload.password:
        current_user.hashed_pw = hash_password(payload.password)
    await db.flush()
    await db.refresh(current_user)
    return current_user


@router.get("/me/usage")
async def get_usage(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(
            UsageLog.action,
            func.count(UsageLog.id).label("count"),
            func.sum(UsageLog.tokens_used).label("total_tokens"),
            func.sum(UsageLog.cost_usd).label("total_cost"),
        )
        .where(UsageLog.user_id == current_user.id)
        .group_by(UsageLog.action)
    )
    rows = result.all()
    return {
        "user_id": current_user.id,
        "plan": current_user.plan,
        "breakdown": [
            {
                "action": r.action,
                "count": r.count,
                "total_tokens": r.total_tokens or 0,
                "total_cost_usd": round(r.total_cost or 0, 6),
            }
            for r in rows
        ],
    }
