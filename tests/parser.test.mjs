import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Parser = require('../src/core/parser.js');

test('parses JSON primitives', () => {
  for (const [src, type, val] of [
    ['"hello"', 'string', 'hello'],
    ['42', 'number', 42],
    ['true', 'boolean', true],
    ['false', 'boolean', false],
    ['null', 'null', null],
  ]) {
    const res = Parser.parse(src);
    assert.equal(res.ok, true);
    assert.equal(res.ast.type, type);
    assert.equal(res.ast.value, val);
    assert.equal(res.stats.nodeCount, 1);
  }
});

test('parses nested objects and arrays while preserving key order and stats', () => {
  const src = '{"z": 1, "a": [true, {"b": "x"}]}';
  const res = Parser.parse(src);
  assert.equal(res.ok, true);
  assert.deepEqual(res.ast.entries.map((e) => e.key), ['z', 'a']);
  assert.equal(res.stats.keyCount, 3);
  assert.equal(res.stats.maxDepth, 3);
  assert.equal(res.stats.nodeCount, 6);
  assert.equal(res.stats.byteLength, Buffer.byteLength(src, 'utf8'));
  assert.equal(typeof res.stats.parseTimeMs, 'number');
});

test('preserves exact 64-bit integer and decimal raw strings', () => {
  const src = '{"snowflake": 1874920194827194369, "negBig": -9007199254740993, "safe": 9007199254740991, "dec": 1.2300, "exp": 1e+5}';
  const res = Parser.parse(src);
  assert.equal(res.ok, true);
  assert.equal(res.stats.unsafeIntegerCount, 2);

  const map = Object.fromEntries(res.ast.entries.map((e) => [e.key, e.value]));
  assert.equal(map.snowflake.raw, '1874920194827194369');
  assert.equal(map.snowflake.isUnsafeInteger, true);
  assert.equal(map.negBig.raw, '-9007199254740993');
  assert.equal(map.negBig.isUnsafeInteger, true);
  assert.equal(map.safe.isUnsafeInteger, false);
  assert.equal(map.dec.raw, '1.2300');
  assert.equal(map.dec.isUnsafeInteger, false);
  assert.equal(map.exp.raw, '1e+5');
});

test('parses Unicode and escape sequences correctly', () => {
  const src = '{"tr": "İstanbul \\u015f \\"ok\\"", "pair": "\\uD83D\\uDE80"}';
  const res = Parser.parse(src);
  assert.equal(res.ok, true);
  assert.equal(res.ast.entries[0].value.value, 'İstanbul ş "ok"');
  assert.equal(res.ast.entries[1].value.value, '🚀');
});

test('strips optional leading XSSI prefix and preserves line numbers', () => {
  const src = ")]}'\n{\n  \"ok\": true,\n  \"bad\": \n}";
  const res = Parser.parse(src, { stripXssi: true });
  assert.equal(res.ok, false);
  assert.equal(res.error.line, 5);

  const valid = Parser.parse(")]}'\n{\"a\": 1}", { stripXssi: true });
  assert.equal(valid.ok, true);
  assert.equal(valid.xssiPrefix, ")]}'\n");
  assert.equal(valid.ast.entries[0].key, 'a');
});

test('rejects invalid JSON without throwing and reports accurate line/column', () => {
  const bad = '{\n  "a": 1,\n  "b": [1, 2,]\n}';
  const res = Parser.parse(bad);
  assert.equal(res.ok, false);
  assert.equal(res.error.line, 3);
  assert.equal(res.error.column, 14);
  assert.match(res.error.message, /Trailing comma/i);
  assert.ok(res.error.snippet.text.includes('"b"'));

  assert.equal(Parser.parse('{a: 1}').ok, false);
  assert.equal(Parser.parse('01').ok, false);
  assert.equal(Parser.parse('"unterminated').ok, false);
  assert.equal(Parser.parse('{"a": "\\q"}').ok, false);
  assert.equal(Parser.parse('   ').ok, false);
});
