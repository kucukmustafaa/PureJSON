(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  function addSubtree(node, set) {
    if (!node || set.has(node.id)) return;
    set.add(node.id);
    if (node.type === 'object') {
      for (let i = 0; i < node.entries.length; i++) {
        addSubtree(node.entries[i].value, set);
      }
    } else if (node.type === 'array') {
      for (let i = 0; i < node.items.length; i++) {
        addSubtree(node.items[i], set);
      }
    }
  }

  function searchAst(ast, query, options) {
    const opts = options || {};
    const caseSensitive = Boolean(opts.caseSensitive);
    const useRegex = Boolean(opts.useRegex);

    const matches = [];
    const matchedNodeIds = new Set();
    const visibleNodeIds = new Set();

    if (!ast || typeof query !== 'string' || query.length === 0) {
      return {
        matches,
        matchedNodeIds,
        visibleNodeIds,
        error: null,
      };
    }

    let testFn = null;
    if (useRegex) {
      try {
        const re = new RegExp(query, caseSensitive ? '' : 'i');
        testFn = (text) => re.test(text);
      } catch (err) {
        return {
          matches,
          matchedNodeIds,
          visibleNodeIds,
          error: err && err.message ? err.message : 'Invalid regular expression',
        };
      }
    } else {
      const needle = caseSensitive ? query : query.toLowerCase();
      testFn = (text) => {
        if (caseSensitive) return text.indexOf(needle) !== -1;
        return text.toLowerCase().indexOf(needle) !== -1;
      };
    }

    function valueToSearchText(node) {
      switch (node.type) {
        case 'string': return node.value;
        case 'number': return node.raw;
        case 'boolean': return node.value ? 'true' : 'false';
        case 'null': return 'null';
        default: return '';
      }
    }

    function walk(node, ancestors, path, parentKey) {
      let subtreeHasMatch = false;

      if (parentKey !== null && testFn(parentKey)) {
        matches.push({
          nodeId: node.id,
          kind: 'key',
          text: parentKey,
          path: path.slice(),
        });
        matchedNodeIds.add(node.id);
        // Reveal matched object key's entire value subtree in filter mode
        addSubtree(node, visibleNodeIds);
        subtreeHasMatch = true;
      }

      if (node.type === 'object') {
        for (let i = 0; i < node.entries.length; i++) {
          const entry = node.entries[i];
          ancestors.push(node.id);
          path.push(entry.key);
          const childMatched = walk(entry.value, ancestors, path, entry.key);
          path.pop();
          ancestors.pop();
          if (childMatched) subtreeHasMatch = true;
        }
      } else if (node.type === 'array') {
        for (let i = 0; i < node.items.length; i++) {
          ancestors.push(node.id);
          path.push(i);
          const childMatched = walk(node.items[i], ancestors, path, null);
          path.pop();
          ancestors.pop();
          if (childMatched) subtreeHasMatch = true;
        }
      } else {
        const text = valueToSearchText(node);
        if (testFn(text)) {
          matches.push({
            nodeId: node.id,
            kind: 'value',
            text,
            path: path.slice(),
          });
          matchedNodeIds.add(node.id);
          visibleNodeIds.add(node.id);
          subtreeHasMatch = true;
        }
      }

      if (subtreeHasMatch) {
        visibleNodeIds.add(node.id);
        for (let i = 0; i < ancestors.length; i++) {
          visibleNodeIds.add(ancestors[i]);
        }
      }

      return subtreeHasMatch;
    }

    walk(ast, [], [], null);

    return {
      matches,
      matchedNodeIds,
      visibleNodeIds,
      error: null,
    };
  }

  const Search = { searchAst };
  ns.Search = Search;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Search;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
