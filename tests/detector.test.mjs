import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Detector = require('../src/core/detector.js');

function makeDoc({ contentType, children, href }) {
  return {
    contentType,
    location: { href: href || 'https://api.example.com/data' },
    body: { children },
  };
}

function makeEl(tagName, textContent = '', className = '') {
  return {
    tagName,
    textContent,
    className,
    classList: {
      contains: (cls) => className.split(/\s+/).includes(cls),
    },
  };
}

test('detects application/json and application/vnd.api+json documents', () => {
  const pre = makeEl('PRE', '{"hello":"world"}');
  assert.equal(
    Detector.detectJsonDocument(makeDoc({ contentType: 'application/json', children: [pre] })).isJson,
    true
  );
  assert.equal(
    Detector.detectJsonDocument(makeDoc({ contentType: 'application/vnd.api+json; charset=utf-8', children: [pre] })).isJson,
    true
  );
});

test('handles modern Chrome native .json-formatter-container sibling alongside <pre>', () => {
  const pre = makeEl('PRE', '[{"id":1}]');
  const chromeFmt = makeEl('DIV', '', 'json-formatter-container');
  const res = Detector.detectJsonDocument(
    makeDoc({ contentType: 'application/json', children: [pre, chromeFmt] })
  );
  assert.equal(res.isJson, true);
  assert.equal(res.preElement, pre);
  assert.equal(res.chromeFormatterElement, chromeFmt);
});

test('rejects text/html and application/xhtml+xml pages', () => {
  const pre = makeEl('PRE', '{"hello":"world"}');
  assert.equal(
    Detector.detectJsonDocument(makeDoc({ contentType: 'text/html', children: [pre] })).isJson,
    false
  );
  assert.equal(
    Detector.detectJsonDocument(makeDoc({ contentType: 'application/xhtml+xml', children: [pre] })).isJson,
    false
  );
});

test('accepts valid JSON objects/arrays in text/plain and rejects prose', () => {
  const jsonPre = makeEl('PRE', '  {"ok": true}  ');
  assert.equal(
    Detector.detectJsonDocument(makeDoc({ contentType: 'text/plain', children: [jsonPre] })).isJson,
    true
  );

  const prosePre = makeEl('PRE', 'Hello world, this is just plain text.');
  assert.equal(
    Detector.detectJsonDocument(makeDoc({ contentType: 'text/plain', children: [prosePre] })).isJson,
    false
  );
});

test('detects local file:// .json URLs including primitives', () => {
  const objPre = makeEl('PRE', '{"local": true}');
  assert.equal(
    Detector.detectJsonDocument(
      makeDoc({ contentType: '', children: [objPre], href: 'file:///tmp/sample.json' })
    ).isJson,
    true
  );

  const primPre = makeEl('PRE', '42');
  assert.equal(
    Detector.detectJsonDocument(
      makeDoc({ contentType: 'text/plain', children: [primPre], href: 'file:///tmp/count.json' })
    ).isJson,
    true
  );
});
