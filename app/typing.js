// Typing page for AlphaBook: fast block editor with first-class LaTeX.
"use strict";
const Typing = (deps = {}) => {
  const {
    T = (zh, en) => en || zh,
    h,
    icon,
    btn,
    menu,
    row,
    shut,
    say = () => {},
    oops = () => {},
    formula,
    files,
    give,
    pickFiles,
    openNote,
    listNotes,
    extras = () => [],
    figure,
  } = deps;

  const BLOCK_TYPES = new Set(["p", "h1", "h2", "h3", "ul", "ol", "todo", "quote", "note", "code", "math", "table", "img", "hr", "toc"]);
  const TEXT_TYPES = new Set(["p", "h1", "h2", "h3", "ul", "ol", "todo", "quote", "note"]);
  const LIST_TYPES = new Set(["ul", "ol", "todo"]);
  const NOTE_KINDS = new Set(["info", "warn", "key"]);
  const ALIGNS = new Set(["left", "center", "right"]);
  const CODE_LANGS = [
    ["", "Plain"],
    ["c", "C"],
    ["cpp", "C++"],
    ["python", "Python"],
    ["javascript", "JavaScript"],
    ["java", "Java"],
    ["rust", "Rust"],
    ["matlab", "MATLAB"],
    ["verilog", "Verilog"],
    ["sql", "SQL"],
    ["shell", "Shell"],
  ];
  const LANG_ALIAS = {
    "c++": "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", h: "c",
    py: "python", py3: "python",
    js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "javascript",
    rs: "rust", m: "matlab", v: "verilog", sv: "verilog",
    sh: "shell", bash: "shell", zsh: "shell", ps1: "shell",
  };
  const TEX_COMMANDS = [
    "\\frac{}{}", "\\sqrt{}", "\\sqrt[]{}", "\\sum_{}^{}", "\\prod_{}^{}", "\\int_{}^{}", "\\iint", "\\iiint", "\\oint",
    "\\lim_{ \\to }", "\\partial", "\\nabla", "\\infty", "\\pm", "\\mp", "\\times", "\\cdot", "\\div",
    "\\leq", "\\geq", "\\neq", "\\approx", "\\equiv", "\\sim", "\\propto", "\\ll", "\\gg",
    "\\in", "\\notin", "\\subset", "\\subseteq", "\\cup", "\\cap", "\\forall", "\\exists",
    "\\to", "\\Rightarrow", "\\Leftrightarrow", "\\mapsto", "\\perp", "\\parallel",
    "\\alpha", "\\beta", "\\gamma", "\\delta", "\\epsilon", "\\varepsilon", "\\zeta", "\\eta", "\\theta",
    "\\lambda", "\\mu", "\\nu", "\\xi", "\\pi", "\\rho", "\\sigma", "\\tau", "\\phi", "\\varphi", "\\chi", "\\psi", "\\omega",
    "\\Gamma", "\\Delta", "\\Theta", "\\Lambda", "\\Sigma", "\\Phi", "\\Psi", "\\Omega",
    "\\vec{}", "\\hat{}", "\\bar{}", "\\dot{}", "\\ddot{}", "\\overline{}", "\\underline{}",
    "\\text{}", "\\mathrm{}", "\\mathbf{}", "\\mathbb{}", "\\mathcal{}", "\\boldsymbol{}",
    "\\left(  \\right)", "\\left[  \\right]", "\\left\\{  \\right\\}", "\\left|  \\right|",
    "\\begin{pmatrix}  &  \\\\  &  \\end{pmatrix}", "\\begin{bmatrix}  &  \\\\  &  \\end{bmatrix}",
    "\\begin{cases}  &  \\\\  &  \\end{cases}", "\\begin{aligned}  &=  \\\\  &=  \\end{aligned}",
    "\\sin", "\\cos", "\\tan", "\\arcsin", "\\arccos", "\\arctan", "\\log", "\\ln", "\\exp", "\\det", "\\max", "\\min",
    "\\binom{}{}", "\\boxed{}", "\\cancel{}", "\\ce{}", "\\SI{}{}", "\\unit{}", "\\ohm", "\\hbar",
    "\\ket{}", "\\bra{}", "\\braket{}{}", "\\ref{}", "\\eqref{}", "\\cdots", "\\ldots", "\\vdots", "\\ddots",
  ];
  const TEX_ESC = {
    "\\": "\\textbackslash{}",
    "{": "\\{",
    "}": "\\}",
    "$": "\\$",
    "&": "\\&",
    "%": "\\%",
    "#": "\\#",
    "_": "\\_",
    "^": "\\textasciicircum{}",
    "~": "\\textasciitilde{}",
  };
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF]/;
  const WORD_CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g;
  const WORD_LAT_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;
  const MARK_KEYS = ["b", "i", "u", "x", "k", "h", "c", "a", "n"];
  const HL_SWATCHES = ["1", "2", "3", "4"];
  const FG_SWATCHES = ["1", "2", "3", "4"];

  let idSeq = 0;
  const mkId = (seen) => {
    let id;
    do {
      idSeq += 1;
      id = "b" + idSeq.toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, "0");
    } while (seen && seen.has(id));
    return id;
  };

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const clampInt = (v, lo, hi) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return clamp(Math.trunc(n), lo, hi);
  };
  const normLang = (v) => {
    if (typeof v !== "string") return "";
    const k = v.trim().toLowerCase().slice(0, 24);
    if (!k) return "";
    if (LANG_ALIAS[k]) return LANG_ALIAS[k];
    return CODE_LANGS.some(([c]) => c === k) ? k : k.replace(/[^a-z0-9_+-]/g, "");
  };
  const safeUrl = (v) => {
    if (typeof v !== "string") return "";
    const s = v.replace(/[\u0000-\u001F\u007F]/g, "").trim();
    if (!s) return "";
    const low = s.replace(/\s+/g, "").toLowerCase();
    if (/^(javascript|vbscript|data):/.test(low)) return "";
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^(https?|mailto|tel):/i.test(s)) return "";
    return s;
  };
  const safeLabel = (v) => (typeof v === "string" ? v.trim().replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 64) : "");
  const safeToken = (v) => {
    if (typeof v !== "string") return "";
    const s = v.trim().slice(0, 24);
    return /^[A-Za-z0-9#(),.%_-]+$/.test(s) ? s : "";
  };
  const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

  const sameMarks = (a, b) => {
    for (let i = 0; i < MARK_KEYS.length; i++) {
      const k = MARK_KEYS[i];
      if ((a[k] || "") !== (b[k] || "")) return false;
    }
    return true;
  };

  const cleanRun = (raw) => {
    if (typeof raw === "string") return raw ? { s: raw } : null;
    if (!raw || typeof raw !== "object") return null;
    if (typeof raw.m === "string" && raw.m.length) {
      const out = { m: raw.m };
      const hh = safeToken(raw.h); if (hh) out.h = hh;
      const cc = safeToken(raw.c); if (cc) out.c = cc;
      return out;
    }
    const s = typeof raw.s === "string" ? raw.s : "";
    if (!s) return null;
    const out = { s };
    if (raw.b) out.b = true;
    if (raw.i) out.i = true;
    if (raw.u) out.u = true;
    if (raw.x) out.x = true;
    if (raw.k) out.k = true;
    const hh = safeToken(raw.h); if (hh) out.h = hh;
    const cc = safeToken(raw.c); if (cc) out.c = cc;
    const aa = safeUrl(raw.a); if (aa) out.a = aa;
    if (typeof raw.n === "string" && raw.n.trim()) out.n = raw.n.trim().slice(0, 128);
    return out;
  };

  const mergeRuns = (runs) => {
    const out = [];
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      if (!r) continue;
      if (r.m !== undefined) {
        if (r.m) out.push({ ...r });
        continue;
      }
      if (!r.s) continue;
      const prev = out[out.length - 1];
      if (prev && prev.m === undefined && sameMarks(prev, r)) {
        prev.s += r.s;
      } else {
        out.push({ ...r });
      }
    }
    return out;
  };

  const cleanRuns = (arr) => {
    if (typeof arr === "string") return arr ? [{ s: arr }] : [];
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const r = cleanRun(arr[i]);
      if (r) out.push(r);
    }
    return mergeRuns(out);
  };

  const cleanTable = (raw, id) => {
    const srcRows = Array.isArray(raw.rows) ? raw.rows : [];
    let cols = 0;
    const rows = [];
    for (let r = 0; r < srcRows.length; r++) {
      const sr = srcRows[r];
      if (!Array.isArray(sr)) continue;
      const rowCells = [];
      for (let c = 0; c < sr.length; c++) {
        const cell = sr[c];
        if (cell && typeof cell === "object" && !Array.isArray(cell) && Array.isArray(cell.r)) {
          rowCells.push(cleanRuns(cell.r));
        } else {
          rowCells.push(cleanRuns(cell));
        }
      }
      if (rowCells.length > cols) cols = rowCells.length;
      rows.push(rowCells);
    }
    if (!rows.length) rows.push([[]]);
    if (cols < 1) cols = 1;
    for (let r = 0; r < rows.length; r++) {
      while (rows[r].length < cols) rows[r].push([]);
    }
    const widths = [];
    const srcW = Array.isArray(raw.widths) ? raw.widths : [];
    const defW = Math.round((100 / cols) * 10) / 10;
    for (let c = 0; c < cols; c++) {
      const w = Number(srcW[c]);
      widths.push(Number.isFinite(w) && w > 0 ? clamp(Math.round(w * 10) / 10, 5, 100) : defW);
    }
    const align = [];
    const srcA = Array.isArray(raw.align) ? raw.align : [];
    for (let c = 0; c < cols; c++) {
      align.push(ALIGNS.has(srcA[c]) ? srcA[c] : "left");
    }
    return { id, t: "table", rows, head: raw.head === undefined ? true : !!raw.head, widths, align };
  };

  const cleanBlock = (raw, seen) => {
    if (!raw || typeof raw !== "object") return null;
    let id = typeof raw.id === "string" && raw.id.trim() && raw.id.length <= 128 ? raw.id.trim() : "";
    if (!id || seen.has(id)) id = mkId(seen);
    seen.add(id);
    const t = BLOCK_TYPES.has(raw.t) ? raw.t : "p";
    if (TEXT_TYPES.has(t)) {
      const r = Array.isArray(raw.r) ? cleanRuns(raw.r) : typeof raw.text === "string" ? cleanRuns(raw.text) : [];
      const b = { id, t, r };
      if (LIST_TYPES.has(t)) b.in = clampInt(raw.in, 0, 5);
      if (t === "todo") b.done = !!raw.done;
      if (t === "note") b.kind = NOTE_KINDS.has(raw.kind) ? raw.kind : "info";
      return b;
    }
    if (t === "code") {
      const b = { id, t: "code", lang: normLang(raw.lang), text: typeof raw.text === "string" ? raw.text : "" };
      if (raw.nums) b.nums = true;
      return b;
    }
    if (t === "math") {
      return { id, t: "math", tex: typeof raw.tex === "string" ? raw.tex : "", label: safeLabel(raw.label) };
    }
    if (t === "table") return cleanTable(raw, id);
    if (t === "img") {
      const wNum = Number(raw.w);
      const w = Number.isFinite(wNum) && wNum > 0 ? clamp(Math.round(wNum), 10, 2000) : 100;
      return {
        id,
        t: "img",
        f: typeof raw.f === "string" ? raw.f.trim() : "",
        w,
        alt: typeof raw.alt === "string" ? raw.alt : "",
        caption: typeof raw.caption === "string" ? raw.caption : "",
        ...(raw.pk && typeof raw.pk.p === "string" && raw.pk.d ? { pk: raw.pk } : {}),
      };
    }
    return { id, t };
  };

  const clean = (anything) => {
    const seen = new Set();
    const blocks = [];
    const src = anything && typeof anything === "object" && Array.isArray(anything.blocks) ? anything.blocks : null;
    if (src) {
      for (let i = 0; i < src.length; i++) {
        const b = cleanBlock(src[i], seen);
        if (b) blocks.push(b);
      }
    }
    if (!blocks.length) blocks.push({ id: mkId(seen), t: "p", r: [] });
    return { v: 1, blocks };
  };

  const cloneRun = (r) => ({ ...r });
  const cloneRuns = (rs) => rs.map(cloneRun);
  const cloneBlock = (b) => {
    if (TEXT_TYPES.has(b.t)) return { ...b, r: cloneRuns(b.r) };
    if (b.t === "table") return { ...b, rows: b.rows.map((row0) => row0.map(cloneRuns)), widths: b.widths.slice(), align: b.align.slice() };
    return { ...b };
  };
  const cloneDoc = (d) => ({ v: 1, blocks: d.blocks.map(cloneBlock) });

  const runsPlain = (rs) => {
    let s = "";
    for (let i = 0; i < rs.length; i++) s += rs[i].m !== undefined ? rs[i].m : rs[i].s;
    return s;
  };
  const blockPlain = (b) => {
    if (TEXT_TYPES.has(b.t)) return runsPlain(b.r);
    if (b.t === "code") return b.text;
    if (b.t === "math") return b.tex;
    if (b.t === "table") return b.rows.map((rw) => rw.map(runsPlain).join("\t")).join("\n");
    if (b.t === "img") return b.caption || b.alt || "";
    return "";
  };
  const plain = (doc) => {
    const d = clean(doc);
    const out = [];
    for (let i = 0; i < d.blocks.length; i++) {
      const s = blockPlain(d.blocks[i]);
      if (s) out.push(s);
    }
    return out.join("\n");
  };

  const countText = (s) => {
    if (!s) return { w: 0, c: 0 };
    const c = s.replace(/\r?\n/g, "").length;
    const cjk = s.match(WORD_CJK_RE);
    const lat = s.match(WORD_LAT_RE);
    return { w: (cjk ? cjk.length : 0) + (lat ? lat.length : 0), c };
  };
  const countBlock = (b) => countText(blockPlain(b));

  const runsLen = (rs) => {
    let n = 0;
    for (let i = 0; i < rs.length; i++) n += rs[i].m !== undefined ? 1 : rs[i].s.length;
    return n;
  };
  const sliceRuns = (rs, a, b) => {
    const out = [];
    let pos = 0;
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const len = r.m !== undefined ? 1 : r.s.length;
      const s0 = Math.max(pos, a);
      const e0 = Math.min(pos + len, b);
      if (e0 > s0) {
        if (r.m !== undefined) out.push({ ...r });
        else out.push({ ...r, s: r.s.slice(s0 - pos, e0 - pos) });
      }
      pos += len;
    }
    return mergeRuns(out);
  };
  const replaceRunsRange = (rs, a, b, ins) => mergeRuns([...sliceRuns(rs, 0, a), ...ins, ...sliceRuns(rs, b, runsLen(rs))]);
  const getActiveMarks = (rs, a, b) => {
    const slice = a < b ? sliceRuns(rs, a, b).filter((r) => r.m === undefined) : sliceRuns(rs, Math.max(0, a - 1), a).filter((r) => r.m === undefined);
    const res = {};
    if (!slice.length) return res;
    for (let i = 0; i < MARK_KEYS.length; i++) {
      const k = MARK_KEYS[i];
      const v = slice[0][k];
      if (v && slice.every((r) => r[k] === v)) res[k] = v;
    }
    return res;
  };
  const applyMark = (rs, a, b, key, val) => {
    if (a >= b) return rs;
    const mid = sliceRuns(rs, a, b);
    const textMid = mid.filter((r) => r.m === undefined);
    const remove = val === null || val === false || (val === true && textMid.length > 0 && textMid.every((r) => r[key] === true));
    const next = mid.map((r) => {
      if (r.m !== undefined && key !== "h" && key !== "c") return r;
      const nr = { ...r };
      if (remove || !val) delete nr[key];
      else nr[key] = val;
      return nr;
    });
    return replaceRunsRange(rs, a, b, next);
  };

  const parseInline = (src, baseMarks = {}) => {
    const out = [];
    let buf = "";
    const flush = () => {
      if (buf) {
        out.push({ ...baseMarks, s: buf });
        buf = "";
      }
    };
    const n = src.length;
    let i = 0;
    while (i < n) {
      const ch = src[i];
      if (ch === "\\" && i + 1 < n) {
        const refM = /^\\(eq)?ref\{([A-Za-z0-9_.:-]+)\}/.exec(src.slice(i));
        if (refM) {
          buf += refM[0];
          i += refM[0].length;
          continue;
        }
        const nxt = src[i + 1];
        if ("\\*_`$[]~=|".includes(nxt)) {
          buf += nxt;
          i += 2;
          continue;
        }
      }
      if (ch === "`") {
        let ticks = 1;
        while (i + ticks < n && src[i + ticks] === "`") ticks++;
        const delim = "`".repeat(ticks);
        const end = src.indexOf(delim, i + ticks);
        if (end > i + ticks) {
          flush();
          let inner = src.slice(i + ticks, end);
          if (ticks > 1 && inner.startsWith(" ") && inner.endsWith(" ") && inner.trim()) inner = inner.slice(1, -1);
          out.push({ ...baseMarks, s: inner, k: true });
          i = end + ticks;
          continue;
        }
      }
      if (ch === "$" && src[i + 1] !== "$") {
        let j = i + 1;
        let found = -1;
        while (j < n) {
          if (src[j] === "\\" && j + 1 < n) { j += 2; continue; }
          if (src[j] === "$") { found = j; break; }
          j++;
        }
        if (found > i + 1) {
          const inner = src.slice(i + 1, found);
          const okEdge = inner.length === 1 ? inner !== " " : (!inner.startsWith(" ") && !inner.endsWith(" "));
          if (okEdge && !inner.includes("\n")) {
            flush();
            out.push({ m: inner });
            i = found + 1;
            continue;
          }
        }
      }
      if (ch === "[" && src[i + 1] === "[") {
        const end = src.indexOf("]]", i + 2);
        if (end > i + 2) {
          const body = src.slice(i + 2, end).trim();
          if (body && !body.includes("\n")) {
            flush();
            const bar = body.indexOf("|");
            const nid = bar >= 0 ? body.slice(0, bar).trim() : body;
            const title = bar >= 0 ? body.slice(bar + 1).trim() || nid : body;
            out.push({ ...baseMarks, s: title, n: nid });
            i = end + 2;
            continue;
          }
        }
      }
      if (ch === "[") {
        let depth = 1, j = i + 1;
        while (j < n && depth > 0) {
          if (src[j] === "\\" && j + 1 < n) { j += 2; continue; }
          if (src[j] === "[") depth++;
          else if (src[j] === "]") depth--;
          j++;
        }
        if (depth === 0 && src[j] === "(") {
          let pDepth = 1, k = j + 1;
          while (k < n && pDepth > 0) {
            if (src[k] === "\\" && k + 1 < n) { k += 2; continue; }
            if (src[k] === "(") pDepth++;
            else if (src[k] === ")") pDepth--;
            k++;
          }
          if (pDepth === 0) {
            const label = src.slice(i + 1, j - 1);
            const rawUrl = src.slice(j + 1, k - 1).trim().replace(/^<(.*)>$/, "$1");
            const url = safeUrl(rawUrl);
            flush();
            const nextMarks = url ? { ...baseMarks, a: url } : { ...baseMarks };
            out.push(...parseInline(label, nextMarks));
            i = k;
            continue;
          }
        }
      }
      if (src.startsWith("<u>", i)) {
        const end = src.indexOf("</u>", i + 3);
        if (end > i + 3) {
          flush();
          out.push(...parseInline(src.slice(i + 3, end), { ...baseMarks, u: true }));
          i = end + 4;
          continue;
        }
      }
      if (src.startsWith("***", i)) {
        const end = src.indexOf("***", i + 3);
        if (end > i + 3) {
          flush();
          out.push(...parseInline(src.slice(i + 3, end), { ...baseMarks, b: true, i: true }));
          i = end + 3;
          continue;
        }
      }
      if (src.startsWith("**", i) || src.startsWith("__", i)) {
        const d = src.slice(i, i + 2);
        const end = src.indexOf(d, i + 2);
        if (end > i + 2 && (d === "**" || (!/[A-Za-z0-9]/.test(src[i - 1] || "") && !/[A-Za-z0-9]/.test(src[end + 2] || "")))) {
          flush();
          out.push(...parseInline(src.slice(i + 2, end), { ...baseMarks, b: true }));
          i = end + 2;
          continue;
        }
      }
      if (src.startsWith("~~", i)) {
        const end = src.indexOf("~~", i + 2);
        if (end > i + 2) {
          flush();
          out.push(...parseInline(src.slice(i + 2, end), { ...baseMarks, x: true }));
          i = end + 2;
          continue;
        }
      }
      if (src.startsWith("==", i)) {
        const end = src.indexOf("==", i + 2);
        if (end > i + 2) {
          flush();
          out.push(...parseInline(src.slice(i + 2, end), { ...baseMarks, h: "1" }));
          i = end + 2;
          continue;
        }
      }
      if ((ch === "*" || ch === "_") && src[i + 1] !== ch && src[i + 1] !== " ") {
        const prevWord = ch === "_" && /[A-Za-z0-9]/.test(src[i - 1] || "");
        if (!prevWord) {
          let j = i + 1;
          let found = -1;
          while (j < n) {
            if (src[j] === "\\" && j + 1 < n) { j += 2; continue; }
            if (src[j] === ch && src[j - 1] !== " " && src[j + 1] !== ch) {
              if (ch === "_" && /[A-Za-z0-9]/.test(src[j + 1] || "")) { j++; continue; }
              found = j;
              break;
            }
            j++;
          }
          if (found > i + 1) {
            flush();
            out.push(...parseInline(src.slice(i + 1, found), { ...baseMarks, i: true }));
            i = found + 1;
            continue;
          }
        }
      }
      buf += ch;
      i++;
    }
    flush();
    return mergeRuns(out);
  };

  const splitMdTableRow = (line) => {
    let s = line.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
    const cells = [];
    let cur = "";
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; continue; }
      if (s[i] === "|") { cells.push(cur.trim()); cur = ""; continue; }
      cur += s[i];
    }
    cells.push(cur.trim());
    return cells;
  };
  const isTableSep = (line) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
  const parseTableAlign = (line) => splitMdTableRow(line).map((cell) => {
    const c = cell.trim();
    const l = c.startsWith(":");
    const r = c.endsWith(":");
    return l && r ? "center" : r ? "right" : "left";
  });

  const fromMarkdown = (text) => {
    if (typeof text !== "string" || !text.trim()) return clean(null);
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const blocks = [];
    const seen = new Set();
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      const fence = /^(\s*)(`{3,}|~{3,})([^\n]*)$/.exec(line);
      if (fence) {
        const mark = fence[2][0];
        const len = fence[2].length;
        const lang = normLang(fence[3].trim().split(/\s+/)[0] || "");
        const body = [];
        i++;
        while (i < lines.length) {
          const closeRe = new RegExp("^\\s*" + mark + "{" + len + ",}\\s*$");
          if (closeRe.test(lines[i])) { i++; break; }
          body.push(lines[i]);
          i++;
        }
        blocks.push({ id: mkId(seen), t: "code", lang, text: body.join("\n") });
        continue;
      }

      const mathSingle = /^\s*\$\$(.+)\$\$\s*(?:\{#([A-Za-z0-9_.:-]+)\})?\s*$/.exec(line);
      if (mathSingle && mathSingle[1].trim()) {
        let tex = mathSingle[1].trim();
        let label = safeLabel(mathSingle[2] || "");
        const lm = /\\label\{([A-Za-z0-9_.:-]+)\}/.exec(tex);
        if (lm) { label = label || safeLabel(lm[1]); tex = tex.replace(lm[0], "").trim(); }
        blocks.push({ id: mkId(seen), t: "math", tex, label });
        i++;
        continue;
      }

      if (/^\s*\$\$\s*$/.test(line)) {
        const body = [];
        i++;
        while (i < lines.length && !/^\s*\$\$\s*$/.test(lines[i])) {
          body.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        let tex = body.join("\n").trim();
        let label = "";
        const lm = /\\label\{([A-Za-z0-9_.:-]+)\}/.exec(tex);
        if (lm) { label = safeLabel(lm[1]); tex = tex.replace(lm[0], "").trim(); }
        blocks.push({ id: mkId(seen), t: "math", tex, label });
        continue;
      }

      if (/^\s*(\[TOC\]|\[\[_TOC_\]\])\s*$/i.test(line)) {
        blocks.push({ id: mkId(seen), t: "toc" });
        i++;
        continue;
      }

      if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(line)) {
        blocks.push({ id: mkId(seen), t: "hr" });
        i++;
        continue;
      }

      const hd = /^(#{1,6})\s+(.*)$/.exec(line);
      if (hd) {
        const lvl = Math.min(3, hd[1].length);
        blocks.push({ id: mkId(seen), t: "h" + lvl, r: parseInline(hd[2].replace(/\s+#+\s*$/, "")) });
        i++;
        continue;
      }

      const imgM = /^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/.exec(line);
      if (imgM) {
        blocks.push({ id: mkId(seen), t: "img", f: imgM[2], w: 100, alt: imgM[1], caption: imgM[3] || "" });
        i++;
        continue;
      }

      if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const headCells = splitMdTableRow(line);
        const align = parseTableAlign(lines[i + 1]);
        const rawRows = [headCells];
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
          rawRows.push(splitMdTableRow(lines[i]));
          i++;
        }
        const cols = Math.max(headCells.length, align.length, ...rawRows.map((r) => r.length));
        const rows = rawRows.map((r) => {
          const out = [];
          for (let c = 0; c < cols; c++) out.push(parseInline(r[c] || ""));
          return out;
        });
        while (align.length < cols) align.push("left");
        const widths = Array.from({ length: cols }, () => Math.round((100 / cols) * 10) / 10);
        blocks.push({ id: mkId(seen), t: "table", rows, head: true, widths, align: align.slice(0, cols) });
        continue;
      }

      const callout = /^>\s*\[!(INFO|WARN|WARNING|KEY|IMPORTANT|NOTE)\]\s*(.*)$/i.exec(line);
      if (callout) {
        const tag = callout[1].toUpperCase();
        const kind = (tag === "WARN" || tag === "WARNING") ? "warn" : (tag === "KEY" || tag === "IMPORTANT") ? "key" : "info";
        const parts = [];
        if (callout[2].trim()) parts.push(callout[2].trim());
        i++;
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          parts.push(lines[i].replace(/^>\s?/, ""));
          i++;
        }
        blocks.push({ id: mkId(seen), t: "note", kind, r: parseInline(parts.join("\n")) });
        continue;
      }

      if (/^>\s?/.test(line)) {
        const parts = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          parts.push(lines[i].replace(/^>\s?/, ""));
          i++;
        }
        blocks.push({ id: mkId(seen), t: "quote", r: parseInline(parts.join("\n")) });
        continue;
      }

      const todoM = /^([ \t]*)[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line);
      if (todoM) {
        const indent = clampInt(Math.floor(todoM[1].replace(/\t/g, "  ").length / 2), 0, 5);
        blocks.push({ id: mkId(seen), t: "todo", in: indent, done: todoM[2].toLowerCase() === "x", r: parseInline(todoM[3]) });
        i++;
        continue;
      }

      const ulM = /^([ \t]*)[-*+]\s+(.*)$/.exec(line);
      if (ulM) {
        const indent = clampInt(Math.floor(ulM[1].replace(/\t/g, "  ").length / 2), 0, 5);
        blocks.push({ id: mkId(seen), t: "ul", in: indent, r: parseInline(ulM[2]) });
        i++;
        continue;
      }

      const olM = /^([ \t]*)\d+[.)]\s+(.*)$/.exec(line);
      if (olM) {
        const indent = clampInt(Math.floor(olM[1].replace(/\t/g, "  ").length / 2), 0, 5);
        blocks.push({ id: mkId(seen), t: "ol", in: indent, r: parseInline(olM[2]) });
        i++;
        continue;
      }

      const para = [line];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6}\s|>|\s*(`{3,}|~{3,})|\s*\$\$|\s*([-*_])\s*\1\s*\1|\s*\[TOC\]|\s*!\[|[ \t]*[-*+]\s+|[ \t]*\d+[.)]\s+)/i.test(lines[i]) &&
        !(lines[i].includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        para.push(lines[i]);
        i++;
      }
      blocks.push({ id: mkId(seen), t: "p", r: parseInline(para.join("\n")) });
    }
    return clean({ v: 1, blocks });
  };

  const runsToMd = (runs, inTable = false) => {
    let out = "";
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      if (r.m !== undefined) {
        out += "$" + r.m + "$";
        continue;
      }
      if (r.n) {
        const s = inTable ? r.s.replace(/\|/g, "\\|") : r.s;
        out += r.n === r.s ? `[[${s}]]` : `[[${r.n}|${s}]]`;
        continue;
      }
      let s = r.s;
      if (inTable) s = s.replace(/\|/g, "\\|").replace(/\n/g, " ");
      if (r.k) {
        const ticks = s.includes("`") ? "``" : "`";
        const pad = ticks.length > 1 && (s.startsWith("`") || s.endsWith("`")) ? " " : "";
        s = ticks + pad + s + pad + ticks;
      } else {
        if (r.b && r.i) s = "***" + s + "***";
        else if (r.b) s = "**" + s + "**";
        else if (r.i) s = "*" + s + "*";
        if (r.x) s = "~~" + s + "~~";
        if (r.h) s = "==" + s + "==";
        if (r.u) s = "<u>" + s + "</u>";
      }
      if (r.a) s = `[${s}](${r.a})`;
      out += s;
    }
    return out;
  };

  const toMarkdown = (doc) => {
    const d = clean(doc);
    const out = [];
    const olCounts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < d.blocks.length; i++) {
      const b = d.blocks[i];
      if (b.t !== "ol") olCounts.fill(0);
      if (b.t === "p") out.push(runsToMd(b.r));
      else if (b.t === "h1") out.push("# " + runsToMd(b.r));
      else if (b.t === "h2") out.push("## " + runsToMd(b.r));
      else if (b.t === "h3") out.push("### " + runsToMd(b.r));
      else if (b.t === "ul") out.push("  ".repeat(b.in) + "- " + runsToMd(b.r));
      else if (b.t === "ol") {
        for (let k = b.in + 1; k < olCounts.length; k++) olCounts[k] = 0;
        olCounts[b.in] += 1;
        out.push("  ".repeat(b.in) + olCounts[b.in] + ". " + runsToMd(b.r));
      } else if (b.t === "todo") {
        out.push("  ".repeat(b.in) + `- [${b.done ? "x" : " "}] ` + runsToMd(b.r));
      } else if (b.t === "quote") {
        out.push(runsToMd(b.r).split("\n").map((l) => "> " + l).join("\n"));
      } else if (b.t === "note") {
        const tag = b.kind === "warn" ? "WARN" : b.kind === "key" ? "KEY" : "INFO";
        const body = runsToMd(b.r).split("\n").map((l) => "> " + l).join("\n");
        out.push(`> [!${tag}]\n${body}`);
      } else if (b.t === "code") {
        const fence = b.text.includes("```") ? "````" : "```";
        out.push(`${fence}${b.lang}\n${b.text}\n${fence}`);
      } else if (b.t === "math") {
        const lbl = b.label ? `\n\\label{${b.label}}` : "";
        out.push(`$$\n${b.tex}${lbl}\n$$`);
      } else if (b.t === "table") {
        const rows = b.rows.map((rw) => "| " + rw.map((cell) => runsToMd(cell, true)).join(" | ") + " |");
        const sep = "| " + b.align.map((a) => (a === "center" ? ":---:" : a === "right" ? "---:" : ":---")).join(" | ") + " |";
        rows.splice(1, 0, sep);
        out.push(rows.join("\n"));
      } else if (b.t === "img") {
        const cap = b.caption ? ` "${b.caption.replace(/"/g, "'")}"` : "";
        out.push(`![${b.alt}](${b.f}${cap})`);
      } else if (b.t === "hr") out.push("---");
      else if (b.t === "toc") out.push("[TOC]");
    }
    return out.join("\n\n");
  };

  const escTexRaw = (s) => String(s ?? "").replace(/[\\{}$&%#_^~]/g, (c) => TEX_ESC[c]);
  const escTexText = (s) => {
    const str = String(s ?? "");
    let out = "", last = 0, m;
    const re = /\\(eq)?ref\{([A-Za-z0-9_.:-]+)\}/g;
    while ((m = re.exec(str))) {
      if (m.index > last) out += escTexRaw(str.slice(last, m.index));
      out += m[0];
      last = m.index + m[0].length;
    }
    if (last < str.length) out += escTexRaw(str.slice(last));
    return out;
  };
  const escTexUrl = (u) => String(u ?? "").replace(/([%#{}])/g, "\\$1");

  const runsToTex = (rs) => {
    let out = "";
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      if (r.m !== undefined) {
        out += "$" + r.m + "$";
        continue;
      }
      let s = escTexText(r.s).replace(/\n/g, " \\\\\n");
      if (r.k) s = `\\texttt{${s}}`;
      if (r.b) s = `\\textbf{${s}}`;
      if (r.i) s = `\\textit{${s}}`;
      if (r.u) s = `\\uline{${s}}`;
      if (r.x) s = `\\sout{${s}}`;
      if (r.h) s = `\\colorbox{black!8}{${s}}`;
      if (r.a) s = `\\href{${escTexUrl(r.a)}}{${s}}`;
      out += s;
    }
    return out;
  };

  const LST_LANG = {
    c: "C", cpp: "C++", python: "Python", java: "Java",
    matlab: "Matlab", verilog: "Verilog", sql: "SQL", shell: "bash",
  };

  const toTex = (doc, title = "") => {
    const d = clean(doc);
    const hasCjk = CJK_RE.test(title) || CJK_RE.test(plain(d));
    const pre = [];
    if (hasCjk) {
      pre.push("\\documentclass[11pt,a4paper]{ctexart}");
    } else {
      pre.push("\\documentclass[11pt,a4paper]{article}");
      pre.push("\\usepackage[utf8]{inputenc}");
      pre.push("\\usepackage[T1]{fontenc}");
    }
    pre.push(
      "\\usepackage{amsmath,amssymb,mathtools}",
      "\\usepackage{graphicx}",
      "\\usepackage{booktabs}",
      "\\usepackage{listings}",
      "\\usepackage{xcolor}",
      "\\usepackage[normalem]{ulem}",
      "\\usepackage[hidelinks]{hyperref}",
      "\\providecommand{\\RR}{\\mathbb{R}}",
      "\\providecommand{\\CC}{\\mathbb{C}}",
      "\\providecommand{\\NN}{\\mathbb{N}}",
      "\\providecommand{\\ZZ}{\\mathbb{Z}}",
      "\\providecommand{\\QQ}{\\mathbb{Q}}",
      "\\providecommand{\\ohm}{\\Omega}",
      "\\providecommand{\\unit}[1]{\\,\\mathrm{#1}}",
      "\\providecommand{\\SI}[2]{#1\\,\\mathrm{#2}}",
      "\\lstset{basicstyle=\\ttfamily\\small,breaklines=true,frame=single,columns=fullflexible}"
    );
    if (title) {
      pre.push(`\\title{${escTexRaw(title)}}`);
      pre.push("\\date{}");
    }
    const body = [];
    if (title) body.push("\\maketitle");

    const stack = [];
    const closeLists = (targetDepth, targetKind) => {
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.depth > targetDepth || (top.depth === targetDepth && targetKind !== null && top.kind !== targetKind)) {
          body.push(`\\end{${top.env}}`);
          stack.pop();
        } else break;
      }
    };

    for (let i = 0; i < d.blocks.length; i++) {
      const b = d.blocks[i];
      if (LIST_TYPES.has(b.t)) {
        const env = b.t === "ol" ? "enumerate" : "itemize";
        closeLists(b.in, b.t);
        while (!stack.length || stack[stack.length - 1].depth < b.in) {
          const nextD = stack.length ? stack[stack.length - 1].depth + 1 : 0;
          body.push(`\\begin{${env}}`);
          stack.push({ env, kind: b.t, depth: nextD });
        }
        const item = b.t === "todo"
          ? `\\item[${b.done ? "$\\boxtimes$" : "$\\square$"}] ${runsToTex(b.r)}`
          : `\\item ${runsToTex(b.r)}`;
        body.push(item);
        continue;
      }
      closeLists(-1, null);

      if (b.t === "p") {
        const s = runsToTex(b.r);
        if (s) body.push(s + "\n");
      } else if (b.t === "h1") body.push(`\\section{${runsToTex(b.r)}}`);
      else if (b.t === "h2") body.push(`\\subsection{${runsToTex(b.r)}}`);
      else if (b.t === "h3") body.push(`\\subsubsection{${runsToTex(b.r)}}`);
      else if (b.t === "quote") body.push(`\\begin{quote}\n${runsToTex(b.r)}\n\\end{quote}`);
      else if (b.t === "note") {
        const lbl = b.kind === "warn" ? T("注意", "Warning") : b.kind === "key" ? T("重點", "Key") : T("提示", "Note");
        body.push(`\\begin{quote}\n\\textbf{${escTexRaw(lbl)}:} ${runsToTex(b.r)}\n\\end{quote}`);
      } else if (b.t === "code") {
        const opts = [];
        if (LST_LANG[b.lang]) opts.push(`language=${LST_LANG[b.lang]}`);
        if (b.nums) opts.push("numbers=left");
        const safeCode = b.text.replace(/\\end\{lstlisting\}/g, "\\end{lstlist\\-ing}");
        body.push(`\\begin{lstlisting}${opts.length ? "[" + opts.join(",") + "]" : ""}\n${safeCode}\n\\end{lstlisting}`);
      } else if (b.t === "math") {
        const tex = b.tex.trim();
        const hasEnv = /^\\begin\{(equation|align|gather|multline)\*?\}/.test(tex);
        if (hasEnv) {
          const lbl = b.label && !tex.includes("\\label{") ? tex.replace(/(\\begin\{[^}]+\})/, `$1\n\\label{${b.label}}`) : tex;
          body.push(lbl);
        } else {
          const lbl = b.label ? `\\label{${b.label}}\n` : "";
          body.push(`\\begin{equation}\n${lbl}${tex}\n\\end{equation}`);
        }
      } else if (b.t === "table") {
        const spec = b.align.map((a) => (a === "center" ? "c" : a === "right" ? "r" : "l")).join("");
        const lines = [`\\begin{table}[htbp]`, `\\centering`, `\\begin{tabular}{${spec}}`, `\\toprule`];
        for (let r = 0; r < b.rows.length; r++) {
          const cells = b.rows[r].map((cell) => {
            const tx = runsToTex(cell);
            return r === 0 && b.head ? `\\textbf{${tx}}` : tx;
          });
          lines.push(cells.join(" & ") + " \\\\");
          if (r === 0 && b.head && b.rows.length > 1) lines.push("\\midrule");
        }
        lines.push("\\bottomrule", "\\end{tabular}", "\\end{table}");
        body.push(lines.join("\n"));
      } else if (b.t === "img") {
        const frac = b.w <= 100 ? (b.w / 100).toFixed(2) : Math.min(1, b.w / 720).toFixed(2);
        const lines = ["\\begin{figure}[htbp]", "\\centering", `\\includegraphics[width=${frac}\\textwidth]{${escTexRaw(b.f)}}`];
        if (b.caption) lines.push(`\\caption{${escTexRaw(b.caption)}}`);
        lines.push("\\end{figure}");
        body.push(lines.join("\n"));
      } else if (b.t === "hr") body.push("\\noindent\\rule{\\linewidth}{0.4pt}");
      else if (b.t === "toc") body.push("\\tableofcontents");
    }
    closeLists(-1, null);

    return `${pre.join("\n")}\n\n\\begin{document}\n${body.join("\n\n")}\n\\end{document}\n`;
  };

  const KW = {
    c: new Set("auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while NULL true false".split(" ")),
    cpp: new Set("alignas alignof auto bool break case catch char class const constexpr continue default delete do double dynamic_cast else enum explicit export extern false final float for friend goto if inline int long mutable namespace new noexcept nullptr operator override private protected public register return short signed sizeof static static_cast struct switch template this throw true try typedef typename union unsigned using virtual void volatile while std".split(" ")),
    python: new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" ")),
    javascript: new Set("async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while with yield".split(" ")),
    java: new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends false final finally float for if implements import instanceof int interface long native new null package private protected public record return sealed short static super switch synchronized this throw throws transient true try void volatile while".split(" ")),
    rust: new Set("as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while".split(" ")),
    matlab: new Set("break case catch classdef continue else elseif end events for function global if methods otherwise parfor persistent properties return switch try while true false Inf NaN pi".split(" ")),
    verilog: new Set("always always_comb always_ff always_latch and assign begin case casex casez default edge else end endcase endfunction endgenerate endmodule endtask enum for function generate genvar if initial inout input int integer localparam logic module negedge not or output parameter posedge reg signed struct task typedef wire".split(" ")),
    sql: new Set("ALL ALTER AND AS ASC AVG BETWEEN BY CASE COUNT CREATE DELETE DESC DISTINCT DROP ELSE END EXISTS FALSE FOREIGN FROM FULL GROUP HAVING IN INDEX INNER INSERT INTO IS JOIN KEY LEFT LIKE LIMIT MAX MIN NOT NULL OFFSET ON OR ORDER OUTER PRIMARY REFERENCES RIGHT SELECT SET SUM TABLE THEN TRUE UNION UPDATE VALUES VIEW WHEN WHERE WITH".split(" ")),
    shell: new Set("case do done elif else esac exit export fi for function if in local readonly return set shift source then trap true false unset until while echo cd".split(" ")),
  };

  const tokenizeCode = (lang, text) => {
    const l = normLang(lang);
    const kws = KW[l];
    if (!kws) return text ? [{ t: "", s: text }] : [];
    const tokens = [];
    const push = (t, s) => {
      if (!s) return;
      const last = tokens[tokens.length - 1];
      if (last && last.t === t) last.s += s;
      else tokens.push({ t, s });
    };
    const n = text.length;
    let i = 0;
    let prevNonWs = "";
    while (i < n) {
      const ch = text[i];
      if (ch === "\n" || ch === " " || ch === "\t" || ch === "\r") {
        push("", ch);
        i++;
        continue;
      }
      if ((l === "c" || l === "cpp" || l === "javascript" || l === "java" || l === "rust" || l === "verilog") && ch === "/" && text[i + 1] === "/") {
        let j = text.indexOf("\n", i + 2);
        if (j < 0) j = n;
        push("com", text.slice(i, j));
        i = j;
        continue;
      }
      if ((l === "c" || l === "cpp" || l === "javascript" || l === "java" || l === "rust" || l === "verilog" || l === "sql") && ch === "/" && text[i + 1] === "*") {
        let j = text.indexOf("*/", i + 2);
        j = j < 0 ? n : j + 2;
        push("com", text.slice(i, j));
        i = j;
        continue;
      }
      if (l === "sql" && ch === "-" && text[i + 1] === "-") {
        let j = text.indexOf("\n", i + 2);
        if (j < 0) j = n;
        push("com", text.slice(i, j));
        i = j;
        continue;
      }
      if ((l === "python" || l === "shell") && ch === "#") {
        let j = text.indexOf("\n", i + 1);
        if (j < 0) j = n;
        push("com", text.slice(i, j));
        i = j;
        continue;
      }
      if (l === "matlab" && ch === "%") {
        if (text[i + 1] === "{") {
          let j = text.indexOf("%}", i + 2);
          j = j < 0 ? n : j + 2;
          push("com", text.slice(i, j));
          i = j;
          continue;
        }
        let j = text.indexOf("\n", i + 1);
        if (j < 0) j = n;
        push("com", text.slice(i, j));
        i = j;
        continue;
      }
      if ((l === "c" || l === "cpp") && ch === "#") {
        const m = /^#\s*[a-zA-Z_]+/.exec(text.slice(i));
        if (m) { push("pre", m[0]); i += m[0].length; prevNonWs = "#"; continue; }
      }
      if ((l === "python" || l === "java") && ch === "@") {
        const m = /^@[A-Za-z_][A-Za-z0-9_.]*/.exec(text.slice(i));
        if (m) { push("pre", m[0]); i += m[0].length; prevNonWs = "@"; continue; }
      }
      if (l === "verilog" && (ch === "`" || ch === "$")) {
        const m = /^[`$][A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
        if (m) { push("pre", m[0]); i += m[0].length; prevNonWs = ch; continue; }
      }
      if (l === "shell" && ch === "$") {
        const m = /^\$(?:\{[^}\n]+\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@#?$!*])/.exec(text.slice(i));
        if (m) { push("pre", m[0]); i += m[0].length; prevNonWs = "$"; continue; }
      }
      if (l === "python" && (text.startsWith("\"\"\"", i) || text.startsWith("'''", i))) {
        const q = text.slice(i, i + 3);
        let j = i + 3;
        while (j < n && !text.startsWith(q, j)) {
          if (text[j] === "\\") j += 2;
          else j++;
        }
        j = j < n ? j + 3 : n;
        push("str", text.slice(i, j));
        i = j;
        prevNonWs = q[0];
        continue;
      }
      if (ch === "\"" || ch === "'" || (l === "javascript" && ch === "`")) {
        if (l === "matlab" && ch === "'" && /[A-Za-z0-9_\])]/.test(prevNonWs)) {
          push("", ch); i++; prevNonWs = ch; continue;
        }
        if (l === "rust" && ch === "'" && /[A-Za-z_]/.test(text[i + 1] || "") && text[i + 2] !== "'") {
          const m = /^'[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
          if (m) { push("pre", m[0]); i += m[0].length; prevNonWs = "'"; continue; }
        }
        let j = i + 1;
        while (j < n) {
          if (text[j] === "\\" && l !== "sql" && l !== "matlab") { j += 2; continue; }
          if (text[j] === ch) {
            if ((l === "sql" || l === "matlab") && text[j + 1] === ch) { j += 2; continue; }
            j++;
            break;
          }
          if (text[j] === "\n" && ch !== "`") break;
          j++;
        }
        push("str", text.slice(i, j));
        i = j;
        prevNonWs = ch;
        continue;
      }
      if (l === "verilog" && /[0-9']/.test(ch)) {
        const vm = /^\d*'[sS]?[bBoOdDhH][0-9a-fA-FxXzZ_?]+/.exec(text.slice(i));
        if (vm) { push("num", vm[0]); i += vm[0].length; prevNonWs = "0"; continue; }
      }
      if (/[0-9]/.test(ch)) {
        const nm = /^(?:0[xXbBoO][0-9a-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[uUlLfF]*)/.exec(text.slice(i));
        if (nm) { push("num", nm[0]); i += nm[0].length; prevNonWs = "0"; continue; }
      }
      if (/[A-Za-z_]/.test(ch)) {
        const wm = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
        const word = wm[0];
        const check = l === "sql" ? word.toUpperCase() : word;
        if (l === "rust" && text[i + word.length] === "!") {
          push("pre", word + "!");
          i += word.length + 1;
          prevNonWs = "!";
          continue;
        }
        if (kws.has(check)) push("kw", word);
        else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && (l === "java" || l === "rust" || l === "cpp")) push("typ", word);
        else push("", word);
        i += word.length;
        prevNonWs = word[word.length - 1];
        continue;
      }
      push("", ch);
      prevNonWs = ch;
      i++;
    }
    return tokens;
  };

  const parseTsv = (text) => {
    const src = String(text ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
    if (!src.includes("\t")) return null;
    const rows = [];
    let row0 = [];
    let cell = "";
    let inQ = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQ) {
        if (ch === "\"" && src[i + 1] === "\"") { cell += "\""; i++; }
        else if (ch === "\"") inQ = false;
        else cell += ch;
      } else {
        if (ch === "\"" && !cell) inQ = true;
        else if (ch === "\t") { row0.push(cell); cell = ""; }
        else if (ch === "\n") { row0.push(cell); rows.push(row0); row0 = []; cell = ""; }
        else cell += ch;
      }
    }
    row0.push(cell);
    rows.push(row0);
    const cols = Math.max(...rows.map((r) => r.length));
    if (cols < 2) return null;
    const normRows = rows.map((r) => {
      const out = [];
      for (let c = 0; c < cols; c++) out.push(r[c] ? [{ s: r[c] }] : []);
      return out;
    });
    const widths = Array.from({ length: cols }, () => Math.round((100 / cols) * 10) / 10);
    const align = Array.from({ length: cols }, () => "left");
    return { id: mkId(), t: "table", rows: normRows, head: rows.length > 1, widths, align };
  };

  const tableToTsv = (b) => b.rows.map((rw) => rw.map((cell) => {
    const s = runsPlain(cell);
    return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, "\"\"")}"` : s;
  }).join("\t")).join("\n");

  const runsToHtml = (rs, mathMap) => {
    let out = "";
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      if (r.m !== undefined) {
        out += `<span class="tp-imath-html">${escHtml(r.m)}</span>`;
        continue;
      }
      let s = escHtml(r.s).replace(/\n/g, "<br>");
      if (mathMap) {
        s = s.replace(/\\(eq)?ref\{([A-Za-z0-9_.:-]+)\}/g, (_, _eq, lbl) => {
          const hit = mathMap.byLabel.get(lbl);
          return `<a class="tp-ref" href="#eq-${escHtml(lbl)}">(${hit ? hit.num : "?"})</a>`;
        });
      }
      if (r.k) s = `<code>${s}</code>`;
      if (r.b) s = `<strong>${s}</strong>`;
      if (r.i) s = `<em>${s}</em>`;
      if (r.u) s = `<u>${s}</u>`;
      if (r.x) s = `<s>${s}</s>`;
      if (r.h) s = `<mark data-h="${escHtml(r.h)}">${s}</mark>`;
      if (r.c) s = `<span data-c="${escHtml(r.c)}">${s}</span>`;
      if (r.a) s = `<a href="${escHtml(r.a)}" rel="noopener noreferrer">${s}</a>`;
      else if (r.n) s = `<span data-n="${escHtml(r.n)}">${s}</span>`;
      out += s;
    }
    return out;
  };

  const tableToHtml = (b, mathMap) => {
    const headRow = b.head && b.rows.length ? b.rows[0] : null;
    const bodyRows = b.head && b.rows.length ? b.rows.slice(1) : b.rows;
    const renderTr = (rw, cellTag) => "<tr>" + rw.map((cell, c) => `<${cellTag} style="text-align:${b.align[c] || "left"}">${runsToHtml(cell, mathMap)}</${cellTag}>`).join("") + "</tr>";
    return `<table>${headRow ? "<thead>" + renderTr(headRow, "th") + "</thead>" : ""}<tbody>${bodyRows.map((rw) => renderTr(rw, "td")).join("")}</tbody></table>`;
  };

  const buildMathMap = (blocks) => {
    const byId = new Map();
    const byLabel = new Map();
    let num = 0;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.t === "math") {
        num += 1;
        byId.set(b.id, num);
        if (b.label) byLabel.set(b.label, { num, id: b.id });
      }
    }
    return { byId, byLabel };
  };

  const toHtmlDocument = (doc, title = "") => {
    const d = clean(doc);
    const mathMap = buildMathMap(d.blocks);
    const parts = [];
    for (let i = 0; i < d.blocks.length; i++) {
      const b = d.blocks[i];
      if (b.t === "p") parts.push(`<p>${runsToHtml(b.r, mathMap)}</p>`);
      else if (b.t === "h1" || b.t === "h2" || b.t === "h3") parts.push(`<${b.t} id="h-${escHtml(b.id)}">${runsToHtml(b.r, mathMap)}</${b.t}>`);
      else if (b.t === "ul" || b.t === "ol") {
        const tag = b.t;
        const items = [];
        while (i < d.blocks.length && d.blocks[i].t === tag) {
          items.push(`<li style="margin-left:${d.blocks[i].in * 1.5}em">${runsToHtml(d.blocks[i].r, mathMap)}</li>`);
          i++;
        }
        i--;
        parts.push(`<${tag}>${items.join("")}</${tag}>`);
      } else if (b.t === "todo") {
        parts.push(`<p style="margin-left:${b.in * 1.5}em">${b.done ? "[x]" : "[ ]"} ${runsToHtml(b.r, mathMap)}</p>`);
      } else if (b.t === "quote") parts.push(`<blockquote>${runsToHtml(b.r, mathMap)}</blockquote>`);
      else if (b.t === "note") parts.push(`<aside class="note note-${b.kind}">${runsToHtml(b.r, mathMap)}</aside>`);
      else if (b.t === "code") {
        const hi = tokenizeCode(b.lang, b.text).map((tk) => (tk.t ? `<span class="tok-${tk.t}">${escHtml(tk.s)}</span>` : escHtml(tk.s))).join("");
        parts.push(`<pre><code>${hi}</code></pre>`);
      } else if (b.t === "math") {
        const num = mathMap.byId.get(b.id) || "";
        const idAttr = b.label ? ` id="eq-${escHtml(b.label)}"` : "";
        parts.push(`<figure class="math"${idAttr}><code>${escHtml(b.tex)}</code><span class="eqnum">(${num})</span></figure>`);
      } else if (b.t === "table") parts.push(tableToHtml(b, mathMap));
      else if (b.t === "img") {
        const cap = b.caption ? `<figcaption>${escHtml(b.caption)}</figcaption>` : "";
        parts.push(`<figure><img src="${escHtml(b.f)}" alt="${escHtml(b.alt)}" style="max-width:${b.w <= 100 ? b.w + "%" : b.w + "px"}">${cap}</figure>`);
      } else if (b.t === "hr") parts.push("<hr>");
      else if (b.t === "toc") {
        const hs = d.blocks.filter((x) => x.t === "h1" || x.t === "h2" || x.t === "h3");
        parts.push(`<nav class="toc"><ul>${hs.map((x) => `<li class="toc-${x.t}"><a href="#h-${escHtml(x.id)}">${escHtml(runsPlain(x.r))}</a></li>`).join("")}</ul></nav>`);
      }
    }
    const safeT = escHtml(title || T("筆記", "Note"));
    return `<!doctype html><html><head><meta charset="utf-8"><title>${safeT}</title><style>:root{--bg:#fff;--ink:#1b1f24;--dim:#606770;--line:#d8dee4;--accent:#1f6feb;--float:#f6f8fa}@media(prefers-color-scheme:dark){:root{--bg:#121519;--ink:#e6edf3;--dim:#8b949e;--line:#30363d;--accent:#58a6ff;--float:#1b2026}}body{margin:0 auto;max-width:720px;padding:32px 24px;font:16px/1.7 system-ui,sans-serif;background:var(--bg);color:var(--ink)}pre{background:var(--float);padding:12px;border:1px solid var(--line);border-radius:6px;overflow:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid var(--line);padding:6px 10px}blockquote,.note{border-left:3px solid var(--accent);margin:12px 0;padding:8px 14px;background:var(--float)}figure{margin:16px 0;break-inside:avoid}tr,.math{break-inside:avoid}@page{size:A4;margin:18mm}</style></head><body><h1>${safeT}</h1>${parts.join("\n")}</body></html>`;
  };

  const dataUrlToBlob = (url) => {
    const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(url);
    if (!m) return null;
    const bin = atob(m[2]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: m[1] });
  };

  const parseHtmlPaste = async (html) => {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const blocks = [];
    const seen = new Set();
    const skipTags = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "META", "LINK", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "SVG"]);

    const collectInline = (node, marks) => {
      const out = [];
      for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
        if (ch.nodeType === 3) {
          const v = ch.nodeValue.replace(/\r/g, "");
          if (v) out.push({ ...marks, s: v });
        } else if (ch.nodeType === 1) {
          const tag = ch.tagName;
          if (skipTags.has(tag)) continue;
          if (tag === "BR") { out.push({ ...marks, s: "\n" }); continue; }
          const next = { ...marks };
          if (tag === "B" || tag === "STRONG") next.b = true;
          if (tag === "I" || tag === "EM") next.i = true;
          if (tag === "U" || tag === "INS") next.u = true;
          if (tag === "S" || tag === "DEL" || tag === "STRIKE") next.x = true;
          if (tag === "CODE" || tag === "KBD" || tag === "TT") next.k = true;
          if (tag === "MARK") next.h = "1";
          if (tag === "A") {
            const href = safeUrl(ch.getAttribute("href") || "");
            if (href) next.a = href;
          }
          const st = (ch.getAttribute("style") || "").toLowerCase();
          if (/font-weight\s*:\s*(bold|[6-9]00)/.test(st)) next.b = true;
          if (/font-style\s*:\s*italic/.test(st)) next.i = true;
          if (/text-decoration[^;]*underline/.test(st)) next.u = true;
          if (/text-decoration[^;]*line-through/.test(st)) next.x = true;
          out.push(...collectInline(ch, next));
        }
      }
      return mergeRuns(out);
    };

    const saveImg = async (el) => {
      const src = el.getAttribute("src") || "";
      const alt = el.getAttribute("alt") || "";
      let key = "";
      if (src.startsWith("data:image/") && files?.put) {
        const blob = dataUrlToBlob(src);
        if (blob) {
          const ext = (blob.type.split("/")[1] || "png").replace(/[^a-z0-9]/gi, "");
          key = `img_${Date.now()}_${Math.floor(Math.random() * 1e5)}.${ext}`;
          await files.put(key, blob);
        }
      } else if (safeUrl(src)) {
        key = safeUrl(src);
      }
      if (key) blocks.push({ id: mkId(seen), t: "img", f: key, w: 100, alt, caption: "" });
    };

    const walk = async (el, listDepth = 0) => {
      for (let ch = el.firstChild; ch; ch = ch.nextSibling) {
        if (ch.nodeType === 3) {
          const txt = ch.nodeValue.trim();
          if (txt) blocks.push({ id: mkId(seen), t: "p", r: [{ s: txt }] });
          continue;
        }
        if (ch.nodeType !== 1) continue;
        const tag = ch.tagName;
        if (skipTags.has(tag)) continue;

        if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4" || tag === "H5" || tag === "H6") {
          const t = tag === "H1" ? "h1" : tag === "H2" ? "h2" : "h3";
          const r = collectInline(ch, {});
          if (r.length) blocks.push({ id: mkId(seen), t, r });
        } else if (tag === "UL" || tag === "OL") {
          const lt = tag === "OL" ? "ol" : "ul";
          for (let li = ch.firstElementChild; li; li = li.nextElementSibling) {
            if (li.tagName !== "LI") continue;
            const inlineHolder = parsed.createElement("span");
            const nested = [];
            for (let k = li.firstChild; k; k = k.nextSibling) {
              if (k.nodeType === 1 && (k.tagName === "UL" || k.tagName === "OL")) nested.push(k);
              else inlineHolder.appendChild(k.cloneNode(true));
            }
            const r = collectInline(inlineHolder, {});
            if (r.length) blocks.push({ id: mkId(seen), t: lt, in: clampInt(listDepth, 0, 5), r });
            for (let m = 0; m < nested.length; m++) {
              const fake = parsed.createElement("div");
              fake.appendChild(nested[m].cloneNode(true));
              await walk(fake, listDepth + 1);
            }
          }
        } else if (tag === "BLOCKQUOTE") {
          const r = collectInline(ch, {});
          if (r.length) blocks.push({ id: mkId(seen), t: "quote", r });
        } else if (tag === "PRE") {
          const codeEl = ch.querySelector("code");
          const cls = (codeEl?.className || ch.className || "");
          const lm = /language-([a-z0-9_+-]+)/i.exec(cls);
          blocks.push({ id: mkId(seen), t: "code", lang: normLang(lm ? lm[1] : ""), text: (codeEl || ch).textContent || "" });
        } else if (tag === "HR") {
          blocks.push({ id: mkId(seen), t: "hr" });
        } else if (tag === "IMG") {
          await saveImg(ch);
        } else if (tag === "TABLE") {
          const trs = [...ch.querySelectorAll("tr")];
          const rows = [];
          const align = [];
          let head = false;
          for (let r = 0; r < trs.length; r++) {
            const cells = [...trs[r].children].filter((x) => x.tagName === "TD" || x.tagName === "TH");
            if (!cells.length) continue;
            if (r === 0 && (trs[r].parentElement?.tagName === "THEAD" || cells.every((x) => x.tagName === "TH"))) head = true;
            const rowRuns = [];
            for (let c = 0; c < cells.length; c++) {
              rowRuns.push(collectInline(cells[c], {}));
              if (r === 0) {
                const ta = (cells[c].style?.textAlign || cells[c].getAttribute("align") || "").toLowerCase();
                align.push(ALIGNS.has(ta) ? ta : "left");
              }
            }
            rows.push(rowRuns);
          }
          if (rows.length) {
            const cols = Math.max(...rows.map((rw) => rw.length));
            for (let r = 0; r < rows.length; r++) while (rows[r].length < cols) rows[r].push([]);
            while (align.length < cols) align.push("left");
            const widths = Array.from({ length: cols }, () => Math.round((100 / cols) * 10) / 10);
            blocks.push({ id: mkId(seen), t: "table", rows, head, widths, align: align.slice(0, cols) });
          }
        } else if (tag === "P" || tag === "FIGCAPTION") {
          const imgs = [...ch.querySelectorAll("img")];
          const r = collectInline(ch, {});
          if (r.length) blocks.push({ id: mkId(seen), t: "p", r });
          for (let k = 0; k < imgs.length; k++) await saveImg(imgs[k]);
        } else if (tag === "FIGURE") {
          const img = ch.querySelector("img");
          const cap = ch.querySelector("figcaption");
          if (img) {
            await saveImg(img);
            if (cap && blocks.length && blocks[blocks.length - 1].t === "img") {
              blocks[blocks.length - 1].caption = cap.textContent.trim();
            }
          } else {
            await walk(ch, listDepth);
          }
        } else {
          const hasBlockChild = [...ch.children].some((x) => /^(P|DIV|H[1-6]|UL|OL|TABLE|PRE|BLOCKQUOTE|HR|SECTION|ARTICLE|MAIN|HEADER|FOOTER|FIGURE|IMG)$/.test(x.tagName));
          if (hasBlockChild) await walk(ch, listDepth);
          else {
            const r = collectInline(ch, {});
            if (r.length) blocks.push({ id: mkId(seen), t: "p", r });
          }
        }
      }
    };

    await walk(parsed.body, 0);
    return blocks;
  };

  const open = (host, initialDoc, changed) => {
    const mk = (tag, attrs = {}, ...kids) => {
      if (typeof h === "function") return h(tag, attrs, ...kids);
      const el = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v === undefined || v === null || v === false) continue;
        if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "class") el.className = v;
        else if (k === "hidden") el.hidden = !!v;
        else if (k === "value" && "value" in el) el.value = v;
        else el.setAttribute(k, v === true ? "" : String(v));
      }
      for (const kid of kids) if (kid !== undefined && kid !== null && kid !== false) el.append(kid);
      return el;
    };

    let doc = clean(initialDoc);
    let closed = false;
    let dirty = false;
    let lastChangedAt = 0;
    let changeTimer = null;
    let composing = false;
    let composingBlockId = null;
    let lastAuto = null;
    let pastePlainNext = false;
    let activeTableCell = null;
    let wideMode = false;
    let activePop = null;
    let popItems = [];
    let popIndex = 0;
    let inlineMathPop = null;
    let linkPop = null;
    let dragState = null;
    let rafOutline = 0;
    let activeHeadingId = "";

    const cleanups = [];
    const on = (target, type, fn, opts) => {
      if (!target) return;
      target.addEventListener(type, fn, opts);
      cleanups.push(() => target.removeEventListener(type, fn, opts));
    };

    const blockEls = new Map();
    const countsById = new Map();
    const imgUrlCache = new Map();
    const svgCache = new Map();
    let totalWords = 0;
    let totalChars = 0;
    let mathMap = buildMathMap(doc.blocks);

    const undoStack = [];
    const redoStack = [];
    let lastUndoAt = 0;
    let lastUndoBlockId = "";
    let lastUndoWordBreak = false;

    const emitChanged = () => {
      if (changeTimer) { clearTimeout(changeTimer); changeTimer = null; }
      if (!dirty) return;
      dirty = false;
      lastChangedAt = Date.now();
      if (typeof changed === "function") changed(cloneDoc(doc));
    };
    const scheduleChanged = () => {
      dirty = true;
      if (changeTimer) return;
      const wait = Math.max(0, 400 - (Date.now() - lastChangedAt));
      if (wait === 0) emitChanged();
      else changeTimer = setTimeout(emitChanged, wait);
    };

    const findIdx = (id) => doc.blocks.findIndex((b) => b.id === id);

    const setSvgCached = async (tex, display) => {
      const key = (display ? "D:" : "I:") + tex;
      if (svgCache.has(key)) return { svg: svgCache.get(key).cloneNode(true), fault: "" };
      if (!formula?.svg) return { svg: null, fault: "" };
      const res = await formula.svg(tex, display);
      if (!res.fault && res.svg) {
        if (svgCache.size > 400) svgCache.delete(svgCache.keys().next().value);
        svgCache.set(key, res.svg.cloneNode(true));
      }
      return res;
    };

    const renderInlineMathEl = (span, tex) => {
      span.dataset.m = tex;
      span.setAttribute("aria-label", T("公式：", "Formula: ") + tex);
      if (!formula?.svg) { span.textContent = tex; return; }
      setSvgCached(tex, false).then((r) => {
        if (!span.isConnected || span.dataset.m !== tex) return;
        if (r.svg && !r.fault) span.replaceChildren(r.svg);
        else span.textContent = tex;
      }).catch(() => {
        if (span.isConnected) span.textContent = tex;
      });
    };

    const jumpToRef = (label) => {
      const hit = mathMap.byLabel.get(label);
      if (!hit) { say(T("找不到公式標籤：", "Formula label not found: ") + label, true); return; }
      const el = blockEls.get(hit.id);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("tp-flash");
      setTimeout(() => el.classList.remove("tp-flash"), 900);
    };

    const renderRunsInto = (container, runs) => {
      const frag = document.createDocumentFragment();
      if (!runs.length) {
        frag.appendChild(mk("br", { class: "tp-br" }));
        container.replaceChildren(frag);
        return;
      }
      for (let i = 0; i < runs.length; i++) {
        const r = runs[i];
        if (r.m !== undefined) {
          const sp = mk("span", { class: "tp-imath", contenteditable: "false", tabindex: "0", role: "button" }, r.m);
          if (r.h) sp.dataset.h = r.h;
          if (r.c) sp.dataset.c = r.c;
          renderInlineMathEl(sp, r.m);
          frag.appendChild(sp);
          continue;
        }
        const buildTextNodes = (txt) => {
          const f = document.createDocumentFragment();
          const re = /\\(eq)?ref\{([A-Za-z0-9_.:-]+)\}/g;
          let last = 0, m;
          const appendLines = (part) => {
            const lines = part.split("\n");
            for (let k = 0; k < lines.length; k++) {
              if (k > 0) f.appendChild(document.createElement("br"));
              if (lines[k]) f.appendChild(document.createTextNode(lines[k]));
            }
          };
          while ((m = re.exec(txt))) {
            if (m.index > last) appendLines(txt.slice(last, m.index));
            const hit = mathMap.byLabel.get(m[2]);
            const refEl = mk("span", {
              class: "tp-ref",
              contenteditable: "false",
              tabindex: "0",
              role: "button",
              "data-ref": m[2],
              "data-raw": m[0],
              "aria-label": T("跳至公式 ", "Jump to equation ") + m[2],
            }, `(${hit ? hit.num : "?"})`);
            f.appendChild(refEl);
            last = m.index + m[0].length;
          }
          if (last < txt.length) appendLines(txt.slice(last));
          return f;
        };

        let node = buildTextNodes(r.s);
        const wrap = (tag, attrs) => {
          const w = mk(tag, attrs);
          w.appendChild(node);
          node = w;
        };
        if (r.k) wrap("code");
        if (r.b) wrap("strong");
        if (r.i) wrap("em");
        if (r.u) wrap("u");
        if (r.x) wrap("s");
        if (r.h) wrap("mark", { "data-h": r.h });
        if (r.c) wrap("span", { "data-c": r.c });
        if (r.a) wrap("a", { href: r.a, "data-a": r.a, rel: "noopener noreferrer" });
        else if (r.n) wrap("span", { class: "tp-nlink", "data-n": r.n, role: "link", tabindex: "0" });
        frag.appendChild(node);
      }
      const lastR = runs[runs.length - 1];
      if (lastR && lastR.m === undefined && lastR.s.endsWith("\n")) frag.appendChild(mk("br", { class: "tp-br" }));
      container.replaceChildren(frag);
    };

    const readRunsFrom = (container) => {
      const out = [];
      const walk = (node, marks) => {
        for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
          if (ch.nodeType === 3) {
            if (ch.nodeValue) out.push({ ...marks, s: ch.nodeValue });
          } else if (ch.nodeType === 1) {
            if (ch.classList.contains("tp-imath")) {
              const m = ch.dataset.m || "";
              if (m) {
                const mr = { m };
                if (ch.dataset.h) mr.h = ch.dataset.h;
                if (ch.dataset.c) mr.c = ch.dataset.c;
                out.push(mr);
              }
              continue;
            }
            if (ch.classList.contains("tp-ref")) {
              const raw = ch.dataset.raw || `\\ref{${ch.dataset.ref || ""}}`;
              out.push({ ...marks, s: raw });
              continue;
            }
            if (ch.tagName === "BR") {
              if (ch.classList.contains("tp-br")) continue;
              let hasAfter = false;
              for (let cur = ch; cur && cur !== container; cur = cur.parentNode) {
                if (cur.nextSibling) { hasAfter = true; break; }
              }
              if (hasAfter) out.push({ ...marks, s: "\n" });
              continue;
            }
            const next = { ...marks };
            const tag = ch.tagName;
            if (tag === "STRONG" || tag === "B") next.b = true;
            if (tag === "EM" || tag === "I") next.i = true;
            if (tag === "U") next.u = true;
            if (tag === "S" || tag === "DEL" || tag === "STRIKE") next.x = true;
            if (tag === "CODE") next.k = true;
            if (ch.dataset.h) next.h = ch.dataset.h;
            else if (tag === "MARK") next.h = "1";
            if (ch.dataset.c) next.c = ch.dataset.c;
            if (tag === "A" && (ch.dataset.a || ch.getAttribute("href"))) {
              const u = safeUrl(ch.dataset.a || ch.getAttribute("href"));
              if (u) next.a = u;
            }
            if (ch.dataset.n) next.n = ch.dataset.n;
            walk(ch, next);
          }
        }
      };
      walk(container, {});
      return mergeRuns(out);
    };

    const nodeLen = (node) => {
      if (node.nodeType === 3) return node.nodeValue.length;
      if (node.nodeType !== 1) return 0;
      if (node.classList.contains("tp-imath")) return 1;
      if (node.classList.contains("tp-ref")) return (node.dataset.raw || "").length;
      if (node.tagName === "BR") return node.classList.contains("tp-br") ? 0 : 1;
      let sum = 0;
      for (let c = node.firstChild; c; c = c.nextSibling) sum += nodeLen(c);
      return sum;
    };

    const pointToOffset = (container, targetNode, targetOffset) => {
      if (targetNode !== container && !container.contains(targetNode)) {
        if (targetNode && targetNode.contains && targetNode.contains(container)) {
          let cur = container;
          while (cur && cur.parentNode !== targetNode) cur = cur.parentNode;
          const idx = cur ? [...targetNode.childNodes].indexOf(cur) : -1;
          return targetOffset > idx ? nodeLen(container) : 0;
        }
        return targetNode && (container.compareDocumentPosition(targetNode) & 4) ? nodeLen(container) : 0;
      }
      let off = 0;
      const walk = (node) => {
        if (node === targetNode) {
          if (node.nodeType === 3) { off += targetOffset; return true; }
          const kids = node.childNodes;
          for (let i = 0; i < Math.min(targetOffset, kids.length); i++) off += nodeLen(kids[i]);
          return true;
        }
        if (node.nodeType === 3) { off += node.nodeValue.length; return false; }
        if (node.nodeType === 1) {
          if (node.classList.contains("tp-imath")) {
            if (node.contains(targetNode)) return true;
            off += 1;
            return false;
          }
          if (node.classList.contains("tp-ref")) {
            if (node.contains(targetNode)) return true;
            off += (node.dataset.raw || "").length;
            return false;
          }
          if (node.tagName === "BR") {
            if (!node.classList.contains("tp-br")) off += 1;
            return false;
          }
          for (let c = node.firstChild; c; c = c.nextSibling) {
            if (walk(c)) return true;
          }
        }
        return false;
      };
      walk(container);
      return off;
    };

    const offsetToPoint = (container, target) => {
      let rem = Math.max(0, target);
      const walk = (node) => {
        for (let c = node.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) {
            const l = c.nodeValue.length;
            if (rem <= l) return { node: c, offset: rem };
            rem -= l;
          } else if (c.nodeType === 1) {
            if (c.classList.contains("tp-imath")) {
              const idx = [...node.childNodes].indexOf(c);
              if (rem === 0) return { node, offset: idx };
              if (rem === 1) return { node, offset: idx + 1 };
              rem -= 1;
            } else if (c.classList.contains("tp-ref")) {
              const l = (c.dataset.raw || "").length;
              const idx = [...node.childNodes].indexOf(c);
              if (rem === 0) return { node, offset: idx };
              if (rem <= l) return { node, offset: idx + 1 };
              rem -= l;
            } else if (c.tagName === "BR") {
              const idx = [...node.childNodes].indexOf(c);
              if (c.classList.contains("tp-br")) return { node, offset: idx };
              if (rem === 0) return { node, offset: idx };
              if (rem === 1) return { node, offset: idx + 1 };
              rem -= 1;
            } else {
              const hit = walk(c);
              if (hit) return hit;
            }
          }
        }
        return null;
      };
      const found = walk(container);
      if (found) return found;
      return { node: container, offset: container.childNodes.length };
    };

    const setCaretIn = (container, startOff, endOff = startOff) => {
      const sel = window.getSelection();
      if (!sel) return;
      const p1 = offsetToPoint(container, startOff);
      const p2 = offsetToPoint(container, endOff);
      const range = document.createRange();
      range.setStart(p1.node, p1.offset);
      range.setEnd(p2.node, p2.offset);
      sel.removeAllRanges();
      sel.addRange(range);
    };

    const getEdForBlock = (id) => blockEls.get(id)?.querySelector(".tp-ed") || null;

    const getSelectionInfo = () => {
      const ae = document.activeElement;
      if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || (ae.tagName === "SELECT" && !ae.classList.contains("tp-bar-sel")))) return null;
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return null;
      const range = sel.getRangeAt(0);
      if (!blocksEl.contains(range.commonAncestorContainer)) return null;
      const startCell = range.startContainer.nodeType === 1
        ? range.startContainer.closest(".tp-cell")
        : range.startContainer.parentElement?.closest(".tp-cell");
      const endCell = range.endContainer.nodeType === 1
        ? range.endContainer.closest(".tp-cell")
        : range.endContainer.parentElement?.closest(".tp-cell");
      if (startCell && startCell === endCell) {
        const blkEl = startCell.closest(".tp-blk");
        return {
          inCell: true,
          cellEl: startCell,
          blockId: blkEl.dataset.id,
          row: Number(startCell.dataset.r),
          col: Number(startCell.dataset.c),
          start: pointToOffset(startCell, range.startContainer, range.startOffset),
          end: pointToOffset(startCell, range.endContainer, range.endOffset),
          collapsed: range.collapsed,
          range,
        };
      }
      const blkOf = (node) => {
        const el = node.nodeType === 1 ? node : node.parentElement;
        return el?.closest(".tp-blk") || null;
      };
      let sBlk = blkOf(range.startContainer);
      let eBlk = blkOf(range.endContainer);
      if (!sBlk && range.startContainer === blocksEl) sBlk = blocksEl.children[Math.min(range.startOffset, blocksEl.children.length - 1)] || null;
      if (!eBlk && range.endContainer === blocksEl) eBlk = blocksEl.children[Math.max(0, Math.min(range.endOffset - 1, blocksEl.children.length - 1))] || null;
      if (!sBlk || !eBlk) return null;
      const sEd = sBlk.querySelector(".tp-ed");
      const eEd = eBlk.querySelector(".tp-ed");
      const start = sEd ? pointToOffset(sEd, range.startContainer, range.startOffset) : 0;
      const end = eEd ? pointToOffset(eEd, range.endContainer, range.endOffset) : 0;
      return {
        inCell: false,
        startId: sBlk.dataset.id,
        endId: eBlk.dataset.id,
        startIdx: findIdx(sBlk.dataset.id),
        endIdx: findIdx(eBlk.dataset.id),
        start,
        end,
        collapsed: range.collapsed,
        range,
      };
    };

    const captureSel = () => {
      const info = getSelectionInfo();
      if (!info) return null;
      if (info.inCell) return { inCell: true, blockId: info.blockId, row: info.row, col: info.col, start: info.start, end: info.end };
      return { inCell: false, startId: info.startId, endId: info.endId, start: info.start, end: info.end };
    };

    const restoreSel = (s) => {
      if (!s) return;
      if (s.inCell) {
        const blkEl = blockEls.get(s.blockId);
        const cell = blkEl?.querySelector(`.tp-cell[data-r="${s.row}"][data-c="${s.col}"]`);
        if (cell) { cell.focus(); setCaretIn(cell, s.start, s.end); }
        return;
      }
      const sEd = getEdForBlock(s.startId);
      const eEd = getEdForBlock(s.endId);
      if (!sEd) return;
      if (s.startId === s.endId || !eEd) {
        blocksEl.focus({ preventScroll: true });
        setCaretIn(sEd, s.start, s.end);
      } else {
        const sel = window.getSelection();
        if (!sel) return;
        const p1 = offsetToPoint(sEd, s.start);
        const p2 = offsetToPoint(eEd, s.end);
        const range = document.createRange();
        range.setStart(p1.node, p1.offset);
        range.setEnd(p2.node, p2.offset);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    };

    const pushUndo = (force = false, blockId = "", wordBreak = false) => {
      const now = Date.now();
      const canCoalesce = !force && undoStack.length > 0 && blockId && blockId === lastUndoBlockId && (now - lastUndoAt) < 800 && !(lastUndoWordBreak && !wordBreak);
      lastUndoAt = now;
      lastUndoBlockId = blockId;
      lastUndoWordBreak = wordBreak;
      if (canCoalesce) return;
      undoStack.push({ blocks: doc.blocks.map(cloneBlock), sel: captureSel() });
      const maxUndo = Math.max(15, Math.min(200, Math.floor(30000 / Math.max(1, doc.blocks.length))));
      while (undoStack.length > maxUndo) undoStack.shift();
      redoStack.length = 0;
    };

    const updateStatusBar = () => {
      footCount.textContent = `${totalWords} ${T("字", "words")} · ${totalChars} ${T("字元", "chars")}`;
    };

    const recalcBlockCount = (b) => {
      const prev = countsById.get(b.id) || { w: 0, c: 0 };
      const next = countBlock(b);
      countsById.set(b.id, next);
      totalWords += next.w - prev.w;
      totalChars += next.c - prev.c;
      updateStatusBar();
    };
    const removeBlockCount = (id) => {
      const prev = countsById.get(id);
      if (!prev) return;
      countsById.delete(id);
      totalWords -= prev.w;
      totalChars -= prev.c;
      updateStatusBar();
    };
    const recalcAllCounts = () => {
      countsById.clear();
      totalWords = 0;
      totalChars = 0;
      for (let i = 0; i < doc.blocks.length; i++) {
        const b = doc.blocks[i];
        const ct = countBlock(b);
        countsById.set(b.id, ct);
        totalWords += ct.w;
        totalChars += ct.c;
      }
      updateStatusBar();
    };

    const refreshPrintTitle = () => {
      const firstH1 = doc.blocks.find((b) => b.t === "h1");
      printTitleEl.textContent = firstH1 ? runsPlain(firstH1.r) : "";
    };

    const refreshOlNumbers = () => {
      const counts = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < doc.blocks.length; i++) {
        const b = doc.blocks[i];
        if (b.t !== "ol") { counts.fill(0); continue; }
        for (let k = b.in + 1; k < counts.length; k++) counts[k] = 0;
        counts[b.in] += 1;
        const el = blockEls.get(b.id)?.querySelector(".tp-ol-num");
        if (el) el.textContent = counts[b.in] + ".";
      }
    };

    const refreshOutline = () => {
      const hs = doc.blocks.filter((b) => b.t === "h1" || b.t === "h2" || b.t === "h3");
      refreshPrintTitle();
      const buildItems = () => hs.map((b) => {
        const txt = runsPlain(b.r).trim() || T("無標題", "Untitled");
        return mk("button", {
          type: "button",
          class: `tp-toc-item tp-toc-${b.t}` + (b.id === activeHeadingId ? " on" : ""),
          "data-hid": b.id,
          "aria-current": b.id === activeHeadingId ? "true" : undefined,
          onclick: () => {
            const el = blockEls.get(b.id);
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "start" });
              const ed = el.querySelector(".tp-ed");
              if (ed) { blocksEl.focus({ preventScroll: true }); setCaretIn(ed, 0); }
            }
          },
        }, txt);
      });
      outlineList.replaceChildren(...buildItems());
      for (let i = 0; i < doc.blocks.length; i++) {
        if (doc.blocks[i].t === "toc") {
          const box = blockEls.get(doc.blocks[i].id)?.querySelector(".tp-toc-body");
          if (box) box.replaceChildren(...buildItems());
        }
      }
    };

    const updateActiveHeading = () => {
      rafOutline = 0;
      const hs = doc.blocks.filter((b) => b.t === "h1" || b.t === "h2" || b.t === "h3");
      if (!hs.length) return;
      const topEdge = mainEl.getBoundingClientRect().top + 80;
      let cur = hs[0].id;
      for (let i = 0; i < hs.length; i++) {
        const el = blockEls.get(hs[i].id);
        if (el && el.getBoundingClientRect().top <= topEdge) cur = hs[i].id;
      }
      if (cur !== activeHeadingId) {
        activeHeadingId = cur;
        outlineList.querySelectorAll(".tp-toc-item").forEach((b) => {
          const isOn = b.dataset.hid === cur;
          b.classList.toggle("on", isOn);
          if (isOn) b.setAttribute("aria-current", "true");
          else b.removeAttribute("aria-current");
        });
      }
    };

    const refreshMathNumbers = () => {
      mathMap = buildMathMap(doc.blocks);
      for (const [id, num] of mathMap.byId.entries()) {
        const el = blockEls.get(id)?.querySelector(".tp-math-num");
        if (el) el.textContent = `(${num})`;
      }
      blocksEl.querySelectorAll(".tp-ref").forEach((refEl) => {
        const hit = mathMap.byLabel.get(refEl.dataset.ref || "");
        refEl.textContent = `(${hit ? hit.num : "?"})`;
      });
    };

    const renderCodeHighlight = (preCode, lang, text) => {
      const toks = tokenizeCode(lang, text);
      const frag = document.createDocumentFragment();
      for (let i = 0; i < toks.length; i++) {
        const tk = toks[i];
        if (!tk.t) frag.appendChild(document.createTextNode(tk.s));
        else frag.appendChild(mk("span", { class: "tok-" + tk.t }, tk.s));
      }
      if (text.endsWith("\n") || !text) frag.appendChild(document.createTextNode(" "));
      preCode.replaceChildren(frag);
    };

    const updateCodeNums = (gutter, text, show) => {
      gutter.hidden = !show;
      if (!show) return;
      const lines = text.split("\n").length;
      const arr = [];
      for (let i = 1; i <= lines; i++) arr.push(String(i));
      gutter.textContent = arr.join("\n");
    };

    const loadImgInto = (imgEl, key) => {
      if (!key) { imgEl.removeAttribute("src"); return; }
      if (/^https?:\/\//i.test(key) || key.startsWith("blob:") || key.startsWith("data:")) {
        imgEl.src = key;
        return;
      }
      if (imgUrlCache.has(key)) { imgEl.src = imgUrlCache.get(key); return; }
      if (!files?.url) return;
      files.url(key).then((u) => {
        if (!u) return;
        imgUrlCache.set(key, u);
        if (imgEl.isConnected) imgEl.src = u;
      }).catch(() => {});
    };

    let io = null;
    const renderMathPreview = async (el, block) => {
      const view = el.querySelector(".tp-math-view");
      if (!view) return;
      const tex = block.tex.trim();
      if (!tex) {
        view.replaceChildren(mk("span", { class: "tp-math-empty" }, T("公式", "Formula")));
        return;
      }
      if (!formula?.svg) {
        view.replaceChildren(mk("code", { class: "tp-math-raw" }, tex));
        return;
      }
      try {
        const r = await setSvgCached(tex, true);
        if (!view.isConnected) return;
        if (r.svg && !r.fault) view.replaceChildren(r.svg);
        else view.replaceChildren(mk("code", { class: "tp-math-raw" }, tex));
      } catch {
        if (view.isConnected) view.replaceChildren(mk("code", { class: "tp-math-raw" }, tex));
      }
    };

    const openMathBlockEditor = (blkEl, block) => {
      if (blkEl.dataset.editing === "1") return;
      blkEl.dataset.editing = "1";
      let reqN = 0;
      const ta = mk("textarea", {
        class: "tp-math-ta",
        rows: Math.min(8, Math.max(2, block.tex.split("\n").length)),
        spellcheck: false,
        autocapitalize: "off",
        autocomplete: "off",
        "aria-label": T("LaTeX 公式原始碼", "LaTeX formula source"),
      });
      ta.value = block.tex;
      const lblIn = mk("input", {
        type: "text",
        class: "tp-math-lbl",
        value: block.label || "",
        "aria-label": T("公式標籤", "Equation label"),
      });
      const liveSee = mk("div", { class: "tp-math-live", "aria-live": "polite" });
      const faultEl = mk("div", { class: "tp-math-fault", role: "status" });

      const updateLive = async () => {
        const id = ++reqN;
        const x = ta.value.trim();
        if (!x) { liveSee.replaceChildren(); faultEl.textContent = ""; return; }
        if (!formula?.svg) { liveSee.textContent = x; return; }
        try {
          const r = await formula.svg(x, true);
          if (id !== reqN || !liveSee.isConnected) return;
          if (r.fault) {
            faultEl.textContent = r.fault === "error" ? T("算式不完整", "Incomplete formula") : r.fault;
            liveSee.classList.add("old");
          } else {
            faultEl.textContent = "";
            liveSee.classList.remove("old");
            if (r.svg) liveSee.replaceChildren(r.svg);
          }
        } catch (err) {
          if (id === reqN) {
            faultEl.textContent = String(err?.message || err);
            liveSee.classList.add("old");
          }
        }
      };

      let onOutside = null;
      const detachOutside = () => {
        if (onOutside) {
          document.removeEventListener("pointerdown", onOutside, true);
          onOutside = null;
        }
        const ci = cleanups.indexOf(detachOutside);
        if (ci >= 0) cleanups.splice(ci, 1);
      };

      const finish = (save = true) => {
        detachOutside();
        if (blkEl.dataset.editing !== "1") return;
        blkEl.dataset.editing = "";
        closePop();
        if (save) {
          const nextTex = ta.value.trim();
          const nextLbl = safeLabel(lblIn.value);
          if (nextTex !== block.tex || nextLbl !== block.label) {
            pushUndo(true);
            block.tex = nextTex;
            block.label = nextLbl;
            recalcBlockCount(block);
            scheduleChanged();
          }
        }
        if (!closed) {
          rebuildSingleBlock(block);
          refreshMathNumbers();
        }
      };

      const padBtn = formula?.open ? mk("button", {
        type: "button",
        class: "tp-sm-btn",
        onclick: async () => {
          const r = await formula.open({ tex: ta.value });
          if (closed || !ta.isConnected) return;
          if (r && typeof r.tex === "string") {
            ta.value = r.tex;
            updateLive();
            ta.focus();
          }
        },
      }, T("面板", "Pad")) : null;

      const doneBtn = mk("button", { type: "button", class: "tp-sm-btn tp-accent-btn", onclick: () => finish(true) }, T("完成", "Done"));

      ta.addEventListener("input", () => {
        ta.rows = Math.min(10, Math.max(2, ta.value.split("\n").length));
        updateLive();
        checkTexPopInInput(ta);
      });
      ta.addEventListener("keydown", (e) => {
        if (activePop && handlePopKey(e)) return;
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(true); return; }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          finish(true);
          focusNextAfter(block.id);
          return;
        }
        const pair = { "{": "}", "(": ")", "[": "]" }[e.key];
        if (pair && !e.ctrlKey && !e.metaKey && ta.selectionStart === ta.selectionEnd) {
          e.preventDefault();
          const a = ta.selectionStart;
          ta.setRangeText(e.key + pair, a, a, "end");
          ta.setSelectionRange(a + 1, a + 1);
          updateLive();
        }
      });

      const bar = mk("div", { class: "tp-math-bar" },
        mk("label", { class: "tp-math-lbw" }, mk("span", {}, "\\label"), lblIn),
        mk("div", { class: "tp-math-acts" }, padBtn, doneBtn)
      );
      const edBox = mk("div", { class: "tp-math-editor" }, bar, ta, liveSee, faultEl);
      const body = blkEl.querySelector(".tp-math-body");
      body.replaceChildren(edBox);
      updateLive();
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);

      onOutside = (e) => {
        if (!blkEl.isConnected || blkEl.dataset.editing !== "1") { detachOutside(); return; }
        if (blkEl.contains(e.target) || popEl.contains(e.target) || e.target.closest(".veil")) return;
        finish(true);
      };
      document.addEventListener("pointerdown", onOutside, true);
      cleanups.push(detachOutside);
    };

    let inlineMathCommit = null;
    const closeInlineMathPop = () => {
      const commit = inlineMathCommit;
      inlineMathCommit = null;
      if (inlineMathPop) { inlineMathPop.remove(); inlineMathPop = null; }
      closePop();
      if (commit && !closed) commit();
    };

    const openInlineMathEditor = (span, container, commitFn) => {
      closeInlineMathPop();
      closeLinkPop();
      let reqN = 0;
      const orig = span.dataset.m || "";
      const inp = mk("input", {
        type: "text",
        class: "tp-im-in",
        value: orig,
        spellcheck: false,
        autocapitalize: "off",
        autocomplete: "off",
        "aria-label": T("行內公式", "Inline formula"),
      });
      const live = mk("div", { class: "tp-im-live", "aria-live": "polite" });
      const fault = mk("div", { class: "tp-math-fault", role: "status" });

      const showLive = async () => {
        const id = ++reqN;
        const x = inp.value.trim();
        if (!x) { live.replaceChildren(); fault.textContent = ""; return; }
        if (!formula?.svg) { live.textContent = x; return; }
        try {
          const r = await formula.svg(x, false);
          if (id !== reqN || !live.isConnected) return;
          if (r.fault) {
            fault.textContent = r.fault === "error" ? T("算式不完整", "Incomplete formula") : r.fault;
            live.classList.add("old");
          } else {
            fault.textContent = "";
            live.classList.remove("old");
            if (r.svg) live.replaceChildren(r.svg);
          }
        } catch (err) {
          if (id === reqN) {
            fault.textContent = String(err?.message || err);
            live.classList.add("old");
          }
        }
      };

      const finish = (apply) => {
        inlineMathCommit = null;
        const val = inp.value.trim();
        closeInlineMathPop();
        if (closed) return;
        if (apply) { if (val !== orig || !orig) commitFn(val); }
        else if (!orig) commitFn("");
      };
      inlineMathCommit = () => {
        const val = inp.value.trim();
        if (val !== orig || !orig) commitFn(val);
      };

      inp.addEventListener("input", () => { showLive(); checkTexPopInInput(inp); });
      inp.addEventListener("keydown", (e) => {
        if (activePop && handlePopKey(e)) return;
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
      });

      const padBtn = formula?.open ? mk("button", {
        type: "button",
        class: "tp-sm-btn",
        onclick: async () => {
          const r = await formula.open({ tex: inp.value });
          if (closed || !inp.isConnected) return;
          if (r && typeof r.tex === "string") { inp.value = r.tex; showLive(); inp.focus(); }
        },
      }, T("面板", "Pad")) : null;

      inlineMathPop = mk("div", { class: "tp-im-pop", role: "dialog", "aria-label": T("編輯行內公式", "Edit inline formula") },
        mk("div", { class: "tp-im-row" }, inp, padBtn, mk("button", { type: "button", class: "tp-sm-btn tp-accent-btn", onclick: () => finish(true) }, T("套用", "Apply"))),
        live,
        fault
      );
      root.appendChild(inlineMathPop);
      const rc = span.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      inlineMathPop.style.left = clamp(rc.left - rr.left, 8, Math.max(8, rr.width - 330)) + "px";
      inlineMathPop.style.top = (rc.bottom - rr.top + 6) + "px";
      showLive();
      inp.focus();
      inp.select();
    };

    const closeLinkPop = () => {
      if (linkPop) { linkPop.remove(); linkPop = null; }
    };

    const openLinkEditor = (anchorRect, curUrl, onApply) => {
      closeLinkPop();
      closeInlineMathPop();
      const inp = mk("input", {
        type: "url",
        class: "tp-link-in",
        value: curUrl || "",
        "aria-label": T("連結網址", "Link URL"),
      });
      const finish = (urlVal) => {
        closeLinkPop();
        onApply(urlVal);
      };
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); finish(safeUrl(inp.value)); }
        else if (e.key === "Escape") { e.preventDefault(); closeLinkPop(); }
      });
      linkPop = mk("div", { class: "tp-link-pop", role: "dialog", "aria-label": T("連結", "Link") },
        inp,
        mk("button", { type: "button", class: "tp-sm-btn tp-accent-btn", onclick: () => finish(safeUrl(inp.value)) }, T("套用", "Apply")),
        curUrl ? mk("button", { type: "button", class: "tp-sm-btn", onclick: () => finish("") }, T("移除", "Remove")) : null
      );
      root.appendChild(linkPop);
      const rr = root.getBoundingClientRect();
      linkPop.style.left = clamp(anchorRect.left - rr.left, 8, Math.max(8, rr.width - 320)) + "px";
      linkPop.style.top = (anchorRect.bottom - rr.top + 6) + "px";
      inp.focus();
      inp.select();
    };

    const openBlockMenu = (handleEl, blockId) => {
      const idx = findIdx(blockId);
      if (idx < 0) return;
      const b = doc.blocks[idx];
      const mkRow = (ic, label, fn) => (typeof row === "function"
        ? row(ic, label, () => { shut?.(); fn(); })
        : mk("button", { type: "button", class: "tp-menu-row", onclick: () => { closeFallbackMenu(); fn(); } }, label));

      const items = [];
      const turnInto = (nt, extra = {}) => {
        pushUndo(true);
        const r = TEXT_TYPES.has(b.t) ? b.r : [{ s: blockPlain(b) }];
        const next = cleanBlock({ id: b.id, t: nt, r, text: blockPlain(b), tex: blockPlain(b), ...extra }, new Set());
        doc.blocks[idx] = next;
        rebuildSingleBlock(next);
        recalcBlockCount(next);
        refreshOutline();
        refreshOlNumbers();
        refreshMathNumbers();
        scheduleChanged();
        focusBlock(next.id, 0);
      };

      const types = [
        ["p", T("段落", "Paragraph")],
        ["h1", T("標題一", "Heading 1")],
        ["h2", T("標題二", "Heading 2")],
        ["h3", T("標題三", "Heading 3")],
        ["ul", T("項目清單", "Bullet list")],
        ["ol", T("編號清單", "Numbered list")],
        ["todo", T("待辦清單", "Checklist")],
        ["quote", T("引言", "Quote")],
        ["note", T("提示框", "Note box")],
        ["code", T("程式碼", "Code block")],
        ["math", T("公式", "Formula")],
      ];
      for (const [tt, lbl] of types) {
        if (tt !== b.t) items.push(mkRow("text", lbl, () => turnInto(tt)));
      }
      if (b.t === "note") {
        items.push(mkRow("info", T("切換樣式", "Switch note kind"), () => {
          pushUndo(true);
          const order = ["info", "warn", "key"];
          b.kind = order[(order.indexOf(b.kind) + 1) % order.length];
          rebuildSingleBlock(b);
          scheduleChanged();
        }));
      }
      if (b.t === "img") {
        items.push(mkRow("image", T("替代文字", "Alt text"), () => {
          const cur = b.alt || "";
          const el = blockEls.get(b.id);
          if (!el) return;
          const capIn = el.querySelector(".tp-img-cap");
          if (capIn) { capIn.focus(); capIn.select(); }
          if (!cur) say(T("請於下方輸入說明文字", "Edit caption below"));
        }));
      }
      items.push(
        mkRow("copy", T("複製區塊", "Duplicate"), () => duplicateBlock(b.id)),
        mkRow("up", T("上移", "Move up"), () => moveBlock(b.id, -1)),
        mkRow("down", T("下移", "Move down"), () => moveBlock(b.id, 1)),
        mkRow("trash", T("刪除", "Delete"), () => deleteBlock(b.id))
      );

      if (typeof menu === "function") {
        menu(handleEl, ...items);
      } else {
        openFallbackMenu(handleEl, items);
      }
    };

    let fallbackMenu = null;
    const closeFallbackMenu = () => { if (fallbackMenu) { fallbackMenu.remove(); fallbackMenu = null; } };
    const openFallbackMenu = (anchor, items) => {
      closeFallbackMenu();
      fallbackMenu = mk("div", { class: "tp-fb-menu", role: "menu" }, ...items);
      root.appendChild(fallbackMenu);
      const rc = anchor.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      fallbackMenu.style.left = clamp(rc.left - rr.left, 8, Math.max(8, rr.width - 200)) + "px";
      fallbackMenu.style.top = (rc.bottom - rr.top + 4) + "px";
    };

    const startBlockDrag = (e, blockId) => {
      if (e.button !== 0) return;
      const handle = e.currentTarget;
      const pid = e.pointerId;
      e.preventDefault();
      const startY = e.clientY;
      let dragging = false;
      let targetIdx = -1;
      const stop = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        dropLine.hidden = true;
        const ci = cleanups.indexOf(stop);
        if (ci >= 0) cleanups.splice(ci, 1);
      };
      const onCancel = (ev) => {
        if (ev && ev.pointerId !== pid) return;
        stop();
      };
      const onMove = (ev) => {
        if (ev.pointerId !== pid) return;
        if (closed) { stop(); return; }
        if (!dragging && Math.abs(ev.clientY - startY) < 6) return;
        dragging = true;
        dropLine.hidden = false;
        const rr = blocksEl.getBoundingClientRect();
        let bestIdx = doc.blocks.length;
        let lineY = rr.bottom;
        const kids = blocksEl.children;
        for (let i = 0; i < kids.length; i++) {
          const r = kids[i].getBoundingClientRect();
          if (ev.clientY < r.top + r.height / 2) {
            bestIdx = i;
            lineY = r.top;
            break;
          }
          lineY = r.bottom;
        }
        targetIdx = bestIdx;
        const rootR = root.getBoundingClientRect();
        dropLine.style.top = (lineY - rootR.top) + "px";
        dropLine.style.left = (rr.left - rootR.left) + "px";
        dropLine.style.width = rr.width + "px";
      };
      const onUp = (ev) => {
        if (ev.pointerId !== pid) return;
        stop();
        if (closed) return;
        if (!dragging) {
          if (handle && handle.isConnected) openBlockMenu(handle, blockId);
          return;
        }
        const fromIdx = findIdx(blockId);
        if (fromIdx < 0 || targetIdx < 0) return;
        let toIdx = targetIdx;
        if (toIdx > fromIdx) toIdx -= 1;
        if (toIdx === fromIdx) return;
        pushUndo(true);
        const [blk] = doc.blocks.splice(fromIdx, 1);
        doc.blocks.splice(toIdx, 0, blk);
        const el = blockEls.get(blockId);
        const refEl = blocksEl.children[toIdx >= blocksEl.children.length ? blocksEl.children.length : (toIdx > fromIdx ? toIdx + 1 : toIdx)] || null;
        if (el) blocksEl.insertBefore(el, refEl);
        refreshOlNumbers();
        refreshOutline();
        refreshMathNumbers();
        scheduleChanged();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      cleanups.push(stop);
    };

    const buildTableDom = (block) => {
      const wrap = mk("div", { class: "tp-tbl-wrap", contenteditable: "false" });
      const getCurCell = () => (activeTableCell && activeTableCell.blockId === block.id ? activeTableCell : { blockId: block.id, r: 0, c: 0 });
      const mutateTable = (fn, nextFocus) => {
        pushUndo(true);
        fn();
        rebuildSingleBlock(block);
        recalcBlockCount(block);
        scheduleChanged();
        if (nextFocus) {
          const el = blockEls.get(block.id)?.querySelector(`.tp-cell[data-r="${nextFocus.r}"][data-c="${nextFocus.c}"]`);
          if (el) { el.focus(); setCaretIn(el, 0); }
        }
      };

      const tb = mk("div", { class: "tp-tbl-bar", role: "toolbar", "aria-label": T("表格操作", "Table tools") },
        mk("button", { type: "button", class: "tp-sm-btn", title: T("新增列", "Add row"), onclick: () => {
          const cur = getCurCell();
          const cols = block.rows[0].length;
          mutateTable(() => block.rows.splice(cur.r + 1, 0, Array.from({ length: cols }, () => [])), { r: cur.r + 1, c: cur.c });
        } }, T("+列", "+Row")),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("新增欄", "Add column"), onclick: () => {
          const cur = getCurCell();
          mutateTable(() => {
            const nc = cur.c + 1;
            block.rows.forEach((rw) => rw.splice(nc, 0, []));
            block.align.splice(nc, 0, "left");
            const w = Math.round((100 / block.rows[0].length) * 10) / 10;
            block.widths = Array.from({ length: block.rows[0].length }, () => w);
          }, { r: cur.r, c: cur.c + 1 });
        } }, T("+欄", "+Col")),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("上移列", "Move row up"), onclick: () => {
          const cur = getCurCell();
          if (cur.r <= 0) return;
          mutateTable(() => { const t = block.rows[cur.r - 1]; block.rows[cur.r - 1] = block.rows[cur.r]; block.rows[cur.r] = t; }, { r: cur.r - 1, c: cur.c });
        } }, "↑R"),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("下移列", "Move row down"), onclick: () => {
          const cur = getCurCell();
          if (cur.r >= block.rows.length - 1) return;
          mutateTable(() => { const t = block.rows[cur.r + 1]; block.rows[cur.r + 1] = block.rows[cur.r]; block.rows[cur.r] = t; }, { r: cur.r + 1, c: cur.c });
        } }, "↓R"),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("左移欄", "Move column left"), onclick: () => {
          const cur = getCurCell();
          if (cur.c <= 0) return;
          mutateTable(() => {
            const c0 = cur.c - 1;
            block.rows.forEach((rw) => { const t = rw[c0]; rw[c0] = rw[cur.c]; rw[cur.c] = t; });
            [block.align[c0], block.align[cur.c]] = [block.align[cur.c], block.align[c0]];
            [block.widths[c0], block.widths[cur.c]] = [block.widths[cur.c], block.widths[c0]];
          }, { r: cur.r, c: cur.c - 1 });
        } }, "←C"),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("右移欄", "Move column right"), onclick: () => {
          const cur = getCurCell();
          if (cur.c >= block.rows[0].length - 1) return;
          mutateTable(() => {
            const c1 = cur.c + 1;
            block.rows.forEach((rw) => { const t = rw[c1]; rw[c1] = rw[cur.c]; rw[cur.c] = t; });
            [block.align[c1], block.align[cur.c]] = [block.align[cur.c], block.align[c1]];
            [block.widths[c1], block.widths[cur.c]] = [block.widths[cur.c], block.widths[c1]];
          }, { r: cur.r, c: cur.c + 1 });
        } }, "→C"),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("刪除列", "Delete row"), onclick: () => {
          const cur = getCurCell();
          if (block.rows.length <= 1) return;
          mutateTable(() => block.rows.splice(cur.r, 1), { r: Math.max(0, cur.r - 1), c: cur.c });
        } }, T("-列", "-Row")),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("刪除欄", "Delete column"), onclick: () => {
          const cur = getCurCell();
          if (block.rows[0].length <= 1) return;
          mutateTable(() => {
            block.rows.forEach((rw) => rw.splice(cur.c, 1));
            block.align.splice(cur.c, 1);
            block.widths.splice(cur.c, 1);
          }, { r: cur.r, c: Math.max(0, cur.c - 1) });
        } }, T("-欄", "-Col")),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("對齊", "Align"), onclick: () => {
          const cur = getCurCell();
          const ord = ["left", "center", "right"];
          mutateTable(() => { block.align[cur.c] = ord[(ord.indexOf(block.align[cur.c]) + 1) % 3]; }, cur);
        } }, T("對齊", "Align")),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("標題列", "Header row"), "aria-pressed": String(block.head), onclick: () => {
          mutateTable(() => { block.head = !block.head; }, getCurCell());
        } }, T("表頭", "Head")),
        mk("button", { type: "button", class: "tp-sm-btn", title: T("複製表格", "Copy table"), onclick: () => {
          const tsv = tableToTsv(block);
          const html = tableToHtml(block, mathMap);
          if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
            navigator.clipboard.write([new ClipboardItem({
              "text/plain": new Blob([tsv], { type: "text/plain" }),
              "text/html": new Blob([html], { type: "text/html" }),
            })]).then(() => say(T("已複製表格", "Table copied"))).catch(() => navigator.clipboard?.writeText(tsv));
          } else {
            navigator.clipboard?.writeText(tsv).then(() => say(T("已複製表格", "Table copied")));
          }
        } }, T("複製", "Copy"))
      );

      const cols = block.rows[0].length;
      const colgroup = mk("colgroup", {}, ...block.widths.map((w) => mk("col", { style: `width:${w}%` })));
      const tableEl = mk("table", { class: "tp-tbl" }, colgroup);

      const makeTr = (rw, rIdx, isHead) => {
        const tag = isHead ? "th" : "td";
        const tr = mk("tr");
        for (let c = 0; c < cols; c++) {
          const cellDiv = mk("div", {
            class: "tp-cell",
            contenteditable: "true",
            "data-r": String(rIdx),
            "data-c": String(c),
            role: "textbox",
            "aria-label": T(`第 ${rIdx + 1} 列第 ${c + 1} 欄`, `Row ${rIdx + 1} column ${c + 1}`),
          });
          renderRunsInto(cellDiv, rw[c]);
          cellDiv.addEventListener("focus", () => { activeTableCell = { blockId: block.id, r: rIdx, c }; });
          cellDiv.addEventListener("input", () => {
            if (composing) return;
            pushUndo(false, block.id + ":" + rIdx + ":" + c, false);
            block.rows[rIdx][c] = readRunsFrom(cellDiv);
            tryInlineShortcutsIn(cellDiv, block.rows[rIdx][c], (newRuns, newOff) => {
              block.rows[rIdx][c] = newRuns;
              renderRunsInto(cellDiv, newRuns);
              setCaretIn(cellDiv, newOff);
            });
            recalcBlockCount(block);
            scheduleChanged();
          });
          cellDiv.addEventListener("keydown", (e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              e.stopPropagation();
              const nextFlat = rIdx * cols + c + (e.shiftKey ? -1 : 1);
              if (nextFlat >= block.rows.length * cols) {
                pushUndo(true);
                block.rows.push(Array.from({ length: cols }, () => []));
                rebuildSingleBlock(block);
                scheduleChanged();
                const nc = blockEls.get(block.id)?.querySelector(`.tp-cell[data-r="${block.rows.length - 1}"][data-c="0"]`);
                if (nc) { nc.focus(); setCaretIn(nc, 0); }
              } else if (nextFlat >= 0) {
                const nr = Math.floor(nextFlat / cols);
                const ncIdx = nextFlat % cols;
                const nc = blockEls.get(block.id)?.querySelector(`.tp-cell[data-r="${nr}"][data-c="${ncIdx}"]`);
                if (nc) { nc.focus(); setCaretIn(nc, 0); }
              }
              return;
            }
            if ((e.ctrlKey || e.metaKey) && !e.altKey) {
              const k = e.key.toLowerCase();
              if (k === "b" || k === "i" || k === "u" || k === "e" || k === "k" || k === "m" || (k === "x" && e.shiftKey)) {
                e.preventDefault();
                e.stopPropagation();
                if (k === "b") toggleMarkOnSelection("b", true);
                else if (k === "i") toggleMarkOnSelection("i", true);
                else if (k === "u") toggleMarkOnSelection("u", true);
                else if (k === "e") toggleMarkOnSelection("k", true);
                else if (k === "x") toggleMarkOnSelection("x", true);
                else if (k === "k") triggerLinkFromSelection();
                else if (k === "m") triggerFormulaShortcut();
              }
            } else if (e.altKey && e.key === "=") {
              e.preventDefault();
              e.stopPropagation();
              triggerFormulaShortcut();
            }
          });
          cellDiv.addEventListener("paste", (e) => {
            const txt = e.clipboardData?.getData("text/plain") || "";
            const html = e.clipboardData?.getData("text/html") || "";
            if (!pastePlainNext && (txt.includes("\t") || html.includes("<table"))) {
              const tsv = parseTsv(txt);
              if (tsv) {
                e.preventDefault();
                e.stopPropagation();
                pushUndo(true);
                for (let dr = 0; dr < tsv.rows.length; dr++) {
                  const trIdx = rIdx + dr;
                  while (block.rows.length <= trIdx) block.rows.push(Array.from({ length: block.rows[0].length }, () => []));
                  for (let dc = 0; dc < tsv.rows[dr].length; dc++) {
                    const tcIdx = c + dc;
                    while (block.rows[0].length <= tcIdx) {
                      block.rows.forEach((row1) => row1.push([]));
                      block.align.push("left");
                      block.widths.push(Math.round((100 / block.rows[0].length) * 10) / 10);
                    }
                    block.rows[trIdx][tcIdx] = tsv.rows[dr][dc];
                  }
                }
                rebuildSingleBlock(block);
                recalcBlockCount(block);
                scheduleChanged();
              }
            }
          });

          const td = mk(tag, { style: `text-align:${block.align[c] || "left"}` }, cellDiv);
          if (c < cols - 1) {
            const rz = mk("span", { class: "tp-col-rz", "aria-hidden": "true" });
            rz.addEventListener("pointerdown", (ev) => {
              if (ev.button !== 0) return;
              ev.preventDefault();
              ev.stopPropagation();
              const pid = ev.pointerId;
              const startX = ev.clientX;
              const tblW = tableEl.getBoundingClientRect().width || 600;
              const origA = block.widths[c];
              const origB = block.widths[c + 1];
              const sum = origA + origB;
              const colEls = colgroup.children;
              const stop = () => {
                window.removeEventListener("pointermove", onM);
                window.removeEventListener("pointerup", onU);
                window.removeEventListener("pointercancel", onC);
                const ci = cleanups.indexOf(stop);
                if (ci >= 0) cleanups.splice(ci, 1);
              };
              const onM = (mv) => {
                if (mv.pointerId !== pid) return;
                if (closed) { stop(); return; }
                const dp = ((mv.clientX - startX) / tblW) * 100;
                const na = clamp(Math.round((origA + dp) * 10) / 10, 8, sum - 8);
                const nb = Math.round((sum - na) * 10) / 10;
                block.widths[c] = na;
                block.widths[c + 1] = nb;
                if (colEls[c]) colEls[c].style.width = na + "%";
                if (colEls[c + 1]) colEls[c + 1].style.width = nb + "%";
              };
              const onU = (up) => {
                if (up.pointerId !== pid) return;
                stop();
                if ((block.widths[c] !== origA || block.widths[c + 1] !== origB) && !closed) {
                  const nextA = block.widths[c];
                  const nextB = block.widths[c + 1];
                  block.widths[c] = origA;
                  block.widths[c + 1] = origB;
                  pushUndo(true);
                  block.widths[c] = nextA;
                  block.widths[c + 1] = nextB;
                  scheduleChanged();
                }
              };
              const onC = (cn) => {
                if (cn.pointerId !== pid) return;
                stop();
                if (!closed) {
                  block.widths[c] = origA;
                  block.widths[c + 1] = origB;
                  if (colEls[c]) colEls[c].style.width = origA + "%";
                  if (colEls[c + 1]) colEls[c + 1].style.width = origB + "%";
                }
              };
              window.addEventListener("pointermove", onM);
              window.addEventListener("pointerup", onU);
              window.addEventListener("pointercancel", onC);
              cleanups.push(stop);
            });
            td.appendChild(rz);
          }
          tr.appendChild(td);
        }
        return tr;
      };

      if (block.head && block.rows.length) {
        tableEl.appendChild(mk("thead", {}, makeTr(block.rows[0], 0, true)));
      }
      const tbody = mk("tbody");
      for (let r = block.head ? 1 : 0; r < block.rows.length; r++) {
        tbody.appendChild(makeTr(block.rows[r], r, false));
      }
      tableEl.appendChild(tbody);
      wrap.append(tb, mk("div", { class: "tp-tbl-sc" }, tableEl));
      return wrap;
    };

    const renderBlockDom = (block) => {
      const attrs = { class: "tp-blk", "data-id": block.id, "data-t": block.t };
      if (LIST_TYPES.has(block.t)) attrs["data-in"] = String(block.in);
      if (block.t === "note") attrs["data-kind"] = block.kind;
      if (block.t === "todo" && block.done) attrs["data-done"] = "1";
      const blk = mk("div", attrs);

      const handle = mk("button", {
        type: "button",
        class: "tp-handle",
        contenteditable: "false",
        title: T("拖曳移動或按此開啟選單", "Drag to move or press for menu"),
        "aria-label": T("區塊選單", "Block menu"),
      }, "⋮⋮");
      handle.addEventListener("pointerdown", (e) => startBlockDrag(e, block.id));
      handle.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBlockMenu(handle, block.id); }
      });
      blk.appendChild(handle);

      if (TEXT_TYPES.has(block.t)) {
        const inner = mk("div", { class: "tp-in" });
        if (block.t === "ul") inner.appendChild(mk("span", { class: "tp-ul-dot", contenteditable: "false", "aria-hidden": "true" }));
        else if (block.t === "ol") inner.appendChild(mk("span", { class: "tp-ol-num", contenteditable: "false", "aria-hidden": "true" }, "1."));
        else if (block.t === "todo") {
          const chk = mk("button", {
            type: "button",
            class: "tp-chk" + (block.done ? " on" : ""),
            contenteditable: "false",
            role: "checkbox",
            "aria-checked": String(!!block.done),
            "aria-label": T("完成項目", "Toggle task"),
            onclick: () => {
              pushUndo(true);
              block.done = !block.done;
              chk.classList.toggle("on", block.done);
              chk.setAttribute("aria-checked", String(block.done));
              blk.dataset.done = block.done ? "1" : "";
              scheduleChanged();
            },
          });
          inner.appendChild(chk);
        } else if (block.t === "note") {
          const labels = { info: T("提示", "Info"), warn: T("注意", "Warn"), key: T("重點", "Key") };
          const tagBtn = mk("button", {
            type: "button",
            class: "tp-note-tag",
            contenteditable: "false",
            "aria-label": T("切換提示框類型", "Switch note kind"),
            onclick: () => {
              pushUndo(true);
              const ord = ["info", "warn", "key"];
              block.kind = ord[(ord.indexOf(block.kind) + 1) % 3];
              blk.dataset.kind = block.kind;
              tagBtn.textContent = labels[block.kind];
              scheduleChanged();
            },
          }, labels[block.kind]);
          inner.appendChild(tagBtn);
        }
        const ed = mk("div", { class: "tp-ed" });
        renderRunsInto(ed, block.r);
        inner.appendChild(ed);
        blk.appendChild(inner);
      } else if (block.t === "code") {
        const box = mk("div", { class: "tp-code-box", contenteditable: "false" });
        const sel = mk("select", { class: "tp-code-lang", "aria-label": T("程式語言", "Language") },
          ...CODE_LANGS.map(([val, lbl]) => {
            const opt = mk("option", { value: val }, lbl);
            if (val === block.lang) opt.selected = true;
            return opt;
          })
        );
        const gutter = mk("pre", { class: "tp-code-nums", "aria-hidden": "true" });
        const hiCode = mk("code");
        const hiPre = mk("pre", { class: "tp-code-hi", "aria-hidden": "true" }, hiCode);
        const ta = mk("textarea", {
          class: "tp-code-ta",
          spellcheck: false,
          autocapitalize: "off",
          autocomplete: "off",
          "aria-label": T("程式碼", "Code"),
        });
        ta.value = block.text;
        const syncHeight = () => {
          ta.style.height = "auto";
          const hPx = Math.max(44, ta.scrollHeight);
          ta.style.height = hPx + "px";
          hiPre.style.minHeight = hPx + "px";
        };
        const syncCode = () => {
          renderCodeHighlight(hiCode, block.lang, ta.value);
          updateCodeNums(gutter, ta.value, !!block.nums);
          syncHeight();
        };
        sel.addEventListener("change", () => {
          pushUndo(true);
          block.lang = sel.value;
          syncCode();
          scheduleChanged();
        });
        const numBtn = mk("button", {
          type: "button",
          class: "tp-sm-btn" + (block.nums ? " on" : ""),
          "aria-pressed": String(!!block.nums),
          onclick: () => {
            pushUndo(true);
            block.nums = !block.nums;
            numBtn.classList.toggle("on", !!block.nums);
            numBtn.setAttribute("aria-pressed", String(!!block.nums));
            updateCodeNums(gutter, block.text, !!block.nums);
            scheduleChanged();
          },
        }, T("行號", "Lines"));
        const copyBtn = mk("button", {
          type: "button",
          class: "tp-sm-btn",
          title: T("複製程式碼", "Copy code"),
          "aria-label": T("複製程式碼", "Copy code"),
          onclick: () => navigator.clipboard?.writeText(block.text).then(() => say(T("已複製程式碼", "Code copied"))),
        }, typeof icon === "function" ? icon("copy") : T("複製", "Copy"));

        ta.addEventListener("input", () => {
          if (composing) return;
          pushUndo(false, block.id, false);
          block.text = ta.value;
          syncCode();
          recalcBlockCount(block);
          scheduleChanged();
        });
        ta.addEventListener("scroll", () => { hiPre.scrollLeft = ta.scrollLeft; });
        ta.addEventListener("keydown", (e) => {
          if (e.key === "Tab") {
            e.preventDefault();
            e.stopPropagation();
            const a = ta.selectionStart, b = ta.selectionEnd;
            if (!e.shiftKey) {
              ta.setRangeText("  ", a, b, "end");
            } else {
              const lineStart = ta.value.lastIndexOf("\n", a - 1) + 1;
              if (ta.value.slice(lineStart, lineStart + 2) === "  ") {
                ta.setRangeText("", lineStart, lineStart + 2, "preserve");
                ta.setSelectionRange(Math.max(lineStart, a - 2), Math.max(lineStart, b - 2));
              }
            }
            block.text = ta.value;
            syncCode();
            scheduleChanged();
          } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            e.stopPropagation();
            focusNextAfter(block.id);
          }
        });
        const top = mk("div", { class: "tp-code-top" }, sel, mk("div", { class: "tp-code-acts" }, numBtn, copyBtn));
        const wrap = mk("div", { class: "tp-code-wrap" }, hiPre, ta);
        const body = mk("div", { class: "tp-code-body" }, gutter, wrap);
        box.append(top, body);
        blk.appendChild(box);
        renderCodeHighlight(hiCode, block.lang, block.text);
        updateCodeNums(gutter, block.text, !!block.nums);
        queueMicrotask(syncHeight);
      } else if (block.t === "math") {
        const num = mathMap.byId.get(block.id) || "";
        const view = mk("div", {
          class: "tp-math-view",
          tabindex: "0",
          role: "button",
          "aria-label": T("編輯公式", "Edit formula"),
        });
        const numEl = mk("span", { class: "tp-math-num" }, num ? `(${num})` : "");
        const body = mk("div", { class: "tp-math-body" }, view, numEl);
        const box = mk("div", { class: "tp-math-box", contenteditable: "false" }, body);
        view.addEventListener("click", () => openMathBlockEditor(blk, block));
        view.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMathBlockEditor(blk, block); }
        });
        blk.appendChild(box);
        if (io) io.observe(blk);
        else renderMathPreview(blk, block);
      } else if (block.t === "table") {
        blk.appendChild(buildTableDom(block));
      } else if (block.t === "img") {
        const fig = mk("figure", { class: "tp-img-fig", contenteditable: "false" });
        const img = mk("img", { class: "tp-img", alt: block.alt || "" });
        const frame = mk("div", { class: "tp-img-frame", style: `width:${block.w <= 100 ? block.w + "%" : block.w + "px"}` }, img);
        const rzR = mk("span", { class: "tp-img-rz tp-img-rz-r", "aria-hidden": "true" });
        const rzL = mk("span", { class: "tp-img-rz tp-img-rz-l", "aria-hidden": "true" });
        const bindImgResize = (handleEl, sign) => {
          handleEl.addEventListener("pointerdown", (ev) => {
            if (ev.button !== 0) return;
            ev.preventDefault();
            ev.stopPropagation();
            const pid = ev.pointerId;
            const startX = ev.clientX;
            const colW = colEl.getBoundingClientRect().width || 720;
            const startW = frame.getBoundingClientRect().width;
            const origW = block.w;
            const stop = () => {
              window.removeEventListener("pointermove", onM);
              window.removeEventListener("pointerup", onU);
              window.removeEventListener("pointercancel", onC);
              const ci = cleanups.indexOf(stop);
              if (ci >= 0) cleanups.splice(ci, 1);
            };
            const onM = (mv) => {
              if (mv.pointerId !== pid) return;
              if (closed) { stop(); return; }
              const nw = clamp(startW + (mv.clientX - startX) * sign * 2, colW * 0.15, colW);
              const pct = clamp(Math.round((nw / colW) * 100), 15, 100);
              block.w = pct;
              frame.style.width = pct + "%";
            };
            const onU = (up) => {
              if (up.pointerId !== pid) return;
              stop();
              if (block.w !== origW && !closed) {
                const nextW = block.w;
                block.w = origW;
                pushUndo(true);
                block.w = nextW;
                scheduleChanged();
              }
            };
            const onC = (cn) => {
              if (cn.pointerId !== pid) return;
              stop();
              if (!closed) {
                block.w = origW;
                frame.style.width = origW <= 100 ? origW + "%" : origW + "px";
              }
            };
            window.addEventListener("pointermove", onM);
            window.addEventListener("pointerup", onU);
            window.addEventListener("pointercancel", onC);
            cleanups.push(stop);
          });
        };
        if (block.pk && figure) {
          frame.classList.add("tp-fig");
          frame.title = T("編輯", "Edit");
          frame.tabIndex = 0;
          const openFig = async () => {
            try {
              const n = await figure(block.pk);
              if (!n || closed) return;
              const key = `fig_${Date.now()}_${Math.floor(Math.random() * 1e5)}.png`;
              await files.put(key, n.blob);
              const at = findIdx(block.id);
              if (at < 0) return;
              pushUndo(true);
              const nb = { ...doc.blocks[at], f: key, pk: n.pk, alt: n.word || block.alt };
              doc.blocks[at] = nb;
              rebuildSingleBlock(nb);
              loadImgInto(blockEls.get(nb.id)?.querySelector("img"), nb.f);
              scheduleChanged();
            } catch (err) { oops(err); }
          };
          frame.addEventListener("dblclick", openFig);
          frame.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); openFig(); } });
        }
        bindImgResize(rzR, 1);
        bindImgResize(rzL, -1);
        frame.append(rzL, rzR);
        const cap = mk("input", {
          type: "text",
          class: "tp-img-cap",
          value: block.caption || "",
          "aria-label": T("圖片說明", "Image caption"),
        });
        cap.addEventListener("input", () => {
          pushUndo(false, block.id + ":cap", false);
          block.caption = cap.value;
          recalcBlockCount(block);
          scheduleChanged();
        });
        fig.append(frame, cap);
        blk.appendChild(fig);
        if (io) io.observe(blk);
        else loadImgInto(img, block.f);
      } else if (block.t === "hr") {
        blk.appendChild(mk("div", { class: "tp-hr-box", contenteditable: "false", tabindex: "0", role: "separator" }, mk("hr")));
      } else if (block.t === "toc") {
        const box = mk("nav", { class: "tp-toc-box", contenteditable: "false", "aria-label": T("目錄", "Table of contents") },
          mk("div", { class: "tp-toc-title" }, T("目錄", "Contents")),
          mk("div", { class: "tp-toc-body" })
        );
        blk.appendChild(box);
      }

      blockEls.set(block.id, blk);
      return blk;
    };

    const rebuildSingleBlock = (block) => {
      const oldEl = blockEls.get(block.id);
      const nextEl = renderBlockDom(block);
      if (oldEl && oldEl.parentNode) oldEl.replaceWith(nextEl);
      if (block.t === "math") renderMathPreview(nextEl, block);
      if (block.t === "img") loadImgInto(nextEl.querySelector("img"), block.f);
      if (block.t === "toc") refreshOutline();
      return nextEl;
    };

    const focusBlock = (id, off = 0) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      const b = doc.blocks[idx];
      const el = blockEls.get(id);
      if (!el) return;
      if (TEXT_TYPES.has(b.t)) {
        const ed = el.querySelector(".tp-ed");
        if (ed) {
          blocksEl.focus({ preventScroll: true });
          const maxOff = runsLen(b.r);
          setCaretIn(ed, off < 0 ? maxOff : clamp(off, 0, maxOff));
        }
      } else if (b.t === "code") {
        const ta = el.querySelector(".tp-code-ta");
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      } else if (b.t === "math") {
        const view = el.querySelector(".tp-math-view") || el.querySelector(".tp-math-ta");
        if (view) view.focus();
      } else if (b.t === "table") {
        const cell = el.querySelector('.tp-cell[data-r="0"][data-c="0"]');
        if (cell) { cell.focus(); setCaretIn(cell, 0); }
      } else {
        const focusable = el.querySelector("input, [tabindex]");
        if (focusable) focusable.focus();
      }
    };

    const insertBlockAfter = (afterId, newBlock) => {
      const idx = afterId ? findIdx(afterId) : doc.blocks.length - 1;
      const at = idx < 0 ? doc.blocks.length : idx + 1;
      doc.blocks.splice(at, 0, newBlock);
      const el = renderBlockDom(newBlock);
      const refEl = blocksEl.children[at] || null;
      blocksEl.insertBefore(el, refEl);
      if (newBlock.t === "math") renderMathPreview(el, newBlock);
      if (newBlock.t === "img") loadImgInto(el.querySelector("img"), newBlock.f);
      recalcBlockCount(newBlock);
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
      return el;
    };

    const focusNextAfter = (id) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      if (idx + 1 < doc.blocks.length) {
        focusBlock(doc.blocks[idx + 1].id, 0);
      } else {
        pushUndo(true);
        const nb = { id: mkId(), t: "p", r: [] };
        insertBlockAfter(id, nb);
        focusBlock(nb.id, 0);
      }
    };

    const duplicateBlock = (id) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      pushUndo(true);
      const copy = cloneBlock(doc.blocks[idx]);
      copy.id = mkId();
      if (copy.t === "math" && copy.label) copy.label = "";
      insertBlockAfter(id, copy);
      focusBlock(copy.id, 0);
    };

    const moveBlock = (id, dir) => {
      const idx = findIdx(id);
      const to = idx + dir;
      if (idx < 0 || to < 0 || to >= doc.blocks.length) return;
      const selSnap = captureSel();
      pushUndo(true);
      const [b] = doc.blocks.splice(idx, 1);
      doc.blocks.splice(to, 0, b);
      const el = blockEls.get(id);
      if (el) {
        if (dir < 0) blocksEl.insertBefore(el, blocksEl.children[to]);
        else blocksEl.insertBefore(el, blocksEl.children[to + 1] || null);
      }
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
      if (selSnap) restoreSel(selSnap);
    };

    const deleteBlock = (id) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      pushUndo(true);
      if (doc.blocks.length === 1) {
        const nb = { id: doc.blocks[0].id, t: "p", r: [] };
        doc.blocks[0] = nb;
        rebuildSingleBlock(nb);
        recalcBlockCount(nb);
        refreshOutline();
        refreshMathNumbers();
        scheduleChanged();
        focusBlock(nb.id, 0);
        return;
      }
      doc.blocks.splice(idx, 1);
      const el = blockEls.get(id);
      if (el) el.remove();
      blockEls.delete(id);
      removeBlockCount(id);
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
      const target = doc.blocks[Math.max(0, idx - 1)];
      if (target) focusBlock(target.id, -1);
    };

    const applySnapshot = (snap) => {
      const oldMap = new Map(doc.blocks.map((b) => [b.id, JSON.stringify(b)]));
      const nextBlocks = snap.blocks.map(cloneBlock);
      const nextIds = new Set(nextBlocks.map((b) => b.id));
      for (const [id, el] of blockEls.entries()) {
        if (!nextIds.has(id)) { if (io) io.unobserve(el); el.remove(); blockEls.delete(id); }
      }
      doc.blocks = nextBlocks;
      for (let i = 0; i < nextBlocks.length; i++) {
        const b = nextBlocks[i];
        const prevJson = oldMap.get(b.id);
        let el = blockEls.get(b.id);
        if (!el) {
          el = renderBlockDom(b);
          if (b.t === "math") renderMathPreview(el, b);
          if (b.t === "img") loadImgInto(el.querySelector("img"), b.f);
        } else if (prevJson !== JSON.stringify(b)) {
          if (io) io.unobserve(el);
          el = rebuildSingleBlock(b);
        }
        const cur = blocksEl.children[i] || null;
        if (el !== cur) blocksEl.insertBefore(el, cur);
      }
      recalcAllCounts();
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
      if (snap.sel) restoreSel(snap.sel);
    };

    const doUndo = () => {
      if (!undoStack.length) return;
      lastAuto = null;
      lastUndoBlockId = "";
      lastUndoAt = 0;
      redoStack.push({ blocks: doc.blocks.map(cloneBlock), sel: captureSel() });
      const snap = undoStack.pop();
      applySnapshot(snap);
    };
    const doRedo = () => {
      if (!redoStack.length) return;
      lastAuto = null;
      lastUndoBlockId = "";
      lastUndoAt = 0;
      undoStack.push({ blocks: doc.blocks.map(cloneBlock), sel: captureSel() });
      const snap = redoStack.pop();
      applySnapshot(snap);
    };

    const deleteMultiBlockRange = (info, insertText = "") => {
      const sIdx = Math.min(info.startIdx, info.endIdx);
      const eIdx = Math.max(info.startIdx, info.endIdx);
      const sOff = info.startIdx <= info.endIdx ? info.start : info.end;
      const eOff = info.startIdx <= info.endIdx ? info.end : info.start;
      pushUndo(true);
      const sBlk = doc.blocks[sIdx];
      const eBlk = doc.blocks[eIdx];
      const beforeRuns = TEXT_TYPES.has(sBlk.t) ? sliceRuns(sBlk.r, 0, sOff) : [];
      const afterRuns = TEXT_TYPES.has(eBlk.t) ? sliceRuns(eBlk.r, eOff, runsLen(eBlk.r)) : [];
      const insMarks = TEXT_TYPES.has(sBlk.t) ? getActiveMarks(sBlk.r, sOff, sOff) : {};
      const midRuns = insertText ? [{ ...insMarks, s: insertText }] : [];
      const merged = mergeRuns([...beforeRuns, ...midRuns, ...afterRuns]);
      const removed = doc.blocks.splice(sIdx + 1, eIdx - sIdx);
      for (let i = 0; i < removed.length; i++) {
        const el = blockEls.get(removed[i].id);
        if (el) el.remove();
        blockEls.delete(removed[i].id);
        removeBlockCount(removed[i].id);
      }
      if (!TEXT_TYPES.has(sBlk.t)) {
        doc.blocks[sIdx] = { id: sBlk.id, t: "p", r: merged };
        rebuildSingleBlock(doc.blocks[sIdx]);
      } else {
        sBlk.r = merged;
        const ed = getEdForBlock(sBlk.id);
        if (ed) renderRunsInto(ed, sBlk.r);
      }
      recalcBlockCount(doc.blocks[sIdx]);
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
      focusBlock(doc.blocks[sIdx].id, runsLen(beforeRuns) + insertText.length);
    };

    const insertBlocksAtSelection = (newBlocks) => {
      if (!newBlocks.length || closed) return;
      let info = getSelectionInfo();
      if (!info || info.inCell) {
        const at = findIdx(lastAt);
        const fallback = doc.blocks[at >= 0 ? at : doc.blocks.length - 1];
        if (!fallback) return;
        const fi = findIdx(fallback.id);
        const end = TEXT_TYPES.has(fallback.t) ? runsLen(fallback.r) : 0;
        info = { inCell: false, startId: fallback.id, endId: fallback.id, startIdx: fi, endIdx: fi, start: end, end };
      }
      let curInfo = info;
      if (info.startIdx !== info.endIdx) {
        deleteMultiBlockRange(info, "");
        const fresh = getSelectionInfo();
        if (fresh && !fresh.inCell) curInfo = fresh;
      } else {
        pushUndo(true);
      }
      const idx = curInfo.startIdx;
      const cur = doc.blocks[idx];
      if (!cur) return;
      if (newBlocks.length === 1 && TEXT_TYPES.has(cur.t) && newBlocks[0].t === "p") {
        const before = sliceRuns(cur.r, 0, curInfo.start);
        const after = sliceRuns(cur.r, curInfo.end, runsLen(cur.r));
        cur.r = mergeRuns([...before, ...newBlocks[0].r, ...after]);
        const ed = getEdForBlock(cur.id);
        if (ed) renderRunsInto(ed, cur.r);
        recalcBlockCount(cur);
        scheduleChanged();
        focusBlock(cur.id, runsLen(before) + runsLen(newBlocks[0].r));
        return;
      }
      const seen = new Set(doc.blocks.map((b) => b.id));
      const cleaned = newBlocks.map((b) => cleanBlock({ ...b, id: mkId(seen) }, seen)).filter(Boolean);
      if (!cleaned.length) return;
      if (TEXT_TYPES.has(cur.t) && cur.r.length === 0 && cur.t === "p") {
        const first = cleaned.shift();
        first.id = cur.id;
        doc.blocks[idx] = first;
        rebuildSingleBlock(first);
        recalcBlockCount(first);
        let prevId = first.id;
        for (let i = 0; i < cleaned.length; i++) {
          insertBlockAfter(prevId, cleaned[i]);
          prevId = cleaned[i].id;
        }
        focusBlock(prevId, -1);
      } else if (TEXT_TYPES.has(cur.t) && (curInfo.start < curInfo.end || curInfo.start < runsLen(cur.r))) {
        const before = sliceRuns(cur.r, 0, curInfo.start);
        const after = sliceRuns(cur.r, curInfo.end, runsLen(cur.r));
        let prevId;
        if (before.length) {
          cur.r = before;
          const ed = getEdForBlock(cur.id);
          if (ed) renderRunsInto(ed, cur.r);
          recalcBlockCount(cur);
          prevId = cur.id;
        } else {
          const first = cleaned.shift();
          first.id = cur.id;
          doc.blocks[idx] = first;
          rebuildSingleBlock(first);
          recalcBlockCount(first);
          prevId = first.id;
        }
        for (let i = 0; i < cleaned.length; i++) {
          insertBlockAfter(prevId, cleaned[i]);
          prevId = cleaned[i].id;
        }
        if (after.length) {
          const tail = { id: mkId(seen), t: "p", r: after };
          insertBlockAfter(prevId, tail);
          focusBlock(tail.id, 0);
        } else {
          focusBlock(prevId, -1);
        }
      } else {
        let prevId = cur.id;
        for (let i = 0; i < cleaned.length; i++) {
          insertBlockAfter(prevId, cleaned[i]);
          prevId = cleaned[i].id;
        }
        focusBlock(prevId, -1);
      }
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
    };

    const insertImageFiles = async (fileList) => {
      if (!fileList || !fileList.length) return;
      const imgs = [];
      for (let i = 0; i < fileList.length; i++) {
        if (closed) return;
        const f = fileList[i];
        if (!f || !f.type?.startsWith("image/")) continue;
        const ext = (f.type.split("/")[1] || "png").replace(/[^a-z0-9]/gi, "");
        const key = `img_${Date.now()}_${Math.floor(Math.random() * 1e5)}.${ext}`;
        try {
          if (files?.put) await files.put(key, f);
          if (closed) return;
          imgs.push({ id: mkId(), t: "img", f: key, w: 100, alt: f.name || "", caption: "" });
        } catch (err) {
          oops(err);
        }
      }
      if (imgs.length && !closed) insertBlocksAtSelection(imgs);
    };

    const tryBlockPrefixShortcut = (block, ed) => {
      const sign = block.t === "ul" ? /^[-*]\s$/ : block.t === "ol" ? /^\d+\.\s$/ : null;
      if (sign) {
        const at = getSelectionInfo();
        if (!at || !at.collapsed || !sign.test(runsPlain(block.r).slice(0, at.start))) return false;
        block.r = sliceRuns(block.r, at.start, runsLen(block.r));
        renderRunsInto(ed, block.r);
        setCaretIn(ed, 0);
        scheduleChanged();
        return true;
      }
      if (block.t !== "p") return false;
      const txt = runsPlain(block.r);
      const sel = getSelectionInfo();
      if (!sel || !sel.collapsed || sel.startId !== block.id) return false;
      const before = txt.slice(0, sel.start).replace(/\u00a0/g, " ");
      let nextType = null;
      let extra = {};
      let stripLen = 0;
      if (before === "# ") { nextType = "h1"; stripLen = 2; }
      else if (before === "## ") { nextType = "h2"; stripLen = 3; }
      else if (before === "### ") { nextType = "h3"; stripLen = 4; }
      else if (before === "- " || before === "* ") { nextType = "ul"; extra = { in: 0 }; stripLen = 2; }
      else if (/^\d+\.\s$/.test(before)) { nextType = "ol"; extra = { in: 0 }; stripLen = before.length; }
      else if (before === "[] " || before === "[ ] ") { nextType = "todo"; extra = { in: 0, done: false }; stripLen = before.length; }
      else if (before === "[x] " || before === "[X] ") { nextType = "todo"; extra = { in: 0, done: true }; stripLen = before.length; }
      else if (before === "> ") { nextType = "quote"; stripLen = 2; }
      else if (before === "---" || before === "--- ") {
        const prevSnap = { blocks: doc.blocks.map(cloneBlock), sel: captureSel() };
        pushUndo(true);
        const idx = findIdx(block.id);
        const hrBlk = { id: block.id, t: "hr" };
        doc.blocks[idx] = hrBlk;
        rebuildSingleBlock(hrBlk);
        const nextP = { id: mkId(), t: "p", r: [] };
        insertBlockAfter(hrBlk.id, nextP);
        lastAuto = { prevSnap, afterBlockId: nextP.id, afterOffset: 0 };
        focusBlock(nextP.id, 0);
        return true;
      } else if (/^```([a-zA-Z0-9_+-]*)\s$/.test(before)) {
        const lang = normLang(/^```([a-zA-Z0-9_+-]*)\s$/.exec(before)[1]);
        const prevSnap = { blocks: doc.blocks.map(cloneBlock), sel: captureSel() };
        pushUndo(true);
        const idx = findIdx(block.id);
        const codeBlk = { id: block.id, t: "code", lang, text: "" };
        doc.blocks[idx] = codeBlk;
        rebuildSingleBlock(codeBlk);
        recalcBlockCount(codeBlk);
        scheduleChanged();
        lastAuto = { prevSnap, afterBlockId: codeBlk.id, afterOffset: 0 };
        focusBlock(codeBlk.id, 0);
        return true;
      }
      if (!nextType) return false;
      const prevSnap = { blocks: doc.blocks.map(cloneBlock), sel: captureSel() };
      pushUndo(true);
      const rest = sliceRuns(block.r, stripLen, runsLen(block.r));
      const idx = findIdx(block.id);
      const nb = cleanBlock({ id: block.id, t: nextType, r: rest, ...extra }, new Set());
      doc.blocks[idx] = nb;
      rebuildSingleBlock(nb);
      recalcBlockCount(nb);
      refreshOlNumbers();
      refreshOutline();
      scheduleChanged();
      lastAuto = { prevSnap, afterBlockId: nb.id, afterOffset: 0 };
      focusBlock(nb.id, 0);
      return true;
    };

    let edge = null;
    const leaveMark = (b, ed) => {
      const g = edge;
      edge = null;
      const at = g && g.id === b.id ? getSelectionInfo()?.start : 0;
      if (!g || !(at > g.off)) return;
      b.r = replaceRunsRange(b.r, g.off, at, sliceRuns(b.r, g.off, at).map((r) => (r.m !== undefined ? r : { ...g.base, s: r.s })));
      renderRunsInto(ed, b.r);
      setCaretIn(ed, at);
    };

    const tryInlineShortcutsIn = (container, runs, commit) => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
      const off = pointToOffset(container, sel.anchorNode, sel.anchorOffset);
      const plainBefore = sliceRuns(runs, 0, off);
      const lastR = plainBefore[plainBefore.length - 1];
      if (!lastR || lastR.m !== undefined || lastR.k) return false;
      const s = lastR.s;
      const patterns = [
        [/\*\*([^*\n]+)\*\*$/, (m) => ({ s: m[1], b: true })],
        [/(?:^|[^*])\*([^*\n]+)\*$/, (m) => ({ s: m[1], i: true }), true],
        [/~~([^~\n]+)~~$/, (m) => ({ s: m[1], x: true })],
        [/`([^`\n]+)`$/, (m) => ({ s: m[1], k: true })],
        [/==([^=\n]+)==$/, (m) => ({ s: m[1], h: "1" })],
        [/(?:^|[^$\\])\$([^$\n]+)\$$/, (m) => ({ m: m[1] }), true],
      ];
      for (let i = 0; i < patterns.length; i++) {
        const [re, mkRun, hasLead] = patterns[i];
        const m = re.exec(s);
        if (!m) continue;
        const inner = m[1];
        if (!inner || (re === patterns[5][0] && (inner.startsWith(" ") || inner.endsWith(" ")))) continue;
        const fullLen = m[0].length - (hasLead && m[0][0] !== m[0][m[0].length - 1] ? 1 : 0);
        const matchStart = off - fullLen;
        const prevSnap = { blocks: doc.blocks.map(cloneBlock), sel: captureSel() };
        const nr = mkRun(m);
        const ins = nr.m !== undefined ? [nr] : [{ ...lastR, ...nr }];
        const nextRuns = replaceRunsRange(runs, matchStart, off, ins);
        const newOff = matchStart + (nr.m !== undefined ? 1 : nr.s.length);
        pushUndo(true);
        commit(nextRuns, newOff);
        const blkId = container.closest(".tp-blk")?.dataset.id || "";
        lastAuto = { prevSnap, afterBlockId: blkId, afterOffset: newOff };
        if (nr.m === undefined) { const base = { ...lastR }; delete base.s; edge = { id: blkId, off: newOff, base }; }
        return true;
      }
      return false;
    };

    const SLASH_ITEMS = [
      { id: "p", zh: "段落", en: "Paragraph", kw: "p text duanluo", run: (id) => turnBlockTo(id, "p") },
      { id: "h1", zh: "標題一", en: "Heading 1", kw: "h1 title biaoti", run: (id) => turnBlockTo(id, "h1") },
      { id: "h2", zh: "標題二", en: "Heading 2", kw: "h2 title biaoti", run: (id) => turnBlockTo(id, "h2") },
      { id: "h3", zh: "標題三", en: "Heading 3", kw: "h3 title biaoti", run: (id) => turnBlockTo(id, "h3") },
      { id: "ul", zh: "項目清單", en: "Bullet list", kw: "ul list bullet qingdan", run: (id) => turnBlockTo(id, "ul") },
      { id: "ol", zh: "編號清單", en: "Numbered list", kw: "ol list number bianhao", run: (id) => turnBlockTo(id, "ol") },
      { id: "todo", zh: "待辦清單", en: "Checklist", kw: "todo task check daiban", run: (id) => turnBlockTo(id, "todo") },
      { id: "quote", zh: "引言", en: "Quote", kw: "quote blockquote yinyan", run: (id) => turnBlockTo(id, "quote") },
      { id: "note-info", zh: "提示框", en: "Note (Info)", kw: "note info callout box tishi", run: (id) => turnBlockTo(id, "note", { kind: "info" }) },
      { id: "note-warn", zh: "警告框", en: "Note (Warn)", kw: "note warn warning box jinggao", run: (id) => turnBlockTo(id, "note", { kind: "warn" }) },
      { id: "note-key", zh: "重點框", en: "Note (Key)", kw: "note key important box zhongdian", run: (id) => turnBlockTo(id, "note", { kind: "key" }) },
      { id: "code", zh: "程式碼", en: "Code block", kw: "code snippet chengshi", run: (id) => turnBlockTo(id, "code") },
      { id: "math", zh: "公式區塊", en: "Formula block", kw: "math latex equation formula gongshi", run: (id) => insertMathBlockFromSlash(id) },
      { id: "tbl-2x2", zh: "表格 2×2", en: "Table 2x2", kw: "table grid biaoge 2x2", run: (id) => insertTableOfSize(id, 2, 2) },
      { id: "tbl-3x3", zh: "表格 3×3", en: "Table 3x3", kw: "table grid biaoge 3x3", run: (id) => insertTableOfSize(id, 3, 3) },
      { id: "tbl-4x3", zh: "表格 4×3", en: "Table 4x3", kw: "table grid biaoge 4x3", run: (id) => insertTableOfSize(id, 4, 3) },
      { id: "date", zh: "今天日期", en: "Date", kw: "date today riqi", run: (id, off) => insertDateAt(id, off) },
      { id: "img", zh: "圖片", en: "Image", kw: "image picture photo tupian", run: () => triggerImagePicker() },
      { id: "nlink", zh: "連結筆記", en: "Link note", kw: "note link lianjie biji", run: (id, off) => openNotePopAt(id, off, "") },
      { id: "toc", zh: "目錄", en: "Table of contents", kw: "toc contents outline mulu", run: (id) => turnBlockTo(id, "toc") },
      { id: "hr", zh: "分隔線", en: "Divider", kw: "hr divider line fengexian", run: (id) => turnBlockTo(id, "hr") },
    ];

    const turnBlockTo = (id, t, extra = {}) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      pushUndo(true);
      const b = doc.blocks[idx];
      const r = TEXT_TYPES.has(b.t) ? b.r : [];
      const nb = cleanBlock({ id: b.id, t, r, ...extra }, new Set());
      doc.blocks[idx] = nb;
      rebuildSingleBlock(nb);
      recalcBlockCount(nb);
      refreshOlNumbers();
      refreshOutline();
      refreshMathNumbers();
      scheduleChanged();
      if (t === "hr" || t === "toc") focusNextAfter(nb.id);
      else focusBlock(nb.id, 0);
    };

    const insertMathBlockFromSlash = (id) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      pushUndo(true);
      const b = doc.blocks[idx];
      const useCur = TEXT_TYPES.has(b.t) && b.r.length === 0;
      const mb = { id: useCur ? b.id : mkId(), t: "math", tex: "", label: "" };
      if (useCur) {
        doc.blocks[idx] = mb;
        rebuildSingleBlock(mb);
      } else {
        insertBlockAfter(id, mb);
      }
      refreshMathNumbers();
      scheduleChanged();
      const el = blockEls.get(mb.id);
      if (el) openMathBlockEditor(el, mb);
    };

    const insertTableOfSize = (id, cols, rowsN) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      pushUndo(true);
      const b = doc.blocks[idx];
      const useCur = TEXT_TYPES.has(b.t) && b.r.length === 0;
      const w = Math.round((100 / cols) * 10) / 10;
      const tb = {
        id: useCur ? b.id : mkId(),
        t: "table",
        rows: Array.from({ length: rowsN }, () => Array.from({ length: cols }, () => [])),
        head: true,
        widths: Array.from({ length: cols }, () => w),
        align: Array.from({ length: cols }, () => "left"),
      };
      if (useCur) {
        doc.blocks[idx] = tb;
        rebuildSingleBlock(tb);
      } else {
        insertBlockAfter(id, tb);
      }
      scheduleChanged();
      focusBlock(tb.id, 0);
    };

    const insertDateAt = (id, off) => {
      const idx = findIdx(id);
      if (idx < 0) return;
      const b = doc.blocks[idx];
      if (!TEXT_TYPES.has(b.t)) return;
      pushUndo(true);
      const d = new Date();
      const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      b.r = replaceRunsRange(b.r, off, off, [{ s }]);
      const ed = getEdForBlock(b.id);
      if (ed) renderRunsInto(ed, b.r);
      recalcBlockCount(b);
      scheduleChanged();
      focusBlock(b.id, off + s.length);
    };

    const triggerImagePicker = async () => {
      if (!pickFiles) return;
      try {
        const picked = await pickFiles("image/*");
        if (picked && picked.length) await insertImageFiles(picked);
      } catch (err) {
        oops(err);
      }
    };

    const closePop = () => {
      activePop = null;
      popItems = [];
      popIndex = 0;
      popEl.hidden = true;
      popEl.replaceChildren();
    };

    const positionPopAtRect = (rect) => {
      const rr = root.getBoundingClientRect();
      popEl.hidden = false;
      const left = clamp(rect.left - rr.left, 8, Math.max(8, rr.width - 260));
      let top = rect.bottom - rr.top + 4;
      const popH = Math.min(280, popEl.scrollHeight || 200);
      if (top + popH > rr.height - 8 && rect.top - rr.top > popH + 8) {
        top = rect.top - rr.top - popH - 4;
      }
      popEl.style.left = left + "px";
      popEl.style.top = top + "px";
    };

    const renderPopList = (items, rect) => {
      popItems = items;
      popIndex = 0;
      if (!items.length) { closePop(); return; }
      popEl.replaceChildren(...items.map((it, i) => mk("button", {
        type: "button",
        role: "option",
        class: "tp-pop-item" + (i === 0 ? " on" : ""),
        "aria-selected": String(i === 0),
        onpointerdown: (e) => { e.preventDefault(); it.pick(); },
      }, mk("span", { class: "tp-pop-lbl" }, it.label), it.sub ? mk("span", { class: "tp-pop-sub" }, it.sub) : null)));
      positionPopAtRect(rect);
    };

    const handlePopKey = (e) => {
      if (!activePop || !popItems.length) return false;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        popIndex = (popIndex + (e.key === "ArrowDown" ? 1 : -1) + popItems.length) % popItems.length;
        [...popEl.children].forEach((b, i) => {
          b.classList.toggle("on", i === popIndex);
          b.setAttribute("aria-selected", String(i === popIndex));
          if (i === popIndex) b.scrollIntoView({ block: "nearest" });
        });
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        popItems[popIndex]?.pick();
        return true;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        closePop();
        return true;
      }
      return false;
    };

    const getCaretRect = () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return root.getBoundingClientRect();
      const r = sel.getRangeAt(0).cloneRange();
      r.collapse(true);
      const rc = r.getBoundingClientRect();
      if (rc.width || rc.height || rc.top) return rc;
      const el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
      return el?.getBoundingClientRect() || root.getBoundingClientRect();
    };

    const openNotePopAt = async (blockId, triggerOff, query, stripLen = 0) => {
      let notes = [];
      try {
        const res = listNotes ? await listNotes() : [];
        if (Array.isArray(res)) notes = res;
      } catch { notes = []; }
      const q = query.toLowerCase();
      const filtered = notes.filter((n) => !q || String(n.title || "").toLowerCase().includes(q)).slice(0, 12);
      activePop = { kind: "note", blockId, triggerOff, stripLen };
      renderPopList(filtered.map((n) => ({
        label: n.title || n.id,
        sub: T("筆記", "Note"),
        pick: () => {
          closePop();
          const idx = findIdx(blockId);
          if (idx < 0) return;
          const b = doc.blocks[idx];
          if (!TEXT_TYPES.has(b.t)) return;
          pushUndo(true);
          const title = n.title || n.id;
          b.r = replaceRunsRange(b.r, triggerOff, triggerOff + stripLen, [{ s: title, n: String(n.id) }]);
          const ed = getEdForBlock(b.id);
          if (ed) renderRunsInto(ed, b.r);
          recalcBlockCount(b);
          scheduleChanged();
          focusBlock(b.id, triggerOff + title.length);
        },
      })), getCaretRect());
    };

    const checkTexPopInInput = (inp) => {
      const pos = inp.selectionStart;
      const left = inp.value.slice(0, pos);
      const m = /\\([a-zA-Z]+)$/.exec(left);
      if (!m) { if (activePop?.kind === "tex-in") closePop(); return; }
      const q = m[1].toLowerCase();
      const list = TEX_COMMANDS.filter((cmd) => cmd.slice(1).toLowerCase().startsWith(q) && cmd !== m[0]).slice(0, 10);
      if (!list.length) { if (activePop?.kind === "tex-in") closePop(); return; }
      activePop = { kind: "tex-in" };
      renderPopList(list.map((cmd) => ({
        label: cmd,
        pick: () => {
          closePop();
          const start = pos - m[0].length;
          const ins = /[a-zA-Z]$/.test(cmd) ? cmd + " " : cmd;
          inp.setRangeText(ins, start, pos, "end");
          const brace = ins.indexOf("{}");
          if (brace >= 0) inp.setSelectionRange(start + brace + 1, start + brace + 1);
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          inp.focus();
        },
      })), inp.getBoundingClientRect());
    };

    const checkPopTriggersInBlock = (block, ed) => {
      const sel = getSelectionInfo();
      if (!sel || !sel.collapsed || sel.inCell || sel.startId !== block.id) { closePop(); return; }
      const off = sel.start;
      const left = runsPlain(sliceRuns(block.r, 0, off));

      const slashM = /(?:^|\s)\/([^\s/]*)$/.exec(left);
      if (slashM) {
        const q = slashM[1].toLowerCase();
        const triggerOff = off - slashM[1].length - 1;
        const stripLen = slashM[1].length + 1;
        const customTbl = /^(\d+)x(\d+)$/i.exec(q);
        let list = [...SLASH_ITEMS, ...extras()].filter((it) => !q || it.zh.includes(q) || it.en.toLowerCase().includes(q) || it.kw.includes(q));
        const mapped = list.slice(0, 12).map((it) => ({
          label: T(it.zh, it.en),
          sub: it.en,
          pick: () => {
            closePop();
            const b = doc.blocks[findIdx(block.id)];
            if (!b || !TEXT_TYPES.has(b.t)) return;
            b.r = replaceRunsRange(b.r, triggerOff, triggerOff + stripLen, []);
            renderRunsInto(ed, b.r);
            it.run(b.id, triggerOff);
          },
        }));
        if (customTbl) {
          const cols = clampInt(customTbl[1], 1, 12);
          const rowsN = clampInt(customTbl[2], 1, 20);
          mapped.unshift({
            label: T(`表格 ${cols}×${rowsN}`, `Table ${cols}x${rowsN}`),
            sub: "table",
            pick: () => {
              closePop();
              const b = doc.blocks[findIdx(block.id)];
              if (!b) return;
              b.r = replaceRunsRange(b.r, triggerOff, triggerOff + stripLen, []);
              renderRunsInto(ed, b.r);
              insertTableOfSize(b.id, cols, rowsN);
            },
          });
        }
        activePop = { kind: "slash", blockId: block.id };
        renderPopList(mapped, getCaretRect());
        return;
      }

      const noteM = /\[\[([^\[\]\n]*)$/.exec(left);
      if (noteM) {
        const triggerOff = off - noteM[0].length;
        openNotePopAt(block.id, triggerOff, noteM[1], noteM[0].length);
        return;
      }

      const dollarCount = (left.match(/(?:^|[^\\])\$/g) || []).length;
      if (dollarCount % 2 === 1) {
        const texM = /\\([a-zA-Z]+)$/.exec(left);
        if (texM) {
          const q = texM[1].toLowerCase();
          const list = TEX_COMMANDS.filter((cmd) => cmd.slice(1).toLowerCase().startsWith(q) && cmd !== texM[0]).slice(0, 10);
          if (list.length) {
            const start = off - texM[0].length;
            activePop = { kind: "tex", blockId: block.id };
            renderPopList(list.map((cmd) => ({
              label: cmd,
              pick: () => {
                closePop();
                const b = doc.blocks[findIdx(block.id)];
                if (!b || !TEXT_TYPES.has(b.t)) return;
                pushUndo(true);
                const ins = /[a-zA-Z]$/.test(cmd) ? cmd + " " : cmd;
                b.r = replaceRunsRange(b.r, start, off, [{ s: ins }]);
                renderRunsInto(ed, b.r);
                recalcBlockCount(b);
                scheduleChanged();
                const brace = ins.indexOf("{}");
                focusBlock(b.id, start + (brace >= 0 ? brace + 1 : ins.length));
              },
            })), getCaretRect());
            return;
          }
        }
      }
      closePop();
    };

    const toggleMarkOnSelection = (key, val) => {
      const info = getSelectionInfo();
      if (!info || info.collapsed) return;
      pushUndo(true);
      if (info.inCell) {
        const b = doc.blocks[findIdx(info.blockId)];
        if (!b || b.t !== "table") return;
        const a = Math.min(info.start, info.end), z = Math.max(info.start, info.end);
        b.rows[info.row][info.col] = applyMark(b.rows[info.row][info.col], a, z, key, val);
        renderRunsInto(info.cellEl, b.rows[info.row][info.col]);
        setCaretIn(info.cellEl, a, z);
        scheduleChanged();
        updateFloatingBar();
        return;
      }
      const sIdx = Math.min(info.startIdx, info.endIdx);
      const eIdx = Math.max(info.startIdx, info.endIdx);
      const sOff = info.startIdx <= info.endIdx ? info.start : info.end;
      const eOff = info.startIdx <= info.endIdx ? info.end : info.start;
      for (let idx = sIdx; idx <= eIdx; idx++) {
        const b = doc.blocks[idx];
        if (!TEXT_TYPES.has(b.t)) continue;
        const a = idx === sIdx ? sOff : 0;
        const z = idx === eIdx ? eOff : runsLen(b.r);
        if (z <= a) continue;
        b.r = applyMark(b.r, a, z, key, val);
        const ed = getEdForBlock(b.id);
        if (ed) renderRunsInto(ed, b.r);
      }
      scheduleChanged();
      restoreSel({ inCell: false, startId: doc.blocks[sIdx].id, endId: doc.blocks[eIdx].id, start: sOff, end: eOff });
      updateFloatingBar();
    };

    const triggerLinkFromSelection = () => {
      const info = getSelectionInfo();
      if (!info) return;
      const snap = captureSel();
      let curUrl = "";
      if (info.inCell) {
        const b = doc.blocks[findIdx(info.blockId)];
        if (b?.t === "table") curUrl = getActiveMarks(b.rows[info.row][info.col], info.start, info.end).a || "";
      } else {
        const b = doc.blocks[info.startIdx];
        if (b && TEXT_TYPES.has(b.t)) curUrl = getActiveMarks(b.r, info.start, info.end).a || "";
      }
      const rect = info.range.getBoundingClientRect();
      openLinkEditor(rect.width || rect.height ? rect : getCaretRect(), curUrl, (url) => {
        restoreSel(snap);
        if (info.collapsed) {
          if (!url) return;
          if (info.inCell) {
            const b = doc.blocks[findIdx(info.blockId)];
            if (b?.t !== "table") return;
            pushUndo(true);
            b.rows[info.row][info.col] = replaceRunsRange(b.rows[info.row][info.col], info.start, info.start, [{ s: url, a: url }]);
            renderRunsInto(info.cellEl, b.rows[info.row][info.col]);
            setCaretIn(info.cellEl, info.start + url.length);
            scheduleChanged();
          } else {
            const b = doc.blocks[info.startIdx];
            if (!b || !TEXT_TYPES.has(b.t)) return;
            pushUndo(true);
            b.r = replaceRunsRange(b.r, info.start, info.start, [{ s: url, a: url }]);
            const ed = getEdForBlock(b.id);
            if (ed) renderRunsInto(ed, b.r);
            recalcBlockCount(b);
            scheduleChanged();
            focusBlock(b.id, info.start + url.length);
          }
          return;
        }
        toggleMarkOnSelection("a", url || null);
      });
    };

    const triggerFormulaShortcut = () => {
      const info = getSelectionInfo();
      if (!info) return;
      if (info.inCell) {
        const b = doc.blocks[findIdx(info.blockId)];
        if (!b || b.t !== "table") return;
        const a = Math.min(info.start, info.end), z = Math.max(info.start, info.end);
        const selTex = a < z ? runsPlain(sliceRuns(b.rows[info.row][info.col], a, z)).trim() : "";
        pushUndo(true);
        b.rows[info.row][info.col] = replaceRunsRange(b.rows[info.row][info.col], a, z, [{ m: selTex || "x" }]);
        renderRunsInto(info.cellEl, b.rows[info.row][info.col]);
        const sp = [...info.cellEl.querySelectorAll(".tp-imath")].find((el) => pointToOffset(info.cellEl, el, 0) === a) || info.cellEl.querySelector(".tp-imath");
        if (sp) {
          openInlineMathEditor(sp, info.cellEl, (val) => {
            pushUndo(true);
            b.rows[info.row][info.col] = replaceRunsRange(b.rows[info.row][info.col], a, a + 1, val ? [{ m: val }] : []);
            renderRunsInto(info.cellEl, b.rows[info.row][info.col]);
            setCaretIn(info.cellEl, a + (val ? 1 : 0));
            recalcBlockCount(b);
            scheduleChanged();
          });
        }
        return;
      }
      const b = doc.blocks[info.startIdx];
      if (!b || !TEXT_TYPES.has(b.t)) return;
      if (info.collapsed && b.t === "p" && b.r.length === 0) {
        insertMathBlockFromSlash(b.id);
        return;
      }
      if (info.startIdx !== info.endIdx) return;
      const a = Math.min(info.start, info.end), z = Math.max(info.start, info.end);
      const selTex = a < z ? runsPlain(sliceRuns(b.r, a, z)).trim() : "";
      pushUndo(true);
      b.r = replaceRunsRange(b.r, a, z, [{ m: selTex || "x" }]);
      const ed = getEdForBlock(b.id);
      if (!ed) return;
      renderRunsInto(ed, b.r);
      recalcBlockCount(b);
      scheduleChanged();
      const sp = [...ed.querySelectorAll(".tp-imath")].find((el) => pointToOffset(ed, el, 0) === a) || ed.querySelector(".tp-imath");
      if (sp) {
        openInlineMathEditor(sp, ed, (val) => {
          pushUndo(true);
          b.r = replaceRunsRange(b.r, a, a + 1, val ? [{ m: val }] : []);
          renderRunsInto(ed, b.r);
          recalcBlockCount(b);
          scheduleChanged();
          focusBlock(b.id, a + (val ? 1 : 0));
        });
      }
    };

    let lastTouch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)")?.matches;
    on(window, "pointerdown", (e) => {
      if (e.pointerType === "touch") lastTouch = true;
      else if (e.pointerType === "mouse" || e.pointerType === "pen") lastTouch = false;
    }, { passive: true });

    let barBlockId = "";
    const swatchTray = mk("div", { class: "tp-swatches", hidden: true });
    const showSwatches = (mode) => {
      const list = mode === "h" ? HL_SWATCHES : FG_SWATCHES;
      swatchTray.replaceChildren(
        ...list.map((code) => mk("button", {
          type: "button",
          class: "tp-sw",
          "data-sw-mode": mode,
          "data-sw": code,
          "aria-label": (mode === "h" ? T("螢光色 ", "Highlight ") : T("文字色 ", "Text colour ")) + code,
          onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); toggleMarkOnSelection(mode, code); swatchTray.hidden = true; updateFloatingBar(); },
        })),
        mk("button", {
          type: "button",
          class: "tp-sw tp-sw-clear",
          "aria-label": T("清除顏色", "Clear colour"),
          onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); toggleMarkOnSelection(mode, null); swatchTray.hidden = true; updateFloatingBar(); },
        }, "×")
      );
      swatchTray.hidden = false;
    };

    const barBtn = (label, tip, fn, key) => mk("button", {
      type: "button",
      class: "tp-bar-b",
      title: tip,
      "aria-label": tip,
      "data-k": key || "",
      onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); fn(e); },
    }, label);

    const barKindSel = mk("select", {
      class: "tp-bar-sel",
      "aria-label": T("區塊類型", "Block kind"),
      onblur: () => queueMicrotask(updateFloatingBar),
      onchange: () => {
        const info = getSelectionInfo();
        const targetId = info && !info.inCell ? info.startId : barBlockId;
        if (!targetId) return;
        barEl.hidden = true;
        swatchTray.hidden = true;
        turnBlockTo(targetId, barKindSel.value);
      },
    },
      ...[
        ["p", T("段落", "P")],
        ["h1", "H1"],
        ["h2", "H2"],
        ["h3", "H3"],
        ["ul", T("項目", "UL")],
        ["ol", T("編號", "OL")],
        ["todo", T("待辦", "Todo")],
        ["quote", T("引言", "Quote")],
        ["note", T("提示", "Note")],
      ].map(([v, l]) => mk("option", { value: v }, l))
    );

    const barEl = mk("div", { class: "tp-bar", role: "toolbar", "aria-label": T("文字格式", "Formatting"), hidden: true },
      mk("div", { class: "tp-bar-row" },
        barBtn("B", T("粗體 (Ctrl+B)", "Bold (Ctrl+B)"), () => toggleMarkOnSelection("b", true), "b"),
        barBtn("I", T("斜體 (Ctrl+I)", "Italic (Ctrl+I)"), () => toggleMarkOnSelection("i", true), "i"),
        barBtn("U", T("底線 (Ctrl+U)", "Underline (Ctrl+U)"), () => toggleMarkOnSelection("u", true), "u"),
        barBtn("S", T("刪除線 (Ctrl+Shift+X)", "Strike (Ctrl+Shift+X)"), () => toggleMarkOnSelection("x", true), "x"),
        barBtn("H", T("螢光標記", "Highlight"), () => { if (!swatchTray.hidden && swatchTray.dataset.m === "h") swatchTray.hidden = true; else { swatchTray.dataset.m = "h"; showSwatches("h"); } updateFloatingBar(); }, "h"),
        barBtn("A", T("文字顏色", "Text colour"), () => { if (!swatchTray.hidden && swatchTray.dataset.m === "c") swatchTray.hidden = true; else { swatchTray.dataset.m = "c"; showSwatches("c"); } updateFloatingBar(); }, "c"),
        barBtn("<>", T("行內程式碼 (Ctrl+E)", "Inline code (Ctrl+E)"), () => toggleMarkOnSelection("k", true), "k"),
        barBtn(T("連", "Link"), T("連結 (Ctrl+K)", "Link (Ctrl+K)"), () => triggerLinkFromSelection(), "a"),
        barBtn("fx", T("公式 (Alt+=)", "Formula (Alt+=)"), () => triggerFormulaShortcut(), "m"),
        barKindSel
      ),
      swatchTray
    );

    const positionBar = (rangeRect) => {
      const vv = window.visualViewport;
      if (lastTouch && vv) {
        barEl.classList.add("touch");
        barEl.style.position = "fixed";
        barEl.style.left = vv.offsetLeft + "px";
        barEl.style.width = vv.width + "px";
        barEl.style.top = Math.max(0, vv.offsetTop + vv.height - (barEl.offsetHeight || 42)) + "px";
        return;
      }
      barEl.classList.remove("touch");
      barEl.style.position = "absolute";
      barEl.style.width = "";
      const rr = root.getBoundingClientRect();
      const bw = barEl.offsetWidth || 340;
      const bh = barEl.offsetHeight || 36;
      const left = clamp(rangeRect.left + rangeRect.width / 2 - bw / 2 - rr.left, 8, Math.max(8, rr.width - bw - 8));
      let top = rangeRect.top - rr.top - bh - 8;
      if (top < 6) top = rangeRect.bottom - rr.top + 8;
      barEl.style.left = left + "px";
      barEl.style.top = top + "px";
    };

    const updateFloatingBar = () => {
      if (closed || composing) return;
      const info = getSelectionInfo();
      if (!info || info.collapsed) {
        if (barEl.contains(document.activeElement)) return;
        barEl.hidden = true;
        swatchTray.hidden = true;
        return;
      }
      const rc = info.range.getBoundingClientRect();
      if (!rc.width && !rc.height) { barEl.hidden = true; return; }
      let marks = {};
      if (info.inCell) {
        const b = doc.blocks[findIdx(info.blockId)];
        if (b?.t === "table") marks = getActiveMarks(b.rows[info.row][info.col], Math.min(info.start, info.end), Math.max(info.start, info.end));
        barKindSel.hidden = true;
        barBlockId = "";
      } else {
        const b = doc.blocks[info.startIdx];
        if (b && TEXT_TYPES.has(b.t)) {
          marks = getActiveMarks(b.r, Math.min(info.start, info.end), Math.max(info.start, info.end));
          barKindSel.hidden = false;
          barKindSel.value = b.t;
          barBlockId = b.id;
        }
      }
      barEl.querySelectorAll(".tp-bar-b").forEach((b) => {
        const k = b.dataset.k;
        const on0 = !!(k && marks[k]);
        b.classList.toggle("on", on0);
        b.setAttribute("aria-pressed", String(on0));
      });
      barEl.hidden = false;
      positionBar(rc);
    };

    if (window.visualViewport) {
      on(window.visualViewport, "resize", () => { if (!barEl.hidden) updateFloatingBar(); });
      on(window.visualViewport, "scroll", () => { if (!barEl.hidden) updateFloatingBar(); });
    }

    let findMatches = [];
    let findCur = -1;
    let findCase = false;
    let findWord = false;

    const findIn = mk("input", { type: "text", class: "tp-find-in", "aria-label": T("尋找", "Find") });
    const repIn = mk("input", { type: "text", class: "tp-find-in", "aria-label": T("取代", "Replace") });
    const findCnt = mk("span", { class: "tp-find-cnt", role: "status", "aria-live": "polite" }, "0 / 0");
    const caseBtn = mk("button", { type: "button", class: "tp-sm-btn", title: T("區分大小寫", "Match case"), "aria-pressed": "false", onclick: () => {
      findCase = !findCase;
      caseBtn.classList.toggle("on", findCase);
      caseBtn.setAttribute("aria-pressed", String(findCase));
      runFind(false);
    } }, "Aa");
    const wordBtn = mk("button", { type: "button", class: "tp-sm-btn", title: T("全字拼寫須相符", "Whole word"), "aria-pressed": "false", onclick: () => {
      findWord = !findWord;
      wordBtn.classList.toggle("on", findWord);
      wordBtn.setAttribute("aria-pressed", String(findWord));
      runFind(false);
    } }, "W");

    const clearHighlights = () => {
      if (typeof CSS !== "undefined" && CSS.highlights) {
        CSS.highlights.delete("tp-find");
        CSS.highlights.delete("tp-find-cur");
      }
    };

    const paintFindHighlights = () => {
      clearHighlights();
      if (typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") return;
      const all = [];
      let curR = null;
      for (let i = 0; i < findMatches.length; i++) {
        const m = findMatches[i];
        if (m.kind !== "text" && m.kind !== "cell") continue;
        const container = m.kind === "text"
          ? getEdForBlock(m.id)
          : blockEls.get(m.id)?.querySelector(`.tp-cell[data-r="${m.r}"][data-c="${m.c}"]`);
        if (!container) continue;
        try {
          const p1 = offsetToPoint(container, m.start);
          const p2 = offsetToPoint(container, m.end);
          const rg = document.createRange();
          rg.setStart(p1.node, p1.offset);
          rg.setEnd(p2.node, p2.offset);
          all.push(rg);
          if (i === findCur) curR = rg;
        } catch {}
      }
      if (all.length) CSS.highlights.set("tp-find", new Highlight(...all));
      if (curR) CSS.highlights.set("tp-find-cur", new Highlight(curR));
    };

    const jumpToFindMatch = (idx) => {
      if (!findMatches.length) { findCur = -1; findCnt.textContent = "0 / 0"; clearHighlights(); return; }
      findCur = (idx + findMatches.length) % findMatches.length;
      findCnt.textContent = `${findCur + 1} / ${findMatches.length}`;
      const m = findMatches[findCur];
      const el = blockEls.get(m.id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
      paintFindHighlights();
    };

    const buildFindRe = (q) => {
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(findWord ? `\\b${esc}\\b` : esc, findCase ? "g" : "gi");
    };

    const runFind = (jump = true) => {
      const q = findIn.value;
      findMatches = [];
      if (!q) { findCur = -1; findCnt.textContent = "0 / 0"; clearHighlights(); return; }
      const re = buildFindRe(q);
      const scanStr = (str, meta) => {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(str))) {
          if (!m[0].length) { re.lastIndex++; continue; }
          findMatches.push({ ...meta, start: m.index, end: m.index + m[0].length });
        }
      };
      for (let i = 0; i < doc.blocks.length; i++) {
        const b = doc.blocks[i];
        if (TEXT_TYPES.has(b.t)) {
          let pos = 0;
          for (let k = 0; k < b.r.length; k++) {
            const r = b.r[k];
            if (r.m !== undefined) { pos += 1; continue; }
            re.lastIndex = 0;
            let m;
            while ((m = re.exec(r.s))) {
              if (!m[0].length) { re.lastIndex++; continue; }
              findMatches.push({ kind: "text", id: b.id, start: pos + m.index, end: pos + m.index + m[0].length });
            }
            pos += r.s.length;
          }
        } else if (b.t === "code") scanStr(b.text, { kind: "code", id: b.id });
        else if (b.t === "math") scanStr(b.tex, { kind: "math", id: b.id });
        else if (b.t === "table") {
          for (let r = 0; r < b.rows.length; r++) {
            for (let c = 0; c < b.rows[r].length; c++) {
              let pos = 0;
              const rs = b.rows[r][c];
              for (let k = 0; k < rs.length; k++) {
                if (rs[k].m !== undefined) { pos += 1; continue; }
                re.lastIndex = 0;
                let m;
                while ((m = re.exec(rs[k].s))) {
                  if (!m[0].length) { re.lastIndex++; continue; }
                  findMatches.push({ kind: "cell", id: b.id, r, c, start: pos + m.index, end: pos + m.index + m[0].length });
                }
                pos += rs[k].s.length;
              }
            }
          }
        } else if (b.t === "img") scanStr(b.caption, { kind: "cap", id: b.id });
      }
      if (!findMatches.length) { findCur = -1; findCnt.textContent = "0 / 0"; clearHighlights(); return; }
      if (jump || findCur < 0 || findCur >= findMatches.length) jumpToFindMatch(0);
      else jumpToFindMatch(findCur);
    };

    const applyReplaceAt = (m, rep) => {
      const b = doc.blocks[findIdx(m.id)];
      if (!b) return;
      if (m.kind === "text") {
        const marks = getActiveMarks(b.r, m.start, m.end);
        b.r = replaceRunsRange(b.r, m.start, m.end, rep ? [{ ...marks, s: rep }] : []);
        const ed = getEdForBlock(b.id);
        if (ed) renderRunsInto(ed, b.r);
      } else if (m.kind === "code") {
        b.text = b.text.slice(0, m.start) + rep + b.text.slice(m.end);
        rebuildSingleBlock(b);
      } else if (m.kind === "math") {
        b.tex = b.tex.slice(0, m.start) + rep + b.tex.slice(m.end);
        rebuildSingleBlock(b);
      } else if (m.kind === "cell") {
        const rs = b.rows[m.r][m.c];
        const marks = getActiveMarks(rs, m.start, m.end);
        b.rows[m.r][m.c] = replaceRunsRange(rs, m.start, m.end, rep ? [{ ...marks, s: rep }] : []);
        const cell = blockEls.get(b.id)?.querySelector(`.tp-cell[data-r="${m.r}"][data-c="${m.c}"]`);
        if (cell) renderRunsInto(cell, b.rows[m.r][m.c]);
      } else if (m.kind === "cap") {
        b.caption = b.caption.slice(0, m.start) + rep + b.caption.slice(m.end);
        const inp = blockEls.get(b.id)?.querySelector(".tp-img-cap");
        if (inp) inp.value = b.caption;
      }
      recalcBlockCount(b);
    };

    const replaceOne = () => {
      if (findCur < 0 || !findMatches[findCur]) return;
      pushUndo(true);
      applyReplaceAt(findMatches[findCur], repIn.value);
      refreshOutline();
      scheduleChanged();
      runFind(false);
    };
    const replaceAll = () => {
      if (!findMatches.length) return;
      pushUndo(true);
      const rep = repIn.value;
      for (let i = findMatches.length - 1; i >= 0; i--) applyReplaceAt(findMatches[i], rep);
      refreshOutline();
      scheduleChanged();
      runFind(false);
    };

    const closeFind = () => {
      findBar.hidden = true;
      clearHighlights();
      blocksEl.focus({ preventScroll: true });
    };
    const openFind = () => {
      findBar.hidden = false;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && blocksEl.contains(sel.anchorNode)) {
        const t = sel.toString().trim();
        if (t && !t.includes("\n") && t.length <= 80) findIn.value = t;
      }
      findIn.focus();
      findIn.select();
      runFind(true);
    };

    findIn.addEventListener("input", () => runFind(true));
    findIn.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); jumpToFindMatch(findCur + (e.shiftKey ? -1 : 1)); }
      else if (e.key === "Escape") { e.preventDefault(); closeFind(); }
    });
    repIn.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); replaceOne(); }
      else if (e.key === "Escape") { e.preventDefault(); closeFind(); }
    });

    const findBar = mk("div", { class: "tp-find", role: "search", "aria-label": T("尋找與取代", "Find and replace"), hidden: true },
      mk("div", { class: "tp-find-row" },
        findIn, caseBtn, wordBtn, findCnt,
        mk("button", { type: "button", class: "tp-sm-btn", "aria-label": T("上一個", "Previous"), onclick: () => jumpToFindMatch(findCur - 1) }, "↑"),
        mk("button", { type: "button", class: "tp-sm-btn", "aria-label": T("下一個", "Next"), onclick: () => jumpToFindMatch(findCur + 1) }, "↓"),
        mk("button", { type: "button", class: "tp-sm-btn", "aria-label": T("關閉尋找", "Close find"), onclick: closeFind }, typeof icon === "function" ? icon("close") : "×")
      ),
      mk("div", { class: "tp-find-row" },
        repIn,
        mk("button", { type: "button", class: "tp-sm-btn", onclick: replaceOne }, T("取代", "Replace")),
        mk("button", { type: "button", class: "tp-sm-btn", onclick: replaceAll }, T("全部取代", "Replace all"))
      )
    );

    const printTitleEl = mk("h1", { class: "tp-print-title" });
    const outlineList = mk("div", { class: "tp-toc-list" });
    const outlineRail = mk("aside", { class: "tp-toc-rail", "aria-label": T("大綱目錄", "Outline") },
      mk("div", { class: "tp-toc-head" }, T("目錄", "Contents")),
      outlineList
    );
    const blocksEl = mk("div", {
      class: "tp-blocks",
      contenteditable: "true",
      role: "textbox",
      "aria-multiline": "true",
      "aria-label": T("筆記內容", "Note content"),
      spellcheck: "true",
    });
    const colEl = mk("div", { class: "tp-col" }, blocksEl);
    const mainEl = mk("main", { class: "tp-main" }, colEl);
    const bodyEl = mk("div", { class: "tp-body" }, outlineRail, mainEl);
    const footCount = mk("span", { class: "tp-foot-cnt", role: "status" });
    const wideBtn = mk("button", {
      type: "button",
      class: "tp-sm-btn",
      "aria-pressed": "false",
      onclick: () => {
        wideMode = !wideMode;
        root.classList.toggle("wide", wideMode);
        wideBtn.classList.toggle("on", wideMode);
        wideBtn.setAttribute("aria-pressed", String(wideMode));
      },
    }, T("寬版", "Wide"));
    const footEl = mk("footer", { class: "tp-foot" }, footCount, wideBtn);
    const popEl = mk("div", { class: "tp-pop", role: "listbox", hidden: true });
    const dropLine = mk("div", { class: "tp-drop-line", hidden: true });
    const root = mk("div", { class: "tp-root", role: "region", "aria-label": T("編輯器", "Editor") },
      printTitleEl, findBar, bodyEl, footEl, barEl, popEl, dropLine
    );

    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        for (let i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          const el = entries[i].target;
          io.unobserve(el);
          const b = doc.blocks[findIdx(el.dataset.id)];
          if (!b) continue;
          if (b.t === "math") renderMathPreview(el, b);
          else if (b.t === "img") loadImgInto(el.querySelector("img"), b.f);
        }
      }, { root: mainEl, rootMargin: "300px 0px" });
    }

    const initFrag = document.createDocumentFragment();
    for (let i = 0; i < doc.blocks.length; i++) initFrag.appendChild(renderBlockDom(doc.blocks[i]));
    blocksEl.appendChild(initFrag);
    host.replaceChildren(root);
    let lastAt = "";
    on(document, "selectionchange", () => {
      const a = window.getSelection()?.anchorNode;
      const b = (a?.nodeType === 1 ? a : a?.parentElement)?.closest?.(".tp-blk");
      if (b && root.contains(b)) lastAt = b.dataset.id;
    });
    recalcAllCounts();
    refreshOlNumbers();
    refreshOutline();

    on(mainEl, "scroll", () => {
      if (!rafOutline) rafOutline = requestAnimationFrame(updateActiveHeading);
    }, { passive: true });

    let composingTarget = null;
    on(blocksEl, "compositionstart", (e) => {
      composing = true;
      composingTarget = e.target;
      const info = getSelectionInfo();
      composingBlockId = info && !info.inCell ? info.startId : null;
      barEl.hidden = true;
    });
    on(blocksEl, "compositionend", (e) => {
      composing = false;
      const cid = composingBlockId;
      const ct = composingTarget || e.target;
      composingBlockId = null;
      composingTarget = null;
      queueMicrotask(() => {
        if (closed) return;
        if (ct && ct.classList?.contains("tp-code-ta")) {
          const blkEl = ct.closest(".tp-blk");
          const b = blkEl ? doc.blocks[findIdx(blkEl.dataset.id)] : null;
          if (b && b.t === "code" && ct.value !== b.text) ct.dispatchEvent(new Event("input"));
          return;
        }
        const cell = ct && ct.closest?.(".tp-cell");
        if (cell) {
          const blkEl = cell.closest(".tp-blk");
          const b = blkEl ? doc.blocks[findIdx(blkEl.dataset.id)] : null;
          if (b && b.t === "table") {
            const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
            const next = readRunsFrom(cell);
            if (JSON.stringify(next) !== JSON.stringify(b.rows[r]?.[c])) cell.dispatchEvent(new Event("input"));
          }
          return;
        }
        const info = getSelectionInfo();
        const id = cid || (info && !info.inCell ? info.startId : "");
        if (!id) return;
        const idx = findIdx(id);
        if (idx < 0) return;
        const b = doc.blocks[idx];
        if (!TEXT_TYPES.has(b.t)) return;
        const ed = getEdForBlock(b.id);
        if (!ed) return;
        pushUndo(false, b.id, false);
        b.r = readRunsFrom(ed);
        leaveMark(b, ed);
        recalcBlockCount(b);
        if (b.t === "h1" || b.t === "h2" || b.t === "h3") refreshOutline();
        scheduleChanged();
        checkPopTriggersInBlock(b, ed);
      });
    });

    on(blocksEl, "beforeinput", (e) => {
      if (composing || e.isComposing) return;
      const info = getSelectionInfo();
      if (!info || info.inCell) return;
      if (info.startIdx !== info.endIdx) {
        if (e.inputType === "insertText" || e.inputType === "insertReplacementText") {
          e.preventDefault();
          lastAuto = null;
          deleteMultiBlockRange(info, e.data || "");
          return;
        }
        if (e.inputType === "insertLineBreak") {
          e.preventDefault();
          lastAuto = null;
          deleteMultiBlockRange(info, "\n");
          return;
        }
        if (e.inputType === "insertParagraph") {
          e.preventDefault();
          lastAuto = null;
          deleteMultiBlockRange(info, "");
          blocksEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
          return;
        }
        if (e.inputType.startsWith("delete")) {
          e.preventDefault();
          lastAuto = null;
          deleteMultiBlockRange(info, "");
          return;
        }
      }
      const b = doc.blocks[info.startIdx];
      if (!b || !TEXT_TYPES.has(b.t)) return;
      if (e.inputType === "insertParagraph") {
        e.preventDefault();
        blocksEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
        return;
      }
      if (e.inputType === "insertLineBreak") {
        e.preventDefault();
        blocksEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, cancelable: true }));
        return;
      }
      if (info.collapsed && ((e.inputType === "deleteContentBackward" && lastAuto && info.startId === lastAuto.afterBlockId && info.start === lastAuto.afterOffset) || (info.start === 0 && /^delete.*Backward$/.test(e.inputType)))) {
        e.preventDefault();
        blocksEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", cancelable: true }));
        return;
      }
      if (info.collapsed && info.start >= runsLen(b.r) && /^delete.*Forward$/.test(e.inputType)) {
        e.preventDefault();
        blocksEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", cancelable: true }));
      }
    });

    on(blocksEl, "input", (e) => {
      if (composing || e.isComposing) return;
      const info = getSelectionInfo();
      if (!info || info.inCell) return;
      const b = doc.blocks[info.startIdx];
      if (!b || !TEXT_TYPES.has(b.t)) return;
      const ed = getEdForBlock(b.id);
      if (!ed) return;
      lastAuto = null;
      const wordBreak = typeof e.data === "string" && /\s/.test(e.data);
      pushUndo(false, b.id, wordBreak);
      b.r = readRunsFrom(ed);
      leaveMark(b, ed);
      recalcBlockCount(b);
      if (b.t === "h1" || b.t === "h2" || b.t === "h3") refreshOutline();
      scheduleChanged();
      if (e.inputType === "insertText") {
        if (tryBlockPrefixShortcut(b, ed)) return;
        if (tryInlineShortcutsIn(ed, b.r, (newRuns, newOff) => {
          b.r = newRuns;
          renderRunsInto(ed, newRuns);
          setCaretIn(ed, newOff);
          recalcBlockCount(b);
          scheduleChanged();
        })) return;
      }
      checkPopTriggersInBlock(b, ed);
    });

    on(blocksEl, "click", (e) => {
      const refEl = e.target.closest?.(".tp-ref");
      if (refEl) {
        e.preventDefault();
        jumpToRef(refEl.dataset.ref || "");
        return;
      }
      const nlink = e.target.closest?.(".tp-nlink");
      if (nlink) {
        e.preventDefault();
        if (openNote && nlink.dataset.n) openNote(nlink.dataset.n);
        return;
      }
      const im = e.target.closest?.(".tp-imath");
      if (im) {
        e.preventDefault();
        const container = im.closest(".tp-cell, .tp-ed");
        const blkEl = im.closest(".tp-blk");
        if (!container || !blkEl) return;
        const b = doc.blocks[findIdx(blkEl.dataset.id)];
        if (!b) return;
        const off = pointToOffset(container, im, 0);
        openInlineMathEditor(im, container, (val) => {
          pushUndo(true);
          if (b.t === "table") {
            const r = Number(container.dataset.r), c = Number(container.dataset.c);
            b.rows[r][c] = replaceRunsRange(b.rows[r][c], off, off + 1, val ? [{ m: val }] : []);
            renderRunsInto(container, b.rows[r][c]);
            setCaretIn(container, off + (val ? 1 : 0));
          } else if (TEXT_TYPES.has(b.t)) {
            b.r = replaceRunsRange(b.r, off, off + 1, val ? [{ m: val }] : []);
            renderRunsInto(container, b.r);
            focusBlock(b.id, off + (val ? 1 : 0));
          }
          recalcBlockCount(b);
          scheduleChanged();
        });
        return;
      }
      const aEl = e.target.closest?.("a");
      if (aEl && (e.ctrlKey || e.metaKey)) {
        const href = safeUrl(aEl.getAttribute("href") || "");
        if (href) { e.preventDefault(); window.open(href, "_blank", "noopener,noreferrer"); }
      }
    });

    on(blocksEl, "keydown", (e) => {
      if (composing || e.isComposing) return;
      if (activePop && handlePopKey(e)) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && !e.altKey) {
        if (key === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
        if (key === "y" || (key === "z" && e.shiftKey)) { e.preventDefault(); doRedo(); return; }
        if (key === "f" || key === "h") { e.preventDefault(); openFind(); return; }
        if (key === "v" && e.shiftKey) { pastePlainNext = true; return; }
      }

      const info = getSelectionInfo();
      if (!info || info.inCell) return;
      const b = doc.blocks[info.startIdx];
      if (!b) return;

      if (mod && !e.altKey) {
        if (key === "b") { e.preventDefault(); toggleMarkOnSelection("b", true); return; }
        if (key === "i") { e.preventDefault(); toggleMarkOnSelection("i", true); return; }
        if (key === "u") { e.preventDefault(); toggleMarkOnSelection("u", true); return; }
        if (key === "x" && e.shiftKey) { e.preventDefault(); toggleMarkOnSelection("x", true); return; }
        if (key === "e") { e.preventDefault(); toggleMarkOnSelection("k", true); return; }
        if (key === "k") { e.preventDefault(); triggerLinkFromSelection(); return; }
        if (key === "m") { e.preventDefault(); triggerFormulaShortcut(); return; }
        if (key === "d") { e.preventDefault(); duplicateBlock(b.id); return; }
        if (key === "0") { e.preventDefault(); turnBlockTo(b.id, "p"); return; }
        if (key === "1") { e.preventDefault(); turnBlockTo(b.id, b.t === "h1" ? "p" : "h1"); return; }
        if (key === "2") { e.preventDefault(); turnBlockTo(b.id, b.t === "h2" ? "p" : "h2"); return; }
        if (key === "3") { e.preventDefault(); turnBlockTo(b.id, b.t === "h3" ? "p" : "h3"); return; }
        if (e.shiftKey && (e.code === "Digit7" || key === "7" || key === "&")) { e.preventDefault(); turnBlockTo(b.id, b.t === "ol" ? "p" : "ol"); return; }
        if (e.shiftKey && (e.code === "Digit8" || key === "8" || key === "*")) { e.preventDefault(); turnBlockTo(b.id, b.t === "ul" ? "p" : "ul"); return; }
        if (e.shiftKey && (e.code === "Digit9" || key === "9" || key === "(")) { e.preventDefault(); turnBlockTo(b.id, b.t === "todo" ? "p" : "todo"); return; }
        if (e.key === "Enter" && b.t === "todo") {
          e.preventDefault();
          pushUndo(true);
          b.done = !b.done;
          rebuildSingleBlock(b);
          scheduleChanged();
          focusBlock(b.id, info.start);
          return;
        }
      }

      if (e.altKey && !mod) {
        if (e.key === "=" || e.code === "Equal") { e.preventDefault(); triggerFormulaShortcut(); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); moveBlock(b.id, -1); return; }
        if (e.key === "ArrowDown") { e.preventDefault(); moveBlock(b.id, 1); return; }
      }

      if (e.key === "Tab" && LIST_TYPES.has(b.t)) {
        e.preventDefault();
        const nextIn = clampInt(b.in + (e.shiftKey ? -1 : 1), 0, 5);
        if (nextIn !== b.in) {
          pushUndo(true);
          b.in = nextIn;
          const el = blockEls.get(b.id);
          if (el) el.dataset.in = String(nextIn);
          refreshOlNumbers();
          scheduleChanged();
        }
        return;
      }

      if (e.key === "Enter" && !e.shiftKey && TEXT_TYPES.has(b.t)) {
        e.preventDefault();
        lastAuto = null;
        if (info.startIdx !== info.endIdx) deleteMultiBlockRange(info, "");
        const curInfo = getSelectionInfo() || info;
        const curB = doc.blocks[curInfo.startIdx];
        const rawText = runsPlain(curB.r).trim();

        if (curB.t === "p" && rawText === "$$") {
          const prevSnap = { blocks: doc.blocks.map(cloneBlock), sel: captureSel() };
          pushUndo(true);
          const mb = { id: curB.id, t: "math", tex: "", label: "" };
          doc.blocks[curInfo.startIdx] = mb;
          rebuildSingleBlock(mb);
          recalcBlockCount(mb);
          refreshMathNumbers();
          scheduleChanged();
          lastAuto = { prevSnap, afterBlockId: mb.id, afterOffset: 0 };
          openMathBlockEditor(blockEls.get(mb.id), mb);
          return;
        }
        if (curB.t === "p" && /^```([a-zA-Z0-9_+-]*)$/.test(rawText)) {
          const lang = normLang(/^```([a-zA-Z0-9_+-]*)$/.exec(rawText)[1]);
          const prevSnap = { blocks: doc.blocks.map(cloneBlock), sel: captureSel() };
          pushUndo(true);
          const cb = { id: curB.id, t: "code", lang, text: "" };
          doc.blocks[curInfo.startIdx] = cb;
          rebuildSingleBlock(cb);
          recalcBlockCount(cb);
          scheduleChanged();
          lastAuto = { prevSnap, afterBlockId: cb.id, afterOffset: 0 };
          focusBlock(cb.id, 0);
          return;
        }

        if (curB.r.length === 0 && (LIST_TYPES.has(curB.t) || curB.t === "quote" || curB.t === "note")) {
          if (LIST_TYPES.has(curB.t) && curB.in > 0) {
            pushUndo(true);
            curB.in -= 1;
            const el = blockEls.get(curB.id);
            if (el) el.dataset.in = String(curB.in);
            refreshOlNumbers();
            scheduleChanged();
          } else {
            turnBlockTo(curB.id, "p");
          }
          return;
        }

        pushUndo(true);
        const before = sliceRuns(curB.r, 0, curInfo.start);
        const after = sliceRuns(curB.r, curInfo.end, runsLen(curB.r));
        curB.r = before;
        const ed = getEdForBlock(curB.id);
        if (ed) renderRunsInto(ed, curB.r);
        recalcBlockCount(curB);

        const nextType = LIST_TYPES.has(curB.t) ? curB.t : "p";
        const nextBlock = cleanBlock({
          id: mkId(),
          t: nextType,
          r: after,
          in: LIST_TYPES.has(curB.t) ? curB.in : 0,
          done: false,
        }, new Set());
        insertBlockAfter(curB.id, nextBlock);
        focusBlock(nextBlock.id, 0);
        return;
      }

      if (e.key === "Enter" && e.shiftKey && TEXT_TYPES.has(b.t)) {
        e.preventDefault();
        pushUndo(true);
        b.r = replaceRunsRange(b.r, info.start, info.end, [{ s: "\n" }]);
        const ed = getEdForBlock(b.id);
        if (ed) renderRunsInto(ed, b.r);
        recalcBlockCount(b);
        scheduleChanged();
        focusBlock(b.id, info.start + 1);
        return;
      }

      if (e.key === "Backspace") {
        if (lastAuto && info.collapsed && info.startId === lastAuto.afterBlockId && info.start === lastAuto.afterOffset) {
          e.preventDefault();
          const snap = lastAuto.prevSnap;
          lastAuto = null;
          applySnapshot(snap);
          return;
        }
        lastAuto = null;
        if (info.startIdx !== info.endIdx) {
          e.preventDefault();
          deleteMultiBlockRange(info, "");
          return;
        }
        if (info.collapsed && info.start === 0 && TEXT_TYPES.has(b.t)) {
          if (LIST_TYPES.has(b.t) && b.in > 0) {
            e.preventDefault();
            pushUndo(true);
            b.in -= 1;
            const el = blockEls.get(b.id);
            if (el) el.dataset.in = String(b.in);
            refreshOlNumbers();
            scheduleChanged();
            return;
          }
          if (b.t !== "p") {
            e.preventDefault();
            turnBlockTo(b.id, "p");
            return;
          }
          if (info.startIdx > 0) {
            e.preventDefault();
            const prev = doc.blocks[info.startIdx - 1];
            if (TEXT_TYPES.has(prev.t)) {
              pushUndo(true);
              const joinOff = runsLen(prev.r);
              prev.r = mergeRuns([...prev.r, ...b.r]);
              const ped = getEdForBlock(prev.id);
              if (ped) renderRunsInto(ped, prev.r);
              recalcBlockCount(prev);
              doc.blocks.splice(info.startIdx, 1);
              blockEls.get(b.id)?.remove();
              blockEls.delete(b.id);
              removeBlockCount(b.id);
              refreshOlNumbers();
              refreshOutline();
              scheduleChanged();
              focusBlock(prev.id, joinOff);
            } else if (prev.t === "hr" || prev.t === "toc") {
              deleteBlock(prev.id);
              focusBlock(b.id, 0);
            } else if (b.r.length === 0) {
              deleteBlock(b.id);
              focusBlock(prev.id, -1);
            } else {
              focusBlock(prev.id, -1);
            }
            return;
          }
        }
      }

      if (e.key === "Delete") {
        lastAuto = null;
        if (info.startIdx !== info.endIdx) {
          e.preventDefault();
          deleteMultiBlockRange(info, "");
          return;
        }
        if (info.collapsed && TEXT_TYPES.has(b.t) && info.start >= runsLen(b.r) && info.startIdx < doc.blocks.length - 1) {
          const nxt = doc.blocks[info.startIdx + 1];
          if (TEXT_TYPES.has(nxt.t)) {
            e.preventDefault();
            pushUndo(true);
            const curOff = runsLen(b.r);
            b.r = mergeRuns([...b.r, ...nxt.r]);
            const ed = getEdForBlock(b.id);
            if (ed) renderRunsInto(ed, b.r);
            recalcBlockCount(b);
            doc.blocks.splice(info.startIdx + 1, 1);
            blockEls.get(nxt.id)?.remove();
            blockEls.delete(nxt.id);
            removeBlockCount(nxt.id);
            refreshOlNumbers();
            refreshOutline();
            scheduleChanged();
            focusBlock(b.id, curOff);
          } else if (nxt.t === "hr" || nxt.t === "toc") {
            e.preventDefault();
            deleteBlock(nxt.id);
            focusBlock(b.id, info.start);
          }
        }
      }
    });

    const serializeSelectionForClipboard = (info) => {
      if (info.inCell) {
        const b = doc.blocks[findIdx(info.blockId)];
        if (!b || b.t !== "table") return null;
        const a = Math.min(info.start, info.end), z = Math.max(info.start, info.end);
        const sub = sliceRuns(b.rows[info.row][info.col], a, z);
        return { blocks: [{ id: mkId(), t: "p", r: sub }], plain: runsPlain(sub), html: runsToHtml(sub, mathMap) };
      }
      const sIdx = Math.min(info.startIdx, info.endIdx);
      const eIdx = Math.max(info.startIdx, info.endIdx);
      const sOff = info.startIdx <= info.endIdx ? info.start : info.end;
      const eOff = info.startIdx <= info.endIdx ? info.end : info.start;
      const slice = [];
      for (let i = sIdx; i <= eIdx; i++) {
        const b = cloneBlock(doc.blocks[i]);
        if (TEXT_TYPES.has(b.t)) {
          const a = i === sIdx ? sOff : 0;
          const z = i === eIdx ? eOff : runsLen(b.r);
          b.r = sliceRuns(b.r, a, z);
        }
        slice.push(b);
      }
      if (slice.length === 1 && slice[0].t === "table") {
        return { blocks: slice, plain: tableToTsv(slice[0]), html: tableToHtml(slice[0], mathMap) };
      }
      const htmlParts = slice.map((b) => (b.t === "table" ? tableToHtml(b, mathMap) : TEXT_TYPES.has(b.t) ? `<p>${runsToHtml(b.r, mathMap)}</p>` : `<p>${escHtml(blockPlain(b))}</p>`));
      return { blocks: slice, plain: slice.map(blockPlain).join("\n"), html: htmlParts.join("") };
    };

    on(blocksEl, "copy", (e) => {
      const info = getSelectionInfo();
      if (!info || info.collapsed) return;
      const data = serializeSelectionForClipboard(info);
      if (!data) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", data.plain);
      e.clipboardData.setData("text/html", data.html);
      e.clipboardData.setData("application/x-alphabook-blocks", JSON.stringify(data.blocks));
    });

    on(blocksEl, "cut", (e) => {
      const info = getSelectionInfo();
      if (!info || info.collapsed) return;
      const data = serializeSelectionForClipboard(info);
      if (!data) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", data.plain);
      e.clipboardData.setData("text/html", data.html);
      e.clipboardData.setData("application/x-alphabook-blocks", JSON.stringify(data.blocks));
      if (info.inCell) {
        const b = doc.blocks[findIdx(info.blockId)];
        if (!b || b.t !== "table") return;
        const a = Math.min(info.start, info.end), z = Math.max(info.start, info.end);
        pushUndo(true);
        b.rows[info.row][info.col] = replaceRunsRange(b.rows[info.row][info.col], a, z, []);
        renderRunsInto(info.cellEl, b.rows[info.row][info.col]);
        setCaretIn(info.cellEl, a);
        recalcBlockCount(b);
        scheduleChanged();
      } else if (info.startIdx !== info.endIdx) {
        deleteMultiBlockRange(info, "");
      } else {
        const b = doc.blocks[info.startIdx];
        if (!b || !TEXT_TYPES.has(b.t)) return;
        const a = Math.min(info.start, info.end), z = Math.max(info.start, info.end);
        pushUndo(true);
        b.r = replaceRunsRange(b.r, a, z, []);
        const ed = getEdForBlock(b.id);
        if (ed) renderRunsInto(ed, b.r);
        recalcBlockCount(b);
        scheduleChanged();
        focusBlock(b.id, a);
      }
    });

    on(blocksEl, "paste", async (e) => {
      const info = getSelectionInfo();
      if (!info || info.inCell) return;
      const plainOnly = pastePlainNext;
      pastePlainNext = false;
      const cd = e.clipboardData;
      if (!cd) return;

      if (!plainOnly && cd.files && cd.files.length) {
        const imgFiles = [...cd.files].filter((f) => f.type?.startsWith("image/"));
        if (imgFiles.length) {
          e.preventDefault();
          await insertImageFiles(imgFiles);
          return;
        }
      }

      const rawInternal = !plainOnly ? cd.getData("application/x-alphabook-blocks") : "";
      if (rawInternal) {
        try {
          const parsed = JSON.parse(rawInternal);
          if (Array.isArray(parsed) && parsed.length) {
            e.preventDefault();
            insertBlocksAtSelection(parsed);
            return;
          }
        } catch {}
      }

      const html = !plainOnly ? cd.getData("text/html") : "";
      const txt = cd.getData("text/plain") || "";

      if (plainOnly) {
        e.preventDefault();
        if (!txt) return;
        const lines = txt.replace(/\r\n?/g, "\n").split("\n");
        insertBlocksAtSelection(lines.map((l) => ({ id: mkId(), t: "p", r: l ? [{ s: l }] : [] })));
        return;
      }

      if (html) {
        e.preventDefault();
        const parsedBlocks = await parseHtmlPaste(html);
        if (parsedBlocks.length) {
          insertBlocksAtSelection(parsedBlocks);
          return;
        }
      }

      if (txt) {
        e.preventDefault();
        const tsv = parseTsv(txt);
        if (tsv) {
          insertBlocksAtSelection([tsv]);
          return;
        }
        if (txt.includes("\n")) {
          const mdDoc = fromMarkdown(txt);
          insertBlocksAtSelection(mdDoc.blocks);
        } else {
          insertBlocksAtSelection([{ id: mkId(), t: "p", r: [{ s: txt }] }]);
        }
      }
    });

    on(blocksEl, "dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        root.classList.add("tp-dragover");
      }
    });
    on(blocksEl, "dragleave", () => root.classList.remove("tp-dragover"));
    on(blocksEl, "drop", async (e) => {
      root.classList.remove("tp-dragover");
      const fl = e.dataTransfer?.files;
      if (fl && fl.length) {
        const imgs = [...fl].filter((f) => f.type?.startsWith("image/"));
        if (imgs.length) {
          e.preventDefault();
          await insertImageFiles(imgs);
        }
      }
    });

    on(document, "selectionchange", () => {
      if (closed) return;
      updateFloatingBar();
    });
    on(document, "pointerdown", (e) => {
      if (fallbackMenu && !fallbackMenu.contains(e.target)) closeFallbackMenu();
      if (inlineMathPop && !inlineMathPop.contains(e.target) && !popEl.contains(e.target) && !e.target.closest(".veil")) closeInlineMathPop();
      if (linkPop && !linkPop.contains(e.target)) closeLinkPop();
      if (!popEl.hidden && !popEl.contains(e.target)) closePop();
    });
    on(window, "keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && root.contains(document.activeElement)) {
        e.preventDefault();
        openFind();
      }
    });

    const getTitle = () => {
      const firstH1 = doc.blocks.find((b) => b.t === "h1");
      return (firstH1 ? runsPlain(firstH1.r).trim() : "") || T("筆記", "note");
    };

    const exportAs = (kind) => {
      const k = String(kind || "md").toLowerCase();
      const title = getTitle();
      const base = title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 64) || "note";
      if (k === "print" || k === "pdf") { doPrint(); return ""; }
      if (k === "tex" || k === "latex") {
        const out = toTex(doc, title);
        give?.(new Blob([out], { type: "application/x-tex;charset=utf-8" }), base + ".tex");
        return out;
      }
      if (k === "html") {
        const out = toHtmlDocument(doc, title);
        give?.(new Blob([out], { type: "text/html;charset=utf-8" }), base + ".html");
        return out;
      }
      if (k === "txt" || k === "plain") {
        const out = plain(doc);
        give?.(new Blob([out], { type: "text/plain;charset=utf-8" }), base + ".txt");
        return out;
      }
      if (k === "json") {
        const out = JSON.stringify(doc, null, 2);
        give?.(new Blob([out], { type: "application/json;charset=utf-8" }), base + ".json");
        return out;
      }
      const out = toMarkdown(doc);
      give?.(new Blob([out], { type: "text/markdown;charset=utf-8" }), base + ".md");
      return out;
    };

    const doPrint = () => {
      refreshPrintTitle();
      window.print();
    };

    const doClose = () => {
      if (closed) return;
      closeInlineMathPop();
      closed = true;
      emitChanged();
      if (changeTimer) { clearTimeout(changeTimer); changeTimer = null; }
      if (rafOutline) { cancelAnimationFrame(rafOutline); rafOutline = 0; }
      if (io) { io.disconnect(); io = null; }
      clearHighlights();
      closePop();
      closeLinkPop();
      closeFallbackMenu();
      shut?.();
      for (const fn of cleanups.splice(0)) fn();
      host.replaceChildren();
    };

    return {
      get doc() { return cloneDoc(doc); },
      focus() { if (doc.blocks.length) focusBlock(doc.blocks[0].id, 0); },
      find: openFind,
      close: doClose,
      print: doPrint,
      exportAs,
      insert: (list) => {
        if (!getSelectionInfo() || getSelectionInfo().inCell) {
          const at = findIdx(lastAt);
          const p = { id: mkId(), t: "p", r: [] };
          insertBlockAfter(doc.blocks[at < 0 ? doc.blocks.length - 1 : at].id, p);
          focusBlock(p.id, 0);
        }
        insertBlocksAtSelection(list.map((b) => cleanBlock({ ...b, id: mkId() }, new Set())));
      },
      caret: () => { const i = getSelectionInfo(); return i && !i.inCell ? { id: i.startId, start: i.start } : { id: lastAt || doc.blocks[0].id, start: 0 }; },
      focusAt: (id, at) => { const b = doc.blocks[findIdx(id)] || doc.blocks[doc.blocks.length - 1]; focusBlock(b.id, TEXT_TYPES.has(b.t) ? Math.min(at, runsLen(b.r)) : 0); },
      selected: () => String(window.getSelection() || ""),
      replace: (d) => { pushUndo(true); applySnapshot({ blocks: clean(d).blocks, sel: null }); },
    };
  };

  return { open, plain, fromMarkdown, toMarkdown, toTex, clean };
};
if (typeof module !== "undefined" && module.exports) module.exports = Typing;
