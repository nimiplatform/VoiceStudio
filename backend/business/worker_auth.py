"""In-memory holder for the Host-issued worker secret.

The secret is popped from ``os.environ`` at startup so child processes
(ffmpeg, ffprobe, yt-dlp, etc.) never inherit it.
"""
import hmac
import os

_worker_secret: str = ""


def capture_from_env() -> str:
    """Pop VOICESTUDIO_WORKER_SECRET from os.environ into process memory."""
    global _worker_secret
    env_secret = os.environ.pop("VOICESTUDIO_WORKER_SECRET", None)
    if env_secret:
        _worker_secret = env_secret
    return _worker_secret


def set_worker_secret(secret: str) -> None:
    """Store the in-memory worker secret (used by startup wiring and tests)."""
    global _worker_secret
    _worker_secret = secret


def get_worker_secret() -> str:
    """Return the captured in-memory worker secret without reading os.environ."""
    return _worker_secret


def verify_worker_token(token: str) -> bool:
    """Constant-time check of a worker token against the in-memory secret."""
    return bool(_worker_secret) and hmac.compare_digest(token, _worker_secret)
