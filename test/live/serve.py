# Lokaler Server für den Live-Test (docs/agents/live-test.md).
#   python test/live/serve.py            # http://127.0.0.1:8765
# GET liefert das Repo-Wurzelverzeichnis aus (Build und test/live/helpers.js). POST /save/<name> legt den Rumpf als
# test/live/portal-src/<name> ab: So holt __mpoLive.save/bundles Text aus dem Portal-Tab, der über die Ausgabe des
# Browser-Werkzeugs nicht passt (Code des Portals, große Antworten). portal-src/ ist in .gitignore: Der Code des
# Portals gehört nicht uns und kommt nie ins Repo.
import http.server
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'test', 'live', 'portal-src')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def cors(self):
        # Die Portal-Seite (https, öffentliche Adresse) schickt an 127.0.0.1: Chrome fragt dafür vorab per OPTIONS
        # nach CORS und nach Zugriff aufs private Netz.
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Private-Network', 'true')

    def end_headers(self):
        self.cors()
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        m = re.match(r'^/save/([\w.\-]+)$', self.path)
        if not m:
            self.send_response(404)
            self.end_headers()
            return
        data = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        os.makedirs(OUT, exist_ok=True)
        with open(os.path.join(OUT, m.group(1)), 'wb') as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'ok')


if __name__ == '__main__':
    print('Live-Test-Server auf http://127.0.0.1:%d, Ablage in %s' % (PORT, OUT))
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
