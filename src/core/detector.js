(function (root) {
  'use strict';

  const ns = (root.JsonPrism = root.JsonPrism || {});

  const XSSI_RE = /^\)\]\}',?\r?\n/;
  const HTML_CONTENT_TYPES = new Set(['text/html', 'application/xhtml+xml']);
  const JSON_MIME_RE = /^(?:application\/(?:[a-z0-9.+-]+\+)?json|text\/json)$/i;
  const JSON_EXT_RE = /\.json(?:[?#].*)?$/i;
  const PRIMITIVE_RE = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|"(?:[^"\\]|\\.)*")$/;

  function getTagName(el) {
    return el && typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  }

  function isChromeFormatterElement(el) {
    if (!el) return false;
    if (el.classList && typeof el.classList.contains === 'function') {
      if (el.classList.contains('json-formatter-container')) return true;
    }
    if (typeof el.className === 'string') {
      return /\bjson-formatter-container\b/.test(el.className);
    }
    return false;
  }

  function isIgnorableChromeElement(el) {
    const tag = getTagName(el);
    return tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'TEMPLATE';
  }

  function isLikelyJsonText(raw, allowPrimitives) {
    if (typeof raw !== 'string') return false;
    let text = raw.replace(/^\ufeff/, '');
    if (XSSI_RE.test(text)) {
      text = text.replace(XSSI_RE, '');
    }
    const trimmed = text.trim();
    if (!trimmed) return false;
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '{' && last === '}') || (first === '[' && last === ']')) {
      return true;
    }
    if (allowPrimitives && PRIMITIVE_RE.test(trimmed)) {
      return true;
    }
    return false;
  }

  function detectJsonDocument(doc, url) {
    const empty = {
      isJson: false,
      rawText: '',
      preElement: null,
      chromeFormatterElement: null,
    };

    if (!doc || !doc.body) return empty;

    const contentType = String(doc.contentType || '').split(';')[0].trim().toLowerCase();
    if (HTML_CONTENT_TYPES.has(contentType)) {
      return empty;
    }

    const pageUrl = String(url || (doc.location && doc.location.href) || '');
    const isJsonMime = JSON_MIME_RE.test(contentType);
    const isTextPlain = contentType === 'text/plain' || contentType === '';
    const isJsonUrl = JSON_EXT_RE.test(pageUrl);
    const isFileJson = /^file:\/\//i.test(pageUrl) && isJsonUrl;

    if (!isJsonMime && !isTextPlain && !isFileJson) {
      return empty;
    }

    const children = doc.body.children || [];
    let preElement = null;
    let chromeFormatterElement = null;
    let otherCount = 0;

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (isChromeFormatterElement(child)) {
        chromeFormatterElement = child;
        continue;
      }
      if (isIgnorableChromeElement(child)) {
        continue;
      }
      if (getTagName(child) === 'PRE' && !preElement) {
        preElement = child;
        continue;
      }
      otherCount++;
    }

    if (!preElement || otherCount > 0) {
      return empty;
    }

    const rawText = typeof preElement.textContent === 'string' ? preElement.textContent : '';
    const allowPrimitives = isJsonMime || isJsonUrl;

    if (!isLikelyJsonText(rawText, allowPrimitives)) {
      return empty;
    }

    return {
      isJson: true,
      rawText,
      preElement,
      chromeFormatterElement,
    };
  }

  const Detector = {
    detectJsonDocument,
    isLikelyJsonText,
  };

  ns.Detector = Detector;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Detector;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
