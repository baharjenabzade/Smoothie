"""Admin commands (run from backend/):

  python -m app.admin grant-premium learner@example.com 30     # Premium for 30 days (0 = no end date)
  python -m app.admin revoke-premium learner@example.com
  python -m app.admin make-admin you@example.com                # give access to the Content studio
  python -m app.admin remove-admin you@example.com
  python -m app.admin reports                                   # list open community reports
"""
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Report, User


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 1
    cmd, *args = argv
    with SessionLocal() as db:
        if cmd in ("grant-premium", "revoke-premium"):
            user = db.scalar(select(User).where(User.email == args[0].lower()))
            if not user:
                print("No user with that email.")
                return 1
            if cmd == "grant-premium":
                days = int(args[1]) if len(args) > 1 else 30
                user.plan = "premium"
                user.premium_until = None if days == 0 else datetime.now(timezone.utc) + timedelta(days=days)
            else:
                user.plan, user.premium_until = "free", None
            db.commit()
            print(f"{user.email}: plan={user.plan} until={user.premium_until}")
        elif cmd in ("make-admin", "remove-admin"):
            user = db.scalar(select(User).where(User.email == args[0].lower()))
            if not user:
                print("No user with that email.")
                return 1
            user.is_admin = cmd == "make-admin"
            db.commit()
            print(f"{user.email}: admin={user.is_admin}")
        elif cmd == "reports":
            for r in db.scalars(select(Report).where(Report.status == "open").order_by(Report.created_at)):
                print(f"#{r.id} {r.created_at:%Y-%m-%d} {r.target_type}:{r.target_id} by user {r.reporter_id}: {r.reason}")
        else:
            print(__doc__)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
