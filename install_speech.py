"""Install optional local English dictation. Run once: py -3.13 install_speech.py

Requires standard 64-bit CPython 3.13 on Windows. Downloads public model
weights and wheels (~125 MB) and verifies their SHA-256 values. No pip, admin
access, environment edits or API keys are needed. The app itself never downloads
these files. Keep voice_runtime/ out of source control.

Sources
  https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/tiny.en.html
  https://huggingface.co/csukuangfj/sherpa-onnx-whisper-tiny.en
  https://pypi.org/project/sherpa-onnx/2.0.4/
  https://pypi.org/project/sherpa-onnx-core/2.0.4/
  Whisper and ONNX Runtime use MIT licenses. Sherpa-ONNX uses Apache-2.0.
  The installer places copies of all three licenses next to the models.
"""

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import sys
import sysconfig
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parent
REVISION = "d026532c022fa99fd789d6b32446a1df7b6bfc43"
MODEL = "https://huggingface.co/csukuangfj/sherpa-onnx-whisper-tiny.en/resolve/" + REVISION
PYPI = "https://pypi.org/pypi/{}/2.0.4/json"
ASSETS = {
    "tiny.en-encoder.int8.onnx": (MODEL + "/tiny.en-encoder.int8.onnx",
        "0ce578b827c94a961aacb8fa14b02f096504b337e5c94be37c36238cbe3e8bc6"),
    "tiny.en-decoder.int8.onnx": (MODEL + "/tiny.en-decoder.int8.onnx",
        "06c0e6ff6348d427e51839219d1c886c18cfdf411e629e33f5e1679bff9c1527"),
    "tiny.en-tokens.txt": (MODEL + "/tiny.en-tokens.txt",
        "306cd27f03c1a714eca7108e03d66b7dc042abe8c258b44c199a7ed9838dd930"),
    "sherpa_onnx-2.0.4-cp313-cp313-win_amd64.whl": (PYPI.format("sherpa-onnx"),
        "b2ebde323122c5fc999fc12c86c928366345821b919055b6b46e5d172fea17c8"),
    "sherpa_onnx_core-2.0.4-py3-none-win_amd64.whl": (PYPI.format("sherpa-onnx-core"),
        "c4ae7a06bedc35b52f1278c2dbddd5d33758ae0573a11357bcf87577c8502574"),
    "LICENSE-Whisper.txt": ("https://raw.githubusercontent.com/openai/whisper/main/LICENSE",
        "b5d65a59060e68c4ff940e1eddfa6f94b2d68fdf58ed7f4dd57721c997e35e9d"),
    "LICENSE-ONNXruntime.txt": ("https://raw.githubusercontent.com/microsoft/onnxruntime/main/LICENSE",
        "2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c"),
    "LICENSE-Sherpa.txt": ("https://raw.githubusercontent.com/k2-fsa/sherpa-onnx/master/LICENSE",
        "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"),
}


def fetch(url, target):
    if target.suffix == ".whl":
        with urlopen(url, timeout=30) as response:
            choices = json.load(response)["urls"]
        url = next(item["url"] for item in choices if item["filename"] == target.name)
        if not url.startswith("https://files.pythonhosted.org/"):
            raise ValueError("Unexpected package download location")
    with urlopen(url, timeout=150) as response, target.open("wb") as out:
        shutil.copyfileobj(response, out)


def install(root, cache=None):
    runtime = root / "voice_runtime"
    if runtime.exists():
        raise FileExistsError("voice_runtime already exists. To reinstall, "
                              "move the old folder aside first.")
    with TemporaryDirectory(dir=root) as tmp:
        scratch = Path(tmp)
        stage = scratch / "runtime"
        stage.mkdir()
        for name, (url, digest) in ASSETS.items():
            print("Checking" if cache else "Downloading", name, flush=True)
            item = (cache or scratch) / name
            if not cache:
                fetch(url, item)
            with item.open("rb") as fi:
                if hashlib.file_digest(fi, "sha256").hexdigest() != digest:
                    raise ValueError(f"SHA-256 mismatch for {name}. Installation cancelled.")
            if item.suffix == ".whl":
                with ZipFile(item) as wheel:
                    for path in wheel.namelist():
                        if (path.startswith("sherpa_onnx/")
                                and path.endswith((".py", ".pyd", "/onnxruntime.dll"))):
                            wheel.extract(path, stage)
            else:
                shutil.copyfile(item, stage / name)
        shutil.copytree(stage, runtime)
    print("Installed offline English speech recognition. Restart ANTASHri.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from-dir", type=Path,
                        help="Local folder containing all eight named assets for offline setup")
    options = parser.parse_args()
    if (sys.implementation.name != "cpython" or sys.version_info[:2] != (3, 13)
            or sysconfig.get_platform() != "win-amd64"
            or sysconfig.get_config_var("Py_GIL_DISABLED")):
        parser.error("Use standard CPython 3.13 on 64-bit Windows.")
    try:
        install(ROOT, options.from_dir)
    except (OSError, ValueError) as exc:
        sys.exit(f"Speech installation failed. {exc}")
