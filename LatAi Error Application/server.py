from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import io
import json
import zipfile
from pathlib import Path
import os
import urllib.parse
import urllib.request
import urllib.error
import base64
import subprocess
import signal

ROOT = Path(__file__).parent
REPO_ROOT = Path(os.getenv('LATAI_REPO_ROOT', str(ROOT.parent)))


def run_git(*arguments):
    return subprocess.run(['git', '-C', str(REPO_ROOT), *arguments], capture_output=True, text=True, timeout=30)


def is_git_repository():
    return run_git('rev-parse', '--is-inside-work-tree').returncode == 0


def read_changelog():
    for name in ('CHANGELOG.md', 'CHANGELOG.txt', 'CHANGES.md'):
        path = REPO_ROOT / name
        if path.is_file():
            return path.read_text(encoding='utf-8', errors='replace')
    app_changelog = ROOT / 'CHANGELOG.md'
    if app_changelog.is_file():
        return app_changelog.read_text(encoding='utf-8', errors='replace')
    return 'No changelog has been added yet.'


def parse_version(value):
    numbers = []
    for part in str(value).strip().lstrip('v').split('.'):
        try:
            numbers.append(int(part))
        except ValueError:
            break
    return tuple(numbers)


def get_latest_github_release():
    api_url = 'https://api.github.com/repos/kfugedi-LatAI/LatAI-Log-Application/releases/latest'
    request = urllib.request.Request(api_url, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'LatAI-Log-Application'})
    with urllib.request.urlopen(request, timeout=15) as response:
        payload = json.loads(response.read().decode('utf-8'))
    tag = str(payload.get('tag_name') or '').strip()
    return tag.lstrip('v'), tag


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

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == '/updates/status':
            if not is_git_repository():
                try:
                    latest_version, latest_tag = get_latest_github_release()
                    installed_version = os.getenv('APP_VERSION', '0.0.0').strip().lstrip('v')
                    installed_parts = parse_version(installed_version)
                    latest_parts = parse_version(latest_version)
                    padded = max(len(installed_parts), len(latest_parts))
                    installed_parts += (0,) * (padded - len(installed_parts))
                    latest_parts += (0,) * (padded - len(latest_parts))
                    update_available = latest_parts > installed_parts
                    payload = json.dumps({
                        'installed': installed_version,
                        'branch': 'packaged app',
                        'remote': 'https://github.com/kfugedi-LatAI/LatAI-Log-Application',
                        'behind': 1 if update_available else 0,
                        'ahead': 0,
                        'versions': [latest_tag],
                        'commits': [],
                        'changelog': read_changelog(),
                        'latest': latest_version,
                        'packaged': True,
                    }).encode()
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError, KeyError) as error:
                    self._json_error(502, f'Could not check GitHub for updates: {error}')
                return
            run_git('fetch', '--tags', '--prune', 'origin')
            head = run_git('rev-parse', '--short', 'HEAD').stdout.strip()
            branch = run_git('branch', '--show-current').stdout.strip()
            upstream = run_git('rev-parse', '--abbrev-ref', '@{upstream}')
            behind = run_git('rev-list', '--count', 'HEAD..@{upstream}')
            ahead = run_git('rev-list', '--count', '@{upstream}..HEAD')
            remote = run_git('remote', 'get-url', 'origin').stdout.strip()
            versions = run_git('tag', '--sort=-creatordate')
            commits = run_git('--no-pager', 'log', '-20', '--pretty=format:%H|%h|%s|%cI')
            payload = json.dumps({
                'installed': head,
                'branch': branch,
                'remote': remote,
                'behind': int(behind.stdout.strip() or 0),
                'ahead': int(ahead.stdout.strip() or 0),
                'versions': [value for value in versions.stdout.splitlines() if value.strip()],
                'commits': [dict(zip(('full', 'short', 'subject', 'date'), line.split('|', 3))) for line in commits.stdout.splitlines() if '|' in line],
                'changelog': read_changelog(),
            }).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if parsed.path == '/updates/changelog':
            payload = json.dumps({'changelog': read_changelog()}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if self.path.startswith('/jira/status'):
            configured = bool(os.getenv('JIRA_BASE_URL') and os.getenv('JIRA_EMAIL') and os.getenv('JIRA_API_TOKEN'))
            payload = json.dumps({'configured': configured, 'baseUrl': os.getenv('JIRA_BASE_URL', '')}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if self.path.startswith('/jira/search'):
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            jql = (query.get('jql') or [''])[0].strip()
            base_url = os.getenv('JIRA_BASE_URL', '').rstrip('/')
            email = os.getenv('JIRA_EMAIL', '')
            token = os.getenv('JIRA_API_TOKEN', '')
            if not base_url or not email or not token:
                self._json_error(503, 'Jira is not configured. Set JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN.')
                return
            if not jql:
                self._json_error(400, 'A Jira JQL query is required.')
                return

            params = urllib.parse.urlencode({'jql': jql, 'fields': 'key,summary,status,description,labels,updated', 'maxResults': 50})
            urls = [
                f'{base_url}/rest/api/3/search/jql?{params}',
                f'{base_url}/rest/api/3/search?{params}',
            ]
            auth = base64.b64encode(f'{email}:{token}'.encode()).decode()
            last_error = 'Jira search failed.'
            for url in urls:
                try:
                    request = urllib.request.Request(url, headers={'Authorization': f'Basic {auth}', 'Accept': 'application/json'})
                    with urllib.request.urlopen(request, timeout=20) as response:
                        payload = response.read()
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                except urllib.error.HTTPError as error:
                    last_error = error.read().decode('utf-8', 'replace')[:500]
                except (urllib.error.URLError, TimeoutError, OSError) as error:
                    last_error = str(error)
            self._json_error(502, last_error)
            return

        if self.path == '/changelog':
            try:
                changelog = read_changelog()
                payload = json.dumps({'changelog': changelog}).encode()
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except Exception as error:
                self._json_error(500, f'Error reading changelog: {str(error)}')
            return

        super().do_GET()

    def _json_error(self, status, message):
        payload = json.dumps({'error': message}).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if self.path in ('/updates/apply', '/updates/revert'):
            if not is_git_repository():
                if self.path == '/updates/apply':
                    try:
                        latest_version, latest_tag = get_latest_github_release()
                        api_url = 'https://api.github.com/repos/kfugedi-LatAI/LatAI-Log-Application/releases/latest'
                        request = urllib.request.Request(api_url, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'LatAI-Log-Application'})
                        with urllib.request.urlopen(request, timeout=15) as response:
                            release = json.loads(response.read().decode('utf-8'))
                        asset = next((item for item in release.get('assets', []) if 'mac' in str(item.get('name', '')).lower()), None)
                        if not asset:
                            self._json_error(404, 'The latest GitHub release does not contain a macOS package.')
                            return
                        temp_dir = Path('/tmp') / f'latai-update-{os.getpid()}'
                        temp_dir.mkdir(parents=True, exist_ok=True)
                        archive = temp_dir / 'LatAI-Log-Application-macOS.zip'
                        urllib.request.urlretrieve(asset['browser_download_url'], archive)
                        subprocess.run(['/usr/bin/ditto', '-x', '-k', str(archive), str(temp_dir)], check=True)
                        new_app = next(temp_dir.rglob('*.app'), None)
                        current_app = os.getenv('CURRENT_APP_PATH', '')
                        if not new_app or not current_app:
                            self._json_error(500, 'Could not locate the downloaded or current macOS app.')
                            return
                        pid = os.getenv('APP_PID', '')
                        script = temp_dir / 'replace-and-launch.sh'
                        backup = f'{current_app}.backup-{os.getpid()}'
                        script.write_text('#!/bin/bash\nif [[ -n "' + pid + '" ]]; then kill -TERM "' + pid + '" 2>/dev/null || true; fi\nfor _ in {1..50}; do if [[ -n "' + pid + '" ]] && kill -0 "' + pid + '" 2>/dev/null; then sleep 0.1; else break; fi; done\nrm -rf "' + backup + '"\nmv "' + current_app + '" "' + backup + '"\nmv "' + str(new_app) + '" "' + current_app + '"\nrm -rf "' + backup + '"\nopen "' + current_app + '"\n', encoding='utf-8')
                        script.chmod(0o755)
                        payload = json.dumps({'success': True, 'installed': latest_tag, 'subject': f'Updating to {latest_tag}', 'stashCreated': False}).encode()
                        self.send_response(202)
                        self.send_header('Content-Type', 'application/json')
                        self.send_header('Content-Length', str(len(payload)))
                        self.end_headers()
                        self.wfile.write(payload)
                        self.wfile.flush()
                        subprocess.Popen(['/bin/bash', str(script)], start_new_session=True)
                        if pid:
                            try:
                                os.kill(int(pid), signal.SIGTERM)
                            except (ProcessLookupError, ValueError, PermissionError):
                                pass
                        payload = json.dumps({'success': True, 'installed': latest_tag, 'subject': f'Updating to {latest_tag}', 'stashCreated': False}).encode()
                        self.send_response(202)
                        self.send_header('Content-Type', 'application/json')
                        self.send_header('Content-Length', str(len(payload)))
                        self.end_headers()
                        self.wfile.write(payload)
                    except Exception as error:
                        self._json_error(502, f'Could not download and install the update: {error}')
                else:
                    self._json_error(409, 'Rollback is available only for source-checkout installations.')
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                body = json.loads(self.rfile.read(length) or b'{}')
            except (json.JSONDecodeError, ValueError) as error:
                self._json_error(400, f'Invalid request: {error}')
                return

            dirty = run_git('status', '--porcelain')
            stash_created = False
            if dirty.stdout.strip():
                stash = run_git('stash', 'push', '-u', '-m', 'Launch Proto Errors auto-update')
                stash_created = stash.returncode == 0 and 'No local changes' not in stash.stdout

            if self.path == '/updates/apply':
                fetched = run_git('fetch', '--tags', '--prune', 'origin')
                if fetched.returncode != 0:
                    self._json_error(502, fetched.stderr.strip() or 'Could not fetch GitHub updates.')
                    return
                branch_result = run_git('branch', '--show-current')
                branch = branch_result.stdout.strip()
                if not branch:
                    self._json_error(409, 'The application is in detached HEAD state. Choose a version or switch branches in Git.')
                    return
                pulled = run_git('pull', '--ff-only', 'origin', branch)
                if pulled.returncode != 0:
                    self._json_error(409, pulled.stderr.strip() or pulled.stdout.strip() or 'The update could not be applied safely.')
                    return
            else:
                target = str(body.get('target', '')).strip()
                if not target:
                    self._json_error(400, 'Choose a version or commit to revert to.')
                    return
                resolved = run_git('rev-parse', '--verify', f'{target}^{{commit}}')
                if resolved.returncode != 0:
                    self._json_error(404, f'Unknown version or commit: {target}')
                    return
                checked_out = run_git('checkout', '--detach', resolved.stdout.strip())
                if checked_out.returncode != 0:
                    self._json_error(409, checked_out.stderr.strip() or 'Could not revert to this version.')
                    return

            head = run_git('rev-parse', '--short', 'HEAD').stdout.strip()
            subject = run_git('--no-pager', 'log', '-1', '--pretty=format:%s').stdout.strip()
            payload = json.dumps({'success': True, 'installed': head, 'subject': subject, 'stashCreated': stash_created, 'changelog': read_changelog()}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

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
