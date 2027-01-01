from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from modules.auth.dependencies import LOGGED_IN, allow
from modules.dashboard import service
from modules.dashboard.schemas import DashboardOut, TimezoneName

DbSession = Annotated[Session, Depends(get_db)]

router = APIRouter(prefix="/dashboard", tags=["dashboard"], dependencies=[LOGGED_IN])


@router.get("", response_model=DashboardOut, dependencies=[allow("viewDashboard")])
def get_dashboard(
    db: DbSession,
    days: Annotated[int, Query(ge=1, le=90)] = 30,
    timezone: TimezoneName = "UTC",
):
    """Everything on the Dashboard page.

    ?days= sets the period of the daily orders and top products. ?timezone= (e.g.
    Asia/Amman) decides when "today" and each day start.
    """
    return service.get_dashboard(db, service.make_period(days, timezone))
