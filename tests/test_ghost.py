"""Server tests (stdlib only):  python -m unittest discover -s tests -v"""
import http.client, json, os, re, shutil, sys, tempfile, threading, unittest, zipfile

APP = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
sys.path.insert(0, APP)
import build  # noqa: E402
import ghost  # noqa: E402


def conversation(title, extra):
    def msg(parent, role, text, meta=None):
        return {'parent': parent, 'message': {'author': {'role': role}, 'create_time': 1, 'recipient': 'all',
                'content': {'content_type': 'text', 'parts': [text]}, 'metadata': meta or {}}}
    return {'title': title, 'update_time': len(title), 'current_node': 'b', 'mapping': {
        'r': {'message': None, 'parent': None}, 's': msg('r', 'system', 'hidden prompt'),
        'a': msg('s', 'user', 'find the Needle', extra), 'b': msg('a', 'assistant', title + ' answer'),
        'old': msg('a', 'assistant', 'abandoned')}}


FILES = {
    'conversations-000.json': json.dumps([conversation('one', {'attachments': [
        {'id': 'file_ab12', 'name': 'shot.png'}, {'id': 'file-zz', 'name': 'page.html'},
        {'id': 'file-gone', 'name': 'lost.pdf'}]})]),
    'conversations-001.json': json.dumps([conversation('second', {})]),
    'file_ab12.dat': b'\x89PNG\r\n\x1a\nrest',
    'file-zz-page.html': b'<script>x</script>',
}


class GhostTest(unittest.TestCase):
    def setUp(self):
        self.root = os.path.realpath(tempfile.mkdtemp())
        with zipfile.ZipFile(os.path.join(self.root, 'e.zip'), 'w') as z:
            for name, data in FILES.items():
                z.writestr(name, data)
        os.mkdir(os.path.join(self.root, 'dir'))
        for name, data in FILES.items():
            with open(os.path.join(self.root, 'dir', name), 'wb') as f:
                f.write(data.encode() if isinstance(data, str) else data)
        with zipfile.ZipFile(os.path.join(self.root, 'other.zip'), 'w') as z:
            z.writestr('a.txt', 'a')
        self.old = ghost.ROOT, ghost.TOKEN
        ghost.ROOT, ghost.TOKEN = self.root, None
        self.srv = ghost.Server(('127.0.0.1', 0), ghost.Handler)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        ghost.ROOT, ghost.TOKEN = self.old
        shutil.rmtree(self.root)

    def get(self, path, headers=None, method='GET'):
        c = http.client.HTTPConnection('127.0.0.1', self.srv.server_address[1], timeout=10)
        c.request(method, path, headers=headers or {})
        r = c.getresponse()
        data = r.read()
        c.close()
        return r.status, r, data

    def json(self, path):
        status, _, data = self.get(path)
        self.assertEqual(status, 200, path)
        return json.loads(data)

    def test_scan_and_folders(self):
        self.assertEqual(sorted((x['p'], x['kind']) for x in self.json('/api/scan')['items']),
                         [('dir', 'folder'), ('e.zip', 'zip')])
        self.assertEqual([x['name'] for x in self.json('/api/ls?p=')['items']], ['dir', 'e.zip', 'other.zip'])
        self.assertEqual(self.json('/api/info')['app'], 'ghost')

    def test_what_the_page_reads(self):
        self.assertFalse(self.json('/api/stat?p=e.zip')['dir'])
        self.assertTrue(self.json('/api/stat?p=dir')['dir'])
        self.assertEqual(sorted(f['p'] for f in self.json('/api/tree?p=dir')['files']),
                         sorted('dir/' + n for n in FILES))
        with open(os.path.join(self.root, 'e.zip'), 'rb') as f:
            whole = f.read()
        status, r, data = self.get('/file?p=e.zip')
        self.assertEqual((status, data), (200, whole))
        self.assertEqual((r.getheader('Content-Type'), r.getheader('Content-Disposition'),
                          r.getheader('Content-Security-Policy')), ('application/octet-stream', 'attachment', 'sandbox'))
        status, r, data = self.get('/file?p=e.zip', {'Range': 'bytes=4-9'})
        self.assertEqual((status, data, r.getheader('Content-Range')), (206, whole[4:10], 'bytes 4-9/%d' % len(whole)))
        self.assertEqual(self.get('/file?p=e.zip', {'Range': 'bytes=99999999-'})[0], 416)

    def test_refuses(self):
        for path in ('/file?p=../x', '/file?p=dir', '/file?p=.hidden', '/api/ls?p=..', '/api/tree?p=e.zip',
                     '/api/stat?p=../..', '/api/chats?path=e.zip'):
            self.assertEqual(self.get(path)[0], 404, path)
        self.assertEqual(self.get('/api/scan', {'Host': 'example.com'})[0], 403)
        self.assertEqual(self.get('/api/scan', {'Origin': 'https://example.com'})[0], 403)
        self.assertEqual(self.get('/api/scan', {'Origin': 'null'})[0], 403)
        self.assertEqual(self.get('/api/scan', method='POST')[0], 501)

    def test_only_app_files_are_served(self):
        with open(os.path.join(APP, 'index.html'), encoding='utf-8') as f:
            page = f.read()
        used = re.findall(r'(?:src|href)="([\w.-]+\.(?:js|css|svg))"', page)
        fonts = ['fonts/' + n for n in os.listdir(os.path.join(APP, 'fonts')) if n.endswith('.woff')]
        for name in [''] + used + fonts:
            self.assertEqual(self.get('/' + name)[0], 200, name)
        for path in ('/ghost.py', '/e.zip', '/../ghost.py', '/dir/file_ab12.dat'):
            self.assertEqual(self.get(path)[0], 404, path)

    def test_single_file_is_current(self):
        with open(os.path.join(APP, 'ghost.html'), encoding='utf-8') as f:
            self.assertEqual(f.read(), build.single(), 'run: python build.py')
        self.assertNotIn('<script src', build.single())

    def test_app_token(self):
        ghost.TOKEN = 'secret'
        self.assertEqual(self.get('/api/scan')[0], 403)
        self.assertEqual(self.get('/api/scan', {'Cookie': 'hg=secret'})[0], 200)

    def test_versions_agree(self):
        version = ghost.read_version()
        with open(os.path.join(APP, 'CHANGELOG.md'), encoding='utf-8') as f:
            self.assertEqual(re.search(r'^## \[(\d+\.\d+\.\d+)\]', f.read(), re.M).group(1), version)
        with open(os.path.join(APP, 'app.js'), encoding='utf-8') as f:
            self.assertIn("VERSION='%s'" % version, f.read())
        with open(os.path.join(APP, 'README.md'), encoding='utf-8') as f:
            self.assertIn('version-%s-' % version, f.read())


if __name__ == '__main__':
    unittest.main()
