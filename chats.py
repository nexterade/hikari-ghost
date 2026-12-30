"""Reads a ChatGPT data export (the zip, the unpacked folder, or one conversations*.json).

Everything is read on demand on this device: nothing is unpacked to the disk and nothing is sent
anywhere. The export can be hundreds of megabytes, so the browser only ever gets the list of
chats, one chat, search hits or one attached file.
"""
import json
import os
import re
import threading
import zipfile
import zlib

EXPORT = re.compile(r'(^|/)conversations(-\d+)?\.json$', re.I)
MAX_JSON = 256 * 1024 * 1024        # all conversation files together, once unpacked
MAX_HITS = 100
BROKEN = (OSError, ValueError, KeyError, RuntimeError, NotImplementedError, RecursionError,
          MemoryError, zipfile.BadZipFile, zlib.error)

_cache = []                         # the last two exports that were opened
_lock = threading.Lock()


class ChatError(Exception):
    pass


def _file_id(name):
    """"file-AbC123-photo.png" and "file_0000abc.dat" -> the id the chat refers to."""
    m = re.match(r'(file[-_][A-Za-z0-9]+)', name)
    return m.group(1) if m else name


def _within(root, path):
    real = os.path.realpath(path)
    return real == root or real.startswith(root.rstrip(os.sep) + os.sep)


class Export:
    def __init__(self, full, root):
        self.full = full
        self.zip = full.lower().endswith('.zip')
        self.parts = []             # conversation files: zip member names or paths
        self.assets = {}            # attachment id -> (name, zip member or path, size)
        if self.zip:
            with zipfile.ZipFile(full) as z:
                for i in z.infolist():
                    if i.is_dir() or i.filename.startswith('__MACOSX/'):
                        continue
                    if EXPORT.search(i.filename):
                        self.parts.append((i.filename, i.file_size))
                    else:
                        self._asset(i.filename.rsplit('/', 1)[-1], i.filename, i.file_size)
        else:
            top = full if os.path.isdir(full) else os.path.dirname(full)
            if os.path.isfile(full) and not EXPORT.search(os.path.basename(full)):
                raise ChatError('Not a chat export')
            seen = 0
            for folder, dirs, files in os.walk(top):
                dirs[:] = [d for d in dirs if not d.startswith('.')]
                if folder[len(top):].count(os.sep) >= 3:
                    dirs[:] = []
                for name in files:
                    path = os.path.join(folder, name)
                    seen += 1
                    if seen > 20000 or name.startswith('.') or not _within(root, path):
                        continue
                    try:
                        size = os.path.getsize(path)
                    except OSError:
                        continue
                    if EXPORT.search(name):
                        if folder == top:
                            self.parts.append((path, size))
                    else:
                        self._asset(name, path, size)
        self.parts.sort()
        if not self.parts:
            raise ChatError('No conversations*.json in here')
        if sum(s for _, s in self.parts) > MAX_JSON:
            raise ChatError('The conversation files are too large to read on this device')
        self.chats = self._load()

    def _asset(self, name, where, size):
        self.assets.setdefault(_file_id(name), (name, where, size))

    def open_asset(self, key):
        """(file object, size) of an attachment. The caller closes it."""
        _, where, size = self.assets[key]
        if not self.zip:
            return open(where, 'rb'), size
        z = zipfile.ZipFile(self.full)
        try:
            return z.open(where), size      # the member keeps the file open after z.close()
        finally:
            z.close()

    def _load(self):
        chats = []
        z = zipfile.ZipFile(self.full) if self.zip else None
        try:
            for part, _ in self.parts:
                if z:
                    data = json.loads(z.read(part).decode('utf-8-sig'))
                else:
                    with open(part, encoding='utf-8-sig') as f:
                        data = json.load(f)
                if not isinstance(data, list):
                    raise ChatError('This is not a ChatGPT conversations file')
                for conv in data:
                    if isinstance(conv, dict) and isinstance(conv.get('mapping'), dict):
                        chats.append(read_chat(conv))
        finally:
            if z:
                z.close()
        if not chats:
            raise ChatError('No ChatGPT conversations in this file')
        chats.sort(key=lambda c: c['time'], reverse=True)
        return chats


def _num(value):
    return value if isinstance(value, (int, float)) else 0


def _branch(conv):
    """The messages of the version of the chat that was on screen, oldest first."""
    mapping = conv['mapping']
    node = conv.get('current_node')
    if node not in mapping:
        leaves = [k for k, v in mapping.items() if isinstance(v, dict) and v.get('message')
                  and not v.get('children')]
        node = max(leaves or list(mapping), default=None, key=lambda k: _num(
            ((mapping[k] or {}).get('message') or {}).get('create_time')))
    seen, out = set(), []
    while node in mapping and node not in seen:
        seen.add(node)
        item = mapping[node] or {}
        if isinstance(item.get('message'), dict):
            out.append(item['message'])
        node = item.get('parent')
    out.reverse()
    return out


def _clean(text, refs):
    """Replace ChatGPT's private citation markers with links, or drop them."""
    for ref in refs if isinstance(refs, list) else []:
        if not isinstance(ref, dict):
            continue
        found, alt = ref.get('matched_text'), ref.get('alt')
        if isinstance(found, str) and re.search('[\ue000-\uf8ff\u3010]', found):
            text = text.replace(found, alt if isinstance(alt, str) else '')
    text = re.sub('\ue200.*?\ue201', '', text, flags=re.S)
    text = re.sub('\u3010\\d+\u2020[^\u3011]*\u3011', '', text)
    return re.sub('[\ue000-\uf8ff]', '', text)


def _pointer(value):
    """"sediment://file_00ab?x=1" -> "file_00ab"."""
    value = str(value or '').split('://', 1)[-1].split('?', 1)[0].split('#', 1)[0]
    return value.rsplit('/', 1)[-1]


def _message(msg):
    """What a message shows: (role, text, files), or None when the chat never displayed it."""
    author = msg.get('author') or {}
    content = msg.get('content') or {}
    meta = msg.get('metadata') or {}
    role, kind = author.get('role'), content.get('content_type')
    if role not in ('user', 'assistant', 'tool') or meta.get('is_visually_hidden_from_conversation'):
        return None
    if role == 'assistant' and msg.get('recipient') not in (None, 'all'):
        return None                                     # a call to a tool
    text, files = [], []

    def add_file(fid, name='', mime=''):
        fid = _pointer(fid)
        if not fid:
            return
        for f in files:
            if f['id'] == fid:
                f['n'], f['m'] = f['n'] or name, f['m'] or mime
                return
        files.append({'id': fid, 'n': name, 'm': mime})

    def part(p):
        if isinstance(p, str):
            if role != 'tool':
                text.append(p)
        elif isinstance(p, dict):
            if p.get('content_type') == 'audio_transcription' and role != 'tool':
                text.append(str(p.get('text') or ''))
            elif p.get('asset_pointer'):
                add_file(p['asset_pointer'], mime='image/' if p.get('content_type') == 'image_asset_pointer' else 'audio/')
            elif isinstance(p.get('audio_asset_pointer'), dict):
                part(p['audio_asset_pointer'])

    if kind in ('text', 'multimodal_text'):
        for p in content.get('parts') or []:
            part(p)
    elif kind == 'code' and role == 'assistant':
        code = str(content.get('text') or '')
        if code.strip():
            text.append('```\n%s\n```' % code)
    if role != 'tool':
        for a in meta.get('attachments') or []:
            if isinstance(a, dict):
                add_file(a.get('id'), str(a.get('name') or ''), str(a.get('mime_type') or ''))
    elif not files:
        return None                                     # tool output; only made pictures are kept
    body = _clean('\n\n'.join(t for t in text if t.strip()), meta.get('content_references'))
    if not body.strip() and not files:
        return None
    return ('assistant' if role == 'tool' else role), body, files


def read_chat(conv):
    msgs = []
    for msg in _branch(conv):
        got = _message(msg)
        if not got:
            continue
        role, text, files = got
        last = msgs[-1] if msgs else None
        if last and role == 'assistant' and last['r'] == 'assistant':     # one answer in several steps
            last['x'] = '\n\n'.join(t for t in (last['x'], text) if t)
            last['f'] += [f for f in files if all(f['id'] != g['id'] for g in last['f'])]
        else:
            msgs.append({'r': role, 't': _num(msg.get('create_time')), 'x': text, 'f': files})
    return {'title': str(conv.get('title') or 'Untitled'),
            'time': _num(conv.get('update_time')) or _num(conv.get('create_time')), 'msgs': msgs}


def looks_like_export(path):
    """A quick test for the list of exports, without reading any chat."""
    if os.path.isfile(path) and not path.lower().endswith('.zip'):
        return bool(EXPORT.search(os.path.basename(path)))
    try:
        with zipfile.ZipFile(path) as z:
            return any(EXPORT.search(n) and not n.startswith('__MACOSX/') for n in z.namelist())
    except BROKEN:
        return False


def open_export(full, root):
    try:
        st = os.stat(full)
        stamp = (full, st.st_mtime_ns, st.st_size)
        with _lock:
            for key, export in _cache:
                if key == stamp:
                    return export
            export = Export(full, root)
            _cache.append((stamp, export))
            del _cache[:-2]
            return export
    except ChatError:
        raise
    except BROKEN as e:
        raise ChatError('This export cannot be read: %s' % type(e).__name__)


def listing(export):
    return {'chats': [{'i': i, 'title': c['title'], 'time': c['time'], 'n': len(c['msgs'])}
                      for i, c in enumerate(export.chats)], 'files': len(export.assets)}


def chat(export, index):
    if not 0 <= index < len(export.chats):
        raise ChatError('No such chat')
    c = export.chats[index]
    msgs = []
    for m in c['msgs']:
        files = []
        for f in m['f']:
            have = export.assets.get(f['id'])
            name = f['n'] or (have[0] if have else f['id'])
            files.append({'id': f['id'], 'n': name, 'k': _kind(name, f['m']), 'ok': bool(have),
                          's': have[2] if have else 0})
        msgs.append({'r': m['r'], 't': m['t'], 'x': m['x'], 'f': files})
    return {'i': index, 'title': c['title'], 'time': c['time'], 'msgs': msgs}


def _kind(name, mime):
    ext = os.path.splitext(name)[1].lower()
    if mime.startswith('image/') or ext in ('.png', '.jpg', '.jpeg', '.gif', '.webp'):
        return 'image'
    if mime.startswith('audio/') or ext in ('.mp3', '.wav', '.m4a', '.ogg'):
        return 'audio'
    return 'file'


def search(export, query):
    """Every message (and title) holding all of the query, newest chat first."""
    needle = query.strip().lower()
    hits, total = [], 0
    if not needle:
        return {'hits': hits, 'total': total}
    for i, c in enumerate(export.chats):
        rows = [(-1, '', c['time'], c['title'])]
        rows += [(n, m['r'], m['t'], '\n'.join([m['x']] + [f['n'] for f in m['f'] if f['n']]))
                 for n, m in enumerate(c['msgs'])]
        for n, role, when, text in rows:
            at = text.lower().find(needle)
            if at < 0:
                continue
            total += 1
            if len(hits) < MAX_HITS:
                end = at + len(needle)
                hits.append({'i': i, 'm': n, 'title': c['title'], 'r': role, 't': when,
                             'pre': ('…' if at > 50 else '') + text[max(0, at - 50):at],
                             'hit': text[at:end],
                             'post': text[end:end + 90] + ('…' if len(text) > end + 90 else '')})
    return {'hits': hits, 'total': total}


def sniff(head):
    """The type of an attachment from its first bytes (the export often names them *.dat).
    Only types that cannot carry a script are shown in the page; the rest download."""
    if head.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if head.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if head.startswith((b'GIF87a', b'GIF89a')):
        return 'image/gif'
    if head[:4] == b'RIFF' and head[8:12] == b'WEBP':
        return 'image/webp'
    if head[:4] == b'RIFF' and head[8:12] == b'WAVE':
        return 'audio/wav'
    if head.startswith(b'ID3') or head[:2] in (b'\xff\xfb', b'\xff\xf3'):
        return 'audio/mpeg'
    if head[4:8] == b'ftyp' and head[8:11] in (b'M4A', b'mp4', b'iso'):
        return 'audio/mp4'
    if head.startswith(b'OggS'):
        return 'audio/ogg'
    return 'application/octet-stream'
