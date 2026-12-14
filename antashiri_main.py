"""Start the ANTASHri loopback-only listening session with Python 3.10+."""
import argparse
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import subprocess
import sys
import threading
import webbrowser

from core import speech
from models import mistral, semantic
from models.emotion_detector import EmotionDetector

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "docs"
PUBLIC = {"/" + p.relative_to(SITE).as_posix(): p for p in SITE.rglob("*")
          if p.is_file() and p.suffix in {".html", ".css", ".js", ".png", ".ttf", ".svg", ".txt"}}
PUBLIC["/"] = SITE / "index.html"
detector = EmotionDetector()
speech_lock = threading.Lock()


def transcribe(data):
    # Keep two different ONNX runtimes isolated. The input never touches disk.
    if not speech.available():
        raise RuntimeError("Whisper is not installed.")
    if len(data) > 640000 or len(data) % 2:
        raise ValueError("Invalid clip length")
    with speech_lock:
        result = subprocess.run([sys.executable, "-B", str(ROOT / "antashiri_main.py"), "--pcm"],
                                input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                cwd=ROOT, timeout=60, check=True)
        return result.stdout.decode("utf-8").strip()


def analyze(obj, use_model=False):
    text, history = obj.get("text"), obj.get("history", [])
    if not isinstance(text, str) or not 0 < len(text.strip()) <= 600:
        raise ValueError("Invalid check-in")
    if not isinstance(history, list) or len(history)>5 or not all(h in mistral.LABELS for h in history):
        raise ValueError("Invalid history")
    evidence = detector.detect(text)
    notices = []
    if use_model:
        try:
            evidence = mistral.infer(text, history, evidence)
        except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError):
            notices.append("Local Mistral unavailable or unclear. Using English rules.")
    similarity = {}
    if semantic.available():
        try:
            similarity = semantic.match(text)
        except Exception:
            notices.append("MiniLM unavailable. Using the annotated track profiles.")
    return {"evidence": evidence, "semantic": similarity, "notice": " ".join(notices)}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        # Do not log prompts, recordings or URLs.
        pass

    def allowed(self, write=False):
        host = self.headers.get('Host')
        port = self.server.server_port
        if host not in {f'127.0.0.1:{port}', f'localhost:{port}'}:
            return False
        if write:
            return (self.headers.get("X-Antashri") == "1" and
                    self.headers.get("Origin") == "http://" + host)
        return True

    def reply(self, data, status=200, content_type="application/json"):
        if isinstance(data, dict):
            data = json.dumps(data, allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.allowed():
            return self.reply({}, 403)
        if self.path == '/api/status':
            return self.reply({"antashri": True, "speech": speech.available(),
                               "semantic": semantic.available(), "model": self.server.mistral})
        path = PUBLIC.get(self.path.split('?')[0])
        if not path:
            return self.reply({}, 404)
        kind = {'.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf',
                '.svg': 'image/svg+xml'}.get(path.suffix) or mimetypes.guess_type(str(path))[0]
        return self.reply(path.read_bytes(), content_type=kind or 'application/octet-stream')

    def do_POST(self):
        if not self.allowed(True):
            return self.reply({}, 403)
        try:
            length = int(self.headers.get("Content-Length", -1))
            if self.path not in ('/api/analyze', '/api/speech'):
                return self.reply({}, 404)
            if not 0 <= length <= (640000 if self.path == '/api/speech' else 8192):
                return self.reply({}, 413)
            raw = self.rfile.read(length)
            if self.path == '/api/speech':
                return self.reply({'text': transcribe(raw)})
            obj = json.loads(raw)
            if not isinstance(obj, dict):
                raise ValueError()
            return self.reply(analyze(obj, self.server.mistral))
        except (ValueError, TypeError):
            return self.reply({"error": "Invalid input"}, 400)
        except (RuntimeError, OSError, subprocess.SubprocessError):
            return self.reply({"error": "Model unavailable"}, 503)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", nargs="?", choices=["run"], default="run")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--mistral", action="store_true", help="Use an existing local Ollama mistral model")
    parser.add_argument("--no-browser", action="store_true")
    flags = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", flags.port), Handler) as server:
        server.mistral = flags.mistral
        url = "http://127.0.0.1:" + str(server.server_port) + "/"
        print(f"ANTASHri is running at {url}  Press Ctrl+C to stop.", flush=True)
        if not flags.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    if sys.argv[1:] == ['--pcm']:
        sys.stdout.buffer.write(speech.transcribe(sys.stdin.buffer.read(640001)).encode('utf8'))
    else:
        main()
