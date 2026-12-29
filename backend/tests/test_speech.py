import asyncio
import io

import pytest

from app.ai.provider import AIError
from app.core.config import get_settings
from app.main import app
from app.services import speech


@pytest.fixture()
def voice(client, monkeypatch, tmp_path):
    monkeypatch.setattr(get_settings(), "upload_dir", tmp_path)
    said: list[str] = []

    async def fake(text, voice):
        if "broken" in text:
            raise AIError("ai_quota", "Out of quota.")
        said.append(text)
        return b"RIFF" + voice.encode() + text.encode()

    app.dependency_overrides[speech.get_synth] = lambda: fake
    return said


def test_a_sentence_is_made_once_and_reused(authed, voice):
    a = authed.post("/api/speech", json={"text": "I like  piano music."})
    b = authed.post("/api/speech", json={"text": "I like piano music."})
    assert a.status_code == b.status_code == 200 and a.headers["content-type"] == "audio/mpeg"
    assert a.content == b.content and voice == ["I like piano music."]


def test_failures_are_not_saved_and_new_clips_are_limited(authed, voice, monkeypatch, tmp_path):
    assert authed.post("/api/speech", json={"text": "This is broken."}).status_code >= 400
    assert not list(tmp_path.rglob("*.mp3"))
    monkeypatch.setattr(get_settings(), "speech_clips_per_day", 2)
    assert authed.post("/api/speech", json={"text": "Second."}).status_code == 200
    assert authed.post("/api/speech", json={"text": "Third."}).status_code == 429
    assert authed.post("/api/speech", json={"text": "Second."}).status_code == 200  # already made: free


def test_each_voice_has_its_own_clip(authed, voice):
    clips = {authed.post("/api/speech", json={"text": "Hello there.", "voice": v}).content for v in speech.VOICES}
    assert len(clips) == 5
    assert authed.post("/api/speech", json={"text": "Hello there.", "voice": "../x"}).status_code == 422


def test_a_long_queue_is_refused(monkeypatch, tmp_path):
    (tmp_path / "model.onnx").touch()
    monkeypatch.setattr(get_settings(), "voice_dir", tmp_path)
    monkeypatch.setattr(speech, "_waiting", speech.MAX_WAITING)
    with pytest.raises(AIError) as e:
        asyncio.run(speech.synthesize("Hello.", "emma"))
    assert e.value.code == "voice_busy"


def test_words_the_library_gets_wrong_are_corrected():
    for wrong, right in (("ɹɪsˈɪliənt", "ɹɪzˈɪliənt"), ("ɹᵻsˈɪliəns", "ɹᵻzˈɪliəns"), ("ɹɪsˈaɪdz", "ɹɪzˈaɪdz"),
                         ("dɪsˈɒlv", "dɪzˈɒlv"), ("dɪsˈɑːlvd", "dɪzˈɑːlvd")):
        assert speech.corrected(wrong) == right
    for fine in ("sɪsˈɪliən", "dɪsˈaɪd", "ɹɪsˈaɪt", "dˌɪsəlˈuːʃən", "ɹɪsˈɜːtʃ"):  # Sicilian, decide, recite, dissolution, research
        assert speech.corrected(fine) == fine


@pytest.mark.skipif(not (get_settings().voice_dir / "model.onnx").exists(), reason="voice files not downloaded")
def test_the_real_voice_makes_sound():
    import soundfile
    audio = asyncio.run(speech.synthesize("I like piano music.", "george"))
    sound, rate = soundfile.read(io.BytesIO(audio))
    assert 0.8 < len(sound) / rate < 4 and abs(sound).max() > 0.05
    assert len(audio) < 30_000  # small enough for a slow phone connection


def test_speech_needs_a_login_and_sane_text(client, voice):
    assert client.post("/api/speech", json={"text": "Hello."}).status_code == 401


def test_speech_rejects_long_or_empty_text(authed, voice):
    for text in ("", "...", "a" * 601):
        assert authed.post("/api/speech", json={"text": text}).status_code == 422
    assert voice == []


def test_old_clips_are_dropped(tmp_path, monkeypatch):
    monkeypatch.setattr(speech, "KEEP", 2)
    for i in range(4):
        speech.store(tmp_path / f"{i}.mp3", b"RIFF")
    assert len(list(tmp_path.glob("*.mp3"))) == 2
