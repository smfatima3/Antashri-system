"""Offline text-to-track retrieval for ANTASHri.

MiniLM embeds English descriptions, not audio. The scores are cosine
similarities, not probabilities of emotion, consent or a beneficial outcome.
The program never downloads a model during inference.
"""

from pathlib import Path
import sys
import threading


RUNTIME = Path(__file__).resolve().parents[1] / "text_runtime"
MODEL = RUNTIME / "model_quint8_avx2.onnx"
TOKENIZER = RUNTIME / "tokenizer.json"
DESCRIPTIONS = {
    "haze": (
        "Blue Hour. Quiet, very slow ambient pads and delicate glass harp, with no beat. "
        "Unwind in a dim room, breathe slowly and settle into sleep after a noisy, hectic day."
    ),
    "window": (
        "Rain on Glass. A tender, melancholy felt piano melody with a mellow cello. "
        "Reflecting alone on a rainy evening, missing someone, sitting with sadness or loss."
    ),
    "drift": (
        "First Light. Gentle, hopeful ambient music with warm pads and soft bells. "
        "Take a quiet break in the morning light, meditate and relax after feeling stressed."
    ),
    "cedar": (
        "Cedar Steps. A steady acoustic groove on fingerpicked nylon guitar and upright bass. "
        "Reading, studying, concentrating on work or writing in a comfortable cafe."
    ),
    "garden": (
        "Open Garden. Bright, cheerful piano and plucked strings in a lilting waltz. "
        "A sunny walk outdoors, a happy memory or a little lift while cooking at home."
    ),
    "gold": (
        "Golden Mile. Upbeat and energetic music with electric keys, bass, brushes and a swinging drum beat. "
        "Dancing, exercise, a workout, celebrating with friends or getting motivated to move."
    ),
}

_lock = threading.Lock()
_encoder = None


def available() -> bool:
    """Check files only. A successful import or inference still requires compatible binaries."""
    try:
        return all(p.is_file() for p in (MODEL, TOKENIZER, RUNTIME / "onnxruntime" / "__init__.py"))
    except OSError:
        return False


def _pool(np, hidden, mask):
    """Mean pool only visible tokens, then L2-normalize each sentence."""
    weights = mask[:, :, None].astype(np.float32)
    means = (hidden * weights).sum(axis=1) / np.maximum(weights.sum(axis=1), 1)
    norms = np.linalg.norm(means, axis=1, keepdims=True)
    return means / np.maximum(norms, 1e-12)


class _Encoder:
    def __init__(self):
        if not available():
            raise RuntimeError("Offline retrieval files unavailable. Run install_semantic.py first.")
        # Resolve optional wheels installed in this project, without modifying
        # the user's Python installation or requiring activation of a venv.
        if str(RUNTIME) not in sys.path:
            sys.path.insert(0, str(RUNTIME))
        import numpy as np
        import onnxruntime as ort
        from tokenizers import Tokenizer

        self.np = np
        self.tokenizer = Tokenizer.from_file(str(TOKENIZER))
        self.tokenizer.enable_truncation(max_length=120)
        self.tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")  # batch longest
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            str(MODEL), sess_options=options, providers=["CPUExecutionProvider"]
        )
        self.catalog = self.encode(list(DESCRIPTIONS.values()))

    def encode(self, sentences):
        np = self.np
        batch = self.tokenizer.encode_batch(sentences)
        inputs = {
            "input_ids": np.asarray([item.ids for item in batch], dtype=np.int64),
            "attention_mask": np.asarray([item.attention_mask for item in batch], dtype=np.int64),
            "token_type_ids": np.asarray([item.type_ids for item in batch], dtype=np.int64),
        }
        hidden = self.session.run(["last_hidden_state"], inputs)[0]
        return _pool(np, hidden, inputs["attention_mask"])


def match(text: str) -> dict[str, float]:
    """Return one raw cosine per track. Empty input supplies no evidence."""
    global _encoder
    text = text.strip()
    if not text:
        return dict.fromkeys(DESCRIPTIONS, 0.0)
    with _lock:
        if _encoder is None:
            _encoder = _Encoder()
        query = _encoder.encode([text[:4096]])[0]
        # Only the public catalog is cached, never the listener's words.
        scores = (_encoder.catalog @ query).clip(-1.0, 1.0)
        return {key: float(score) for key, score in zip(DESCRIPTIONS, scores)}
