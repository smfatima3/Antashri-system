"""Offline, opt-in transcription for ANTASHri. No uploads or temporary audio files.

Whisper tiny.en processes one completed recording at a time on the CPU.
It is an English recognizer, not a speaker, emotion or language identifier.
Always let the listener review the transcript before using it.
"""

import array
import importlib
import os
from pathlib import Path
import sys
import sysconfig
import threading


_RUNTIME = Path(__file__).resolve().parents[1] / "voice_runtime"
_SIZES = {
    "tiny.en-encoder.int8.onnx": 12937772,
    "tiny.en-decoder.int8.onnx": 89853865,
    "tiny.en-tokens.txt": 835554,
    "sherpa_onnx/__init__.py": 3238,
    "sherpa_onnx/lib/_sherpa_onnx.cp313-win_amd64.pyd": 7140864,
    "sherpa_onnx/lib/onnxruntime.dll": 17799168,
}
_LOCK = threading.Lock()
_recognizer = None


def available() -> bool:
    """Check the optional local Windows build without loading a model."""
    if (sys.implementation.name != "cpython" or sys.version_info[:2] != (3, 13)
            or sysconfig.get_platform() != "win-amd64"
            or sysconfig.get_config_var("Py_GIL_DISABLED")):
        return False
    try:
        return all((_RUNTIME / f).stat().st_size == n for f, n in _SIZES.items())
    except OSError:
        return False


def _load():
    if not available():
        raise RuntimeError("Local speech is missing or incompatible. Run install_speech.py "
                           "with standard 64-bit CPython 3.13 on Windows.")
    # The native extension resolves its private onnxruntime.dll beside the .pyd.
    sys.path.insert(0, str(_RUNTIME))
    try:
        sherpa = importlib.import_module("sherpa_onnx")
    finally:
        sys.path.remove(str(_RUNTIME))
    if sherpa.__version__ != "2.0.4" or not Path(sherpa.__file__).resolve().is_relative_to(_RUNTIME):
        raise RuntimeError("A different speech engine has already been loaded.")
    return sherpa.OfflineRecognizer.from_whisper(
        encoder=str(_RUNTIME / "tiny.en-encoder.int8.onnx"),
        decoder=str(_RUNTIME / "tiny.en-decoder.int8.onnx"),
        tokens=str(_RUNTIME / "tiny.en-tokens.txt"),
        language="en", task="transcribe", num_threads=min(os.cpu_count() or 1, 2),
        provider="cpu",
    )


def transcribe(pcm_bytes: bytes) -> str:
    """Decode <=20 s of headerless mono 16 kHz signed little-endian PCM16.

    Empty, very short or near-silent input returns an empty string before
    inference. The simple level check cannot distinguish speech from noise.
    """
    global _recognizer
    if not isinstance(pcm_bytes, (bytes, bytearray)):
        raise TypeError("Expected PCM16 bytes.")
    if len(pcm_bytes) % 2 or len(pcm_bytes) > 20 * 16000 * 2:
        raise ValueError("Expected whole PCM16 samples, at most 20 seconds.")
    if len(pcm_bytes) < 8000:
        return ""
    pcm = array.array("h", pcm_bytes)
    if sys.byteorder != "little":
        pcm.byteswap()
    if sum(abs(i) > 140 for i in pcm) < 240:
        return ""
    with _LOCK:
        if _recognizer is None:
            _recognizer = _load()
        stream = _recognizer.create_stream()
        stream.accept_waveform(16000, [i / 32768.0 for i in pcm])
        _recognizer.decode_stream(stream)
        return stream.result.text.strip()
