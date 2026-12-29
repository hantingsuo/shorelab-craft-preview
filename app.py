"""Local demo. Serve only the three front-end files and the explicit JSON endpoints."""
import argparse
import json
import sqlite3
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from workshop import ROOT, Invalid, Workshop, pack

RESOURCES = {'/': ('index.html', 'text/html'), '/ui.css': ('ui.css', 'text/css'),
             '/studio.js': ('studio.js', 'text/javascript')}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def reply(self, code, data, mime='application/json'):
        raw = data if isinstance(data, bytes) else pack(data).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(raw)

    def local(self):
        host = f'127.0.0.1:{self.server.server_port}'
        origin = self.headers.get('Origin')
        ok = self.headers.get('Host') == host and origin in (None, 'http://' + host)
        if not ok:
            self.reply(403, {'error': '只接受本机同源访问'})
        return ok

    def do_GET(self):
        if not self.local():
            return
        path = urlsplit(self.path).path
        if path in RESOURCES:
            name, mime = RESOURCES[path]
            self.reply(200, (ROOT / name).read_bytes(), mime)
        elif path == '/api/catalog':
            self.reply(200, self.server.shop.catalog())
        elif path == '/favicon.ico':
            self.reply(204, b'', 'image/x-icon')
        else:
            self.reply(404, {'error': '页面不存在'})

    def do_POST(self):
        if not self.local():
            return
        if not self.path.startswith('/api/') or self.headers.get_content_type() != 'application/json':
            self.reply(400, {'error': '请使用 JSON 接口'})
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 24576:
                raise Invalid('请求大小无效')
            obj = json.loads(self.rfile.read(size).decode('utf-8'))
            if len(pack(obj).encode('utf-8')) > 24576:
                raise Invalid('提交内容过长')
            data = self.server.shop.execute(self.path[5:], obj)
            self.reply(200, data)
        except Invalid as exc:
            self.reply(422, {'error': str(exc)})
        except (ValueError, UnicodeError, RecursionError, OverflowError):
            self.reply(400, {'error': '请求格式无效'})
        except sqlite3.Error:
            self.reply(503, {'error': '本地账本暂不可写，请检查目录并重试'})


def serve(port, db):
    app = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    app.shop = Workshop(db)
    return app


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Shorelab local demo')
    parser.add_argument('--open', action='store_true')
    parser.add_argument('--port', type=int, default=0)
    parser.add_argument('--db', default=str(ROOT / 'studio.sqlite3'))
    args = parser.parse_args()
    with serve(args.port, args.db) as server:
        address = f'http://127.0.0.1:{server.server_port}/'
        print(address, flush=True)
        if args.open:
            webbrowser.open(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
