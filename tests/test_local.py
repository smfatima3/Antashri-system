import unittest
from unittest.mock import patch
import json
import http.client
import threading

import antashiri_main as app
from core import speech
from models import semantic, mistral


class LocalTests(unittest.TestCase):
    def test_semantics(self):
        if not semantic.available():
            self.skipTest("Optional MiniLM model absent")
        scores = semantic.match("A sad piece with soft piano and cello for a rainy evening")
        self.assertEqual(max(scores, key=scores.get), "window")
        self.assertTrue(all(-1 <= v <= 1 for v in scores.values()))

    def test_audio(self):
        self.assertEqual(speech.transcribe(b"\0"*32000), "")
        for data in (b"a",b"\0"*640002):
            with self.assertRaises(ValueError):
                speech.transcribe(data)

    @patch("models.mistral.http.client.HTTPConnection")
    def test_adapter(self, http):
        response = http.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = json.dumps({"response":json.dumps(
            {"emotion":"sad", "cue":"miss my family"})}).encode()
        answer = mistral.infer("I miss my family", [], {"emotion":"sad","intensity":.6})
        self.assertEqual(answer["emotion"], "sad")
        with self.assertRaises(ValueError):
            mistral.infer("I feel blue", [], {"emotion":"sad","intensity":.6})

    @patch("models.mistral.infer", side_effect=OSError)
    @patch("models.semantic.available", return_value=False)
    def test_rules_fallback(self, *_):
        result = app.analyze({"text":"I am sad"}, True)
        self.assertEqual(result["evidence"]["emotion"],"sad")
        self.assertIn("Mistral",result["notice"])

    @patch("models.semantic.available", return_value=False)
    def test_local_server(self, _):
        with app.ThreadingHTTPServer(("127.0.0.1",0),app.Handler) as server:
            server.mistral=False
            worker=threading.Thread(target=server.serve_forever,daemon=True)
            worker.start()
            try:
                host=f"127.0.0.1:{server.server_port}"
                def request(path, body=None, headers=None):
                    conn=http.client.HTTPConnection(host,timeout=3)
                    conn.request("GET" if body is None else "POST",path,body,headers or {})
                    reply=conn.getresponse()
                    data=reply.read()
                    conn.close()
                    return reply.status,data
                self.assertEqual(request("/")[0],200)
                self.assertEqual(request("/../.env")[0],404)
                self.assertEqual(request("/api/analyze",b"{}")[0],403)
                headers={"Origin":"http://"+host,"X-Antashri":"1"}
                self.assertEqual(request("/api/analyze",b"{}",headers)[0],400)
                code,data=request("/api/analyze",b'{"text":"I feel anxious"}',headers)
                self.assertEqual(code,200)
                self.assertEqual(json.loads(data)["evidence"]["emotion"],"stressed")
                self.assertEqual(request("/api/speech",b"x"*640002,headers)[0],413)
            finally:
                server.shutdown()
                worker.join()
