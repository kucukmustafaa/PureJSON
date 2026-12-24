import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Parser = require('../src/core/parser.js');
const Search = require('../src/core/search.js');

const sample = Parser.parse(
  JSON.stringify({
    service: 'AuthAPI',
    users: [
      { id: 1, name: 'Alice', role: 'admin' },
      { id: 2, name: 'bob', role: 'viewer' },
    ],
    meta: { count: 2, active: true },
  })
).ast;

test('performs case-insensitive and case-sensitive substring search', () => {
  const ci = Search.searchAst(sample, 'alice', { caseSensitive: false });
  assert.equal(ci.error, null);
  assert.equal(ci.matches.length, 1);
  assert.equal(ci.matches[0].kind, 'value');
  assert.deepEqual(ci.matches[0].path, ['users', 0, 'name']);

  const cs = Search.searchAst(sample, 'alice', { caseSensitive: true });
  assert.equal(cs.matches.length, 0);
});

test('supports regex search and reports invalid regex gracefully', () => {
  const rx = Search.searchAst(sample, '^adm|API$', { useRegex: true });
  assert.equal(rx.error, null);
  assert.equal(rx.matches.length, 2);

  const bad = Search.searchAst(sample, '[unclosed', { useRegex: true });
  assert.ok(bad.error);
  assert.equal(bad.matches.length, 0);
});

test('includes ancestors and matched-key subtrees in visibleNodeIds for filter mode', () => {
  const res = Search.searchAst(sample, 'meta', { caseSensitive: true });
  assert.equal(res.error, null);
  assert.equal(res.matches.length, 1);
  assert.equal(res.matches[0].kind, 'key');

  const metaEntry = sample.entries.find((e) => e.key === 'meta');
  const metaNode = metaEntry.value;
  const countNode = metaNode.entries.find((e) => e.key === 'count').value;
  const activeNode = metaNode.entries.find((e) => e.key === 'active').value;
  const serviceNode = sample.entries.find((e) => e.key === 'service').value;

  assert.equal(res.visibleNodeIds.has(sample.id), true);
  assert.equal(res.visibleNodeIds.has(metaNode.id), true);
  assert.equal(res.visibleNodeIds.has(countNode.id), true);
  assert.equal(res.visibleNodeIds.has(activeNode.id), true);
  assert.equal(res.visibleNodeIds.has(serviceNode.id), false);
});
