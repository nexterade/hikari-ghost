// The Markdown renderer (md.js):  node --test tests/test_md.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis;
await import('../md.js');

test('a list with blank lines between items', () => {
  for (const src of ['- a\n\n- b', '1. a\n\n2. b', '*\t\n', 'x:\n\n- a\n  more\n\n\n- b\n\ntext']) assert.doesNotThrow(() => md(src), src);
  assert.equal(md('- a\n\n- b'), '<ul><li>a</li><li>b</li></ul>');
});

test('any mix of marks is rendered', () => {
  const atoms = ['- ', '* ', '1. ', ' ', '  ', '\t', '\n', '\n', '|', '---', '```', '>', '# ', 'a', '`', '**', '[a](http://b.c)', '<i>'];
  let seed = 7;
  const next = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 20000; i++) {
    let s = '';
    for (let k = next(25); k >= 0; k--) s += atoms[next(atoms.length)];
    assert.doesNotThrow(() => md(s), JSON.stringify(s));
  }
});
