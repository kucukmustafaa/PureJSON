(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  const XSSI_RE = /^\)\]\}',?\r?\n/;
  const MAX_SAFE_INT_STR = String(Number.MAX_SAFE_INTEGER); // 9007199254740991
  const MIN_SAFE_INT_STR = String(Number.MIN_SAFE_INTEGER).slice(1); // 9007199254740991

  function isUnsafeIntegerRaw(raw) {
    if (!/^-?\d+$/.test(raw)) return false;
    const neg = raw.startsWith('-');
    const digits = neg ? raw.slice(1) : raw;
    const limit = neg ? MIN_SAFE_INT_STR : MAX_SAFE_INT_STR;
    if (digits.length > limit.length) return true;
    if (digits.length < limit.length) return false;
    return digits > limit;
  }

  function computeLineCol(source, index) {
    let line = 1;
    let lineStart = 0;
    const limit = Math.min(index, source.length);
    for (let i = 0; i < limit; i++) {
      const ch = source.charCodeAt(i);
      if (ch === 10) {
        line++;
        lineStart = i + 1;
      } else if (ch === 13) {
        if (i + 1 < limit && source.charCodeAt(i + 1) === 10) {
          i++;
        }
        line++;
        lineStart = i + 1;
      }
    }
    return { line, column: limit - lineStart + 1, lineStart };
  }

  function buildErrorSnippet(source, lineStart, column) {
    let lineEnd = source.length;
    for (let i = lineStart; i < source.length; i++) {
      const ch = source.charCodeAt(i);
      if (ch === 10 || ch === 13) {
        lineEnd = i;
        break;
      }
    }
    const lineText = source.slice(lineStart, lineEnd);
    const maxWidth = 96;
    let start = 0;
    let caretCol = column - 1;
    if (lineText.length > maxWidth) {
      start = Math.max(0, caretCol - Math.floor(maxWidth / 2));
      if (start + maxWidth > lineText.length) {
        start = Math.max(0, lineText.length - maxWidth);
      }
      caretCol = caretCol - start;
    }
    const slice = lineText.slice(start, start + maxWidth);
    return {
      text: slice,
      caret: Math.max(0, Math.min(caretCol, slice.length)),
    };
  }

  function getByteLength(text) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text).byteLength;
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.byteLength(text, 'utf8');
    }
    return text.length;
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function isHexDigit(code) {
    return (
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 70) ||
      (code >= 97 && code <= 102)
    );
  }

  function parse(source, options) {
    const startTime = nowMs();
    const opts = options || {};
    const stripXssi = opts.stripXssi !== false;

    if (typeof source !== 'string') {
      return {
        ok: false,
        error: {
          message: 'Input must be a string',
          index: 0,
          line: 1,
          column: 1,
          snippet: { text: '', caret: 0 },
        },
      };
    }

    let offset = 0;
    let xssiPrefix = '';
    const original = source;

    // Strip optional UTF-8 BOM
    if (source.charCodeAt(0) === 0xfeff) {
      offset = 1;
    }

    // Check optional leading XSSI prefix (e.g., Google APIs ")]}'\n")
    if (stripXssi) {
      const rest = offset > 0 ? source.slice(offset) : source;
      const m = XSSI_RE.exec(rest);
      if (m) {
        xssiPrefix = m[0];
        offset += m[0].length;
      }
    }

    const len = original.length;
    let pos = offset;
    let nextId = 1;
    let nodeCount = 0;
    let keyCount = 0;
    let maxDepth = 0;
    let unsafeIntegerCount = 0;

    function fail(message, atIndex) {
      const idx = typeof atIndex === 'number' ? atIndex : pos;
      const lc = computeLineCol(original, idx);
      const snippet = buildErrorSnippet(original, lc.lineStart, lc.column);
      const err = new Error(message);
      err.__jsonPrism = {
        message,
        index: idx,
        line: lc.line,
        column: lc.column,
        snippet,
      };
      throw err;
    }

    function skipWhitespace() {
      while (pos < len) {
        const ch = original.charCodeAt(pos);
        if (ch === 32 || ch === 9 || ch === 10 || ch === 13) {
          pos++;
        } else {
          break;
        }
      }
    }

    function readStringValue() {
      const start = pos;
      if (original.charCodeAt(pos) !== 34) {
        fail('Expected opening quote "', pos);
      }
      pos++;
      let result = '';
      let chunkStart = pos;

      while (pos < len) {
        const ch = original.charCodeAt(pos);
        if (ch === 34) {
          result += original.slice(chunkStart, pos);
          pos++;
          return {
            value: result,
            raw: original.slice(start, pos),
            start,
            end: pos,
          };
        }
        if (ch < 0x20) {
          fail('Unescaped control character in string', pos);
        }
        if (ch === 92) {
          // Backslash escape
          result += original.slice(chunkStart, pos);
          pos++;
          if (pos >= len) {
            fail('Unterminated escape sequence in string', pos);
          }
          const esc = original.charCodeAt(pos);
          switch (esc) {
            case 34: result += '"'; pos++; break;
            case 92: result += '\\'; pos++; break;
            case 47: result += '/'; pos++; break;
            case 98: result += '\b'; pos++; break;
            case 102: result += '\f'; pos++; break;
            case 110: result += '\n'; pos++; break;
            case 114: result += '\r'; pos++; break;
            case 116: result += '\t'; pos++; break;
            case 117: {
              const uStart = pos - 1;
              if (pos + 4 >= len) {
                fail('Incomplete Unicode escape sequence', uStart);
              }
              const h1 = original.charCodeAt(pos + 1);
              const h2 = original.charCodeAt(pos + 2);
              const h3 = original.charCodeAt(pos + 3);
              const h4 = original.charCodeAt(pos + 4);
              if (!isHexDigit(h1) || !isHexDigit(h2) || !isHexDigit(h3) || !isHexDigit(h4)) {
                fail('Invalid Unicode escape sequence', uStart);
              }
              const hex = original.slice(pos + 1, pos + 5);
              result += String.fromCharCode(parseInt(hex, 16));
              pos += 5;
              break;
            }
            default:
              fail('Invalid escape character "\\' + original[pos] + '"', pos - 1);
          }
          chunkStart = pos;
        } else {
          pos++;
        }
      }

      fail('Unterminated string literal', start);
    }

    function readNumber(depth) {
      const start = pos;
      if (original.charCodeAt(pos) === 45) {
        pos++;
        if (pos >= len) fail('Expected digit after "-"', pos);
      }

      const first = original.charCodeAt(pos);
      if (first === 48) {
        pos++;
        if (pos < len) {
          const afterZero = original.charCodeAt(pos);
          if (afterZero >= 48 && afterZero <= 57) {
            fail('Leading zeros are not allowed in JSON numbers', start);
          }
        }
      } else if (first >= 49 && first <= 57) {
        pos++;
        while (pos < len) {
          const c = original.charCodeAt(pos);
          if (c >= 48 && c <= 57) pos++;
          else break;
        }
      } else {
        fail('Invalid number', pos);
      }

      if (pos < len && original.charCodeAt(pos) === 46) {
        pos++;
        if (pos >= len || original.charCodeAt(pos) < 48 || original.charCodeAt(pos) > 57) {
          fail('Expected digit after decimal point', pos);
        }
        while (pos < len) {
          const c = original.charCodeAt(pos);
          if (c >= 48 && c <= 57) pos++;
          else break;
        }
      }

      if (pos < len) {
        const exp = original.charCodeAt(pos);
        if (exp === 101 || exp === 69) {
          pos++;
          if (pos < len) {
            const sign = original.charCodeAt(pos);
            if (sign === 43 || sign === 45) pos++;
          }
          if (pos >= len || original.charCodeAt(pos) < 48 || original.charCodeAt(pos) > 57) {
            fail('Expected digit in exponent', pos);
          }
          while (pos < len) {
            const c = original.charCodeAt(pos);
            if (c >= 48 && c <= 57) pos++;
            else break;
          }
        }
      }

      const raw = original.slice(start, pos);
      const unsafe = isUnsafeIntegerRaw(raw);
      if (unsafe) unsafeIntegerCount++;

      nodeCount++;
      if (depth > maxDepth) maxDepth = depth;
      return {
        id: nextId++,
        type: 'number',
        raw,
        value: Number(raw),
        isUnsafeInteger: unsafe,
        start,
        end: pos,
        depth,
      };
    }

    function readLiteral(word, type, value, depth) {
      const start = pos;
      for (let i = 0; i < word.length; i++) {
        if (original.charCodeAt(pos + i) !== word.charCodeAt(i)) {
          fail('Unexpected token while parsing ' + word, start);
        }
      }
      pos += word.length;
      nodeCount++;
      if (depth > maxDepth) maxDepth = depth;
      return {
        id: nextId++,
        type,
        value,
        raw: word,
        start,
        end: pos,
        depth,
      };
    }

    function readObject(depth) {
      const start = pos;
      pos++; // '{'
      const node = {
        id: nextId++,
        type: 'object',
        entries: [],
        start,
        end: start,
        depth,
      };
      nodeCount++;
      if (depth > maxDepth) maxDepth = depth;

      skipWhitespace();
      if (pos < len && original.charCodeAt(pos) === 125) {
        pos++;
        node.end = pos;
        return node;
      }

      while (true) {
        skipWhitespace();
        if (pos >= len) {
          fail('Unterminated object, expected "}"', start);
        }
        if (original.charCodeAt(pos) !== 34) {
          fail('Expected object property name in double quotes', pos);
        }
        const keyInfo = readStringValue();
        skipWhitespace();
        if (pos >= len || original.charCodeAt(pos) !== 58) {
          fail('Expected ":" after property name', pos);
        }
        pos++; // ':'
        skipWhitespace();
        if (pos >= len) {
          fail('Expected value after ":"', pos);
        }
        const valueNode = readValue(depth + 1);
        node.entries.push({
          key: keyInfo.value,
          keyRaw: keyInfo.raw,
          keyStart: keyInfo.start,
          keyEnd: keyInfo.end,
          value: valueNode,
        });
        keyCount++;

        skipWhitespace();
        if (pos >= len) {
          fail('Unterminated object, expected "," or "}"', start);
        }
        const sep = original.charCodeAt(pos);
        if (sep === 44) {
          pos++;
          skipWhitespace();
          if (pos < len && original.charCodeAt(pos) === 125) {
            fail('Trailing comma in object is not allowed', pos);
          }
          continue;
        }
        if (sep === 125) {
          pos++;
          node.end = pos;
          return node;
        }
        fail('Expected "," or "}" in object', pos);
      }
    }

    function readArray(depth) {
      const start = pos;
      pos++; // '['
      const node = {
        id: nextId++,
        type: 'array',
        items: [],
        start,
        end: start,
        depth,
      };
      nodeCount++;
      if (depth > maxDepth) maxDepth = depth;

      skipWhitespace();
      if (pos < len && original.charCodeAt(pos) === 93) {
        pos++;
        node.end = pos;
        return node;
      }

      while (true) {
        skipWhitespace();
        if (pos >= len) {
          fail('Unterminated array, expected "]"', start);
        }
        const itemNode = readValue(depth + 1);
        node.items.push(itemNode);

        skipWhitespace();
        if (pos >= len) {
          fail('Unterminated array, expected "," or "]"', start);
        }
        const sep = original.charCodeAt(pos);
        if (sep === 44) {
          pos++;
          skipWhitespace();
          if (pos < len && original.charCodeAt(pos) === 93) {
            fail('Trailing comma in array is not allowed', pos);
          }
          continue;
        }
        if (sep === 93) {
          pos++;
          node.end = pos;
          return node;
        }
        fail('Expected "," or "]" in array', pos);
      }
    }

    function readValue(depth) {
      skipWhitespace();
      if (pos >= len) {
        fail('Unexpected end of JSON input', pos);
      }
      const ch = original.charCodeAt(pos);
      if (ch === 123) return readObject(depth);
      if (ch === 91) return readArray(depth);
      if (ch === 34) {
        const s = readStringValue();
        nodeCount++;
        if (depth > maxDepth) maxDepth = depth;
        return {
          id: nextId++,
          type: 'string',
          value: s.value,
          raw: s.raw,
          start: s.start,
          end: s.end,
          depth,
        };
      }
      if (ch === 116) return readLiteral('true', 'boolean', true, depth);
      if (ch === 102) return readLiteral('false', 'boolean', false, depth);
      if (ch === 110) return readLiteral('null', 'null', null, depth);
      if (ch === 45 || (ch >= 48 && ch <= 57)) return readNumber(depth);
      fail('Unexpected character "' + original[pos] + '"', pos);
    }

    try {
      skipWhitespace();
      if (pos >= len) {
        fail('JSON input is empty', pos);
      }
      const ast = readValue(0);
      skipWhitespace();
      if (pos < len) {
        fail('Unexpected trailing character "' + original[pos] + '"', pos);
      }
      const parseTimeMs = Math.max(0, Number((nowMs() - startTime).toFixed(2)));
      return {
        ok: true,
        ast,
        xssiPrefix,
        stats: {
          nodeCount,
          keyCount,
          maxDepth,
          unsafeIntegerCount,
          byteLength: getByteLength(original),
          parseTimeMs,
        },
      };
    } catch (err) {
      if (err && err.__jsonPrism) {
        return { ok: false, error: err.__jsonPrism };
      }
      const lc = computeLineCol(original, pos);
      return {
        ok: false,
        error: {
          message: err && err.message ? err.message : 'Failed to parse JSON',
          index: pos,
          line: lc.line,
          column: lc.column,
          snippet: buildErrorSnippet(original, lc.lineStart, lc.column),
        },
      };
    }
  }

  const Parser = { parse, isUnsafeIntegerRaw, computeLineCol };
  ns.Parser = Parser;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Parser;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
