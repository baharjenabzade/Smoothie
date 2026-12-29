"""Natural narration: one English text in, an MP3 out. Made once by Kokoro on this server, then served from disk."""
import asyncio
import hashlib
import io
import logging
import re
import threading
from pathlib import Path

from app.ai.provider import AIError
from app.core.config import get_settings
from app.core.slots import slot_released

log = logging.getLogger("smoothie")

VOICES = {"emma": "bf_emma", "george": "bm_george", "isabella": "bf_isabella", "fable": "bm_fable",
          "heart": "af_heart"}  # heart is the American one
KEEP = 3000        # newest clips kept on disk, about 30 KB each
MAX_WAITING = 8    # clips are made one at a time; past this the learner's device reads instead

LEAD_IN = 0.15     # seconds of silence first: speakers and headphones swallow a soft opening sound while they wake up

# The pronunciation library reads these with an S; they are said with a Z. (sounds before it, sounds after it)
Z_NOT_S = re.compile("(?<=ɹ[ɪᵻ])s(?=[ˈˌ]?ɪliən)"    # resilient, resilience
                     "|(?<=ɹ[ɪᵻ])s(?=[ˈˌ]?aɪd)"      # reside, resides
                     "|(?<=dɪ)s(?=[ˈˌ]?(?:ɒ|ɑː)lv)")  # dissolve, dissolved

_lock = threading.Lock()  # the pronunciation library isn't thread-safe
_engine = None
_waiting = 0


def _speed(text: str) -> float:
    return 0.85 if len(text.split()) < 3 else 0.95  # a single word is a pronunciation model: say it slower


def corrected(sounds: str) -> str:
    return Z_NOT_S.sub("z", sounds)


def clip_path(text: str, voice: str) -> Path:
    key = hashlib.sha256(f"kokoro-1.0-mp3-2|{voice}|{_speed(text)}|{text}".encode()).hexdigest()
    return get_settings().upload_dir / "speech" / f"{key}.mp3"


def store(path: Path, audio: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(audio)
    tmp.replace(path)  # a reader never sees half a file
    clips = sorted(path.parent.glob("*.*"), key=lambda p: p.stat().st_mtime, reverse=True)
    for old in clips[KEEP:]:
        old.unlink(missing_ok=True)


def _load():
    import numpy as np
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    folder = get_settings().voice_dir
    voices = folder / "voices.npz"
    np.savez(voices, **{v: np.fromfile(folder / f"{v}.bin", dtype=np.float32).reshape(-1, 1, 256) for v in VOICES.values()})
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2  # leaves room for the site itself
    session = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])
    return Kokoro.from_session(session, str(voices))


def _make(text: str, voice: str) -> bytes:
    import numpy as np
    import soundfile
    global _engine
    with _lock:
        if _engine is None:
            _engine = _load()
        sounds = corrected(_engine.tokenizer.phonemize(text, "en-us" if voice == "heart" else "en-gb"))
        samples, rate = _engine.create(sounds, voice=VOICES[voice], speed=_speed(text), is_phonemes=True)
    samples = np.concatenate([np.zeros(int(LEAD_IN * rate), samples.dtype), samples])
    out = io.BytesIO()
    # 48 kbps: an eighth of the size of a WAV, which took longer to download on a slow connection than to make
    soundfile.write(out, samples, rate, format="MP3", bitrate_mode="CONSTANT", compression_level=0.75)
    return out.getvalue()


async def synthesize(text: str, voice: str) -> bytes:
    global _waiting
    if not (get_settings().voice_dir / "model.onnx").exists():
        raise AIError("voice_not_configured", "Natural voices aren't set up on this server.")
    if _waiting >= MAX_WAITING:
        raise AIError("voice_busy", "The natural voice is busy right now.")
    _waiting += 1
    try:
        async with slot_released():
            return await asyncio.to_thread(_make, text, voice)
    except Exception as exc:
        log.exception("natural voice failed")
        raise AIError("voice_unavailable", "The natural voice is unavailable right now.") from exc
    finally:
        _waiting -= 1


def get_synth():
    """FastAPI dependency. Tests override this with a fake voice."""
    return synthesize
