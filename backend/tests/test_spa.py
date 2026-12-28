import pytest

from app.main import DIST, SPA_ROUTES


def test_spa_routes_match_the_app_pages():
    for p in ["", "about", "blog", "blog/ielts-speaking-score", "how-it-works", "ielts-centers", "level-test", "privacy", "login", "app", "app/simulator/cambridge-16-4", "exam/cambridge-1-1-reading"]:
        assert SPA_ROUTES.fullmatch(p), p
    for p in ["nope", "about/x", "exam", "exam/a/b", "wp-admin"]:
        assert not SPA_ROUTES.fullmatch(p), p


@pytest.mark.skipif(not DIST.exists(), reason="frontend not built")
def test_unknown_page_is_a_real_404(client):
    assert client.get("/about").status_code == 200
    assert client.get("/no-such-page").status_code == 404
    assert "<div id=\"root\">" in client.get("/no-such-page").text  # the app still shows its own "not found" page
