"""What the browser tells us: a page was opened, or it broke. Open to visitors, so both are limited and store little."""
import re

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import client_ip
from app.core.ratelimit import limiter
from app.db import get_db
from app.services import monitor

router = APIRouter(prefix="/pulse", tags=["pulse"])


class VisitIn(BaseModel):
    path: str = Field(max_length=300)
    referrer: str = Field("", max_length=300)  # host name only


class BrowserErrorIn(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    path: str = Field("", max_length=300)
    stack: str = Field("", max_length=6000)


@router.post("/visit", status_code=204)
def visit(data: VisitIn, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    limiter.check(f"visit:{ip}", 120, 60)
    monitor.record_visit(db, data.path, data.referrer, ip, request.headers.get("user-agent", ""))


@router.post("/error", status_code=204)
def browser_error(data: BrowserErrorIn, request: Request):
    limiter.check(f"browser-error:{client_ip(request)}", 10, 600)
    limiter.check("browser-errors", 300, 3600)  # everyone together, so a flood can't fill the database
    clean = lambda s: re.sub(r"\?[^\s:)]*", "", s)  # addresses can carry a password-reset token after "?"
    message = clean(data.message)
    monitor.report("browser", message, monitor.page_kind(data.path), clean(data.stack), key=re.sub(r"\d+|-[\w-]{8}\.", "#", message))
