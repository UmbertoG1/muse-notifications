#!/usr/bin/env python3
"""Servidor local de status do Poupancudo.

Serve GET /status com o conteudo de status.json, para a extensao
Muse Notifications ler a cada 3 segundos. So escuta em 127.0.0.1.
Uso: python muse_status_server.py  (ou start_server.ps1)
Para com stop_server.ps1 (le o PID de server.pid).
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
STATUS_FILE = os.path.join(HERE, "status.json")
PID_FILE = os.path.join(HERE, "server.pid")
PORT = 8767


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, payload, code=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/status":
            try:
                with open(STATUS_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except (FileNotFoundError, json.JSONDecodeError):
                data = {"status": "Pronto", "detail": "", "updated_at": ""}
            self._send_json(data)
        elif self.path == "/health":
            self._send_json({"ok": True})
        else:
            self._send_json({"error": "not found"}, code=404)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    with open(PID_FILE, "w", encoding="utf-8") as f:
        f.write(str(os.getpid()))
    print("Muse status server na porta %d" % PORT, flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
