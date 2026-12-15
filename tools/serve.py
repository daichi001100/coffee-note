#!/usr/bin/env python3
"""プレビュー用の静的サーバー(このファイルの置き場所を配信する)。"""
import functools
import http.server
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 8830


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


handler = functools.partial(Handler, directory=HERE)
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler).serve_forever()
