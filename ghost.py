#!/usr/bin/env python3
"""HIKARI ./GHOST: read your ChatGPT data export on your own device.

  python ghost.py [folder or export] [port] [--no-browser]
  python ghost.py --install        add the `hikari-ghost` command

The server only reads. It listens on 127.0.0.1, never writes to your files and
never contacts another host.
"""
import argparse, hmac, http.cookies, http.server, json, os, shlex, shutil, subprocess, sys
import threading, time, urllib.parse, webbrowser

import chats

APP = os.path.dirname(os.path.realpath(__file__))
ROOT = os.getcwd()
TOKEN = None                        # set by the Android app: every request must carry it as a cookie
WINDOWS = os.name == 'nt'
DEFAULT = '/storage/emulated/0'
LOCAL_HOSTS = ('localhost', '127.0.0.1', '[::1]', '::1')
SKIP_DIRS = {'node_modules', '__pycache__', 'Android', 'AppData', 'Library'}
# the only app files that are served
STATIC = {'/': ('index.html', 'text/html'), '/app.js': ('app.js', 'text/javascript'),
          '/md.js': ('md.js', 'text/javascript'), '/app.css': ('app.css', 'text/css'),
          '/icon.svg': ('icon.svg', 'image/svg+xml')}
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
       "media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


def read_version():
    try:
        with open(os.path.join(APP, 'VERSION'), encoding='utf-8') as f:
            return f.read().strip()
    except OSError:
        return 'unknown'


VERSION = read_version()


def inside(base, full):
    return full == base or full.startswith(base.rstrip(os.sep) + os.sep)


def local_path(rel):
    """A path under ROOT: nothing hidden, nothing outside (symlinks are resolved)."""
    rel = rel.strip('/')
    if '\0' in rel or any(part.startswith('.') for part in rel.split('/') if part):
        return None
    full = os.path.realpath(os.path.join(ROOT, rel))
    return full if inside(ROOT, full) and os.path.exists(full) else None


def relative(full):
    rel = os.path.relpath(full, ROOT).replace(os.sep, '/')
    return '' if rel == '.' else rel


def entry(e, kind):
    st = e.stat()
    return {'p': relative(e.path), 'name': e.name, 'kind': kind,
            'size': st.st_size if kind != 'folder' else 0, 'time': st.st_mtime}


def listing(rel):
    """Folders, zips and conversation files of one folder."""
    full = local_path(rel)
    if not full or not os.path.isdir(full):
        return None
    items = []
    try:
        with os.scandir(full) as it:
            for e in it:
                if e.name.startswith('.') or not inside(ROOT, os.path.realpath(e.path)):
                    continue
                try:
                    if e.is_dir():
                        items.append(entry(e, 'folder'))
                    elif e.name.lower().endswith('.zip'):
                        items.append(entry(e, 'zip'))
                    elif chats.EXPORT.search(e.name):
                        items.append(entry(e, 'json'))
                except OSError:
                    continue
    except OSError:
        return None
    items.sort(key=lambda x: (x['kind'] != 'folder', x['name'].lower()))
    return {'path': relative(full), 'items': items[:2000]}


def scan(seconds=6.0, depth=3, limit=40):
    """Exports near the root folder: zips that hold one, and folders it was unpacked to."""
    end = time.monotonic() + seconds
    found, complete, seen = [], True, 0
    queue = [(ROOT, 0)]
    while queue:
        folder, level = queue.pop(0)
        try:
            with os.scandir(folder) as it:
                entries = sorted(it, key=lambda e: e.name.lower())
        except OSError:
            continue
        unpacked = 0
        for e in entries:
            seen += 1
            if time.monotonic() > end or seen > 20000 or len(found) >= limit:
                complete, queue = False, []
                break
            if e.name.startswith('.'):
                continue
            try:
                if e.is_dir(follow_symlinks=False):
                    if level < depth and e.name not in SKIP_DIRS:
                        queue.append((e.path, level + 1))
                elif chats.EXPORT.search(e.name) and e.is_file(follow_symlinks=False):
                    unpacked += e.stat().st_size
                elif e.name.lower().endswith('.zip') and e.is_file(follow_symlinks=False) \
                        and chats.looks_like_export(e.path):
                    found.append(entry(e, 'zip'))
            except OSError:
                continue
        if unpacked:
            try:
                found.append({'p': relative(folder), 'name': os.path.basename(folder) or folder,
                              'kind': 'folder', 'size': unpacked, 'time': os.stat(folder).st_mtime})
            except OSError:
                pass
    found.sort(key=lambda x: x['time'], reverse=True)
    return {'items': found, 'complete': complete}


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = 'HikariGhost'
    sys_version = ''

    def log_message(self, *args):               # search words and file names stay off the screen
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def host_ok(self):
        """Refuse foreign Host headers (DNS rebinding), foreign origins and, in the app, strangers."""
        if TOKEN:
            try:
                got = http.cookies.SimpleCookie(self.headers.get('Cookie', '')).get('hg')
            except http.cookies.CookieError:
                got = None
            if not got or not hmac.compare_digest(got.value.encode(), TOKEN.encode()):
                return False
        host = self.headers.get('Host', '')
        host = host.rsplit(':', 1)[0] if not host.endswith(']') else host
        if host.lower() not in LOCAL_HOSTS:
            return False
        origin = self.headers.get('Origin')
        if origin:
            return (urllib.parse.urlparse(origin).hostname or '').lower() in ('localhost', '127.0.0.1', '::1')
        return True

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.host_ok():
            return self.send_error(403)
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        arg = lambda k: q.get(k, [''])[0]
        if u.path in STATIC:
            return self.send_static(*STATIC[u.path])
        if u.path == '/api/info':
            return self.send_json(200, {'version': VERSION, 'root': ROOT})
        if u.path == '/api/scan':
            return self.send_json(200, scan())
        if u.path == '/api/ls':
            res = listing(arg('p'))
            return self.send_json(200, res) if res else self.send_json(404, {'error': 'Folder not found'})
        if u.path in ('/api/chats', '/api/chat', '/api/chatfind', '/api/chatfile'):
            return self.chat_api(u.path, arg)
        return self.send_error(404)

    def send_static(self, name, kind):
        try:
            with open(os.path.join(APP, name), 'rb') as f:
                data = f.read()
        except OSError:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        if name == 'index.html':
            self.send_header('Content-Security-Policy', CSP)
        self.end_headers()
        self.wfile.write(data)

    def chat_api(self, path, arg):
        full = local_path(arg('path'))
        if not full:
            return self.send_json(404, {'error': 'File not found'})
        try:
            export = chats.open_export(full, ROOT)
            if path == '/api/chats':
                return self.send_json(200, chats.listing(export))
            if path == '/api/chat':
                i = arg('i')
                return self.send_json(200, chats.chat(export, int(i) if i.isdecimal() and len(i) < 9 else -1))
            if path == '/api/chatfind':
                return self.send_json(200, chats.search(export, arg('q')[:200]))
        except chats.ChatError as e:
            return self.send_json(422, {'error': str(e)})
        return self.chat_file(export, arg('id'))

    def chat_file(self, export, key):
        if key not in export.assets:
            return self.send_error(404)
        try:
            f, size = export.open_asset(key)
        except chats.BROKEN:
            return self.send_error(404)
        with f:
            try:
                head = f.read(16)
            except chats.BROKEN:
                return self.send_error(404)
            kind = chats.sniff(head)
            self.send_response(200)
            self.send_header('Content-Type', kind)
            self.send_header('Content-Length', str(size))
            self.send_header('Content-Security-Policy', 'sandbox')
            if kind == 'application/octet-stream':
                self.send_header('Content-Disposition', 'attachment')
            self.end_headers()
            try:
                self.wfile.write(head)
                shutil.copyfileobj(f, self.wfile)
            except chats.BROKEN:
                self.close_connection = True


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], ConnectionError):     # a closed tab is not an error
            super().handle_error(request, client_address)


def is_termux():
    return 'com.termux' in os.environ.get('PREFIX', '') or os.path.isdir('/data/data/com.termux')


def default_root():
    if is_termux() and os.path.isdir(DEFAULT):
        return os.path.realpath(DEFAULT)
    here = os.path.realpath(os.getcwd())
    # started by double-click or a shortcut: the app's own folder is not where exports are
    return os.path.realpath(os.path.expanduser('~')) if here == APP else here


def open_browser(url):
    if is_termux():
        for c in (['termux-open-url', url], ['termux-open', url],
                  ['am', 'start', '-a', 'android.intent.action.VIEW', '-d', url]):
            if shutil.which(c[0]):
                try:
                    if subprocess.run(c, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                      timeout=15).returncode == 0:
                        return
                except Exception:
                    pass
    try:
        webbrowser.open(url)
    except Exception:
        pass


def install():
    """Create the `hikari-ghost` command (and a Start menu or app menu entry)."""
    me = os.path.realpath(__file__)
    if WINDOWS:
        menu = os.path.join(os.environ.get('APPDATA') or os.path.expanduser('~\\AppData\\Roaming'),
                            'Microsoft', 'Windows', 'Start Menu', 'Programs')
        os.makedirs(menu, exist_ok=True)
        target = os.path.join(menu, 'HikariGhost.cmd')
        q = lambda s: s.replace('%', '%%')
        with open(target, 'w', encoding='utf-8', newline='\r\n') as f:
            f.write('@echo off\nchcp 65001 >nul\ncd /d "%%USERPROFILE%%"\n"%s" "%s" %%*\n'
                    % (q(sys.executable), q(me)))
        print('Installed: %s\nOpen the Start menu and type: HikariGhost' % target)
        return
    prefix = os.environ.get('PREFIX', '')
    bindir = os.path.join(prefix, 'bin') if prefix and os.path.isdir(os.path.join(prefix, 'bin')) \
        else os.path.expanduser('~/.local/bin')
    sh = os.path.join(prefix, 'bin', 'sh') if prefix and os.path.exists(os.path.join(prefix, 'bin', 'sh')) \
        else '/bin/sh'
    script = '#!%s\nexec %s %s "$@"\n' % (sh, shlex.quote(sys.executable), shlex.quote(me))
    targets = [os.path.join(bindir, 'hikari-ghost')]
    if is_termux():                                   # Termux:Widget home-screen shortcut
        targets.append(os.path.expanduser('~/.shortcuts/hikari-ghost'))
    for t in targets:
        os.makedirs(os.path.dirname(t), exist_ok=True)
        with open(t, 'w') as f:
            f.write(script)
        os.chmod(t, 0o755)
        print('Installed: ' + t)
    if bindir not in os.environ.get('PATH', '').split(os.pathsep):
        print('Note: %s is not in your PATH. Add this line to ~/.bashrc:\n  export PATH="%s:$PATH"' % (bindir, bindir))
    print('\nDone. Run:  hikari-ghost\n(If you move this folder, run `python ghost.py --install` again.)')


def main():
    global ROOT
    ap = argparse.ArgumentParser(prog='hikari-ghost', description='HIKARI ./GHOST: ChatGPT export reader')
    ap.add_argument('path', nargs='?', help='folder to look in, or the export itself (zip or conversations.json)')
    ap.add_argument('port', nargs='?', type=int, help='port (default 8090)')
    ap.add_argument('--no-browser', action='store_true', help='do not open the browser automatically')
    ap.add_argument('--install', action='store_true', help='create the `hikari-ghost` command and exit')
    ap.add_argument('--version', action='version', version='HIKARI ./GHOST ' + VERSION)
    a = ap.parse_args()
    if a.install:
        return install()
    target = os.path.realpath(os.path.expanduser(a.path)) if a.path else default_root()
    start = ''
    if os.path.isfile(target):
        ROOT = os.path.dirname(target)
        start = '#/o/' + urllib.parse.quote(os.path.basename(target), safe='')
    elif os.path.isdir(target):
        ROOT = target
    else:
        sys.exit('Not found: %s' % target)
    port = a.port or 8090
    srv = None
    for p in range(port, port + (1 if a.port else 20)):
        try:
            srv = Server(('127.0.0.1', p), Handler)
            break
        except OSError:
            continue
    if srv is None:
        sys.exit('Port %d is busy. Try another: hikari-ghost %s <port>' % (port, shlex.quote(target)))
    url = 'http://localhost:%d/' % srv.server_address[1]
    print('HIKARI ./GHOST v%s  ->  %s' % (VERSION, url))
    print('Looking in        ->  %s' % ROOT)
    print('Press Ctrl+C to stop.')
    if not a.no_browser:
        threading.Timer(0.4, open_browser, (url + start,)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')


if __name__ == '__main__':
    main()
