from sqlalchemy import delete
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.security import hash_password, verify_password
from app.db import get_db
from app.models import Notification, User
from app.services import exam_review
from app.schemas import AccountUpdate, DeleteAccountIn, PasswordChange, UserOut

router = APIRouter(prefix="/account", tags=["account"])


@router.patch("", response_model=UserOut)
def update_account(data: AccountUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.name is not None:
        user.name = data.name.strip()
    if data.target_band is not None:
        user.target_band = data.target_band
    if data.bio is not None:
        user.bio = data.bio.strip()
    if data.avatar is not None:
        user.avatar = data.avatar
    if data.discoverable is not None:
        user.discoverable = data.discoverable
    if data.show_band is not None:
        user.show_band = data.show_band
    exam_date = None if data.clear_exam_date else data.exam_date or user.exam_date
    if exam_date != user.exam_date:
        user.exam_date = exam_date  # reminders about the old date go; the new date gets its own
        db.execute(delete(Notification).where(Notification.user_id == user.id, Notification.kind == exam_review.KIND))
    db.commit()
    db.refresh(user)
    return user


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(data: PasswordChange, response: Response, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    if user.has_password and not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={
            "code": "wrong_password", "message": "Current password is incorrect.",
            "fields": {"current_password": "wrong_password"}})
    user.password_hash = hash_password(data.new_password)
    user.has_password = True
    user.session_version += 1  # signs out every other device; this one gets a fresh cookie below
    db.commit()
    from app.api.routes.auth import _set_session_cookie
    _set_session_cookie(response, user)


@router.post("/delete", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(data: DeleteAccountIn, response: Response, user: User = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    """Permanently deletes the account and all owned data (cascades)."""
    if user.has_password and not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={
            "code": "wrong_password", "message": "Password is incorrect.", "fields": {"password": "wrong_password"}})
    # the learner's own session messages go too (not just kept without a name), voice files included
    from sqlalchemy import delete
    from app.models import RoomMessage
    from app.services.community import delete_voice_files
    delete_voice_files(db, user_id=user.id)
    db.execute(delete(RoomMessage).where(RoomMessage.user_id == user.id))
    db.delete(user)
    db.commit()
    response.delete_cookie(get_settings().cookie_name, path="/")
