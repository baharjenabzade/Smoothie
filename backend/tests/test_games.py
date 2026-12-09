from app.services import vocab_quiz as vq
from tests.conftest import register


def _play(client, right: int):
    """Answer this week's quiz, getting the first `right` questions correct."""
    qs = vq.questions(vq.week_key())
    r = client.post("/api/games/vocab-quiz/start")
    assert r.status_code == 200, r.text
    q = r.json()["question"]
    assert "answer" not in q and "meaning" not in q  # nothing to peek at before answering
    last = None
    for i, full in enumerate(qs):
        assert q["index"] == i and q["word"] == full["word"]
        wrong = next(o for o in full["options"] if o != full["answer"])
        last = client.post("/api/games/vocab-quiz/answer",
                           json={"index": i, "choice": full["answer"] if i < right else wrong}).json()
        assert last["correct"] == (i < right) and last["answer"] == full["answer"]
        q = last["next"]
    assert last["finished"] and q is None
    return last


def test_week_questions_are_stable_and_well_formed():
    a, b = vq.questions("2026-W50"), vq.questions("2026-W50")
    assert a == b and len(a) == vq.QUESTIONS_PER_WEEK
    assert vq.questions("2026-W51") != a
    for q in a:
        assert q["answer"] in q["options"] and len(set(q["options"])) == 2
    assert vq.points_for(True, 1) == 150 and vq.points_for(True, 30) == 100 and vq.points_for(False, 1) == 0
    assert 100 < vq.points_for(True, 7) < 150


def test_vocab_quiz_play_score_rank_and_points(client):
    register(client, email="a@example.com", name="Ana Alpha")
    assert client.get("/api/games/vocab-quiz").json()["attempt"] is None
    end = _play(client, right=10)
    assert end["correct_total"] == 10 and end["score"] >= 1000 and end["rank"] == 1 and end["smoothie_points"] == 30
    assert client.post("/api/games/vocab-quiz/start").status_code == 409  # one run per week
    assert client.get("/api/missions").json()["balance"] >= 30

    client.post("/api/auth/logout")
    register(client, email="b@example.com", name="Ben Beta")
    r = client.post("/api/games/vocab-quiz/start").json()
    # out-of-step and made-up answers are refused
    assert client.post("/api/games/vocab-quiz/answer", json={"index": 3, "choice": "x"}).status_code == 409
    assert client.post("/api/games/vocab-quiz/answer", json={"index": 0, "choice": "not an option"}).status_code == 422
    assert r["answered"] == 0
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "b@example.com", "password": "password123"})
    end_b = _play(client, right=4)
    assert end_b["rank"] == 2

    board = client.get("/api/games/vocab-quiz").json()
    assert board["players"] == 2
    assert [(p["name"], p["me"]) for p in board["leaderboard"]] == [("Ana A.", False), ("Ben B.", True)]
    assert board["attempt"]["finished"] and board["attempt"]["rank"] == 2
    assert "email" not in str(board["leaderboard"])


def test_vocab_quiz_needs_login(client):
    assert client.get("/api/games/vocab-quiz").status_code == 401
    assert client.post("/api/games/vocab-quiz/start").status_code == 401
