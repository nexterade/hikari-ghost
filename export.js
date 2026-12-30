/* HIKARI ./GHOST: reads a ChatGPT data export in the browser.
   Only the parts that are needed are read from the zip, so a very large export is fine.
   A "source" is {size, slice(start, end) -> Promise<Blob>}: a picked file or a file on the local server. */
(G => {
  'use strict';
  const EXPORT = /(^|\/)conversations(-\d+)?\.json$/i;
  const MAX_JSON = 256 * 1024 * 1024;       // all conversation files together, once unpacked
  const MAX_HITS = 100;
  const fail = m => { throw new Error(m); };

  /* ---- sources ---- */
  const fromBlob = blob => ({ size: blob.size, slice: async (a, b) => blob.slice(a, b) });
  const fromUrl = (url, size) => ({
    size,
    async slice(a, b) {
      if (b <= a) return new Blob([]);
      const r = await fetch(url, { headers: { Range: 'bytes=' + a + '-' + (b - 1) }, cache: 'no-store' });
      if (r.status !== 206 && !(r.ok && a === 0 && b >= size)) fail('The server could not read the file');
      return r.blob();
    }
  });
  const view = async (src, a, b) => new DataView(await (await src.slice(a, b)).arrayBuffer());
  const u64 = (v, at) => v.getUint32(at, true) + v.getUint32(at + 4, true) * 4294967296;

  /* ---- zip ---- */
  async function zipEntries(src) {
    if (src.size < 22) fail('Not a zip file');
    const from = Math.max(0, src.size - 65557), tail = await view(src, from, src.size);
    let at = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { at = i; break; }
    if (at < 0) fail('Not a zip file, or the download is incomplete');
    let count = tail.getUint16(at + 10, true), len = tail.getUint32(at + 12, true), start = tail.getUint32(at + 16, true);
    if (count === 0xffff || len === 0xffffffff || start === 0xffffffff) {          // zip64
      const loc = await view(src, from + at - 20, from + at);
      if (loc.getUint32(0, true) !== 0x07064b50) fail('This zip cannot be read');
      const where = u64(loc, 8), end = await view(src, where, where + 56);
      if (end.getUint32(0, true) !== 0x06064b50) fail('This zip cannot be read');
      count = u64(end, 32); len = u64(end, 40); start = u64(end, 48);
    }
    if (len > 64 * 1024 * 1024) fail('This zip lists too many files');
    const dir = await view(src, start, start + len), text = new TextDecoder(), out = [];
    for (let p = 0, n = 0; n < count && p + 46 <= dir.byteLength; n++) {
      if (dir.getUint32(p, true) !== 0x02014b50) fail('This zip is damaged');
      const nameLen = dir.getUint16(p + 28, true), extraLen = dir.getUint16(p + 30, true), noteLen = dir.getUint16(p + 32, true);
      const e = { name: text.decode(new Uint8Array(dir.buffer, p + 46, nameLen)), flags: dir.getUint16(p + 8, true),
        method: dir.getUint16(p + 10, true), packed: dir.getUint32(p + 20, true), size: dir.getUint32(p + 24, true), at: dir.getUint32(p + 42, true) };
      for (let x = p + 46 + nameLen, end = x + extraLen; x + 4 <= end; x += 4 + dir.getUint16(x + 2, true)) {
        if (dir.getUint16(x, true) !== 1) continue;                                 // zip64 sizes
        let q = x + 4;
        for (const k of ['size', 'packed', 'at']) if (e[k] === 0xffffffff) { e[k] = u64(dir, q); q += 8; }
      }
      if (!e.name.endsWith('/') && !e.name.startsWith('__MACOSX/')) out.push(e);
      p += 46 + nameLen + extraLen + noteLen;
    }
    return out;
  }
  /* the bytes of one zip entry, as a Blob */
  async function zipData(src, e) {
    if (e.flags & 1) fail('This zip is protected with a password');
    const head = await view(src, e.at, e.at + 30);
    if (head.getUint32(0, true) !== 0x04034b50) fail('This zip is damaged');
    const data = e.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const raw = await src.slice(data, data + e.packed);
    if (e.method === 0) return raw;
    if (e.method !== 8) fail('This zip uses a compression that is not supported');
    if (!G.DecompressionStream) fail('This browser is too old to open zips. Update it, or unpack the export first.');
    return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  }

  /* ---- the conversation format ---- */
  const fileId = name => (/^(file[-_][A-Za-z0-9]+)/.exec(name) || [0, name])[1];
  const num = v => typeof v === 'number' ? v : 0;

  /* the messages of the version of the chat that was on screen, oldest first */
  function branch(conv) {
    const map = conv.mapping, when = k => num(map[k] && map[k].message && map[k].message.create_time);
    let node = conv.current_node;
    if (!map[node]) {
      const keys = Object.keys(map), leaves = keys.filter(k => map[k] && map[k].message && !(map[k].children || []).length);
      node = (leaves.length ? leaves : keys).reduce((a, k) => a === undefined || when(k) > when(a) ? k : a, undefined);
    }
    const seen = new Set(), out = [];
    while (map[node] && !seen.has(node)) {
      seen.add(node);
      if (map[node].message) out.push(map[node].message);
      node = map[node].parent;
    }
    return out.reverse();
  }
  /* replace ChatGPT's private citation markers with links, or drop them */
  function clean(text, refs) {
    for (const ref of Array.isArray(refs) ? refs : []) {
      const found = ref && ref.matched_text;
      if (typeof found === 'string' && /[\ue000-\uf8ff\u3010]/.test(found)) text = text.split(found).join(typeof ref.alt === 'string' ? ref.alt : '');
    }
    return text.replace(/\ue200[\s\S]*?\ue201/g, '').replace(/\u3010\d+\u2020[^\u3011]*\u3011/g, '').replace(/[\ue000-\uf8ff]/g, '');
  }
  /* "sediment://file_00ab?x=1" -> "file_00ab" */
  const pointer = v => String(v || '').split('://').pop().split('?')[0].split('#')[0].split('/').pop();

  /* what a message shows, or null when the chat never displayed it */
  function message(msg) {
    const author = msg.author || {}, content = msg.content || {}, meta = msg.metadata || {};
    const role = author.role, kind = content.content_type;
    if (!['user', 'assistant', 'tool'].includes(role) || meta.is_visually_hidden_from_conversation) return null;
    if (role === 'assistant' && msg.recipient && msg.recipient !== 'all') return null;      // a call to a tool
    const text = [], files = [];
    const add = (id, name, mime) => {
      id = pointer(id);
      if (!id) return;
      const f = files.find(x => x.id === id);
      if (f) { f.n = f.n || name; f.m = f.m || mime; } else files.push({ id, n: name, m: mime });
    };
    const part = p => {
      if (typeof p === 'string') { if (role !== 'tool') text.push(p); return; }
      if (!p) return;
      if (p.content_type === 'audio_transcription' && role !== 'tool') text.push(String(p.text || ''));
      else if (p.asset_pointer) add(p.asset_pointer, '', p.content_type === 'image_asset_pointer' ? 'image/' : 'audio/');
      else if (p.audio_asset_pointer) part(p.audio_asset_pointer);
    };
    if (kind === 'text' || kind === 'multimodal_text') (content.parts || []).forEach(part);
    else if (kind === 'code' && role === 'assistant' && String(content.text || '').trim()) text.push('```\n' + content.text + '\n```');
    if (role !== 'tool') {
      for (const a of meta.attachments || []) if (a) add(a.id, String(a.name || ''), String(a.mime_type || ''));
    } else if (!files.length) return null;                                                  // tool output; only pictures are kept
    const body = clean(text.filter(t => t.trim()).join('\n\n'), meta.content_references);
    if (!body.trim() && !files.length) return null;
    return { r: role === 'tool' ? 'assistant' : role, x: body, f: files };
  }
  function readChat(conv) {
    const msgs = [];
    for (const raw of branch(conv)) {
      const m = message(raw);
      if (!m) continue;
      const last = msgs[msgs.length - 1];
      if (last && m.r === 'assistant' && last.r === 'assistant') {                          // one answer in several steps
        last.x = [last.x, m.x].filter(Boolean).join('\n\n');
        last.f.push(...m.f.filter(f => last.f.every(g => g.id !== f.id)));
      } else msgs.push({ r: m.r, t: num(raw.create_time), x: m.x, f: m.f });
    }
    return { title: String(conv.title || 'Untitled'), time: num(conv.update_time) || num(conv.create_time), msgs };
  }
  async function parse(blobs) {
    const chats = [];
    for (const blob of blobs) {
      let data;
      try { data = JSON.parse(await blob.text()); } catch (e) { fail('A conversations file is not valid JSON'); }
      if (!Array.isArray(data)) fail('This is not a ChatGPT conversations file');
      for (const c of data) if (c && c.mapping && typeof c.mapping === 'object') chats.push(readChat(c));
    }
    if (!chats.length) fail('No ChatGPT conversations in this file');
    return chats.sort((a, b) => b.time - a.time);
  }

  /* ---- opening ----
     Returns {chats, assets: Map id -> {name, size, blob()}}. */
  const asset = (map, name, size, blob) => { const id = fileId(name); if (!map.has(id)) map.set(id, { name, size, blob }); };
  async function openZip(src) {
    const entries = await zipEntries(src), assets = new Map();
    const parts = entries.filter(e => EXPORT.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
    if (!parts.length) fail('No conversations*.json in this zip');
    if (parts.reduce((n, e) => n + e.size, 0) > MAX_JSON) fail('The conversation files are too large for a browser');
    for (const e of entries) if (!EXPORT.test(e.name)) asset(assets, e.name.split('/').pop(), e.size, () => zipData(src, e));
    const blobs = [];
    for (const e of parts) blobs.push(await zipData(src, e));
    return { chats: await parse(blobs), assets };
  }
  /* files: [{name, path, size, blob()}] of an unpacked export */
  async function openFiles(files) {
    const parts = files.filter(f => EXPORT.test(f.name));
    if (!parts.length) fail('No conversations*.json here');
    const top = Math.min(...parts.map(f => f.path.split('/').length));
    const used = parts.filter(f => f.path.split('/').length === top).sort((a, b) => a.name.localeCompare(b.name));
    if (used.reduce((n, f) => n + f.size, 0) > MAX_JSON) fail('The conversation files are too large for a browser');
    const assets = new Map();
    for (const f of files) if (!EXPORT.test(f.name)) asset(assets, f.name, f.size, f.blob);
    const blobs = [];
    for (const f of used) blobs.push(await f.blob());
    return { chats: await parse(blobs), assets };
  }

  /* every message (and title) holding the words, newest chat first */
  function search(chats, query) {
    const needle = query.trim().toLowerCase(), hits = [];
    let total = 0;
    if (!needle) return { hits, total };
    chats.forEach((c, i) => {
      const rows = [[-1, '', c.time, c.title]].concat(c.msgs.map((m, n) => [n, m.r, m.t, [m.x, ...m.f.map(f => f.n).filter(Boolean)].join('\n')]));
      for (const [n, r, t, text] of rows) {
        const at = text.toLowerCase().indexOf(needle);
        if (at < 0) continue;
        total++;
        const end = at + needle.length;
        if (hits.length < MAX_HITS) hits.push({ i, m: n, title: c.title, r, t,
          pre: (at > 50 ? '…' : '') + text.slice(Math.max(0, at - 50), at), hit: text.slice(at, end),
          post: text.slice(end, end + 90) + (text.length > end + 90 ? '…' : '') });
      }
    });
    return { hits, total };
  }

  /* The type of an attachment from its first bytes (the export often names them *.dat).
     Only types that cannot carry a script are shown; the rest download. */
  async function sniff(blob) {
    const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer()), s = String.fromCharCode(...b);
    if (s.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (s.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (s.startsWith('GIF87a') || s.startsWith('GIF89a')) return 'image/gif';
    if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp';
    if (s.startsWith('RIFF') && s.slice(8, 12) === 'WAVE') return 'audio/wav';
    if (s.startsWith('ID3') || s.startsWith('\xff\xfb') || s.startsWith('\xff\xf3')) return 'audio/mpeg';
    if (s.slice(4, 8) === 'ftyp' && /^(M4A|mp4|iso)/.test(s.slice(8, 11))) return 'audio/mp4';
    if (s.startsWith('OggS')) return 'audio/ogg';
    return 'application/octet-stream';
  }

  G.GhostExport = { EXPORT, fromBlob, fromUrl, openZip, openFiles, search, sniff, readChat };
})(globalThis);
