"use strict";

/*
 * AlphaBook Exchange Module (exchange.js)
 * Clipboard interop, 3-way Math (LaTeX <-> MathML <-> OMML),
 * Export & Round-trip Import (.docx, .tex, .md, .html, .epub) with built-in ZIP,
 * Print / PDF settings with SVG + Canvas draw(ctx, obj),
 * 20 bilingual templates + user custom templates & snippets,
 * Undo/Redo history, and decoupled UI layer.
 *
 * Pure JS, zero external dependencies, no eval/Function, no network calls.
 */

(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AlphaExchange = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  // =========================================================================
  // 1. UTILITIES, ENCODING, PURE-JS XML PARSER
  // =========================================================================

  var DOC_VERSION = 1;
  var BLOCK_TYPES = [
    "p", "h1", "h2", "h3", "ul", "ol", "todo",
    "quote", "note", "code", "math", "table", "img", "hr", "toc"
  ];
  var BLOCK_TYPE_SET = Object.create(null);
  for (var _bi = 0; _bi < BLOCK_TYPES.length; _bi++) {
    BLOCK_TYPE_SET[BLOCK_TYPES[_bi]] = true;
  }

  var _uidCounter = 0;
  function uid(prefix) {
    _uidCounter += 1;
    return (prefix || "id") + "_" + _uidCounter.toString(36) + "_" + Math.floor(Math.random() * 1e6).toString(36);
  }

  function deepClone(obj) {
    if (obj === null || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) {
      var arr = new Array(obj.length);
      for (var i = 0; i < obj.length; i++) arr[i] = deepClone(obj[i]);
      return arr;
    }
    var out = {};
    var keys = Object.keys(obj);
    for (var k = 0; k < keys.length; k++) {
      out[keys[k]] = deepClone(obj[keys[k]]);
    }
    return out;
  }

  function hasCJK(str) {
    if (!str) return false;
    return /[\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(str);
  }

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  var XML_ENTITIES = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00A0",
    copy: "\u00A9", reg: "\u00AE", mdash: "\u2014", ndash: "\u2013",
    hellip: "\u2026", times: "\u00D7", divide: "\u00F7", plusmn: "\u00B1",
    le: "\u2264", ge: "\u2265", ne: "\u2260", infin: "\u221E",
    sum: "\u2211", prod: "\u220F", int: "\u222B", radic: "\u221A",
    alpha: "\u03B1", beta: "\u03B2", gamma: "\u03B3", delta: "\u03B4",
    epsilon: "\u03B5", theta: "\u03B8", lambda: "\u03BB", mu: "\u03BC",
    pi: "\u03C0", sigma: "\u03C3", phi: "\u03C6", omega: "\u03C9",
    Delta: "\u0394", Sigma: "\u03A3", Omega: "\u03A9", rarr: "\u2192",
    larr: "\u2190", rArr: "\u21D2", hArr: "\u21D4", bull: "\u2022"
  };

  function unescapeXml(str) {
    if (!str) return "";
    return String(str).replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, function (m, code) {
      if (code[0] === "#") {
        var cp = code[1] === "x" || code[1] === "X"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
        if (!isNaN(cp) && cp >= 0 && cp <= 0x10FFFF) {
          return String.fromCodePoint(cp);
        }
        return m;
      }
      return Object.prototype.hasOwnProperty.call(XML_ENTITIES, code) ? XML_ENTITIES[code] : m;
    });
  }

  function utf8Encode(str) {
    str = String(str == null ? "" : str);
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
        var c2 = str.charCodeAt(i + 1);
        if (c2 >= 0xDC00 && c2 <= 0xDFFF) {
          c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
          i++;
        }
      }
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
      } else if (c < 0x10000) {
        out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
      } else {
        out.push(
          0xF0 | (c >> 18),
          0x80 | ((c >> 12) & 0x3F),
          0x80 | ((c >> 6) & 0x3F),
          0x80 | (c & 0x3F)
        );
      }
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes || 0);
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    }
    var out = "";
    var i = 0;
    while (i < bytes.length) {
      var b = bytes[i++];
      if (b < 0x80) {
        out += String.fromCharCode(b);
      } else if ((b & 0xE0) === 0xC0 && i < bytes.length) {
        var b2 = bytes[i++];
        out += String.fromCharCode(((b & 0x1F) << 6) | (b2 & 0x3F));
      } else if ((b & 0xF0) === 0xE0 && i + 1 < bytes.length) {
        var c2 = bytes[i++];
        var c3 = bytes[i++];
        out += String.fromCharCode(((b & 0x0F) << 12) | ((c2 & 0x3F) << 6) | (c3 & 0x3F));
      } else if ((b & 0xF8) === 0xF0 && i + 2 < bytes.length) {
        var d2 = bytes[i++];
        var d3 = bytes[i++];
        var d4 = bytes[i++];
        var cp = ((b & 0x07) << 18) | ((d2 & 0x3F) << 12) | ((d3 & 0x3F) << 6) | (d4 & 0x3F);
        out += String.fromCodePoint(cp);
      }
    }
    return out;
  }

  var B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var B64_LOOKUP = new Uint8Array(256);
  for (var _b64i = 0; _b64i < B64_CHARS.length; _b64i++) {
    B64_LOOKUP[B64_CHARS.charCodeAt(_b64i)] = _b64i;
  }

  function bytesToBase64(bytes) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes || 0);
    var out = "";
    var len = bytes.length;
    for (var i = 0; i < len; i += 3) {
      var a = bytes[i];
      var b = i + 1 < len ? bytes[i + 1] : 0;
      var c = i + 2 < len ? bytes[i + 2] : 0;
      var n = (a << 16) | (b << 8) | c;
      out += B64_CHARS[(n >> 18) & 63];
      out += B64_CHARS[(n >> 12) & 63];
      out += i + 1 < len ? B64_CHARS[(n >> 6) & 63] : "=";
      out += i + 2 < len ? B64_CHARS[n & 63] : "=";
    }
    return out;
  }

  function base64ToBytes(str) {
    var clean = String(str || "").replace(/[^A-Za-z0-9+/=]/g, "");
    var len = clean.length;
    if (!len) return new Uint8Array(0);
    var pad = 0;
    if (clean[len - 1] === "=") pad++;
    if (len > 1 && clean[len - 2] === "=") pad++;
    var outLen = ((len * 3) >> 2) - pad;
    var out = new Uint8Array(Math.max(0, outLen));
    var p = 0;
    for (var i = 0; i < len; i += 4) {
      var n = (B64_LOOKUP[clean.charCodeAt(i)] << 18) |
        (B64_LOOKUP[clean.charCodeAt(i + 1)] << 12) |
        (B64_LOOKUP[clean.charCodeAt(i + 2)] << 6) |
        B64_LOOKUP[clean.charCodeAt(i + 3)];
      if (p < outLen) out[p++] = (n >> 16) & 255;
      if (p < outLen) out[p++] = (n >> 8) & 255;
      if (p < outLen) out[p++] = n & 255;
    }
    return out;
  }

  // Lightweight Pure-JS XML/HTML parser (works identically in Node and Browser)
  var VOID_HTML_TAGS = {
    area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1,
    input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1
  };

  function parseXml(input, opts) {
    opts = opts || {};
    var htmlMode = !!opts.html;
    var str = String(input || "");
    var root = { tag: "#root", attrs: {}, children: [] };
    var stack = [root];
    var pos = 0;
    var len = str.length;

    while (pos < len) {
      var lt = str.indexOf("<", pos);
      if (lt === -1) {
        var tail = str.slice(pos);
        if (tail) stack[stack.length - 1].children.push({ text: unescapeXml(tail) });
        break;
      }
      if (lt > pos) {
        var txt = str.slice(pos, lt);
        if (txt) stack[stack.length - 1].children.push({ text: unescapeXml(txt) });
      }
      // Comments / conditional comments
      if (str.slice(lt, lt + 4) === "<!--") {
        var endC = str.indexOf("-->", lt + 4);
        if (endC === -1) break;
        var commentBody = str.slice(lt + 4, endC);
        stack[stack.length - 1].children.push({ comment: commentBody });
        pos = endC + 3;
        continue;
      }
      // CDATA
      if (str.slice(lt, lt + 9) === "<![CDATA[") {
        var endCd = str.indexOf("]]>", lt + 9);
        if (endCd === -1) break;
        stack[stack.length - 1].children.push({ text: str.slice(lt + 9, endCd) });
        pos = endCd + 3;
        continue;
      }
      // Processing instruction or DOCTYPE
      if (str[lt + 1] === "?" || str[lt + 1] === "!") {
        var endPi = str.indexOf(">", lt + 2);
        if (endPi === -1) break;
        pos = endPi + 1;
        continue;
      }
      // Closing tag
      if (str[lt + 1] === "/") {
        var endClose = str.indexOf(">", lt + 2);
        if (endClose === -1) break;
        var closeName = str.slice(lt + 2, endClose).trim();
        var cmpClose = htmlMode ? closeName.toLowerCase() : closeName;
        for (var si = stack.length - 1; si > 0; si--) {
          var stName = htmlMode ? stack[si].tag.toLowerCase() : stack[si].tag;
          if (stName === cmpClose) {
            stack.length = si;
            break;
          }
        }
        pos = endClose + 1;
        continue;
      }
      // Opening tag
      var i = lt + 1;
      while (i < len && !/[\s/>]/.test(str[i])) i++;
      var tagName = str.slice(lt + 1, i);
      if (!tagName) {
        pos = lt + 1;
        continue;
      }
      var attrs = {};
      var selfClose = false;
      while (i < len) {
        while (i < len && /\s/.test(str[i])) i++;
        if (i >= len) break;
        if (str[i] === "/" && str[i + 1] === ">") {
          selfClose = true;
          i += 2;
          break;
        }
        if (str[i] === ">") {
          i += 1;
          break;
        }
        var aStart = i;
        while (i < len && !/[\s=/>]/.test(str[i])) i++;
        var aName = str.slice(aStart, i);
        while (i < len && /\s/.test(str[i])) i++;
        var aVal = "";
        if (str[i] === "=") {
          i++;
          while (i < len && /\s/.test(str[i])) i++;
          if (str[i] === '"' || str[i] === "'") {
            var q = str[i++];
            var vStart = i;
            while (i < len && str[i] !== q) i++;
            aVal = unescapeXml(str.slice(vStart, i));
            if (i < len) i++;
          } else {
            var vStart2 = i;
            while (i < len && !/[\s/>]/.test(str[i])) i++;
            aVal = unescapeXml(str.slice(vStart2, i));
          }
        } else {
          aVal = "true";
        }
        if (aName) attrs[htmlMode ? aName.toLowerCase() : aName] = aVal;
      }
      var normTag = htmlMode ? tagName.toLowerCase() : tagName;
      var node = { tag: normTag, attrs: attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (htmlMode && (normTag === "script" || normTag === "style")) {
        var closeSeq = "</" + normTag;
        var rawEnd = str.toLowerCase().indexOf(closeSeq, i);
        if (rawEnd !== -1) {
          var rawGt = str.indexOf(">", rawEnd);
          node.children.push({ text: str.slice(i, rawEnd) });
          pos = rawGt === -1 ? len : rawGt + 1;
          continue;
        }
      }
      if (!selfClose && !(htmlMode && VOID_HTML_TAGS[normTag])) {
        stack.push(node);
      }
      pos = i;
    }
    return root;
  }

  function xmlLocalName(tag) {
    if (!tag) return "";
    var idx = tag.indexOf(":");
    return idx === -1 ? tag : tag.slice(idx + 1);
  }

  function xmlText(node) {
    if (!node) return "";
    if (typeof node.text === "string") return node.text;
    if (!node.children) return "";
    var out = "";
    for (var i = 0; i < node.children.length; i++) {
      out += xmlText(node.children[i]);
    }
    return out;
  }

  function xmlElements(node) {
    var out = [];
    if (!node || !node.children) return out;
    for (var i = 0; i < node.children.length; i++) {
      if (node.children[i].tag) out.push(node.children[i]);
    }
    return out;
  }

  function xmlFindFirst(node, localName) {
    if (!node || !node.children) return null;
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.tag) {
        if (xmlLocalName(c.tag) === localName) return c;
        var sub = xmlFindFirst(c, localName);
        if (sub) return sub;
      }
    }
    return null;
  }

  function xmlFindAll(node, localName, out) {
    out = out || [];
    if (!node || !node.children) return out;
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.tag) {
        if (xmlLocalName(c.tag) === localName) out.push(c);
        xmlFindAll(c, localName, out);
      }
    }
    return out;
  }

  function xmlAttr(node, localName) {
    if (!node || !node.attrs) return undefined;
    if (Object.prototype.hasOwnProperty.call(node.attrs, localName)) return node.attrs[localName];
    var keys = Object.keys(node.attrs);
    for (var i = 0; i < keys.length; i++) {
      if (xmlLocalName(keys[i]) === localName) return node.attrs[keys[i]];
    }
    return undefined;
  }

  // =========================================================================
  // 2. DOCUMENT SCHEMA & SANITIZATION (RESILIENT TO BROKEN/LEGACY JSON)
  // =========================================================================

  function normalizeRun(raw) {
    if (typeof raw === "string") return { s: raw };
    if (!raw || typeof raw !== "object") return { s: "" };
    var out = { s: typeof raw.s === "string" ? raw.s : (typeof raw.text === "string" ? raw.text : "") };
    if (raw.b) out.b = true;
    if (raw.i) out.i = true;
    if (raw.u) out.u = true;
    if (raw.x) out.x = true;
    if (raw.k) out.k = true;
    if (raw.h) out.h = typeof raw.h === "string" ? raw.h : true;
    if (typeof raw.c === "string" && raw.c) out.c = raw.c;
    if (typeof raw.a === "string" && raw.a) out.a = raw.a;
    if (typeof raw.n === "string" && raw.n) out.n = raw.n;
    if (typeof raw.m === "string" && raw.m) out.m = raw.m;
    return out;
  }

  function normalizeRuns(raw) {
    if (typeof raw === "string") return [{ s: raw }];
    if (!Array.isArray(raw)) return [{ s: "" }];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      out.push(normalizeRun(raw[i]));
    }
    return out.length ? out : [{ s: "" }];
  }

  function normalizeTableCell(cell) {
    if (typeof cell === "string") return { r: [{ s: cell }] };
    if (Array.isArray(cell)) return { r: normalizeRuns(cell) };
    if (cell && typeof cell === "object") {
      if (Array.isArray(cell.r)) return { r: normalizeRuns(cell.r) };
      if (typeof cell.s === "string") return { r: [{ s: cell.s }] };
    }
    return { r: [{ s: "" }] };
  }

  function normalizeBlock(raw, idx) {
    if (typeof raw === "string") {
      return { id: uid("b"), t: "p", r: [{ s: raw }] };
    }
    if (!raw || typeof raw !== "object") {
      return { id: uid("b"), t: "p", r: [{ s: "" }] };
    }
    var t = typeof raw.t === "string" ? raw.t.toLowerCase() : "p";
    if (!BLOCK_TYPE_SET[t]) t = "p";
    var id = typeof raw.id === "string" && raw.id ? raw.id : "b_" + (idx + 1);
    var block = { id: id, t: t, r: normalizeRuns(raw.r != null ? raw.r : raw.text) };

    if (t === "ul" || t === "ol") {
      if (typeof raw.level === "number" && raw.level >= 0 && raw.level <= 6) {
        block.level = Math.floor(raw.level);
      }
    } else if (t === "todo") {
      block.checked = !!raw.checked;
    } else if (t === "note") {
      if (typeof raw.kind === "string" && raw.kind) block.kind = raw.kind;
      if (typeof raw.title === "string" && raw.title) block.title = raw.title;
    } else if (t === "code") {
      block.lang = typeof raw.lang === "string" ? raw.lang : "";
      if (typeof raw.code === "string") {
        block.r = [{ s: raw.code }];
      }
    } else if (t === "math") {
      var tex = typeof raw.tex === "string" ? raw.tex : "";
      if (!tex && block.r.length) {
        tex = block.r[0].m || block.r[0].s || "";
      }
      block.tex = tex;
      block.r = [{ s: "", m: tex }];
    } else if (t === "table") {
      var rows = [];
      if (Array.isArray(raw.rows)) {
        for (var ri = 0; ri < raw.rows.length; ri++) {
          var row = raw.rows[ri];
          if (Array.isArray(row)) {
            rows.push(row.map(normalizeTableCell));
          }
        }
      }
      if (!rows.length) rows.push([{ r: [{ s: "" }] }]);
      block.rows = rows;
      block.headerRow = raw.headerRow !== false;
    } else if (t === "img") {
      block.src = typeof raw.src === "string" ? raw.src : "";
      block.alt = typeof raw.alt === "string" ? raw.alt : "";
      if (typeof raw.w === "number" && raw.w > 0) block.w = raw.w;
      if (typeof raw.h === "number" && raw.h > 0) block.h = raw.h;
      if (typeof raw.caption === "string" && raw.caption) block.caption = raw.caption;
    } else if (t === "toc") {
      block.maxDepth = (typeof raw.maxDepth === "number" && raw.maxDepth >= 1 && raw.maxDepth <= 3)
        ? Math.floor(raw.maxDepth) : 3;
      if (typeof raw.title === "string") block.title = raw.title;
    } else if (t === "hr") {
      block.r = [];
    }
    return block;
  }

  function normalizeDoc(input) {
    var obj = input;
    if (typeof input === "string") {
      try {
        obj = JSON.parse(input);
      } catch (_e) {
        return { v: DOC_VERSION, blocks: [{ id: uid("b"), t: "p", r: [{ s: input }] }] };
      }
    }
    if (!obj || typeof obj !== "object") {
      return { v: DOC_VERSION, blocks: [] };
    }
    var rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : (Array.isArray(obj) ? obj : []);
    var blocks = [];
    for (var i = 0; i < rawBlocks.length; i++) {
      blocks.push(normalizeBlock(rawBlocks[i], i));
    }
    var out = { v: DOC_VERSION, blocks: blocks };
    if (typeof obj.title === "string" && obj.title) out.title = obj.title;
    if (typeof obj.lang === "string" && obj.lang) out.lang = obj.lang;
    return out;
  }

  function runsToPlainText(runs) {
    if (!Array.isArray(runs)) return "";
    var s = "";
    for (var i = 0; i < runs.length; i++) {
      var r = runs[i];
      if (!r) continue;
      if (r.m) s += r.m;
      else if (r.s) s += r.s;
    }
    return s;
  }

  function extractToc(doc, maxDepth) {
    doc = normalizeDoc(doc);
    var limit = maxDepth || 3;
    var items = [];
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t === "h1" || b.t === "h2" || b.t === "h3") {
        var level = parseInt(b.t[1], 10);
        if (level <= limit) {
          items.push({
            id: b.id,
            level: level,
            text: runsToPlainText(b.r).trim()
          });
        }
      }
    }
    return items;
  }

  function docTitle(doc) {
    doc = normalizeDoc(doc);
    if (doc.title) return doc.title;
    for (var i = 0; i < doc.blocks.length; i++) {
      if (doc.blocks[i].t === "h1") {
        var t = runsToPlainText(doc.blocks[i].r).trim();
        if (t) return t;
      }
    }
    return "Untitled";
  }

  function docToPlainText(doc) {
    doc = normalizeDoc(doc);
    var lines = [];
    var olIdx = 0;
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t !== "ol") olIdx = 0;
      if (b.t === "hr") {
        lines.push("---");
      } else if (b.t === "ul") {
        lines.push("- " + runsToPlainText(b.r));
      } else if (b.t === "ol") {
        olIdx += 1;
        lines.push(olIdx + ". " + runsToPlainText(b.r));
      } else if (b.t === "todo") {
        lines.push((b.checked ? "[x] " : "[ ] ") + runsToPlainText(b.r));
      } else if (b.t === "math") {
        lines.push(b.tex || runsToPlainText(b.r));
      } else if (b.t === "table") {
        var rows = b.rows || [];
        for (var ri = 0; ri < rows.length; ri++) {
          lines.push(rows[ri].map(function (c) { return runsToPlainText(c.r); }).join("\t"));
        }
      } else if (b.t === "img") {
        lines.push("[Image: " + (b.alt || b.caption || "") + "]");
      } else if (b.t === "toc") {
        var toc = extractToc(doc, b.maxDepth);
        for (var ti = 0; ti < toc.length; ti++) {
          lines.push("  ".repeat(toc[ti].level - 1) + toc[ti].text);
        }
      } else {
        lines.push(runsToPlainText(b.r));
      }
    }
    return lines.join("\n");
  }

  // =========================================================================
  // 3. SELF-WRITTEN ZIP ENGINE (CRC32, STORE WRITER, STORE + INFLATE READER)
  // =========================================================================

  var CRC32_TABLE = (function () {
    var tbl = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function writeU16(buf, off, val) {
    buf[off] = val & 0xFF;
    buf[off + 1] = (val >>> 8) & 0xFF;
  }

  function writeU32(buf, off, val) {
    buf[off] = val & 0xFF;
    buf[off + 1] = (val >>> 8) & 0xFF;
    buf[off + 2] = (val >>> 16) & 0xFF;
    buf[off + 3] = (val >>> 24) & 0xFF;
  }

  function readU16(buf, off) {
    return buf[off] | (buf[off + 1] << 8);
  }

  function readU32(buf, off) {
    return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0;
  }

  function ZipWriter() {
    this.entries = [];
  }

  ZipWriter.prototype.addFile = function (name, data) {
    var nameBytes = utf8Encode(String(name).replace(/^\/+/, ""));
    var content = (data instanceof Uint8Array) ? data : utf8Encode(String(data == null ? "" : data));
    this.entries.push({
      nameBytes: nameBytes,
      data: content,
      crc: crc32(content)
    });
    return this;
  };

  ZipWriter.prototype.build = function () {
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    for (var i = 0; i < this.entries.length; i++) {
      var e = this.entries[i];
      var nLen = e.nameBytes.length;
      var dLen = e.data.length;

      var lh = new Uint8Array(30 + nLen);
      writeU32(lh, 0, 0x04034B50);
      writeU16(lh, 4, 20);
      writeU16(lh, 6, 0x0800); // UTF-8
      writeU16(lh, 8, 0);      // Store
      writeU16(lh, 10, 0);
      writeU16(lh, 12, 0x0021);
      writeU32(lh, 14, e.crc);
      writeU32(lh, 18, dLen);
      writeU32(lh, 22, dLen);
      writeU16(lh, 26, nLen);
      writeU16(lh, 28, 0);
      lh.set(e.nameBytes, 30);

      localParts.push(lh, e.data);

      var ch = new Uint8Array(46 + nLen);
      writeU32(ch, 0, 0x02014B50);
      writeU16(ch, 4, 20);
      writeU16(ch, 6, 20);
      writeU16(ch, 8, 0x0800);
      writeU16(ch, 10, 0);
      writeU16(ch, 12, 0);
      writeU16(ch, 14, 0x0021);
      writeU32(ch, 16, e.crc);
      writeU32(ch, 20, dLen);
      writeU32(ch, 24, dLen);
      writeU16(ch, 28, nLen);
      writeU16(ch, 30, 0);
      writeU16(ch, 32, 0);
      writeU16(ch, 34, 0);
      writeU16(ch, 36, 0);
      writeU32(ch, 38, 0);
      writeU32(ch, 42, offset);
      ch.set(e.nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dLen;
    }

    var cdSize = 0;
    for (var ci = 0; ci < centralParts.length; ci++) cdSize += centralParts[ci].length;

    var eocd = new Uint8Array(22);
    writeU32(eocd, 0, 0x06054B50);
    writeU16(eocd, 4, 0);
    writeU16(eocd, 6, 0);
    writeU16(eocd, 8, this.entries.length);
    writeU16(eocd, 10, this.entries.length);
    writeU32(eocd, 12, cdSize);
    writeU32(eocd, 16, offset);
    writeU16(eocd, 20, 0);

    var total = offset + cdSize + 22;
    var out = new Uint8Array(total);
    var pos = 0;
    for (var li = 0; li < localParts.length; li++) {
      out.set(localParts[li], pos);
      pos += localParts[li].length;
    }
    for (var cj = 0; cj < centralParts.length; cj++) {
      out.set(centralParts[cj], pos);
      pos += centralParts[cj].length;
    }
    out.set(eocd, pos);
    return out;
  };

  // Pure-JS RFC 1951 raw inflate so ZipReader can also open Word/Calibre deflated archives
  function inflateRaw(src) {
    var bitPos = 0;
    var out = [];

    function readBits(n) {
      var val = 0;
      for (var i = 0; i < n; i++) {
        var byteIdx = bitPos >>> 3;
        var bitIdx = bitPos & 7;
        if (byteIdx < src.length) {
          val |= ((src[byteIdx] >>> bitIdx) & 1) << i;
        }
        bitPos++;
      }
      return val;
    }

    function buildTree(lengths) {
      var maxBits = 0;
      var blCount = new Int32Array(16);
      for (var i = 0; i < lengths.length; i++) {
        var l = lengths[i];
        if (l > 0) {
          blCount[l]++;
          if (l > maxBits) maxBits = l;
        }
      }
      var nextCode = new Int32Array(16);
      var code = 0;
      for (var bits = 1; bits <= maxBits; bits++) {
        code = (code + blCount[bits - 1]) << 1;
        nextCode[bits] = code;
      }
      var map = Object.create(null);
      for (var sym = 0; sym < lengths.length; sym++) {
        var len = lengths[sym];
        if (len > 0) {
          var c = nextCode[len]++;
          map[(len << 16) | c] = sym;
        }
      }
      return { map: map, maxBits: maxBits };
    }

    function decodeSym(tree) {
      var code = 0;
      for (var len = 1; len <= tree.maxBits; len++) {
        code = (code << 1) | readBits(1);
        var sym = tree.map[(len << 16) | code];
        if (sym !== undefined) return sym;
      }
      throw new Error("Invalid Huffman code");
    }

    var FIXED_LIT = (function () {
      var a = new Uint8Array(288);
      var i;
      for (i = 0; i <= 143; i++) a[i] = 8;
      for (i = 144; i <= 255; i++) a[i] = 9;
      for (i = 256; i <= 279; i++) a[i] = 7;
      for (i = 280; i <= 287; i++) a[i] = 8;
      return buildTree(a);
    })();

    var FIXED_DIST = (function () {
      var a = new Uint8Array(32);
      for (var i = 0; i < 32; i++) a[i] = 5;
      return buildTree(a);
    })();

    var LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    var LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    var DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    var DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    var CL_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

    var bfinal = 0;
    while (!bfinal) {
      bfinal = readBits(1);
      var btype = readBits(2);
      if (btype === 0) {
        bitPos = (bitPos + 7) & ~7;
        var p = bitPos >>> 3;
        var blen = readU16(src, p);
        p += 4;
        for (var k = 0; k < blen && p + k < src.length; k++) out.push(src[p + k]);
        bitPos = (p + blen) << 3;
      } else if (btype === 1 || btype === 2) {
        var litTree = FIXED_LIT;
        var distTree = FIXED_DIST;
        if (btype === 2) {
          var hlit = readBits(5) + 257;
          var hdist = readBits(5) + 1;
          var hclen = readBits(4) + 4;
          var clLens = new Uint8Array(19);
          for (var ci = 0; ci < hclen; ci++) clLens[CL_ORDER[ci]] = readBits(3);
          var clTree = buildTree(clLens);
          var lens = new Uint8Array(hlit + hdist);
          var idx = 0;
          while (idx < lens.length) {
            var s = decodeSym(clTree);
            if (s < 16) {
              lens[idx++] = s;
            } else {
              var rep = 0;
              var val = 0;
              if (s === 16) { rep = readBits(2) + 3; val = idx > 0 ? lens[idx - 1] : 0; }
              else if (s === 17) { rep = readBits(3) + 3; val = 0; }
              else { rep = readBits(7) + 11; val = 0; }
              for (var r = 0; r < rep && idx < lens.length; r++) lens[idx++] = val;
            }
          }
          litTree = buildTree(lens.subarray(0, hlit));
          distTree = buildTree(lens.subarray(hlit));
        }
        while (true) {
          var sym = decodeSym(litTree);
          if (sym < 256) {
            out.push(sym);
          } else if (sym === 256) {
            break;
          } else {
            var lIdx = sym - 257;
            var length = LEN_BASE[lIdx] + readBits(LEN_EXTRA[lIdx]);
            var dSym = decodeSym(distTree);
            var dist = DIST_BASE[dSym] + readBits(DIST_EXTRA[dSym]);
            for (var m = 0; m < length; m++) {
              out.push(out[out.length - dist]);
            }
          }
        }
      } else {
        throw new Error("Invalid deflate block");
      }
    }
    return new Uint8Array(out);
  }

  function readZip(bytes) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes || 0);
    var files = Object.create(null);
    if (bytes.length < 22) return files;

    // Locate End of Central Directory
    var eocdPos = -1;
    var minPos = Math.max(0, bytes.length - 65557);
    for (var i = bytes.length - 22; i >= minPos; i--) {
      if (readU32(bytes, i) === 0x06054B50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos === -1) return files;

    var count = readU16(bytes, eocdPos + 10);
    var cdOffset = readU32(bytes, eocdPos + 16);
    var pos = cdOffset;

    for (var e = 0; e < count && pos + 46 <= bytes.length; e++) {
      if (readU32(bytes, pos) !== 0x02014B50) break;
      var method = readU16(bytes, pos + 10);
      var expectedCrc = readU32(bytes, pos + 16);
      var compSize = readU32(bytes, pos + 20);
      var nameLen = readU16(bytes, pos + 28);
      var extraLen = readU16(bytes, pos + 30);
      var commentLen = readU16(bytes, pos + 32);
      var localOffset = readU32(bytes, pos + 42);
      var name = utf8Decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + commentLen;

      if (localOffset + 30 <= bytes.length && readU32(bytes, localOffset) === 0x04034B50) {
        var lNameLen = readU16(bytes, localOffset + 26);
        var lExtraLen = readU16(bytes, localOffset + 28);
        var dataStart = localOffset + 30 + lNameLen + lExtraLen;
        var raw = bytes.subarray(dataStart, dataStart + compSize);
        var data;
        if (method === 0) {
          data = new Uint8Array(raw);
        } else if (method === 8) {
          data = inflateRaw(raw);
        } else {
          continue;
        }
        if (expectedCrc === 0 || crc32(data) === expectedCrc) {
          files[name] = data;
        }
      }
    }
    return files;
  }

  // =========================================================================
  // 4. MATH ENGINE: LaTeX <-> MathML <-> OMML THREE-WAY CONVERSION
  // =========================================================================

  var GREEK_TO_UNI = {
    alpha: "\u03B1", beta: "\u03B2", gamma: "\u03B3", delta: "\u03B4",
    epsilon: "\u03B5", varepsilon: "\u03B5", zeta: "\u03B6", eta: "\u03B7",
    theta: "\u03B8", vartheta: "\u03D1", iota: "\u03B9", kappa: "\u03BA",
    lambda: "\u03BB", mu: "\u03BC", nu: "\u03BD", xi: "\u03BE",
    pi: "\u03C0", rho: "\u03C1", sigma: "\u03C3", tau: "\u03C4",
    upsilon: "\u03C5", phi: "\u03C6", varphi: "\u03D5", chi: "\u03C7",
    psi: "\u03C8", omega: "\u03C9",
    Gamma: "\u0393", Delta: "\u0394", Theta: "\u0398", Lambda: "\u039B",
    Xi: "\u039E", Pi: "\u03A0", Sigma: "\u03A3", Upsilon: "\u03A5",
    Phi: "\u03A6", Psi: "\u03A8", Omega: "\u03A9"
  };

  var SYM_TO_UNI = {
    pm: "\u00B1", mp: "\u2213", times: "\u00D7", div: "\u00F7", cdot: "\u22C5",
    leq: "\u2264", le: "\u2264", geq: "\u2265", ge: "\u2265", neq: "\u2260", ne: "\u2260",
    approx: "\u2248", equiv: "\u2261", sim: "\u223C", propto: "\u221D",
    infty: "\u221E", partial: "\u2202", nabla: "\u2207",
    forall: "\u2200", exists: "\u2203", in: "\u2208", notin: "\u2209",
    subset: "\u2282", subseteq: "\u2286", supset: "\u2283", supseteq: "\u2287",
    cup: "\u222A", cap: "\u2229", emptyset: "\u2205",
    to: "\u2192", rightarrow: "\u2192", leftarrow: "\u2190",
    Rightarrow: "\u21D2", Leftarrow: "\u21D0", Leftrightarrow: "\u21D4", iff: "\u21D4",
    ldots: "\u2026", cdots: "\u22EF", vdots: "\u22EE", ddots: "\u22F1",
    angle: "\u2220", perp: "\u22A5", parallel: "\u2225", deg: "\u00B0",
    prime: "\u2032", star: "\u22C6", circ: "\u2218", bullet: "\u2022",
    neg: "\u00AC", land: "\u2227", lor: "\u2228", therefore: "\u2234"
  };

  var UNI_TO_LATEX = Object.create(null);
  (function () {
    var k;
    for (k in GREEK_TO_UNI) {
      if (!UNI_TO_LATEX[GREEK_TO_UNI[k]]) UNI_TO_LATEX[GREEK_TO_UNI[k]] = "\\" + k;
    }
    for (k in SYM_TO_UNI) {
      if (!UNI_TO_LATEX[SYM_TO_UNI[k]]) UNI_TO_LATEX[SYM_TO_UNI[k]] = "\\" + k;
    }
    UNI_TO_LATEX["\u2212"] = "-";
  })();

  var BIGOPS = {
    sum: "\u2211", prod: "\u220F", coprod: "\u2210",
    int: "\u222B", iint: "\u222C", iiint: "\u222D", oint: "\u222E",
    bigcup: "\u22C3", bigcap: "\u22C2", bigoplus: "\u2A01", bigotimes: "\u2A02",
    lim: "lim"
  };

  var UNI_TO_BIGOP = Object.create(null);
  for (var _bo in BIGOPS) UNI_TO_BIGOP[BIGOPS[_bo]] = _bo;

  var ACCENTS = {
    hat: "\u0302", widehat: "\u0302",
    bar: "\u0304", overline: "\u00AF",
    underline: "_",
    vec: "\u20D7",
    tilde: "\u0303", widetilde: "\u0303",
    dot: "\u0307", ddot: "\u0308",
    acute: "\u0301", grave: "\u0300", check: "\u030C"
  };

  var ACCENT_DISPLAY_CHAR = {
    hat: "^", widehat: "^",
    bar: "\u00AF", overline: "\u00AF",
    underline: "_",
    vec: "\u2192",
    tilde: "~", widetilde: "~",
    dot: "\u02D9", ddot: "\u00A8",
    acute: "\u00B4", grave: "`", check: "\u02C7"
  };

  var CHAR_TO_ACCENT = {
    "\u0302": "hat", "^": "hat", "\u02C6": "hat",
    "\u0304": "bar", "\u00AF": "overline",
    "_": "underline",
    "\u20D7": "vec", "\u2192": "vec",
    "\u0303": "tilde", "~": "tilde",
    "\u0307": "dot", "\u02D9": "dot",
    "\u0308": "ddot", "\u00A8": "ddot",
    "\u0301": "acute", "\u0300": "grave", "\u030C": "check"
  };

  var MATH_FUNCS = {
    sin: 1, cos: 1, tan: 1, cot: 1, sec: 1, csc: 1,
    arcsin: 1, arccos: 1, arctan: 1, sinh: 1, cosh: 1, tanh: 1,
    log: 1, ln: 1, exp: 1, det: 1, gcd: 1, max: 1, min: 1,
    sup: 1, inf: 1, arg: 1, dim: 1, ker: 1, Pr: 1, mod: 1
  };

  var DELIM_TO_UNI = {
    "(": "(", ")": ")", "[": "[", "]": "]",
    "{": "{", "}": "}", "\\{": "{", "\\}": "}",
    "|": "|", "\\|": "\u2016", "\\vert": "|", "\\Vert": "\u2016",
    "\\lfloor": "\u230A", "\\rfloor": "\u230B",
    "\\lceil": "\u2308", "\\rceil": "\u2309",
    "\\langle": "\u27E8", "\\rangle": "\u27E9",
    ".": ""
  };

  var UNI_TO_DELIM = {
    "(": "(", ")": ")", "[": "[", "]": "]",
    "{": "\\{", "}": "\\}",
    "|": "|", "\u2016": "\\|",
    "\u230A": "\\lfloor", "\u230B": "\\rfloor",
    "\u2308": "\\lceil", "\u2309": "\\rceil",
    "\u27E8": "\\langle", "\u27E9": "\\rangle",
    "": "."
  };

  var MATRIX_DELIMS = {
    matrix: ["", ""],
    smallmatrix: ["", ""],
    pmatrix: ["(", ")"],
    bmatrix: ["[", "]"],
    Bmatrix: ["{", "}"],
    vmatrix: ["|", "|"],
    Vmatrix: ["\u2016", "\u2016"]
  };

  function tokenizeLatex(src) {
    var tokens = [];
    var s = String(src || "");
    var i = 0;
    var len = s.length;
    while (i < len) {
      var ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (ch === "\\") {
        if (i + 1 < len && /[a-zA-Z]/.test(s[i + 1])) {
          var j = i + 1;
          while (j < len && /[a-zA-Z]/.test(s[j])) j++;
          tokens.push({ t: "cmd", v: s.slice(i + 1, j) });
          i = j;
        } else if (i + 1 < len) {
          tokens.push({ t: "cmd", v: s[i + 1] });
          i += 2;
        } else {
          i++;
        }
        continue;
      }
      if (ch === "{" || ch === "}" || ch === "^" || ch === "_" || ch === "&") {
        tokens.push({ t: ch, v: ch });
        i++;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        var nEnd = i + 1;
        while (nEnd < len && /[0-9.]/.test(s[nEnd])) nEnd++;
        tokens.push({ t: "num", v: s.slice(i, nEnd) });
        i = nEnd;
        continue;
      }
      if (/[a-zA-Z]/.test(ch)) {
        tokens.push({ t: "id", v: ch });
        i++;
        continue;
      }
      tokens.push({ t: "op", v: ch });
      i++;
    }
    return tokens;
  }

  function latexToAst(src) {
    var tokens = tokenizeLatex(src);
    var pos = 0;

    function peek(off) { return tokens[pos + (off || 0)]; }
    function next() { return tokens[pos++]; }

    function parseGroupOrAtom() {
      var tk = peek();
      if (!tk) return { k: "seq", items: [] };
      if (tk.t === "{") {
        next();
        var items = parseSeq(["}"]);
        if (peek() && peek().t === "}") next();
        return items.length === 1 ? items[0] : { k: "seq", items: items };
      }
      return parseAtom();
    }

    function readRawBraceText() {
      if (!peek() || peek().t !== "{") return "";
      next();
      var depth = 1;
      var out = [];
      while (pos < tokens.length && depth > 0) {
        var tk = next();
        if (tk.t === "{") { depth++; out.push("{"); }
        else if (tk.t === "}") { depth--; if (depth > 0) out.push("}"); }
        else if (tk.t === "cmd") out.push(tk.v === " " ? " " : "\\" + tk.v);
        else out.push(tk.v);
      }
      return out.join(" ").replace(/\s+/g, " ").trim();
    }

    function readDelim() {
      var tk = next();
      if (!tk) return "";
      if (tk.t === "cmd") return "\\" + tk.v;
      return tk.v;
    }

    function parseMatrixBody(envName) {
      var rows = [[]];
      while (pos < tokens.length) {
        var tk = peek();
        if (tk.t === "cmd" && tk.v === "end") {
          next();
          readRawBraceText();
          break;
        }
        if (tk.t === "&") {
          next();
          rows[rows.length - 1].push(null);
          continue;
        }
        if (tk.t === "cmd" && tk.v === "\\") {
          next();
          rows.push([]);
          continue;
        }
        var cellItems = parseSeq(["&", "\\\\", "end"]);
        var cellNode = cellItems.length === 1 ? cellItems[0] : { k: "seq", items: cellItems };
        var curRow = rows[rows.length - 1];
        if (curRow.length && curRow[curRow.length - 1] === null) {
          curRow[curRow.length - 1] = cellNode;
        } else {
          curRow.push(cellNode);
        }
      }
      // Clean empty trailing row
      if (rows.length > 1 && rows[rows.length - 1].length === 0) rows.pop();
      for (var r = 0; r < rows.length; r++) {
        for (var c = 0; c < rows[r].length; c++) {
          if (!rows[r][c]) rows[r][c] = { k: "seq", items: [] };
        }
      }
      if (envName === "cases") {
        return { k: "cases", rows: rows };
      }
      return { k: "matrix", env: envName, rows: rows };
    }

    function parseAtom() {
      var tk = next();
      if (!tk) return { k: "seq", items: [] };
      if (tk.t === "num") return { k: "num", v: tk.v };
      if (tk.t === "id") return { k: "id", v: tk.v };
      if (tk.t === "op") return { k: "op", v: tk.v };
      if (tk.t === "{") {
        var items = parseSeq(["}"]);
        if (peek() && peek().t === "}") next();
        return { k: "seq", items: items };
      }
      if (tk.t === "cmd") {
        var cmd = tk.v;
        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          var num = parseGroupOrAtom();
          var den = parseGroupOrAtom();
          return { k: "frac", num: num, den: den };
        }
        if (cmd === "binom" || cmd === "dbinom") {
          var top = parseGroupOrAtom();
          var bot = parseGroupOrAtom();
          return { k: "delim", open: "(", close: ")", body: { k: "frac", num: top, den: bot, bar: false } };
        }
        if (cmd === "sqrt") {
          var deg = null;
          if (peek() && peek().t === "op" && peek().v === "[") {
            next();
            var dItems = parseSeq(["]"]);
            if (peek() && peek().t === "op" && peek().v === "]") next();
            deg = dItems.length === 1 ? dItems[0] : { k: "seq", items: dItems };
          }
          var rad = parseGroupOrAtom();
          return { k: "sqrt", deg: deg, body: rad };
        }
        if (cmd === "left") {
          var openRaw = readDelim();
          var open = Object.prototype.hasOwnProperty.call(DELIM_TO_UNI, openRaw) ? DELIM_TO_UNI[openRaw] : openRaw;
          var bodyItems = parseSeq(["right"]);
          var close = "";
          if (peek() && peek().t === "cmd" && peek().v === "right") {
            next();
            var closeRaw = readDelim();
            close = Object.prototype.hasOwnProperty.call(DELIM_TO_UNI, closeRaw) ? DELIM_TO_UNI[closeRaw] : closeRaw;
          }
          return {
            k: "delim",
            open: open,
            close: close,
            body: bodyItems.length === 1 ? bodyItems[0] : { k: "seq", items: bodyItems }
          };
        }
        if (cmd === "begin") {
          var env = readRawBraceText();
          if (env === "array" && peek() && peek().t === "{") {
            readRawBraceText(); // skip column spec
          }
          return parseMatrixBody(env || "matrix");
        }
        if (Object.prototype.hasOwnProperty.call(ACCENTS, cmd)) {
          var target = parseGroupOrAtom();
          return { k: "accent", name: cmd, body: target };
        }
        if (Object.prototype.hasOwnProperty.call(BIGOPS, cmd)) {
          return { k: "bigop", name: cmd, op: BIGOPS[cmd], sub: null, sup: null };
        }
        if (MATH_FUNCS[cmd]) {
          return { k: "func", name: cmd };
        }
        if (cmd === "text" || cmd === "textrm" || cmd === "mathrm" || cmd === "textbf" || cmd === "mathbf" || cmd === "mathbb" || cmd === "mathcal") {
          var content = readRawBraceText();
          return { k: "text", style: cmd, v: content };
        }
        if (Object.prototype.hasOwnProperty.call(GREEK_TO_UNI, cmd)) {
          return { k: "id", v: GREEK_TO_UNI[cmd] };
        }
        if (Object.prototype.hasOwnProperty.call(SYM_TO_UNI, cmd)) {
          return { k: "op", v: SYM_TO_UNI[cmd] };
        }
        if (cmd === "{" || cmd === "}" || cmd === "|" || cmd === " ") {
          return { k: "op", v: cmd === "|" ? "\u2016" : cmd };
        }
        if (cmd === "," || cmd === ";" || cmd === ":" || cmd === "quad" || cmd === "qquad") {
          return { k: "space", size: cmd };
        }
        if (cmd === "limits" || cmd === "nolimits" || cmd === "displaystyle") {
          return { k: "space", size: "" };
        }
        return { k: "id", v: cmd };
      }
      return { k: "op", v: tk.v };
    }

    function parseScripted() {
      var base = parseAtom();
      var sub = null;
      var sup = null;
      while (peek() && (peek().t === "_" || peek().t === "^")) {
        var op = next().t;
        var arg = parseGroupOrAtom();
        if (op === "_") sub = arg;
        else sup = arg;
      }
      if (base.k === "bigop") {
        base.sub = sub;
        base.sup = sup;
        return base;
      }
      if (sub && sup) return { k: "subsup", base: base, sub: sub, sup: sup };
      if (sub) return { k: "sub", base: base, sub: sub };
      if (sup) return { k: "sup", base: base, sup: sup };
      return base;
    }

    function parseSeq(stopTokens) {
      var items = [];
      var stopSet = Object.create(null);
      for (var s = 0; s < (stopTokens || []).length; s++) stopSet[stopTokens[s]] = true;

      while (pos < tokens.length) {
        var tk = peek();
        if (stopSet["}"] && tk.t === "}") break;
        if (stopSet["]"] && tk.t === "op" && tk.v === "]") break;
        if (stopSet["&"] && tk.t === "&") break;
        if (stopSet["\\\\"] && tk.t === "cmd" && tk.v === "\\") break;
        if (stopSet["end"] && tk.t === "cmd" && tk.v === "end") break;
        if (stopSet["right"] && tk.t === "cmd" && tk.v === "right") break;
        var node = parseScripted();
        if (node && !(node.k === "space" && node.size === "")) {
          items.push(node);
        }
      }
      return items;
    }

    var all = parseSeq([]);
    return { k: "seq", items: all };
  }

  function astToLatex(node) {
    if (!node) return "";
    switch (node.k) {
      case "seq":
        return (node.items || []).map(astToLatex).join(" ").replace(/\s+/g, " ").trim();
      case "num":
        return node.v;
      case "id":
        return UNI_TO_LATEX[node.v] || node.v;
      case "op":
        return UNI_TO_LATEX[node.v] || node.v;
      case "space":
        return node.size ? "\\" + node.size : "";
      case "text":
        return "\\" + (node.style || "text") + "{" + (node.v || "") + "}";
      case "frac":
        if (node.bar === false) {
          return "\\binom{" + astToLatex(node.num) + "}{" + astToLatex(node.den) + "}";
        }
        return "\\frac{" + astToLatex(node.num) + "}{" + astToLatex(node.den) + "}";
      case "sqrt":
        if (node.deg) return "\\sqrt[" + astToLatex(node.deg) + "]{" + astToLatex(node.body) + "}";
        return "\\sqrt{" + astToLatex(node.body) + "}";
      case "sub":
        return wrapBase(node.base) + "_{" + astToLatex(node.sub) + "}";
      case "sup":
        return wrapBase(node.base) + "^{" + astToLatex(node.sup) + "}";
      case "subsup":
        return wrapBase(node.base) + "_{" + astToLatex(node.sub) + "}^{" + astToLatex(node.sup) + "}";
      case "bigop": {
        var res = "\\" + (node.name || UNI_TO_BIGOP[node.op] || "sum");
        if (node.sub) res += "_{" + astToLatex(node.sub) + "}";
        if (node.sup) res += "^{" + astToLatex(node.sup) + "}";
        return res;
      }
      case "func":
        return "\\" + node.name;
      case "accent":
        return "\\" + node.name + "{" + astToLatex(node.body) + "}";
      case "delim": {
        if (node.body && node.body.k === "frac" && node.body.bar === false && node.open === "(" && node.close === ")") {
          return "\\binom{" + astToLatex(node.body.num) + "}{" + astToLatex(node.body.den) + "}";
        }
        var o = Object.prototype.hasOwnProperty.call(UNI_TO_DELIM, node.open) ? UNI_TO_DELIM[node.open] : (node.open || ".");
        var c = Object.prototype.hasOwnProperty.call(UNI_TO_DELIM, node.close) ? UNI_TO_DELIM[node.close] : (node.close || ".");
        return "\\left" + o + " " + astToLatex(node.body) + " \\right" + c;
      }
      case "matrix": {
        var env = node.env || "pmatrix";
        var body = (node.rows || []).map(function (row) {
          return row.map(astToLatex).join(" & ");
        }).join(" \\\\ ");
        return "\\begin{" + env + "} " + body + " \\end{" + env + "}";
      }
      case "cases": {
        var cbody = (node.rows || []).map(function (row) {
          return row.map(astToLatex).join(" & ");
        }).join(" \\\\ ");
        return "\\begin{cases} " + cbody + " \\end{cases}";
      }
      default:
        return "";
    }
  }

  function wrapBase(node) {
    if (!node) return "";
    if (node.k === "seq" && node.items && node.items.length > 1) {
      return "{" + astToLatex(node) + "}";
    }
    return astToLatex(node);
  }

  function astNodeToMathML(node) {
    if (!node) return "<mrow/>";
    switch (node.k) {
      case "seq": {
        var items = node.items || [];
        if (items.length === 0) return "<mrow/>";
        if (items.length === 1) return astNodeToMathML(items[0]);
        return "<mrow>" + items.map(astNodeToMathML).join("") + "</mrow>";
      }
      case "num":
        return "<mn>" + escapeXml(node.v) + "</mn>";
      case "id":
        return "<mi>" + escapeXml(node.v) + "</mi>";
      case "op":
        return "<mo>" + escapeXml(node.v) + "</mo>";
      case "space":
        return "<mspace width=\"0.25em\"/>";
      case "text":
        return "<mtext>" + escapeXml(node.v) + "</mtext>";
      case "frac":
        if (node.bar === false) {
          return "<mfrac linethickness=\"0\">" + astNodeToMathML(node.num) + astNodeToMathML(node.den) + "</mfrac>";
        }
        return "<mfrac>" + astNodeToMathML(node.num) + astNodeToMathML(node.den) + "</mfrac>";
      case "sqrt":
        if (node.deg) {
          return "<mroot>" + astNodeToMathML(node.body) + astNodeToMathML(node.deg) + "</mroot>";
        }
        return "<msqrt>" + astNodeToMathML(node.body) + "</msqrt>";
      case "sub":
        return "<msub>" + astNodeToMathML(node.base) + astNodeToMathML(node.sub) + "</msub>";
      case "sup":
        return "<msup>" + astNodeToMathML(node.base) + astNodeToMathML(node.sup) + "</msup>";
      case "subsup":
        return "<msubsup>" + astNodeToMathML(node.base) + astNodeToMathML(node.sub) + astNodeToMathML(node.sup) + "</msubsup>";
      case "bigop": {
        var opXml = node.name === "lim"
          ? "<mo>lim</mo>"
          : "<mo largeop=\"true\" movablelimits=\"true\">" + escapeXml(node.op || BIGOPS[node.name] || "\u2211") + "</mo>";
        var isIntegral = node.name === "int" || node.name === "iint" || node.name === "iiint" || node.name === "oint";
        if (node.sub && node.sup) {
          var tag = isIntegral ? "msubsup" : "munderover";
          return "<" + tag + ">" + opXml + astNodeToMathML(node.sub) + astNodeToMathML(node.sup) + "</" + tag + ">";
        }
        if (node.sub) {
          var tagSub = isIntegral ? "msub" : "munder";
          return "<" + tagSub + ">" + opXml + astNodeToMathML(node.sub) + "</" + tagSub + ">";
        }
        if (node.sup) {
          var tagSup = isIntegral ? "msup" : "mover";
          return "<" + tagSup + ">" + opXml + astNodeToMathML(node.sup) + "</" + tagSup + ">";
        }
        return opXml;
      }
      case "func":
        return "<mi mathvariant=\"normal\">" + escapeXml(node.name) + "</mi>";
      case "accent": {
        var ch = ACCENT_DISPLAY_CHAR[node.name] || "^";
        if (node.name === "underline") {
          return "<munder accentunder=\"true\">" + astNodeToMathML(node.body) + "<mo>_</mo></munder>";
        }
        return "<mover accent=\"true\">" + astNodeToMathML(node.body) + "<mo>" + escapeXml(ch) + "</mo></mover>";
      }
      case "delim": {
        var parts = [];
        if (node.open) parts.push("<mo stretchy=\"true\">" + escapeXml(node.open) + "</mo>");
        parts.push(astNodeToMathML(node.body));
        if (node.close) parts.push("<mo stretchy=\"true\">" + escapeXml(node.close) + "</mo>");
        return "<mrow>" + parts.join("") + "</mrow>";
      }
      case "matrix": {
        var pair = MATRIX_DELIMS[node.env] || ["(", ")"];
        var mtable = "<mtable>" + (node.rows || []).map(function (row) {
          return "<mtr>" + row.map(function (cell) {
            return "<mtd>" + astNodeToMathML(cell) + "</mtd>";
          }).join("") + "</mtr>";
        }).join("") + "</mtable>";
        if (pair[0] || pair[1]) {
          return "<mrow>" +
            (pair[0] ? "<mo stretchy=\"true\">" + escapeXml(pair[0]) + "</mo>" : "") +
            mtable +
            (pair[1] ? "<mo stretchy=\"true\">" + escapeXml(pair[1]) + "</mo>" : "") +
            "</mrow>";
        }
        return mtable;
      }
      case "cases": {
        var ctable = "<mtable columnalign=\"left left\">" + (node.rows || []).map(function (row) {
          return "<mtr>" + row.map(function (cell) {
            return "<mtd>" + astNodeToMathML(cell) + "</mtd>";
          }).join("") + "</mtr>";
        }).join("") + "</mtable>";
        return "<mrow><mo stretchy=\"true\">{</mo>" + ctable + "</mrow>";
      }
      default:
        return "<mrow/>";
    }
  }

  function astToMathML(ast, opts) {
    opts = opts || {};
    var disp = opts.display ? ' display="block"' : "";
    return '<math xmlns="http://www.w3.org/1998/Math/MathML"' + disp + ">" + astNodeToMathML(ast) + "</math>";
  }

  function mathmlNodeToAst(el) {
    if (!el) return { k: "seq", items: [] };
    if (typeof el.text === "string") {
      var t = el.text.trim();
      return t ? { k: "id", v: t } : null;
    }
    var tag = xmlLocalName(el.tag).toLowerCase();
    var kids = xmlElements(el);

    if (tag === "math" || tag === "semantics") {
      if (tag === "semantics" && kids.length) return mathmlNodeToAst(kids[0]);
      var seq = [];
      for (var i = 0; i < kids.length; i++) {
        var c = mathmlNodeToAst(kids[i]);
        if (c) seq.push(c);
      }
      return seq.length === 1 ? seq[0] : { k: "seq", items: seq };
    }
    if (tag === "mn") return { k: "num", v: xmlText(el).trim() };
    if (tag === "mtext") return { k: "text", style: "text", v: xmlText(el).trim() };
    if (tag === "mspace") return { k: "space", size: "," };
    if (tag === "mi") {
      var v = xmlText(el).trim();
      if (MATH_FUNCS[v]) return { k: "func", name: v };
      return { k: "id", v: v };
    }
    if (tag === "mo") {
      var ov = xmlText(el).trim();
      if (UNI_TO_BIGOP[ov]) return { k: "bigop", name: UNI_TO_BIGOP[ov], op: ov, sub: null, sup: null };
      return { k: "op", v: ov };
    }
    if (tag === "mfrac") {
      var bar = xmlAttr(el, "linethickness") !== "0";
      return {
        k: "frac",
        num: mathmlNodeToAst(kids[0]),
        den: mathmlNodeToAst(kids[1]),
        bar: bar
      };
    }
    if (tag === "msqrt") {
      var body = kids.length === 1 ? mathmlNodeToAst(kids[0]) : { k: "seq", items: kids.map(mathmlNodeToAst) };
      return { k: "sqrt", deg: null, body: body };
    }
    if (tag === "mroot") {
      return { k: "sqrt", body: mathmlNodeToAst(kids[0]), deg: mathmlNodeToAst(kids[1]) };
    }
    if (tag === "msub" || tag === "munder") {
      var b1 = mathmlNodeToAst(kids[0]);
      var s1 = mathmlNodeToAst(kids[1]);
      if (tag === "munder" && xmlAttr(el, "accentunder") === "true") {
        return { k: "accent", name: "underline", body: b1 };
      }
      if (b1 && b1.k === "bigop") { b1.sub = s1; return b1; }
      return { k: "sub", base: b1, sub: s1 };
    }
    if (tag === "msup" || tag === "mover") {
      var b2 = mathmlNodeToAst(kids[0]);
      var s2 = mathmlNodeToAst(kids[1]);
      if (tag === "mover") {
        var accTxt = xmlText(kids[1]).trim();
        if (CHAR_TO_ACCENT[accTxt]) {
          return { k: "accent", name: CHAR_TO_ACCENT[accTxt], body: b2 };
        }
      }
      if (b2 && b2.k === "bigop") { b2.sup = s2; return b2; }
      return { k: "sup", base: b2, sup: s2 };
    }
    if (tag === "msubsup" || tag === "munderover") {
      var b3 = mathmlNodeToAst(kids[0]);
      var sub3 = mathmlNodeToAst(kids[1]);
      var sup3 = mathmlNodeToAst(kids[2]);
      if (b3 && b3.k === "bigop") { b3.sub = sub3; b3.sup = sup3; return b3; }
      return { k: "subsup", base: b3, sub: sub3, sup: sup3 };
    }
    if (tag === "mtable") {
      var rows = [];
      for (var ri = 0; ri < kids.length; ri++) {
        if (xmlLocalName(kids[ri].tag).toLowerCase() === "mtr") {
          var tds = xmlElements(kids[ri]);
          rows.push(tds.map(function (td) {
            var tdKids = xmlElements(td);
            if (!tdKids.length) return { k: "seq", items: [] };
            return tdKids.length === 1 ? mathmlNodeToAst(tdKids[0]) : { k: "seq", items: tdKids.map(mathmlNodeToAst) };
          }));
        }
      }
      return { k: "matrix", env: "matrix", rows: rows };
    }
    if (tag === "mfenced") {
      var openF = xmlAttr(el, "open");
      var closeF = xmlAttr(el, "close");
      return {
        k: "delim",
        open: openF !== undefined ? openF : "(",
        close: closeF !== undefined ? closeF : ")",
        body: kids.length === 1 ? mathmlNodeToAst(kids[0]) : { k: "seq", items: kids.map(mathmlNodeToAst) }
      };
    }
    if (tag === "mrow" || tag === "mstyle" || tag === "mpadded") {
      // Detect fenced matrix or cases: <mrow><mo stretchy="true">{</mo><mtable>...</mtable></mrow>
      if (kids.length === 2 && xmlLocalName(kids[0].tag) === "mo" && xmlLocalName(kids[1].tag) === "mtable") {
        var opCh = xmlText(kids[0]).trim();
        var mt = mathmlNodeToAst(kids[1]);
        if (opCh === "{") return { k: "cases", rows: mt.rows };
      }
      if (kids.length === 3 && xmlLocalName(kids[0].tag) === "mo" && xmlLocalName(kids[2].tag) === "mo" && xmlLocalName(kids[1].tag) === "mtable") {
        var o1 = xmlText(kids[0]).trim();
        var c1 = xmlText(kids[2]).trim();
        var mt2 = mathmlNodeToAst(kids[1]);
        var envName = "pmatrix";
        if (o1 === "[" && c1 === "]") envName = "bmatrix";
        else if (o1 === "{" && c1 === "}") envName = "Bmatrix";
        else if (o1 === "|" && c1 === "|") envName = "vmatrix";
        else if (o1 === "\u2016" && c1 === "\u2016") envName = "Vmatrix";
        return { k: "matrix", env: envName, rows: mt2.rows };
      }
      // Detect stretchy delimiter pair
      if (kids.length >= 2 && xmlLocalName(kids[0].tag) === "mo" && xmlAttr(kids[0], "stretchy") === "true") {
        var firstOp = xmlText(kids[0]).trim();
        var lastEl = kids[kids.length - 1];
        if (xmlLocalName(lastEl.tag) === "mo" && xmlAttr(lastEl, "stretchy") === "true") {
          var lastOp = xmlText(lastEl).trim();
          var mid = kids.slice(1, kids.length - 1).map(mathmlNodeToAst);
          return {
            k: "delim",
            open: firstOp,
            close: lastOp,
            body: mid.length === 1 ? mid[0] : { k: "seq", items: mid }
          };
        }
      }
      var list = [];
      for (var j = 0; j < kids.length; j++) {
        var item = mathmlNodeToAst(kids[j]);
        if (item) list.push(item);
      }
      return list.length === 1 ? list[0] : { k: "seq", items: list };
    }
    return { k: "seq", items: kids.map(mathmlNodeToAst).filter(Boolean) };
  }

  function mathmlToAst(mml) {
    var doc = parseXml(mml);
    var mathEl = xmlFindFirst(doc, "math") || xmlElements(doc)[0];
    if (!mathEl) return { k: "seq", items: [] };
    var ast = mathmlNodeToAst(mathEl);
    return ast.k === "seq" ? ast : { k: "seq", items: [ast] };
  }

  // AST -> OMML (Word Office Math Markup Language)
  function ommlRun(text, isNormal) {
    var rPr = isNormal ? "<m:rPr><m:nor/></m:rPr>" : "";
    return "<m:r>" + rPr + "<m:t>" + escapeXml(text) + "</m:t></m:r>";
  }

  function astNodeToOMML(node) {
    if (!node) return "";
    switch (node.k) {
      case "seq":
        return (node.items || []).map(astNodeToOMML).join("");
      case "num":
        return ommlRun(node.v, false);
      case "id":
        return ommlRun(node.v, false);
      case "op":
        return ommlRun(node.v, false);
      case "space":
        return ommlRun(" ", true);
      case "text":
        return ommlRun(node.v, true);
      case "frac": {
        var fPr = node.bar === false ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : "";
        return "<m:f>" + fPr + "<m:num>" + astNodeToOMML(node.num) + "</m:num><m:den>" + astNodeToOMML(node.den) + "</m:den></m:f>";
      }
      case "sqrt": {
        if (node.deg) {
          return "<m:rad><m:deg>" + astNodeToOMML(node.deg) + "</m:deg><m:e>" + astNodeToOMML(node.body) + "</m:e></m:rad>";
        }
        return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>' + astNodeToOMML(node.body) + "</m:e></m:rad>";
      }
      case "sub":
        return "<m:sSub><m:e>" + astNodeToOMML(node.base) + "</m:e><m:sub>" + astNodeToOMML(node.sub) + "</m:sub></m:sSub>";
      case "sup":
        return "<m:sSup><m:e>" + astNodeToOMML(node.base) + "</m:e><m:sup>" + astNodeToOMML(node.sup) + "</m:sup></m:sSup>";
      case "subsup":
        return "<m:sSubSup><m:e>" + astNodeToOMML(node.base) + "</m:e><m:sub>" + astNodeToOMML(node.sub) + "</m:sub><m:sup>" + astNodeToOMML(node.sup) + "</m:sup></m:sSubSup>";
      case "bigop": {
        if (node.name === "lim") {
          var limCore = ommlRun("lim", true);
          if (node.sub) return "<m:limLow><m:e>" + limCore + "</m:e><m:lim>" + astNodeToOMML(node.sub) + "</m:lim></m:limLow>";
          return limCore;
        }
        var chr = node.op || BIGOPS[node.name] || "\u2211";
        var subHide = node.sub ? "" : '<m:subHide m:val="1"/>';
        var supHide = node.sup ? "" : '<m:supHide m:val="1"/>';
        return '<m:nary><m:naryPr><m:chr m:val="' + escapeXml(chr) + '"/>' + subHide + supHide + "</m:naryPr>" +
          "<m:sub>" + (node.sub ? astNodeToOMML(node.sub) : "") + "</m:sub>" +
          "<m:sup>" + (node.sup ? astNodeToOMML(node.sup) : "") + "</m:sup>" +
          "<m:e/></m:nary>";
      }
      case "func":
        return "<m:func><m:fName>" + ommlRun(node.name, true) + "</m:fName><m:e/></m:func>";
      case "accent": {
        if (node.name === "overline") {
          return '<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>' + astNodeToOMML(node.body) + "</m:e></m:bar>";
        }
        if (node.name === "underline") {
          return '<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr><m:e>' + astNodeToOMML(node.body) + "</m:e></m:bar>";
        }
        var aChr = ACCENTS[node.name] || "\u0302";
        return '<m:acc><m:accPr><m:chr m:val="' + escapeXml(aChr) + '"/></m:accPr><m:e>' + astNodeToOMML(node.body) + "</m:e></m:acc>";
      }
      case "delim": {
        var bChr = node.open || "";
        var eChr = node.close || "";
        return '<m:d><m:dPr><m:begChr m:val="' + escapeXml(bChr) + '"/><m:endChr m:val="' + escapeXml(eChr) + '"/></m:dPr><m:e>' +
          astNodeToOMML(node.body) + "</m:e></m:d>";
      }
      case "matrix": {
        var pair = MATRIX_DELIMS[node.env] || ["(", ")"];
        var mXml = "<m:m>" + (node.rows || []).map(function (row) {
          return "<m:mr>" + row.map(function (cell) {
            return "<m:e>" + astNodeToOMML(cell) + "</m:e>";
          }).join("") + "</m:mr>";
        }).join("") + "</m:m>";
        if (pair[0] || pair[1]) {
          return '<m:d><m:dPr><m:begChr m:val="' + escapeXml(pair[0]) + '"/><m:endChr m:val="' + escapeXml(pair[1]) + '"/></m:dPr><m:e>' + mXml + "</m:e></m:d>";
        }
        return mXml;
      }
      case "cases": {
        var cmXml = "<m:m>" + (node.rows || []).map(function (row) {
          return "<m:mr>" + row.map(function (cell) {
            return "<m:e>" + astNodeToOMML(cell) + "</m:e>";
          }).join("") + "</m:mr>";
        }).join("") + "</m:m>";
        return '<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr><m:e>' + cmXml + "</m:e></m:d>";
      }
      default:
        return "";
    }
  }

  function astToOMML(ast, opts) {
    opts = opts || {};
    var ns = opts.omitNamespace ? "" : ' xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
    var inner = "<m:oMath" + ns + ">" + astNodeToOMML(ast) + "</m:oMath>";
    if (opts.display) {
      return "<m:oMathPara" + ns + ">" + inner + "</m:oMathPara>";
    }
    return inner;
  }

  function ommlChild(el, localName) {
    var kids = xmlElements(el);
    for (var i = 0; i < kids.length; i++) {
      if (xmlLocalName(kids[i].tag) === localName) return kids[i];
    }
    return null;
  }

  function ommlChildrenToAst(el) {
    if (!el) return { k: "seq", items: [] };
    var kids = xmlElements(el);
    var items = [];
    for (var i = 0; i < kids.length; i++) {
      var n = ommlNodeToAst(kids[i]);
      if (n) {
        if (n.k === "seq" && n.items) {
          for (var j = 0; j < n.items.length; j++) items.push(n.items[j]);
        } else {
          items.push(n);
        }
      }
    }
    return items.length === 1 ? items[0] : { k: "seq", items: items };
  }

  function ommlNodeToAst(el) {
    if (!el || !el.tag) return null;
    var name = xmlLocalName(el.tag);
    if (name === "oMathPara" || name === "oMath" || name === "e") {
      return ommlChildrenToAst(el);
    }
    if (name === "r") {
      var tEl = ommlChild(el, "t");
      var txt = tEl ? xmlText(tEl) : xmlText(el);
      var rPr = ommlChild(el, "rPr");
      var isNor = !!(rPr && ommlChild(rPr, "nor"));
      if (isNor) {
        if (MATH_FUNCS[txt.trim()]) return { k: "func", name: txt.trim() };
        if (txt.trim() === "lim") return { k: "bigop", name: "lim", op: "lim", sub: null, sup: null };
        if (txt === " ") return { k: "space", size: "," };
        return { k: "text", style: "text", v: txt };
      }
      if (/^[0-9]+(\.[0-9]+)?$/.test(txt)) return { k: "num", v: txt };
      if (txt.length === 1 && /[a-zA-Z]/.test(txt)) return { k: "id", v: txt };
      if (UNI_TO_LATEX[txt]) return { k: "op", v: txt };
      // Split multi-char math run into tokens
      if (txt.length > 1) return latexToAst(txt);
      return { k: "op", v: txt };
    }
    if (name === "f") {
      var fPr = ommlChild(el, "fPr");
      var typeEl = fPr ? ommlChild(fPr, "type") : null;
      var bar = !(typeEl && xmlAttr(typeEl, "val") === "noBar");
      return {
        k: "frac",
        num: ommlChildrenToAst(ommlChild(el, "num")),
        den: ommlChildrenToAst(ommlChild(el, "den")),
        bar: bar
      };
    }
    if (name === "rad") {
      var degEl = ommlChild(el, "deg");
      var degKids = degEl ? xmlElements(degEl) : [];
      return {
        k: "sqrt",
        deg: degKids.length ? ommlChildrenToAst(degEl) : null,
        body: ommlChildrenToAst(ommlChild(el, "e"))
      };
    }
    if (name === "sSub") {
      return { k: "sub", base: ommlChildrenToAst(ommlChild(el, "e")), sub: ommlChildrenToAst(ommlChild(el, "sub")) };
    }
    if (name === "sSup") {
      return { k: "sup", base: ommlChildrenToAst(ommlChild(el, "e")), sup: ommlChildrenToAst(ommlChild(el, "sup")) };
    }
    if (name === "sSubSup") {
      return {
        k: "subsup",
        base: ommlChildrenToAst(ommlChild(el, "e")),
        sub: ommlChildrenToAst(ommlChild(el, "sub")),
        sup: ommlChildrenToAst(ommlChild(el, "sup"))
      };
    }
    if (name === "nary") {
      var nPr = ommlChild(el, "naryPr");
      var chrEl = nPr ? ommlChild(nPr, "chr") : null;
      var chr = (chrEl && xmlAttr(chrEl, "val")) || "\u222B";
      var subEl = ommlChild(el, "sub");
      var supEl = ommlChild(el, "sup");
      var eEl = ommlChild(el, "e");
      var opNode = {
        k: "bigop",
        name: UNI_TO_BIGOP[chr] || "sum",
        op: chr,
        sub: subEl && xmlElements(subEl).length ? ommlChildrenToAst(subEl) : null,
        sup: supEl && xmlElements(supEl).length ? ommlChildrenToAst(supEl) : null
      };
      if (eEl && xmlElements(eEl).length) {
        return { k: "seq", items: [opNode, ommlChildrenToAst(eEl)] };
      }
      return opNode;
    }
    if (name === "limLow") {
      var baseL = ommlChildrenToAst(ommlChild(el, "e"));
      var limL = ommlChildrenToAst(ommlChild(el, "lim"));
      if (baseL.k === "bigop") { baseL.sub = limL; return baseL; }
      return { k: "sub", base: baseL, sub: limL };
    }
    if (name === "limUpp") {
      var baseU = ommlChildrenToAst(ommlChild(el, "e"));
      var limU = ommlChildrenToAst(ommlChild(el, "lim"));
      if (baseU.k === "bigop") { baseU.sup = limU; return baseU; }
      return { k: "sup", base: baseU, sup: limU };
    }
    if (name === "func") {
      var fn = xmlText(ommlChild(el, "fName")).trim();
      var argEl = ommlChild(el, "e");
      var fnNode = { k: "func", name: fn || "f" };
      if (argEl && xmlElements(argEl).length) {
        return { k: "seq", items: [fnNode, ommlChildrenToAst(argEl)] };
      }
      return fnNode;
    }
    if (name === "acc") {
      var aPr = ommlChild(el, "accPr");
      var acEl = aPr ? ommlChild(aPr, "chr") : null;
      var aChr = (acEl && xmlAttr(acEl, "val")) || "\u0302";
      return { k: "accent", name: CHAR_TO_ACCENT[aChr] || "hat", body: ommlChildrenToAst(ommlChild(el, "e")) };
    }
    if (name === "bar") {
      var bPr = ommlChild(el, "barPr");
      var posEl = bPr ? ommlChild(bPr, "pos") : null;
      var posVal = posEl ? xmlAttr(posEl, "val") : "top";
      return { k: "accent", name: posVal === "bot" ? "underline" : "overline", body: ommlChildrenToAst(ommlChild(el, "e")) };
    }
    if (name === "m") {
      var rows = [];
      var mKids = xmlElements(el);
      for (var ri = 0; ri < mKids.length; ri++) {
        if (xmlLocalName(mKids[ri].tag) === "mr") {
          var cells = xmlElements(mKids[ri]).filter(function (x) { return xmlLocalName(x.tag) === "e"; });
          rows.push(cells.map(ommlChildrenToAst));
        }
      }
      return { k: "matrix", env: "matrix", rows: rows };
    }
    if (name === "d") {
      var dPr = ommlChild(el, "dPr");
      var begEl = dPr ? ommlChild(dPr, "begChr") : null;
      var endEl = dPr ? ommlChild(dPr, "endChr") : null;
      var open = begEl ? xmlAttr(begEl, "val") : "(";
      var close = endEl ? xmlAttr(endEl, "val") : ")";
      var body = ommlChildrenToAst(ommlChild(el, "e"));
      if (body && body.k === "matrix") {
        if (open === "{" && !close) return { k: "cases", rows: body.rows };
        var env = "pmatrix";
        if (open === "[" && close === "]") env = "bmatrix";
        else if (open === "{" && close === "}") env = "Bmatrix";
        else if (open === "|" && close === "|") env = "vmatrix";
        else if (open === "\u2016" && close === "\u2016") env = "Vmatrix";
        return { k: "matrix", env: env, rows: body.rows };
      }
      return { k: "delim", open: open || "", close: close || "", body: body };
    }
    return null;
  }

  function ommlToAst(omml) {
    var doc = parseXml(omml);
    var root = xmlFindFirst(doc, "oMath") || xmlFindFirst(doc, "oMathPara") || xmlElements(doc)[0];
    if (!root) return { k: "seq", items: [] };
    var ast = ommlNodeToAst(root);
    return ast && ast.k === "seq" ? ast : { k: "seq", items: ast ? [ast] : [] };
  }

  var math = {
    latexToAst: latexToAst,
    astToLatex: astToLatex,
    astToMathML: astToMathML,
    mathmlToAst: mathmlToAst,
    astToOMML: astToOMML,
    ommlToAst: ommlToAst,
    latexToMathML: function (tex, opts) { return astToMathML(latexToAst(tex), opts); },
    mathmlToLatex: function (mml) { return astToLatex(mathmlToAst(mml)); },
    latexToOMML: function (tex, opts) { return astToOMML(latexToAst(tex), opts); },
    ommlToLatex: function (omml) { return astToLatex(ommlToAst(omml)); },
    mathmlToOMML: function (mml, opts) { return astToOMML(mathmlToAst(mml), opts); },
    ommlToMathML: function (omml, opts) { return astToMathML(ommlToAst(omml), opts); }
  };

  // =========================================================================
  // 5. FORMATS: MARKDOWN, HTML, LATEX, DOCX, EPUB + ROUND-TRIP IMPORTERS
  // =========================================================================

  // --- Markdown ---
  function runsToMarkdown(runs) {
    if (!Array.isArray(runs)) return "";
    return runs.map(function (r) {
      if (!r) return "";
      if (r.m) return "$" + r.m + "$";
      var t = r.s || "";
      if (!t) return "";
      if (r.k) t = "`" + t + "`";
      if (r.b && r.i) t = "***" + t + "***";
      else if (r.b) t = "**" + t + "**";
      else if (r.i) t = "*" + t + "*";
      if (r.x) t = "~~" + t + "~~";
      if (r.u) t = "<u>" + t + "</u>";
      if (r.a) t = "[" + t + "](" + r.a + ")";
      return t;
    }).join("");
  }

  function exportMarkdown(doc) {
    doc = normalizeDoc(doc);
    var out = [];
    var olIdx = 0;
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t !== "ol") olIdx = 0;
      if (b.t === "h1") out.push("# " + runsToMarkdown(b.r));
      else if (b.t === "h2") out.push("## " + runsToMarkdown(b.r));
      else if (b.t === "h3") out.push("### " + runsToMarkdown(b.r));
      else if (b.t === "p") out.push(runsToMarkdown(b.r));
      else if (b.t === "ul") out.push("  ".repeat(b.level || 0) + "- " + runsToMarkdown(b.r));
      else if (b.t === "ol") {
        olIdx += 1;
        out.push("  ".repeat(b.level || 0) + olIdx + ". " + runsToMarkdown(b.r));
      } else if (b.t === "todo") out.push("- [" + (b.checked ? "x" : " ") + "] " + runsToMarkdown(b.r));
      else if (b.t === "quote") out.push("> " + runsToMarkdown(b.r));
      else if (b.t === "note") out.push("> [!" + (b.kind || "NOTE").toUpperCase() + "]\n> " + runsToMarkdown(b.r));
      else if (b.t === "code") out.push("```" + (b.lang || "") + "\n" + runsToPlainText(b.r) + "\n```");
      else if (b.t === "math") out.push("$$\n" + (b.tex || runsToPlainText(b.r)) + "\n$$");
      else if (b.t === "hr") out.push("---");
      else if (b.t === "toc") out.push("[[_TOC_]]");
      else if (b.t === "img") out.push("![" + (b.alt || b.caption || "") + "](" + (b.src || "") + ")");
      else if (b.t === "table") {
        var rows = b.rows || [];
        if (rows.length) {
          var cols = rows[0].length;
          var tLines = [];
          tLines.push("| " + rows[0].map(function (c) { return runsToMarkdown(c.r).replace(/\|/g, "\\|"); }).join(" | ") + " |");
          tLines.push("| " + Array(cols).fill("---").join(" | ") + " |");
          for (var ri = 1; ri < rows.length; ri++) {
            tLines.push("| " + rows[ri].map(function (c) { return runsToMarkdown(c.r).replace(/\|/g, "\\|"); }).join(" | ") + " |");
          }
          out.push(tLines.join("\n"));
        }
      }
    }
    return out.join("\n\n");
  }

  function parseInlineMarkdown(text) {
    var runs = [];
    var s = String(text || "");
    var re = /(\$([^$\n]+)\$|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|\*([^*]+)\*|~~([^~]+)~~|<u>([^<]+)<\/u>)/g;
    var last = 0;
    var m;
    while ((m = re.exec(s)) !== null) {
      if (m.index > last) runs.push({ s: s.slice(last, m.index) });
      if (m[2] !== undefined) runs.push({ s: "", m: m[2] });
      else if (m[3] !== undefined) runs.push({ s: m[3], k: true });
      else if (m[4] !== undefined) runs.push({ s: m[4], a: m[5] });
      else if (m[6] !== undefined) runs.push({ s: m[6], b: true, i: true });
      else if (m[7] !== undefined) runs.push({ s: m[7], b: true });
      else if (m[8] !== undefined) runs.push({ s: m[8], i: true });
      else if (m[9] !== undefined) runs.push({ s: m[9], x: true });
      else if (m[10] !== undefined) runs.push({ s: m[10], u: true });
      last = re.lastIndex;
    }
    if (last < s.length) runs.push({ s: s.slice(last) });
    return runs.length ? runs : [{ s: "" }];
  }

  function importMarkdown(md) {
    var lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    var blocks = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var trim = line.trim();
      if (!trim) { i++; continue; }

      // Fenced code
      var codeM = trim.match(/^```(.*)$/);
      if (codeM) {
        var lang = codeM[1].trim();
        var codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        i++;
        blocks.push({ id: uid("b"), t: "code", lang: lang, r: [{ s: codeLines.join("\n") }] });
        continue;
      }

      // Display math
      if (trim.startsWith("$$")) {
        if (trim.length > 4 && trim.endsWith("$$")) {
          var singleTex = trim.slice(2, -2).trim();
          blocks.push({ id: uid("b"), t: "math", tex: singleTex, r: [{ s: "", m: singleTex }] });
          i++;
          continue;
        }
        var mathLines = [];
        i++;
        while (i < lines.length && lines[i].trim() !== "$$") {
          mathLines.push(lines[i]);
          i++;
        }
        i++;
        var tex = mathLines.join("\n").trim();
        blocks.push({ id: uid("b"), t: "math", tex: tex, r: [{ s: "", m: tex }] });
        continue;
      }

      // TOC marker
      if (trim === "[[_TOC_]]" || trim === "[TOC]") {
        blocks.push({ id: uid("b"), t: "toc", maxDepth: 3, r: [] });
        i++;
        continue;
      }

      // HR
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trim)) {
        blocks.push({ id: uid("b"), t: "hr", r: [] });
        i++;
        continue;
      }

      // Headings
      var hM = trim.match(/^(#{1,3})\s+(.*)$/);
      if (hM) {
        blocks.push({ id: uid("b"), t: "h" + hM[1].length, r: parseInlineMarkdown(hM[2]) });
        i++;
        continue;
      }

      // Image
      var imgM = trim.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgM) {
        blocks.push({ id: uid("b"), t: "img", alt: imgM[1], src: imgM[2], r: [] });
        i++;
        continue;
      }

      // Table
      if (trim.startsWith("|") && i + 1 < lines.length && /^\|?[\s:-]+\|/.test(lines[i + 1].trim())) {
        var rows = [];
        var parsePipeRow = function (ln) {
          var inner = ln.trim().replace(/^\|/, "").replace(/\|$/, "");
          return inner.split(/(?<!\\)\|/).map(function (c) {
            return { r: parseInlineMarkdown(c.replace(/\\\|/g, "|").trim()) };
          });
        };
        rows.push(parsePipeRow(line));
        i += 2; // skip separator
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(parsePipeRow(lines[i]));
          i++;
        }
        blocks.push({ id: uid("b"), t: "table", headerRow: true, rows: rows, r: [] });
        continue;
      }

      // Todo
      var todoM = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
      if (todoM) {
        blocks.push({ id: uid("b"), t: "todo", checked: todoM[1].toLowerCase() === "x", r: parseInlineMarkdown(todoM[2]) });
        i++;
        continue;
      }

      // UL
      var ulM = line.match(/^(\s*)[-*+]\s+(.*)$/);
      if (ulM) {
        blocks.push({ id: uid("b"), t: "ul", level: Math.floor(ulM[1].length / 2), r: parseInlineMarkdown(ulM[2]) });
        i++;
        continue;
      }

      // OL
      var olM = line.match(/^(\s*)\d+\.\s+(.*)$/);
      if (olM) {
        blocks.push({ id: uid("b"), t: "ol", level: Math.floor(olM[1].length / 2), r: parseInlineMarkdown(olM[2]) });
        i++;
        continue;
      }

      // Note / Quote
      var noteM = trim.match(/^>\s*\[!(\w+)\]\s*$/);
      if (noteM && i + 1 < lines.length && lines[i + 1].trim().startsWith(">")) {
        var noteText = lines[i + 1].trim().replace(/^>\s?/, "");
        blocks.push({ id: uid("b"), t: "note", kind: noteM[1].toLowerCase(), r: parseInlineMarkdown(noteText) });
        i += 2;
        continue;
      }
      if (trim.startsWith(">")) {
        blocks.push({ id: uid("b"), t: "quote", r: parseInlineMarkdown(trim.replace(/^>\s?/, "")) });
        i++;
        continue;
      }

      // Paragraph
      blocks.push({ id: uid("b"), t: "p", r: parseInlineMarkdown(trim) });
      i++;
    }
    return { v: DOC_VERSION, blocks: blocks };
  }

  // --- HTML ---
  function runsToHtml(runs, opts) {
    opts = opts || {};
    if (!Array.isArray(runs)) return "";
    return runs.map(function (r) {
      if (!r) return "";
      if (r.m) {
        var mml = math.latexToMathML(r.m, { display: false });
        if (opts.wordOmml) {
          var omml = math.latexToOMML(r.m, { display: false });
          return '<span class="ab-math" data-tex="' + escapeHtml(r.m) + '"><!--[if gte msEquation 12]>' + omml + "<![endif]-->" + mml + "</span>";
        }
        return '<span class="ab-math" data-tex="' + escapeHtml(r.m) + '">' + mml + "</span>";
      }
      var html = escapeHtml(r.s || "");
      if (r.k) html = "<code>" + html + "</code>";
      if (r.b) html = "<strong>" + html + "</strong>";
      if (r.i) html = "<em>" + html + "</em>";
      if (r.u) html = "<u>" + html + "</u>";
      if (r.x) html = "<s>" + html + "</s>";
      if (r.h) html = "<mark>" + html + "</mark>";
      if (r.c) html = '<span style="color:' + escapeHtml(r.c) + '">' + html + "</span>";
      if (r.a) html = '<a href="' + escapeHtml(r.a) + '">' + html + "</a>";
      return html;
    }).join("");
  }

  function docToHtmlBody(doc, opts) {
    opts = opts || {};
    doc = normalizeDoc(doc);
    var parts = [];
    var i = 0;
    while (i < doc.blocks.length) {
      var b = doc.blocks[i];
      if (b.t === "ul" || b.t === "ol") {
        var listTag = b.t;
        var items = [];
        while (i < doc.blocks.length && doc.blocks[i].t === listTag) {
          items.push("<li>" + runsToHtml(doc.blocks[i].r, opts) + "</li>");
          i++;
        }
        parts.push("<" + listTag + ">" + items.join("") + "</" + listTag + ">");
        continue;
      }
      if (b.t === "todo") {
        var todos = [];
        while (i < doc.blocks.length && doc.blocks[i].t === "todo") {
          var tb = doc.blocks[i];
          todos.push('<li data-todo="1" data-checked="' + (tb.checked ? "1" : "0") + '">' +
            '<input type="checkbox" disabled="disabled"' + (tb.checked ? ' checked="checked"' : "") + "/> " +
            runsToHtml(tb.r, opts) + "</li>");
          i++;
        }
        parts.push('<ul class="ab-todo">' + todos.join("") + "</ul>");
        continue;
      }
      if (b.t === "h1" || b.t === "h2" || b.t === "h3") {
        parts.push("<" + b.t + ' id="' + escapeHtml(b.id) + '">' + runsToHtml(b.r, opts) + "</" + b.t + ">");
      } else if (b.t === "p") {
        parts.push("<p>" + runsToHtml(b.r, opts) + "</p>");
      } else if (b.t === "quote") {
        parts.push("<blockquote>" + runsToHtml(b.r, opts) + "</blockquote>");
      } else if (b.t === "note") {
        parts.push('<aside class="ab-note" data-kind="' + escapeHtml(b.kind || "note") + '">' + runsToHtml(b.r, opts) + "</aside>");
      } else if (b.t === "code") {
        parts.push('<pre><code class="language-' + escapeHtml(b.lang || "text") + '">' + escapeHtml(runsToPlainText(b.r)) + "</code></pre>");
      } else if (b.t === "math") {
        var tex = b.tex || runsToPlainText(b.r);
        var mml = math.latexToMathML(tex, { display: true });
        if (opts.wordOmml) {
          var omml = math.latexToOMML(tex, { display: true });
          parts.push('<div class="ab-math-block" data-tex="' + escapeHtml(tex) + '"><!--[if gte msEquation 12]>' + omml + "<![endif]-->" + mml + "</div>");
        } else {
          parts.push('<div class="ab-math-block" data-tex="' + escapeHtml(tex) + '">' + mml + "</div>");
        }
      } else if (b.t === "table") {
        var rows = b.rows || [];
        var trs = rows.map(function (row, ri) {
          var cellTag = (ri === 0 && b.headerRow !== false) ? "th" : "td";
          return "<tr>" + row.map(function (c) {
            return "<" + cellTag + ">" + runsToHtml(c.r, opts) + "</" + cellTag + ">";
          }).join("") + "</tr>";
        }).join("");
        parts.push("<table><tbody>" + trs + "</tbody></table>");
      } else if (b.t === "img") {
        var imgTag = '<img src="' + escapeHtml(b.src || "") + '" alt="' + escapeHtml(b.alt || "") + '"' +
          (b.w ? ' width="' + b.w + '"' : "") + (b.h ? ' height="' + b.h + '"' : "") + "/>";
        parts.push("<figure>" + imgTag + (b.caption ? "<figcaption>" + escapeHtml(b.caption) + "</figcaption>" : "") + "</figure>");
      } else if (b.t === "hr") {
        parts.push("<hr/>");
      } else if (b.t === "toc") {
        var toc = extractToc(doc, b.maxDepth);
        var lis = toc.map(function (it) {
          return '<li class="toc-l' + it.level + '"><a href="#' + escapeHtml(it.id) + '">' + escapeHtml(it.text) + "</a></li>";
        }).join("");
        parts.push('<nav class="ab-toc" data-toc="1"><ul>' + lis + "</ul></nav>");
      }
      i++;
    }
    return parts.join("\n");
  }

  function exportHTML(doc, opts) {
    opts = opts || {};
    doc = normalizeDoc(doc);
    var title = opts.title || docTitle(doc);
    var body = docToHtmlBody(doc, opts);
    var css = [
      ":root{--bg:#F5F7F9;--float:#FFFFFF;--line:#D4DCE3;--ink:#1E2933;--dim:#5B6B7A;--accent:#4C5E70;--barbg:#E9EEF2}",
      "body{font-family:system-ui,-apple-system,'Segoe UI','Microsoft JhengHei',sans-serif;background:var(--bg);color:var(--ink);margin:0;padding:32px;line-height:1.65}",
      "main{max-width:820px;margin:0 auto;background:var(--float);border:1px solid var(--line);padding:40px;border-radius:8px}",
      "h1,h2,h3{color:var(--ink);margin:1.2em 0 0.5em}h1{border-bottom:2px solid var(--accent);padding-bottom:6px}",
      "blockquote,.ab-note{border-left:3px solid var(--accent);background:var(--barbg);padding:10px 14px;margin:12px 0}",
      "pre{background:var(--barbg);padding:12px;border-radius:4px;overflow:auto;font-family:Consolas,monospace}",
      "table{border-collapse:collapse;width:100%;margin:14px 0}th,td{border:1px solid var(--line);padding:8px 10px;text-align:left}th{background:var(--barbg)}",
      ".ab-math-block{text-align:center;margin:14px 0}.ab-todo{list-style:none;padding-left:0}",
      "img{max-width:100%;height:auto}hr{border:0;border-top:1px solid var(--line);margin:20px 0}"
    ].join("\n");
    return '<!DOCTYPE html>\n<html lang="' + (hasCJK(body) ? "zh-Hant" : "en") + '">\n<head>\n<meta charset="utf-8"/>\n' +
      "<title>" + escapeHtml(title) + "</title>\n<style>\n" + css + "\n</style>\n</head>\n<body>\n<main>\n" +
      body + "\n</main>\n</body>\n</html>";
  }

  function htmlInlineToRuns(nodes, style, out) {
    style = style || {};
    out = out || [];
    for (var i = 0; i < (nodes || []).length; i++) {
      var n = nodes[i];
      if (n.comment) {
        // Word conditional OMML
        if (n.comment.indexOf("oMath") !== -1) {
          var ommlMatch = n.comment.match(/<m:oMath[\s\S]*?<\/m:oMath>/);
          if (ommlMatch) {
            out.push({ s: "", m: math.ommlToLatex(ommlMatch[0]) });
          }
        }
        continue;
      }
      if (typeof n.text === "string") {
        var txt = n.text.replace(/\s+/g, " ");
        if (txt) {
          var run = { s: txt };
          if (style.b) run.b = true;
          if (style.i) run.i = true;
          if (style.u) run.u = true;
          if (style.x) run.x = true;
          if (style.k) run.k = true;
          if (style.h) run.h = true;
          if (style.c) run.c = style.c;
          if (style.a) run.a = style.a;
          out.push(run);
        }
        continue;
      }
      var tag = xmlLocalName(n.tag).toLowerCase();
      if (tag === "math") {
        out.push({ s: "", m: math.astToLatex(mathmlNodeToAst(n)) });
        continue;
      }
      if (tag === "omath" || n.tag === "m:oMath") {
        out.push({ s: "", m: math.astToLatex(ommlNodeToAst(n)) });
        continue;
      }
      if (tag === "span" && xmlAttr(n, "data-tex")) {
        out.push({ s: "", m: xmlAttr(n, "data-tex") });
        continue;
      }
      if (tag === "input") continue;
      if (tag === "br") { out.push({ s: "\n" }); continue; }
      var nextStyle = deepClone(style);
      if (tag === "strong" || tag === "b") nextStyle.b = true;
      else if (tag === "em" || tag === "i") nextStyle.i = true;
      else if (tag === "u") nextStyle.u = true;
      else if (tag === "s" || tag === "del" || tag === "strike") nextStyle.x = true;
      else if (tag === "code") nextStyle.k = true;
      else if (tag === "mark") nextStyle.h = true;
      else if (tag === "a" && xmlAttr(n, "href")) nextStyle.a = xmlAttr(n, "href");
      htmlInlineToRuns(n.children, nextStyle, out);
    }
    return out;
  }

  function cleanRuns(runs) {
    var out = [];
    for (var i = 0; i < runs.length; i++) {
      var r = runs[i];
      if (!r) continue;
      if (!r.m && (!r.s || !r.s.length)) continue;
      out.push(r);
    }
    if (out.length && out[0].s) out[0].s = out[0].s.replace(/^\s+/, "");
    if (out.length && out[out.length - 1].s) out[out.length - 1].s = out[out.length - 1].s.replace(/\s+$/, "");
    return out.length ? out : [{ s: "" }];
  }

  function importHTML(html) {
    var tree = parseXml(html, { html: true });
    var body = xmlFindFirst(tree, "main") || xmlFindFirst(tree, "body") || tree;
    var blocks = [];

    function walk(node) {
      if (!node || !node.children) return;
      for (var i = 0; i < node.children.length; i++) {
        var c = node.children[i];
        if (!c.tag) continue;
        var tag = xmlLocalName(c.tag).toLowerCase();
        var cls = xmlAttr(c, "class") || "";

        if (tag === "h1" || tag === "h2" || tag === "h3") {
          blocks.push({ id: uid("b"), t: tag, r: cleanRuns(htmlInlineToRuns(c.children)) });
        } else if (tag === "p") {
          // Word heading classes
          if (/MsoHeading1/i.test(cls)) {
            blocks.push({ id: uid("b"), t: "h1", r: cleanRuns(htmlInlineToRuns(c.children)) });
          } else if (/MsoHeading2/i.test(cls)) {
            blocks.push({ id: uid("b"), t: "h2", r: cleanRuns(htmlInlineToRuns(c.children)) });
          } else if (/MsoHeading3/i.test(cls)) {
            blocks.push({ id: uid("b"), t: "h3", r: cleanRuns(htmlInlineToRuns(c.children)) });
          } else if (/MsoListParagraph/i.test(cls)) {
            blocks.push({ id: uid("b"), t: "ul", r: cleanRuns(htmlInlineToRuns(c.children)) });
          } else {
            var imgEl = xmlFindFirst(c, "img");
            if (imgEl && !xmlText(c).trim()) {
              blocks.push({ id: uid("b"), t: "img", src: xmlAttr(imgEl, "src") || "", alt: xmlAttr(imgEl, "alt") || "", r: [] });
            } else {
              var runs = cleanRuns(htmlInlineToRuns(c.children));
              if (runs.length === 1 && !runs[0].s && !runs[0].m) continue;
              blocks.push({ id: uid("b"), t: "p", r: runs });
            }
          }
        } else if (tag === "ul" || tag === "ol") {
          var lis = xmlElements(c);
          for (var li = 0; li < lis.length; li++) {
            var item = lis[li];
            if (xmlLocalName(item.tag).toLowerCase() !== "li") continue;
            var isTodo = xmlAttr(item, "data-todo") === "1" || cls.indexOf("ab-todo") !== -1 || !!xmlFindFirst(item, "input");
            if (isTodo) {
              var cb = xmlFindFirst(item, "input");
              var checked = xmlAttr(item, "data-checked") === "1" || !!(cb && xmlAttr(cb, "checked") !== undefined);
              blocks.push({ id: uid("b"), t: "todo", checked: checked, r: cleanRuns(htmlInlineToRuns(item.children)) });
            } else {
              blocks.push({ id: uid("b"), t: tag, r: cleanRuns(htmlInlineToRuns(item.children)) });
            }
          }
        } else if (tag === "blockquote") {
          blocks.push({ id: uid("b"), t: "quote", r: cleanRuns(htmlInlineToRuns(c.children)) });
        } else if (tag === "aside" && cls.indexOf("ab-note") !== -1) {
          blocks.push({ id: uid("b"), t: "note", kind: xmlAttr(c, "data-kind") || "note", r: cleanRuns(htmlInlineToRuns(c.children)) });
        } else if (tag === "pre") {
          var codeEl = xmlFindFirst(c, "code");
          var langM = codeEl ? (xmlAttr(codeEl, "class") || "").match(/language-([^\s]+)/) : null;
          blocks.push({ id: uid("b"), t: "code", lang: langM ? langM[1] : "", r: [{ s: xmlText(codeEl || c) }] });
        } else if (tag === "div" && (cls.indexOf("ab-math-block") !== -1 || xmlAttr(c, "data-tex"))) {
          var tex = xmlAttr(c, "data-tex");
          if (!tex) {
            var mEl = xmlFindFirst(c, "math");
            tex = mEl ? math.astToLatex(mathmlNodeToAst(mEl)) : xmlText(c).trim();
          }
          blocks.push({ id: uid("b"), t: "math", tex: tex, r: [{ s: "", m: tex }] });
        } else if (tag === "math" && xmlAttr(c, "display") === "block") {
          var mtex = math.astToLatex(mathmlNodeToAst(c));
          blocks.push({ id: uid("b"), t: "math", tex: mtex, r: [{ s: "", m: mtex }] });
        } else if (tag === "table") {
          var trs = xmlFindAll(c, "tr");
          var rows = [];
          for (var ri = 0; ri < trs.length; ri++) {
            var cells = xmlElements(trs[ri]).filter(function (x) {
              var tn = xmlLocalName(x.tag).toLowerCase();
              return tn === "td" || tn === "th";
            });
            if (cells.length) {
              rows.push(cells.map(function (cell) {
                return { r: cleanRuns(htmlInlineToRuns(cell.children)) };
              }));
            }
          }
          if (rows.length) blocks.push({ id: uid("b"), t: "table", headerRow: true, rows: rows, r: [] });
        } else if (tag === "figure") {
          var fImg = xmlFindFirst(c, "img");
          var fCap = xmlFindFirst(c, "figcaption");
          if (fImg) {
            blocks.push({
              id: uid("b"), t: "img",
              src: xmlAttr(fImg, "src") || "",
              alt: xmlAttr(fImg, "alt") || "",
              caption: fCap ? xmlText(fCap).trim() : "",
              r: []
            });
          }
        } else if (tag === "img") {
          blocks.push({ id: uid("b"), t: "img", src: xmlAttr(c, "src") || "", alt: xmlAttr(c, "alt") || "", r: [] });
        } else if (tag === "hr") {
          blocks.push({ id: uid("b"), t: "hr", r: [] });
        } else if (tag === "nav" && (xmlAttr(c, "data-toc") === "1" || cls.indexOf("ab-toc") !== -1)) {
          blocks.push({ id: uid("b"), t: "toc", maxDepth: 3, r: [] });
        } else if (tag === "div" || tag === "section" || tag === "article" || tag === "main" || tag === "body") {
          walk(c);
        }
      }
    }

    walk(body);
    return { v: DOC_VERSION, blocks: blocks };
  }

  // --- LaTeX (.tex) ---
  function escapeLatexText(s) {
    return String(s || "")
      .replace(/\\/g, "\\textbackslash{}")
      .replace(/([#$%&_{}])/g, "\\$1")
      .replace(/~/g, "\\textasciitilde{}")
      .replace(/\^/g, "\\textasciicircum{}");
  }

  function runsToLatexText(runs) {
    if (!Array.isArray(runs)) return "";
    return runs.map(function (r) {
      if (!r) return "";
      if (r.m) return "$" + r.m + "$";
      var t = escapeLatexText(r.s || "");
      if (r.k) t = "\\texttt{" + t + "}";
      if (r.b) t = "\\textbf{" + t + "}";
      if (r.i) t = "\\textit{" + t + "}";
      if (r.u) t = "\\underline{" + t + "}";
      if (r.x) t = "\\sout{" + t + "}";
      if (r.a) t = "\\href{" + escapeLatexText(r.a) + "}{" + t + "}";
      return t;
    }).join("");
  }

  function exportLatex(doc, opts) {
    opts = opts || {};
    doc = normalizeDoc(doc);
    var plain = docToPlainText(doc);
    var useCjk = opts.cjk !== undefined ? !!opts.cjk : hasCJK(plain);
    var docClass = useCjk ? "\\documentclass[11pt,a4paper]{ctexart}" : "\\documentclass[11pt,a4paper]{article}";
    var lines = [
      docClass,
      "\\usepackage{amsmath,amssymb}",
      "\\usepackage{graphicx}",
      "\\usepackage{booktabs}",
      "\\usepackage{listings}",
      "\\usepackage{xcolor}",
      "\\usepackage[normalem]{ulem}",
      "\\usepackage{geometry}",
      "\\geometry{margin=25mm}",
      "\\usepackage[hidelinks]{hyperref}",
      "\\begin{document}"
    ];

    var i = 0;
    while (i < doc.blocks.length) {
      var b = doc.blocks[i];
      if (b.t === "ul" || b.t === "ol" || b.t === "todo") {
        var env = b.t === "ol" ? "enumerate" : "itemize";
        var bt = b.t;
        lines.push("\\begin{" + env + "}");
        while (i < doc.blocks.length && doc.blocks[i].t === bt) {
          var lb = doc.blocks[i];
          var prefix = bt === "todo" ? (lb.checked ? "[\\checkmark] " : "[$\\square$] ") : "";
          lines.push("  \\item " + prefix + runsToLatexText(lb.r));
          i++;
        }
        lines.push("\\end{" + env + "}");
        continue;
      }
      if (b.t === "h1") lines.push("\\section{" + runsToLatexText(b.r) + "}");
      else if (b.t === "h2") lines.push("\\subsection{" + runsToLatexText(b.r) + "}");
      else if (b.t === "h3") lines.push("\\subsubsection{" + runsToLatexText(b.r) + "}");
      else if (b.t === "p") lines.push(runsToLatexText(b.r) + "\n");
      else if (b.t === "quote") lines.push("\\begin{quote}\n" + runsToLatexText(b.r) + "\n\\end{quote}");
      else if (b.t === "note") lines.push("% note:" + (b.kind || "note") + "\n\\begin{quote}\n\\textbf{" + escapeLatexText((b.kind || "Note").toUpperCase()) + ":} " + runsToLatexText(b.r) + "\n\\end{quote}");
      else if (b.t === "code") lines.push("\\begin{lstlisting}[language=" + (b.lang || "") + "]\n" + runsToPlainText(b.r) + "\n\\end{lstlisting}");
      else if (b.t === "math") lines.push("\\[\n" + (b.tex || runsToPlainText(b.r)) + "\n\\]");
      else if (b.t === "hr") lines.push("\\noindent\\rule{\\linewidth}{0.4pt}");
      else if (b.t === "toc") lines.push("\\tableofcontents");
      else if (b.t === "img") {
        lines.push("\\begin{figure}[h]\n\\centering\n\\includegraphics[width=0.8\\linewidth]{" + (b.alt || "image") + "}\n" +
          (b.caption ? "\\caption{" + escapeLatexText(b.caption) + "}\n" : "") + "\\end{figure}");
      } else if (b.t === "table") {
        var rows = b.rows || [];
        if (rows.length) {
          var cols = rows[0].length;
          lines.push("\\begin{tabular}{" + "l".repeat(cols) + "}");
          lines.push("\\toprule");
          for (var ri = 0; ri < rows.length; ri++) {
            lines.push(rows[ri].map(function (c) { return runsToLatexText(c.r); }).join(" & ") + " \\\\");
            if (ri === 0 && b.headerRow !== false) lines.push("\\midrule");
          }
          lines.push("\\bottomrule");
          lines.push("\\end{tabular}");
        }
      }
      i++;
    }

    lines.push("\\end{document}");
    return lines.join("\n");
  }

  function unescapeLatexText(s) {
    return String(s || "")
      .replace(/\\textbackslash\{\}/g, "\\")
      .replace(/\\textasciitilde\{\}/g, "~")
      .replace(/\\textasciicircum\{\}/g, "^")
      .replace(/\\([#$%&_{}])/g, "$1");
  }

  function parseInlineLatexText(str) {
    var runs = [];
    var s = String(str || "");
    var re = /(\$([^$]+)\$|\\textbf\{([^}]+)\}|\\textit\{([^}]+)\}|\\underline\{([^}]+)\}|\\sout\{([^}]+)\}|\\texttt\{([^}]+)\}|\\href\{([^}]+)\}\{([^}]+)\})/g;
    var last = 0;
    var m;
    while ((m = re.exec(s)) !== null) {
      if (m.index > last) runs.push({ s: unescapeLatexText(s.slice(last, m.index)) });
      if (m[2] !== undefined) runs.push({ s: "", m: m[2] });
      else if (m[3] !== undefined) runs.push({ s: unescapeLatexText(m[3]), b: true });
      else if (m[4] !== undefined) runs.push({ s: unescapeLatexText(m[4]), i: true });
      else if (m[5] !== undefined) runs.push({ s: unescapeLatexText(m[5]), u: true });
      else if (m[6] !== undefined) runs.push({ s: unescapeLatexText(m[6]), x: true });
      else if (m[7] !== undefined) runs.push({ s: unescapeLatexText(m[7]), k: true });
      else if (m[8] !== undefined) runs.push({ s: unescapeLatexText(m[9]), a: unescapeLatexText(m[8]) });
      last = re.lastIndex;
    }
    if (last < s.length) runs.push({ s: unescapeLatexText(s.slice(last)) });
    return runs.length ? runs : [{ s: "" }];
  }

  function importLatex(tex) {
    var src = String(tex || "").replace(/\r\n/g, "\n");
    var bodyM = src.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
    var body = bodyM ? bodyM[1] : src;
    var lines = body.split("\n");
    var blocks = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i].trim();
      if (!line || line.startsWith("%")) { i++; continue; }

      if (line === "\\tableofcontents") {
        blocks.push({ id: uid("b"), t: "toc", maxDepth: 3, r: [] });
        i++; continue;
      }
      if (line.indexOf("\\rule{") !== -1) {
        blocks.push({ id: uid("b"), t: "hr", r: [] });
        i++; continue;
      }
      var secM = line.match(/^\\(sub)?(sub)?section\*?\{(.+)\}$/);
      if (secM) {
        var lvl = secM[2] ? "h3" : (secM[1] ? "h2" : "h1");
        blocks.push({ id: uid("b"), t: lvl, r: parseInlineLatexText(secM[3]) });
        i++; continue;
      }
      if (line === "\\[") {
        var ml = [];
        i++;
        while (i < lines.length && lines[i].trim() !== "\\]") { ml.push(lines[i]); i++; }
        i++;
        var mstr = ml.join("\n").trim();
        blocks.push({ id: uid("b"), t: "math", tex: mstr, r: [{ s: "", m: mstr }] });
        continue;
      }
      var lstM = line.match(/^\\begin\{lstlisting\}(?:\[language=([^\]]*)\])?/);
      if (lstM) {
        var cl = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("\\end{lstlisting}")) { cl.push(lines[i]); i++; }
        i++;
        blocks.push({ id: uid("b"), t: "code", lang: lstM[1] || "", r: [{ s: cl.join("\n") }] });
        continue;
      }
      if (line === "\\begin{quote}") {
        var ql = [];
        i++;
        while (i < lines.length && lines[i].trim() !== "\\end{quote}") { ql.push(lines[i].trim()); i++; }
        i++;
        blocks.push({ id: uid("b"), t: "quote", r: parseInlineLatexText(ql.join(" ")) });
        continue;
      }
      if (line === "\\begin{itemize}" || line === "\\begin{enumerate}") {
        var lt = line === "\\begin{enumerate}" ? "ol" : "ul";
        var endTag = "\\end{" + (lt === "ol" ? "enumerate" : "itemize") + "}";
        i++;
        while (i < lines.length && lines[i].trim() !== endTag) {
          var itm = lines[i].trim().match(/^\\item\s+(.*)$/);
          if (itm) {
            var bodyStr = itm[1];
            if (bodyStr.startsWith("[\\checkmark] ")) {
              blocks.push({ id: uid("b"), t: "todo", checked: true, r: parseInlineLatexText(bodyStr.slice(13)) });
            } else if (bodyStr.startsWith("[$\\square$] ")) {
              blocks.push({ id: uid("b"), t: "todo", checked: false, r: parseInlineLatexText(bodyStr.slice(12)) });
            } else {
              blocks.push({ id: uid("b"), t: lt, r: parseInlineLatexText(bodyStr) });
            }
          }
          i++;
        }
        i++;
        continue;
      }
      if (line.startsWith("\\begin{tabular}")) {
        var rows = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("\\end{tabular}")) {
          var tl = lines[i].trim();
          if (tl && !tl.startsWith("\\toprule") && !tl.startsWith("\\midrule") && !tl.startsWith("\\bottomrule") && !tl.startsWith("\\hline")) {
            var rowStr = tl.replace(/\\\\\s*$/, "");
            rows.push(rowStr.split("&").map(function (c) {
              return { r: parseInlineLatexText(c.trim()) };
            }));
          }
          i++;
        }
        i++;
        if (rows.length) blocks.push({ id: uid("b"), t: "table", headerRow: true, rows: rows, r: [] });
        continue;
      }
      if (line.startsWith("\\begin{figure}")) {
        var alt = "";
        var cap = "";
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("\\end{figure}")) {
          var gM = lines[i].match(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/);
          if (gM) alt = gM[1];
          var cM = lines[i].match(/\\caption\{([^}]+)\}/);
          if (cM) cap = unescapeLatexText(cM[1]);
          i++;
        }
        i++;
        blocks.push({ id: uid("b"), t: "img", src: "", alt: alt, caption: cap, r: [] });
        continue;
      }
      blocks.push({ id: uid("b"), t: "p", r: parseInlineLatexText(line) });
      i++;
    }
    return { v: DOC_VERSION, blocks: blocks };
  }

  // --- DOCX (.docx) ---
  function parseDataUri(src) {
    var m = String(src || "").match(/^data:(image\/(png|jpeg|jpg|gif));base64,(.+)$/i);
    if (!m) return null;
    var ext = m[2].toLowerCase() === "jpeg" ? "jpg" : m[2].toLowerCase();
    return { mime: m[1].toLowerCase(), ext: ext, bytes: base64ToBytes(m[3]) };
  }

  function runsToDocxXml(runs, ctx) {
    if (!Array.isArray(runs)) return "";
    return runs.map(function (r) {
      if (!r) return "";
      if (r.m) {
        return math.latexToOMML(r.m, { display: false, omitNamespace: true });
      }
      var rPr = [];
      if (r.b) rPr.push("<w:b/>");
      if (r.i) rPr.push("<w:i/>");
      if (r.u) rPr.push('<w:u w:val="single"/>');
      if (r.x) rPr.push("<w:strike/>");
      if (r.k) rPr.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
      if (r.h) rPr.push('<w:highlight w:val="yellow"/>');
      if (r.c) rPr.push('<w:color w:val="' + escapeXml(r.c.replace(/^#/, "")) + '"/>');
      var rPrXml = rPr.length ? "<w:rPr>" + rPr.join("") + "</w:rPr>" : "";
      var runXml = "<w:r>" + rPrXml + '<w:t xml:space="preserve">' + escapeXml(r.s || "") + "</w:t></w:r>";
      if (r.a && ctx) {
        var rId = "rId" + (++ctx.relCounter);
        ctx.rels.push({
          id: rId,
          type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
          target: r.a,
          external: true
        });
        return '<w:hyperlink r:id="' + rId + '">' + runXml + "</w:hyperlink>";
      }
      return runXml;
    }).join("");
  }

  function exportDocx(doc, opts) {
    opts = opts || {};
    doc = normalizeDoc(doc);
    var title = opts.title || docTitle(doc);
    var ctx = { relCounter: 2, rels: [], media: [] };
    var bodyParts = [];

    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t === "h1" || b.t === "h2" || b.t === "h3") {
        var st = "Heading" + b.t[1];
        bodyParts.push('<w:p><w:pPr><w:pStyle w:val="' + st + '"/></w:pPr>' + runsToDocxXml(b.r, ctx) + "</w:p>");
      } else if (b.t === "p") {
        bodyParts.push("<w:p>" + runsToDocxXml(b.r, ctx) + "</w:p>");
      } else if (b.t === "ul" || b.t === "ol") {
        var numId = b.t === "ol" ? "2" : "1";
        var ilvl = b.level || 0;
        bodyParts.push('<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="' + ilvl + '"/><w:numId w:val="' + numId + '"/></w:numPr></w:pPr>' + runsToDocxXml(b.r, ctx) + "</w:p>");
      } else if (b.t === "todo") {
        var mark = b.checked ? "\u2611 " : "\u2610 ";
        bodyParts.push('<w:p><w:pPr><w:pStyle w:val="TodoItem"/></w:pPr><w:r><w:t xml:space="preserve">' + mark + "</w:t></w:r>" + runsToDocxXml(b.r, ctx) + "</w:p>");
      } else if (b.t === "quote" || b.t === "note") {
        var qStyle = b.t === "note" ? "NoteBlock" : "Quote";
        bodyParts.push('<w:p><w:pPr><w:pStyle w:val="' + qStyle + '"/></w:pPr>' + runsToDocxXml(b.r, ctx) + "</w:p>");
      } else if (b.t === "code") {
        bodyParts.push('<w:p><w:pPr><w:pStyle w:val="CodeBlock"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/></w:rPr><w:t xml:space="preserve">' + escapeXml(runsToPlainText(b.r)) + "</w:t></w:r></w:p>");
      } else if (b.t === "math") {
        var tex = b.tex || runsToPlainText(b.r);
        bodyParts.push("<w:p>" + math.latexToOMML(tex, { display: true, omitNamespace: true }) + "</w:p>");
      } else if (b.t === "hr") {
        bodyParts.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CCCCCC"/></w:pBdr></w:pPr></w:p>');
      } else if (b.t === "toc") {
        bodyParts.push('<w:p><w:fldSimple w:instr="TOC \\o &quot;1-' + (b.maxDepth || 3) + '&quot; \\h \\z \\u"/></w:p>');
      } else if (b.t === "table") {
        var rows = b.rows || [];
        var trXml = rows.map(function (row, ri) {
          var tcs = row.map(function (cell) {
            var shd = (ri === 0 && b.headerRow !== false) ? '<w:shd w:val="clear" w:fill="E9EEF2"/>' : "";
            return "<w:tc><w:tcPr>" + shd + "</w:tcPr><w:p>" + runsToDocxXml(cell.r, ctx) + "</w:p></w:tc>";
          }).join("");
          return "<w:tr>" + tcs + "</w:tr>";
        }).join("");
        bodyParts.push('<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblBorders>' +
          '<w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/>' +
          '<w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/>' +
          '<w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:color="CBD5E1"/>' +
          "</w:tblBorders></w:tblPr>" + trXml + "</w:tbl>");
      } else if (b.t === "img") {
        var parsed = parseDataUri(b.src);
        if (parsed) {
          var imgIdx = ctx.media.length + 1;
          var mediaPath = "media/image" + imgIdx + "." + parsed.ext;
          var rIdImg = "rId" + (++ctx.relCounter);
          ctx.media.push({ path: "word/" + mediaPath, bytes: parsed.bytes, ext: parsed.ext });
          ctx.rels.push({
            id: rIdImg,
            type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
            target: mediaPath
          });
          var cx = Math.round((b.w || 320) * 9525);
          var cy = Math.round((b.h || 180) * 9525);
          bodyParts.push(
            '<w:p><w:r><w:drawing><wp:inline><wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
            '<wp:docPr id="' + imgIdx + '" name="Image ' + imgIdx + '" descr="' + escapeXml(b.alt || "") + '"/>' +
            '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
            '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
            '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
            '<pic:nvPicPr><pic:cNvPr id="' + imgIdx + '" name="' + escapeXml(b.alt || "image") + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
            '<pic:blipFill><a:blip r:embed="' + rIdImg + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
            '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
            "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
          );
        } else {
          bodyParts.push("<w:p><w:r><w:t>[Image: " + escapeXml(b.alt || b.src || "") + "]</w:t></w:r></w:p>");
        }
      }
    }

    var docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" ' +
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
      "<w:body>" + bodyParts.join("") +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>' +
      "</w:body></w:document>";

    var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="4C5E70"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="4C5E70"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:pPr><w:ind w:left="720"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:ind w:left="540"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="NoteBlock"><w:name w:val="Note Block"/><w:pPr><w:ind w:left="540"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="TodoItem"><w:name w:val="Todo Item"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/></w:rPr></w:style>' +
      '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style>' +
      "</w:styles>";

    var numberingXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/></w:lvl></w:abstractNum>' +
      '<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>' +
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
      '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>' +
      "</w:numbering>";

    var docRels = [
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
    ];
    for (var ri2 = 0; ri2 < ctx.rels.length; ri2++) {
      var rel = ctx.rels[ri2];
      docRels.push('<Relationship Id="' + rel.id + '" Type="' + rel.type + '" Target="' + escapeXml(rel.target) + '"' +
        (rel.external ? ' TargetMode="External"' : "") + "/>");
    }
    var docRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + docRels.join("") + "</Relationships>";

    var rootRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      "</Relationships>";

    var contentTypesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Default Extension="jpg" ContentType="image/jpeg"/>' +
      '<Default Extension="gif" ContentType="image/gif"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      "</Types>";

    var coreXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      "<dc:title>" + escapeXml(title) + "</dc:title><dc:creator>AlphaBook</dc:creator></cp:coreProperties>";

    var zip = new ZipWriter();
    zip.addFile("[Content_Types].xml", contentTypesXml);
    zip.addFile("_rels/.rels", rootRelsXml);
    zip.addFile("docProps/core.xml", coreXml);
    zip.addFile("word/document.xml", docXml);
    zip.addFile("word/styles.xml", stylesXml);
    zip.addFile("word/numbering.xml", numberingXml);
    zip.addFile("word/_rels/document.xml.rels", docRelsXml);
    for (var mi = 0; mi < ctx.media.length; mi++) {
      zip.addFile(ctx.media[mi].path, ctx.media[mi].bytes);
    }
    return zip.build();
  }

  function docxParaToRuns(pEl, relMap, files) {
    var runs = [];
    var kids = xmlElements(pEl);
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      var ln = xmlLocalName(k.tag);
      if (ln === "oMath") {
        runs.push({ s: "", m: math.astToLatex(ommlNodeToAst(k)) });
      } else if (ln === "hyperlink") {
        var rId = xmlAttr(k, "id");
        var href = relMap[rId] ? relMap[rId].target : "";
        var subRuns = docxParaToRuns(k, relMap, files);
        for (var si = 0; si < subRuns.length; si++) {
          if (href) subRuns[si].a = href;
          runs.push(subRuns[si]);
        }
      } else if (ln === "r") {
        var tEl = xmlFindFirst(k, "t");
        if (tEl) {
          var rPr = xmlFindFirst(k, "rPr");
          var run = { s: xmlText(tEl) };
          if (rPr) {
            if (xmlFindFirst(rPr, "b")) run.b = true;
            if (xmlFindFirst(rPr, "i")) run.i = true;
            if (xmlFindFirst(rPr, "u")) run.u = true;
            if (xmlFindFirst(rPr, "strike")) run.x = true;
            if (xmlFindFirst(rPr, "highlight")) run.h = true;
            var rFonts = xmlFindFirst(rPr, "rFonts");
            if (rFonts && /Consolas|Courier|Mono/i.test(xmlAttr(rFonts, "ascii") || "")) run.k = true;
            var clr = xmlFindFirst(rPr, "color");
            if (clr && xmlAttr(clr, "val")) run.c = "#" + xmlAttr(clr, "val");
          }
          runs.push(run);
        }
      }
    }
    return runs;
  }

  function importDocx(bytes) {
    var files = readZip(bytes);
    if (!files["word/document.xml"]) {
      return { v: DOC_VERSION, blocks: [] };
    }
    var relMap = Object.create(null);
    if (files["word/_rels/document.xml.rels"]) {
      var relTree = parseXml(utf8Decode(files["word/_rels/document.xml.rels"]));
      var rels = xmlFindAll(relTree, "Relationship");
      for (var ri = 0; ri < rels.length; ri++) {
        relMap[xmlAttr(rels[ri], "Id")] = {
          type: xmlAttr(rels[ri], "Type") || "",
          target: xmlAttr(rels[ri], "Target") || ""
        };
      }
    }

    var docTree = parseXml(utf8Decode(files["word/document.xml"]));
    var body = xmlFindFirst(docTree, "body");
    if (!body) return { v: DOC_VERSION, blocks: [] };

    var blocks = [];
    var children = xmlElements(body);
    for (var i = 0; i < children.length; i++) {
      var el = children[i];
      var ln = xmlLocalName(el.tag);
      if (ln === "tbl") {
        var trs = xmlElements(el).filter(function (x) { return xmlLocalName(x.tag) === "tr"; });
        var rows = [];
        for (var tri = 0; tri < trs.length; tri++) {
          var tcs = xmlElements(trs[tri]).filter(function (x) { return xmlLocalName(x.tag) === "tc"; });
          rows.push(tcs.map(function (tc) {
            var p = xmlFindFirst(tc, "p");
            return { r: p ? (docxParaToRuns(p, relMap, files).length ? docxParaToRuns(p, relMap, files) : [{ s: "" }]) : [{ s: "" }] };
          }));
        }
        if (rows.length) blocks.push({ id: uid("b"), t: "table", headerRow: true, rows: rows, r: [] });
        continue;
      }
      if (ln !== "p") continue;

      // Display math
      var oMathPara = xmlFindFirst(el, "oMathPara");
      if (oMathPara) {
        var tex = math.astToLatex(ommlNodeToAst(oMathPara));
        blocks.push({ id: uid("b"), t: "math", tex: tex, r: [{ s: "", m: tex }] });
        continue;
      }
      // TOC field
      var fld = xmlFindFirst(el, "fldSimple");
      if (fld && (xmlAttr(fld, "instr") || "").indexOf("TOC") !== -1) {
        blocks.push({ id: uid("b"), t: "toc", maxDepth: 3, r: [] });
        continue;
      }
      // Drawing / Image
      var blip = xmlFindFirst(el, "blip");
      if (blip) {
        var embedId = xmlAttr(blip, "embed");
        var rel = relMap[embedId];
        var src = "";
        if (rel && files["word/" + rel.target]) {
          var ext = rel.target.split(".").pop().toLowerCase();
          var mime = ext === "jpg" ? "image/jpeg" : ("image/" + ext);
          src = "data:" + mime + ";base64," + bytesToBase64(files["word/" + rel.target]);
        }
        var docPr = xmlFindFirst(el, "docPr");
        blocks.push({ id: uid("b"), t: "img", src: src, alt: (docPr && xmlAttr(docPr, "descr")) || "", r: [] });
        continue;
      }
      // HR
      var pPr = xmlFindFirst(el, "pPr");
      if (pPr && xmlFindFirst(pPr, "pBdr") && !xmlText(el).trim()) {
        blocks.push({ id: uid("b"), t: "hr", r: [] });
        continue;
      }

      var styleEl = pPr ? xmlFindFirst(pPr, "pStyle") : null;
      var styleId = styleEl ? (xmlAttr(styleEl, "val") || "") : "";
      var numPr = pPr ? xmlFindFirst(pPr, "numPr") : null;
      var runs = docxParaToRuns(el, relMap, files);

      if (/^Heading1$/i.test(styleId)) {
        blocks.push({ id: uid("b"), t: "h1", r: runs.length ? runs : [{ s: "" }] });
      } else if (/^Heading2$/i.test(styleId)) {
        blocks.push({ id: uid("b"), t: "h2", r: runs.length ? runs : [{ s: "" }] });
      } else if (/^Heading3$/i.test(styleId)) {
        blocks.push({ id: uid("b"), t: "h3", r: runs.length ? runs : [{ s: "" }] });
      } else if (styleId === "CodeBlock") {
        blocks.push({ id: uid("b"), t: "code", lang: "", r: [{ s: runsToPlainText(runs) }] });
      } else if (styleId === "Quote") {
        blocks.push({ id: uid("b"), t: "quote", r: runs.length ? runs : [{ s: "" }] });
      } else if (styleId === "NoteBlock") {
        blocks.push({ id: uid("b"), t: "note", kind: "note", r: runs.length ? runs : [{ s: "" }] });
      } else if (styleId === "TodoItem") {
        var full = runsToPlainText(runs);
        var checked = full.startsWith("\u2611");
        if (runs.length && (runs[0].s === "\u2611 " || runs[0].s === "\u2610 ")) runs.shift();
        blocks.push({ id: uid("b"), t: "todo", checked: checked, r: runs.length ? runs : [{ s: "" }] });
      } else if (numPr) {
        var numIdEl = xmlFindFirst(numPr, "numId");
        var ilvlEl = xmlFindFirst(numPr, "ilvl");
        var nId = numIdEl ? xmlAttr(numIdEl, "val") : "1";
        blocks.push({
          id: uid("b"),
          t: nId === "2" ? "ol" : "ul",
          level: ilvlEl ? parseInt(xmlAttr(ilvlEl, "val") || "0", 10) : 0,
          r: runs.length ? runs : [{ s: "" }]
        });
      } else if (runs.length) {
        blocks.push({ id: uid("b"), t: "p", r: runs });
      }
    }
    return { v: DOC_VERSION, blocks: blocks };
  }

  // --- EPUB 3 (.epub) ---
  function exportEpub(doc, opts) {
    opts = opts || {};
    doc = normalizeDoc(doc);
    var title = opts.title || docTitle(doc);
    var lang = opts.lang || (hasCJK(docToPlainText(doc)) ? "zh-Hant" : "en");
    var bookId = "urn:uuid:" + uid("epub");
    var imgManifest = [];
    var mediaFiles = [];

    // Clone doc and rewrite data-URI images to OEBPS/images/imgN.ext
    var epubDoc = deepClone(doc);
    for (var i = 0; i < epubDoc.blocks.length; i++) {
      var b = epubDoc.blocks[i];
      if (b.t === "img") {
        var parsed = parseDataUri(b.src);
        if (parsed) {
          var fname = "images/img" + (mediaFiles.length + 1) + "." + parsed.ext;
          mediaFiles.push({ path: "OEBPS/" + fname, bytes: parsed.bytes });
          imgManifest.push('<item id="img' + mediaFiles.length + '" href="' + fname + '" media-type="' + parsed.mime + '"/>');
          b.src = fname;
        }
      }
    }

    var bodyXhtml = docToHtmlBody(epubDoc, { wordOmml: false });
    var tocItems = extractToc(epubDoc, 3);
    var navLis = tocItems.length
      ? tocItems.map(function (it) {
          return '<li><a href="chapter1.xhtml#' + escapeXml(it.id) + '">' + escapeXml(it.text) + "</a></li>";
        }).join("\n")
      : '<li><a href="chapter1.xhtml">' + escapeXml(title) + "</a></li>";

    var containerXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n' +
      '  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n' +
      "</container>";

    var opfXml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">\n' +
      '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
      '    <dc:identifier id="pub-id">' + escapeXml(bookId) + "</dc:identifier>\n" +
      "    <dc:title>" + escapeXml(title) + "</dc:title>\n" +
      "    <dc:language>" + escapeXml(lang) + "</dc:language>\n" +
      '    <meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z$/, "Z") + "</meta>\n" +
      "  </metadata>\n" +
      "  <manifest>\n" +
      '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n' +
      '    <item id="css" href="styles.css" media-type="text/css"/>\n' +
      '    <item id="chap1" href="chapter1.xhtml" media-type="application/xhtml+xml" properties="mathml"/>\n' +
      imgManifest.map(function (x) { return "    " + x; }).join("\n") + "\n" +
      "  </manifest>\n" +
      '  <spine><itemref idref="chap1"/></spine>\n' +
      "</package>";

    var navXhtml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">\n' +
      "<head><title>" + escapeXml(title) + "</title></head>\n<body>\n" +
      '<nav epub:type="toc" id="toc"><h1>' + escapeXml(title) + "</h1><ol>\n" + navLis + "\n</ol></nav>\n</body>\n</html>";

    var chapXhtml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml">\n<head><title>' + escapeXml(title) + '</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>\n' +
      "<body>\n" + bodyXhtml + "\n</body>\n</html>";

    var epubCss = "body{font-family:serif;line-height:1.6;margin:1em}h1,h2,h3{color:#4C5E70}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px}";

    var zip = new ZipWriter();
    // EPUB spec: mimetype MUST be first entry, stored uncompressed
    zip.addFile("mimetype", "application/epub+zip");
    zip.addFile("META-INF/container.xml", containerXml);
    zip.addFile("OEBPS/content.opf", opfXml);
    zip.addFile("OEBPS/nav.xhtml", navXhtml);
    zip.addFile("OEBPS/styles.css", epubCss);
    zip.addFile("OEBPS/chapter1.xhtml", chapXhtml);
    for (var mi = 0; mi < mediaFiles.length; mi++) {
      zip.addFile(mediaFiles[mi].path, mediaFiles[mi].bytes);
    }
    return zip.build();
  }

  function importEpub(bytes) {
    var files = readZip(bytes);
    var chapBytes = files["OEBPS/chapter1.xhtml"];
    if (!chapBytes) {
      // Fallback: find first xhtml chapter
      var keys = Object.keys(files);
      for (var k = 0; k < keys.length; k++) {
        if (/\.xhtml$/i.test(keys[k]) && !/nav\.xhtml$/i.test(keys[k])) {
          chapBytes = files[keys[k]];
          break;
        }
      }
    }
    if (!chapBytes) return { v: DOC_VERSION, blocks: [] };
    var doc = importHTML(utf8Decode(chapBytes));
    // Re-hydrate embedded images back to data URIs
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t === "img" && b.src && !b.src.startsWith("data:")) {
        var imgBytes = files["OEBPS/" + b.src] || files[b.src];
        if (imgBytes) {
          var ext = b.src.split(".").pop().toLowerCase();
          var mime = ext === "jpg" ? "image/jpeg" : ("image/" + ext);
          b.src = "data:" + mime + ";base64," + bytesToBase64(imgBytes);
        }
      }
    }
    return doc;
  }

  // =========================================================================
  // 6. CLIPBOARD INTEROP (RTF, TSV, WORD, PPT, EXCEL, WEB, MARKDOWN)
  // =========================================================================

  function escapeRtf(str) {
    var out = "";
    str = String(str || "");
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c === 92) out += "\\\\";
      else if (c === 123) out += "\\{";
      else if (c === 125) out += "\\}";
      else if (c === 10) out += "\\line ";
      else if (c < 128) out += str[i];
      else {
        var signed = c > 32767 ? c - 65536 : c;
        out += "\\u" + signed + "?";
      }
    }
    return out;
  }

  function runsToRtf(runs) {
    if (!Array.isArray(runs)) return "";
    return runs.map(function (r) {
      if (!r) return "";
      if (r.m) return "{\\i " + escapeRtf(r.m) + "}";
      var txt = escapeRtf(r.s || "");
      var pre = "";
      if (r.b) pre += "\\b ";
      if (r.i) pre += "\\i ";
      if (r.u) pre += "\\ul ";
      if (r.x) pre += "\\strike ";
      if (r.k) pre += "\\f1 ";
      return pre ? "{" + pre + txt + "}" : txt;
    }).join("");
  }

  function docToRTF(doc) {
    doc = normalizeDoc(doc);
    var parts = [
      "{\\rtf1\\ansi\\ansicpg65001\\deff0",
      "{\\fonttbl{\\f0 Segoe UI;}{\\f1 Consolas;}}",
      "\\uc1 "
    ];
    var olIdx = 0;
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t !== "ol") olIdx = 0;
      if (b.t === "h1") parts.push("\\pard\\fs36\\b " + runsToRtf(b.r) + "\\b0\\fs22\\par");
      else if (b.t === "h2") parts.push("\\pard\\fs30\\b " + runsToRtf(b.r) + "\\b0\\fs22\\par");
      else if (b.t === "h3") parts.push("\\pard\\fs26\\b " + runsToRtf(b.r) + "\\b0\\fs22\\par");
      else if (b.t === "ul") parts.push("\\pard\\li360 \\u8226? " + runsToRtf(b.r) + "\\par");
      else if (b.t === "ol") { olIdx++; parts.push("\\pard\\li360 " + olIdx + ". " + runsToRtf(b.r) + "\\par"); }
      else if (b.t === "todo") parts.push("\\pard\\li360 " + (b.checked ? "\\u9745? " : "\\u9744? ") + runsToRtf(b.r) + "\\par");
      else if (b.t === "quote" || b.t === "note") parts.push("\\pard\\li540\\i " + runsToRtf(b.r) + "\\i0\\par");
      else if (b.t === "code") parts.push("\\pard\\f1\\fs20 " + escapeRtf(runsToPlainText(b.r)) + "\\f0\\fs22\\par");
      else if (b.t === "math") parts.push("\\pard\\qc\\i " + escapeRtf(b.tex || runsToPlainText(b.r)) + "\\i0\\par");
      else if (b.t === "hr") parts.push("\\pard\\brdrb\\brdrs\\par");
      else if (b.t === "table") {
        var rows = b.rows || [];
        for (var ri = 0; ri < rows.length; ri++) {
          var cols = rows[ri].length;
          var def = "\\trowd";
          for (var ci = 0; ci < cols; ci++) def += "\\cellx" + ((ci + 1) * 2400);
          var cells = rows[ri].map(function (c) { return "\\intbl " + runsToRtf(c.r) + "\\cell"; }).join("");
          parts.push(def + cells + "\\row");
        }
      } else {
        parts.push("\\pard " + runsToRtf(b.r) + "\\par");
      }
    }
    parts.push("}");
    return parts.join("\n");
  }

  function decodeRtfUnicode(str) {
    return str.replace(/\\u(-?\d+)\??/g, function (_m, n) {
      var cp = parseInt(n, 10);
      if (cp < 0) cp += 65536;
      return String.fromCharCode(cp);
    });
  }

  function rtfToDoc(rtf) {
    var s = String(rtf || "");
    // Strip fonttbl/colortbl groups
    s = s.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info)[\s\S]*?\}\s*\}/g, "");
    s = s.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info)[^{}]*\}/g, "");
    var rawLines = s.split(/\\par\b|\\row\b/);
    var blocks = [];
    for (var i = 0; i < rawLines.length; i++) {
      var chunk = rawLines[i].trim();
      if (!chunk || chunk === "}") continue;
      if (chunk.indexOf("\\cell") !== -1) {
        var rawCells = chunk.split(/\\cell\b/);
        var row = [];
        for (var ci = 0; ci < rawCells.length; ci++) {
          var ct = decodeRtfUnicode(rawCells[ci]).replace(/\\[a-z]+-?\d*\s?/gi, "").replace(/[{}]/g, "").trim();
          if (ct || ci < rawCells.length - 1) row.push({ r: [{ s: ct }] });
        }
        if (row.length) {
          if (blocks.length && blocks[blocks.length - 1].t === "table") {
            blocks[blocks.length - 1].rows.push(row);
          } else {
            blocks.push({ id: uid("b"), t: "table", headerRow: true, rows: [row], r: [] });
          }
        }
        continue;
      }
      var t = "p";
      if (/\\fs36\b/.test(chunk)) t = "h1";
      else if (/\\fs30\b/.test(chunk)) t = "h2";
      else if (/\\fs26\b/.test(chunk)) t = "h3";
      var clean = decodeRtfUnicode(chunk)
        .replace(/\\line\b\s?/g, "\n")
        .replace(/\\[a-z]+-?\d*\s?/gi, "")
        .replace(/[{}]/g, "")
        .trim();
      if (!clean) continue;
      if (clean.startsWith("\u2022 ")) {
        blocks.push({ id: uid("b"), t: "ul", r: [{ s: clean.slice(2) }] });
      } else if (/^\d+\.\s+/.test(clean)) {
        blocks.push({ id: uid("b"), t: "ol", r: [{ s: clean.replace(/^\d+\.\s+/, "") }] });
      } else if (clean.startsWith("\u2611 ") || clean.startsWith("\u2610 ")) {
        blocks.push({ id: uid("b"), t: "todo", checked: clean.startsWith("\u2611"), r: [{ s: clean.slice(2) }] });
      } else {
        blocks.push({ id: uid("b"), t: t, r: [{ s: clean }] });
      }
    }
    return { v: DOC_VERSION, blocks: blocks };
  }

  function docToTSV(doc) {
    doc = normalizeDoc(doc);
    var lines = [];
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t === "table") {
        var rows = b.rows || [];
        for (var ri = 0; ri < rows.length; ri++) {
          lines.push(rows[ri].map(function (c) {
            return runsToPlainText(c.r).replace(/[\t\r\n]+/g, " ");
          }).join("\t"));
        }
      } else if (b.t !== "hr" && b.t !== "toc") {
        lines.push(runsToPlainText(b.r).replace(/[\t\r\n]+/g, " "));
      }
    }
    return lines.join("\n");
  }

  function tsvToDoc(tsv) {
    var lines = String(tsv || "").replace(/\r\n/g, "\n").split("\n").filter(function (l) { return l.trim().length > 0; });
    var hasTabs = lines.some(function (l) { return l.indexOf("\t") !== -1; });
    if (!hasTabs) return importMarkdown(tsv);
    var rows = lines.map(function (ln) {
      return ln.split("\t").map(function (cell) {
        return { r: [{ s: cell.trim() }] };
      });
    });
    return { v: DOC_VERSION, blocks: [{ id: uid("b"), t: "table", headerRow: true, rows: rows, r: [] }] };
  }

  function exportClipboard(doc, target) {
    doc = normalizeDoc(doc);
    target = (target || "all").toLowerCase();
    var plain = docToPlainText(doc);
    var md = exportMarkdown(doc);
    var tsv = docToTSV(doc);
    var rtf = docToRTF(doc);
    var wordHtml = "<!DOCTYPE html><html><body>" + docToHtmlBody(doc, { wordOmml: true }) + "</body></html>";
    var webHtml = "<!DOCTYPE html><html><body>" + docToHtmlBody(doc, { wordOmml: false }) + "</body></html>";

    // First math expression if any
    var firstMath = "";
    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      if (b.t === "math") { firstMath = math.latexToMathML(b.tex || runsToPlainText(b.r), { display: true }); break; }
      for (var ri = 0; ri < (b.r || []).length; ri++) {
        if (b.r[ri].m) { firstMath = math.latexToMathML(b.r[ri].m, { display: false }); break; }
      }
      if (firstMath) break;
    }

    if (target === "word") {
      return { target: "word", "text/html": wordHtml, "text/rtf": rtf, "text/plain": plain };
    }
    if (target === "powerpoint") {
      return { target: "powerpoint", "text/html": webHtml, "text/rtf": rtf, "text/plain": plain };
    }
    if (target === "excel") {
      return { target: "excel", "text/tab-separated-values": tsv, "text/html": webHtml, "text/plain": tsv };
    }
    if (target === "web") {
      var res = { target: "web", "text/html": webHtml, "text/plain": plain };
      if (firstMath) res["application/mathml+xml"] = firstMath;
      return res;
    }
    if (target === "markdown") {
      return { target: "markdown", "text/markdown": md, "text/plain": md };
    }
    var all = {
      target: "all",
      "text/html": wordHtml,
      "text/rtf": rtf,
      "text/tab-separated-values": tsv,
      "text/markdown": md,
      "text/plain": plain
    };
    if (firstMath) all["application/mathml+xml"] = firstMath;
    return all;
  }

  function importClipboard(payload) {
    if (!payload) return { v: DOC_VERSION, blocks: [] };
    if (typeof payload === "string") {
      var trimmed = payload.trim();
      if (trimmed.startsWith("{\\rtf")) return rtfToDoc(trimmed);
      if (/<math[\s>]/i.test(trimmed) && !/<(html|body|p|h1|table|div)/i.test(trimmed)) {
        var tex = math.mathmlToLatex(trimmed);
        return { v: DOC_VERSION, blocks: [{ id: uid("b"), t: "math", tex: tex, r: [{ s: "", m: tex }] }] };
      }
      if (/<m:oMath/i.test(trimmed) && !/<(html|body|p|h1|table|div)/i.test(trimmed)) {
        var tex2 = math.ommlToLatex(trimmed);
        return { v: DOC_VERSION, blocks: [{ id: uid("b"), t: "math", tex: tex2, r: [{ s: "", m: tex2 }] }] };
      }
      if (/<(html|body|h1|h2|h3|p|ul|ol|table|img|blockquote|pre)\b/i.test(trimmed)) {
        return importHTML(trimmed);
      }
      if (trimmed.indexOf("\t") !== -1) return tsvToDoc(trimmed);
      return importMarkdown(trimmed);
    }
    var html = payload["text/html"] || payload.html;
    if (html && html.trim()) return importHTML(html);
    var mml = payload["application/mathml+xml"] || payload.mathml;
    if (mml && mml.trim()) {
      var mtex = math.mathmlToLatex(mml);
      return { v: DOC_VERSION, blocks: [{ id: uid("b"), t: "math", tex: mtex, r: [{ s: "", m: mtex }] }] };
    }
    var rtf = payload["text/rtf"] || payload.rtf;
    if (rtf && rtf.trim()) return rtfToDoc(rtf);
    var tsv = payload["text/tab-separated-values"] || payload.tsv;
    if (tsv && tsv.trim()) return tsvToDoc(tsv);
    var md = payload["text/markdown"] || payload.markdown;
    if (md && md.trim()) return importMarkdown(md);
    var text = payload["text/plain"] || payload.text || "";
    return importClipboard(text);
  }

  // =========================================================================
  // 7. PRINT & PDF SETTINGS + SVG & CANVAS draw(ctx, obj)
  // =========================================================================

  var PAPER_SIZES_MM = {
    A4: { w: 210, h: 297 },
    Letter: { w: 215.9, h: 279.4 },
    B5: { w: 176, h: 250 }
  };

  var DEFAULT_PRINT_SETTINGS = {
    paper: "A4",
    orientation: "portrait",
    headerLeft: "{title}",
    headerCenter: "",
    headerRight: "{date}",
    footerLeft: "",
    footerCenter: "{page} / {pages}",
    footerRight: "",
    showPageNumbers: true,
    pageNumberFormat: "1 / N",
    includeToc: false,
    nup: 1,
    removeGrid: true,
    bindingEdge: "none",
    bindingMarginMm: 15,
    marginsMm: { top: 20, right: 18, bottom: 20, left: 18 }
  };

  function normalizePrintSettings(raw) {
    var s = deepClone(DEFAULT_PRINT_SETTINGS);
    if (!raw || typeof raw !== "object") return s;
    if (PAPER_SIZES_MM[raw.paper]) s.paper = raw.paper;
    if (raw.orientation === "landscape" || raw.orientation === "portrait") s.orientation = raw.orientation;
    if (typeof raw.headerLeft === "string") s.headerLeft = raw.headerLeft;
    if (typeof raw.headerCenter === "string") s.headerCenter = raw.headerCenter;
    if (typeof raw.headerRight === "string") s.headerRight = raw.headerRight;
    if (typeof raw.footerLeft === "string") s.footerLeft = raw.footerLeft;
    if (typeof raw.footerCenter === "string") s.footerCenter = raw.footerCenter;
    if (typeof raw.footerRight === "string") s.footerRight = raw.footerRight;
    if (typeof raw.showPageNumbers === "boolean") s.showPageNumbers = raw.showPageNumbers;
    if (raw.pageNumberFormat === "1" || raw.pageNumberFormat === "1 / N" || raw.pageNumberFormat === "roman") {
      s.pageNumberFormat = raw.pageNumberFormat;
    }
    if (typeof raw.includeToc === "boolean") s.includeToc = raw.includeToc;
    if (raw.nup === 1 || raw.nup === 2 || raw.nup === 4) s.nup = raw.nup;
    if (typeof raw.removeGrid === "boolean") s.removeGrid = raw.removeGrid;
    if (raw.bindingEdge === "none" || raw.bindingEdge === "left" || raw.bindingEdge === "right" || raw.bindingEdge === "top") {
      s.bindingEdge = raw.bindingEdge;
    }
    if (typeof raw.bindingMarginMm === "number" && raw.bindingMarginMm >= 0 && raw.bindingMarginMm <= 40) {
      s.bindingMarginMm = raw.bindingMarginMm;
    }
    if (raw.marginsMm && typeof raw.marginsMm === "object") {
      ["top", "right", "bottom", "left"].forEach(function (k) {
        if (typeof raw.marginsMm[k] === "number" && raw.marginsMm[k] >= 5 && raw.marginsMm[k] <= 50) {
          s.marginsMm[k] = raw.marginsMm[k];
        }
      });
    }
    return s;
  }

  function toRoman(num) {
    var vals = [1000,900,500,400,100,90,50,40,10,9,5,4,1];
    var syms = ["M","CM","D","CD","C","XC","L","XL","X","IX","V","IV","I"];
    var n = Math.max(1, Math.floor(num));
    var out = "";
    for (var i = 0; i < vals.length; i++) {
      while (n >= vals[i]) { out += syms[i]; n -= vals[i]; }
    }
    return out;
  }

  function formatPrintToken(tpl, ctx) {
    if (!tpl) return "";
    var pStr = ctx.format === "roman" ? toRoman(ctx.page) : String(ctx.page);
    var totalStr = ctx.format === "roman" ? toRoman(ctx.pages) : String(ctx.pages);
    return String(tpl)
      .replace(/\{title\}/g, ctx.title || "")
      .replace(/\{date\}/g, ctx.date || "")
      .replace(/\{page\}/g, pStr)
      .replace(/\{pages\}/g, totalStr);
  }

  function effectiveMargins(settings) {
    var m = deepClone(settings.marginsMm);
    if (settings.bindingEdge === "left") m.left += settings.bindingMarginMm;
    else if (settings.bindingEdge === "right") m.right += settings.bindingMarginMm;
    else if (settings.bindingEdge === "top") m.top += settings.bindingMarginMm;
    return m;
  }

  function generatePrintCSS(settings) {
    settings = normalizePrintSettings(settings);
    var m = effectiveMargins(settings);
    var orient = settings.nup === 2 ? "landscape" : settings.orientation;
    var lines = [
      "@page {",
      "  size: " + settings.paper + " " + orient + ";",
      "  margin: " + m.top + "mm " + m.right + "mm " + m.bottom + "mm " + m.left + "mm;",
      "}",
      "@media print {",
      settings.removeGrid
        ? "  body, .ab-page-sheet, .ab-page { background: #ffffff !important; background-image: none !important; }"
        : "  .ab-page { background-image: linear-gradient(to right, rgba(76,94,112,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(76,94,112,0.12) 1px, transparent 1px); background-size: 16px 16px; }",
      "  .ab-sheet { page-break-after: always; break-after: page; }",
      "  .ab-sheet:last-child { page-break-after: auto; break-after: auto; }",
      "}"
    ];
    if (settings.nup === 2) {
      lines.push(".ab-sheet-nup2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }");
    } else if (settings.nup === 4) {
      lines.push(".ab-sheet-nup4 { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 5mm; }");
    }
    return lines.join("\n");
  }

  function createPreviewObject(doc, settings) {
    doc = normalizeDoc(doc);
    settings = normalizePrintSettings(settings);
    var base = PAPER_SIZES_MM[settings.paper] || PAPER_SIZES_MM.A4;
    var isLand = settings.nup === 2 || settings.orientation === "landscape";
    var sheetW = isLand ? base.h : base.w;
    var sheetH = isLand ? base.w : base.h;
    var margins = effectiveMargins(settings);
    var title = docTitle(doc);
    var today = new Date().toISOString().slice(0, 10);

    var blocks = doc.blocks.slice();
    if (settings.includeToc && !blocks.some(function (b) { return b.t === "toc"; })) {
      blocks.unshift({ id: "auto_toc", t: "toc", maxDepth: 3, r: [] });
    }

    // Group blocks into logical pages (approx 7 blocks per page for preview pagination)
    var perPage = 7;
    var pages = [];
    for (var i = 0; i < Math.max(1, blocks.length); i += perPage) {
      var slice = blocks.slice(i, i + perPage);
      pages.push({
        pageNum: pages.length + 1,
        blocks: slice.map(function (b) {
          return {
            t: b.t,
            text: b.t === "toc" ? "TOC" : (b.t === "hr" ? "" : runsToPlainText(b.r).slice(0, 48))
          };
        })
      });
    }
    var totalPages = pages.length;

    // Group logical pages into physical sheets based on nup (1, 2, 4)
    var sheets = [];
    for (var p = 0; p < pages.length; p += settings.nup) {
      var group = pages.slice(p, p + settings.nup).map(function (pg) {
        var ctx = { title: title, date: today, page: pg.pageNum, pages: totalPages, format: settings.pageNumberFormat };
        var footerC = settings.showPageNumbers ? formatPrintToken(settings.footerCenter, ctx) : "";
        return {
          pageNum: pg.pageNum,
          headerLeft: formatPrintToken(settings.headerLeft, ctx),
          headerCenter: formatPrintToken(settings.headerCenter, ctx),
          headerRight: formatPrintToken(settings.headerRight, ctx),
          footerLeft: formatPrintToken(settings.footerLeft, ctx),
          footerCenter: footerC,
          footerRight: formatPrintToken(settings.footerRight, ctx),
          blocks: pg.blocks
        };
      });
      sheets.push({ sheetIndex: sheets.length + 1, pages: group });
    }

    return {
      kind: "print-preview",
      paper: settings.paper,
      sheetW: sheetW,
      sheetH: sheetH,
      nup: settings.nup,
      removeGrid: settings.removeGrid,
      bindingEdge: settings.bindingEdge,
      bindingMarginMm: settings.bindingMarginMm,
      marginsMm: margins,
      totalPages: totalPages,
      sheets: sheets
    };
  }

  function buildPrintHTML(doc, settings) {
    doc = normalizeDoc(doc);
    settings = normalizePrintSettings(settings);
    var preview = createPreviewObject(doc, settings);
    var css = generatePrintCSS(settings);
    var workDoc = deepClone(doc);
    if (settings.includeToc && !workDoc.blocks.some(function (b) { return b.t === "toc"; })) {
      workDoc.blocks.unshift({ id: "auto_toc", t: "toc", maxDepth: 3, r: [] });
    }
    var nupClass = settings.nup === 2 ? " ab-sheet-nup2" : (settings.nup === 4 ? " ab-sheet-nup4" : "");
    var sheetHtml = preview.sheets.map(function (sh) {
      var pgs = sh.pages.map(function (pg) {
        var subDoc = { v: 1, blocks: workDoc.blocks.slice((pg.pageNum - 1) * 7, pg.pageNum * 7) };
        return '<div class="ab-page">' +
          '<header class="ab-ph"><span>' + escapeHtml(pg.headerLeft) + "</span><span>" + escapeHtml(pg.headerCenter) + "</span><span>" + escapeHtml(pg.headerRight) + "</span></header>" +
          '<div class="ab-pb">' + docToHtmlBody(subDoc) + "</div>" +
          '<footer class="ab-pf"><span>' + escapeHtml(pg.footerLeft) + "</span><span>" + escapeHtml(pg.footerCenter) + "</span><span>" + escapeHtml(pg.footerRight) + "</span></footer>" +
          "</div>";
      }).join("");
      return '<section class="ab-sheet' + nupClass + '">' + pgs + "</section>";
    }).join("\n");

    return '<!DOCTYPE html><html><head><meta charset="utf-8"/><title>' + escapeHtml(docTitle(doc)) + "</title><style>\n" +
      "body{font-family:system-ui,'Microsoft JhengHei',sans-serif;color:#1E2933;margin:0}\n" +
      ".ab-ph,.ab-pf{display:flex;justify-content:space-between;font-size:10pt;color:#5B6B7A;border-bottom:1px solid #D4DCE3;padding:4px 0}\n" +
      ".ab-pf{border-bottom:0;border-top:1px solid #D4DCE3;margin-top:12px}\n" +
      css + "\n</style></head><body>\n" + sheetHtml + "\n</body></html>";
  }

  // Dual rendering output 1: SVG string
  function renderPreviewSVG(previewObj, sheetIdx) {
    var obj = previewObj && previewObj.kind === "print-preview"
      ? previewObj
      : createPreviewObject(previewObj || {}, {});
    var sh = obj.sheets[sheetIdx || 0] || obj.sheets[0];
    var scale = 1.6;
    var W = Math.round(obj.sheetW * scale);
    var H = Math.round(obj.sheetH * scale);
    var parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '">',
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#FFFFFF" stroke="#4C5E70" stroke-width="1.5"/>'
    ];

    // Optional background grid when removeGrid is false
    if (!obj.removeGrid) {
      for (var gx = 16; gx < W; gx += 16) {
        parts.push('<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="' + H + '" stroke="#D4DCE3" stroke-width="0.6"/>');
      }
      for (var gy = 16; gy < H; gy += 16) {
        parts.push('<line x1="0" y1="' + gy + '" x2="' + W + '" y2="' + gy + '" stroke="#D4DCE3" stroke-width="0.6"/>');
      }
    }

    // Binding edge shading
    var bm = Math.round(obj.bindingMarginMm * scale);
    if (obj.bindingEdge === "left" && bm > 0) {
      parts.push('<rect x="0" y="0" width="' + bm + '" height="' + H + '" fill="#4C5E70" fill-opacity="0.14"/>');
    } else if (obj.bindingEdge === "right" && bm > 0) {
      parts.push('<rect x="' + (W - bm) + '" y="0" width="' + bm + '" height="' + H + '" fill="#4C5E70" fill-opacity="0.14"/>');
    } else if (obj.bindingEdge === "top" && bm > 0) {
      parts.push('<rect x="0" y="0" width="' + W + '" height="' + bm + '" fill="#4C5E70" fill-opacity="0.14"/>');
    }

    // Compute n-up cell rectangles
    var cols = obj.nup === 1 ? 1 : 2;
    var rows = obj.nup === 4 ? 2 : 1;
    var pad = 12;
    var cellW = (W - pad * (cols + 1)) / cols;
    var cellH = (H - pad * (rows + 1)) / rows;

    if (sh) {
      for (var pi = 0; pi < sh.pages.length; pi++) {
        var pg = sh.pages[pi];
        var col = pi % cols;
        var row = Math.floor(pi / cols);
        var x = pad + col * (cellW + pad);
        var y = pad + row * (cellH + pad);
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + cellW.toFixed(1) + '" height="' + cellH.toFixed(1) + '" fill="none" stroke="#A4B3C2" stroke-dasharray="3,2"/>');
        // Header
        parts.push('<text x="' + (x + 6).toFixed(1) + '" y="' + (y + 12).toFixed(1) + '" font-size="8" fill="#5B6B7A" font-family="sans-serif">' + escapeXml(pg.headerLeft) + "</text>");
        parts.push('<text x="' + (x + cellW - 6).toFixed(1) + '" y="' + (y + 12).toFixed(1) + '" font-size="8" fill="#5B6B7A" font-family="sans-serif" text-anchor="end">' + escapeXml(pg.headerRight) + "</text>");
        // Content lines
        var ly = y + 28;
        for (var bi = 0; bi < pg.blocks.length && ly < y + cellH - 18; bi++) {
          var bl = pg.blocks[bi];
          var fz = bl.t === "h1" ? 11 : (bl.t === "h2" ? 9.5 : 8);
          var fw = (bl.t === "h1" || bl.t === "h2") ? "bold" : "normal";
          parts.push('<text x="' + (x + 8).toFixed(1) + '" y="' + ly.toFixed(1) + '" font-size="' + fz + '" font-weight="' + fw + '" fill="#1E2933" font-family="sans-serif">' + escapeXml(bl.text.slice(0, 34)) + "</text>");
          ly += fz + 8;
        }
        // Footer
        parts.push('<text x="' + (x + cellW / 2).toFixed(1) + '" y="' + (y + cellH - 6).toFixed(1) + '" font-size="8" fill="#5B6B7A" font-family="sans-serif" text-anchor="middle">' + escapeXml(pg.footerCenter) + "</text>");
      }
    }

    parts.push("</svg>");
    return parts.join("");
  }

  // Dual rendering output 2: Canvas draw(ctx, obj)
  function draw(ctx, obj, sheetIdx) {
    if (!ctx) return;
    var preview = obj && obj.kind === "print-preview" ? obj : createPreviewObject(obj || {}, {});
    var sh = preview.sheets[sheetIdx || 0] || preview.sheets[0];
    var scale = 1.6;
    var W = Math.round(preview.sheetW * scale);
    var H = Math.round(preview.sheetH * scale);

    ctx.save();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#4C5E70";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, W, H);

    if (!preview.removeGrid) {
      ctx.strokeStyle = "#D4DCE3";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (var gx = 16; gx < W; gx += 16) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
      for (var gy = 16; gy < H; gy += 16) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
      ctx.stroke();
    }

    var bm = Math.round(preview.bindingMarginMm * scale);
    if (preview.bindingEdge !== "none" && bm > 0) {
      ctx.fillStyle = "rgba(76, 94, 112, 0.14)";
      if (preview.bindingEdge === "left") ctx.fillRect(0, 0, bm, H);
      else if (preview.bindingEdge === "right") ctx.fillRect(W - bm, 0, bm, H);
      else if (preview.bindingEdge === "top") ctx.fillRect(0, 0, W, bm);
    }

    var cols = preview.nup === 1 ? 1 : 2;
    var rows = preview.nup === 4 ? 2 : 1;
    var pad = 12;
    var cellW = (W - pad * (cols + 1)) / cols;
    var cellH = (H - pad * (rows + 1)) / rows;

    if (sh) {
      for (var pi = 0; pi < sh.pages.length; pi++) {
        var pg = sh.pages[pi];
        var col = pi % cols;
        var row = Math.floor(pi / cols);
        var x = pad + col * (cellW + pad);
        var y = pad + row * (cellH + pad);

        ctx.strokeStyle = "#A4B3C2";
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, cellW, cellH);

        ctx.fillStyle = "#5B6B7A";
        ctx.font = "8px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(pg.headerLeft || "", x + 6, y + 12);
        ctx.textAlign = "right";
        ctx.fillText(pg.headerRight || "", x + cellW - 6, y + 12);

        var ly = y + 28;
        ctx.fillStyle = "#1E2933";
        ctx.textAlign = "left";
        for (var bi = 0; bi < pg.blocks.length && ly < y + cellH - 18; bi++) {
          var bl = pg.blocks[bi];
          var fz = bl.t === "h1" ? 11 : (bl.t === "h2" ? 9.5 : 8);
          ctx.font = ((bl.t === "h1" || bl.t === "h2") ? "bold " : "") + fz + "px sans-serif";
          ctx.fillText((bl.text || "").slice(0, 34), x + 8, ly);
          ly += fz + 8;
        }

        ctx.fillStyle = "#5B6B7A";
        ctx.font = "8px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(pg.footerCenter || "", x + cellW / 2, y + cellH - 6);
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // 8. 20 BILINGUAL TEMPLATES + CUSTOM TEMPLATES & SNIPPETS
  // =========================================================================

  function makeTpl(id, cat, zhTitle, enTitle, zhDesc, enDesc, zhBlocks, enBlocks) {
    return {
      id: id,
      category: cat,
      builtin: true,
      title: { zh: zhTitle, en: enTitle },
      desc: { zh: zhDesc, en: enDesc },
      doc: {
        zh: { v: DOC_VERSION, title: zhTitle, blocks: zhBlocks },
        en: { v: DOC_VERSION, title: enTitle, blocks: enBlocks }
      }
    };
  }

  function bH1(s) { return { id: uid("t"), t: "h1", r: [{ s: s }] }; }
  function bH2(s) { return { id: uid("t"), t: "h2", r: [{ s: s }] }; }
  function bP(s) { return { id: uid("t"), t: "p", r: [{ s: s }] }; }
  function bUl(s) { return { id: uid("t"), t: "ul", r: [{ s: s }] }; }
  function bTodo(s) { return { id: uid("t"), t: "todo", checked: false, r: [{ s: s }] }; }
  function bQuote(s) { return { id: uid("t"), t: "quote", r: [{ s: s }] }; }
  function bCode(lang, s) { return { id: uid("t"), t: "code", lang: lang, r: [{ s: s }] }; }
  function bMath(tex) { return { id: uid("t"), t: "math", tex: tex, r: [{ s: "", m: tex }] }; }
  function bTbl(rows) {
    return {
      id: uid("t"), t: "table", headerRow: true, r: [],
      rows: rows.map(function (r) { return r.map(function (c) { return { r: [{ s: c }] }; }); })
    };
  }

  var BUILTIN_TEMPLATES = [
    // 1. Meeting Minutes
    makeTpl("meeting", "work", "會議紀錄", "Meeting Minutes", "記錄議程、討論重點與待辦追蹤", "Agenda, key decisions, and action items",
      [bH1("會議紀錄：{{field:會議主題}}"), bP("日期：{{date}}　與會人員：{{field:與會人員}}"), bH2("議程與討論"), bUl("{{cursor}}"), bH2("決議事項"), bUl(""), bH2("後續行動"), bTodo("負責人：　期限：")],
      [bH1("Meeting Minutes: {{field:Topic}}"), bP("Date: {{date}} | Attendees: {{field:Attendees}}"), bH2("Agenda & Discussion"), bUl("{{cursor}}"), bH2("Decisions"), bUl(""), bH2("Action Items"), bTodo("Owner: | Due:")]
    ),
    // 2. Cornell Class Notes
    makeTpl("cornell", "study", "課堂筆記（康乃爾）", "Cornell Class Notes", "線索欄、筆記區與課後摘要", "Cue column, note-taking area, and summary",
      [bH1("課堂筆記：{{field:課程名稱}}"), bP("日期：{{date}}　主題：{{field:單元主題}}"), bTbl([["關鍵字與提問（線索欄）", "課堂重點筆記"], ["{{field:核心概念}}", "{{cursor}}"], ["延伸問題", ""]]), bH2("課後摘要"), bP("")],
      [bH1("Cornell Notes: {{field:Course}}"), bP("Date: {{date}} | Topic: {{field:Topic}}"), bTbl([["Cues & Questions", "Detailed Notes"], ["{{field:Key Concept}}", "{{cursor}}"], ["Follow-up", ""]]), bH2("Summary"), bP("")]
    ),
    // 3. Lab Report
    makeTpl("lab-report", "study", "實驗報告", "Lab Report", "實驗目的、器材、步驟、數據與誤差分析", "Objective, apparatus, data, and error analysis",
      [bH1("實驗報告：{{field:實驗名稱}}"), bP("日期：{{date}}　組別：{{field:組別}}"), bH2("一、實驗目的"), bP("{{cursor}}"), bH2("二、原理與公式"), bMath("\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i"), bH2("三、實驗數據"), bTbl([["次別", "量測值", "誤差"], ["1", "", ""], ["2", "", ""]]), bH2("四、結論與討論"), bP("")],
      [bH1("Lab Report: {{field:Experiment}}"), bP("Date: {{date}} | Group: {{field:Group}}"), bH2("1. Objective"), bP("{{cursor}}"), bH2("2. Theory & Formula"), bMath("\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i"), bH2("3. Data"), bTbl([["Trial", "Measurement", "Error"], ["1", "", ""], ["2", "", ""]]), bH2("4. Discussion & Conclusion"), bP("")]
    ),
    // 4. Book Review
    makeTpl("book-review", "reading", "讀書心得", "Book Review", "書目資訊、核心論點、佳句摘錄與個人反思", "Metadata, core thesis, quotes, and reflection",
      [bH1("讀書心得：《{{field:書名}}》"), bP("作者：{{field:作者}}　閱讀日期：{{date}}"), bH2("核心觀點"), bP("{{cursor}}"), bH2("佳句摘錄"), bQuote(""), bH2("個人反思與應用"), bUl("")],
      [bH1("Book Review: {{field:Book Title}}"), bP("Author: {{field:Author}} | Date: {{date}}"), bH2("Core Thesis"), bP("{{cursor}}"), bH2("Notable Quotes"), bQuote(""), bH2("Reflection & Takeaways"), bUl("")]
    ),
    // 5. Project Proposal
    makeTpl("project-proposal", "work", "專題企劃", "Project Proposal", "背景目標、範疇、時程里程碑與風險評估", "Background, scope, milestones, and risks",
      [bH1("專題企劃：{{field:專案名稱}}"), bP("提案人：{{field:提案人}}　日期：{{date}}"), bH2("背景與目標"), bP("{{cursor}}"), bH2("執行時程"), bTbl([["階段", "交付項目", "預計完成日"], ["第一階段", "", ""], ["第二階段", "", ""]]), bH2("風險與對策"), bUl("")],
      [bH1("Project Proposal: {{field:Project Name}}"), bP("Author: {{field:Author}} | Date: {{date}}"), bH2("Background & Goals"), bP("{{cursor}}"), bH2("Milestones"), bTbl([["Phase", "Deliverable", "Target Date"], ["Phase 1", "", ""], ["Phase 2", "", ""]]), bH2("Risks & Mitigation"), bUl("")]
    ),
    // 6. Weekly Plan
    makeTpl("weekly-plan", "plan", "週計畫", "Weekly Plan", "本週目標、每日排程與週末回顧", "Weekly goals, daily schedule, and review",
      [bH1("週計畫（{{date}}）"), bH2("本週首要目標"), bTodo("{{cursor}}"), bTodo(""), bH2("每日排程"), bTbl([["星期", "重點任務", "狀態"], ["週一", "", ""], ["週二", "", ""], ["週三", "", ""], ["週四", "", ""], ["週五", "", ""]]), bH2("本週回顧"), bP("")],
      [bH1("Weekly Plan ({{date}})"), bH2("Top Priorities"), bTodo("{{cursor}}"), bTodo(""), bH2("Daily Schedule"), bTbl([["Day", "Key Tasks", "Status"], ["Mon", "", ""], ["Tue", "", ""], ["Wed", "", ""], ["Thu", "", ""], ["Fri", "", ""]]), bH2("Weekly Review"), bP("")]
    ),
    // 7. Error Log
    makeTpl("error-log", "study", "錯題本", "Error Log", "題目、錯誤原因、正解推導與複習紀錄", "Problem, mistake cause, derivation, and review",
      [bH1("錯題本：{{field:科目}}"), bP("建立日期：{{date}}　章節：{{field:章節}}"), bH2("題目"), bP("{{cursor}}"), bH2("錯誤原因"), bUl("觀念釐清："), bH2("正確解法"), bMath("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"), bH2("複習檢核"), bTodo("三天後重做"), bTodo("一週後重做")],
      [bH1("Error Log: {{field:Subject}}"), bP("Date: {{date}} | Chapter: {{field:Chapter}}"), bH2("Problem"), bP("{{cursor}}"), bH2("Root Cause"), bUl("Concept gap:"), bH2("Correct Solution"), bMath("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"), bH2("Review Check"), bTodo("Retry in 3 days"), bTodo("Retry in 7 days")]
    ),
    // 8. Literature Review
    makeTpl("literature-review", "reading", "文獻整理", "Literature Review", "論文出處、研究方法、實驗結果與比較表", "Citation, methodology, results, and comparison",
      [bH1("文獻整理：{{field:研究主題}}"), bP("整理日期：{{date}}"), bH2("文獻比較表"), bTbl([["作者／年份", "研究方法", "主要貢獻", "限制"], ["{{field:作者年份}}", "{{cursor}}", "", ""]]), bH2("綜合評述"), bP("")],
      [bH1("Literature Review: {{field:Research Topic}}"), bP("Date: {{date}}"), bH2("Comparison Matrix"), bTbl([["Author / Year", "Method", "Key Contribution", "Limitations"], ["{{field:Author Year}}", "{{cursor}}", "", ""]]), bH2("Synthesis"), bP("")]
    ),
    // 9. Coding Notes
    makeTpl("coding-notes", "tech", "程式筆記", "Coding Notes", "問題描述、程式碼範例、複雜度與注意事項", "Problem, snippet, complexity, and caveats",
      [bH1("程式筆記：{{field:技術主題}}"), bP("語言：{{field:程式語言|JavaScript}}　日期：{{date}}"), bH2("核心概念"), bP("{{cursor}}"), bH2("程式碼範例"), bCode("javascript", "function example(x) {\n  return x;\n}"), bH2("時間與空間複雜度"), bUl("時間複雜度："), bUl("空間複雜度：")],
      [bH1("Coding Notes: {{field:Topic}}"), bP("Language: {{field:Language|JavaScript}} | Date: {{date}}"), bH2("Core Concept"), bP("{{cursor}}"), bH2("Code Example"), bCode("javascript", "function example(x) {\n  return x;\n}"), bH2("Complexity"), bUl("Time:"), bUl("Space:")]
    ),
    // 10. Resume
    makeTpl("resume", "career", "履歷", "Resume", "聯絡方式、學經歷、專長技能與代表作品", "Contact, education, experience, skills, projects",
      [bH1("{{field:姓名}}"), bP("電子郵件：{{field:Email}}　電話：{{field:電話}}"), bH2("專業摘要"), bP("{{cursor}}"), bH2("工作經歷"), bUl("公司名稱｜職稱（年份）"), bH2("學歷"), bUl("學校名稱｜系所（年份）"), bH2("技能專長"), bUl("")],
      [bH1("{{field:Full Name}}"), bP("Email: {{field:Email}} | Phone: {{field:Phone}}"), bH2("Summary"), bP("{{cursor}}"), bH2("Experience"), bUl("Company | Role (Year)"), bH2("Education"), bUl("University | Degree (Year)"), bH2("Skills"), bUl("")]
    ),
    // 11. Daily Checklist
    makeTpl("daily-todo", "plan", "每日待辦", "Daily Checklist", "今日三大重點、時間區塊與日終檢核", "Top 3 tasks, time blocks, and end-of-day check",
      [bH1("每日待辦（{{date}}）"), bH2("今日首要三件事"), bTodo("{{cursor}}"), bTodo(""), bTodo(""), bH2("備忘與隨記"), bP("")],
      [bH1("Daily Checklist ({{date}})"), bH2("Top 3 Priorities"), bTodo("{{cursor}}"), bTodo(""), bTodo(""), bH2("Notes"), bP("")]
    ),
    // 12. Project Retrospective
    makeTpl("retrospective", "work", "專案復盤", "Project Retrospective", "做得好、待改進與下次行動項目", "What went well, improvements, and next actions",
      [bH1("專案復盤：{{field:專案名稱}}"), bP("日期：{{date}}"), bH2("順利之處"), bUl("{{cursor}}"), bH2("待改進之處"), bUl(""), bH2("改進行動"), bTodo("")],
      [bH1("Retrospective: {{field:Project}}"), bP("Date: {{date}}"), bH2("What Went Well"), bUl("{{cursor}}"), bH2("What Could Improve"), bUl(""), bH2("Action Items"), bTodo("")]
    ),
    // 13. Interview Notes
    makeTpl("interview", "work", "訪談紀錄", "Interview Notes", "受訪者背景、訪談問題與洞察歸納", "Interviewee profile, questions, and insights",
      [bH1("訪談紀錄：{{field:受訪者}}"), bP("日期：{{date}}　主題：{{field:主題}}"), bH2("訪談提綱與回覆"), bUl("{{cursor}}"), bH2("關鍵洞察"), bQuote("")],
      [bH1("Interview Notes: {{field:Interviewee}}"), bP("Date: {{date}} | Topic: {{field:Topic}}"), bH2("Questions & Responses"), bUl("{{cursor}}"), bH2("Key Insights"), bQuote("")]
    ),
    // 14. Paper Outline
    makeTpl("paper-outline", "study", "論文大綱", "Paper Outline", "摘要、緒論、方法、實驗與結論架構", "Abstract, intro, method, evaluation, conclusion",
      [bH1("論文大綱：{{field:論文題目}}"), bH2("摘要"), bP("{{cursor}}"), bH2("一、緒論"), bUl("研究動機"), bH2("二、研究方法"), bUl("系統架構"), bH2("三、實驗評估"), bUl("評估指標"), bH2("四、結論"), bP("")],
      [bH1("Paper Outline: {{field:Title}}"), bH2("Abstract"), bP("{{cursor}}"), bH2("1. Introduction"), bUl("Motivation"), bH2("2. Methodology"), bUl("Architecture"), bH2("3. Evaluation"), bUl("Metrics"), bH2("4. Conclusion"), bP("")]
    ),
    // 15. Exam Review
    makeTpl("exam-review", "study", "考前總複習", "Exam Review", "考試範圍、重點公式與考前檢核清單", "Exam scope, key formulas, and review checklist",
      [bH1("考前總複習：{{field:科目名稱}}"), bP("考試日期：{{field:考試日期|{{date}}}}"), bH2("重點章節檢核"), bTodo("{{cursor}}"), bH2("必考公式"), bMath("\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)"), bH2("易錯提醒"), bUl("")],
      [bH1("Exam Review: {{field:Subject}}"), bP("Exam Date: {{field:Exam Date|{{date}}}}"), bH2("Chapter Checklist"), bTodo("{{cursor}}"), bH2("Key Formulas"), bMath("\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)"), bH2("Common Pitfalls"), bUl("")]
    ),
    // 16. Lecture Summary
    makeTpl("lecture-summary", "reading", "演講摘要", "Lecture Summary", "講者資訊、重點脈絡與現場提問", "Speaker details, outline, and Q&A",
      [bH1("演講摘要：{{field:演講題目}}"), bP("講者：{{field:講者}}　日期：{{date}}"), bH2("重點脈絡"), bUl("{{cursor}}"), bH2("現場問答"), bP("")],
      [bH1("Lecture Summary: {{field:Talk Title}}"), bP("Speaker: {{field:Speaker}} | Date: {{date}}"), bH2("Key Points"), bUl("{{cursor}}"), bH2("Q&A"), bP("")]
    ),
    // 17. Troubleshooting Log
    makeTpl("troubleshooting", "tech", "問題排查紀錄", "Troubleshooting Log", "現象、環境、假設驗證與最終解法", "Symptoms, environment, hypotheses, and fix",
      [bH1("問題排查：{{field:問題簡述}}"), bP("日期：{{date}}　環境：{{field:系統環境}}"), bH2("現象描述"), bP("{{cursor}}"), bH2("排查步驟"), bTbl([["假設", "驗證結果"], ["", ""]]), bH2("最終解法"), bCode("", "")],
      [bH1("Troubleshooting: {{field:Issue}}"), bP("Date: {{date}} | Environment: {{field:Environment}}"), bH2("Symptoms"), bP("{{cursor}}"), bH2("Investigation"), bTbl([["Hypothesis", "Result"], ["", ""]]), bH2("Resolution"), bCode("", "")]
    ),
    // 18. Architecture Decision Record
    makeTpl("decision-record", "tech", "決策分析（ADR）", "Decision Record (ADR)", "背景脈絡、選項比較、決策與影響", "Context, options, decision, and consequences",
      [bH1("決策分析：{{field:決策主題}}"), bP("狀態：{{field:狀態|提案中}}　日期：{{date}}"), bH2("背景脈絡"), bP("{{cursor}}"), bH2("方案比較"), bTbl([["方案", "優點", "缺點"], ["方案 A", "", ""], ["方案 B", "", ""]]), bH2("決策結果與影響"), bP("")],
      [bH1("Decision Record: {{field:Title}}"), bP("Status: {{field:Status|Proposed}} | Date: {{date}}"), bH2("Context"), bP("{{cursor}}"), bH2("Options"), bTbl([["Option", "Pros", "Cons"], ["Option A", "", ""], ["Option B", "", ""]]), bH2("Decision & Consequences"), bP("")]
    ),
    // 19. Trip Planner
    makeTpl("trip-planner", "plan", "旅行規劃", "Trip Planner", "行程表、預算估算與打包清單", "Itinerary, budget table, and packing list",
      [bH1("旅行規劃：{{field:目的地}}"), bP("出發日期：{{field:出發日|{{date}}}}"), bH2("每日行程"), bTbl([["日期", "上午", "下午", "住宿"], ["Day 1", "{{cursor}}", "", ""]]), bH2("打包清單"), bTodo("證件與票券"), bTodo("充電器與轉接頭")],
      [bH1("Trip Planner: {{field:Destination}}"), bP("Departure: {{field:Start Date|{{date}}}}"), bH2("Itinerary"), bTbl([["Day", "Morning", "Afternoon", "Stay"], ["Day 1", "{{cursor}}", "", ""]]), bH2("Packing List"), bTodo("ID & Tickets"), bTodo("Chargers & Adapters")]
    ),
    // 20. Knowledge Card
    makeTpl("knowledge-card", "reading", "個人知識卡片", "Knowledge Card", "單一概念定義、舉例與關聯連結", "Atomic concept definition, example, and links",
      [bH1("知識卡片：{{field:概念名稱}}"), bP("建立日期：{{date}}　標籤：{{field:標籤}}"), bH2("核心定義"), bP("{{cursor}}"), bH2("具體案例"), bUl(""), bH2("關聯概念"), bUl("")],
      [bH1("Knowledge Card: {{field:Concept}}"), bP("Date: {{date}} | Tags: {{field:Tags}}"), bH2("Definition"), bP("{{cursor}}"), bH2("Examples"), bUl(""), bH2("Related Concepts"), bUl("")]
    )
  ];

  var BUILTIN_SNIPPETS = [
    {
      id: "snip_date_header",
      builtin: true,
      name: { zh: "日期標題列", en: "Date Header" },
      trigger: "/date",
      body: { zh: "## {{date}} — {{field:小節標題}}\n\n{{cursor}}", en: "## {{date}} - {{field:Section Title}}\n\n{{cursor}}" }
    },
    {
      id: "snip_action_item",
      builtin: true,
      name: { zh: "待辦指派", en: "Action Item" },
      trigger: "/action",
      body: { zh: "- [ ] {{field:任務內容}}（負責人：{{field:姓名}}，期限：{{date}}）{{cursor}}", en: "- [ ] {{field:Task}} (Owner: {{field:Name}}, Due: {{date}}){{cursor}}" }
    },
    {
      id: "snip_formula_box",
      builtin: true,
      name: { zh: "定理與公式", en: "Theorem & Formula" },
      trigger: "/thm",
      body: { zh: "> **定理（{{field:名稱}}）**：{{cursor}}\n\n$$\n{{field:LaTeX公式|f(x) = ax + b}}\n$$", en: "> **Theorem ({{field:Name}})**: {{cursor}}\n\n$$\n{{field:LaTeX|f(x) = ax + b}}\n$$" }
    }
  ];

  function formatNow(now) {
    var d = now instanceof Date ? now : new Date();
    var pad = function (n) { return n < 10 ? "0" + n : String(n); };
    var date = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    var time = pad(d.getHours()) + ":" + pad(d.getMinutes());
    return { date: date, time: time, datetime: date + " " + time };
  }

  function extractFieldsFromString(str, found, seen) {
    var re = /\{\{field:([^}|]+)(?:\|([^}]*))?\}\}/g;
    var m;
    while ((m = re.exec(String(str || ""))) !== null) {
      var name = m[1].trim();
      if (!seen[name]) {
        seen[name] = true;
        found.push({ name: name, defaultValue: m[2] || "" });
      }
    }
  }

  function extractFields(tplOrSnippet, lang) {
    lang = lang === "en" ? "en" : "zh";
    var found = [];
    var seen = Object.create(null);
    if (typeof tplOrSnippet === "string") {
      extractFieldsFromString(tplOrSnippet, found, seen);
      return found;
    }
    if (tplOrSnippet && tplOrSnippet.body) {
      var body = typeof tplOrSnippet.body === "string" ? tplOrSnippet.body : (tplOrSnippet.body[lang] || tplOrSnippet.body.zh || "");
      extractFieldsFromString(body, found, seen);
      return found;
    }
    if (tplOrSnippet && tplOrSnippet.doc) {
      var doc = tplOrSnippet.doc[lang] || tplOrSnippet.doc.zh || tplOrSnippet.doc;
      extractFieldsFromString(JSON.stringify(doc), found, seen);
    }
    return found;
  }

  function replacePlaceholders(str, values, timeInfo) {
    var s = String(str || "");
    s = s.replace(/\{\{date\}\}/g, timeInfo.date)
         .replace(/\{\{time\}\}/g, timeInfo.time)
         .replace(/\{\{datetime\}\}/g, timeInfo.datetime);
    s = s.replace(/\{\{field:([^}|]+)(?:\|([^}]*))?\}\}/g, function (_m, name, defVal) {
      var key = name.trim();
      if (values && Object.prototype.hasOwnProperty.call(values, key) && values[key] !== "") {
        return String(values[key]);
      }
      return defVal !== undefined ? defVal : "";
    });
    return s;
  }

  function expandTemplate(tpl, opts) {
    opts = opts || {};
    var lang = opts.lang === "en" ? "en" : "zh";
    var values = opts.values || {};
    var timeInfo = formatNow(opts.now);
    var srcDoc = tpl && tpl.doc ? (tpl.doc[lang] || tpl.doc.zh || tpl.doc) : { v: DOC_VERSION, blocks: [] };
    var doc = normalizeDoc(deepClone(srcDoc));
    var cursor = null;

    function processRuns(blockId, runs) {
      for (var ri = 0; ri < runs.length; ri++) {
        var r = runs[ri];
        if (r.s) {
          var expanded = replacePlaceholders(r.s, values, timeInfo);
          var cIdx = expanded.indexOf("{{cursor}}");
          if (cIdx === -1) cIdx = expanded.indexOf("$0");
          if (cIdx !== -1) {
            var tokenLen = expanded.indexOf("{{cursor}}") !== -1 ? 10 : 2;
            expanded = expanded.slice(0, cIdx) + expanded.slice(cIdx + tokenLen);
            if (!cursor) cursor = { blockId: blockId, runIndex: ri, offset: cIdx };
          }
          r.s = expanded;
        }
        if (r.m) r.m = replacePlaceholders(r.m, values, timeInfo);
      }
    }

    for (var i = 0; i < doc.blocks.length; i++) {
      var b = doc.blocks[i];
      b.id = uid("b");
      if (b.t === "table" && Array.isArray(b.rows)) {
        for (var r = 0; r < b.rows.length; r++) {
          for (var c = 0; c < b.rows[r].length; c++) {
            processRuns(b.id, b.rows[r][c].r);
          }
        }
      } else {
        processRuns(b.id, b.r);
        if (b.t === "math" && b.tex) b.tex = replacePlaceholders(b.tex, values, timeInfo);
      }
    }
    if (doc.title) doc.title = replacePlaceholders(doc.title, values, timeInfo);
    return { doc: doc, cursor: cursor };
  }

  function expandSnippet(snippet, opts) {
    opts = opts || {};
    var lang = opts.lang === "en" ? "en" : "zh";
    var values = opts.values || {};
    var timeInfo = formatNow(opts.now);
    var raw = typeof snippet === "string"
      ? snippet
      : (snippet && typeof snippet.body === "string" ? snippet.body : ((snippet && snippet.body && (snippet.body[lang] || snippet.body.zh)) || ""));
    var expanded = replacePlaceholders(raw, values, timeInfo);
    var cursorOffset = expanded.indexOf("{{cursor}}");
    var tokenLen = 10;
    if (cursorOffset === -1) {
      cursorOffset = expanded.indexOf("$0");
      tokenLen = 2;
    }
    var text = cursorOffset !== -1
      ? expanded.slice(0, cursorOffset) + expanded.slice(cursorOffset + tokenLen)
      : expanded;
    var parsedDoc = importMarkdown(text);
    return {
      text: text,
      blocks: parsedDoc.blocks,
      cursor: cursorOffset !== -1 ? { offset: cursorOffset } : { offset: text.length }
    };
  }

  function normalizeCustomStore(raw) {
    var obj = raw;
    if (typeof raw === "string") {
      try { obj = JSON.parse(raw); } catch (_e) { obj = null; }
    }
    if (!obj || typeof obj !== "object") {
      return { v: 1, templates: [], snippets: [] };
    }
    var tpls = Array.isArray(obj.templates) ? obj.templates.filter(function (x) { return x && typeof x === "object"; }).map(function (t) {
      return {
        id: typeof t.id === "string" && t.id ? t.id : uid("ctpl"),
        category: typeof t.category === "string" ? t.category : "custom",
        builtin: false,
        title: typeof t.title === "string" ? { zh: t.title, en: t.title } : {
          zh: (t.title && t.title.zh) || "自訂範本",
          en: (t.title && t.title.en) || "Custom Template"
        },
        desc: typeof t.desc === "string" ? { zh: t.desc, en: t.desc } : {
          zh: (t.desc && t.desc.zh) || "",
          en: (t.desc && t.desc.en) || ""
        },
        doc: {
          zh: normalizeDoc(t.doc && t.doc.zh ? t.doc.zh : t.doc),
          en: normalizeDoc(t.doc && t.doc.en ? t.doc.en : (t.doc && t.doc.zh ? t.doc.zh : t.doc))
        }
      };
    }) : [];

    var snips = Array.isArray(obj.snippets) ? obj.snippets.filter(function (x) { return x && typeof x === "object"; }).map(function (s) {
      return {
        id: typeof s.id === "string" && s.id ? s.id : uid("csnip"),
        builtin: false,
        name: typeof s.name === "string" ? { zh: s.name, en: s.name } : {
          zh: (s.name && s.name.zh) || "自訂片段",
          en: (s.name && s.name.en) || "Custom Snippet"
        },
        trigger: typeof s.trigger === "string" ? s.trigger : "",
        body: typeof s.body === "string" ? { zh: s.body, en: s.body } : {
          zh: (s.body && s.body.zh) || "",
          en: (s.body && s.body.en) || (s.body && s.body.zh) || ""
        }
      };
    }) : [];

    return { v: 1, templates: tpls, snippets: snips };
  }

  // =========================================================================
  // 9. UNDO / REDO HISTORY STACK & ROUND-TRIP COMPARISON
  // =========================================================================

  function HistoryStack(initialState, limit) {
    this.limit = limit || 80;
    this.stack = [deepClone(initialState)];
    this.index = 0;
  }

  HistoryStack.prototype.current = function () {
    return deepClone(this.stack[this.index]);
  };

  HistoryStack.prototype.push = function (state) {
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(deepClone(state));
    if (this.stack.length > this.limit) {
      this.stack.shift();
    } else {
      this.index += 1;
    }
    return this.current();
  };

  HistoryStack.prototype.canUndo = function () { return this.index > 0; };
  HistoryStack.prototype.canRedo = function () { return this.index < this.stack.length - 1; };

  HistoryStack.prototype.undo = function () {
    if (!this.canUndo()) return null;
    this.index -= 1;
    return this.current();
  };

  HistoryStack.prototype.redo = function () {
    if (!this.canRedo()) return null;
    this.index += 1;
    return this.current();
  };

  function compareDocs(docA, docB) {
    var a = normalizeDoc(docA);
    var b = normalizeDoc(docB);
    var countTypes = function (d) {
      var m = Object.create(null);
      for (var i = 0; i < d.blocks.length; i++) {
        m[d.blocks[i].t] = (m[d.blocks[i].t] || 0) + 1;
      }
      return m;
    };
    var mapA = countTypes(a);
    var mapB = countTypes(b);
    var allKeys = Object.keys(Object.assign({}, mapA, mapB));
    var diffs = [];
    for (var i = 0; i < allKeys.length; i++) {
      var k = allKeys[i];
      if ((mapA[k] || 0) !== (mapB[k] || 0)) {
        diffs.push({ type: k, expected: mapA[k] || 0, actual: mapB[k] || 0 });
      }
    }
    return {
      match: diffs.length === 0 && a.blocks.length === b.blocks.length,
      blockCountA: a.blocks.length,
      blockCountB: b.blocks.length,
      diffs: diffs
    };
  }

  // =========================================================================
  // 10. UI LAYER (DECOUPLED; USES HOST T, h, icon, btn, menu, row, shut, say, formula.svg)
  // =========================================================================

  function mountExchangeUI(container, host, options) {
    if (!container || !host) throw new Error("mountExchangeUI requires container and host");
    options = options || {};
    var T = host.T;
    var h = host.h;
    var icon = host.icon;
    var btn = host.btn;
    var menu = host.menu;
    var row = host.row;
    var shut = host.shut;
    var say = host.say;
    var formula = host.formula || { svg: function (tex) { return "<code>" + escapeHtml(tex) + "</code>"; } };

    var initialState = {
      doc: normalizeDoc(options.doc || BUILTIN_TEMPLATES[0].doc.zh),
      print: normalizePrintSettings(options.printSettings),
      store: normalizeCustomStore(options.customStore),
      activeTab: options.initialTab || "clipboard",
      mathTex: options.initialMath || "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
      clipTarget: "word",
      previewMode: "svg",
      selectedBlockId: null,
      selectedCustomId: null
    };

    var history = new HistoryStack(initialState);
    var state = history.current();
    var onDocChange = typeof options.onDocChange === "function" ? options.onDocChange : function () {};

    function commit(mutator, message) {
      mutator(state);
      history.push(state);
      onDocChange(deepClone(state.doc));
      render();
      if (message) say(message);
    }

    function doUndo() {
      var prev = history.undo();
      if (!prev) return;
      state = prev;
      onDocChange(deepClone(state.doc));
      render();
      say(T("已復原", "Undone"));
    }

    function doRedo() {
      var next = history.redo();
      if (!next) return;
      state = next;
      onDocChange(deepClone(state.doc));
      render();
      say(T("已重做", "Redone"));
    }

    function getLang() {
      return T("zh", "en") === "en" ? "en" : "zh";
    }

    function downloadBytes(filename, bytes, mime) {
      if (typeof Blob === "undefined" || typeof URL === "undefined") return;
      var blob = new Blob([bytes], { type: mime || "application/octet-stream" });
      var url = URL.createObjectURL(blob);
      var a = h("a", { href: url, download: filename });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function openInlineModal(titleText, fields, onConfirm) {
      var overlay = h("div", { class: "ab-ex-modal-backdrop", role: "dialog", "aria-modal": "true" });
      var inputs = {};
      var formRows = fields.map(function (f) {
        var el = f.multiline
          ? h("textarea", { class: "ab-ex-input ab-ex-textarea", rows: f.rows || 4 })
          : h("input", { class: "ab-ex-input", type: "text", value: f.value || "" });
        if (f.multiline) el.value = f.value || "";
        inputs[f.key] = el;
        return h("label", { class: "ab-ex-field" },
          h("span", { class: "ab-ex-label" }, f.label),
          el
        );
      });

      function close() {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }

      function submit() {
        var vals = {};
        Object.keys(inputs).forEach(function (k) { vals[k] = inputs[k].value; });
        close();
        onConfirm(vals);
      }

      var card = h("div", { class: "ab-ex-modal" },
        h("div", { class: "ab-ex-modal-head" },
          h("strong", {}, titleText),
          btn("close", T("關閉", "Close"), close, { class: "ab-ex-icon-btn" })
        ),
        h("div", { class: "ab-ex-modal-body" }, ...formRows),
        h("div", { class: "ab-ex-modal-foot" },
          h("button", { type: "button", class: "ab-ex-btn" }, T("取消", "Cancel")),
          h("button", { type: "button", class: "ab-ex-btn ab-ex-btn-primary" }, T("確定", "Confirm"))
        )
      );
      var btns = card.querySelectorAll(".ab-ex-modal-foot button");
      btns[0].addEventListener("click", close);
      btns[1].addEventListener("click", submit);
      overlay.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") { ev.preventDefault(); close(); }
        else if (ev.key === "Enter" && !ev.shiftKey && ev.target.tagName !== "TEXTAREA") {
          ev.preventDefault(); submit();
        }
      });
      overlay.appendChild(card);
      document.body.appendChild(overlay);
      var firstInput = card.querySelector("input, textarea");
      if (firstInput) firstInput.focus();
    }

    function renderDocPane() {
      var list = h("div", { class: "ab-ex-doc-list", role: "listbox", tabindex: "0" });
      state.doc.blocks.forEach(function (b, idx) {
        var isSel = state.selectedBlockId === b.id;
        var previewText = b.t === "hr" ? "---"
          : (b.t === "toc" ? T("目錄區塊", "Table of Contents")
          : (b.t === "table" ? T("表格", "Table") + " (" + (b.rows ? b.rows.length : 0) + "x" + (b.rows && b.rows[0] ? b.rows[0].length : 0) + ")"
          : (b.t === "img" ? T("圖片", "Image") + ": " + (b.alt || "inline")
          : (b.t === "math" ? (b.tex || "") : runsToPlainText(b.r)))));

        var item = h("div", {
          class: "ab-ex-doc-block" + (isSel ? " is-selected" : ""),
          "data-id": b.id,
          tabindex: "0"
        },
          h("span", { class: "ab-ex-block-tag" }, b.t.toUpperCase()),
          h("span", { class: "ab-ex-block-text" }, previewText || T("（空白）", "(empty)"))
        );
        if (b.t === "math" && formula && typeof formula.svg === "function") {
          var mathPrev = h("div", { class: "ab-ex-block-math" });
          mathPrev.innerHTML = formula.svg(b.tex || "", true);
          item.appendChild(mathPrev);
        }
        item.addEventListener("pointerdown", function () {
          state.selectedBlockId = b.id;
          render();
        });
        item.addEventListener("dblclick", function () {
          openInlineModal(T("編輯區塊", "Edit Block") + " (" + b.t + ")", [
            { key: "text", label: T("內容", "Content"), value: b.t === "math" ? (b.tex || "") : runsToPlainText(b.r), multiline: b.t === "code" }
          ], function (vals) {
            commit(function (st) {
              var target = st.doc.blocks[idx];
              if (!target) return;
              if (target.t === "math") {
                target.tex = vals.text;
                target.r = [{ s: "", m: vals.text }];
              } else {
                target.r = [{ s: vals.text }];
              }
            }, T("已更新區塊", "Block updated"));
          });
        });
        item.addEventListener("keydown", function (ev) {
          if (ev.key === "Delete" || ev.key === "Backspace") {
            ev.preventDefault();
            commit(function (st) {
              st.doc.blocks.splice(idx, 1);
              st.selectedBlockId = null;
            }, T("已刪除區塊", "Block deleted"));
          } else if (ev.key === "Enter") {
            ev.preventDefault();
            item.dispatchEvent(new MouseEvent("dblclick"));
          } else if (ev.key === "ArrowDown" && idx + 1 < state.doc.blocks.length) {
            ev.preventDefault();
            state.selectedBlockId = state.doc.blocks[idx + 1].id;
            render();
          } else if (ev.key === "ArrowUp" && idx > 0) {
            ev.preventDefault();
            state.selectedBlockId = state.doc.blocks[idx - 1].id;
            render();
          } else if (ev.key === "Escape") {
            state.selectedBlockId = null;
            render();
          }
        });
        list.appendChild(item);
      });

      var addBtn = btn("plus", T("新增區塊", "Add Block"), function () {
        menu(addBtn,
          row("text", T("段落", "Paragraph"), function () {
            shut();
            commit(function (st) { st.doc.blocks.push({ id: uid("b"), t: "p", r: [{ s: T("新段落", "New paragraph") }] }); });
          }),
          row("heading", T("標題", "Heading"), function () {
            shut();
            commit(function (st) { st.doc.blocks.push({ id: uid("b"), t: "h2", r: [{ s: T("新標題", "New heading") }] }); });
          }),
          row("math", T("算式", "Formula"), function () {
            shut();
            commit(function (st) { st.doc.blocks.push({ id: uid("b"), t: "math", tex: "E = mc^2", r: [{ s: "", m: "E = mc^2" }] }); });
          }),
          row("table", T("表格", "Table"), function () {
            shut();
            commit(function (st) { st.doc.blocks.push(bTbl([[T("欄位 A", "Col A"), T("欄位 B", "Col B")], ["1", "2"]])); });
          }),
          row("toc", T("目錄", "TOC"), function () {
            shut();
            commit(function (st) { st.doc.blocks.unshift({ id: uid("b"), t: "toc", maxDepth: 3, r: [] }); });
          })
        );
      }, { class: "ab-ex-icon-btn" });

      return h("section", { class: "ab-ex-doc-pane" },
        h("div", { class: "ab-ex-pane-head" },
          h("span", { class: "ab-ex-pane-title" }, T("目前文件", "Current Document")),
          h("div", { class: "ab-ex-actions" }, addBtn)
        ),
        list
      );
    }

    function renderClipboardTab() {
      var targets = [
        { id: "word", label: "Word" },
        { id: "powerpoint", label: "PowerPoint" },
        { id: "excel", label: "Excel" },
        { id: "web", label: T("網頁", "Web") },
        { id: "markdown", label: "Markdown" }
      ];
      var payload = exportClipboard(state.doc, state.clipTarget);

      var targetBar = h("div", { class: "ab-ex-seg" }, ...targets.map(function (tg) {
        var b = h("button", {
          type: "button",
          class: "ab-ex-seg-btn" + (state.clipTarget === tg.id ? " is-active" : "")
        }, tg.label);
        b.addEventListener("click", function () {
          state.clipTarget = tg.id;
          render();
        });
        return b;
      }));

      var copyBtn = h("button", { type: "button", class: "ab-ex-btn ab-ex-btn-primary" }, T("複製至剪貼簿", "Copy to Clipboard"));
      copyBtn.addEventListener("click", function () {
        var plain = payload["text/plain"] || "";
        if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== "undefined" && payload["text/html"]) {
          var itemData = {
            "text/plain": new Blob([plain], { type: "text/plain" }),
            "text/html": new Blob([payload["text/html"]], { type: "text/html" })
          };
          navigator.clipboard.write([new ClipboardItem(itemData)]).then(function () {
            say(T("已複製為 ", "Copied for ") + state.clipTarget);
          }).catch(function () {
            if (navigator.clipboard.writeText) navigator.clipboard.writeText(plain);
            say(T("已複製純文字", "Copied plain text"));
          });
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(plain).then(function () {
            say(T("已複製為 ", "Copied for ") + state.clipTarget);
          });
        } else {
          say(T("已產生剪貼簿內容", "Clipboard payload ready"));
        }
      });

      var pasteArea = h("textarea", {
        class: "ab-ex-input ab-ex-textarea",
        rows: 5,
        placeholder: T("貼上 HTML、RTF、MathML、TSV 或 Markdown", "Paste HTML, RTF, MathML, TSV, or Markdown")
      });
      pasteArea.addEventListener("paste", function (ev) {
        var cd = ev.clipboardData;
        if (!cd) return;
        var html = cd.getData("text/html");
        var text = cd.getData("text/plain");
        if (html || text) {
          ev.preventDefault();
          var imported = importClipboard({ html: html, text: text });
          commit(function (st) { st.doc = imported; }, T("已從剪貼簿匯入", "Imported from clipboard"));
        }
      });

      var importBtn = h("button", { type: "button", class: "ab-ex-btn" }, T("解析並匯入", "Parse & Import"));
      importBtn.addEventListener("click", function () {
        if (!pasteArea.value.trim()) return;
        var imported = importClipboard(pasteArea.value);
        commit(function (st) { st.doc = imported; }, T("已解析貼上內容", "Parsed pasted content"));
      });

      var mimePreviews = Object.keys(payload).filter(function (k) { return k !== "target"; }).map(function (k) {
        return h("details", { class: "ab-ex-details", open: k === "text/html" || k === "text/markdown" || k === "text/tab-separated-values" },
          h("summary", {}, k),
          h("pre", { class: "ab-ex-code" }, String(payload[k]).slice(0, 1200))
        );
      });

      return h("div", { class: "ab-ex-panel" },
        h("div", { class: "ab-ex-row-between" }, targetBar, copyBtn),
        h("div", { class: "ab-ex-stack" }, ...mimePreviews),
        h("div", { class: "ab-ex-section" },
          h("div", { class: "ab-ex-row-between" },
            h("span", { class: "ab-ex-label" }, T("貼上匯入", "Paste Import")),
            importBtn
          ),
          pasteArea
        )
      );
    }

    function renderMathTab() {
      var texInput = h("textarea", { class: "ab-ex-input ab-ex-textarea", rows: 3 });
      texInput.value = state.mathTex;
      var mmlOut = h("textarea", { class: "ab-ex-input ab-ex-textarea", rows: 4 });
      var ommlOut = h("textarea", { class: "ab-ex-input ab-ex-textarea", rows: 4 });
      var svgBox = h("div", { class: "ab-ex-math-preview" });

      function syncFromTex() {
        var t = texInput.value;
        state.mathTex = t;
        mmlOut.value = math.latexToMathML(t, { display: true });
        ommlOut.value = math.latexToOMML(t, { display: true });
        svgBox.innerHTML = formula.svg(t, true);
      }
      syncFromTex();

      texInput.addEventListener("input", syncFromTex);
      mmlOut.addEventListener("change", function () {
        texInput.value = math.mathmlToLatex(mmlOut.value);
        syncFromTex();
      });
      ommlOut.addEventListener("change", function () {
        texInput.value = math.ommlToLatex(ommlOut.value);
        syncFromTex();
      });

      var insertBtn = h("button", { type: "button", class: "ab-ex-btn ab-ex-btn-primary" }, T("插入文件", "Insert into Document"));
      insertBtn.addEventListener("click", function () {
        commit(function (st) {
          st.doc.blocks.push({ id: uid("b"), t: "math", tex: texInput.value, r: [{ s: "", m: texInput.value }] });
        }, T("已插入算式", "Formula inserted"));
      });

      var presets = [
        { l: "Frac", v: "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" },
        { l: "Sum", v: "\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}" },
        { l: "Int", v: "\\int_{0}^{\\infty} e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}" },
        { l: "Matrix", v: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}" },
        { l: "Cases", v: "f(x) = \\begin{cases} x^2 & x \\geq 0 \\\\ -x & x < 0 \\end{cases}" }
      ];
      var presetBar = h("div", { class: "ab-ex-seg" }, ...presets.map(function (p) {
        var pb = h("button", { type: "button", class: "ab-ex-seg-btn" }, p.l);
        pb.addEventListener("click", function () { texInput.value = p.v; syncFromTex(); });
        return pb;
      }));

      return h("div", { class: "ab-ex-panel" },
        h("div", { class: "ab-ex-row-between" }, presetBar, insertBtn),
        svgBox,
        h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, "LaTeX"), texInput),
        h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, "MathML"), mmlOut),
        h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, "OMML (Word)"), ommlOut)
      );
    }

    function renderExportTab() {
      var verifyLog = h("pre", { class: "ab-ex-code" }, T("尚未執行讀回驗證", "No round-trip verification run yet"));

      function runExport(kind) {
        var title = docTitle(state.doc).replace(/[\\/:*?"<>|]/g, "_") || "document";
        if (kind === "docx") {
          var bytes = exportDocx(state.doc);
          downloadBytes(title + ".docx", bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
          var back = importDocx(bytes);
          var cmp = compareDocs(state.doc, back);
          verifyLog.textContent = "DOCX (" + bytes.length + " B) -> " + JSON.stringify(cmp, null, 2);
          say(T("已匯出 DOCX", "Exported DOCX"));
        } else if (kind === "tex") {
          var tex = exportLatex(state.doc);
          downloadBytes(title + ".tex", utf8Encode(tex), "application/x-tex");
          var backT = importLatex(tex);
          verifyLog.textContent = "LaTeX (" + tex.length + " chars) -> " + JSON.stringify(compareDocs(state.doc, backT), null, 2);
          say(T("已匯出 LaTeX", "Exported LaTeX"));
        } else if (kind === "md") {
          var md = exportMarkdown(state.doc);
          downloadBytes(title + ".md", utf8Encode(md), "text/markdown");
          var backM = importMarkdown(md);
          verifyLog.textContent = "Markdown (" + md.length + " chars) -> " + JSON.stringify(compareDocs(state.doc, backM), null, 2);
          say(T("已匯出 Markdown", "Exported Markdown"));
        } else if (kind === "html") {
          var htmlStr = exportHTML(state.doc);
          downloadBytes(title + ".html", utf8Encode(htmlStr), "text/html");
          var backH = importHTML(htmlStr);
          verifyLog.textContent = "HTML (" + htmlStr.length + " chars) -> " + JSON.stringify(compareDocs(state.doc, backH), null, 2);
          say(T("已匯出 HTML", "Exported HTML"));
        } else if (kind === "epub") {
          var epubBytes = exportEpub(state.doc);
          downloadBytes(title + ".epub", epubBytes, "application/epub+zip");
          var backE = importEpub(epubBytes);
          verifyLog.textContent = "EPUB (" + epubBytes.length + " B) -> " + JSON.stringify(compareDocs(state.doc, backE), null, 2);
          say(T("已匯出 EPUB", "Exported EPUB"));
        }
      }

      var formats = [
        { id: "docx", label: "Word (.docx)" },
        { id: "tex", label: "LaTeX (.tex)" },
        { id: "md", label: "Markdown (.md)" },
        { id: "html", label: "HTML (.html)" },
        { id: "epub", label: "EPUB (.epub)" }
      ];
      var grid = h("div", { class: "ab-ex-grid" }, ...formats.map(function (f) {
        var b = h("button", { type: "button", class: "ab-ex-card-btn" }, f.label);
        b.addEventListener("click", function () { runExport(f.id); });
        return b;
      }));

      var fileInput = h("input", { type: "file", class: "ab-ex-input", accept: ".docx,.tex,.md,.html,.epub,.json" });
      fileInput.addEventListener("change", function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        var ext = file.name.split(".").pop().toLowerCase();
        reader.onload = function () {
          var imported;
          if (ext === "docx") imported = importDocx(new Uint8Array(reader.result));
          else if (ext === "epub") imported = importEpub(new Uint8Array(reader.result));
          else if (ext === "tex") imported = importLatex(String(reader.result));
          else if (ext === "html") imported = importHTML(String(reader.result));
          else if (ext === "json") imported = normalizeDoc(String(reader.result));
          else imported = importMarkdown(String(reader.result));
          commit(function (st) { st.doc = imported; }, T("已讀入檔案", "File imported"));
        };
        if (ext === "docx" || ext === "epub") reader.readAsArrayBuffer(file);
        else reader.readAsText(file);
      });

      return h("div", { class: "ab-ex-panel" },
        grid,
        h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, T("從檔案讀回", "Import File")), fileInput),
        h("div", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, T("讀回比對結果", "Round-Trip Verification")), verifyLog)
      );
    }

    function renderPrintTab() {
      var ps = state.print;
      var previewObj = createPreviewObject(state.doc, ps);

      function selectField(label, value, opts, onChange) {
        var sel = h("select", { class: "ab-ex-input" }, ...opts.map(function (o) {
          var opt = h("option", { value: String(o.v) }, o.l);
          if (String(o.v) === String(value)) opt.selected = true;
          return opt;
        }));
        sel.addEventListener("change", function () { onChange(sel.value); });
        return h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, label), sel);
      }

      function checkField(label, checked, onChange) {
        var cb = h("input", { type: "checkbox" });
        cb.checked = !!checked;
        cb.addEventListener("change", function () { onChange(cb.checked); });
        return h("label", { class: "ab-ex-check" }, cb, h("span", {}, label));
      }

      var headerInput = h("input", { type: "text", class: "ab-ex-input", value: ps.headerLeft });
      headerInput.addEventListener("change", function () { commit(function (st) { st.print.headerLeft = headerInput.value; }); });

      var footerInput = h("input", { type: "text", class: "ab-ex-input", value: ps.footerCenter });
      footerInput.addEventListener("change", function () { commit(function (st) { st.print.footerCenter = footerInput.value; }); });

      var bindMmInput = h("input", { type: "number", class: "ab-ex-input", min: "0", max: "40", value: String(ps.bindingMarginMm) });
      bindMmInput.addEventListener("change", function () {
        commit(function (st) { st.print.bindingMarginMm = Math.max(0, Math.min(40, Number(bindMmInput.value) || 0)); });
      });

      var previewWrap = h("div", { class: "ab-ex-print-preview" });
      if (state.previewMode === "svg") {
        previewWrap.innerHTML = renderPreviewSVG(previewObj, 0);
      } else {
        var canvas = h("canvas", {
          width: String(Math.round(previewObj.sheetW * 1.6)),
          height: String(Math.round(previewObj.sheetH * 1.6))
        });
        var ctx2d = canvas.getContext && canvas.getContext("2d");
        if (ctx2d) draw(ctx2d, previewObj, 0);
        previewWrap.appendChild(canvas);
      }

      var modeToggle = h("div", { class: "ab-ex-seg" },
        h("button", { type: "button", class: "ab-ex-seg-btn" + (state.previewMode === "svg" ? " is-active" : "") }, "SVG"),
        h("button", { type: "button", class: "ab-ex-seg-btn" + (state.previewMode === "canvas" ? " is-active" : "") }, "Canvas")
      );
      modeToggle.children[0].addEventListener("click", function () { state.previewMode = "svg"; render(); });
      modeToggle.children[1].addEventListener("click", function () { state.previewMode = "canvas"; render(); });

      var printBtn = h("button", { type: "button", class: "ab-ex-btn ab-ex-btn-primary" }, T("列印 / PDF", "Print / PDF"));
      printBtn.addEventListener("click", function () {
        var html = buildPrintHTML(state.doc, state.print);
        var w = window.open("", "_blank");
        if (w) {
          w.document.open();
          w.document.write(html);
          w.document.close();
          w.focus();
          w.print();
        } else {
          downloadBytes("print-preview.html", utf8Encode(html), "text/html");
          say(T("已下載列印頁", "Print page downloaded"));
        }
      });

      return h("div", { class: "ab-ex-panel ab-ex-print-layout" },
        h("div", { class: "ab-ex-print-controls" },
          selectField(T("紙張", "Paper"), ps.paper, [{ v: "A4", l: "A4" }, { v: "Letter", l: "Letter" }, { v: "B5", l: "B5" }], function (v) {
            commit(function (st) { st.print.paper = v; });
          }),
          selectField(T("版面拼版", "N-Up"), ps.nup, [
            { v: 1, l: T("單頁 (1合1)", "1-up") },
            { v: 2, l: T("二合一 (2合1)", "2-in-1") },
            { v: 4, l: T("四合一 (4合1)", "4-in-1") }
          ], function (v) { commit(function (st) { st.print.nup = Number(v); }); }),
          selectField(T("裝訂邊", "Binding Edge"), ps.bindingEdge, [
            { v: "none", l: T("無", "None") },
            { v: "left", l: T("左側", "Left") },
            { v: "right", l: T("右側", "Right") },
            { v: "top", l: T("上方", "Top") }
          ], function (v) { commit(function (st) { st.print.bindingEdge = v; }); }),
          h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, T("裝訂邊寬度 (mm)", "Binding Margin (mm)")), bindMmInput),
          h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, T("頁首", "Header")), headerInput),
          h("label", { class: "ab-ex-field" }, h("span", { class: "ab-ex-label" }, T("頁尾", "Footer")), footerInput),
          checkField(T("顯示頁碼", "Page Numbers"), ps.showPageNumbers, function (v) { commit(function (st) { st.print.showPageNumbers = v; }); }),
          checkField(T("包含目錄", "Include TOC"), ps.includeToc, function (v) { commit(function (st) { st.print.includeToc = v; }); }),
          checkField(T("去掉格線背景", "Remove Grid Background"), ps.removeGrid, function (v) { commit(function (st) { st.print.removeGrid = v; }); }),
          h("div", { class: "ab-ex-row-between" }, modeToggle, printBtn)
        ),
        previewWrap
      );
    }

    function renderTemplatesTab() {
      var lang = getLang();
      var allTemplates = BUILTIN_TEMPLATES.concat(state.store.templates);
      var allSnippets = BUILTIN_SNIPPETS.concat(state.store.snippets);

      function applyTpl(tpl) {
        var fields = extractFields(tpl, lang);
        if (fields.length) {
          openInlineModal(tpl.title[lang] || tpl.title.zh, fields.map(function (f) {
            return { key: f.name, label: f.name, value: f.defaultValue };
          }), function (vals) {
            var res = expandTemplate(tpl, { lang: lang, values: vals });
            commit(function (st) {
              st.doc = res.doc;
              if (res.cursor) st.selectedBlockId = res.cursor.blockId;
            }, T("已套用範本", "Template applied"));
          });
        } else {
          var res = expandTemplate(tpl, { lang: lang });
          commit(function (st) { st.doc = res.doc; }, T("已套用範本", "Template applied"));
        }
      }

      function applySnip(snip) {
        var fields = extractFields(snip, lang);
        var doInsert = function (vals) {
          var res = expandSnippet(snip, { lang: lang, values: vals });
          commit(function (st) {
            st.doc.blocks = st.doc.blocks.concat(res.blocks);
          }, T("已插入片段", "Snippet inserted"));
        };
        if (fields.length) {
          openInlineModal(snip.name[lang] || snip.name.zh, fields.map(function (f) {
            return { key: f.name, label: f.name, value: f.defaultValue };
          }), doInsert);
        } else {
          doInsert({});
        }
      }

      var newTplBtn = h("button", { type: "button", class: "ab-ex-btn" }, T("另存目前文件為範本", "Save Current as Template"));
      newTplBtn.addEventListener("click", function () {
        openInlineModal(T("新增自訂範本", "New Custom Template"), [
          { key: "title", label: T("範本名稱", "Title"), value: docTitle(state.doc) },
          { key: "desc", label: T("說明", "Description"), value: "" }
        ], function (vals) {
          commit(function (st) {
            var d = deepClone(st.doc);
            st.store.templates.push({
              id: uid("ctpl"),
              category: "custom",
              builtin: false,
              title: { zh: vals.title || "自訂範本", en: vals.title || "Custom Template" },
              desc: { zh: vals.desc || "", en: vals.desc || "" },
              doc: { zh: d, en: deepClone(d) }
            });
          }, T("已儲存自訂範本", "Custom template saved"));
        });
      });

      var newSnipBtn = h("button", { type: "button", class: "ab-ex-btn" }, T("新增片段", "New Snippet"));
      newSnipBtn.addEventListener("click", function () {
        openInlineModal(T("新增自訂片段", "New Custom Snippet"), [
          { key: "name", label: T("名稱", "Name"), value: "" },
          { key: "trigger", label: T("快捷詞", "Trigger"), value: "/custom" },
          { key: "body", label: T("內容（可用 {{date}} {{field:名稱}} {{cursor}}）", "Body"), value: "{{date}} {{field:項目}} {{cursor}}", multiline: true }
        ], function (vals) {
          commit(function (st) {
            st.store.snippets.push({
              id: uid("csnip"),
              builtin: false,
              name: { zh: vals.name || "自訂片段", en: vals.name || "Custom Snippet" },
              trigger: vals.trigger || "",
              body: { zh: vals.body || "", en: vals.body || "" }
            });
          }, T("已新增片段", "Snippet saved"));
        });
      });

      var tplCards = allTemplates.map(function (tpl) {
        var card = h("div", { class: "ab-ex-tpl-card", tabindex: "0" },
          h("div", { class: "ab-ex-tpl-title" }, tpl.title[lang] || tpl.title.zh),
          h("div", { class: "ab-ex-tpl-desc" }, tpl.desc[lang] || tpl.desc.zh)
        );
        card.addEventListener("click", function () { applyTpl(tpl); });
        if (!tpl.builtin) {
          card.addEventListener("dblclick", function (ev) {
            ev.stopPropagation();
            openInlineModal(T("編輯自訂範本", "Edit Custom Template"), [
              { key: "title", label: T("範本名稱", "Title"), value: tpl.title[lang] || tpl.title.zh },
              { key: "desc", label: T("說明", "Description"), value: tpl.desc[lang] || tpl.desc.zh }
            ], function (vals) {
              commit(function (st) {
                var target = st.store.templates.find(function (x) { return x.id === tpl.id; });
                if (target) {
                  target.title[lang] = vals.title;
                  target.desc[lang] = vals.desc;
                }
              }, T("已更新自訂範本", "Custom template updated"));
            });
          });
          card.addEventListener("keydown", function (ev) {
            if (ev.key === "Delete") {
              ev.preventDefault();
              commit(function (st) {
                st.store.templates = st.store.templates.filter(function (x) { return x.id !== tpl.id; });
              }, T("已刪除自訂範本", "Custom template deleted"));
            }
          });
        }
        return card;
      });

      var snipCards = allSnippets.map(function (sn) {
        var card = h("div", { class: "ab-ex-snip-card", tabindex: "0" },
          h("span", { class: "ab-ex-tpl-title" }, sn.name[lang] || sn.name.zh),
          h("code", { class: "ab-ex-trigger" }, sn.trigger || "")
        );
        card.addEventListener("click", function () { applySnip(sn); });
        if (!sn.builtin) {
          card.addEventListener("dblclick", function (ev) {
            ev.stopPropagation();
            openInlineModal(T("編輯自訂片段", "Edit Custom Snippet"), [
              { key: "name", label: T("名稱", "Name"), value: sn.name[lang] || sn.name.zh },
              { key: "body", label: T("內容", "Body"), value: sn.body[lang] || sn.body.zh, multiline: true }
            ], function (vals) {
              commit(function (st) {
                var target = st.store.snippets.find(function (x) { return x.id === sn.id; });
                if (target) {
                  target.name[lang] = vals.name;
                  target.body[lang] = vals.body;
                }
              }, T("已更新片段", "Snippet updated"));
            });
          });
        }
        return card;
      });

      return h("div", { class: "ab-ex-panel" },
        h("div", { class: "ab-ex-row-between" },
          h("span", { class: "ab-ex-label" }, T("範本庫（20 種內建）", "Templates (20 Built-in)")),
          h("div", { class: "ab-ex-actions" }, newTplBtn, newSnipBtn)
        ),
        h("div", { class: "ab-ex-tpl-grid" }, ...tplCards),
        h("div", { class: "ab-ex-section" },
          h("span", { class: "ab-ex-label" }, T("可重複片段", "Reusable Snippets")),
          h("div", { class: "ab-ex-snip-grid" }, ...snipCards)
        )
      );
    }

    function render() {
      container.innerHTML = "";
      var tabs = [
        { id: "clipboard", ic: "clip", label: T("剪貼簿", "Clipboard") },
        { id: "math", ic: "math", label: T("算式轉換", "Math") },
        { id: "export", ic: "export", label: T("匯出", "Export") },
        { id: "print", ic: "print", label: T("列印與 PDF", "Print & PDF") },
        { id: "templates", ic: "template", label: T("範本", "Templates") }
      ];

      var nav = h("nav", { class: "ab-ex-tabs", role: "tablist" }, ...tabs.map(function (tb, idx) {
        var b = h("button", {
          type: "button",
          role: "tab",
          "aria-selected": state.activeTab === tb.id ? "true" : "false",
          class: "ab-ex-tab" + (state.activeTab === tb.id ? " is-active" : "")
        }, icon(tb.ic), h("span", {}, tb.label));
        b.addEventListener("click", function () {
          state.activeTab = tb.id;
          render();
        });
        b.addEventListener("keydown", function (ev) {
          if (ev.key === "ArrowRight") {
            ev.preventDefault();
            state.activeTab = tabs[(idx + 1) % tabs.length].id;
            render();
          } else if (ev.key === "ArrowLeft") {
            ev.preventDefault();
            state.activeTab = tabs[(idx - 1 + tabs.length) % tabs.length].id;
            render();
          }
        });
        return b;
      }));

      var undoBtn = btn("undo", T("復原", "Undo"), doUndo, { class: "ab-ex-icon-btn" });
      undoBtn.disabled = !history.canUndo();
      var redoBtn = btn("redo", T("重做", "Redo"), doRedo, { class: "ab-ex-icon-btn" });
      redoBtn.disabled = !history.canRedo();

      var topBar = h("header", { class: "ab-ex-topbar" },
        nav,
        h("div", { class: "ab-ex-actions" }, undoBtn, redoBtn)
      );

      var mainPanel;
      if (state.activeTab === "clipboard") mainPanel = renderClipboardTab();
      else if (state.activeTab === "math") mainPanel = renderMathTab();
      else if (state.activeTab === "export") mainPanel = renderExportTab();
      else if (state.activeTab === "print") mainPanel = renderPrintTab();
      else mainPanel = renderTemplatesTab();

      var root = h("div", { class: "ab-ex-root" },
        topBar,
        h("div", { class: "ab-ex-workspace" },
          renderDocPane(),
          h("main", { class: "ab-ex-main" }, mainPanel)
        )
      );
      container.appendChild(root);
    }

    function onGlobalKeyDown(ev) {
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
        if (ev.key.toLowerCase() === "z" && !ev.shiftKey) {
          if (history.canUndo()) { ev.preventDefault(); doUndo(); }
        } else if (ev.key.toLowerCase() === "y" || (ev.key.toLowerCase() === "z" && ev.shiftKey)) {
          if (history.canRedo()) { ev.preventDefault(); doRedo(); }
        }
      }
    }

    container.addEventListener("keydown", onGlobalKeyDown);
    render();

    return {
      getState: function () { return deepClone(state); },
      setDoc: function (newDoc) { commit(function (st) { st.doc = normalizeDoc(newDoc); }); },
      undo: doUndo,
      redo: doRedo,
      refresh: render,
      destroy: function () {
        container.removeEventListener("keydown", onGlobalKeyDown);
        container.innerHTML = "";
      }
    };
  }

  // =========================================================================
  // PUBLIC API EXPORT
  // =========================================================================

  return {
    VERSION: "1.0.0",
    DOC_VERSION: DOC_VERSION,
    BLOCK_TYPES: BLOCK_TYPES,
    normalizeDoc: normalizeDoc,
    extractToc: extractToc,
    docTitle: docTitle,
    docToPlainText: docToPlainText,
    compareDocs: compareDocs,

    zip: {
      ZipWriter: ZipWriter,
      readZip: readZip,
      crc32: crc32
    },

    math: math,

    clipboard: {
      exportClipboard: exportClipboard,
      importClipboard: importClipboard,
      docToRTF: docToRTF,
      rtfToDoc: rtfToDoc,
      docToTSV: docToTSV,
      tsvToDoc: tsvToDoc
    },

    formats: {
      exportMarkdown: exportMarkdown,
      importMarkdown: importMarkdown,
      exportHTML: exportHTML,
      importHTML: importHTML,
      exportLatex: exportLatex,
      importLatex: importLatex,
      exportDocx: exportDocx,
      importDocx: importDocx,
      exportEpub: exportEpub,
      importEpub: importEpub
    },

    print: {
      DEFAULT_PRINT_SETTINGS: DEFAULT_PRINT_SETTINGS,
      normalizePrintSettings: normalizePrintSettings,
      generatePrintCSS: generatePrintCSS,
      buildPrintHTML: buildPrintHTML,
      createPreviewObject: createPreviewObject,
      renderPreviewSVG: renderPreviewSVG,
      draw: draw
    },

    templates: {
      BUILTIN_TEMPLATES: BUILTIN_TEMPLATES,
      BUILTIN_SNIPPETS: BUILTIN_SNIPPETS,
      extractFields: extractFields,
      expandTemplate: expandTemplate,
      expandSnippet: expandSnippet,
      normalizeCustomStore: normalizeCustomStore
    },

    HistoryStack: HistoryStack,
    draw: draw,
    mountExchangeUI: mountExchangeUI
  };
});
