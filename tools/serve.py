#!/usr/bin/env python3
"""Dev server for Frontier OS: static files with caching disabled so every reload picks up new code."""
import http.server, socketserver, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.face': 'application/octet-stream'}

class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f'Frontier OS on http://0.0.0.0:{port} (no-cache)', flush=True)
Server(('0.0.0.0', port), NoCache).serve_forever()
