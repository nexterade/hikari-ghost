#!/usr/bin/env python3
"""Puts the whole page into one file, ghost.html, that opens by itself:  python build.py"""
import base64, hashlib, os, re

APP = os.path.dirname(os.path.realpath(__file__))


def read(name, mode='r'):
    with open(os.path.join(APP, name), mode, encoding=None if 'b' in mode else 'utf-8') as f:
        return f.read()


def data_uri(name, kind):
    return 'data:%s;base64,%s' % (kind, base64.b64encode(read(name, 'rb')).decode())


def single():
    html = read('index.html')
    fonts = lambda css: re.sub(r'url\((fonts/[\w-]+\.woff)\)', lambda m: 'url(%s)' % data_uri(m.group(1), 'font/woff'), css)
    html = re.sub(r'<link rel="stylesheet" href="([\w.]+)">', lambda m: '<style>\n%s</style>' % fonts(read(m.group(1))), html)
    html = html.replace('href="icon.svg"', 'href="%s"' % data_uri('icon.svg', 'image/svg+xml'))
    hashes = []

    def script(m):
        code = '\n' + read(m.group(1)).replace('</script', '<\\/script')
        hashes.append("'sha256-%s'" % base64.b64encode(hashlib.sha256(code.encode()).digest()).decode())
        return '<script>%s</script>' % code
    html = re.sub(r'<script src="([\w.]+)"></script>', script, html)
    # only these exact scripts may run; fonts come from the file itself
    return html.replace("script-src 'self';", "script-src %s; font-src data:;" % ' '.join(hashes), 1)


if __name__ == '__main__':
    with open(os.path.join(APP, 'ghost.html'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(single())
    print('ghost.html  %d KB' % (os.path.getsize(os.path.join(APP, 'ghost.html')) // 1024))
