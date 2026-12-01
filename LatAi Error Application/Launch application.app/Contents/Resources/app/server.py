from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).parent

class WorkspaceHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        print(f"[server] {self.address_string()} - {format % args}")

    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        if self.path != '/read-zip':
            self.send_error(404)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            with zipfile.ZipFile(io.BytesIO(self.rfile.read(length))) as archive:
                entries = []
                for info in archive.infolist():
                    if info.is_dir():
                        continue
                    entries.append({'path': info.filename, 'data': list(archive.read(info))})
            payload = json.dumps({'entries': entries}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except (zipfile.BadZipFile, RuntimeError, OSError) as error:
            payload = json.dumps({'error': str(error)}).encode()
            self.send_response(422)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 8080), WorkspaceHandler)
    print("Launch Proto Errors available at http://localhost:8080")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
