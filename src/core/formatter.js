(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  const SIMPLE_KEY_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
  const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
  const FUNC_COLOR_RE = /^(?:rgba?|hsla?)\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?(?:\s*,\s*[\d.]+%?)?\s*\)$/i;
  const FUNC_COLOR_MODERN_RE = /^(?:rgba?|hsla?)\(\s*[\d.]+(?:deg|rad|turn|%)?\s+[\d.]+%?\s+[\d.]+%?(?:\s*\/\s*[\d.]+%?)?\s*\)$/i;
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

  // Reasonable Unix timestamp bounds: 2001-01-01 to 2100-01-01
  const MIN_UNIX_SEC = 978307200;
  const MAX_UNIX_SEC = 4102444800;

  function resolveIndent(indent) {
    if (indent === '\t' || indent === 'tab') return '\t';
    if (indent === 4 || indent === '4') return '    ';
    if (indent === 2 || indent === '2') return '  ';
    if (typeof indent === 'string') return indent;
    return '  ';
  }

  function escapeString(str) {
    return JSON.stringify(str);
  }

  function stringifyNode(node, unit, depth, sortKeys, minify) {
    if (!node) return 'null';
    switch (node.type) {
      case 'string':
        return typeof node.raw === 'string' && node.raw.length >= 2 && node.raw[0] === '"'
          ? escapeString(node.value)
          : escapeString(node.value);
      case 'number':
        return node.raw;
      case 'boolean':
        return node.value ? 'true' : 'false';
      case 'null':
        return 'null';
      case 'array': {
        if (node.items.length === 0) return '[]';
        if (minify) {
          let out = '[';
          for (let i = 0; i < node.items.length; i++) {
            if (i > 0) out += ',';
            out += stringifyNode(node.items[i], unit, depth + 1, sortKeys, true);
          }
          return out + ']';
        }
        const pad = unit.repeat(depth + 1);
        const closePad = unit.repeat(depth);
        let out = '[\n';
        for (let i = 0; i < node.items.length; i++) {
          if (i > 0) out += ',\n';
          out += pad + stringifyNode(node.items[i], unit, depth + 1, sortKeys, false);
        }
        return out + '\n' + closePad + ']';
      }
      case 'object': {
        if (node.entries.length === 0) return '{}';
        const entries = sortKeys
          ? node.entries.slice().sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
          : node.entries;
        if (minify) {
          let out = '{';
          for (let i = 0; i < entries.length; i++) {
            if (i > 0) out += ',';
            out +=
              escapeString(entries[i].key) +
              ':' +
              stringifyNode(entries[i].value, unit, depth + 1, sortKeys, true);
          }
          return out + '}';
        }
        const pad = unit.repeat(depth + 1);
        const closePad = unit.repeat(depth);
        let out = '{\n';
        for (let i = 0; i < entries.length; i++) {
          if (i > 0) out += ',\n';
          out +=
            pad +
            escapeString(entries[i].key) +
            ': ' +
            stringifyNode(entries[i].value, unit, depth + 1, sortKeys, false);
        }
        return out + '\n' + closePad + '}';
      }
      default:
        return 'null';
    }
  }

  function stringify(ast, options) {
    const opts = options || {};
    const minify = Boolean(opts.minify);
    const sortKeys = Boolean(opts.sortKeys);
    const unit = resolveIndent(opts.indent);
    return stringifyNode(ast, unit, 0, sortKeys, minify);
  }

  function formatPath(segments) {
    let out = '$';
    if (!Array.isArray(segments)) return out;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (typeof seg === 'number') {
        out += '[' + seg + ']';
      } else if (SIMPLE_KEY_RE.test(seg)) {
        out += '.' + seg;
      } else {
        out += '[' + JSON.stringify(String(seg)) + ']';
      }
    }
    return out;
  }

  function isSafeHttpUrl(str) {
    if (typeof str !== 'string') return false;
    const trimmed = str.trim();
    if (trimmed.length < 8 || trimmed.length > 2048) return false;
    if (!/^https?:\/\//i.test(trimmed)) return false;
    if (/\s/.test(trimmed)) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function formatDateTooltip(date) {
    const iso = date.toISOString();
    let local = iso;
    try {
      local = date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      local = date.toString();
    }
    return {
      iso,
      local,
      label: iso.replace('T', ' ').replace(/\.000Z$/, 'Z'),
      tooltip: 'Local: ' + local + '\nUTC: ' + iso,
    };
  }

  function detectColor(str) {
    if (typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (trimmed.length < 4 || trimmed.length > 64) return null;
    if (HEX_COLOR_RE.test(trimmed) || FUNC_COLOR_RE.test(trimmed) || FUNC_COLOR_MODERN_RE.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  function detectIsoDate(str) {
    if (typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (trimmed.length < 10 || trimmed.length > 40) return null;
    if (!ISO_DATE_RE.test(trimmed)) return null;
    const ms = Date.parse(trimmed);
    if (Number.isNaN(ms)) return null;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    // Sanity check year matches prefix (catches invalid dates like 2024-02-31 rolling over)
    const y = Number(trimmed.slice(0, 4));
    const m = Number(trimmed.slice(5, 7));
    const day = Number(trimmed.slice(8, 10));
    if (trimmed.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(trimmed)) {
      if (d.getUTCFullYear() < 1900 || d.getUTCFullYear() > 2200) return null;
    } else if (d.getFullYear() !== y || d.getMonth() + 1 !== m || d.getDate() !== day) {
      return null;
    }
    return formatDateTooltip(d);
  }

  function detectStringMeta(str) {
    const meta = {};
    if (isSafeHttpUrl(str)) {
      meta.url = str.trim();
    }
    const color = detectColor(str);
    if (color) {
      meta.color = color;
    }
    const date = detectIsoDate(str);
    if (date) {
      meta.date = date;
    }
    return meta;
  }

  function detectNumberMeta(raw) {
    if (typeof raw !== 'string') return {};
    if (/^\d{10}$/.test(raw)) {
      const sec = Number(raw);
      if (sec >= MIN_UNIX_SEC && sec <= MAX_UNIX_SEC) {
        return {
          timestamp: Object.assign({ unit: 's' }, formatDateTooltip(new Date(sec * 1000))),
        };
      }
    } else if (/^\d{13}$/.test(raw)) {
      const ms = Number(raw);
      const sec = ms / 1000;
      if (sec >= MIN_UNIX_SEC && sec <= MAX_UNIX_SEC) {
        return {
          timestamp: Object.assign({ unit: 'ms' }, formatDateTooltip(new Date(ms))),
        };
      }
    }
    return {};
  }

  function previewNode(node, maxLen) {
    const limit = typeof maxLen === 'number' ? maxLen : 72;
    if (!node) return '';
    if (node.type === 'object') {
      if (node.entries.length === 0) return '{}';
      const parts = [];
      let len = 2;
      for (let i = 0; i < node.entries.length; i++) {
        const entry = node.entries[i];
        let valPreview = '';
        switch (entry.value.type) {
          case 'object': valPreview = entry.value.entries.length === 0 ? '{}' : '{…}'; break;
          case 'array': valPreview = entry.value.items.length === 0 ? '[]' : '[…]'; break;
          case 'string':
            valPreview =
              entry.value.value.length > 16
                ? JSON.stringify(entry.value.value.slice(0, 14) + '…')
                : JSON.stringify(entry.value.value);
            break;
          case 'number': valPreview = entry.value.raw; break;
          case 'boolean': valPreview = entry.value.value ? 'true' : 'false'; break;
          case 'null': valPreview = 'null'; break;
        }
        const chunk = entry.key + ': ' + valPreview;
        if (parts.length > 0 && len + chunk.length + 2 > limit) {
          parts.push('…');
          break;
        }
        parts.push(chunk);
        len += chunk.length + 2;
        if (parts.length >= 4 && i < node.entries.length - 1) {
          parts.push('…');
          break;
        }
      }
      return '{ ' + parts.join(', ') + ' }';
    }
    if (node.type === 'array') {
      if (node.items.length === 0) return '[]';
      const parts = [];
      let len = 2;
      for (let i = 0; i < node.items.length; i++) {
        const item = node.items[i];
        let p = '';
        switch (item.type) {
          case 'object': p = item.entries.length === 0 ? '{}' : '{…}'; break;
          case 'array': p = item.items.length === 0 ? '[]' : '[…]'; break;
          case 'string':
            p =
              item.value.length > 16
                ? JSON.stringify(item.value.slice(0, 14) + '…')
                : JSON.stringify(item.value);
            break;
          case 'number': p = item.raw; break;
          case 'boolean': p = item.value ? 'true' : 'false'; break;
          case 'null': p = 'null'; break;
        }
        if (parts.length > 0 && len + p.length + 2 > limit) {
          parts.push('…');
          break;
        }
        parts.push(p);
        len += p.length + 2;
        if (parts.length >= 5 && i < node.items.length - 1) {
          parts.push('…');
          break;
        }
      }
      return '[ ' + parts.join(', ') + ' ]';
    }
    return '';
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  const Formatter = {
    stringify,
    formatPath,
    detectStringMeta,
    detectNumberMeta,
    isSafeHttpUrl,
    previewNode,
    formatBytes,
    resolveIndent,
  };

  ns.Formatter = Formatter;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Formatter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
