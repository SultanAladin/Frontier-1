#!/usr/bin/env python3
"""Dev server for Frontier OS.

* Every response is sent with caching disabled.
* Cache-proof URLs: index.html is rewritten on the fly so its stylesheets and the entry module load
  from /v/<build>/..., where <build> changes whenever any file under js/, css/ or index.html changes.
  Relative module imports resolve under the same prefix, so a browser (or proxy) that cached an
  older build can never reuse those files. Requests to /v/<anything>/path are served from /path.
* The build id is also exposed as <meta name="frontier-build"> (shown on the boot screen and in
  Settings > About) so you can confirm which build is running.

Usage: python3 tools/serve.py [port]
"""
import http.server, socketserver, sys, os, re, subprocess, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)


def build_id():
    h = hashlib.sha1()
    for base in ('js', 'css'):
        for dp, _, files in os.walk(base):
            for f in sorted(files):
                p = os.path.join(dp, f)
                st = os.stat(p)
                h.update(f'{p}:{st.st_mtime_ns}:{st.st_size}'.encode())
    st = os.stat('index.html'); h.update(f'index:{st.st_mtime_ns}'.encode())
    try:
        rev = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True, timeout=2).stdout.strip()
    except Exception:
        rev = ''
    return (rev + '-' if rev else '') + h.hexdigest()[:8]


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.face': 'application/octet-stream'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def _strip_version(self):
        m = re.match(r'^/v/[^/]+(/.*)$', self.path)
        if m:
            self.path = m.group(1)

    def do_HEAD(self):
        self._strip_version()
        super().do_HEAD()

    def do_GET(self):
        self._strip_version()
        path = self.path.split('?', 1)[0].split('#', 1)[0]
        if path in ('/', '/index.html'):
            b = build_id()
            html = open('index.html', encoding='utf-8').read()
            html = re.sub(r'(href|src)="(css|js)/', lambda m: f'{m.group(1)}="v/{b}/{m.group(2)}/', html)
            html = html.replace('<head>', f'<head>\n  <meta name="frontier-build" content="{b}" />', 1)
            data = html.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def log_message(self, fmt, *args):
        pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f'Frontier OS on http://0.0.0.0:{port} (no-cache, build {build_id()})', flush=True)
Server(('0.0.0.0', port), Handler).serve_forever()
