import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import __init__ as ping  # noqa: E402

GOT = []


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        GOT.append({"path": self.path, "auth": self.headers.get("authorization"), "body": body})
        self.send_response(401 if self.headers.get("authorization") == "Bearer dead" else 204)
        self.end_headers()

    def log_message(self, *_):
        pass


class PluginTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def setUp(self):
        GOT.clear()
        self.home = tempfile.mkdtemp()
        os.environ["FRAGOS_HOME"] = self.home
        os.environ["FRAGOS_API"] = f"http://127.0.0.1:{self.server.server_port}"
        ping._last_limit["at"] = 0
        ping.save_config({"connections": {"hermes": {"token": "tok"}}})

    def sync(self):
        return mock.patch.object(ping, "_background", ping.send_event)

    def test_pg61_trecho_desligado_nao_sai(self):
        with self.sync():
            ping.on_reply(session_id="h1", assistant_response="segredo")
        self.assertNotIn("preview", GOT[0]["body"])

    def test_resposta_nao_texto_nao_quebra(self):
        with self.sync():
            ping.on_reply(session_id="h1", assistant_response=[{"type": "text"}])
        self.assertNotIn("preview", GOT[0]["body"])

    def test_pg12_resposta_manda_pasta_sessao_e_trecho(self):
        c = ping.read_config()
        c["showPreview"] = True
        ping.save_config(c)
        with self.sync():
            ping.on_reply(session_id="h1", assistant_response="z" * 300, platform="cli", model="m")
        self.assertEqual(len(GOT), 1)
        b = GOT[0]["body"]
        self.assertEqual(sorted(b), ["folder", "preview", "sessionId", "type"])
        self.assertEqual(len(b["preview"]), 200)
        self.assertEqual(GOT[0]["auth"], "Bearer tok")

    def test_pg12_429_so_depois_das_tentativas_e_um_por_hora(self):
        with self.sync():
            ping.on_api_error(status_code=500, retry_count=3, max_retries=3)
            ping.on_api_error(status_code=429, retry_count=1, max_retries=3)
            ping.on_api_error(status_code=429, retry_count=3, max_retries=3)
            ping.on_api_error(status_code=429, retry_count=3, max_retries=3)
        self.assertEqual([g["body"] for g in GOT], [{"type": "limit_hit", "window": None}])

    def test_pg60_401_esquece_o_token(self):
        ping.save_config({"connections": {"hermes": {"token": "dead"}}})
        with self.sync():
            ping.on_reply(session_id="h1")
        self.assertNotIn("hermes", ping.read_config()["connections"])

    def test_pg14_sem_rede_nao_quebra(self):
        os.environ["FRAGOS_API"] = "http://10.255.255.1:9"
        with self.sync():
            ping.on_reply(session_id="h1")


if __name__ == "__main__":
    unittest.main()
