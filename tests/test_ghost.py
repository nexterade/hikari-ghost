"""Server tests (stdlib only):  python -m unittest discover -s tests -v"""
import http.client, json, os, re, shutil, sys, tempfile, threading, unittest, zipfile

APP = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
sys.path.insert(0, APP)
import chats  # noqa: E402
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
        chats._cache.clear()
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

    def test_read_from_zip_and_folder(self):
        for path in ('e.zip', 'dir', 'dir/conversations-001.json'):
            got = self.json('/api/chats?path=' + path)
            self.assertEqual([c['title'] for c in got['chats']], ['second', 'one'], path)
            msgs = self.json('/api/chat?path=%s&i=1' % path)['msgs']
            self.assertEqual([m['x'] for m in msgs], ['find the Needle', 'one answer'])
            self.assertEqual([(f['k'], f['ok']) for f in msgs[0]['f']],
                             [('image', True), ('file', True), ('file', False)])
            found = self.json('/api/chatfind?path=%s&q=needle' % path)
            self.assertEqual((found['total'], found['hits'][0]['hit']), (2, 'Needle'))
            status, r, data = self.get('/api/chatfile?path=%s&id=file_ab12' % path)
            self.assertEqual((status, r.getheader('Content-Type')), (200, 'image/png'))
            self.assertTrue(data.endswith(b'rest'))
            _, r, _ = self.get('/api/chatfile?path=%s&id=file-zz' % path)
            self.assertEqual((r.getheader('Content-Type'), r.getheader('Content-Disposition')),
                             ('application/octet-stream', 'attachment'))

    def test_refuses(self):
        self.assertEqual(self.get('/api/chats?path=other.zip')[0], 422)
        self.assertEqual(self.get('/api/chats?path=../..')[0], 404)
        self.assertEqual(self.get('/api/ls?p=..')[0], 404)
        self.assertEqual(self.get('/api/chat?path=e.zip&i=9')[0], 422)
        self.assertEqual(self.get('/api/chatfile?path=e.zip&id=../e.zip')[0], 404)
        self.assertEqual(self.get('/api/scan', {'Host': 'example.com'})[0], 403)
        self.assertEqual(self.get('/api/scan', {'Origin': 'https://example.com'})[0], 403)
        self.assertEqual(self.get('/api/scan', {'Origin': 'null'})[0], 403)
        self.assertEqual(self.get('/api/scan', method='POST')[0], 501)

    def test_only_app_files_are_served(self):
        status, r, _ = self.get('/')
        self.assertEqual(status, 200)
        self.assertIn("default-src 'none'", r.getheader('Content-Security-Policy'))
        for path in ('/app.js', '/md.js', '/app.css', '/icon.svg'):
            self.assertEqual(self.get(path)[0], 200, path)
        for path in ('/ghost.py', '/e.zip', '/../ghost.py', '/dir/file_ab12.dat'):
            self.assertEqual(self.get(path)[0], 404, path)

    def test_app_token(self):
        ghost.TOKEN = 'secret'
        self.assertEqual(self.get('/api/scan')[0], 403)
        self.assertEqual(self.get('/api/scan', {'Cookie': 'hg=secret'})[0], 200)

    def test_versions_agree(self):
        version = ghost.read_version()
        with open(os.path.join(APP, 'CHANGELOG.md'), encoding='utf-8') as f:
            self.assertEqual(re.search(r'^## \[(\d+\.\d+\.\d+)\]', f.read(), re.M).group(1), version)
        with open(os.path.join(APP, 'README.md'), encoding='utf-8') as f:
            self.assertIn('version-%s-' % version, f.read())


if __name__ == '__main__':
    unittest.main()
