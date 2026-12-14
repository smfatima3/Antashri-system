"""Optional CPU text retrieval. Run once from a fresh checkout with Python 3.13."""
import hashlib
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import urllib.request
import os

REPO = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/"
FILES = {
    "onnx/model_quint8_avx2.onnx": "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21",
    "tokenizer.json": "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
}


def install():
    root = Path(__file__).resolve().parent
    target = root / "text_runtime"
    if target.exists():
        sys.exit("text_runtime already exists. Move it aside to reinstall.")
    with TemporaryDirectory(dir=root) as folder:
        runtime = Path(folder) / 'runtime'
        runtime.mkdir()
        for name, expected in FILES.items():
            print('Downloading', name, flush=True)
            with urllib.request.urlopen(REPO + name, timeout=150) as response:
                blob = response.read()
            if hashlib.sha256(blob).hexdigest() != expected:
                sys.exit(f"Checksum mismatch for {name}")
            (runtime / Path(name).name).write_bytes(blob)
        with urllib.request.urlopen("https://www.apache.org/licenses/LICENSE-2.0.txt", timeout=30) as license_file:
            (runtime / "LICENSE-MiniLM.txt").write_bytes(license_file.read())
        # Local, isolated installation. No system Python packages are changed.
        subprocess.run([sys.executable, "-m", "pip", "install", "--only-binary=:all:",
                        "--no-compile", "--target", str(runtime), "--disable-pip-version-check",
                        "onnxruntime==1.23.2", "numpy==2.3.0", "tokenizers==0.21.1"],
                       env=dict(os.environ, TMP=folder, TEMP=folder, TMPDIR=folder), check=True)
        runtime.rename(target)
    print("MiniLM installed. Restart ANTASHri.")


if __name__ == "__main__":
    install()
