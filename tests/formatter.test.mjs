import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Parser = require('../src/core/parser.js');
const Formatter = require('../src/core/formatter.js');

test('stringify round-trips losslessly including big integers and decimals', () => {
  const src = '{"id":1874920194827194369,"price":19.9000,"ok":true,"empty":null}';
  const parsed = Parser.parse(src);
  assert.equal(parsed.ok, true);

  assert.equal(Formatter.stringify(parsed.ast, { minify: true }), src);

  const pretty2 = Formatter.stringify(parsed.ast, { indent: '2' });
  assert.ok(pretty2.includes('  "id": 1874920194827194369'));
  assert.ok(pretty2.includes('  "price": 19.9000'));

  const pretty4 = Formatter.stringify(parsed.ast, { indent: '4' });
  assert.ok(pretty4.includes('    "id": 1874920194827194369'));

  const prettyTab = Formatter.stringify(parsed.ast, { indent: 'tab' });
  assert.ok(prettyTab.includes('\t"id": 1874920194827194369'));
});

test('stringify sorts object keys recursively when sortKeys is true', () => {
  const parsed = Parser.parse('{"c": 1, "a": {"z": 2, "b": 3}, "b": 4}');
  const out = Formatter.stringify(parsed.ast, { sortKeys: true, minify: true });
  assert.equal(out, '{"a":{"b":3,"z":2},"b":4,"c":1}');
});

test('formatPath escapes special keys cleanly', () => {
  assert.equal(Formatter.formatPath([]), '$');
  assert.equal(
    Formatter.formatPath(['users', 0, 'first-name', 'normal_key', 'a.b']),
    '$.users[0]["first-name"].normal_key["a.b"]'
  );
});

test('detectStringMeta detects safe URLs, CSS colors, and ISO dates, rejecting unsafe URLs', () => {
  assert.equal(Formatter.detectStringMeta('https://example.com/api?v=1').url, 'https://example.com/api?v=1');
  assert.equal(Formatter.detectStringMeta('http://localhost:3000').url, 'http://localhost:3000');
  assert.equal(Formatter.detectStringMeta('javascript:alert(1)').url, undefined);
  assert.equal(Formatter.detectStringMeta('data:text/html,<script>alert(1)</script>').url, undefined);

  assert.equal(Formatter.detectStringMeta('#38bdf8').color, '#38bdf8');
  assert.equal(Formatter.detectStringMeta('#fff').color, '#fff');
  assert.equal(Formatter.detectStringMeta('rgba(56, 189, 248, 0.5)').color, 'rgba(56, 189, 248, 0.5)');
  assert.equal(Formatter.detectStringMeta('hsl(200, 90%, 60%)').color, 'hsl(200, 90%, 60%)');
  assert.equal(Formatter.detectStringMeta('not-a-color').color, undefined);

  const iso = Formatter.detectStringMeta('2026-12-24T08:51:53Z');
  assert.ok(iso.date);
  assert.ok(iso.date.iso.startsWith('2026-12-24T08:51:53'));
  assert.ok(iso.date.tooltip.includes('UTC:'));
});

test('detectNumberMeta detects 10-digit and 13-digit Unix timestamps', () => {
  const sec = Formatter.detectNumberMeta('1766566313');
  assert.ok(sec.timestamp);
  assert.equal(sec.timestamp.unit, 's');

  const ms = Formatter.detectNumberMeta('1766566313000');
  assert.ok(ms.timestamp);
  assert.equal(ms.timestamp.unit, 'ms');

  assert.equal(Formatter.detectNumberMeta('42').timestamp, undefined);
  assert.equal(Formatter.detectNumberMeta('1874920194827194369').timestamp, undefined);
});
