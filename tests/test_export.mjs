// The export reader (export.js):  node --test tests/test_export.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import '../export.js';

const X = globalThis.GhostExport;

/* a zip with stored (0) or deflated (8) entries; the reader does not check the CRC */
async function zip(files, method) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const plain = new TextEncoder().encode(text);
    const data = method ? new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) : plain;
    const n = new TextEncoder().encode(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(plain.length, 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(plain.length, 24); central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(at, 42);
    parts.push(local, n, data); dir.push(central, n);
    at += 30 + n.length + data.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 8); end.writeUInt16LE(dir.length / 2, 10);
  end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
  return new Blob([...parts, ...dir, end]);
}

const msg = (parent, role, text, metadata = {}) => ({ parent, message: { author: { role }, create_time: 1, recipient: 'all', content: { content_type: 'text', parts: [text] }, metadata } });
const conversation = (title, metadata) => ({ title, update_time: title.length, current_node: 'b', mapping: {
  r: { message: null, parent: null }, s: msg('r', 'system', 'hidden prompt'), a: msg('s', 'user', 'find the Needle', metadata),
  b: msg('a', 'assistant', title + ' answer'), old: msg('a', 'assistant', 'abandoned') } });
const files = {
  'conversations-000.json': JSON.stringify([conversation('one', { attachments: [{ id: 'file_ab12', name: 'shot.png' }, { id: 'file-gone', name: 'lost.pdf' }] })]),
  'conversations-001.json': JSON.stringify([conversation('second')]),
  'file_ab12.dat': 'picture bytes'
};

for (const method of [0, 8]) test('reads a zip, method ' + method, async () => {
  const got = await X.openZip(X.fromBlob(await zip(files, method)));
  assert.deepEqual(got.chats.map(c => c.title), ['second', 'one']);
  assert.deepEqual(got.chats[1].msgs.map(m => m.x), ['find the Needle', 'one answer']);
  assert.deepEqual(got.chats[1].msgs[0].f.map(f => [f.id, got.assets.has(f.id)]), [['file_ab12', true], ['file-gone', false]]);
  assert.equal(await (await got.assets.get('file_ab12').blob()).text(), 'picture bytes');
  const found = X.search(got.chats, 'needle');
  assert.equal(found.total, 2);
  assert.equal(found.hits[0].hit, 'Needle');
});

test('reads an unpacked folder', async () => {
  const list = Object.entries(files).map(([name, text]) => ({ name, path: 'x/' + name, size: text.length, blob: async () => new Blob([text]) }));
  assert.equal((await X.openFiles(list)).chats.length, 2);
});

test('refuses a zip without conversations', async () => {
  await assert.rejects(async () => X.openZip(X.fromBlob(await zip({ 'a.txt': 'a' }, 0))));
  await assert.rejects(async () => X.openZip(X.fromBlob(new Blob(['not a zip at all']))));
});
