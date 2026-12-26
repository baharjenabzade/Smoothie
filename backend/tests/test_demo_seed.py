"""The demo learners go through the real API, so this also notices when a route changes under them."""
import os
import subprocess
import sys

CODE = """
import sys
from sqlalchemy import func, select
from app.db import Base, SessionLocal, engine
from app.models import Answer, Club, User
from app.seed import demo
from app.seed.seed import seed
Base.metadata.create_all(engine)
with SessionLocal() as db:
    seed(db)
count = lambda: [SessionLocal().scalar(select(func.count()).select_from(m)) for m in (User, Answer, Club)]
before = count()
assert demo.main([]) == 0 and count()[0] == before[0] + len(demo.EMAILS)
assert demo.main(["--remove"]) == 0 and count() == before
"""


def _run(args, **env):
    return subprocess.run([sys.executable, *args], capture_output=True, text=True, env={**os.environ, **env})


def test_demo_learners_are_added_and_fully_removed(tmp_path):
    r = _run(["-c", CODE], DATABASE_URL=f"sqlite:///{(tmp_path / 'demo.db').as_posix()}")
    assert r.returncode == 0, r.stderr


def test_demo_learners_never_reach_a_real_database():
    r = _run(["-m", "app.seed.demo"], DATABASE_URL="postgresql://nobody@localhost/none")
    assert r.returncode == 1 and "Nothing was changed" in r.stdout
