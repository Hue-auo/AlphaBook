// AlphaBook document readers
"use strict";

function Readers(opts) {
  const cfg = opts && typeof opts === "object" ? opts : {};
  const T = typeof cfg.T === "function" ? cfg.T : function (zh, en) { return en || zh || ""; };
  const unzipFn = typeof cfg.unzip === "function" ? cfg.unzip : null;
  const pdfFn = typeof cfg.pdf === "function" ? cfg.pdf : null;
  const xmlFn = typeof cfg.xml === "function" ? cfg.xml : null;
  const stopOpt = cfg.stop || null;

  const MAX_ENTRIES = 2000;
  const MAX_XML_BYTES = 16 * 1024 * 1024;
  const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
  const MAX_TEXT_BYTES = 16 * 1024 * 1024;
  const MAX_TABLE_ROWS = 200;
  const MAX_TABLE_COLS = 100;
  const MAX_PDF_PAGES = 2000;
  const MAX_XML_DEPTH = 256;
  const MAX_BLOCKS = 20000;
  const MAX_PICTURES = 200;

  const MIME_BY_EXT = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    bmp: "image/bmp",
    tif: "image/tiff",
    tiff: "image/tiff",
    avif: "image/avif"
  };

  const MATH_SYMS = {
    "\u03B1": "\\alpha", "\u03B2": "\\beta", "\u03B3": "\\gamma", "\u03B4": "\\delta",
    "\u03B5": "\\epsilon", "\u03F5": "\\varepsilon", "\u03B6": "\\zeta", "\u03B7": "\\eta",
    "\u03B8": "\\theta", "\u03B9": "\\iota", "\u03BA": "\\kappa", "\u03BB": "\\lambda",
    "\u03BC": "\\mu", "\u03BD": "\\nu", "\u03BE": "\\xi", "\u03C0": "\\pi",
    "\u03C1": "\\rho", "\u03C3": "\\sigma", "\u03C4": "\\tau", "\u03C5": "\\upsilon",
    "\u03C6": "\\phi", "\u03D5": "\\varphi", "\u03C7": "\\chi", "\u03C8": "\\psi",
    "\u03C9": "\\omega", "\u0393": "\\Gamma", "\u0394": "\\Delta", "\u0398": "\\Theta",
    "\u039B": "\\Lambda", "\u039E": "\\Xi", "\u03A0": "\\Pi", "\u03A3": "\\Sigma",
    "\u03A6": "\\Phi", "\u03A8": "\\Psi", "\u03A9": "\\Omega",
    "\u221E": "\\infty", "\u2264": "\\le", "\u2265": "\\ge", "\u2260": "\\ne",
    "\u2248": "\\approx", "\u00D7": "\\times", "\u00F7": "\\div", "\u00B1": "\\pm",
    "\u2213": "\\mp", "\u00B7": "\\cdot", "\u22C5": "\\cdot", "\u2202": "\\partial",
    "\u2207": "\\nabla", "\u222B": "\\int", "\u222C": "\\iint", "\u222D": "\\iiint",
    "\u222E": "\\oint", "\u2211": "\\sum", "\u220F": "\\prod", "\u221A": "\\sqrt",
    "\u2208": "\\in", "\u2209": "\\notin", "\u2282": "\\subset", "\u2286": "\\subseteq",
    "\u222A": "\\cup", "\u2229": "\\cap", "\u2192": "\\to", "\u2190": "\\leftarrow",
    "\u21D2": "\\Rightarrow", "\u21D0": "\\Leftarrow", "\u21D4": "\\Leftrightarrow",
    "\u2200": "\\forall", "\u2203": "\\exists", "\u2205": "\\emptyset", "\u2227": "\\wedge",
    "\u2228": "\\vee", "\u00AC": "\\neg", "\u2261": "\\equiv", "\u221D": "\\propto"
  };

  const LATEX_FUNCS = new Set([
    "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
    "sinh", "cosh", "tanh", "coth", "log", "ln", "lg", "exp", "lim", "limsup",
    "liminf", "max", "min", "sup", "inf", "det", "gcd", "arg", "deg", "dim",
    "hom", "ker", "Pr", "mod"
  ]);

  const HTML_VOIDS = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
    "meta", "param", "source", "track", "wbr"
  ]);

  const HTML_ENTITIES = {
    amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ",
    ndash: "\u2013", mdash: "\u2014", lsquo: "\u2018", rsquo: "\u2019",
    ldquo: "\u201C", rdquo: "\u201D", bull: "\u2022", hellip: "\u2026",
    copy: "\u00A9", reg: "\u00AE", trade: "\u2122", times: "\u00D7",
    divide: "\u00F7", plusmn: "\u00B1", middot: "\u00B7", laquo: "\u00AB",
    raquo: "\u00BB"
  };

  function isStopped(stop) {
    if (!stop) return false;
    if (typeof stop === "function") return Boolean(stop());
    if (typeof stop === "object") return Boolean(stop.aborted || stop.stopped);
    return false;
  }

  function makeBlob(bytes, type) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    if (typeof Blob === "function") return new Blob([arr], { type: type || "application/octet-stream" });
    return {
      size: arr.byteLength,
      type: type || "application/octet-stream",
      arrayBuffer: function () { return Promise.resolve(arr.buffer.slice(arr.byteOffset, arr.byteOffset + arr.byteLength)); }
    };
  }

  function mimeFromPath(path) {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(path || ""));
    if (!m) return "application/octet-stream";
    return MIME_BY_EXT[m[1].toLowerCase()] || "application/octet-stream";
  }

  function baseNameNoExt(name) {
    const s = String(name || "").replace(/^.*[/\\]/, "");
    const idx = s.lastIndexOf(".");
    return idx > 0 ? s.slice(0, idx) : s;
  }

  function fileExt(name) {
    const s = String(name || "").replace(/^.*[/\\]/, "");
    const idx = s.lastIndexOf(".");
    return idx > 0 ? s.slice(idx + 1).toLowerCase() : "";
  }

  function safeUrl(url) {
    const s = String(url || "").trim();
    if (!s) return "";
    const low = s.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
    if (low.startsWith("javascript:") || low.startsWith("vbscript:") || low.startsWith("data:text/html")) return "";
    return s;
  }

  function addMissing(missing, msg) {
    if (!msg) return;
    if (missing.indexOf(msg) === -1) missing.push(msg);
  }

  function createIdGen() {
    let n = 0;
    return function (prefix) {
      n += 1;
      return (prefix || "b") + n;
    };
  }

  function makeRun(s, fmt) {
    const f = fmt || {};
    return {
      s: String(s || ""),
      b: Boolean(f.b),
      i: Boolean(f.i),
      u: Boolean(f.u),
      a: f.a ? safeUrl(f.a) : "",
      m: Boolean(f.m)
    };
  }

  function mergeRuns(runs) {
    const out = [];
    for (let k = 0; k < runs.length; k += 1) {
      const r = runs[k];
      if (!r || !r.s) continue;
      const prev = out.length > 0 ? out[out.length - 1] : null;
      if (prev && prev.b === r.b && prev.i === r.i && prev.u === r.u && prev.a === r.a && prev.m === r.m) {
        prev.s += r.s;
      } else {
        out.push({ s: r.s, b: r.b, i: r.i, u: r.u, a: r.a, m: r.m });
      }
    }
    return out;
  }

  function runsText(runs) {
    let s = "";
    for (let k = 0; k < runs.length; k += 1) s += runs[k].s;
    return s;
  }

  function makeBlock(nextId, type, extra) {
    const b = { id: nextId("b"), t: type, r: [] };
    if (extra) {
      if (extra.r) b.r = mergeRuns(extra.r);
      if (typeof extra["in"] === "number") b["in"] = extra["in"];
      if (typeof extra.tex === "string") b.tex = extra.tex;
      if (Array.isArray(extra.rows)) b.rows = extra.rows;
      if (typeof extra.head === "number") b.head = extra.head;
      if (typeof extra.f === "string") b.f = extra.f;
      if (typeof extra.caption === "string" && extra.caption) b.caption = extra.caption;
      if (extra.box) b.box = extra.box;
    }
    return b;
  }

  function decodeEntities(str) {
    return String(str || "").replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]+);/g, function (m, code) {
      if (code[0] === "#") {
        const num = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        if (!Number.isFinite(num) || num <= 0 || num > 0x10FFFF) return m;
        try { return String.fromCodePoint(num); } catch (e) { return m; }
      }
      if (Object.prototype.hasOwnProperty.call(HTML_ENTITIES, code)) return HTML_ENTITIES[code];
      return m;
    });
  }

  function decodeXmlEntities(str) {
    return String(str || "").replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|quot|apos|amp);/g, function (m, code) {
      if (code === "lt") return "<";
      if (code === "gt") return ">";
      if (code === "quot") return "\"";
      if (code === "apos") return "'";
      if (code === "amp") return "&";
      if (code[0] === "#") {
        const num = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        if (!Number.isFinite(num) || num <= 0 || num > 0x10FFFF) return m;
        try { return String.fromCodePoint(num); } catch (e) { return m; }
      }
      return m;
    });
  }

  function checkXmlSecurity(text, strictOoxml, missing) {
    if (typeof text !== "string") return { ok: false, cleaned: "" };
    if (text.length > MAX_XML_BYTES) {
      addMissing(missing, T("檔案內容超出安全上限，已中止讀取。", "File exceeds safety limits; reading aborted."));
      return { ok: false, cleaned: "" };
    }
    if (/<!\s*ENTITY\b/i.test(text)) {
      addMissing(missing, T("XML 包含不允許的實體宣告，已略過。", "XML contains disallowed entity declarations; skipped."));
      return { ok: false, cleaned: "" };
    }
    if (strictOoxml && /<!\s*DOCTYPE\b/i.test(text)) {
      addMissing(missing, T("XML 包含不允許的文件型別宣告，已略過。", "XML contains disallowed DOCTYPE declaration; skipped."));
      return { ok: false, cleaned: "" };
    }
    if (/<!\s*DOCTYPE\b[^>]*\[/i.test(text)) {
      addMissing(missing, T("XML 包含不允許的實體宣告，已略過。", "XML contains disallowed entity declarations; skipped."));
      return { ok: false, cleaned: "" };
    }
    let entCount = 0;
    const entRe = /&[A-Za-z0-9_#-]{1,40};/g;
    while (entRe.exec(text) !== null) {
      entCount += 1;
      if (entCount > 200000) {
        addMissing(missing, T("XML 包含過多實體參照，已略過。", "XML contains excessive entity references; skipped."));
        return { ok: false, cleaned: "" };
      }
    }
    let cleaned = text;
    if (!strictOoxml) {
      cleaned = cleaned.replace(/<!\s*DOCTYPE\b[^>]*>/i, "");
    }
    return { ok: true, cleaned: cleaned };
  }

  function createMiniElement(tagName, attrs) {
    const colon = tagName.indexOf(":");
    const local = colon >= 0 ? tagName.slice(colon + 1) : tagName;
    const attrList = [];
    const attrMap = Object.create(null);
    for (let i = 0; i < attrs.length; i += 1) {
      const a = attrs[i];
      const ac = a.name.indexOf(":");
      const al = ac >= 0 ? a.name.slice(ac + 1) : a.name;
      attrList.push({ name: a.name, localName: al, value: a.value });
      attrMap[a.name] = a.value;
    }
    const el = {
      nodeType: 1,
      nodeName: tagName,
      tagName: tagName,
      localName: local,
      attributes: attrList,
      childNodes: [],
      parentNode: null,
      getAttribute: function (n) {
        return Object.prototype.hasOwnProperty.call(attrMap, n) ? attrMap[n] : null;
      },
      get textContent() {
        let out = "";
        const stack = [el];
        while (stack.length > 0) {
          const cur = stack.pop();
          if (cur.nodeType === 3) {
            out += cur.nodeValue;
          } else if (cur.childNodes) {
            for (let i = cur.childNodes.length - 1; i >= 0; i -= 1) stack.push(cur.childNodes[i]);
          }
        }
        return out;
      },
      getElementsByTagName: function (name) {
        const res = [];
        const target = name === "*" ? "*" : name;
        const stack = [];
        for (let i = el.childNodes.length - 1; i >= 0; i -= 1) stack.push(el.childNodes[i]);
        while (stack.length > 0) {
          const cur = stack.pop();
          if (cur.nodeType !== 1) continue;
          if (target === "*" || cur.tagName === target || cur.localName === target) res.push(cur);
          for (let i = cur.childNodes.length - 1; i >= 0; i -= 1) stack.push(cur.childNodes[i]);
        }
        return res;
      }
    };
    return el;
  }

  function parseXmlFallback(text) {
    const doc = { nodeType: 9, childNodes: [], documentElement: null };
    const stack = [doc];
    const len = text.length;
    let i = 0;
    let malformed = false;
    while (i < len) {
      const lt = text.indexOf("<", i);
      if (lt < 0) {
        const tail = text.slice(i);
        if (tail && stack.length > 1) {
          stack[stack.length - 1].childNodes.push({ nodeType: 3, nodeValue: decodeXmlEntities(tail) });
        }
        break;
      }
      if (lt > i && stack.length > 1) {
        stack[stack.length - 1].childNodes.push({ nodeType: 3, nodeValue: decodeXmlEntities(text.slice(i, lt)) });
      }
      if (text.startsWith("<!--", lt)) {
        const end = text.indexOf("-->", lt + 4);
        if (end < 0) { malformed = true; break; }
        i = end + 3;
        continue;
      }
      if (text.startsWith("<![CDATA[", lt)) {
        const end = text.indexOf("]]>", lt + 9);
        if (end < 0) { malformed = true; break; }
        if (stack.length > 1) {
          stack[stack.length - 1].childNodes.push({ nodeType: 3, nodeValue: text.slice(lt + 9, end) });
        }
        i = end + 3;
        continue;
      }
      if (text.startsWith("<?", lt)) {
        const end = text.indexOf("?>", lt + 2);
        if (end < 0) { malformed = true; break; }
        i = end + 2;
        continue;
      }
      if (text.startsWith("<!", lt)) {
        const end = text.indexOf(">", lt + 2);
        if (end < 0) { malformed = true; break; }
        i = end + 1;
        continue;
      }
      if (text[lt + 1] === "/") {
        const gt = text.indexOf(">", lt + 2);
        if (gt < 0) { malformed = true; break; }
        const closeName = text.slice(lt + 2, gt).trim();
        if (stack.length <= 1) { malformed = true; i = gt + 1; continue; }
        const top = stack[stack.length - 1];
        if (top.tagName === closeName) {
          stack.pop();
        } else {
          malformed = true;
          let found = -1;
          for (let k = stack.length - 1; k >= 1; k -= 1) {
            if (stack[k].tagName === closeName) { found = k; break; }
          }
          if (found >= 1) stack.length = found;
        }
        i = gt + 1;
        continue;
      }
      let j = lt + 1;
      while (j < len && !/[\s/>]/.test(text[j])) j += 1;
      const tagName = text.slice(lt + 1, j);
      if (!tagName) { malformed = true; i = lt + 1; continue; }
      const attrs = [];
      let selfClose = false;
      let closedTag = false;
      while (j < len) {
        while (j < len && /\s/.test(text[j])) j += 1;
        if (j >= len) break;
        if (text[j] === "/" && text[j + 1] === ">") {
          selfClose = true;
          j += 2;
          closedTag = true;
          break;
        }
        if (text[j] === ">") {
          j += 1;
          closedTag = true;
          break;
        }
        const aStart = j;
        while (j < len && !/[\s=/>]/.test(text[j])) j += 1;
        const aName = text.slice(aStart, j);
        while (j < len && /\s/.test(text[j])) j += 1;
        let aVal = "";
        if (text[j] === "=") {
          j += 1;
          while (j < len && /\s/.test(text[j])) j += 1;
          const q = text[j];
          if (q === "\"" || q === "'") {
            j += 1;
            const vStart = j;
            const vEnd = text.indexOf(q, j);
            if (vEnd < 0) { malformed = true; j = len; break; }
            aVal = decodeXmlEntities(text.slice(vStart, vEnd));
            j = vEnd + 1;
          } else {
            const vStart = j;
            while (j < len && !/[\s/>]/.test(text[j])) j += 1;
            aVal = decodeXmlEntities(text.slice(vStart, j));
          }
        }
        if (aName) attrs.push({ name: aName, value: aVal });
      }
      if (!closedTag) { malformed = true; break; }
      const el = createMiniElement(tagName, attrs);
      const parent = stack[stack.length - 1];
      el.parentNode = parent;
      parent.childNodes.push(el);
      if (parent === doc && !doc.documentElement) doc.documentElement = el;
      if (!selfClose) {
        if (stack.length >= MAX_XML_DEPTH) throw new Error("XML depth exceeded");
        stack.push(el);
      }
      i = j;
    }
    if (stack.length > 1) malformed = true;
    doc._malformed = malformed;
    doc.getElementsByTagName = function (name) {
      return doc.documentElement ? (
        (name === "*" || doc.documentElement.tagName === name || doc.documentElement.localName === name
          ? [doc.documentElement] : []).concat(doc.documentElement.getElementsByTagName(name))
      ) : [];
    };
    return doc;
  }

  function parseXmlSafe(text, strictOoxml, missing) {
    const chk = checkXmlSecurity(text, strictOoxml, missing);
    if (!chk.ok) return null;
    try {
      const doc = xmlFn ? xmlFn(chk.cleaned) : parseXmlFallback(chk.cleaned);
      if (!doc || !doc.documentElement) {
        addMissing(missing, T("檔案已損毀或格式不符。", "File is damaged or invalid."));
        return null;
      }
      if (doc._malformed) {
        addMissing(missing, T("部分 XML 內容不完整，已盡力解析。", "Some XML content is truncated; parsed partially."));
      }
      const rootLocal = elLocal(doc.documentElement).toLowerCase();
      if (rootLocal === "parsererror" || (doc.getElementsByTagName && doc.getElementsByTagName("parsererror").length > 0)) {
        addMissing(missing, T("檔案已損毀或格式不符。", "File is damaged or invalid."));
        return null;
      }
      return doc;
    } catch (e) {
      addMissing(missing, T("檔案已損毀或格式不符。", "File is damaged or invalid."));
      return null;
    }
  }

  function elLocal(node) {
    if (!node) return "";
    if (node.localName) return String(node.localName);
    const n = String(node.nodeName || node.tagName || "");
    const c = n.indexOf(":");
    return c >= 0 ? n.slice(c + 1) : n;
  }

  function elChildren(node) {
    const out = [];
    if (!node || !node.childNodes) return out;
    const list = node.childNodes;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].nodeType === 1) out.push(list[i]);
    }
    return out;
  }

  function elFirst(node, local) {
    if (!node || !node.childNodes) return null;
    const list = node.childNodes;
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c && c.nodeType === 1 && elLocal(c) === local) return c;
    }
    return null;
  }

  function elAllDirect(node, local) {
    const out = [];
    if (!node || !node.childNodes) return out;
    const list = node.childNodes;
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c && c.nodeType === 1 && elLocal(c) === local) out.push(c);
    }
    return out;
  }

  function elFindAll(node, local) {
    const out = [];
    if (!node || !node.childNodes) return out;
    const stack = [];
    for (let i = node.childNodes.length - 1; i >= 0; i -= 1) stack.push(node.childNodes[i]);
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur || cur.nodeType !== 1) continue;
      if (elLocal(cur) === local) out.push(cur);
      if (cur.childNodes) {
        for (let i = cur.childNodes.length - 1; i >= 0; i -= 1) stack.push(cur.childNodes[i]);
      }
    }
    return out;
  }

  function attr(el, name) {
    if (!el) return null;
    if (typeof el.getAttribute === "function") {
      const exact = el.getAttribute(name);
      if (exact !== null && exact !== undefined) return exact;
    }
    if (el.attributes) {
      for (let i = 0; i < el.attributes.length; i += 1) {
        const a = el.attributes[i];
        const an = String(a.name || "");
        const al = a.localName || (an.indexOf(":") >= 0 ? an.slice(an.indexOf(":") + 1) : an);
        if (an === name || al === name) return a.value;
      }
    }
    return null;
  }

  function relAttr(el, local) {
    if (!el) return null;
    const rName = "r:" + local;
    if (typeof el.getAttribute === "function") {
      const v = el.getAttribute(rName);
      if (v !== null && v !== undefined) return v;
    }
    if (typeof el.getAttributeNS === "function") {
      const v = el.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", local);
      if (v) return v;
    }
    if (el.attributes) {
      for (let i = 0; i < el.attributes.length; i += 1) {
        const a = el.attributes[i];
        const an = String(a.name || "");
        if (an.endsWith(":" + local)) return a.value;
      }
    }
    return attr(el, local);
  }

  function isSafeArchivePath(p) {
    if (typeof p !== "string" || !p || p.indexOf("\0") >= 0) return false;
    if (p[0] === "/" || p[0] === "\\" || /^[A-Za-z]:/.test(p)) return false;
    const segs = p.split(/[/\\]+/);
    for (let i = 0; i < segs.length; i += 1) {
      if (segs[i] === "..") return false;
    }
    return true;
  }

  function normArchiveKey(p) {
    return String(p || "").replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+/g, "/");
  }

  function resolveArchivePath(baseFile, target) {
    const t = String(target || "").trim();
    if (!t || t.indexOf("\0") >= 0 || /^[A-Za-z]:/.test(t)) return null;
    const stack = [];
    if (t[0] !== "/" && t[0] !== "\\") {
      const baseSegs = normArchiveKey(baseFile).split("/");
      baseSegs.pop();
      for (let i = 0; i < baseSegs.length; i += 1) {
        if (baseSegs[i]) stack.push(baseSegs[i]);
      }
    }
    const segs = t.split(/[/\\]+/);
    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i];
      if (!s || s === ".") continue;
      if (s === "..") {
        if (stack.length === 0) return null;
        stack.pop();
      } else {
        stack.push(s);
      }
    }
    return stack.join("/");
  }

  async function openArchive(blob, rawSize, missing, stop) {
    if (!unzipFn) {
      addMissing(missing, T("缺少解壓縮元件，無法讀取此格式。", "Archive reader is missing; cannot read this format."));
      return null;
    }
    let rawMap;
    try {
      rawMap = await unzipFn(blob);
    } catch (e) {
      addMissing(missing, T("壓縮檔已損毀或無法開啟。", "Archive is damaged or cannot be opened."));
      return null;
    }
    if (!rawMap || typeof rawMap.entries !== "function") {
      addMissing(missing, T("壓縮檔格式不符。", "Invalid archive structure."));
      return null;
    }
    const entries = new Map();
    const lowerMap = new Map();
    let count = 0;
    let bombHit = false;
    for (const pair of rawMap.entries()) {
      if (isStopped(stop)) {
        addMissing(missing, T("讀取已中止。", "Reading aborted."));
        return null;
      }
      count += 1;
      if (count > MAX_ENTRIES) {
        bombHit = true;
        addMissing(missing, T("檔案內容超出安全上限，已中止讀取。", "File exceeds safety limits; reading aborted."));
        break;
      }
      const k = String(pair[0] || "");
      const fn = pair[1];
      if (!isSafeArchivePath(k)) {
        addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
        continue;
      }
      const nk = normArchiveKey(k);
      if (typeof fn === "function") {
        entries.set(nk, fn);
        lowerMap.set(nk.toLowerCase(), nk);
      }
    }
    let totalBytes = 0;

    function lookup(path) {
      const nk = normArchiveKey(path);
      if (entries.has(nk)) return entries.get(nk);
      const lk = lowerMap.get(nk.toLowerCase());
      return lk ? entries.get(lk) : null;
    }

    async function readBytes(path, maxBytes) {
      if (bombHit) return null;
      if (isStopped(stop)) {
        addMissing(missing, T("讀取已中止。", "Reading aborted."));
        return null;
      }
      const getter = lookup(path);
      if (!getter) return null;
      let data;
      try {
        data = await getter();
      } catch (e) {
        addMissing(missing, T("壓縮檔項目已損毀，已略過。", "Archive entry is damaged; skipped."));
        return null;
      }
      const bytes = data instanceof Uint8Array ? data : (data instanceof ArrayBuffer ? new Uint8Array(data) : null);
      if (!bytes) return null;
      const limit = maxBytes || MAX_XML_BYTES;
      if (bytes.byteLength > limit) {
        bombHit = true;
        addMissing(missing, T("檔案內容超出安全上限，已中止讀取。", "File exceeds safety limits; reading aborted."));
        return null;
      }
      totalBytes += bytes.byteLength;
      if (totalBytes > MAX_TOTAL_BYTES || (rawSize >= 128 && totalBytes > 16 * 1024 * 1024 && totalBytes / rawSize > 200)) {
        bombHit = true;
        addMissing(missing, T("檔案內容超出安全上限，已中止讀取。", "File exceeds safety limits; reading aborted."));
        return null;
      }
      return bytes;
    }

    async function readText(path) {
      const bytes = await readBytes(path, MAX_XML_BYTES);
      if (!bytes) return null;
      return decodeTextBytes(bytes, missing);
    }

    return {
      entries: entries,
      has: function (p) { return Boolean(lookup(p)); },
      keys: function () { return Array.from(entries.keys()); },
      readBytes: readBytes,
      readText: readText,
      isBomb: function () { return bombHit; }
    };
  }

  function decodeUtf16Fallback(bytes, le) {
    let out = "";
    const end = bytes.length - (bytes.length % 2);
    for (let i = 0; i < end; i += 2) {
      const code = le ? (bytes[i] | (bytes[i + 1] << 8)) : ((bytes[i] << 8) | bytes[i + 1]);
      out += String.fromCharCode(code);
    }
    return out;
  }

  function decodeTextBytes(bytes, missing) {
    if (!bytes || bytes.byteLength === 0) return "";
    const view = bytes.byteLength > MAX_TEXT_BYTES ? bytes.subarray(0, MAX_TEXT_BYTES) : bytes;
    if (bytes.byteLength > MAX_TEXT_BYTES) {
      addMissing(missing, T("檔案內容過大，已截斷讀取。", "File content is too large; truncated."));
    }
    if (view.length >= 2 && view[0] === 0xFF && view[1] === 0xFE) {
      const body = view.subarray(2);
      try { return new TextDecoder("utf-16le").decode(body); } catch (e) { return decodeUtf16Fallback(body, true); }
    }
    if (view.length >= 2 && view[0] === 0xFE && view[1] === 0xFF) {
      const body = view.subarray(2);
      try { return new TextDecoder("utf-16be").decode(body); } catch (e) { return decodeUtf16Fallback(body, false); }
    }
    if (view.length >= 3 && view[0] === 0xEF && view[1] === 0xBB && view[2] === 0xBF) {
      try { return new TextDecoder("utf-8").decode(view.subarray(3)); } catch (e) { return ""; }
    }
    const sampleLen = Math.min(view.length, 4096);
    if (sampleLen >= 4) {
      let evenZero = 0;
      let oddZero = 0;
      const pairs = Math.floor(sampleLen / 2);
      for (let i = 0; i < pairs * 2; i += 2) {
        if (view[i] === 0) evenZero += 1;
        if (view[i + 1] === 0) oddZero += 1;
      }
      if (oddZero / pairs > 0.25 && evenZero / pairs < 0.05) {
        try { return new TextDecoder("utf-16le").decode(view); } catch (e) { return decodeUtf16Fallback(view, true); }
      }
      if (evenZero / pairs > 0.25 && oddZero / pairs < 0.05) {
        try { return new TextDecoder("utf-16be").decode(view); } catch (e) { return decodeUtf16Fallback(view, false); }
      }
    }
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(view);
    } catch (e) {
      try {
        return new TextDecoder("big5").decode(view);
      } catch (e2) {
        addMissing(missing, T("文字編碼無法完整辨識，已使用相容模式讀取。", "Text encoding could not be fully identified; read in fallback mode."));
        return new TextDecoder("utf-8").decode(view);
      }
    }
  }

  function parseRels(xmlText, missing) {
    const map = new Map();
    if (!xmlText) return map;
    const doc = parseXmlSafe(xmlText, true, missing);
    if (!doc) return map;
    const rels = elFindAll(doc.documentElement, "Relationship");
    for (let i = 0; i < rels.length; i += 1) {
      const r = rels[i];
      const id = attr(r, "Id");
      const target = attr(r, "Target");
      const type = attr(r, "Type") || "";
      const mode = attr(r, "TargetMode") || "";
      if (id && target) map.set(id, { target: target, type: type, external: mode.toLowerCase() === "external" });
    }
    return map;
  }

  function mapMathSymbols(str) {
    let out = "";
    for (const ch of str) {
      if (Object.prototype.hasOwnProperty.call(MATH_SYMS, ch)) {
        out += MATH_SYMS[ch] + " ";
      } else {
        out += ch;
      }
    }
    return out.replace(/\s+/g, " ").trim();
  }

  function ommlToLatex(node) {
    if (!node) return "";
    const local = elLocal(node);
    if (local === "oMathPara") {
      const parts = [];
      const kids = elChildren(node);
      for (let i = 0; i < kids.length; i += 1) {
        if (elLocal(kids[i]) === "oMath") {
          const t = ommlToLatex(kids[i]);
          if (t) parts.push(t);
        }
      }
      return parts.join(" \\\\ ");
    }
    if (local === "oMath" || local === "e" || local === "num" || local === "den" || local === "sup" || local === "sub" || local === "deg" || local === "lim" || local === "fName") {
      const parts = [];
      const kids = elChildren(node);
      for (let i = 0; i < kids.length; i += 1) {
        const t = ommlToLatex(kids[i]);
        if (t) parts.push(t);
      }
      return parts.join(" ").replace(/\s+/g, " ").trim();
    }
    if (local === "r") {
      const ts = elFindAll(node, "t");
      let raw = "";
      for (let i = 0; i < ts.length; i += 1) raw += ts[i].textContent || "";
      return mapMathSymbols(raw);
    }
    if (local === "f") {
      const pr = elFirst(node, "fPr");
      const typeEl = pr ? elFirst(pr, "type") : null;
      const fType = typeEl ? attr(typeEl, "val") : "bar";
      const num = ommlToLatex(elFirst(node, "num"));
      const den = ommlToLatex(elFirst(node, "den"));
      if (fType === "noBar") return "\\binom{" + num + "}{" + den + "}";
      if (fType === "lin") return "{" + num + "}/{" + den + "}";
      return "\\frac{" + num + "}{" + den + "}";
    }
    if (local === "rad") {
      const pr = elFirst(node, "radPr");
      const hideEl = pr ? elFirst(pr, "degHide") : null;
      const hide = hideEl && (attr(hideEl, "val") === "1" || attr(hideEl, "val") === "true" || attr(hideEl, "val") === "on");
      const deg = hide ? "" : ommlToLatex(elFirst(node, "deg"));
      const base = ommlToLatex(elFirst(node, "e"));
      return deg ? "\\sqrt[" + deg + "]{" + base + "}" : "\\sqrt{" + base + "}";
    }
    if (local === "sSup") {
      return ommlToLatex(elFirst(node, "e")) + "^{" + ommlToLatex(elFirst(node, "sup")) + "}";
    }
    if (local === "sSub") {
      return ommlToLatex(elFirst(node, "e")) + "_{" + ommlToLatex(elFirst(node, "sub")) + "}";
    }
    if (local === "sSubSup") {
      return ommlToLatex(elFirst(node, "e")) + "_{" + ommlToLatex(elFirst(node, "sub")) + "}^{" + ommlToLatex(elFirst(node, "sup")) + "}";
    }
    if (local === "sPre") {
      return "{}_{" + ommlToLatex(elFirst(node, "sub")) + "}^{" + ommlToLatex(elFirst(node, "sup")) + "}" + ommlToLatex(elFirst(node, "e"));
    }
    if (local === "nary") {
      const pr = elFirst(node, "naryPr");
      const chrEl = pr ? elFirst(pr, "chr") : null;
      const chr = chrEl ? (attr(chrEl, "val") || "\u222B") : "\u222B";
      const op = Object.prototype.hasOwnProperty.call(MATH_SYMS, chr) ? MATH_SYMS[chr] : (chr === "\u22C3" ? "\\bigcup" : chr === "\u22C2" ? "\\bigcap" : chr);
      const sub = ommlToLatex(elFirst(node, "sub"));
      const sup = ommlToLatex(elFirst(node, "sup"));
      const body = ommlToLatex(elFirst(node, "e"));
      return (op + (sub ? "_{" + sub + "}" : "") + (sup ? "^{" + sup + "}" : "") + (body ? " " + body : "")).trim();
    }
    if (local === "m") {
      const mrs = elAllDirect(node, "mr");
      const rows = [];
      for (let i = 0; i < mrs.length; i += 1) {
        const es = elAllDirect(mrs[i], "e");
        const cells = [];
        for (let j = 0; j < es.length; j += 1) cells.push(ommlToLatex(es[j]));
        rows.push(cells.join(" & "));
      }
      return "\\begin{matrix} " + rows.join(" \\\\ ") + " \\end{matrix}";
    }
    if (local === "acc") {
      const pr = elFirst(node, "accPr");
      const chrEl = pr ? elFirst(pr, "chr") : null;
      const chr = chrEl ? (attr(chrEl, "val") || "\u0302") : "\u0302";
      const base = ommlToLatex(elFirst(node, "e"));
      const accMap = {
        "\u0302": "\\hat", "^": "\\hat", "\u0304": "\\bar", "\u00AF": "\\bar", "-": "\\bar",
        "\u0303": "\\tilde", "~": "\\tilde", "\u20D7": "\\vec", "\u2192": "\\vec",
        "\u0307": "\\dot", "\u0308": "\\ddot", "\u0301": "\\acute", "\u0300": "\\grave",
        "\u0306": "\\breve", "\u030C": "\\check"
      };
      const cmd = accMap[chr] || "\\hat";
      return cmd + "{" + base + "}";
    }
    if (local === "func") {
      const rawName = ommlToLatex(elFirst(node, "fName")).trim();
      const arg = ommlToLatex(elFirst(node, "e")).trim();
      const baseWord = rawName.split(/[_\s^]/)[0];
      let fnTex;
      if (LATEX_FUNCS.has(rawName)) {
        fnTex = "\\" + rawName;
      } else if (LATEX_FUNCS.has(baseWord)) {
        fnTex = "\\" + rawName;
      } else {
        fnTex = "\\operatorname{" + rawName + "}";
      }
      return arg ? fnTex + " " + arg : fnTex;
    }
    if (local === "d") {
      const pr = elFirst(node, "dPr");
      const begEl = pr ? elFirst(pr, "begChr") : null;
      const endEl = pr ? elFirst(pr, "endChr") : null;
      const sepEl = pr ? elFirst(pr, "sepChr") : null;
      const escDelim = function (d) {
        if (!d) return ".";
        if (d === "{" || d === "}") return "\\" + d;
        return d;
      };
      const beg = begEl ? escDelim(attr(begEl, "val")) : "(";
      const end = endEl ? escDelim(attr(endEl, "val")) : ")";
      const sep = sepEl ? (attr(sepEl, "val") || ",") : ",";
      const es = elAllDirect(node, "e");
      const items = [];
      for (let i = 0; i < es.length; i += 1) items.push(ommlToLatex(es[i]));
      return "\\left" + beg + " " + items.join(sep + " ") + " \\right" + end;
    }
    if (local === "limLow") {
      const base = ommlToLatex(elFirst(node, "e"));
      const lim = ommlToLatex(elFirst(node, "lim"));
      const bTex = LATEX_FUNCS.has(base) ? "\\" + base : base;
      return bTex + "_{" + lim + "}";
    }
    if (local === "limUpp") {
      const base = ommlToLatex(elFirst(node, "e"));
      const lim = ommlToLatex(elFirst(node, "lim"));
      return base + "^{" + lim + "}";
    }
    if (local === "bar") {
      const pr = elFirst(node, "barPr");
      const posEl = pr ? elFirst(pr, "pos") : null;
      const pos = posEl ? attr(posEl, "val") : "top";
      const base = ommlToLatex(elFirst(node, "e"));
      return (pos === "bot" ? "\\underline{" : "\\overline{") + base + "}";
    }
    if (local === "eqArr") {
      const es = elAllDirect(node, "e");
      const rows = [];
      for (let i = 0; i < es.length; i += 1) rows.push(ommlToLatex(es[i]));
      return "\\begin{aligned} " + rows.join(" \\\\ ") + " \\end{aligned}";
    }
    if (local === "box" || local === "borderBox" || local === "groupChr" || local === "phant") {
      return ommlToLatex(elFirst(node, "e"));
    }
    return "";
  }

  function isDocxToggleOn(el) {
    if (!el) return false;
    const v = attr(el, "val");
    if (v === null || v === undefined || v === "") return true;
    const low = String(v).toLowerCase();
    return low !== "0" && low !== "false" && low !== "off" && low !== "none";
  }

  function isMonoFont(name) {
    return /mono|courier|consolas|menlo|monaco|fira\s*code|source\s*code|dejavu\s*sans\s*mono/i.test(String(name || ""));
  }

  async function readDocx(fileObj, missing, stop) {
    const nextId = createIdGen();
    const pictures = [];
    const picByPath = new Map();
    const arch = await openArchive(fileObj.blob, fileObj.size, missing, stop);
    if (!arch) return { name: fileObj.name, kind: "docx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };

    const docXmlText = await arch.readText("word/document.xml");
    if (!docXmlText) {
      addMissing(missing, T("缺少主要文件內容（word/document.xml）。", "Missing main document content (word/document.xml)."));
      return { name: fileObj.name, kind: "docx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const docXml = parseXmlSafe(docXmlText, true, missing);
    if (!docXml) {
      return { name: fileObj.name, kind: "docx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }

    let docTitle = "";
    const coreText = await arch.readText("docProps/core.xml");
    if (coreText) {
      const coreDoc = parseXmlSafe(coreText, true, missing);
      if (coreDoc) {
        const titles = elFindAll(coreDoc.documentElement, "title");
        if (titles.length > 0) docTitle = (titles[0].textContent || "").trim();
      }
    }

    const rels = parseRels(await arch.readText("word/_rels/document.xml.rels"), missing);

    const styles = new Map();
    const stylesText = await arch.readText("word/styles.xml");
    if (stylesText) {
      const stylesDoc = parseXmlSafe(stylesText, true, missing);
      if (stylesDoc) {
        const stNodes = elFindAll(stylesDoc.documentElement, "style");
        for (let i = 0; i < stNodes.length; i += 1) {
          const st = stNodes[i];
          const sid = attr(st, "styleId");
          if (!sid) continue;
          const nameEl = elFirst(st, "name");
          const basedEl = elFirst(st, "basedOn");
          const pPr = elFirst(st, "pPr");
          const olEl = pPr ? elFirst(pPr, "outlineLvl") : null;
          const numPr = pPr ? elFirst(pPr, "numPr") : null;
          const ilvlEl = numPr ? elFirst(numPr, "ilvl") : null;
          const numIdEl = numPr ? elFirst(numPr, "numId") : null;
          styles.set(sid, {
            name: nameEl ? String(attr(nameEl, "val") || "") : "",
            basedOn: basedEl ? String(attr(basedEl, "val") || "") : "",
            outlineLvl: olEl && attr(olEl, "val") !== null ? parseInt(attr(olEl, "val"), 10) : null,
            numId: numIdEl ? attr(numIdEl, "val") : null,
            ilvl: ilvlEl ? parseInt(attr(ilvlEl, "val"), 10) : 0
          });
        }
      }
    }

    function resolveStyle(sid) {
      const seen = new Set();
      let cur = sid;
      const out = { name: "", outlineLvl: null, numId: null, ilvl: 0, chain: [] };
      while (cur && !seen.has(cur) && styles.has(cur)) {
        seen.add(cur);
        const s = styles.get(cur);
        out.chain.push(cur, s.name);
        if (!out.name && s.name) out.name = s.name;
        if (out.outlineLvl === null && s.outlineLvl !== null && Number.isFinite(s.outlineLvl)) out.outlineLvl = s.outlineLvl;
        if (out.numId === null && s.numId !== null) {
          out.numId = s.numId;
          out.ilvl = Number.isFinite(s.ilvl) ? s.ilvl : 0;
        }
        cur = s.basedOn;
      }
      return out;
    }

    const abstractNums = new Map();
    const numToAbstract = new Map();
    const numText = await arch.readText("word/numbering.xml");
    if (numText) {
      const numDoc = parseXmlSafe(numText, true, missing);
      if (numDoc) {
        const absList = elFindAll(numDoc.documentElement, "abstractNum");
        for (let i = 0; i < absList.length; i += 1) {
          const abs = absList[i];
          const aid = attr(abs, "abstractNumId");
          const lvls = new Map();
          const lNodes = elAllDirect(abs, "lvl");
          for (let j = 0; j < lNodes.length; j += 1) {
            const ilvl = parseInt(attr(lNodes[j], "ilvl") || "0", 10);
            const fmtEl = elFirst(lNodes[j], "numFmt");
            const fmt = fmtEl ? String(attr(fmtEl, "val") || "") : "bullet";
            lvls.set(ilvl, fmt);
          }
          if (aid !== null) abstractNums.set(String(aid), lvls);
        }
        const nums = elFindAll(numDoc.documentElement, "num");
        for (let i = 0; i < nums.length; i += 1) {
          const nid = attr(nums[i], "numId");
          const aRef = elFirst(nums[i], "abstractNumId");
          const aid = aRef ? attr(aRef, "val") : null;
          if (nid !== null && aid !== null) numToAbstract.set(String(nid), String(aid));
        }
      }
    }

    function listTypeFor(numId, ilvl) {
      const aid = numToAbstract.get(String(numId));
      const lvls = aid ? abstractNums.get(aid) : null;
      const fmt = lvls && lvls.has(ilvl) ? lvls.get(ilvl) : "";
      if (!fmt || fmt === "bullet") return "ul";
      return "ol";
    }

    const footnotesMap = new Map();
    const fnText = await arch.readText("word/footnotes.xml");
    if (fnText) {
      const fnDoc = parseXmlSafe(fnText, true, missing);
      if (fnDoc) {
        const fns = elFindAll(fnDoc.documentElement, "footnote");
        for (let i = 0; i < fns.length; i += 1) {
          const fn = fns[i];
          const fid = attr(fn, "id");
          const ftype = attr(fn, "type");
          if (fid === null || ftype === "separator" || ftype === "continuationSeparator" || Number(fid) <= 0) continue;
          const ps = elAllDirect(fn, "p");
          const texts = [];
          for (let j = 0; j < ps.length; j += 1) {
            const t = extractDocxSimpleText(ps[j]);
            if (t) texts.push(t);
          }
          if (texts.length > 0) footnotesMap.set(String(fid), texts.join(" "));
        }
      }
    }

    function extractDocxSimpleText(node) {
      const parts = [];
      const kids = elChildren(node);
      for (let i = 0; i < kids.length; i += 1) {
        const c = kids[i];
        const loc = elLocal(c);
        if (loc === "del" || loc === "moveFrom" || loc === "commentRangeStart" || loc === "commentRangeEnd" || loc === "commentReference" || loc === "pPr" || loc === "rPr") continue;
        if (loc === "ins" || loc === "moveTo" || loc === "hyperlink" || loc === "sdt" || loc === "sdtContent") {
          parts.push(extractDocxSimpleText(c));
        } else if (loc === "oMath" || loc === "oMathPara") {
          parts.push(ommlToLatex(c));
        } else if (loc === "r") {
          const rKids = elChildren(c);
          for (let j = 0; j < rKids.length; j += 1) {
            const rl = elLocal(rKids[j]);
            if (rl === "t") parts.push(rKids[j].textContent || "");
            else if (rl === "tab") parts.push("\t");
            else if (rl === "br" || rl === "cr") parts.push("\n");
          }
        }
      }
      return parts.join("").trim();
    }

    async function loadPictureByRid(rid) {
      if (!rid || !rels.has(rid)) return null;
      const rel = rels.get(rid);
      if (rel.external) return null;
      const resolved = resolveArchivePath("word/document.xml", rel.target);
      if (!resolved) {
        addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
        return null;
      }
      if (picByPath.has(resolved)) return picByPath.get(resolved);
      if (pictures.length >= MAX_PICTURES) return null;
      const bytes = await arch.readBytes(resolved, MAX_MEDIA_BYTES);
      if (!bytes) return null;
      const picId = nextId("pic-");
      pictures.push({ id: picId, blob: makeBlob(bytes, mimeFromPath(resolved)), page: 1 });
      picByPath.set(resolved, picId);
      return picId;
    }

    const usedFootnotes = [];
    const usedFootnoteSet = new Set();

    async function collectParagraphContent(pNode, linkUrl, runsOut, imgsOut, mathsOut) {
      const kids = elChildren(pNode);
      for (let i = 0; i < kids.length; i += 1) {
        const c = kids[i];
        const loc = elLocal(c);
        if (loc === "pPr" || loc === "del" || loc === "moveFrom" || loc === "commentRangeStart" || loc === "commentRangeEnd" || loc === "commentReference" || loc === "bookmarkStart" || loc === "bookmarkEnd") {
          continue;
        }
        if (loc === "ins" || loc === "moveTo" || loc === "smartTag" || loc === "sdt" || loc === "sdtContent") {
          await collectParagraphContent(c, linkUrl, runsOut, imgsOut, mathsOut);
          continue;
        }
        if (loc === "hyperlink") {
          const rid = relAttr(c, "id");
          const anchor = attr(c, "anchor");
          let href = "";
          if (rid && rels.has(rid)) href = safeUrl(rels.get(rid).target);
          else if (anchor) href = "#" + anchor;
          await collectParagraphContent(c, href, runsOut, imgsOut, mathsOut);
          continue;
        }
        if (loc === "oMathPara" || loc === "oMath") {
          const tex = ommlToLatex(c);
          if (tex) {
            mathsOut.push({ tex: tex, isPara: loc === "oMathPara" });
            runsOut.push(makeRun(tex, { m: true }));
          }
          continue;
        }
        if (loc === "r") {
          const rPr = elFirst(c, "rPr");
          const b = rPr ? isDocxToggleOn(elFirst(rPr, "b")) : false;
          const it = rPr ? isDocxToggleOn(elFirst(rPr, "i")) : false;
          const uEl = rPr ? elFirst(rPr, "u") : null;
          const u = uEl ? (String(attr(uEl, "val") || "single").toLowerCase() !== "none") : false;
          const rFonts = rPr ? elFirst(rPr, "rFonts") : null;
          const rStyle = rPr ? elFirst(rPr, "rStyle") : null;
          const m = Boolean(
            (rFonts && (isMonoFont(attr(rFonts, "ascii")) || isMonoFont(attr(rFonts, "hAnsi")))) ||
            (rStyle && /code|mono|verbatim/i.test(String(attr(rStyle, "val") || "")))
          );
          const rKids = elChildren(c);
          for (let j = 0; j < rKids.length; j += 1) {
            const rc = rKids[j];
            const rl = elLocal(rc);
            if (rl === "t") {
              const txt = rc.textContent || "";
              if (txt) runsOut.push(makeRun(txt, { b: b, i: it, u: u, a: linkUrl, m: m }));
            } else if (rl === "tab") {
              runsOut.push(makeRun("\t", { b: b, i: it, u: u, a: linkUrl, m: m }));
            } else if (rl === "br" || rl === "cr") {
              runsOut.push(makeRun("\n", { b: b, i: it, u: u, a: linkUrl, m: m }));
            } else if (rl === "footnoteReference") {
              const fid = attr(rc, "id");
              if (fid && footnotesMap.has(String(fid))) {
                const key = String(fid);
                if (!usedFootnoteSet.has(key)) {
                  usedFootnoteSet.add(key);
                  usedFootnotes.push(key);
                }
                runsOut.push(makeRun("[" + key + "]", { b: b, i: it, u: u, a: linkUrl, m: false }));
              }
            } else if (rl === "drawing" || rl === "pict") {
              const blips = elFindAll(rc, "blip");
              const docPrs = elFindAll(rc, "docPr");
              const caption = docPrs.length > 0 ? String(attr(docPrs[0], "descr") || attr(docPrs[0], "title") || attr(docPrs[0], "name") || "") : "";
              for (let k = 0; k < blips.length; k += 1) {
                const rid = relAttr(blips[k], "embed") || relAttr(blips[k], "link");
                const picId = await loadPictureByRid(rid);
                if (picId) imgsOut.push({ f: picId, caption: caption });
              }
              const vImgs = elFindAll(rc, "imagedata");
              for (let k = 0; k < vImgs.length; k += 1) {
                const rid = relAttr(vImgs[k], "id");
                const picId = await loadPictureByRid(rid);
                if (picId) imgsOut.push({ f: picId, caption: caption });
              }
            }
          }
        }
      }
    }

    function headingTypeFromStyle(pPr) {
      const pStyleEl = pPr ? elFirst(pPr, "pStyle") : null;
      const sid = pStyleEl ? String(attr(pStyleEl, "val") || "") : "";
      const st = resolveStyle(sid);
      const pOl = pPr ? elFirst(pPr, "outlineLvl") : null;
      const outlineLvl = pOl && attr(pOl, "val") !== null ? parseInt(attr(pOl, "val"), 10) : st.outlineLvl;
      if (outlineLvl !== null && Number.isFinite(outlineLvl) && outlineLvl >= 0 && outlineLvl < 9) {
        return outlineLvl === 0 ? "h1" : outlineLvl === 1 ? "h2" : "h3";
      }
      const names = [sid, st.name].concat(st.chain).join(" ");
      if (/\b(heading\s*1|title)\b|標題\s*1/i.test(names)) return "h1";
      if (/\b(heading\s*2|subtitle)\b|標題\s*2/i.test(names)) return "h2";
      if (/\bheading\s*[3-9]\b|標題\s*[3-9]/i.test(names)) return "h3";
      if (/\b(quote|intense\s*quote|block\s*text)\b|引文/i.test(names)) return "quote";
      if (/\b(code|preformatted|source\s*code|macro\s*text)\b/i.test(names)) return "code";
      return null;
    }

    function parseDocxTable(tblNode) {
      const trNodes = elAllDirect(tblNode, "tr");
      const rows = [];
      const activeVert = new Map();
      let headCount = 0;
      let stillHeader = true;

      for (let rIdx = 0; rIdx < trNodes.length && rows.length < MAX_TABLE_ROWS; rIdx += 1) {
        const tr = trNodes[rIdx];
        const trPr = elFirst(tr, "trPr");
        const isHdr = Boolean(trPr && elFirst(trPr, "tblHeader"));
        if (stillHeader && isHdr) headCount += 1;
        else stillHeader = false;

        const rowCells = [];
        const tcNodes = elAllDirect(tr, "tc");
        let colCursor = 0;
        const gridBefore = trPr ? elFirst(trPr, "gridBefore") : null;
        if (gridBefore && attr(gridBefore, "val")) colCursor += parseInt(attr(gridBefore, "val"), 10) || 0;

        for (let cIdx = 0; cIdx < tcNodes.length; cIdx += 1) {
          const tc = tcNodes[cIdx];
          const tcPr = elFirst(tc, "tcPr");
          const gsEl = tcPr ? elFirst(tcPr, "gridSpan") : null;
          const cs = gsEl ? Math.max(1, parseInt(attr(gsEl, "val") || "1", 10) || 1) : 1;
          const vmEl = tcPr ? elFirst(tcPr, "vMerge") : null;
          const vmVal = vmEl ? String(attr(vmEl, "val") || "") : null;

          if (vmEl && vmVal !== "restart") {
            const anchor = activeVert.get(colCursor);
            if (anchor) anchor.rs += 1;
            colCursor += cs;
            continue;
          }

          const ps = elAllDirect(tc, "p");
          const cellLines = [];
          for (let k = 0; k < ps.length; k += 1) {
            const txt = extractDocxSimpleText(ps[k]);
            if (txt) cellLines.push(txt);
          }
          const cell = { s: cellLines.join("\n"), cs: cs, rs: 1 };
          rowCells.push(cell);
          if (vmEl && vmVal === "restart") {
            for (let g = 0; g < cs; g += 1) activeVert.set(colCursor + g, cell);
          } else {
            for (let g = 0; g < cs; g += 1) activeVert.delete(colCursor + g);
          }
          colCursor += cs;
        }
        rows.push(rowCells);
      }
      return makeBlock(nextId, "table", { rows: rows, head: headCount });
    }

    const blocks = [];
    const body = elFirst(docXml.documentElement, "body") || docXml.documentElement;

    async function walkBody(container) {
      const kids = elChildren(container);
      for (let i = 0; i < kids.length; i += 1) {
        if (isStopped(stop)) {
          addMissing(missing, T("讀取已中止。", "Reading aborted."));
          return;
        }
        if (blocks.length >= MAX_BLOCKS) return;
        const c = kids[i];
        const loc = elLocal(c);
        if (loc === "sdt") {
          const content = elFirst(c, "sdtContent");
          if (content) await walkBody(content);
          continue;
        }
        if (loc === "tbl") {
          blocks.push(parseDocxTable(c));
          continue;
        }
        if (loc === "p") {
          const pPr = elFirst(c, "pPr");
          const runs = [];
          const imgs = [];
          const maths = [];
          await collectParagraphContent(c, "", runs, imgs, maths);
          const merged = mergeRuns(runs);
          const fullText = runsText(merged).trim();

          if (maths.length > 0) {
            const nonMathText = merged.filter(function (r) { return !r.m; }).map(function (r) { return r.s; }).join("").trim();
            if (!nonMathText && (maths.length === 1 || maths.some(function (x) { return x.isPara; }))) {
              blocks.push(makeBlock(nextId, "math", { tex: maths.map(function (x) { return x.tex; }).join(" \\\\ ") }));
              for (let m = 0; m < imgs.length; m += 1) blocks.push(makeBlock(nextId, "img", imgs[m]));
              continue;
            }
          }

          if (fullText) {
            let bType = headingTypeFromStyle(pPr);
            let indent;
            if (!bType) {
              const pStyleEl = pPr ? elFirst(pPr, "pStyle") : null;
              const st = resolveStyle(pStyleEl ? String(attr(pStyleEl, "val") || "") : "");
              const numPr = pPr ? elFirst(pPr, "numPr") : null;
              const numIdEl = numPr ? elFirst(numPr, "numId") : null;
              const ilvlEl = numPr ? elFirst(numPr, "ilvl") : null;
              const numId = numIdEl ? attr(numIdEl, "val") : st.numId;
              const ilvl = ilvlEl ? (parseInt(attr(ilvlEl, "val") || "0", 10) || 0) : st.ilvl;
              if (numId !== null && numId !== undefined && String(numId) !== "0") {
                bType = listTypeFor(numId, ilvl);
                indent = ilvl;
              } else if (merged.length > 0 && merged.every(function (r) { return r.m; })) {
                bType = "code";
              } else {
                bType = "p";
              }
            }
            if (bType === "h1" && !docTitle) docTitle = fullText;
            const extra = { r: merged };
            if (typeof indent === "number") extra["in"] = indent;
            blocks.push(makeBlock(nextId, bType, extra));
          }
          for (let m = 0; m < imgs.length; m += 1) {
            blocks.push(makeBlock(nextId, "img", imgs[m]));
          }
        }
      }
    }

    await walkBody(body);

    if (usedFootnotes.length > 0) {
      blocks.push(makeBlock(nextId, "h3", { r: [makeRun(T("註腳", "Footnotes"))] }));
      for (let i = 0; i < usedFootnotes.length; i += 1) {
        const fid = usedFootnotes[i];
        blocks.push(makeBlock(nextId, "p", { r: [makeRun("[" + fid + "] " + footnotesMap.get(fid))] }));
      }
    }

    const title = docTitle || baseNameNoExt(fileObj.name) || T("未命名文件", "Untitled Document");
    return {
      name: fileObj.name,
      kind: "docx",
      title: title,
      parts: [{ page: 1, title: title, blocks: blocks }],
      pictures: pictures,
      missing: missing
    };
  }

  async function readPptx(fileObj, missing, stop) {
    const nextId = createIdGen();
    const pictures = [];
    const picByPath = new Map();
    const arch = await openArchive(fileObj.blob, fileObj.size, missing, stop);
    if (!arch) return { name: fileObj.name, kind: "pptx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };

    let deckTitle = "";
    const coreText = await arch.readText("docProps/core.xml");
    if (coreText) {
      const coreDoc = parseXmlSafe(coreText, true, missing);
      if (coreDoc) {
        const titles = elFindAll(coreDoc.documentElement, "title");
        if (titles.length > 0) deckTitle = (titles[0].textContent || "").trim();
      }
    }

    const slidePaths = [];
    const presText = await arch.readText("ppt/presentation.xml");
    const presRels = parseRels(await arch.readText("ppt/_rels/presentation.xml.rels"), missing);
    if (presText) {
      const presDoc = parseXmlSafe(presText, true, missing);
      if (presDoc) {
        const sldIds = elFindAll(presDoc.documentElement, "sldId");
        for (let i = 0; i < sldIds.length; i += 1) {
          const rid = relAttr(sldIds[i], "id");
          if (rid && presRels.has(rid)) {
            const p = resolveArchivePath("ppt/presentation.xml", presRels.get(rid).target);
            if (p) slidePaths.push(p);
            else addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
          }
        }
      }
    }
    if (slidePaths.length === 0) {
      const fallbackSlides = arch.keys().filter(function (k) { return /^ppt\/slides\/slide\d+\.xml$/i.test(k); });
      fallbackSlides.sort(function (a, b) {
        const na = parseInt(a.replace(/\D+/g, ""), 10) || 0;
        const nb = parseInt(b.replace(/\D+/g, ""), 10) || 0;
        return na - nb;
      });
      for (let i = 0; i < fallbackSlides.length; i += 1) slidePaths.push(fallbackSlides[i]);
      if (slidePaths.length === 0) {
        addMissing(missing, T("找不到投影片內容。", "No slides found in presentation."));
      }
    }

    async function loadSlidePic(slidePath, target, page) {
      const resolved = resolveArchivePath(slidePath, target);
      if (!resolved) {
        addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
        return null;
      }
      if (picByPath.has(resolved)) return picByPath.get(resolved);
      if (pictures.length >= MAX_PICTURES) return null;
      const bytes = await arch.readBytes(resolved, MAX_MEDIA_BYTES);
      if (!bytes) return null;
      const picId = nextId("pic-");
      pictures.push({ id: picId, blob: makeBlob(bytes, mimeFromPath(resolved)), page: page });
      picByPath.set(resolved, picId);
      return picId;
    }

    function parseDrawingParagraph(pNode, sRels) {
      const runs = [];
      const kids = elChildren(pNode);
      for (let i = 0; i < kids.length; i += 1) {
        const c = kids[i];
        const loc = elLocal(c);
        if (loc === "r" || loc === "fld") {
          const rPr = elFirst(c, "rPr");
          const b = Boolean(rPr && (attr(rPr, "b") === "1" || attr(rPr, "b") === "true"));
          const it = Boolean(rPr && (attr(rPr, "i") === "1" || attr(rPr, "i") === "true"));
          const uVal = rPr ? attr(rPr, "u") : null;
          const u = Boolean(uVal && uVal !== "none");
          const hlink = rPr ? elFirst(rPr, "hlinkClick") : null;
          const hrid = hlink ? relAttr(hlink, "id") : null;
          const href = hrid && sRels.has(hrid) ? safeUrl(sRels.get(hrid).target) : "";
          const tEl = elFirst(c, "t");
          if (tEl && tEl.textContent) {
            runs.push(makeRun(tEl.textContent, { b: b, i: it, u: u, a: href, m: false }));
          }
        } else if (loc === "br") {
          runs.push(makeRun("\n"));
        }
      }
      return mergeRuns(runs);
    }

    function parsePptTable(tblNode, sRels) {
      const tblPr = elFirst(tblNode, "tblPr");
      const firstRowFlag = tblPr ? attr(tblPr, "firstRow") : null;
      const trs = elAllDirect(tblNode, "tr");
      const rows = [];
      for (let r = 0; r < trs.length && rows.length < MAX_TABLE_ROWS; r += 1) {
        const tcs = elAllDirect(trs[r], "tc");
        const row = [];
        for (let c = 0; c < tcs.length; c += 1) {
          const tc = tcs[c];
          if (attr(tc, "hMerge") === "1" || attr(tc, "vMerge") === "1" || attr(tc, "hMerge") === "true" || attr(tc, "vMerge") === "true") {
            continue;
          }
          const cs = Math.max(1, parseInt(attr(tc, "gridSpan") || "1", 10) || 1);
          const rs = Math.max(1, parseInt(attr(tc, "rowSpan") || "1", 10) || 1);
          const txBody = elFirst(tc, "txBody");
          const ps = txBody ? elAllDirect(txBody, "p") : [];
          const lines = [];
          for (let k = 0; k < ps.length; k += 1) {
            const t = runsText(parseDrawingParagraph(ps[k], sRels)).trim();
            if (t) lines.push(t);
          }
          row.push({ s: lines.join("\n"), cs: cs, rs: rs });
        }
        rows.push(row);
      }
      const head = firstRowFlag === "0" || firstRowFlag === "false" ? 0 : (rows.length > 1 ? 1 : 0);
      return makeBlock(nextId, "table", { rows: rows, head: head });
    }

    async function parseChartBlock(slidePath, chartTarget) {
      const chartPath = resolveArchivePath(slidePath, chartTarget);
      if (!chartPath) {
        addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
        return null;
      }
      const chartText = await arch.readText(chartPath);
      if (!chartText) return null;
      const chartDoc = parseXmlSafe(chartText, true, missing);
      if (!chartDoc) return null;
      const root = chartDoc.documentElement;
      const titleEls = elFindAll(root, "title");
      let chartTitle = "";
      if (titleEls.length > 0) {
        const ts = elFindAll(titleEls[0], "t");
        const vs = elFindAll(titleEls[0], "v");
        const arr = ts.length > 0 ? ts : vs;
        chartTitle = arr.map(function (x) { return x.textContent || ""; }).join("").trim();
      }
      const seriesNodes = elFindAll(root, "ser");
      if (seriesNodes.length === 0) return null;
      const catMap = new Map();
      const seriesList = [];
      let maxIdx = -1;

      for (let i = 0; i < seriesNodes.length; i += 1) {
        const ser = seriesNodes[i];
        const txEl = elFirst(ser, "tx");
        const txV = txEl ? elFindAll(txEl, "v") : [];
        const serName = txV.length > 0 ? (txV[0].textContent || "").trim() : T("數列 " + (i + 1), "Series " + (i + 1));

        const catEl = elFirst(ser, "cat") || elFirst(ser, "xVal");
        if (catEl) {
          const pts = elFindAll(catEl, "pt");
          for (let j = 0; j < pts.length; j += 1) {
            const idx = parseInt(attr(pts[j], "idx") || String(j), 10);
            const vEl = elFirst(pts[j], "v");
            if (Number.isFinite(idx)) {
              if (!catMap.has(idx)) catMap.set(idx, vEl ? (vEl.textContent || "").trim() : "");
              if (idx > maxIdx) maxIdx = idx;
            }
          }
        }
        const valEl = elFirst(ser, "val") || elFirst(ser, "yVal");
        const vals = new Map();
        if (valEl) {
          const pts = elFindAll(valEl, "pt");
          for (let j = 0; j < pts.length; j += 1) {
            const idx = parseInt(attr(pts[j], "idx") || String(j), 10);
            const vEl = elFirst(pts[j], "v");
            if (Number.isFinite(idx)) {
              vals.set(idx, vEl ? (vEl.textContent || "").trim() : "");
              if (idx > maxIdx) maxIdx = idx;
            }
          }
        }
        seriesList.push({ name: serName, vals: vals });
      }

      const rows = [];
      const header = [{ s: T("類別", "Category"), cs: 1, rs: 1 }];
      for (let i = 0; i < seriesList.length; i += 1) header.push({ s: seriesList[i].name, cs: 1, rs: 1 });
      rows.push(header);
      const rowCap = Math.min(maxIdx + 1, MAX_TABLE_ROWS - 1);
      for (let idx = 0; idx < rowCap; idx += 1) {
        const row = [{ s: catMap.has(idx) ? catMap.get(idx) : String(idx + 1), cs: 1, rs: 1 }];
        for (let s = 0; s < seriesList.length; s += 1) {
          row.push({ s: seriesList[s].vals.has(idx) ? seriesList[s].vals.get(idx) : "", cs: 1, rs: 1 });
        }
        rows.push(row);
      }
      return makeBlock(nextId, "table", { rows: rows, head: 1, caption: chartTitle || T("圖表資料", "Chart data") });
    }

    const parts = [];
    for (let idx = 0; idx < slidePaths.length; idx += 1) {
      if (isStopped(stop)) {
        addMissing(missing, T("讀取已中止。", "Reading aborted."));
        break;
      }
      const pageNum = idx + 1;
      const slidePath = slidePaths[idx];
      const slideText = await arch.readText(slidePath);
      if (!slideText) continue;
      const slideDoc = parseXmlSafe(slideText, true, missing);
      if (!slideDoc) continue;

      const sldRoot = slideDoc.documentElement;
      const showAttr = attr(sldRoot, "show");
      const isHidden = showAttr === "0" || String(showAttr || "").toLowerCase() === "false";
      const relsPath = slidePath.replace(/([^/]+)$/, "_rels/$1.rels");
      const sRels = parseRels(await arch.readText(relsPath), missing);

      const blocks = [];
      let slideTitle = "";

      async function walkShapeTree(tree) {
        const kids = elChildren(tree);
        for (let i = 0; i < kids.length; i += 1) {
          const c = kids[i];
          const loc = elLocal(c);
          if (loc === "grpSp") {
            await walkShapeTree(c);
            continue;
          }
          if (loc === "sp") {
            const nvSpPr = elFirst(c, "nvSpPr");
            const nvPr = nvSpPr ? elFirst(nvSpPr, "nvPr") : null;
            const ph = nvPr ? elFirst(nvPr, "ph") : null;
            const phType = ph ? String(attr(ph, "type") || "") : "";
            const txBody = elFirst(c, "txBody");
            if (!txBody) continue;
            const ps = elAllDirect(txBody, "p");
            for (let j = 0; j < ps.length; j += 1) {
              const runs = parseDrawingParagraph(ps[j], sRels);
              const txt = runsText(runs).trim();
              if (!txt) continue;
              const pPr = elFirst(ps[j], "pPr");
              const lvl = pPr && attr(pPr, "lvl") !== null ? (parseInt(attr(pPr, "lvl"), 10) || 0) : 0;
              if (phType === "title" || phType === "ctrTitle") {
                if (!slideTitle) slideTitle = txt;
                blocks.push(makeBlock(nextId, "h1", { r: runs }));
              } else if (phType === "subTitle") {
                blocks.push(makeBlock(nextId, "h2", { r: runs }));
              } else if (phType === "sldNum" || phType === "ftr" || phType === "dt") {
                continue;
              } else {
                const buNone = pPr ? elFirst(pPr, "buNone") : null;
                const buAuto = pPr ? elFirst(pPr, "buAutoNum") : null;
                const buChar = pPr ? elFirst(pPr, "buChar") : null;
                if (buAuto) {
                  blocks.push(makeBlock(nextId, "ol", { r: runs, "in": lvl }));
                } else if (buChar || (!buNone && (lvl > 0 || phType === "body" || phType === ""))) {
                  blocks.push(makeBlock(nextId, "ul", { r: runs, "in": lvl }));
                } else {
                  blocks.push(makeBlock(nextId, "p", { r: runs, "in": lvl }));
                }
              }
            }
            continue;
          }
          if (loc === "pic") {
            const nvPicPr = elFirst(c, "nvPicPr");
            const cNvPr = nvPicPr ? elFirst(nvPicPr, "cNvPr") : null;
            const caption = cNvPr ? String(attr(cNvPr, "descr") || attr(cNvPr, "name") || "") : "";
            const blips = elFindAll(c, "blip");
            for (let k = 0; k < blips.length; k += 1) {
              const rid = relAttr(blips[k], "embed") || relAttr(blips[k], "link");
              if (rid && sRels.has(rid) && !sRels.get(rid).external) {
                const picId = await loadSlidePic(slidePath, sRels.get(rid).target, pageNum);
                if (picId) blocks.push(makeBlock(nextId, "img", { f: picId, caption: caption }));
              }
            }
            continue;
          }
          if (loc === "graphicFrame") {
            const tbls = elFindAll(c, "tbl");
            for (let k = 0; k < tbls.length; k += 1) {
              blocks.push(parsePptTable(tbls[k], sRels));
            }
            const charts = elFindAll(c, "chart");
            for (let k = 0; k < charts.length; k += 1) {
              const crid = relAttr(charts[k], "id");
              if (crid && sRels.has(crid)) {
                const cb = await parseChartBlock(slidePath, sRels.get(crid).target);
                if (cb) blocks.push(cb);
              }
            }
          }
        }
      }

      const cSld = elFirst(sldRoot, "cSld");
      const spTree = cSld ? elFirst(cSld, "spTree") : null;
      if (spTree) await walkShapeTree(spTree);

      for (const rel of sRels.values()) {
        if (/notesSlide/i.test(rel.type) || /notesSlides\//i.test(rel.target)) {
          const notesPath = resolveArchivePath(slidePath, rel.target);
          if (!notesPath) {
            addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
            continue;
          }
          const notesText = await arch.readText(notesPath);
          if (!notesText) continue;
          const notesDoc = parseXmlSafe(notesText, true, missing);
          if (!notesDoc) continue;
          const nSps = elFindAll(notesDoc.documentElement, "sp");
          const noteLines = [];
          for (let i = 0; i < nSps.length; i += 1) {
            const nvPr = elFirst(elFirst(nSps[i], "nvSpPr"), "nvPr");
            const ph = nvPr ? elFirst(nvPr, "ph") : null;
            const phType = ph ? String(attr(ph, "type") || "") : "";
            if (phType === "sldNum" || phType === "sldImg" || phType === "hdr" || phType === "ftr") continue;
            const txBody = elFirst(nSps[i], "txBody");
            if (!txBody) continue;
            const ps = elAllDirect(txBody, "p");
            for (let j = 0; j < ps.length; j += 1) {
              const t = runsText(parseDrawingParagraph(ps[j], new Map())).trim();
              if (t) noteLines.push(t);
            }
          }
          if (noteLines.length > 0) {
            blocks.push(makeBlock(nextId, "h3", { r: [makeRun(T("講者備忘稿", "Speaker notes"))] }));
            blocks.push(makeBlock(nextId, "quote", { r: [makeRun(noteLines.join("\n"))] }));
          }
        }
      }

      const baseTitle = slideTitle || T("投影片 " + pageNum, "Slide " + pageNum);
      const finalTitle = isHidden ? baseTitle + " " + T("（隱藏投影片）", "(Hidden slide)") : baseTitle;
      if (!deckTitle && slideTitle) deckTitle = slideTitle;
      const partObj = { page: pageNum, title: finalTitle, blocks: blocks };
      if (isHidden) partObj.hidden = true;
      parts.push(partObj);
    }

    return {
      name: fileObj.name,
      kind: "pptx",
      title: deckTitle || baseNameNoExt(fileObj.name) || T("未命名簡報", "Untitled Presentation"),
      parts: parts,
      pictures: pictures,
      missing: missing
    };
  }

  function colLettersToIndex(letters) {
    let n = 0;
    const s = String(letters || "").toUpperCase();
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      if (c < 65 || c > 90) return -1;
      n = n * 26 + (c - 64);
    }
    return n - 1;
  }

  function indexToColLetters(idx) {
    let n = idx + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function parseCellRef(ref) {
    const m = /^([A-Za-z]{1,4})(\d+)$/.exec(String(ref || ""));
    if (!m) return null;
    return { col: colLettersToIndex(m[1]), row: parseInt(m[2], 10) - 1 };
  }

  function isExcelDateFmt(numFmtId, customFmt) {
    const id = Number(numFmtId);
    if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58)) {
      return true;
    }
    if (!customFmt) return false;
    const stripped = String(customFmt).replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "");
    return /[ymdhs]/i.test(stripped) && !/general/i.test(stripped);
  }

  function isExcelTimeOnlyFmt(numFmtId, customFmt) {
    const id = Number(numFmtId);
    if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return true;
    if (!customFmt) return false;
    const stripped = String(customFmt).replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "");
    return /[hs]/i.test(stripped) && !/[yd]/i.test(stripped);
  }

  function isExcelPercentFmt(numFmtId, customFmt) {
    const id = Number(numFmtId);
    if (id === 9 || id === 10) return true;
    if (!customFmt) return false;
    return String(customFmt).replace(/"[^"]*"/g, "").indexOf("%") >= 0;
  }

  function formatExcelDate(serial, is1904, timeOnly) {
    const num = Number(serial);
    if (!Number.isFinite(num)) return String(serial);
    const pad = function (n) { return n < 10 ? "0" + n : String(n); };
    const frac = num - Math.floor(num);
    if (timeOnly && num < 1 && num >= 0) {
      const totalSec = Math.round(num * 86400);
      const hh = Math.floor(totalSec / 3600) % 24;
      const mm = Math.floor((totalSec % 3600) / 60);
      const ss = totalSec % 60;
      return pad(hh) + ":" + pad(mm) + ":" + pad(ss);
    }
    let epoch;
    let days = Math.floor(num);
    if (is1904) {
      epoch = Date.UTC(1904, 0, 1);
    } else if (days <= 59) {
      epoch = Date.UTC(1899, 11, 31);
    } else {
      epoch = Date.UTC(1899, 11, 30);
    }
    const ms = epoch + days * 86400000 + Math.round(frac * 86400000);
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return String(serial);
    const datePart = d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
    if (Math.abs(frac) < 1e-6) return datePart;
    return datePart + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds());
  }

  function parseTagAttrsFast(tagHead) {
    const res = Object.create(null);
    const re = /\s([A-Za-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(tagHead)) !== null) {
      res[m[1]] = decodeXmlEntities(m[2] !== undefined ? m[2] : m[3]);
    }
    return res;
  }

  function streamWorksheet(xmlText, sharedStrings, cellXfs, customFmts, is1904) {
    const merges = [];
    const mergeStart = xmlText.indexOf("<mergeCells");
    if (mergeStart >= 0) {
      const mergeEnd = xmlText.indexOf("</mergeCells>", mergeStart);
      if (mergeEnd > mergeStart) {
        const chunk = xmlText.slice(mergeStart, mergeEnd);
        const mRe = /ref\s*=\s*(?:"([^"]+)"|'([^']+)')/g;
        let mm;
        while ((mm = mRe.exec(chunk)) !== null) {
          const ref = mm[1] || mm[2];
          const parts = ref.split(":");
          if (parts.length === 2) {
            const p1 = parseCellRef(parts[0]);
            const p2 = parseCellRef(parts[1]);
            if (p1 && p2) merges.push({ r1: p1.row, c1: p1.col, r2: p2.row, c2: p2.col });
          }
        }
      }
    }

    const rowMap = new Map();
    const formulas = [];
    let totalUsedRows = 0;
    let keptUsedRows = 0;
    let colsTrimmed = false;
    let lastRowNum = -1;

    const sdStart = xmlText.indexOf("<sheetData");
    if (sdStart < 0) {
      return { rowMap: rowMap, merges: merges, totalUsedRows: 0, formulas: formulas, colsTrimmed: false };
    }
    const sdOpenEnd = xmlText.indexOf(">", sdStart);
    if (sdOpenEnd < 0 || xmlText[sdOpenEnd - 1] === "/") {
      return { rowMap: rowMap, merges: merges, totalUsedRows: 0, formulas: formulas, colsTrimmed: false };
    }
    const sdEnd = xmlText.indexOf("</sheetData>", sdOpenEnd);
    const limit = sdEnd > sdOpenEnd ? sdEnd : xmlText.length;

    let pos = sdOpenEnd + 1;
    while (pos < limit) {
      const rOpen = xmlText.indexOf("<row", pos);
      if (rOpen < 0 || rOpen >= limit) break;
      const nextCh = xmlText[rOpen + 4];
      if (nextCh && !/[\s/>]/.test(nextCh)) { pos = rOpen + 4; continue; }
      const rHeadEnd = xmlText.indexOf(">", rOpen);
      if (rHeadEnd < 0 || rHeadEnd >= limit) break;
      if (xmlText[rHeadEnd - 1] === "/") { pos = rHeadEnd + 1; continue; }
      const rClose = xmlText.indexOf("</row>", rHeadEnd);
      const rEnd = rClose >= 0 && rClose < limit ? rClose : limit;
      const rHead = xmlText.slice(rOpen, rHeadEnd);
      const rAttrMatch = /\br\s*=\s*(?:"(\d+)"|'(\d+)')/.exec(rHead);
      const rowIdx = rAttrMatch ? (parseInt(rAttrMatch[1] || rAttrMatch[2], 10) - 1) : (lastRowNum + 1);
      lastRowNum = rowIdx;

      if (keptUsedRows >= MAX_TABLE_ROWS) {
        const bodySlice = xmlText.slice(rHeadEnd + 1, rEnd);
        if (/<v[^>]*>[^<]+<\/v>|<t[^>]*>[^<]+<\/t>|<f[^>]*>[^<]+<\/f>/.test(bodySlice)) {
          totalUsedRows += 1;
        }
        pos = rClose >= 0 ? rClose + 6 : limit;
        continue;
      }

      const cells = new Map();
      let cPos = rHeadEnd + 1;
      let colAuto = 0;
      let rowHasContent = false;

      while (cPos < rEnd) {
        const cOpen = xmlText.indexOf("<c", cPos);
        if (cOpen < 0 || cOpen >= rEnd) break;
        const nc = xmlText[cOpen + 2];
        if (nc && !/[\s/>]/.test(nc)) { cPos = cOpen + 2; continue; }
        const cHeadEnd = xmlText.indexOf(">", cOpen);
        if (cHeadEnd < 0 || cHeadEnd >= rEnd) break;
        const selfClose = xmlText[cHeadEnd - 1] === "/";
        const cClose = selfClose ? cHeadEnd : xmlText.indexOf("</c>", cHeadEnd);
        const cEnd = selfClose ? cHeadEnd : (cClose >= 0 && cClose <= rEnd ? cClose : rEnd);

        const cAttrs = parseTagAttrsFast(xmlText.slice(cOpen, cHeadEnd));
        const refParsed = cAttrs.r ? parseCellRef(cAttrs.r) : null;
        const colIdx = refParsed ? refParsed.col : colAuto;
        colAuto = colIdx + 1;

        if (!selfClose && colIdx >= 0) {
          if (colIdx >= MAX_TABLE_COLS) {
            colsTrimmed = true;
          } else {
            const inner = xmlText.slice(cHeadEnd + 1, cEnd);
            const tType = cAttrs.t || "";
            const sIdx = cAttrs.s !== undefined ? parseInt(cAttrs.s, 10) : -1;
            let val = "";
            let formula = "";

            const fMatch = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(inner);
            if (fMatch && fMatch[1].trim()) {
              formula = "=" + decodeXmlEntities(fMatch[1].trim());
            }

            if (tType === "inlineStr") {
              const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
              let tm;
              while ((tm = tRe.exec(inner)) !== null) val += decodeXmlEntities(tm[1]);
            } else {
              const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
              const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : "";
              if (tType === "s") {
                const si = parseInt(rawV, 10);
                val = Number.isFinite(si) && si >= 0 && si < sharedStrings.length ? sharedStrings[si] : "";
              } else if (tType === "b") {
                val = rawV === "1" || rawV.toLowerCase() === "true" ? "TRUE" : "FALSE";
              } else if (tType === "str" || tType === "e") {
                val = rawV;
              } else if (rawV !== "") {
                const numFmtId = sIdx >= 0 && sIdx < cellXfs.length ? cellXfs[sIdx] : 0;
                const customFmt = customFmts.get(numFmtId) || "";
                if (isExcelDateFmt(numFmtId, customFmt)) {
                  val = formatExcelDate(rawV, is1904, isExcelTimeOnlyFmt(numFmtId, customFmt));
                } else if (isExcelPercentFmt(numFmtId, customFmt)) {
                  const num = Number(rawV);
                  val = Number.isFinite(num) ? String(Math.round(num * 10000) / 100) + "%" : rawV;
                } else {
                  val = rawV;
                }
              }
            }

            if (val !== "" || formula !== "") {
              rowHasContent = true;
              const cellObj = { s: val, cs: 1, rs: 1 };
              if (formula) {
                cellObj.f = formula;
                if (formulas.length < 100) {
                  const addr = cAttrs.r || (indexToColLetters(colIdx) + (rowIdx + 1));
                  formulas.push(addr + ": " + formula);
                }
              }
              cells.set(colIdx, cellObj);
            }
          }
        }
        cPos = selfClose ? cHeadEnd + 1 : (cClose >= 0 ? cClose + 4 : rEnd);
      }

      if (rowHasContent) {
        rowMap.set(rowIdx, cells);
        keptUsedRows += 1;
        totalUsedRows += 1;
      }
      pos = rClose >= 0 ? rClose + 6 : limit;
    }

    return { rowMap: rowMap, merges: merges, totalUsedRows: totalUsedRows, formulas: formulas, colsTrimmed: colsTrimmed };
  }

  async function readXlsx(fileObj, missing, stop) {
    const nextId = createIdGen();
    const arch = await openArchive(fileObj.blob, fileObj.size, missing, stop);
    if (!arch) return { name: fileObj.name, kind: "xlsx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };

    const wbText = await arch.readText("xl/workbook.xml");
    if (!wbText) {
      addMissing(missing, T("缺少活頁簿結構（xl/workbook.xml）。", "Missing workbook structure (xl/workbook.xml)."));
      return { name: fileObj.name, kind: "xlsx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const wbDoc = parseXmlSafe(wbText, true, missing);
    if (!wbDoc) {
      return { name: fileObj.name, kind: "xlsx", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const wbRels = parseRels(await arch.readText("xl/_rels/workbook.xml.rels"), missing);
    const wbPr = elFindAll(wbDoc.documentElement, "workbookPr")[0];
    const is1904 = Boolean(wbPr && (attr(wbPr, "date1904") === "1" || attr(wbPr, "date1904") === "true"));

    const definedNames = [];
    const dnNodes = elFindAll(wbDoc.documentElement, "definedName");
    for (let i = 0; i < dnNodes.length; i += 1) {
      const n = attr(dnNodes[i], "name") || "";
      const v = (dnNodes[i].textContent || "").trim();
      if (n && v && !n.startsWith("_xlnm.")) definedNames.push(n + " = " + v);
    }

    const sharedStrings = [];
    const ssText = await arch.readText("xl/sharedStrings.xml");
    if (ssText) {
      const ssDoc = parseXmlSafe(ssText, true, missing);
      if (ssDoc) {
        const sis = elAllDirect(ssDoc.documentElement, "si");
        for (let i = 0; i < sis.length; i += 1) {
          const ts = elFindAll(sis[i], "t");
          let s = "";
          for (let j = 0; j < ts.length; j += 1) s += ts[j].textContent || "";
          sharedStrings.push(s);
        }
      }
    }

    const customFmts = new Map();
    const cellXfs = [];
    const stText = await arch.readText("xl/styles.xml");
    if (stText) {
      const stDoc = parseXmlSafe(stText, true, missing);
      if (stDoc) {
        const nfNodes = elFindAll(stDoc.documentElement, "numFmt");
        for (let i = 0; i < nfNodes.length; i += 1) {
          const id = parseInt(attr(nfNodes[i], "numFmtId") || "-1", 10);
          const code = attr(nfNodes[i], "formatCode") || "";
          if (id >= 0) customFmts.set(id, code);
        }
        const xfsEl = elFirst(stDoc.documentElement, "cellXfs");
        if (xfsEl) {
          const xfs = elAllDirect(xfsEl, "xf");
          for (let i = 0; i < xfs.length; i += 1) {
            cellXfs.push(parseInt(attr(xfs[i], "numFmtId") || "0", 10) || 0);
          }
        }
      }
    }

    const sheets = elFindAll(wbDoc.documentElement, "sheet");
    const parts = [];
    for (let i = 0; i < sheets.length; i += 1) {
      if (isStopped(stop)) {
        addMissing(missing, T("讀取已中止。", "Reading aborted."));
        break;
      }
      const sh = sheets[i];
      const shName = attr(sh, "name") || T("工作表 " + (i + 1), "Sheet " + (i + 1));
      const rid = relAttr(sh, "id");
      if (!rid || !wbRels.has(rid)) continue;
      const shPath = resolveArchivePath("xl/workbook.xml", wbRels.get(rid).target);
      if (!shPath) {
        addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
        continue;
      }
      const shXml = await arch.readText(shPath);
      if (!shXml) continue;
      const chk = checkXmlSecurity(shXml, true, missing);
      if (!chk.ok) continue;

      const parsed = streamWorksheet(chk.cleaned, sharedStrings, cellXfs, customFmts, is1904);
      const rowKeys = Array.from(parsed.rowMap.keys()).sort(function (a, b) { return a - b; });
      const blocks = [];

      if (rowKeys.length > 0) {
        const minRow = rowKeys[0];
        const maxRow = rowKeys[rowKeys.length - 1];
        let minCol = Infinity;
        let maxCol = -1;
        for (let r = 0; r < rowKeys.length; r += 1) {
          const cmap = parsed.rowMap.get(rowKeys[r]);
          for (const c of cmap.keys()) {
            if (c < minCol) minCol = c;
            if (c > maxCol) maxCol = c;
          }
        }
        if (minCol <= maxCol) {
          const covered = new Set();
          const spanMap = new Map();
          for (let m = 0; m < parsed.merges.length; m += 1) {
            const mg = parsed.merges[m];
            if (mg.r2 < minRow || mg.r1 > maxRow || mg.c2 < minCol || mg.c1 > maxCol) continue;
            const r1 = Math.max(mg.r1, minRow);
            const r2 = Math.min(mg.r2, maxRow);
            const c1 = Math.max(mg.c1, minCol);
            const c2 = Math.min(mg.c2, maxCol);
            const cs = c2 - c1 + 1;
            const rs = r2 - r1 + 1;
            if (cs <= 1 && rs <= 1) continue;
            spanMap.set(r1 + "," + c1, { cs: cs, rs: rs });
            for (let rr = r1; rr <= r2; rr += 1) {
              for (let cc = c1; cc <= c2; cc += 1) {
                if (rr !== r1 || cc !== c1) covered.add(rr + "," + cc);
              }
            }
          }

          const rows = [];
          for (let r = 0; r < rowKeys.length && rows.length < MAX_TABLE_ROWS; r += 1) {
            const rIdx = rowKeys[r];
            const cmap = parsed.rowMap.get(rIdx);
            const outRow = [];
            for (let c = minCol; c <= maxCol; c += 1) {
              const key = rIdx + "," + c;
              if (covered.has(key)) continue;
              const existing = cmap.get(c);
              const cell = existing ? { s: existing.s, cs: 1, rs: 1 } : { s: "", cs: 1, rs: 1 };
              if (existing && existing.f) cell.f = existing.f;
              const sp = spanMap.get(key);
              if (sp) {
                cell.cs = sp.cs;
                cell.rs = sp.rs;
              }
              outRow.push(cell);
            }
            rows.push(outRow);
          }

          let caption = "";
          if (parsed.totalUsedRows > MAX_TABLE_ROWS) {
            const rest = parsed.totalUsedRows - MAX_TABLE_ROWS;
            caption = T("僅顯示前 200 列，其餘 " + rest + " 列已省略。", "Showing first 200 rows; " + rest + " more rows omitted.");
            addMissing(missing, shName + ": " + caption);
          }
          if (parsed.colsTrimmed) {
            addMissing(missing, shName + ": " + T("欄位超過上限，已省略其餘欄位。", "Columns exceed limit; remaining columns omitted."));
          }
          blocks.push(makeBlock(nextId, "table", { rows: rows, head: rows.length > 1 ? 1 : 0, caption: caption }));
          if (caption) {
            blocks.push(makeBlock(nextId, "p", { r: [makeRun(caption)] }));
          }
        }
      }

      if (parsed.formulas.length > 0) {
        blocks.push(makeBlock(nextId, "p", { r: [makeRun(T("公式：", "Formulas: ") + parsed.formulas.join("; "))] }));
      }
      if (i === 0 && definedNames.length > 0) {
        blocks.push(makeBlock(nextId, "p", { r: [makeRun(T("已命名範圍：", "Named formulas: ") + definedNames.join("; "))] }));
      }

      parts.push({ page: i + 1, title: shName, blocks: blocks });
    }

    return {
      name: fileObj.name,
      kind: "xlsx",
      title: baseNameNoExt(fileObj.name) || T("未命名試算表", "Untitled Workbook"),
      parts: parts,
      pictures: [],
      missing: missing
    };
  }

  function isPdfFormulaItem(it) {
    if (/math|cmmi|cmsy|cmex|stix|symbol|mtextra|euclid|msbm|msam/i.test(it.font)) return true;
    const s = it.s.trim();
    if (!s) return false;
    if (/[\u2211\u222B\u220F\u221A\u221E\u2202\u2207\u2264\u2265\u2260\u2248\u2208\u2200\u2203\u21D2\u21D4\u03B1-\u03C9\u0394\u03A3\u03A9]/.test(s)) return true;
    return false;
  }

  function isPdfFormulaLine(lineItems, bodySize) {
    if (!lineItems || lineItems.length === 0) return false;
    const full = lineItems.map(function (x) { return x.s; }).join(" ").trim();
    if (!full) return false;
    let mathItemCount = 0;
    let hasSubSup = false;
    const ys = lineItems.map(function (x) { return x.y; });
    const minY = Math.min.apply(null, ys);
    const maxY = Math.max.apply(null, ys);
    if (lineItems.length >= 2 && (maxY - minY) >= bodySize * 0.25) {
      for (let i = 0; i < lineItems.length; i += 1) {
        if (lineItems[i].size < bodySize * 0.85) hasSubSup = true;
      }
    }
    for (let i = 0; i < lineItems.length; i += 1) {
      if (isPdfFormulaItem(lineItems[i])) mathItemCount += 1;
    }
    if (mathItemCount > 0 && (mathItemCount / lineItems.length >= 0.35 || /[=+\-*/^]/.test(full))) return true;
    if (hasSubSup && /=/.test(full) && full.length < 80) return true;
    return false;
  }

  function makeFormulaSvgBlob(text, box) {
    const safeText = String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const w = Math.max(40, Math.round(box.w || 120));
    const h = Math.max(20, Math.round(box.h || 24));
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" + w + "\" height=\"" + h + "\" viewBox=\"0 0 " + w + " " + h + "\"><rect width=\"100%\" height=\"100%\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1\"/><text x=\"4\" y=\"" + Math.round(h * 0.72) + "\" font-size=\"12\">" + safeText + "</text></svg>";
    const bytes = new TextEncoder().encode(svg);
    return makeBlob(bytes, "image/svg+xml");
  }

  function joinPdfLinesText(prev, next) {
    if (!prev) return next;
    if (!next) return prev;
    if (/[A-Za-z][-\u00AD]$/.test(prev) && /^[a-z]/.test(next)) {
      return prev.slice(0, -1) + next;
    }
    if (/[\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]$/.test(prev) && /^[\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]/.test(next)) {
      return prev + next;
    }
    return prev + " " + next;
  }

  function isPageNumberText(s) {
    const t = String(s || "").trim();
    if (!t) return false;
    if (/^\d{1,5}$/.test(t)) return true;
    if (/^[-–—]\s*\d{1,5}\s*[-–—]$/.test(t)) return true;
    if (/^(page|p\.)\s*\d+(\s*(of|\/)\s*\d+)?$/i.test(t)) return true;
    if (/^\d+\s*\/\s*\d+$/.test(t)) return true;
    if (/^第\s*\d+\s*頁(\s*[，,\/]\s*共\s*\d+\s*頁)?$/.test(t)) return true;
    return false;
  }

  function groupPdfItemsIntoLines(items) {
    const sorted = items.slice().sort(function (a, b) {
      if (Math.abs(a.y - b.y) > Math.max(a.h, b.h) * 0.5) return a.y - b.y;
      return a.x - b.x;
    });
    const lines = [];
    for (let i = 0; i < sorted.length; i += 1) {
      const it = sorted[i];
      let placed = false;
      for (let j = lines.length - 1; j >= 0; j -= 1) {
        const ln = lines[j];
        const tol = Math.max(ln.size, it.size, 8) * 0.55;
        if (Math.abs(it.y - ln.y) <= tol) {
          ln.items.push(it);
          ln.minX = Math.min(ln.minX, it.x);
          ln.maxX = Math.max(ln.maxX, it.x + it.w);
          ln.minY = Math.min(ln.minY, it.y);
          ln.maxY = Math.max(ln.maxY, it.y + it.h);
          ln.size = Math.max(ln.size, it.size);
          placed = true;
          break;
        }
        if (it.y - ln.y > tol * 2) break;
      }
      if (!placed) {
        lines.push({
          y: it.y,
          minY: it.y,
          maxY: it.y + it.h,
          minX: it.x,
          maxX: it.x + it.w,
          size: it.size,
          items: [it]
        });
      }
    }
    for (let i = 0; i < lines.length; i += 1) {
      lines[i].items.sort(function (a, b) { return a.x - b.x; });
      lines[i].text = lines[i].items.map(function (x) { return x.s; }).join(" ").replace(/\s+/g, " ").trim();
    }
    lines.sort(function (a, b) { return a.y - b.y; });
    return lines;
  }

  function lineToRuns(line) {
    const runs = [];
    for (let i = 0; i < line.items.length; i += 1) {
      const it = line.items[i];
      const prev = i > 0 ? line.items[i - 1] : null;
      let prefix = "";
      if (prev) {
        const gap = it.x - (prev.x + prev.w);
        if (gap > Math.max(it.size, 8) * 0.15 && !/\s$/.test(prev.s) && !/^\s/.test(it.s)) prefix = " ";
      }
      const b = Boolean(it.bold || /bold|black|heavy/i.test(it.font));
      const iv = /italic|oblique/i.test(it.font);
      const m = isMonoFont(it.font);
      runs.push(makeRun(prefix + it.s, { b: b, i: iv, m: m }));
    }
    return mergeRuns(runs);
  }

  function detectPdfTable(lines, startIdx, bodySize) {
    function splitSegments(line) {
      const segs = [];
      let cur = null;
      const gapThr = Math.max(14, bodySize * 1.4);
      for (let i = 0; i < line.items.length; i += 1) {
        const it = line.items[i];
        if (!cur) {
          cur = { x: it.x, endX: it.x + it.w, text: it.s };
        } else if (it.x - cur.endX >= gapThr) {
          segs.push(cur);
          cur = { x: it.x, endX: it.x + it.w, text: it.s };
        } else {
          cur.endX = Math.max(cur.endX, it.x + it.w);
          cur.text += (/\s$/.test(cur.text) || /^\s/.test(it.s) ? "" : " ") + it.s;
        }
      }
      if (cur) segs.push(cur);
      return segs;
    }

    const candidates = [];
    for (let i = startIdx; i < lines.length; i += 1) {
      const segs = splitSegments(lines[i]);
      if (segs.length < 2) break;
      if (segs.length === 2 && /^([•◦▪■\-–*·]|\d+[.)]|\(\d+\))$/.test(segs[0].text.trim())) break;
      if (candidates.length > 0) {
        const prev = lines[i - 1];
        if (lines[i].y - prev.y > Math.max(prev.size, bodySize) * 3.0) break;
      }
      candidates.push({ line: lines[i], segs: segs });
    }
    if (candidates.length < 2) return null;

    const colAnchors = [];
    const tol = Math.max(16, bodySize * 1.5);
    for (let r = 0; r < candidates.length; r += 1) {
      const segs = candidates[r].segs;
      for (let s = 0; s < segs.length; s += 1) {
        let matched = -1;
        for (let c = 0; c < colAnchors.length; c += 1) {
          if (Math.abs(segs[s].x - colAnchors[c]) <= tol) { matched = c; break; }
        }
        if (matched < 0) colAnchors.push(segs[s].x);
      }
    }
    colAnchors.sort(function (a, b) { return a - b; });
    if (colAnchors.length < 2 || colAnchors.length > 20) return null;

    let alignedHits = 0;
    let totalSegs = 0;
    for (let r = 0; r < candidates.length; r += 1) {
      for (let s = 0; s < candidates[r].segs.length; s += 1) {
        totalSegs += 1;
        for (let c = 0; c < colAnchors.length; c += 1) {
          if (Math.abs(candidates[r].segs[s].x - colAnchors[c]) <= tol) { alignedHits += 1; break; }
        }
      }
    }
    if (alignedHits / totalSegs < 0.85) return null;

    const rows = [];
    for (let r = 0; r < candidates.length; r += 1) {
      const cells = [];
      for (let c = 0; c < colAnchors.length; c += 1) cells.push("");
      const segs = candidates[r].segs;
      for (let s = 0; s < segs.length; s += 1) {
        let bestC = 0;
        let bestD = Infinity;
        for (let c = 0; c < colAnchors.length; c += 1) {
          const d = Math.abs(segs[s].x - colAnchors[c]);
          if (d < bestD) { bestD = d; bestC = c; }
        }
        cells[bestC] = cells[bestC] ? cells[bestC] + " " + segs[s].text.trim() : segs[s].text.trim();
      }
      rows.push(cells.map(function (txt) { return { s: txt, cs: 1, rs: 1 }; }));
    }
    return { count: candidates.length, rows: rows };
  }

  async function readPdf(fileObj, missing, stop) {
    const nextId = createIdGen();
    if (!pdfFn) {
      addMissing(missing, T("缺少 PDF 解析元件，無法讀取此格式。", "PDF parser is missing; cannot read this format."));
      return { name: fileObj.name, kind: "pdf", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    let doc;
    try {
      doc = await pdfFn(fileObj.blob);
    } catch (e) {
      addMissing(missing, T("PDF 檔案已損毀或無法開啟。", "PDF file is damaged or cannot be opened."));
      return { name: fileObj.name, kind: "pdf", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const pageCount = Math.min(Math.max(0, Number(doc && doc.pages) || 0), MAX_PDF_PAGES);
    if (pageCount === 0 || typeof doc.text !== "function") {
      addMissing(missing, T("PDF 不包含可讀取頁面。", "PDF contains no readable pages."));
      return { name: fileObj.name, kind: "pdf", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }

    const rawPages = [];
    let incSteps = 0;
    let decSteps = 0;
    let globalMaxY = 0;

    for (let p = 1; p <= pageCount; p += 1) {
      if (isStopped(stop)) {
        addMissing(missing, T("讀取已中止。", "Reading aborted."));
        break;
      }
      let items;
      try {
        items = await doc.text(p);
      } catch (e) {
        addMissing(missing, T("第 " + p + " 頁讀取失敗，已略過。", "Page " + p + " failed to load; skipped."));
        rawPages.push([]);
        continue;
      }
      const norm = [];
      if (Array.isArray(items)) {
        for (let i = 0; i < items.length; i += 1) {
          const it = items[i];
          if (!it || it.s === undefined || it.s === null) continue;
          const s = String(it.s);
          if (!s.trim()) continue;
          const sz = Number(it.size) || Number(it.h) || 12;
          const h = Number(it.h) || sz;
          const w = Number(it.w) || s.length * sz * 0.5;
          const x = Number(it.x) || 0;
          const y = Number(it.y) || 0;
          if (y + h > globalMaxY) globalMaxY = y + h;
          norm.push({ s: s, x: x, y: y, w: w, h: h, size: sz, font: String(it.font || ""), bold: Boolean(it.bold) });
        }
      }
      for (let i = 1; i < norm.length; i += 1) {
        const dy = norm[i].y - norm[i - 1].y;
        if (Math.abs(dy) > 4) {
          if (dy > 0) incSteps += 1;
          else decSteps += 1;
        }
      }
      rawPages.push(norm);
    }

    const flipY = decSteps > incSteps * 1.5;
    if (flipY) {
      const baseH = Math.max(globalMaxY, 792);
      for (let p = 0; p < rawPages.length; p += 1) {
        for (let i = 0; i < rawPages[p].length; i += 1) {
          rawPages[p][i].y = baseH - rawPages[p][i].y;
        }
      }
    }

    const sizeWeights = new Map();
    for (let p = 0; p < rawPages.length; p += 1) {
      for (let i = 0; i < rawPages[p].length; i += 1) {
        const it = rawPages[p][i];
        const sz = Math.round(it.size * 2) / 2;
        sizeWeights.set(sz, (sizeWeights.get(sz) || 0) + it.s.trim().length);
      }
    }
    let bodySize = 12;
    let bestWeight = -1;
    for (const pair of sizeWeights.entries()) {
      if (pair[1] > bestWeight) {
        bestWeight = pair[1];
        bodySize = pair[0];
      }
    }

    const pageLines = [];
    const topBandCounts = new Map();
    const botBandCounts = new Map();

    function normEdgeText(s) {
      return String(s || "").replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
    }

    for (let p = 0; p < rawPages.length; p += 1) {
      const lines = groupPdfItemsIntoLines(rawPages[p]);
      let minY = Infinity;
      let maxY = 0;
      for (let i = 0; i < lines.length; i += 1) {
        if (lines[i].minY < minY) minY = lines[i].minY;
        if (lines[i].maxY > maxY) maxY = lines[i].maxY;
      }
      const spanY = Math.max(maxY - minY, 600);
      const topCut = minY + spanY * 0.12;
      const botCut = maxY - spanY * 0.12;
      const seenTop = new Set();
      const seenBot = new Set();
      for (let i = 0; i < lines.length; i += 1) {
        const nt = normEdgeText(lines[i].text);
        if (!nt) continue;
        if (i === 0 || lines[i].minY <= topCut) {
          if (!seenTop.has(nt)) { seenTop.add(nt); topBandCounts.set(nt, (topBandCounts.get(nt) || 0) + 1); }
        }
        if (i === lines.length - 1 || lines[i].maxY >= botCut) {
          if (!seenBot.has(nt)) { seenBot.add(nt); botBandCounts.set(nt, (botBandCounts.get(nt) || 0) + 1); }
        }
      }
      pageLines.push({ lines: lines, topCut: topCut, botCut: botCut });
    }

    const repeatThreshold = rawPages.length >= 2 ? Math.max(2, Math.ceil(rawPages.length * 0.5)) : Infinity;
    const pictures = [];
    const parts = [];
    let docTitle = "";

    async function convertRegionLines(regionLines, pageNum, colLeft, colRight, blocksOut) {
      const colWidth = Math.max(colRight - colLeft, 100);
      let i = 0;
      let curPara = null;

      function flushPara() {
        if (!curPara) return;
        const merged = mergeRuns(curPara.runs);
        if (runsText(merged).trim()) {
          const extra = { r: merged };
          if (typeof curPara.indent === "number") extra["in"] = curPara.indent;
          const blk = makeBlock(nextId, curPara.t, extra);
          if (blk.t === "h1" && !docTitle) docTitle = runsText(merged).trim();
          blocksOut.push(blk);
        }
        curPara = null;
      }

      while (i < regionLines.length) {
        const ln = regionLines[i];
        if (!ln.text) { i += 1; continue; }

        if (isPdfFormulaLine(ln.items, bodySize)) {
          flushPara();
          const box = {
            x: Math.round(ln.minX),
            y: Math.round(ln.minY),
            w: Math.round(Math.max(1, ln.maxX - ln.minX)),
            h: Math.round(Math.max(1, ln.maxY - ln.minY))
          };
          const picId = nextId("pic-");
          let blob = null;
          if (typeof doc.crop === "function") {
            try { blob = await doc.crop(pageNum, box); } catch (e) { blob = null; }
          }
          if (!blob) blob = makeFormulaSvgBlob(ln.text, box);
          pictures.push({ id: picId, blob: blob, page: pageNum, box: box });
          const cap = T(
            "公式位置（第 " + pageNum + " 頁，x=" + box.x + ", y=" + box.y + ", w=" + box.w + ", h=" + box.h + "）",
            "Formula at page " + pageNum + " (x=" + box.x + ", y=" + box.y + ", w=" + box.w + ", h=" + box.h + ")"
          );
          blocksOut.push(makeBlock(nextId, "img", { f: picId, caption: cap, box: box }));
          i += 1;
          continue;
        }

        const tbl = detectPdfTable(regionLines, i, bodySize);
        if (tbl) {
          flushPara();
          blocksOut.push(makeBlock(nextId, "table", { rows: tbl.rows, head: tbl.rows.length > 1 ? 1 : 0 }));
          i += tbl.count;
          continue;
        }

        const avgSize = ln.size;
        const isAllBold = ln.items.every(function (x) { return x.bold || /bold|black|heavy/i.test(x.font); });
        let hType = null;
        if (avgSize >= bodySize * 1.55) hType = "h1";
        else if (avgSize >= bodySize * 1.28) hType = "h2";
        else if (avgSize >= bodySize * 1.12 || (isAllBold && avgSize >= bodySize * 1.04 && ln.text.length < 90)) hType = "h3";

        if (hType) {
          if (curPara && curPara.t === hType && (ln.y - curPara.lastY) <= avgSize * 1.6) {
            const runs = lineToRuns(ln);
            curPara.runs.push(makeRun(" "));
            for (let k = 0; k < runs.length; k += 1) curPara.runs.push(runs[k]);
            curPara.lastY = ln.y;
          } else {
            flushPara();
            curPara = { t: hType, runs: lineToRuns(ln), lastY: ln.y, lastMaxX: ln.maxX, lastText: ln.text };
          }
          i += 1;
          continue;
        }

        const ulMatch = /^\s*([•◦▪■\-–*·])\s+(.*)$/.exec(ln.text);
        const olMatch = /^\s*((\d+|[a-zA-Z])[.)]|\(\d+\)|[一二三四五六七八九十]+、|（[一二三四五六七八九十]+）)\s+(.*)$/.exec(ln.text);
        if (ulMatch || olMatch) {
          flushPara();
          const indent = Math.max(0, Math.round((ln.minX - colLeft) / Math.max(bodySize * 1.5, 16)));
          const content = ulMatch ? ulMatch[2] : olMatch[3];
          curPara = {
            t: ulMatch ? "ul" : "ol",
            indent: indent,
            runs: [makeRun(content)],
            lastY: ln.y,
            lastMaxX: ln.maxX,
            lastText: content
          };
          i += 1;
          continue;
        }

        const runs = lineToRuns(ln);
        const gapY = curPara ? (ln.y - curPara.lastY) : Infinity;
        const canMerge = Boolean(
          curPara &&
          (curPara.t === "p" || curPara.t === "ul" || curPara.t === "ol") &&
          gapY <= Math.max(bodySize, ln.size) * 1.85 &&
          !(ln.minX > colLeft + bodySize * 1.4 && curPara.t === "p") &&
          !(curPara.lastMaxX < colRight - colWidth * 0.3 && /[.!?。！？]$/.test(curPara.lastText.trim()))
        );

        if (canMerge) {
          const prevLast = curPara.runs[curPara.runs.length - 1];
          const firstNext = runs[0];
          if (prevLast && firstNext && /[A-Za-z][-\u00AD]$/.test(prevLast.s) && /^[a-z]/.test(firstNext.s)) {
            prevLast.s = prevLast.s.slice(0, -1);
            for (let k = 0; k < runs.length; k += 1) curPara.runs.push(runs[k]);
          } else {
            const joinedSample = joinPdfLinesText(curPara.lastText, ln.text);
            const needSpace = joinedSample.length > curPara.lastText.length + ln.text.length;
            if (needSpace) curPara.runs.push(makeRun(" "));
            for (let k = 0; k < runs.length; k += 1) curPara.runs.push(runs[k]);
          }
          curPara.lastY = ln.y;
          curPara.lastMaxX = ln.maxX;
          curPara.lastText = ln.text;
        } else {
          flushPara();
          curPara = { t: "p", runs: runs, lastY: ln.y, lastMaxX: ln.maxX, lastText: ln.text };
        }
        i += 1;
      }
      flushPara();
    }

    for (let p = 0; p < pageLines.length; p += 1) {
      const pageNum = p + 1;
      const pl = pageLines[p];
      const keptItems = [];
      for (let i = 0; i < pl.lines.length; i += 1) {
        const ln = pl.lines[i];
        const nt = normEdgeText(ln.text);
        const atTop = i === 0 || ln.minY <= pl.topCut;
        const atBot = i === pl.lines.length - 1 || ln.maxY >= pl.botCut;
        if ((atTop || atBot) && isPageNumberText(ln.text)) continue;
        if (atTop && (topBandCounts.get(nt) || 0) >= repeatThreshold) continue;
        if (atBot && (botBandCounts.get(nt) || 0) >= repeatThreshold) continue;
        for (let k = 0; k < ln.items.length; k += 1) keptItems.push(ln.items[k]);
      }

      const blocks = [];
      if (keptItems.length > 0) {
        let minX = Infinity;
        let maxX = -Infinity;
        for (let i = 0; i < keptItems.length; i += 1) {
          if (keptItems[i].x < minX) minX = keptItems[i].x;
          if (keptItems[i].x + keptItems[i].w > maxX) maxX = keptItems[i].x + keptItems[i].w;
        }
        const spanX = maxX - minX;
        let splitX = null;

        if (spanX >= 250 && keptItems.length >= 6) {
          const midLow = minX + spanX * 0.38;
          const midHigh = minX + spanX * 0.62;
          let bestGapX = null;
          let bestCross = Infinity;
          for (let gx = midLow; gx <= midHigh; gx += Math.max(8, spanX * 0.02)) {
            let cross = 0;
            let leftCnt = 0;
            let rightCnt = 0;
            for (let i = 0; i < keptItems.length; i += 1) {
              const it = keptItems[i];
              if (it.x + it.w <= gx - 6) leftCnt += 1;
              else if (it.x >= gx + 6) rightCnt += 1;
              else cross += 1;
            }
            if (leftCnt >= 3 && rightCnt >= 3 && cross < bestCross) {
              bestCross = cross;
              bestGapX = gx;
            }
          }
          if (bestGapX !== null && bestCross <= Math.max(2, keptItems.length * 0.15)) {
            const leftItems = keptItems.filter(function (it) { return it.x + it.w <= bestGapX - 6; });
            const rightItems = keptItems.filter(function (it) { return it.x >= bestGapX + 6; });
            const leftLines = groupPdfItemsIntoLines(leftItems);
            const rightLines = groupPdfItemsIntoLines(rightItems);
            const leftAvgW = leftLines.reduce(function (a, b) { return a + (b.maxX - b.minX); }, 0) / Math.max(1, leftLines.length);
            const rightAvgW = rightLines.reduce(function (a, b) { return a + (b.maxX - b.minX); }, 0) / Math.max(1, rightLines.length);
            const lMinY = Math.min.apply(null, leftLines.map(function (l) { return l.minY; }));
            const lMaxY = Math.max.apply(null, leftLines.map(function (l) { return l.maxY; }));
            const rMinY = Math.min.apply(null, rightLines.map(function (l) { return l.minY; }));
            const rMaxY = Math.max.apply(null, rightLines.map(function (l) { return l.maxY; }));
            const overlapY = Math.min(lMaxY, rMaxY) - Math.max(lMinY, rMinY);
            const isProseColumns = leftLines.length >= 2 && rightLines.length >= 2 && overlapY > bodySize * 1.5 && leftAvgW > spanX * 0.2 && rightAvgW > spanX * 0.2;
            if (isProseColumns) splitX = bestGapX;
          }
        }

        if (splitX !== null) {
          const wideTop = [];
          const wideBot = [];
          const leftCol = [];
          const rightCol = [];
          const colMinY = Math.min.apply(null, keptItems.filter(function (it) {
            return it.x + it.w <= splitX - 6 || it.x >= splitX + 6;
          }).map(function (it) { return it.y; }));
          const colMaxY = Math.max.apply(null, keptItems.filter(function (it) {
            return it.x + it.w <= splitX - 6 || it.x >= splitX + 6;
          }).map(function (it) { return it.y; }));

          for (let i = 0; i < keptItems.length; i += 1) {
            const it = keptItems[i];
            if (it.x + it.w <= splitX - 6) leftCol.push(it);
            else if (it.x >= splitX + 6) rightCol.push(it);
            else if (it.y <= colMinY + bodySize) wideTop.push(it);
            else if (it.y >= colMaxY - bodySize) wideBot.push(it);
            else if (it.x < splitX) leftCol.push(it);
            else rightCol.push(it);
          }

          if (wideTop.length > 0) await convertRegionLines(groupPdfItemsIntoLines(wideTop), pageNum, minX, maxX, blocks);
          await convertRegionLines(groupPdfItemsIntoLines(leftCol), pageNum, minX, splitX, blocks);
          await convertRegionLines(groupPdfItemsIntoLines(rightCol), pageNum, splitX, maxX, blocks);
          if (wideBot.length > 0) await convertRegionLines(groupPdfItemsIntoLines(wideBot), pageNum, minX, maxX, blocks);
        } else {
          await convertRegionLines(groupPdfItemsIntoLines(keptItems), pageNum, minX, maxX, blocks);
        }
      }

      parts.push({ page: pageNum, title: T("第 " + pageNum + " 頁", "Page " + pageNum), blocks: blocks });
    }

    return {
      name: fileObj.name,
      kind: "pdf",
      title: docTitle || baseNameNoExt(fileObj.name) || T("未命名文件", "Untitled Document"),
      parts: parts,
      pictures: pictures,
      missing: missing
    };
  }

  function parseHtml(html) {
    const root = { nodeType: 9, tagName: "#document", attrs: Object.create(null), children: [], parent: null };
    const stack = [root];
    const len = html.length;
    let i = 0;
    const rawTags = new Set(["script", "style", "textarea", "title"]);

    while (i < len) {
      const lt = html.indexOf("<", i);
      if (lt < 0) {
        const tail = html.slice(i);
        if (tail) stack[stack.length - 1].children.push({ nodeType: 3, text: decodeEntities(tail) });
        break;
      }
      if (lt > i) {
        stack[stack.length - 1].children.push({ nodeType: 3, text: decodeEntities(html.slice(i, lt)) });
      }
      if (html.startsWith("<!--", lt)) {
        const end = html.indexOf("-->", lt + 4);
        i = end < 0 ? len : end + 3;
        continue;
      }
      if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
        const end = html.indexOf(">", lt + 2);
        i = end < 0 ? len : end + 1;
        continue;
      }
      if (html[lt + 1] === "/") {
        const gt = html.indexOf(">", lt + 2);
        const closeTag = (gt < 0 ? html.slice(lt + 2) : html.slice(lt + 2, gt)).trim().toLowerCase();
        for (let k = stack.length - 1; k >= 1; k -= 1) {
          if (stack[k].tagName === closeTag) {
            stack.length = k;
            break;
          }
        }
        i = gt < 0 ? len : gt + 1;
        continue;
      }
      let j = lt + 1;
      while (j < len && /[A-Za-z0-9:_-]/.test(html[j])) j += 1;
      const tag = html.slice(lt + 1, j).toLowerCase();
      if (!tag) { i = lt + 1; continue; }
      const attrs = Object.create(null);
      let selfClose = false;
      while (j < len) {
        while (j < len && /\s/.test(html[j])) j += 1;
        if (j >= len) break;
        if (html[j] === "/" && html[j + 1] === ">") { selfClose = true; j += 2; break; }
        if (html[j] === ">") { j += 1; break; }
        const aStart = j;
        while (j < len && !/[\s=/>]/.test(html[j])) j += 1;
        const aName = html.slice(aStart, j).toLowerCase();
        while (j < len && /\s/.test(html[j])) j += 1;
        let aVal = "";
        if (html[j] === "=") {
          j += 1;
          while (j < len && /\s/.test(html[j])) j += 1;
          const q = html[j];
          if (q === "\"" || q === "'") {
            j += 1;
            const vEnd = html.indexOf(q, j);
            if (vEnd < 0) { aVal = decodeEntities(html.slice(j)); j = len; }
            else { aVal = decodeEntities(html.slice(j, vEnd)); j = vEnd + 1; }
          } else {
            const vStart = j;
            while (j < len && !/[\s/>]/.test(html[j])) j += 1;
            aVal = decodeEntities(html.slice(vStart, j));
          }
        }
        if (aName) attrs[aName] = aVal;
      }
      const el = { nodeType: 1, tagName: tag, attrs: attrs, children: [], parent: stack[stack.length - 1] };
      stack[stack.length - 1].children.push(el);
      if (rawTags.has(tag) && !selfClose) {
        const closeRe = new RegExp("<\\/\\s*" + tag + "\\s*>", "i");
        const rem = html.slice(j);
        const cm = closeRe.exec(rem);
        if (cm) {
          el.children.push({ nodeType: 3, text: tag === "title" ? decodeEntities(rem.slice(0, cm.index)) : rem.slice(0, cm.index) });
          j += cm.index + cm[0].length;
        } else {
          j = len;
        }
      } else if (!selfClose && !HTML_VOIDS.has(tag) && stack.length < MAX_XML_DEPTH) {
        stack.push(el);
      }
      i = j;
    }
    return root;
  }

  function htmlText(node) {
    if (!node) return "";
    if (node.nodeType === 3) return node.text || "";
    let out = "";
    const kids = node.children || [];
    for (let i = 0; i < kids.length; i += 1) out += htmlText(kids[i]);
    return out;
  }

  function htmlFindFirst(node, tag) {
    const stack = [node];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (cur.nodeType === 1 && cur.tagName === tag) return cur;
      const kids = cur.children || [];
      for (let i = kids.length - 1; i >= 0; i -= 1) stack.push(kids[i]);
    }
    return null;
  }

  function htmlFindAll(node, pred) {
    const out = [];
    const stack = [node];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (cur.nodeType === 1 && pred(cur)) out.push(cur);
      const kids = cur.children || [];
      for (let i = kids.length - 1; i >= 0; i -= 1) stack.push(kids[i]);
    }
    return out;
  }

  const HTML_NOISE_TAGS = new Set(["script", "style", "noscript", "template", "iframe", "form", "button", "input", "select", "textarea", "nav", "aside", "footer", "header", "menu"]);
  const HTML_NEG_RE = /\b(nav|navbar|sidebar|side-bar|footer|header|menu|breadcrumb|cookie|banner|promo|ad|ads|advert|sponsor|share|social|related|recommend|comment|comments|popup|modal|widget|toolbar|masthead|toc)\b/i;
  const HTML_POS_RE = /\b(article|content|post|entry|story|main|body|markdown|prose|detail)\b/i;
  const HTML_NOISE_ROLES = new Set(["navigation", "banner", "contentinfo", "complementary", "search", "dialog"]);

  function isHtmlChrome(el) {
    if (!el || el.nodeType !== 1) return false;
    if (HTML_NOISE_TAGS.has(el.tagName)) return true;
    const role = String(el.attrs.role || "").toLowerCase();
    if (HTML_NOISE_ROLES.has(role)) return true;
    if (el.attrs.hidden !== undefined || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(String(el.attrs.style || ""))) return true;
    const idCls = String(el.attrs.id || "") + " " + String(el.attrs["class"] || "");
    if (HTML_NEG_RE.test(idCls) && !HTML_POS_RE.test(idCls)) return true;
    return false;
  }

  function scoreHtmlContainer(el) {
    let score = 0;
    const idCls = String(el.attrs.id || "") + " " + String(el.attrs["class"] || "");
    if (HTML_POS_RE.test(idCls)) score += 25;
    if (HTML_NEG_RE.test(idCls)) score -= 35;
    if (el.tagName === "article") score += 40;
    if (el.tagName === "main" || el.attrs.role === "main") score += 30;
    let totalLen = 0;
    let linkLen = 0;
    let pCount = 0;
    const stack = [el];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (cur.nodeType === 1) {
        if (cur !== el && isHtmlChrome(cur)) continue;
        if (cur.tagName === "p") {
          const t = htmlText(cur).replace(/\s+/g, " ").trim();
          if (t.length >= 20) {
            pCount += 1;
            score += Math.min(t.length / 10, 40);
            score += (t.match(/[,，。.;!?]/g) || []).length * 2;
          }
        }
        if (cur.tagName === "a") linkLen += htmlText(cur).trim().length;
        const kids = cur.children || [];
        for (let i = kids.length - 1; i >= 0; i -= 1) stack.push(kids[i]);
      } else if (cur.nodeType === 3) {
        totalLen += (cur.text || "").trim().length;
      }
    }
    const linkDensity = totalLen > 0 ? linkLen / totalLen : 0;
    if (linkDensity > 0.5 && pCount < 2) score -= 50;
    return score * (1 - linkDensity * 0.5);
  }

  function selectHtmlArticle(root) {
    const body = htmlFindFirst(root, "body") || root;
    const explicit = htmlFindAll(body, function (el) {
      return el.tagName === "article" || el.tagName === "main" || el.attrs.role === "main";
    });
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < explicit.length; i += 1) {
      const txtLen = htmlText(explicit[i]).replace(/\s+/g, " ").trim().length;
      if (txtLen >= 30) {
        const sc = scoreHtmlContainer(explicit[i]);
        if (sc > bestScore) { bestScore = sc; best = explicit[i]; }
      }
    }
    if (best) return best;

    const candidates = htmlFindAll(body, function (el) {
      return (el.tagName === "div" || el.tagName === "section") && !isHtmlChrome(el);
    });
    for (let i = 0; i < candidates.length; i += 1) {
      const sc = scoreHtmlContainer(candidates[i]);
      if (sc > bestScore) { bestScore = sc; best = candidates[i]; }
    }
    return best && bestScore > 15 ? best : body;
  }

  function decodeDataImageUrl(src) {
    const m = /^data:(image\/[A-Za-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(src || "").trim());
    if (!m) return null;
    const mime = m[1].toLowerCase();
    const b64 = m[2].replace(/\s+/g, "");
    if (b64.length > MAX_MEDIA_BYTES * 1.4) return null;
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const lookup = new Uint8Array(256);
    lookup.fill(255);
    for (let i = 0; i < chars.length; i += 1) lookup[chars.charCodeAt(i)] = i;
    const out = [];
    let buf = 0;
    let bits = 0;
    for (let i = 0; i < b64.length; i += 1) {
      const ch = b64.charCodeAt(i);
      if (ch === 61) break;
      const v = ch < 256 ? lookup[ch] : 255;
      if (v === 255) continue;
      buf = (buf << 6) | v;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out.push((buf >> bits) & 255);
      }
    }
    return { mime: mime, bytes: new Uint8Array(out) };
  }

  async function htmlDomToBlocks(rootEl, nextId, pictures, pageNum, resolveImg) {
    const blocks = [];

    function collectInline(node, fmt, runsOut) {
      if (!node) return;
      if (node.nodeType === 3) {
        const s = (node.text || "").replace(/\s+/g, " ");
        if (s) runsOut.push(makeRun(s, fmt));
        return;
      }
      if (node.nodeType !== 1 || isHtmlChrome(node)) return;
      const t = node.tagName;
      if (t === "br") { runsOut.push(makeRun("\n", fmt)); return; }
      const nextFmt = {
        b: fmt.b || t === "b" || t === "strong",
        i: fmt.i || t === "i" || t === "em" || t === "cite",
        u: fmt.u || t === "u" || t === "ins",
        a: t === "a" ? safeUrl(node.attrs.href || "") : fmt.a,
        m: fmt.m || t === "code" || t === "kbd" || t === "samp" || t === "tt"
      };
      const kids = node.children || [];
      for (let i = 0; i < kids.length; i += 1) collectInline(kids[i], nextFmt, runsOut);
    }

    async function emitImage(imgEl, figCap) {
      const src = String(imgEl.attrs.src || "").trim();
      const alt = String(figCap || imgEl.attrs.alt || imgEl.attrs.title || "").trim();
      if (!src) return;
      let ref = src;
      const dataImg = decodeDataImageUrl(src);
      if (dataImg && pictures.length < MAX_PICTURES) {
        const picId = nextId("pic-");
        pictures.push({ id: picId, blob: makeBlob(dataImg.bytes, dataImg.mime), page: pageNum });
        ref = picId;
      } else if (resolveImg) {
        const resolvedId = await resolveImg(src, pageNum);
        if (resolvedId) ref = resolvedId;
      }
      blocks.push(makeBlock(nextId, "img", { f: ref, caption: alt }));
    }

    function parseHtmlTable(tblEl) {
      const capEl = htmlFindFirst(tblEl, "caption");
      const caption = capEl ? htmlText(capEl).replace(/\s+/g, " ").trim() : "";
      const trs = htmlFindAll(tblEl, function (el) { return el.tagName === "tr"; });
      const rows = [];
      let headCount = 0;
      let countingHead = true;
      for (let r = 0; r < trs.length && rows.length < MAX_TABLE_ROWS; r += 1) {
        const tr = trs[r];
        const cells = (tr.children || []).filter(function (c) { return c.nodeType === 1 && (c.tagName === "td" || c.tagName === "th"); });
        if (cells.length === 0) continue;
        const allTh = cells.every(function (c) { return c.tagName === "th"; });
        if (countingHead && (allTh || (tr.parent && tr.parent.tagName === "thead"))) headCount += 1;
        else countingHead = false;
        const row = [];
        for (let c = 0; c < cells.length; c += 1) {
          const cs = Math.max(1, parseInt(cells[c].attrs.colspan || "1", 10) || 1);
          const rs = Math.max(1, parseInt(cells[c].attrs.rowspan || "1", 10) || 1);
          row.push({ s: htmlText(cells[c]).replace(/\s+/g, " ").trim(), cs: cs, rs: rs });
        }
        rows.push(row);
      }
      return makeBlock(nextId, "table", { rows: rows, head: headCount, caption: caption });
    }

    async function walk(node, listDepth) {
      if (!node || blocks.length >= MAX_BLOCKS) return;
      if (node.nodeType === 3) {
        const t = (node.text || "").replace(/\s+/g, " ").trim();
        if (t) blocks.push(makeBlock(nextId, "p", { r: [makeRun(t)] }));
        return;
      }
      if (node.nodeType !== 1 || isHtmlChrome(node)) return;
      const t = node.tagName;
      if (t === "h1" || t === "h2" || t === "h3" || t === "h4" || t === "h5" || t === "h6") {
        const runs = [];
        collectInline(node, { b: false, i: false, u: false, a: "", m: false }, runs);
        const merged = mergeRuns(runs);
        const bt = t === "h1" ? "h1" : t === "h2" ? "h2" : "h3";
        if (runsText(merged).trim()) blocks.push(makeBlock(nextId, bt, { r: merged }));
        return;
      }
      if (t === "p") {
        const imgs = htmlFindAll(node, function (x) { return x.tagName === "img"; });
        const runs = [];
        collectInline(node, { b: false, i: false, u: false, a: "", m: false }, runs);
        const merged = mergeRuns(runs);
        if (runsText(merged).trim()) blocks.push(makeBlock(nextId, "p", { r: merged }));
        for (let i = 0; i < imgs.length; i += 1) await emitImage(imgs[i], "");
        return;
      }
      if (t === "blockquote") {
        const runs = [];
        collectInline(node, { b: false, i: false, u: false, a: "", m: false }, runs);
        const merged = mergeRuns(runs);
        if (runsText(merged).trim()) blocks.push(makeBlock(nextId, "quote", { r: merged }));
        return;
      }
      if (t === "pre") {
        const codeEl = htmlFindFirst(node, "code");
        const cls = codeEl ? String(codeEl.attrs["class"] || "") : String(node.attrs["class"] || "");
        const langM = /(?:language|lang)-([A-Za-z0-9_+-]+)/i.exec(cls);
        const rawCode = htmlText(codeEl || node).replace(/^\n+|\n+$/g, "");
        if (rawCode) blocks.push(makeBlock(nextId, "code", { r: [makeRun(rawCode, { m: true })], f: langM ? langM[1] : "" }));
        return;
      }
      if (t === "ul" || t === "ol") {
        const kids = node.children || [];
        for (let i = 0; i < kids.length; i += 1) {
          const li = kids[i];
          if (li.nodeType !== 1 || li.tagName !== "li") continue;
          const liRuns = [];
          const nestedLists = [];
          const liKids = li.children || [];
          for (let j = 0; j < liKids.length; j += 1) {
            const lk = liKids[j];
            if (lk.nodeType === 1 && (lk.tagName === "ul" || lk.tagName === "ol")) nestedLists.push(lk);
            else collectInline(lk, { b: false, i: false, u: false, a: "", m: false }, liRuns);
          }
          const merged = mergeRuns(liRuns);
          if (runsText(merged).trim()) blocks.push(makeBlock(nextId, t, { r: merged, "in": listDepth }));
          for (let j = 0; j < nestedLists.length; j += 1) await walk(nestedLists[j], listDepth + 1);
        }
        return;
      }
      if (t === "table") {
        blocks.push(parseHtmlTable(node));
        return;
      }
      if (t === "figure") {
        const img = htmlFindFirst(node, "img");
        const cap = htmlFindFirst(node, "figcaption");
        if (img) await emitImage(img, cap ? htmlText(cap).replace(/\s+/g, " ").trim() : "");
        return;
      }
      if (t === "img") {
        await emitImage(node, "");
        return;
      }
      if (t === "math") {
        const tex = htmlText(node).replace(/\s+/g, " ").trim();
        if (tex) blocks.push(makeBlock(nextId, "math", { tex: tex }));
        return;
      }
      const kids = node.children || [];
      for (let i = 0; i < kids.length; i += 1) await walk(kids[i], listDepth);
    }

    await walk(rootEl, 0);
    return blocks;
  }

  async function readHtml(fileObj, missing) {
    const nextId = createIdGen();
    const pictures = [];
    const text = decodeTextBytes(fileObj.bytes, missing);
    const root = parseHtml(text);
    const titleEl = htmlFindFirst(root, "title");
    let title = titleEl ? htmlText(titleEl).replace(/\s+/g, " ").trim() : "";
    const articleRoot = selectHtmlArticle(root);
    const blocks = await htmlDomToBlocks(articleRoot, nextId, pictures, 1, null);
    if (!title) {
      const h1 = blocks.find(function (b) { return b.t === "h1"; });
      title = h1 ? runsText(h1.r).trim() : (baseNameNoExt(fileObj.name) || T("未命名網頁", "Untitled Page"));
    }
    return {
      name: fileObj.name,
      kind: "html",
      title: title,
      parts: [{ page: 1, title: title, blocks: blocks }],
      pictures: pictures,
      missing: missing
    };
  }

  function parseMdInline(text) {
    const runs = [];
    let i = 0;
    const len = text.length;
    let buf = "";

    function flush() {
      if (buf) {
        runs.push(makeRun(buf));
        buf = "";
      }
    }

    while (i < len) {
      if (text[i] === "\\" && i + 1 < len) {
        buf += text[i + 1];
        i += 2;
        continue;
      }
      if (text[i] === "`") {
        const end = text.indexOf("`", i + 1);
        if (end > i) {
          flush();
          runs.push(makeRun(text.slice(i + 1, end), { m: true }));
          i = end + 1;
          continue;
        }
      }
      if (text[i] === "$" && text[i + 1] !== "$") {
        const end = text.indexOf("$", i + 1);
        if (end > i + 1 && text.slice(i + 1, end).indexOf("\n") < 0) {
          flush();
          runs.push(makeRun(text.slice(i + 1, end), { m: true }));
          i = end + 1;
          continue;
        }
      }
      if (text[i] === "[") {
        const closeB = text.indexOf("]", i + 1);
        if (closeB > i && text[closeB + 1] === "(") {
          const closeP = text.indexOf(")", closeB + 2);
          if (closeP > closeB + 2) {
            flush();
            const label = text.slice(i + 1, closeB);
            const url = text.slice(closeB + 2, closeP).trim();
            runs.push(makeRun(label, { a: safeUrl(url) }));
            i = closeP + 1;
            continue;
          }
        }
      }
      if (text.startsWith("***", i) || text.startsWith("___", i)) {
        const mark = text.slice(i, i + 3);
        const end = text.indexOf(mark, i + 3);
        if (end > i + 3) {
          flush();
          runs.push(makeRun(text.slice(i + 3, end), { b: true, i: true }));
          i = end + 3;
          continue;
        }
      }
      if (text.startsWith("**", i) || text.startsWith("__", i)) {
        const mark = text.slice(i, i + 2);
        const end = text.indexOf(mark, i + 2);
        if (end > i + 2) {
          flush();
          runs.push(makeRun(text.slice(i + 2, end), { b: true }));
          i = end + 2;
          continue;
        }
      }
      if (text[i] === "*" || text[i] === "_") {
        const mark = text[i];
        const end = text.indexOf(mark, i + 1);
        if (end > i + 1 && text[i + 1] !== " " && text[end - 1] !== " ") {
          flush();
          runs.push(makeRun(text.slice(i + 1, end), { i: true }));
          i = end + 1;
          continue;
        }
      }
      if (text.slice(i, i + 3).toLowerCase() === "<u>") {
        const end = text.toLowerCase().indexOf("</u>", i + 3);
        if (end > i + 3) {
          flush();
          runs.push(makeRun(text.slice(i + 3, end), { u: true }));
          i = end + 4;
          continue;
        }
      }
      buf += text[i];
      i += 1;
    }
    flush();
    return mergeRuns(runs);
  }

  function readMarkdown(fileObj, missing) {
    const nextId = createIdGen();
    const pictures = [];
    const raw = decodeTextBytes(fileObj.bytes, missing).replace(/\r\n?/g, "\n");
    const lines = raw.split("\n");
    let i = 0;
    let docTitle = "";

    if (lines[0] && lines[0].trim() === "---") {
      let endFm = -1;
      for (let k = 1; k < Math.min(lines.length, 50); k += 1) {
        if (lines[k].trim() === "---") { endFm = k; break; }
        const tm = /^title\s*:\s*(.+)$/i.exec(lines[k]);
        if (tm && !docTitle) docTitle = tm[1].trim().replace(/^["']|["']$/g, "");
      }
      if (endFm > 0) i = endFm + 1;
    }

    const blocks = [];

    function splitMdTableRow(line) {
      const s = line.trim().replace(/^\|/, "").replace(/\|$/, "");
      return s.split("|").map(function (c) { return c.trim(); });
    }

    while (i < lines.length && blocks.length < MAX_BLOCKS) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }

      const fenceM = /^(\s*)(`{3,}|~{3,})(.*)$/.exec(line);
      if (fenceM) {
        const fenceChar = fenceM[2][0];
        const fenceLen = fenceM[2].length;
        const lang = fenceM[3].trim().split(/\s+/)[0] || "";
        const codeLines = [];
        i += 1;
        while (i < lines.length) {
          if (new RegExp("^\\s*" + fenceChar + "{" + fenceLen + ",}\\s*$").test(lines[i])) { i += 1; break; }
          codeLines.push(lines[i]);
          i += 1;
        }
        blocks.push(makeBlock(nextId, "code", { r: [makeRun(codeLines.join("\n"), { m: true })], f: lang }));
        continue;
      }

      if (line.trim().startsWith("$$")) {
        const rest = line.trim().slice(2);
        if (rest.endsWith("$$") && rest.length >= 2) {
          blocks.push(makeBlock(nextId, "math", { tex: rest.slice(0, -2).trim() }));
          i += 1;
          continue;
        }
        const mLines = rest ? [rest] : [];
        i += 1;
        while (i < lines.length) {
          const cur = lines[i];
          const closeIdx = cur.indexOf("$$");
          if (closeIdx >= 0) {
            if (closeIdx > 0) mLines.push(cur.slice(0, closeIdx));
            i += 1;
            break;
          }
          mLines.push(cur);
          i += 1;
        }
        blocks.push(makeBlock(nextId, "math", { tex: mLines.join("\n").trim() }));
        continue;
      }

      const hM = /^(#{1,6})\s+(.*?)(?:\s+#+\s*)?$/.exec(line);
      if (hM) {
        const lvl = hM[1].length;
        const ht = lvl === 1 ? "h1" : lvl === 2 ? "h2" : "h3";
        const runs = parseMdInline(hM[2].trim());
        if (ht === "h1" && !docTitle) docTitle = runsText(runs).trim();
        blocks.push(makeBlock(nextId, ht, { r: runs }));
        i += 1;
        continue;
      }

      if (i + 1 < lines.length && /^\s*(=+|-+)\s*$/.test(lines[i + 1]) && line.trim()) {
        const ht = lines[i + 1].trim()[0] === "=" ? "h1" : "h2";
        const runs = parseMdInline(line.trim());
        if (ht === "h1" && !docTitle) docTitle = runsText(runs).trim();
        blocks.push(makeBlock(nextId, ht, { r: runs }));
        i += 2;
        continue;
      }

      if (i + 1 < lines.length && line.indexOf("|") >= 0 && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
        const rows = [];
        const hdr = splitMdTableRow(line);
        rows.push(hdr.map(function (c) { return { s: c, cs: 1, rs: 1 }; }));
        i += 2;
        while (i < lines.length && lines[i].indexOf("|") >= 0 && lines[i].trim() && rows.length < MAX_TABLE_ROWS) {
          const cells = splitMdTableRow(lines[i]);
          while (cells.length < hdr.length) cells.push("");
          rows.push(cells.slice(0, hdr.length).map(function (c) { return { s: c, cs: 1, rs: 1 }; }));
          i += 1;
        }
        blocks.push(makeBlock(nextId, "table", { rows: rows, head: 1 }));
        continue;
      }

      const imgM = /^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line);
      if (imgM) {
        const alt = imgM[1].trim();
        let ref = imgM[2].trim();
        const dataImg = decodeDataImageUrl(ref);
        if (dataImg && pictures.length < MAX_PICTURES) {
          const picId = nextId("pic-");
          pictures.push({ id: picId, blob: makeBlob(dataImg.bytes, dataImg.mime), page: 1 });
          ref = picId;
        }
        blocks.push(makeBlock(nextId, "img", { f: ref, caption: alt }));
        i += 1;
        continue;
      }

      const qM = /^(\s*>+)\s?(.*)$/.exec(line);
      if (qM) {
        const depth = Math.max(0, (qM[1].match(/>/g) || []).length - 1);
        const qLines = [qM[2]];
        i += 1;
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>+\s?/, ""));
          i += 1;
        }
        blocks.push(makeBlock(nextId, "quote", { r: parseMdInline(qLines.join("\n").trim()), "in": depth }));
        continue;
      }

      const ulM = /^(\s*)[-*+]\s+(.*)$/.exec(line);
      if (ulM) {
        const indent = Math.floor(ulM[1].replace(/\t/g, "  ").length / 2);
        blocks.push(makeBlock(nextId, "ul", { r: parseMdInline(ulM[2].trim()), "in": indent }));
        i += 1;
        continue;
      }

      const olM = /^(\s*)\d+[.)]\s+(.*)$/.exec(line);
      if (olM) {
        const indent = Math.floor(olM[1].replace(/\t/g, "  ").length / 2);
        blocks.push(makeBlock(nextId, "ol", { r: parseMdInline(olM[2].trim()), "in": indent }));
        i += 1;
        continue;
      }

      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        i += 1;
        continue;
      }

      const pLines = [line.trim()];
      i += 1;
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*(`{3,}|~{3,})|\s*\$\$|\s*>|\s*[-*+]\s|\s*\d+[.)]\s|\s*!\[)/.test(lines[i])) {
        if (i + 1 < lines.length && /^\s*(=+|-+)\s*$/.test(lines[i + 1])) break;
        pLines.push(lines[i].trim());
        i += 1;
      }
      blocks.push(makeBlock(nextId, "p", { r: parseMdInline(pLines.join(" ")) }));
    }

    const title = docTitle || baseNameNoExt(fileObj.name) || T("未命名文件", "Untitled Document");
    return {
      name: fileObj.name,
      kind: "md",
      title: title,
      parts: [{ page: 1, title: title, blocks: blocks }],
      pictures: pictures,
      missing: missing
    };
  }

  function readPlainText(fileObj, missing) {
    const nextId = createIdGen();
    const raw = decodeTextBytes(fileObj.bytes, missing).replace(/\r\n?/g, "\n");
    const paras = raw.split(/\n[ \t]*\n+/);
    const blocks = [];
    for (let i = 0; i < paras.length && blocks.length < MAX_BLOCKS; i += 1) {
      const t = paras[i].trim();
      if (t) blocks.push(makeBlock(nextId, "p", { r: [makeRun(t)] }));
    }
    const title = baseNameNoExt(fileObj.name) || T("未命名文字檔", "Untitled Text");
    return {
      name: fileObj.name,
      kind: "txt",
      title: title,
      parts: [{ page: 1, title: title, blocks: blocks }],
      pictures: [],
      missing: missing
    };
  }

  async function readEpub(fileObj, missing, stop) {
    const nextId = createIdGen();
    const pictures = [];
    const picByPath = new Map();
    const arch = await openArchive(fileObj.blob, fileObj.size, missing, stop);
    if (!arch) return { name: fileObj.name, kind: "epub", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };

    const containerText = await arch.readText("META-INF/container.xml");
    if (!containerText) {
      addMissing(missing, T("缺少 EPUB 容器索引（META-INF/container.xml）。", "Missing EPUB container index (META-INF/container.xml)."));
      return { name: fileObj.name, kind: "epub", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const containerDoc = parseXmlSafe(containerText, false, missing);
    if (!containerDoc) {
      return { name: fileObj.name, kind: "epub", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const rootfiles = elFindAll(containerDoc.documentElement, "rootfile");
    const opfPathRaw = rootfiles.length > 0 ? attr(rootfiles[0], "full-path") : null;
    if (!opfPathRaw || !isSafeArchivePath(opfPathRaw)) {
      addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
      return { name: fileObj.name, kind: "epub", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const opfPath = normArchiveKey(opfPathRaw);
    const opfText = await arch.readText(opfPath);
    if (!opfText) {
      addMissing(missing, T("缺少 EPUB 書籍描述檔。", "Missing EPUB package document."));
      return { name: fileObj.name, kind: "epub", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }
    const opfDoc = parseXmlSafe(opfText, false, missing);
    if (!opfDoc) {
      return { name: fileObj.name, kind: "epub", title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }

    const titleEls = elFindAll(opfDoc.documentElement, "title");
    let bookTitle = titleEls.length > 0 ? (titleEls[0].textContent || "").trim() : "";

    const manifest = new Map();
    const items = elFindAll(opfDoc.documentElement, "item");
    for (let i = 0; i < items.length; i += 1) {
      const id = attr(items[i], "id");
      const href = attr(items[i], "href");
      const mt = attr(items[i], "media-type") || "";
      if (id && href) manifest.set(id, { href: href, mediaType: mt });
    }

    const spineRefs = elFindAll(opfDoc.documentElement, "itemref");
    const parts = [];

    for (let i = 0; i < spineRefs.length; i += 1) {
      if (isStopped(stop)) {
        addMissing(missing, T("讀取已中止。", "Reading aborted."));
        break;
      }
      const idref = attr(spineRefs[i], "idref");
      if (!idref || !manifest.has(idref)) continue;
      const entry = manifest.get(idref);
      const chapPath = resolveArchivePath(opfPath, entry.href.split("#")[0]);
      if (!chapPath) {
        addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
        continue;
      }
      const chapHtml = await arch.readText(chapPath);
      if (!chapHtml) continue;
      const sec = checkXmlSecurity(chapHtml, false, missing);
      if (!sec.ok) continue;

      const pageNum = parts.length + 1;
      const root = parseHtml(sec.cleaned);
      const body = htmlFindFirst(root, "body") || root;
      const resolveChapImg = async function (src, pg) {
        if (/^(https?:|data:|mailto:)/i.test(src)) return null;
        const imgPath = resolveArchivePath(chapPath, src.split("#")[0].split("?")[0]);
        if (!imgPath) {
          addMissing(missing, T("壓縮檔包含不安全路徑，已略過。", "Archive contains unsafe path; skipped."));
          return null;
        }
        if (picByPath.has(imgPath)) return picByPath.get(imgPath);
        if (pictures.length >= MAX_PICTURES) return null;
        const bytes = await arch.readBytes(imgPath, MAX_MEDIA_BYTES);
        if (!bytes) return null;
        const picId = nextId("pic-");
        pictures.push({ id: picId, blob: makeBlob(bytes, mimeFromPath(imgPath)), page: pg });
        picByPath.set(imgPath, picId);
        return picId;
      };

      const blocks = await htmlDomToBlocks(body, nextId, pictures, pageNum, resolveChapImg);
      const headBlock = blocks.find(function (b) { return b.t === "h1" || b.t === "h2"; });
      const titleTag = htmlFindFirst(root, "title");
      const chapTitle = (headBlock && runsText(headBlock.r).trim()) ||
        (titleTag && htmlText(titleTag).trim()) ||
        T("第 " + pageNum + " 章", "Chapter " + pageNum);
      parts.push({ page: pageNum, title: chapTitle, blocks: blocks });
    }

    if (!bookTitle) bookTitle = baseNameNoExt(fileObj.name) || T("未命名電子書", "Untitled Book");
    return {
      name: fileObj.name,
      kind: "epub",
      title: bookTitle,
      parts: parts,
      pictures: pictures,
      missing: missing
    };
  }

  function parseSubTimestamp(ts) {
    const m = /^(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{1,3})$/.exec(String(ts || "").trim());
    if (!m) return null;
    const hh = m[1] ? parseInt(m[1], 10) : 0;
    const mm = parseInt(m[2], 10);
    const ss = parseInt(m[3], 10);
    const ms = parseInt(m[4].padEnd(3, "0"), 10);
    return hh * 3600 + mm * 60 + ss + ms / 1000;
  }

  function fmtSubTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const hh = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    const pad = function (n) { return n < 10 ? "0" + n : String(n); };
    return pad(hh) + ":" + pad(mm) + ":" + pad(ss);
  }

  function cleanSubText(raw) {
    let speaker = "";
    const vm = /<v\s+([^>]+)>/i.exec(raw);
    if (vm) speaker = vm[1].trim();
    const cleaned = raw
      .replace(/<\d{2}:\d{2}:\d{2}\.\d{3}>/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return { speaker: speaker, text: decodeEntities(cleaned) };
  }

  function readSubtitles(fileObj, kind, missing) {
    const nextId = createIdGen();
    const raw = decodeTextBytes(fileObj.bytes, missing).replace(/\r\n?/g, "\n");
    const chunks = raw.split(/\n[ \t]*\n+/);
    const cues = [];

    for (let i = 0; i < chunks.length; i += 1) {
      const lines = chunks[i].split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      if (lines.length === 0) continue;
      if (kind === "vtt" && (/^WEBVTT/i.test(lines[0]) || /^NOTE\b/i.test(lines[0]) || /^STYLE\b/i.test(lines[0]) || /^REGION\b/i.test(lines[0]))) {
        continue;
      }
      let timeIdx = -1;
      for (let j = 0; j < Math.min(lines.length, 2); j += 1) {
        if (lines[j].indexOf("-->") >= 0) { timeIdx = j; break; }
      }
      if (timeIdx < 0) continue;
      const parts = lines[timeIdx].split("-->");
      if (parts.length < 2) continue;
      const start = parseSubTimestamp(parts[0].trim());
      const end = parseSubTimestamp(parts[1].trim().split(/\s+/)[0]);
      if (start === null || end === null) continue;
      const bodyRaw = lines.slice(timeIdx + 1).join(" ");
      const info = cleanSubText(bodyRaw);
      if (!info.text) continue;
      cues.push({ start: start, end: end, speaker: info.speaker, text: info.text });
    }

    const blocks = [];
    let group = null;

    function flushGroup() {
      if (!group) return;
      const stamp = "[" + fmtSubTime(group.start) + " - " + fmtSubTime(group.end) + "] ";
      const prefix = group.speaker ? group.speaker + ": " : "";
      blocks.push(makeBlock(nextId, "p", {
        r: [makeRun(stamp, { m: true }), makeRun(prefix + group.texts.join(" "))]
      }));
      group = null;
    }

    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      if (!group) {
        group = { start: cue.start, end: cue.end, speaker: cue.speaker, texts: [cue.text], charLen: cue.text.length };
        continue;
      }
      const gap = cue.start - group.end;
      const prevText = group.texts[group.texts.length - 1];
      const endedSentence = /[.!?。！？]$/.test(prevText);
      const speakerChanged = cue.speaker !== group.speaker || /^[-–—]\s/.test(cue.text);
      const shouldSplit = speakerChanged || gap > 2.0 || (endedSentence && gap > 1.0) || (cue.end - group.start) > 30 || group.charLen > 280;
      if (shouldSplit) {
        flushGroup();
        group = { start: cue.start, end: cue.end, speaker: cue.speaker, texts: [cue.text], charLen: cue.text.length };
      } else {
        group.end = Math.max(group.end, cue.end);
        group.texts.push(cue.text);
        group.charLen += cue.text.length + 1;
      }
    }
    flushGroup();

    const title = baseNameNoExt(fileObj.name) || T("未命名字幕", "Untitled Subtitles");
    return {
      name: fileObj.name,
      kind: kind,
      title: title,
      parts: [{ page: 1, title: title, blocks: blocks }],
      pictures: [],
      missing: missing
    };
  }

  function detectCsvDelimiter(text, name) {
    if (fileExt(name) === "tsv") return "\t";
    const sample = text.split(/\r?\n/).slice(0, 5).filter(Boolean);
    if (sample.length === 0) return ",";
    let commas = 0;
    let tabs = 0;
    let semis = 0;
    for (let i = 0; i < sample.length; i += 1) {
      let inQ = false;
      for (let j = 0; j < sample[i].length; j += 1) {
        const ch = sample[i][j];
        if (ch === "\"") inQ = !inQ;
        else if (!inQ) {
          if (ch === ",") commas += 1;
          else if (ch === "\t") tabs += 1;
          else if (ch === ";") semis += 1;
        }
      }
    }
    if (tabs > commas && tabs >= sample.length) return "\t";
    if (semis > commas && commas === 0 && semis >= sample.length) return ";";
    return ",";
  }

  function readCsv(fileObj, missing) {
    const nextId = createIdGen();
    const raw = decodeTextBytes(fileObj.bytes, missing);
    const delim = detectCsvDelimiter(raw, fileObj.name);
    const rows = [];
    let totalRows = 0;
    let curRow = [];
    let field = "";
    let inQuotes = false;
    let i = 0;
    const len = raw.length;

    function pushRow() {
      if (curRow.length === 1 && curRow[0] === "" && i >= len) return;
      totalRows += 1;
      if (rows.length < MAX_TABLE_ROWS) {
        rows.push(curRow.slice(0, MAX_TABLE_COLS).map(function (c) { return { s: c, cs: 1, rs: 1 }; }));
      }
      curRow = [];
    }

    while (i < len) {
      const ch = raw[i];
      if (inQuotes) {
        if (ch === "\"") {
          if (raw[i + 1] === "\"") {
            field += "\"";
            i += 2;
          } else {
            inQuotes = false;
            i += 1;
          }
        } else {
          field += ch;
          i += 1;
        }
      } else if (ch === "\"" && field === "") {
        inQuotes = true;
        i += 1;
      } else if (ch === delim) {
        curRow.push(field);
        field = "";
        i += 1;
      } else if (ch === "\r" || ch === "\n") {
        curRow.push(field);
        field = "";
        if (ch === "\r" && raw[i + 1] === "\n") i += 2;
        else i += 1;
        pushRow();
      } else {
        field += ch;
        i += 1;
      }
    }
    if (inQuotes) {
      addMissing(missing, T("CSV 引號未閉合，已盡力解析。", "Unclosed CSV quote; parsed partially."));
    }
    if (field !== "" || curRow.length > 0) {
      curRow.push(field);
      pushRow();
    }

    const blocks = [];
    if (rows.length > 0) {
      let caption = "";
      if (totalRows > MAX_TABLE_ROWS) {
        const rest = totalRows - MAX_TABLE_ROWS;
        caption = T("僅顯示前 200 列，其餘 " + rest + " 列已省略。", "Showing first 200 rows; " + rest + " more rows omitted.");
        addMissing(missing, caption);
      }
      blocks.push(makeBlock(nextId, "table", { rows: rows, head: rows.length > 1 ? 1 : 0, caption: caption }));
      if (caption) blocks.push(makeBlock(nextId, "p", { r: [makeRun(caption)] }));
    }

    const title = baseNameNoExt(fileObj.name) || T("未命名表格", "Untitled Table");
    return {
      name: fileObj.name,
      kind: "csv",
      title: title,
      parts: [{ page: 1, title: title, blocks: blocks }],
      pictures: [],
      missing: missing
    };
  }

  async function normalizeFile(file) {
    if (!file) return { name: "", bytes: new Uint8Array(0), blob: makeBlob(new Uint8Array(0)), size: 0 };
    const name = typeof file.name === "string" ? file.name : "";
    let bytes = null;
    if (file instanceof Uint8Array) {
      bytes = file;
    } else if (file instanceof ArrayBuffer) {
      bytes = new Uint8Array(file);
    } else if (file.bytes instanceof Uint8Array) {
      bytes = file.bytes;
    } else if (typeof file.arrayBuffer === "function") {
      const ab = await file.arrayBuffer();
      bytes = new Uint8Array(ab);
    } else if (typeof file.text === "function") {
      bytes = new TextEncoder().encode(await file.text());
    } else if (typeof file === "string") {
      bytes = new TextEncoder().encode(file);
    } else {
      bytes = new Uint8Array(0);
    }
    const blob = typeof Blob === "function" && file instanceof Blob ? file : makeBlob(bytes, file.type || "");
    const size = typeof file.size === "number" ? file.size : bytes.byteLength;
    return { name: name, bytes: bytes, blob: blob, size: size };
  }

  function detectKind(fileObj) {
    const ext = fileExt(fileObj.name);
    if (ext === "docx") return "docx";
    if (ext === "pptx") return "pptx";
    if (ext === "xlsx") return "xlsx";
    if (ext === "pdf") return "pdf";
    if (ext === "html" || ext === "htm" || ext === "xhtml") return "html";
    if (ext === "md" || ext === "markdown") return "md";
    if (ext === "epub") return "epub";
    if (ext === "srt") return "srt";
    if (ext === "vtt") return "vtt";
    if (ext === "csv" || ext === "tsv") return "csv";
    if (ext === "txt" || ext === "text" || ext === "log") return "txt";

    const b = fileObj.bytes;
    if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2D) return "pdf";
    if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4B && b[2] === 0x03 && b[3] === 0x04) return "zip";

    const headStr = decodeTextBytes(b.subarray(0, Math.min(b.length, 512)), []).trim();
    if (/^WEBVTT\b/i.test(headStr)) return "vtt";
    if (/^\d+\s*\r?\n\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->/.test(headStr)) return "srt";
    if (/^<!DOCTYPE\s+html|^<html\b/i.test(headStr)) return "html";

    let binaryHits = 0;
    const probeLen = Math.min(b.length, 512);
    const looksUtf16 = probeLen >= 4 && ((b[0] === 0xFF && b[1] === 0xFE) || (b[0] === 0xFE && b[1] === 0xFF));
    if (!looksUtf16) {
      for (let i = 0; i < probeLen; i += 1) {
        if (b[i] === 0) binaryHits += 1;
      }
      if (probeLen > 0 && binaryHits / probeLen > 0.1) return "unknown";
    }
    return "txt";
  }

  async function read(file) {
    const missing = [];
    if (isStopped(stopOpt)) {
      addMissing(missing, T("讀取已中止。", "Reading aborted."));
      return { name: file && file.name ? String(file.name) : "", kind: "unknown", title: "", parts: [], pictures: [], missing: missing };
    }
    let fileObj;
    try {
      fileObj = await normalizeFile(file);
    } catch (e) {
      addMissing(missing, T("檔案無法讀取。", "File could not be read."));
      return { name: file && file.name ? String(file.name) : "", kind: "unknown", title: "", parts: [], pictures: [], missing: missing };
    }

    let kind = detectKind(fileObj);
    if (fileObj.bytes.byteLength === 0 && kind !== "pdf" && kind !== "docx" && kind !== "pptx" && kind !== "xlsx" && kind !== "epub") {
      addMissing(missing, T("檔案內容為空。", "File is empty."));
      return { name: fileObj.name, kind: kind, title: baseNameNoExt(fileObj.name), parts: [], pictures: [], missing: missing };
    }

    if (kind === "zip") {
      const arch = await openArchive(fileObj.blob, fileObj.size, missing, stopOpt);
      if (arch) {
        if (arch.has("word/document.xml")) kind = "docx";
        else if (arch.has("ppt/presentation.xml")) kind = "pptx";
        else if (arch.has("xl/workbook.xml")) kind = "xlsx";
        else if (arch.has("META-INF/container.xml")) kind = "epub";
        else kind = "unknown";
      } else {
        kind = "unknown";
      }
    }

    if (kind === "docx") return readDocx(fileObj, missing, stopOpt);
    if (kind === "pptx") return readPptx(fileObj, missing, stopOpt);
    if (kind === "xlsx") return readXlsx(fileObj, missing, stopOpt);
    if (kind === "pdf") return readPdf(fileObj, missing, stopOpt);
    if (kind === "html") return readHtml(fileObj, missing);
    if (kind === "md") return readMarkdown(fileObj, missing);
    if (kind === "txt") return readPlainText(fileObj, missing);
    if (kind === "epub") return readEpub(fileObj, missing, stopOpt);
    if (kind === "srt" || kind === "vtt") return readSubtitles(fileObj, kind, missing);
    if (kind === "csv") return readCsv(fileObj, missing);

    addMissing(missing, T("不支援的檔案格式。", "Unsupported file format."));
    return {
      name: fileObj.name,
      kind: "unknown",
      title: baseNameNoExt(fileObj.name) || T("未命名檔案", "Untitled File"),
      parts: [],
      pictures: [],
      missing: missing
    };
  }

  return { read: read };
}

if (typeof module === "object" && module && module.exports) {
  module.exports = Readers;
  module.exports.Readers = Readers;
}
if (typeof globalThis === "object" && globalThis) {
  globalThis.Readers = Readers;
}
