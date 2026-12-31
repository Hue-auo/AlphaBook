// tidy-page.js — Automatic layout & tidying for handwritten and mixed A4 pages (AlphaBook module)
// Pure computation engine (Core) runs in Node and Browser; UI layer integrates with AlphaBook host helpers.
"use strict";

const TidyPage = (() => {
  const A4 = [794, 1123];
  const MARGIN_X = 44;
  const MARGIN_Y = 48;
  const GAP_X = 20;
  const GAP_Y = 14;
  const EPS = 1e-6;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, fb = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fb);
  const median = (arr) => {
    if (!arr || !arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length & 1 ? s[m] : (s[m - 1] + s[m]) * 0.5;
  };

  // =========================================================================
  // 1.1 INK PACK / UNPACK & SAFE JSON SANITIZATION
  // =========================================================================
  const b64Encode = (str) => {
    if (typeof btoa === "function") return btoa(str);
    return Buffer.from(str, "latin1").toString("base64");
  };
  const b64Decode = (str) => {
    if (typeof atob === "function") return atob(str);
    return Buffer.from(str, "base64").toString("latin1");
  };

  const packPoints = (pts) => {
    if (typeof globalThis !== "undefined" && globalThis.Ink && typeof globalThis.Ink.pack === "function") {
      return globalThis.Ink.pack(pts);
    }
    const b = [];
    const put = (n) => {
      n = n < 0 ? -n * 2 - 1 : n * 2;
      while (n > 127) {
        b.push((n & 127) | 128);
        n = Math.floor(n / 128);
      }
      b.push(n);
    };
    let x = 0, y = 0, q = 0, t = 0;
    for (let i = 0; i < pts.length; i++) {
      const o = pts[i];
      const X = Math.round(num(o[0]) * 10);
      const Y = Math.round(num(o[1]) * 10);
      const Q = Math.round(clamp(num(o[2], 0.5), 0, 1) * 255);
      const T = Math.round(num(o[3], 0));
      put(X - x); put(Y - y); put(Q - q); put(T - t);
      x = X; y = Y; q = Q; t = T;
    }
    let s = "";
    for (let i = 0; i < b.length; i += 8192) {
      s += String.fromCharCode(...b.slice(i, i + 8192));
    }
    return b64Encode(s);
  };

  const unpackPoints = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      const out = [];
      for (let i = 0; i < raw.length; i++) {
        const p = raw[i];
        if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
          out.push([p[0], p[1], clamp(num(p[2], 0.5), 0, 1), num(p[3], 0)]);
        }
      }
      return out;
    }
    if (typeof raw !== "string") return [];
    try {
      if (typeof globalThis !== "undefined" && globalThis.Ink && typeof globalThis.Ink.unpack === "function") {
        const res = globalThis.Ink.unpack(raw);
        if (Array.isArray(res)) return res;
      }
      const b = b64Decode(raw);
      const o = [];
      let i = 0, x = 0, y = 0, q = 0, t = 0;
      const get = () => {
        let n = 0, m = 1, c;
        do {
          c = b.charCodeAt(i++);
          n += (c & 127) * m;
          m *= 128;
        } while (c > 127 && i < b.length);
        return n % 2 ? -(n + 1) / 2 : n / 2;
      };
      while (i < b.length) {
        x += get(); y += get(); q += get(); t += get();
        if (Number.isFinite(x) && Number.isFinite(y)) {
          o.push([x / 10, y / 10, clamp(q / 255, 0, 1), t]);
        }
      }
      return o;
    } catch {
      return [];
    }
  };

  const deepClone = (obj) => {
    if (obj === null || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map(deepClone);
    const out = {};
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k[0] === "_") continue; // strip runtime caches like _p, _b, _o
      out[k] = deepClone(obj[k]);
    }
    return out;
  };

  const sanitizeItem = (raw, fallbackIdx = 0) => {
    if (!raw || typeof raw !== "object") return null;
    const t = typeof raw.t === "string" ? raw.t : "x";
    const id = typeof raw.id === "string" && raw.id ? raw.id : `item_${fallbackIdx}`;
    const item = deepClone(raw);
    item.id = id;
    item.t = t;
    if (item.tidyRole && !["auto", "locked", "margin", "body"].includes(item.tidyRole)) {
      item.tidyRole = "auto";
    }
    if (t === "s") {
      const pts = unpackPoints(raw._p || raw.p);
      item.w = clamp(num(raw.w, 2.2), 0.4, 80);
      item.k = typeof raw.k === "string" ? raw.k : "ball";
      item.c = typeof raw.c === "string" ? raw.c : "#1d2530";
      item.at = num(raw.at, fallbackIdx * 10);
      if (typeof raw.p !== "string") item.p = packPoints(pts);
      item._pts = pts;
      if (pts.length) {
        let l = 1e9, tp = 1e9, r = -1e9, bt = -1e9;
        for (let i = 0; i < pts.length; i++) {
          const px = pts[i][0], py = pts[i][1];
          if (px < l) l = px;
          if (py < tp) tp = py;
          if (px > r) r = px;
          if (py > bt) bt = py;
        }
        const pad = item.w * 0.6;
        item.x = l - pad;
        item.y = tp - pad;
        item.w_box = Math.max(2, r - l + pad * 2);
        item.h_box = Math.max(2, bt - tp + pad * 2);
      } else {
        item.x = num(raw.x, 0);
        item.y = num(raw.y, 0);
        item.w_box = Math.max(2, num(raw.w_box, 2));
        item.h_box = Math.max(2, num(raw.h_box, 2));
      }
    } else if (t === "c") {
      let q = Array.isArray(raw.q) && raw.q.length >= 4
        ? [num(raw.q[0]), num(raw.q[1]), num(raw.q[2]), num(raw.q[3])]
        : [num(raw.x), num(raw.y), num(raw.x) + num(raw.w, 60), num(raw.y) + num(raw.h, 20)];
      item.q = q;
      item.n = Array.isArray(raw.n) && raw.n.length >= 4
        ? [num(raw.n[0]), num(raw.n[1]), num(raw.n[2]), num(raw.n[3])]
        : [0, 0, 0, 0];
      item.lw = clamp(num(raw.lw, 2), 0.5, 20);
      item.c = typeof raw.c === "string" ? raw.c : "#4C5E70";
      const pad = 6;
      item.x = Math.min(q[0], q[2]) - pad;
      item.y = Math.min(q[1], q[3]) - pad;
      item.w = Math.max(12, Math.abs(q[2] - q[0]) + pad * 2);
      item.h = Math.max(12, Math.abs(q[3] - q[1]) + pad * 2);
    } else {
      let x = num(raw.x, 0), y = num(raw.y, 0);
      let w = num(raw.w, t === "i" ? 160 : t === "b" ? 200 : 120);
      let h = num(raw.h, t === "i" ? 120 : t === "b" ? 100 : 28);
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      item.x = x;
      item.y = y;
      item.w = Math.max(4, w);
      item.h = Math.max(4, h);
      if (t === "x") {
        item.text = typeof raw.text === "string" ? raw.text : typeof raw.v === "string" ? raw.v : "";
        item.size = clamp(num(raw.size, 15), 8, 96);
        item.c = typeof raw.c === "string" ? raw.c : "#1d2530";
      } else if (t === "b") {
        item.rows = Math.max(1, Math.round(num(raw.rows, 3)));
        item.cols = Math.max(1, Math.round(num(raw.cols, 3)));
        item.c = typeof raw.c === "string" ? raw.c : "#4C5E70";
      }
    }
    return item;
  };

  const extractItemsList = (pageOrItems) => {
    if (!pageOrItems) return { list: [], isMap: false, size: A4.slice(), paper: "blank", tint: "#fbf6e9" };
    if (Array.isArray(pageOrItems)) {
      const list = [];
      for (let i = 0; i < pageOrItems.length; i++) {
        const it = sanitizeItem(pageOrItems[i], i);
        if (it) list.push(it);
      }
      return { list, isMap: false, size: A4.slice(), paper: "blank", tint: "#fbf6e9" };
    }
    const size = Array.isArray(pageOrItems.size) && pageOrItems.size.length >= 2
      ? [clamp(num(pageOrItems.size[0], A4[0]), 200, 4000), clamp(num(pageOrItems.size[1], A4[1]), 200, 6000)]
      : A4.slice();
    const paper = typeof pageOrItems.paper === "string" ? pageOrItems.paper : "blank";
    const tint = typeof pageOrItems.tint === "string" ? pageOrItems.tint : "#fbf6e9";
    const rawItems = pageOrItems.items;
    const isMap = Boolean(rawItems && !Array.isArray(rawItems) && typeof rawItems === "object");
    const arr = Array.isArray(rawItems) ? rawItems : isMap ? Object.values(rawItems) : [];
    const list = [];
    for (let i = 0; i < arr.length; i++) {
      const it = sanitizeItem(arr[i], i);
      if (it) list.push(it);
    }
    return { list, isMap, size, paper, tint };
  };

  const getBox = (it) => {
    if (it.t === "s") return [it.x, it.y, it.x + it.w_box, it.y + it.h_box];
    if (it.t === "i" && it.a) {
      const c = Math.abs(Math.cos(it.a)), s = Math.abs(Math.sin(it.a));
      const hw = (it.w * c + it.h * s) * 0.5;
      const hh = (it.w * s + it.h * c) * 0.5;
      const cx = it.x + it.w * 0.5, cy = it.y + it.h * 0.5;
      return [cx - hw, cy - hh, cx + hw, cy + hh];
    }
    return [it.x, it.y, it.x + it.w, it.y + it.h];
  };

  const stripInternal = (it) => {
    const out = deepClone(it);
    delete out._pts;
    delete out.w_box;
    delete out.h_box;
    return out;
  };

  // =========================================================================
  // 1.2 PURE MATH EXPRESSION PARSER (Recursive Descent, zero eval/Function)
  // =========================================================================
  const MathParser = (() => {
    const REL_RE = /(⟺|⇒|→|<=|>=|!=|==|≈|≠|≤|≥|=|<|>)/g;
    const FUNCS = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "log", "ln", "sqrt", "abs", "exp", "sum", "int", "lim"]);
    const GREEK = {
      alpha: "\\alpha", beta: "\\beta", gamma: "\\gamma", delta: "\\delta", Delta: "\\Delta",
      theta: "\\theta", lambda: "\\lambda", pi: "\\pi", sigma: "\\sigma", omega: "\\omega",
      infty: "\\infty", pm: "\\pm"
    };

    function tokenize(src) {
      const tokens = [];
      let i = 0;
      const n = src.length;
      while (i < n) {
        const ch = src[i];
        if (/\s/.test(ch)) { i++; continue; }
        // Multi-char relations
        const two = src.slice(i, i + 2);
        if (two === "<=" || two === ">=" || two === "!=" || two === "==" || two === "=>" || two === "->") {
          tokens.push({ type: "rel", value: two, pos: i });
          i += 2; continue;
        }
        if ("=≈≠≤≥<>⇒→⟺".includes(ch)) {
          tokens.push({ type: "rel", value: ch, pos: i });
          i++; continue;
        }
        if (/[0-9.]/.test(ch)) {
          let j = i;
          while (j < n && /[0-9.]/.test(src[j])) j++;
          tokens.push({ type: "num", value: src.slice(i, j), pos: i });
          i = j; continue;
        }
        if (/[a-zA-Z_\\]/.test(ch)) {
          let j = i + (ch === "\\" ? 1 : 0);
          while (j < n && /[a-zA-Z0-9_]/.test(src[j])) j++;
          const val = src.slice(i, j);
          const clean = val.startsWith("\\") ? val.slice(1) : val;
          tokens.push({ type: FUNCS.has(clean) ? "fn" : "id", value: clean, pos: i });
          i = j; continue;
        }
        if ("+-*/^×÷·±".includes(ch)) {
          tokens.push({ type: "op", value: ch, pos: i });
          i++; continue;
        }
        if ("([{".includes(ch)) { tokens.push({ type: "lp", value: ch, pos: i }); i++; continue; }
        if (")]}".includes(ch)) { tokens.push({ type: "rp", value: ch, pos: i }); i++; continue; }
        if (ch === ",") { tokens.push({ type: "comma", value: ch, pos: i }); i++; continue; }
        tokens.push({ type: "other", value: ch, pos: i });
        i++;
      }
      return tokens;
    }

    function parseExpr(tokens) {
      let idx = 0;
      const peek = () => tokens[idx];
      const next = () => tokens[idx++];

      const parseAdd = () => {
        let left = parseMul();
        while (peek() && peek().type === "op" && "+-±".includes(peek().value)) {
          const op = next().value;
          const right = parseMul();
          left = { type: "bin", op, left, right };
        }
        return left;
      };

      const parseMul = () => {
        let left = parsePow();
        while (peek()) {
          if (peek().type === "op" && "*/×÷·".includes(peek().value)) {
            const op = next().value;
            const right = parsePow();
            left = { type: "bin", op, left, right };
          } else if (peek().type === "id" || peek().type === "fn" || peek().type === "lp") {
            const right = parsePow();
            left = { type: "bin", op: "*", implicit: true, left, right };
          } else {
            break;
          }
        }
        return left;
      };

      const parsePow = () => {
        let base = parseUnary();
        if (peek() && peek().type === "op" && peek().value === "^") {
          next();
          const exp = parsePow();
          return { type: "bin", op: "^", left: base, right: exp };
        }
        return base;
      };

      const parseUnary = () => {
        if (peek() && peek().type === "op" && "+-±".includes(peek().value)) {
          const op = next().value;
          return { type: "un", op, arg: parseUnary() };
        }
        return parsePrimary();
      };

      const parsePrimary = () => {
        const tk = peek();
        if (!tk) return { type: "empty" };
        if (tk.type === "num") { next(); return { type: "num", value: parseFloat(tk.value), raw: tk.value }; }
        if (tk.type === "id") { next(); return { type: "id", name: tk.value }; }
        if (tk.type === "fn") {
          next();
          let arg;
          if (peek() && peek().type === "lp") {
            next();
            arg = parseAdd();
            if (peek() && peek().type === "rp") next();
          } else {
            arg = parsePow();
          }
          return { type: "call", fn: tk.value, arg };
        }
        if (tk.type === "lp") {
          next();
          const inner = parseAdd();
          if (peek() && peek().type === "rp") next();
          return { type: "group", expr: inner };
        }
        next();
        return { type: "other", value: tk.value };
      };

      return parseAdd();
    }

    function astToTeX(node) {
      if (!node || node.type === "empty") return "";
      if (node.type === "num") return node.raw;
      if (node.type === "id") return GREEK[node.name] || node.name;
      if (node.type === "other") return node.value;
      if (node.type === "group") return `\\left(${astToTeX(node.expr)}\\right)`;
      if (node.type === "un") return `${node.op === "±" ? "\\pm " : node.op}${astToTeX(node.arg)}`;
      if (node.type === "call") {
        const a = astToTeX(node.arg);
        if (node.fn === "sqrt") return `\\sqrt{${a}}`;
        return `\\${node.fn}\\left(${a}\\right)`;
      }
      if (node.type === "bin") {
        if (node.op === "/") return `\\frac{${astToTeX(node.left)}}{${astToTeX(node.right)}}`;
        if (node.op === "^") return `${astToTeX(node.left)}^{${astToTeX(node.right)}}`;
        if (node.implicit) return `${astToTeX(node.left)}${astToTeX(node.right)}`;
        const opMap = { "*": "\\cdot ", "×": "\\times ", "÷": "\\div ", "·": "\\cdot ", "±": "\\pm " };
        return `${astToTeX(node.left)} ${opMap[node.op] || node.op} ${astToTeX(node.right)}`;
      }
      return "";
    }

    function evalAST(node, env = {}) {
      if (!node) return NaN;
      if (node.type === "num") return node.value;
      if (node.type === "id") {
        if (node.name === "pi") return Math.PI;
        if (node.name === "e") return Math.E;
        return typeof env[node.name] === "number" ? env[node.name] : NaN;
      }
      if (node.type === "group") return evalAST(node.expr, env);
      if (node.type === "un") {
        const v = evalAST(node.arg, env);
        return node.op === "-" ? -v : v;
      }
      if (node.type === "call") {
        const v = evalAST(node.arg, env);
        const map = {
          sin: Math.sin, cos: Math.cos, tan: Math.tan,
          sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp,
          ln: Math.log, log: Math.log10
        };
        return map[node.fn] ? map[node.fn](v) : NaN;
      }
      if (node.type === "bin") {
        const l = evalAST(node.left, env), r = evalAST(node.right, env);
        if (node.op === "+") return l + r;
        if (node.op === "-") return l - r;
        if (node.op === "*" || node.op === "×" || node.op === "·") return l * r;
        if (node.op === "/" || node.op === "÷") return r === 0 ? NaN : l / r;
        if (node.op === "^") return Math.pow(l, r);
      }
      return NaN;
    }

    function parse(text) {
      if (typeof text !== "string" || !text.trim()) {
        return { isEquation: false, relations: [], lhs: "", rhs: "", tex: "", valid: false, ast: null };
      }
      const trimmed = text.trim();
      const tokens = tokenize(trimmed);
      const relTokens = tokens.filter((tk) => tk.type === "rel");
      if (!relTokens.length) {
        const ast = parseExpr(tokens);
        return {
          isEquation: false,
          relations: [],
          lhs: trimmed,
          rhs: "",
          tex: astToTeX(ast),
          valid: ast && ast.type !== "empty",
          ast
        };
      }
      const mainRel = relTokens[0];
      const relIdx = tokens.indexOf(mainRel);
      const leftTokens = tokens.slice(0, relIdx);
      const rightTokens = tokens.slice(relIdx + 1);
      const leftAst = parseExpr(leftTokens);
      const rightAst = parseExpr(rightTokens);
      const relTeXMap = {
        "=": "=", "==": "=", "≈": "\\approx", "≠": "\\neq", "!=": "\\neq",
        "≤": "\\le", "<=": "\\le", "≥": "\\ge", ">=": "\\ge",
        "⇒": "\\Rightarrow", "=>": "\\Rightarrow", "→": "\\to", "->": "\\to", "⟺": "\\iff"
      };
      return {
        isEquation: true,
        relations: relTokens.map((r) => ({ op: r.value, pos: r.pos })),
        relPos: mainRel.pos,
        relRatio: trimmed.length > 0 ? mainRel.pos / trimmed.length : 0.5,
        lhs: trimmed.slice(0, mainRel.pos).trim(),
        rhs: trimmed.slice(mainRel.pos + mainRel.value.length).trim(),
        ast: { type: "rel", op: mainRel.value, left: leftAst, right: rightAst },
        tex: `${astToTeX(leftAst)} ${relTeXMap[mainRel.value] || mainRel.value} ${astToTeX(rightAst)}`,
        valid: true
      };
    }

    return { tokenize, parse, evalAST, astToTeX, REL_RE };
  })();

  // =========================================================================
  // 1.3 GEOMETRY HELPERS
  // =========================================================================
  const boxOverlap = (a, b, pad = 0) =>
    a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;

  const boxUnion = (boxes) => {
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    for (let i = 0; i < boxes.length; i++) {
      const q = boxes[i];
      if (q[0] < l) l = q[0];
      if (q[1] < t) t = q[1];
      if (q[2] > r) r = q[2];
      if (q[3] > b) b = q[3];
    }
    return l > r ? [0, 0, 0, 0] : [l, t, r, b];
  };

  const pointToBoxDist = (px, py, b) => {
    const dx = px < b[0] ? b[0] - px : px > b[2] ? px - b[2] : 0;
    const dy = py < b[1] ? b[1] - py : py > b[3] ? py - b[3] : 0;
    return Math.hypot(dx, dy);
  };

  const boxDist = (a, b) => {
    const dx = a[2] < b[0] ? b[0] - a[2] : b[2] < a[0] ? a[0] - b[2] : 0;
    const dy = a[3] < b[1] ? b[1] - a[3] : b[3] < a[1] ? a[1] - b[3] : 0;
    return Math.hypot(dx, dy);
  };

  const pointInPoly = (poly, x, y) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };

  const itemInSelection = (it, sel) => {
    if (!sel) return true;
    if (sel instanceof Set) return sel.has(it.id);
    if (Array.isArray(sel)) {
      if (!sel.length) return true;
      if (typeof sel[0] === "string") return sel.includes(it.id);
      // Rect [l, t, r, b]
      if (sel.length === 4 && typeof sel[0] === "number") {
        const b = getBox(it);
        const cx = (b[0] + b[2]) * 0.5, cy = (b[1] + b[3]) * 0.5;
        return cx >= sel[0] && cx <= sel[2] && cy >= sel[1] && cy <= sel[3];
      }
      // Polygon [[x,y], ...]
      if (Array.isArray(sel[0])) {
        const b = getBox(it);
        return pointInPoly(sel, (b[0] + b[2]) * 0.5, (b[1] + b[3]) * 0.5);
      }
    }
    return true;
  };

  // Transform an item by translation (dx, dy) and uniform scale s around pivot (ox, oy)
  // Original handwriting strokes are preserved (only moved & uniformly scaled).
  const transformItem = (it, dx, dy, scale = 1, ox = 0, oy = 0) => {
    const out = deepClone(it);
    delete out._pts;
    delete out.w_box;
    delete out.h_box;
    const tx = (x) => ox + (x - ox) * scale + dx;
    const ty = (y) => oy + (y - oy) * scale + dy;

    if (it.t === "s") {
      const pts = it._pts || unpackPoints(it.p);
      const moved = new Array(pts.length);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        moved[i] = [tx(p[0]), ty(p[1]), p[2], p[3]];
      }
      out.p = packPoints(moved);
      out.w = num(it.w, 2.2) * scale;
      if (moved.length) {
        let l = 1e9, tp = 1e9, r = -1e9, bt = -1e9;
        for (let i = 0; i < moved.length; i++) {
          if (moved[i][0] < l) l = moved[i][0];
          if (moved[i][1] < tp) tp = moved[i][1];
          if (moved[i][0] > r) r = moved[i][0];
          if (moved[i][1] > bt) bt = moved[i][1];
        }
        const pad = out.w * 0.6;
        out.x = l - pad;
        out.y = tp - pad;
      } else {
        out.x = tx(num(it.x));
        out.y = ty(num(it.y));
      }
    } else if (it.t === "c") {
      const q = it.q || [0, 0, 0, 0];
      const nq = [tx(q[0]), ty(q[1]), tx(q[2]), ty(q[3])];
      out.q = nq;
      out.lw = num(it.lw, 2) * scale;
      const pad = 6;
      out.x = Math.min(nq[0], nq[2]) - pad;
      out.y = Math.min(nq[1], nq[3]) - pad;
      out.w = Math.max(12, Math.abs(nq[2] - nq[0]) + pad * 2);
      out.h = Math.max(12, Math.abs(nq[3] - nq[1]) + pad * 2);
    } else {
      out.x = tx(it.x);
      out.y = ty(it.y);
      out.w = it.w * scale;
      out.h = it.h * scale;
      if (it.t === "x" && typeof it.size === "number") {
        out.size = Math.max(8, it.size * scale);
      }
    }
    return out;
  };

  // =========================================================================
  // 1.4 IMAGE-ANNOTATION ATOMIC GROUP BINDING (NEVER SPLIT!)
  // =========================================================================
  function bindImageGroups(items) {
    const images = [];
    const byId = new Map();
    const boxes = new Map();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      byId.set(it.id, it);
      boxes.set(it.id, getBox(it));
      if (it.t === "i") images.push(it);
    }
    if (!images.length) return { imageGroups: [], boundIds: new Set() };

    const boundTo = new Map(); // itemId -> imgIdx
    const groupMembers = images.map((img) => [img]);
    images.forEach((img, idx) => boundTo.set(img.id, idx));

    const attach = (it, imgIdx) => {
      if (boundTo.has(it.id)) return false;
      boundTo.set(it.id, imgIdx);
      groupMembers[imgIdx].push(it);
      return true;
    };

    const PROX = 28;
    const CAPTION_PROX = 24;

    // Pass 1: Items overlapping an image OR explicitly attached connectors
    const arrowEndpoints = []; // { imgIdx, x, y }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (boundTo.has(it.id)) continue;
      const b = boxes.get(it.id);

      // Explicit connector binding via from/to or endpoint proximity
      if (it.t === "c") {
        const q = it.q;
        let hitIdx = -1;
        let otherEnd = null;
        for (let m = 0; m < images.length; m++) {
          const img = images[m];
          const ib = boxes.get(img.id);
          if (it.from === img.id) { hitIdx = m; otherEnd = [q[2], q[3]]; break; }
          if (it.to === img.id) { hitIdx = m; otherEnd = [q[0], q[1]]; break; }
          const d0 = pointToBoxDist(q[0], q[1], ib);
          const d1 = pointToBoxDist(q[2], q[3], ib);
          if (d0 <= PROX || d1 <= PROX || boxOverlap(b, ib, 6)) {
            hitIdx = m;
            otherEnd = d0 <= d1 ? [q[2], q[3]] : [q[0], q[1]];
            break;
          }
        }
        if (hitIdx >= 0) {
          attach(it, hitIdx);
          if (otherEnd) arrowEndpoints.push({ imgIdx: hitIdx, x: otherEnd[0], y: otherEnd[1], conn: it });
          continue;
        }
      }

      // Strokes or text overlapping / inside an image
      if (it.t === "s" || it.t === "x") {
        for (let m = 0; m < images.length; m++) {
          const ib = boxes.get(images[m].id);
          if (boxOverlap(b, ib, 6)) {
            attach(it, m);
            // If it's a long stroke extending outside the image (hand-drawn pointer/arrow), record outer endpoint
            if (it.t === "s" && it._pts && it._pts.length >= 2) {
              const p0 = it._pts[0], p1 = it._pts[it._pts.length - 1];
              const d0 = pointToBoxDist(p0[0], p0[1], ib);
              const d1 = pointToBoxDist(p1[0], p1[1], ib);
              if (Math.max(d0, d1) > 10) {
                const far = d0 > d1 ? p0 : p1;
                arrowEndpoints.push({ imgIdx: m, x: far[0], y: far[1] });
              }
            }
            break;
          }
        }
      }
    }

    // Pass 2: Hand-drawn arrow/pointer strokes near image boundary (not overlapping, but pointing to/from it)
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (boundTo.has(it.id) || it.t !== "s" || !it._pts || it._pts.length < 2) continue;
      const pts = it._pts;
      const p0 = pts[0], p1 = pts[pts.length - 1];
      const chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (chord < 16) continue;
      for (let m = 0; m < images.length; m++) {
        const ib = boxes.get(images[m].id);
        const d0 = pointToBoxDist(p0[0], p0[1], ib);
        const d1 = pointToBoxDist(p1[0], p1[1], ib);
        const nearD = Math.min(d0, d1);
        const farD = Math.max(d0, d1);
        if (nearD <= PROX && farD > nearD + 10) {
          attach(it, m);
          const far = d0 > d1 ? p0 : p1;
          arrowEndpoints.push({ imgIdx: m, x: far[0], y: far[1] });
          break;
        }
      }
    }

    // Pass 3: Labels / arrowhead tips / text at the outer ends of bound arrows & connectors
    // Also bind tightly adjacent short captions right below/beside an image
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 4) {
      changed = false;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (boundTo.has(it.id) || it.t === "i" || it.t === "b") continue;
        const b = boxes.get(it.id);
        const bw = b[2] - b[0], bh = b[3] - b[1];

        // Check connector explicit target
        let hitIdx = -1;
        for (let k = 0; k < arrowEndpoints.length; k++) {
          const ep = arrowEndpoints[k];
          if (ep.conn && (ep.conn.from === it.id || ep.conn.to === it.id)) {
            hitIdx = ep.imgIdx;
            break;
          }
          if (pointToBoxDist(ep.x, ep.y, b) <= PROX) {
            hitIdx = ep.imgIdx;
            break;
          }
        }
        if (hitIdx >= 0) {
          attach(it, hitIdx);
          changed = true;
          // If it's a stroke of a multi-stroke label at the arrow tip, also pull adjacent strokes of the same label
          if (it.t === "s") {
            arrowEndpoints.push({ imgIdx: hitIdx, x: (b[0] + b[2]) * 0.5, y: (b[1] + b[3]) * 0.5 });
          }
          continue;
        }

        // Direct tight caption directly below/above image (short text or small label)
        if (it.t === "x" && bh <= 44) {
          for (let m = 0; m < images.length; m++) {
            const ib = boxes.get(images[m].id);
            const iw = ib[2] - ib[0];
            const horizOverlap = Math.min(b[2], ib[2]) - Math.max(b[0], ib[0]);
            const vGap = b[1] >= ib[3] ? b[1] - ib[3] : ib[1] >= b[3] ? ib[1] - b[3] : -1;
            if (vGap >= 0 && vGap <= CAPTION_PROX && horizOverlap > Math.min(bw, iw) * 0.35 && bw <= iw * 1.25) {
              attach(it, m);
              changed = true;
              break;
            }
          }
        }
      }
    }

    const imageGroups = [];
    for (let m = 0; m < images.length; m++) {
      const members = groupMembers[m];
      const box = boxUnion(members.map((it) => boxes.get(it.id)));
      const explicitRole = members.find((it) => it.tidyRole && it.tidyRole !== "auto")?.tidyRole || "auto";
      imageGroups.push({
        id: `grp_img_${images[m].id}`,
        kind: "image_group",
        role: explicitRole,
        items: members,
        box,
        imageId: images[m].id
      });
    }
    return { imageGroups, boundIds: new Set(boundTo.keys()) };
  }

  // =========================================================================
  // 1.5 STROKE -> GLYPH -> LINE GROUPING & SLANT DESKEWING (O(N log N))
  // =========================================================================
  function groupStrokesToLines(strokes, pageW) {
    if (!strokes.length) return { lines: [], drawings: [], tall: 22 };

    // Separate highlighter/tape from pen strokes
    const pen = [];
    const overlays = [];
    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      if (s.k === "marker" || s.k === "tape") overlays.push(s);
      else pen.push(s);
    }
    if (!pen.length) {
      return {
        lines: [],
        drawings: overlays.map((s, idx) => ({
          id: `grp_ov_${idx}`,
          kind: "drawing",
          role: s.tidyRole || "auto",
          items: [s],
          box: getBox(s)
        })),
        tall: 22
      };
    }

    const n = pen.length;
    const sBoxes = new Array(n);
    const sizes = new Array(n);
    for (let i = 0; i < n; i++) {
      const b = getBox(pen[i]);
      sBoxes[i] = b;
      sizes[i] = Math.max(b[2] - b[0], b[3] - b[1]);
    }
    const medStroke = clamp(median(sizes), 10, 48);

    // Union-Find for strokes -> glyphs using spatial grid for O(N) average time
    const parent = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (x) => {
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const unite = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const cell = Math.max(24, medStroke * 1.4);
    const grid = new Map();
    const putCell = (cx, cy, idx) => {
      const key = `${cx},${cy}`;
      let arr = grid.get(key);
      if (!arr) { arr = []; grid.set(key, arr); }
      arr.push(idx);
    };
    for (let i = 0; i < n; i++) {
      const b = sBoxes[i];
      const x0 = Math.floor((b[0] - 4) / cell), x1 = Math.floor((b[2] + 4) / cell);
      const y0 = Math.floor((b[1] - 4) / cell), y1 = Math.floor((b[3] + 4) / cell);
      // Cap grid span for huge drawing strokes
      if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 64) {
        for (let gx = x0; gx <= x1; gx++) {
          for (let gy = y0; gy <= y1; gy++) putCell(gx, gy, i);
        }
      }
    }

    const isHorizBar = (b) => {
      const w = b[2] - b[0], h = b[3] - b[1];
      return w >= 7 && w <= 56 && h <= Math.max(8, w * 0.45);
    };

    // Merge touching/overlapping or tightly paired strokes into glyphs
    for (const bucket of grid.values()) {
      const len = bucket.length;
      if (len < 2) continue;
      for (let a = 0; a < len; a++) {
        const i = bucket[a], bi = sBoxes[i];
        const wi = bi[2] - bi[0], hi = bi[3] - bi[1];
        for (let c = a + 1; c < len; c++) {
          const j = bucket[c];
          if (find(i) === find(j)) continue;
          const bj = sBoxes[j];
          const wj = bj[2] - bj[0], hj = bj[3] - bj[1];
          // Direct overlap
          if (boxOverlap(bi, bj, 2)) {
            const uw = Math.max(bi[2], bj[2]) - Math.min(bi[0], bj[0]);
            const uh = Math.max(bi[3], bj[3]) - Math.min(bi[1], bj[1]);
            if (uw < medStroke * 2.6 && uh < medStroke * 2.6) {
              unite(i, j);
              continue;
            }
          }
          // Equals sign pair: two stacked horizontal bars
          if (isHorizBar(bi) && isHorizBar(bj)) {
            const ovX = Math.min(bi[2], bj[2]) - Math.max(bi[0], bj[0]);
            const gapY = Math.max(bi[1], bj[1]) - Math.min(bi[3], bj[3]);
            const wRatio = Math.min(wi, wj) / Math.max(wi, wj, 1);
            if (ovX > Math.min(wi, wj) * 0.5 && gapY >= -2 && gapY <= 16 && wRatio > 0.5) {
              unite(i, j);
              continue;
            }
          }
          // Multi-part CJK character or dotted i/j within tight square
          const uw = Math.max(bi[2], bj[2]) - Math.min(bi[0], bj[0]);
          const uh = Math.max(bi[3], bj[3]) - Math.min(bi[1], bj[1]);
          if (uw <= medStroke * 1.35 && uh <= medStroke * 1.35) {
            const gapX = Math.max(bi[0], bj[0]) - Math.min(bi[2], bj[2]);
            const gapY = Math.max(bi[1], bj[1]) - Math.min(bi[3], bj[3]);
            if (gapX <= medStroke * 0.16 && gapY <= medStroke * 0.25) {
              unite(i, j);
            }
          }
        }
      }
    }

    // Collect glyphs
    const glyphMap = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      let g = glyphMap.get(r);
      if (!g) {
        g = { strokes: [], box: [1e9, 1e9, -1e9, -1e9] };
        glyphMap.set(r, g);
      }
      g.strokes.push(pen[i]);
      const b = sBoxes[i];
      if (b[0] < g.box[0]) g.box[0] = b[0];
      if (b[1] < g.box[1]) g.box[1] = b[1];
      if (b[2] > g.box[2]) g.box[2] = b[2];
      if (b[3] > g.box[3]) g.box[3] = b[3];
    }

    const allGlyphs = [];
    const heights = [];
    for (const g of glyphMap.values()) {
      const w = g.box[2] - g.box[0], h = g.box[3] - g.box[1];
      g.w = w; g.h = h;
      g.cx = (g.box[0] + g.box[2]) * 0.5;
      g.cy = (g.box[1] + g.box[3]) * 0.5;
      // Detect handwritten "=" glyph
      if (g.strokes.length === 2) {
        const b0 = getBox(g.strokes[0]), b1 = getBox(g.strokes[1]);
        if (isHorizBar(b0) && isHorizBar(b1)) {
          const ovX = Math.min(b0[2], b1[2]) - Math.max(b0[0], b1[0]);
          const gapY = Math.max(b0[1], b1[1]) - Math.min(b0[3], b1[3]);
          if (ovX > Math.min(b0[2] - b0[0], b1[2] - b1[0]) * 0.5 && gapY >= 0.5 && gapY <= 16) {
            g.isEquals = true;
          }
        }
      }
      allGlyphs.push(g);
      if (h >= 6 && h <= 80) heights.push(h);
    }

    const tall = clamp(median(heights) || medStroke, 12, 42);

    // Separate large freehand drawings from handwriting glyphs
    const writings = [];
    const drawings = [];
    for (let i = 0; i < allGlyphs.length; i++) {
      const g = allGlyphs[i];
      if (g.h > tall * 2.8 || (g.w > tall * 6 && g.h > tall * 1.5)) {
        drawings.push({
          id: `grp_draw_${drawings.length}`,
          kind: "drawing",
          role: g.strokes.find((s) => s.tidyRole && s.tidyRole !== "auto")?.tidyRole || "auto",
          items: g.strokes.slice(),
          box: g.box.slice()
        });
      } else {
        writings.push(g);
      }
    }

    // Chain writing glyphs into lines (supports slanted lines & respects column gutters!)
    writings.sort((a, b) => a.cx - b.cx || a.cy - b.cy);
    const rawLines = [];
    const maxGapX = Math.max(tall * 3.1, Math.min(82, pageW * 0.11));

    for (let i = 0; i < writings.length; i++) {
      const g = writings[i];
      let bestLine = null;
      let bestScore = Infinity;

      for (let li = 0; li < rawLines.length; li++) {
        const L = rawLines[li];
        const last = L.glyphs[L.glyphs.length - 1];
        const dx = g.box[0] - last.box[2];
        if (dx < -tall * 0.6 || dx > maxGapX) continue;

        // Predict y from line's current slope (if >= 2 glyphs)
        let predY = last.cy;
        if (L.glyphs.length >= 2) {
          const prev = L.glyphs[Math.max(0, L.glyphs.length - 4)];
          const ddx = last.cx - prev.cx;
          if (ddx > 8) {
            const slope = clamp((last.cy - prev.cy) / ddx, -0.42, 0.42);
            predY = last.cy + slope * (g.cx - last.cx);
          }
        }
        const dy = Math.abs(g.cy - predY);
        const yTol = tall * 0.68 + Math.max(0, dx) * 0.28;
        if (dy <= yTol) {
          const score = dy * 2.2 + Math.max(0, dx) * 0.5;
          if (score < bestScore) {
            bestScore = score;
            bestLine = L;
          }
        }
      }

      if (bestLine) {
        bestLine.glyphs.push(g);
      } else {
        rawLines.push({ glyphs: [g] });
      }
    }

    // Attach highlighters/tape to overlapping lines or convert to drawings
    for (let i = 0; i < overlays.length; i++) {
      const ov = overlays[i];
      const ob = getBox(ov);
      let attached = false;
      for (let li = 0; li < rawLines.length; li++) {
        const lb = boxUnion(rawLines[li].glyphs.map((g) => g.box));
        if (boxOverlap(ob, lb, 4)) {
          rawLines[li].glyphs.push({
            strokes: [ov],
            box: ob,
            w: ob[2] - ob[0],
            h: ob[3] - ob[1],
            cx: (ob[0] + ob[2]) * 0.5,
            cy: (ob[1] + ob[3]) * 0.5,
            isOverlay: true
          });
          attached = true;
          break;
        }
      }
      if (!attached) {
        drawings.push({
          id: `grp_ov_${drawings.length}`,
          kind: "drawing",
          role: ov.tidyRole || "auto",
          items: [ov],
          box: ob
        });
      }
    }

    // Compute line properties: bounding box, slant slope k, equals position, bullet detection
    const lines = rawLines.map((L, idx) => {
      L.glyphs.sort((a, b) => a.cx - b.cx);
      const box = boxUnion(L.glyphs.map((g) => g.box));
      const nonOv = L.glyphs.filter((g) => !g.isOverlay);
      const lineH = median(nonOv.map((g) => g.h).filter((h) => h > tall * 0.35)) || tall;

      // Robust OLS slope on glyph centroids
      let cnt = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < nonOv.length; i++) {
        const g = nonOv[i];
        if (g.h < lineH * 0.35) continue;
        cnt++;
        sx += g.cx; sy += g.cy;
        sxx += g.cx * g.cx; sxy += g.cx * g.cy;
      }
      const denom = cnt * sxx - sx * sx;
      let slope = 0;
      if (cnt >= 3 && denom > 10) {
        slope = clamp((cnt * sxy - sx * sy) / denom, -0.45, 0.45);
        if (Math.abs(slope) < 0.022) slope = 0; // ignore tiny noise < 1.25 deg
      }
      const meanX = cnt ? sx / cnt : (box[0] + box[2]) * 0.5;
      const meanY = cnt ? sy / cnt : (box[1] + box[3]) * 0.5;

      // Check equals glyph (must have content on at least one side, ideally both or right)
      let eqGlyph = null;
      for (let i = 0; i < nonOv.length; i++) {
        if (nonOv[i].isEquals && nonOv.length >= 2) {
          eqGlyph = nonOv[i];
          break;
        }
      }

      // Check list bullet glyph at start
      let isList = false;
      if (nonOv.length >= 2) {
        const g0 = nonOv[0], g1 = nonOv[1];
        const gap01 = g1.box[0] - g0.box[2];
        if (g0.w <= lineH * 0.85 && g0.h <= lineH * 0.85 && gap01 >= lineH * 0.35) {
          isList = true;
        }
      }

      const items = [];
      for (let i = 0; i < L.glyphs.length; i++) {
        for (let j = 0; j < L.glyphs[i].strokes.length; j++) {
          items.push(L.glyphs[i].strokes[j]);
        }
      }
      const role = items.find((s) => s.tidyRole && s.tidyRole !== "auto")?.tidyRole || "auto";

      return {
        id: `hw_line_${idx}`,
        source: "ink",
        glyphs: L.glyphs,
        items,
        box,
        lineH,
        slope,
        meanX,
        meanY,
        eqOffsetX: eqGlyph ? eqGlyph.cx - box[0] : null,
        isEquation: Boolean(eqGlyph),
        isList,
        role
      };
    });

    return { lines, drawings, tall };
  }

  // =========================================================================
  // 1.6 STRUCTURAL CLASSIFICATION & 1.7 COLUMN / READING ORDER
  // =========================================================================
  const LIST_TEXT_RE = /^\s*(?:[-•*▪◦●○☐☑✓]|(?:\d{1,3}|[a-zA-Z])[.)]|\(\d{1,3}\))\s+/;

  function analyzePageStructure(rawItems, pageSize, options = {}) {
    const [pageW, pageH] = pageSize;
    const roleOverrides = options.roleOverrides || {};

    // Apply roleOverrides from UI/caller
    const items = rawItems.map((it) => {
      if (roleOverrides[it.id]) return { ...it, tidyRole: roleOverrides[it.id] };
      return it;
    });

    // Step 1: Bind atomic image+annotation groups FIRST (never split!)
    const { imageGroups, boundIds } = bindImageGroups(items);

    // Step 2: Separate remaining items by type
    const freeStrokes = [];
    const freeTexts = [];
    const freeTables = [];
    const freeOthers = [];

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (boundIds.has(it.id)) continue;
      if (it.tidyRole === "locked") {
        freeOthers.push({
          id: `blk_lock_${it.id}`,
          kind: "locked",
          role: "locked",
          items: [it],
          box: getBox(it)
        });
        continue;
      }
      if (it.t === "s") freeStrokes.push(it);
      else if (it.t === "x") freeTexts.push(it);
      else if (it.t === "b") freeTables.push(it);
      else freeOthers.push({
        id: `blk_other_${it.id}`,
        kind: it.t === "c" ? "connector" : "other",
        role: it.tidyRole || "auto",
        items: [it],
        box: getBox(it)
      });
    }

    // Step 3: Group free strokes into handwritten lines + drawings
    const { lines: hwLines, drawings, tall } = groupStrokesToLines(freeStrokes, pageW);

    // Convert freeTexts into uniform line descriptors
    const textLines = freeTexts.map((it, idx) => {
      const box = getBox(it);
      const parsed = MathParser.parse(it.tex || it.text || "");
      const isEq = Boolean(it.tex || parsed.isEquation);
      let eqOffsetX = null;
      if (isEq) {
        const ratio = parsed.isEquation ? parsed.relRatio : 0.45;
        eqOffsetX = clamp((box[2] - box[0]) * ratio, 12, Math.max(12, box[2] - box[0] - 12));
      }
      const isList = !isEq && LIST_TEXT_RE.test(it.text || "");
      return {
        id: `txt_line_${idx}`,
        source: "text",
        items: [it],
        box,
        lineH: Math.max(14, it.size ? it.size * 1.35 : box[3] - box[1]),
        fontSize: num(it.size, 15),
        slope: 0,
        meanX: (box[0] + box[2]) * 0.5,
        meanY: (box[1] + box[3]) * 0.5,
        eqOffsetX,
        isEquation: isEq,
        isList,
        isSticky: Boolean(it.bg),
        role: it.tidyRole || "auto"
      };
    });

    const allLines = [...hwLines, ...textLines];
    const medianH = clamp(median(allLines.map((l) => l.lineH)) || tall || 22, 14, 36);

    // Step 4: Detect Titles, Margin notes, Math derivations, Lists, Paragraphs
    // First sort lines top-to-bottom
    allLines.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);

    // Check if there are main body lines to distinguish margin notes
    const mainBodyLines = allLines.filter((l) => {
      const w = l.box[2] - l.box[0];
      return w >= pageW * 0.24 || (l.box[0] >= pageW * 0.18 && l.box[2] <= pageW * 0.82);
    });

    const isAutoMargin = (box, role) => {
      if (role === "margin") return true;
      if (role === "body" || role === "locked") return false;
      const w = box[2] - box[0];
      if (w > pageW * 0.25) return false;
      const inLeftMargin = box[2] < pageW * 0.27;
      const inRightMargin = box[0] > pageW * 0.73;
      if (!inLeftMargin && !inRightMargin) return false;
      // Confirm there is body content vertically overlapping this band
      return mainBodyLines.some((m) => m.box[1] < box[3] + 24 && m.box[3] > box[1] - 24 && !boxOverlap(m.box, box, 4));
    };

    // Group lines into logical blocks (title, math_derivation, list, paragraph, margin)
    const blocks = [];
    const usedLine = new Uint8Array(allLines.length);

    for (let i = 0; i < allLines.length; i++) {
      if (usedLine[i]) continue;
      const L = allLines[i];
      usedLine[i] = 1;

      const marginFlag = isAutoMargin(L.box, L.role);
      const isTitle = !marginFlag && !L.isEquation && !L.isList && !L.isSticky && (
        (L.source === "text" && L.fontSize >= 20 && L.fontSize >= medianH * 0.95) ||
        (L.source === "ink" && L.lineH >= medianH * 1.38 && (L.box[2] - L.box[0]) < pageW * 0.85)
      );

      if (isTitle) {
        blocks.push({
          id: `blk_title_${blocks.length}`,
          kind: "title",
          role: L.role === "auto" ? "body" : L.role,
          lines: [L],
          items: L.items.slice(),
          box: L.box.slice()
        });
        continue;
      }

      const groupLines = [L];
      const baseKind = marginFlag ? "margin" : L.isEquation ? "math" : L.isList ? "list" : "paragraph";

      // Standalone multi-line text box (already a full paragraph) stays its own block
      const isStandaloneBox = L.source === "text" && (L.box[3] - L.box[1]) > L.fontSize * 2.2;

      // Greedily merge consecutive compatible lines in the same horizontal column band
      let curBox = L.box.slice();
      for (let j = i + 1; !isStandaloneBox && j < allLines.length; j++) {
        if (usedLine[j]) continue;
        const cand = allLines[j];
        if (cand.source === "text" && (cand.box[3] - cand.box[1]) > cand.fontSize * 2.2) continue;
        if (baseKind === "paragraph" && (curBox[3] - curBox[1]) > pageH * 0.36) break;
        const candMargin = isAutoMargin(cand.box, cand.role);
        if (candMargin !== marginFlag) continue;
        if (cand.role !== L.role && cand.role !== "auto" && L.role !== "auto") continue;

        const vGap = cand.box[1] - curBox[3];
        if (vGap < -medianH * 0.6) continue;
        const maxVGap = baseKind === "math" ? medianH * 2.1 : medianH * 1.55;
        if (vGap > maxVGap) break; // sorted by y, so no further line can be close enough

        // Must overlap horizontally or share left margin (don't merge across two columns!)
        const horizOverlap = Math.min(curBox[2], cand.box[2]) - Math.max(curBox[0], cand.box[0]);
        const leftClose = Math.abs(cand.box[0] - L.box[0]) <= Math.max(60, pageW * 0.1);
        if (horizOverlap < -16 && !leftClose) continue;

        // Type compatibility
        if (baseKind === "math" && !cand.isEquation) continue;
        if (baseKind === "list" && !cand.isList) continue;
        if (baseKind === "paragraph" && (cand.isEquation || cand.isList)) continue;
        if (cand.source === "text" && cand.fontSize >= 20 && L.fontSize < 18) continue;

        usedLine[j] = 1;
        groupLines.push(cand);
        curBox = boxUnion([curBox, cand.box]);
      }

      const itemsInBlock = [];
      for (let k = 0; k < groupLines.length; k++) {
        for (let m = 0; m < groupLines[k].items.length; m++) {
          itemsInBlock.push(groupLines[k].items[m]);
        }
      }
      blocks.push({
        id: `blk_${baseKind}_${blocks.length}`,
        kind: baseKind,
        role: L.role !== "auto" ? L.role : (marginFlag ? "margin" : "body"),
        lines: groupLines,
        items: itemsInBlock,
        box: curBox
      });
    }

    // Add tables, drawings, image groups, locked/other items
    for (let i = 0; i < freeTables.length; i++) {
      const tb = freeTables[i];
      blocks.push({
        id: `blk_table_${tb.id}`,
        kind: "table",
        role: tb.tidyRole === "auto" || !tb.tidyRole ? "body" : tb.tidyRole,
        items: [tb],
        box: getBox(tb)
      });
    }
    for (let i = 0; i < drawings.length; i++) {
      const d = drawings[i];
      blocks.push({
        id: `blk_draw_${i}`,
        kind: "drawing",
        role: d.role === "auto" ? "body" : d.role,
        items: d.items,
        box: d.box
      });
    }
    for (let i = 0; i < imageGroups.length; i++) {
      const g = imageGroups[i];
      blocks.push({
        id: g.id,
        kind: "image_group",
        role: g.role === "auto" ? "body" : g.role,
        items: g.items,
        box: g.box,
        imageId: g.imageId
      });
    }
    for (let i = 0; i < freeOthers.length; i++) {
      blocks.push(freeOthers[i]);
    }

    // Re-apply block-level roleOverrides if keyed by block.id
    for (let i = 0; i < blocks.length; i++) {
      const ov = roleOverrides[blocks[i].id];
      if (ov) blocks[i].role = ov;
      if (blocks[i].role === "locked") blocks[i].kind = blocks[i].kind; // keep kind, role=locked
      if (blocks[i].role === "margin") blocks[i].isMargin = true;
      else blocks[i].isMargin = false;
    }

    // Step 5: Detect Two-Column layout & establish Reading Order
    const bodyBlocks = blocks.filter((b) => b.role !== "locked" && b.role !== "margin");
    let detectedColumns = 1;
    let gutterX = pageW * 0.5;

    const narrowBody = bodyBlocks.filter((b) => (b.box[2] - b.box[0]) < pageW * 0.54);
    if (narrowBody.length >= 4) {
      // Search best vertical split x in [0.40 * pageW, 0.60 * pageW]
      let bestCross = Infinity, bestX = pageW * 0.5, bestBalance = 0;
      for (let x = pageW * 0.40; x <= pageW * 0.60; x += 12) {
        let leftC = 0, rightC = 0, crossC = 0;
        for (let i = 0; i < narrowBody.length; i++) {
          const b = narrowBody[i].box;
          if (b[2] <= x + 8) leftC++;
          else if (b[0] >= x - 8) rightC++;
          else crossC++;
        }
        const bal = Math.min(leftC, rightC);
        if (bal >= 2 && crossC <= 1 && (crossC < bestCross || (crossC === bestCross && bal > bestBalance))) {
          bestCross = crossC;
          bestBalance = bal;
          bestX = x;
        }
      }
      if (bestBalance >= 2 && bestCross <= 1) {
        detectedColumns = 2;
        gutterX = bestX;
      }
    }

    // Assign column & reading order index
    if (detectedColumns === 2) {
      const fullTop = [], colL = [], colR = [], fullBot = [];
      // Find earliest column block Y
      const colBlocks = bodyBlocks.filter((b) => (b.box[2] - b.box[0]) < pageW * 0.56);
      const minColY = colBlocks.length ? Math.min(...colBlocks.map((b) => b.box[1])) : 0;
      const maxColY = colBlocks.length ? Math.max(...colBlocks.map((b) => b.box[3])) : pageH;

      for (let i = 0; i < bodyBlocks.length; i++) {
        const b = bodyBlocks[i];
        const w = b.box[2] - b.box[0];
        if (w >= pageW * 0.56) {
          if (b.box[1] <= minColY + 24) { b.col = 0; fullTop.push(b); }
          else if (b.box[1] >= maxColY - 24) { b.col = 0; fullBot.push(b); }
          else { b.col = 0; fullTop.push(b); }
        } else {
          const cx = (b.box[0] + b.box[2]) * 0.5;
          if (cx < gutterX) { b.col = 1; colL.push(b); }
          else { b.col = 2; colR.push(b); }
        }
      }
      const byY = (a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0];
      fullTop.sort(byY); colL.sort(byY); colR.sort(byY); fullBot.sort(byY);
      const ordered = [...fullTop, ...colL, ...colR, ...fullBot];
      ordered.forEach((b, idx) => { b.order = idx; });
    } else {
      bodyBlocks.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
      bodyBlocks.forEach((b, idx) => { b.col = 0; b.order = idx; });
    }

    const marginBlocks = blocks.filter((b) => b.role === "margin").sort((a, b) => a.box[1] - b.box[1]);
    marginBlocks.forEach((b, idx) => { b.order = bodyBlocks.length + idx; });
    const lockedBlocks = blocks.filter((b) => b.role === "locked");
    lockedBlocks.forEach((b, idx) => { b.order = bodyBlocks.length + marginBlocks.length + idx; });

    return {
      blocks,
      bodyBlocks,
      marginBlocks,
      lockedBlocks,
      detectedColumns,
      gutterX,
      medianH
    };
  }

  // =========================================================================
  // 1.8 INTERNAL BLOCK TIDYING (Deskew + Math "=" Align + Uniform Line Pitch)
  // =========================================================================
  function tidyBlockInternals(block, mode, paperPitch, medianH) {
    // Atomic blocks (image_group, table, drawing, locked, connector, other) keep exact internal geometry
    if (!block.lines || !block.lines.length || block.role === "locked") {
      return {
        items: block.items.map((it) => stripInternal(it)),
        box: block.box.slice()
      };
    }

    const lines = block.lines;
    const uniformSpacing = mode === "spacing" || mode === "reflow" || mode === "paginate";
    const pitch = paperPitch || Math.max(24, Math.round(medianH * 1.42));

    // Shared "=" X coordinate for math derivations
    let targetEqRelX = null;
    if (block.kind === "math" && lines.length >= 2) {
      const eqs = lines.map((l) => l.eqOffsetX).filter((v) => v !== null);
      if (eqs.length >= 2) {
        targetEqRelX = Math.max(...eqs);
      }
    }

    const baseX = block.box[0];
    let curY = block.box[1];
    const outItems = [];
    const outBoxes = [];

    for (let li = 0; li < lines.length; li++) {
      const L = lines[li];
      const lH = Math.max(14, L.box[3] - L.box[1]);
      // Target Y for this line
      let targetTopY;
      if (li === 0) {
        targetTopY = L.box[1];
      } else if (uniformSpacing) {
        targetTopY = curY + Math.max(6, pitch - lH * 0.35);
      } else {
        targetTopY = Math.max(L.box[1], curY + 4);
      }

      // Target X for this line
      let targetLeftX = L.box[0];
      if (targetEqRelX !== null && L.eqOffsetX !== null) {
        // Align "=" sign across all equations in the derivation
        targetLeftX = baseX + (targetEqRelX - L.eqOffsetX);
      } else if (uniformSpacing) {
        // Standardize indentation relative to block left edge
        const relIndent = L.box[0] - baseX;
        const level = clamp(Math.round(relIndent / 26), 0, 3);
        targetLeftX = baseX + level * 26;
      } else if (block.kind === "paragraph" || block.kind === "list") {
        // In align-only mode, snap small jitter (< 18px) to block left edge
        if (Math.abs(L.box[0] - baseX) <= 18) targetLeftX = baseX;
      }

      const dxLine = targetLeftX - L.box[0];

      if (L.source === "ink" && L.glyphs) {
        // Deskew slanted handwriting line by vertically leveling each glyph onto horizontal baseline
        const targetMidY = targetTopY + lH * 0.5;
        let lineMinY = 1e9, lineMaxY = -1e9;
        for (let gi = 0; gi < L.glyphs.length; gi++) {
          const g = L.glyphs[gi];
          const expectedY = L.meanY + L.slope * (g.cx - L.meanX);
          const dyGlyph = targetMidY - expectedY;
          for (let si = 0; si < g.strokes.length; si++) {
            const moved = transformItem(g.strokes[si], dxLine, dyGlyph, 1, 0, 0);
            const mb = getBox({ ...moved, _pts: unpackPoints(moved.p), w_box: g.strokes[si].w_box, h_box: g.strokes[si].h_box });
            outItems.push(moved);
            outBoxes.push(mb);
            if (mb[1] < lineMinY) lineMinY = mb[1];
            if (mb[3] > lineMaxY) lineMaxY = mb[3];
          }
        }
        curY = Number.isFinite(lineMaxY) ? lineMaxY : targetTopY + lH;
      } else {
        const dyLine = targetTopY - L.box[1];
        for (let ii = 0; ii < L.items.length; ii++) {
          const moved = transformItem(L.items[ii], dxLine, dyLine, 1, 0, 0);
          outItems.push(moved);
          outBoxes.push(getBox(moved));
        }
        curY = targetTopY + lH;
      }
    }

    return {
      items: outItems,
      box: outBoxes.length ? boxUnion(outBoxes) : block.box.slice()
    };
  }

  // =========================================================================
  // 1.9 OVERLAP RESOLVER & 4 LAYOUT MODES (align, spacing, reflow, paginate)
  // =========================================================================
  const PAPER_PITCH = { lines: 32, cornell: 32, narrow: 24, todo: 36 };

  function pushDownPastObstacles(box, obstacles, padY = 8) {
    let b = box.slice();
    for (let iter = 0; iter < 120; iter++) {
      let maxBot = -Infinity;
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        if (b[0] < o[2] + 2 && o[0] < b[2] + 2 && b[1] < o[3] + padY && o[1] < b[3] + padY) {
          if (o[3] + padY > maxBot) maxBot = o[3] + padY;
        }
      }
      if (maxBot === -Infinity || maxBot <= b[1] + EPS) break;
      const dy = maxBot - b[1];
      b[1] += dy;
      b[3] += dy;
    }
    return b;
  }

  function clampBoxToPage(box, pageW, pageH, mx = MARGIN_X, my = MARGIN_Y) {
    const w = box[2] - box[0], h = box[3] - box[1];
    let x = box[0], y = box[1];
    if (x < mx) x = mx;
    if (x + w > pageW - mx) x = Math.max(mx, pageW - mx - w);
    if (y < my) y = my;
    return [x, y, x + w, y + h];
  }

  function computePlan(pageOrItems, options = {}) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const { list, isMap, size, paper, tint } = extractItemsList(pageOrItems);
    const [pageW, pageH] = size;
    const mode = ["align", "spacing", "reflow", "paginate"].includes(options.mode) ? options.mode : "spacing";
    const selection = options.selection || null;
    const disabledBlocks = new Set(options.disabledBlocks || []);
    const roleOverrides = options.roleOverrides || {};
    const targetCols = options.columns === 1 || options.columns === 2 ? options.columns : null;
    const paperPitch = PAPER_PITCH[paper] || 0;

    // Analyze entire page so image groups stay intact even under partial selection
    const struct = analyzePageStructure(list, size, { roleOverrides });

    // Determine which blocks are in-scope for tidying
    const activeBlocks = [];
    const fixedObstacles = []; // [l, t, r, b]
    const blockResults = new Map(); // blockId -> { block, enabled, origBox, newBox, pageIndex, items }

    for (let i = 0; i < struct.blocks.length; i++) {
      const blk = struct.blocks[i];
      const inSel = !selection || blk.items.some((it) => itemInSelection(it, selection));
      const isLocked = blk.role === "locked";
      const isDisabled = disabledBlocks.has(blk.id);
      if (!inSel || isLocked || isDisabled) {
        fixedObstacles.push(blk.box.slice());
        blockResults.set(blk.id, {
          id: blk.id,
          kind: blk.kind,
          role: blk.role,
          imageId: blk.imageId,
          inSelection: inSel,
          enabled: !isDisabled && !isLocked && inSel,
          origBox: blk.box.slice(),
          newBox: blk.box.slice(),
          pageIndex: 0,
          items: blk.items.map(stripInternal)
        });
      } else {
        activeBlocks.push(blk);
      }
    }

    // Prepare internally tidied versions of active blocks
    const tidiedMap = new Map();
    for (let i = 0; i < activeBlocks.length; i++) {
      const blk = activeBlocks[i];
      tidiedMap.set(blk.id, tidyBlockInternals(blk, mode, paperPitch, struct.medianH));
    }

    // Separate active blocks into body and margin
    const activeBody = activeBlocks.filter((b) => b.role !== "margin").sort((a, b) => a.order - b.order);
    const activeMargin = activeBlocks.filter((b) => b.role === "margin").sort((a, b) => a.box[1] - b.box[1]);

    const hasMargins = activeMargin.length > 0;
    const marginColW = hasMargins ? Math.min(168, Math.round(pageW * 0.21)) : 0;
    const contentLeft = MARGIN_X;
    const contentRight = pageW - MARGIN_X - (hasMargins ? marginColW + GAP_X : 0);
    const contentW = Math.max(240, contentRight - contentLeft);

    const placeBlockWithTransform = (blk, tidied, targetX, targetY, scale = 1, pageIndex = 0) => {
      const ob = tidied.box;
      const dx = targetX - ob[0];
      const dy = targetY - ob[1];
      const finalItems = tidied.items.map((it) => {
        // Re-attach _pts for stroke transform if needed
        const src = it.t === "s" ? { ...it, _pts: unpackPoints(it.p) } : it;
        const m = transformItem(src, dx, dy, scale, ob[0], ob[1]);
        m.pageIndex = pageIndex;
        return m;
      });
      const nw = (ob[2] - ob[0]) * scale;
      const nh = (ob[3] - ob[1]) * scale;
      const newBox = [targetX, targetY, targetX + nw, targetY + nh];
      blockResults.set(blk.id, {
        id: blk.id,
        kind: blk.kind,
        role: blk.role,
        imageId: blk.imageId,
        inSelection: true,
        enabled: true,
        origBox: blk.box.slice(),
        newBox,
        pageIndex,
        items: finalItems
      });
      return newBox;
    };

    const placedObstaclesByPage = new Map();
    placedObstaclesByPage.set(0, fixedObstacles.slice());
    const getObs = (pIdx) => {
      let arr = placedObstaclesByPage.get(pIdx);
      if (!arr) { arr = []; placedObstaclesByPage.set(pIdx, arr); }
      return arr;
    };

    if (mode === "align") {
      // Mode 1: Align only — snap to dominant column edges, deskew, align "=", resolve overlaps minimally
      const guidesX = [contentLeft];
      if (struct.detectedColumns === 2) {
        guidesX.push(Math.round(contentLeft + (contentW + GAP_X) * 0.5));
      }
      for (let i = 0; i < activeBody.length; i++) {
        const blk = activeBody[i];
        const td = tidiedMap.get(blk.id);
        let box = td.box.slice();
        // Snap left edge to nearest guide within 36px
        let bestX = box[0];
        let bestDist = 36;
        for (let g = 0; g < guidesX.length; g++) {
          const d = Math.abs(box[0] - guidesX[g]);
          if (d <= bestDist) { bestDist = d; bestX = guidesX[g]; }
        }
        const bw = box[2] - box[0], bh = box[3] - box[1];
        let scale = 1;
        if (bw > contentW) scale = contentW / bw;
        const sw = bw * scale, sh = bh * scale;
        let cand = clampBoxToPage([bestX, box[1], bestX + sw, box[1] + sh], contentRight + MARGIN_X, pageH, contentLeft, MARGIN_Y);
        const obs = getObs(0);
        cand = pushDownPastObstacles(cand, obs, 6);
        const finalBox = placeBlockWithTransform(blk, td, cand[0], cand[1], scale, 0);
        obs.push(finalBox);
      }
    } else if (mode === "spacing") {
      // Mode 2: Uniform spacing & indentation, keeping detected column count
      const cols = struct.detectedColumns === 2 ? 2 : 1;
      const colW = cols === 2 ? (contentW - GAP_X) * 0.5 : contentW;
      const colX = cols === 2 ? [contentLeft, contentLeft + colW + GAP_X] : [contentLeft];
      const curY = cols === 2 ? [MARGIN_Y, MARGIN_Y] : [MARGIN_Y];
      const obs = getObs(0);

      for (let i = 0; i < activeBody.length; i++) {
        const blk = activeBody[i];
        const td = tidiedMap.get(blk.id);
        const bw = td.box[2] - td.box[0], bh = td.box[3] - td.box[1];
        const isFull = cols === 1 || blk.kind === "title" || bw > colW * 1.15;
        const cIdx = isFull ? 0 : (blk.col === 2 ? 1 : 0);
        const availW = isFull ? contentW : colW;
        const scale = bw > availW ? availW / bw : 1;
        const sw = bw * scale, sh = bh * scale;

        const baseTop = isFull ? Math.max(...curY) : curY[cIdx];
        const extraTop = blk.kind === "title" && i > 0 ? 10 : 0;
        let x = isFull ? contentLeft : colX[cIdx];
        if (!isFull && blk.kind === "list") x += 8;
        let y = baseTop + extraTop;
        let cand = pushDownPastObstacles([x, y, x + sw, y + sh], obs, GAP_Y);
        const finalBox = placeBlockWithTransform(blk, td, cand[0], cand[1], scale, 0);
        obs.push(finalBox);

        const nextY = finalBox[3] + (blk.kind === "title" ? GAP_Y * 0.85 : GAP_Y);
        if (isFull) {
          for (let k = 0; k < curY.length; k++) curY[k] = Math.max(curY[k], nextY);
        } else {
          curY[cIdx] = nextY;
        }
      }
    } else if (mode === "reflow") {
      // Mode 3: Reflow into target columns (default 2 if unspecified, or user-chosen 1 or 2)
      const cols = targetCols || (struct.detectedColumns === 2 ? 1 : 2);
      const colW = cols === 2 ? (contentW - GAP_X) * 0.5 : contentW;
      const colX = cols === 2 ? [contentLeft, contentLeft + colW + GAP_X] : [contentLeft];
      const curY = cols === 2 ? [MARGIN_Y, MARGIN_Y] : [MARGIN_Y];
      const obs = getObs(0);

      // Estimate balanced split point for 2-column reflow
      let totalH = 0;
      for (let i = 0; i < activeBody.length; i++) {
        const td = tidiedMap.get(activeBody[i].id);
        totalH += (td.box[3] - td.box[1]) + GAP_Y;
      }
      const halfH = Math.max(pageH * 0.35, totalH * 0.52);

      for (let i = 0; i < activeBody.length; i++) {
        const blk = activeBody[i];
        const td = tidiedMap.get(blk.id);
        const bw = td.box[2] - td.box[0], bh = td.box[3] - td.box[1];
        const isBanner = blk.kind === "title" && i === 0;
        const isFull = cols === 1 || isBanner;
        let cIdx = 0;
        if (!isFull && cols === 2) {
          cIdx = curY[0] <= halfH && curY[0] <= pageH - MARGIN_Y - bh ? 0 : 1;
          if (curY[1] < curY[0] - 80 && curY[0] > MARGIN_Y + 40) cIdx = 1;
        }
        const availW = isFull ? contentW : colW;
        const scale = bw > availW ? availW / bw : 1;
        const sw = bw * scale, sh = bh * scale;
        const x = isFull ? contentLeft : colX[cIdx];
        const y = isFull ? Math.max(...curY) : curY[cIdx];

        let cand = pushDownPastObstacles([x, y, x + sw, y + sh], obs, GAP_Y);
        const finalBox = placeBlockWithTransform(blk, td, cand[0], cand[1], scale, 0);
        obs.push(finalBox);

        const nextY = finalBox[3] + GAP_Y;
        if (isFull) {
          for (let k = 0; k < curY.length; k++) curY[k] = Math.max(curY[k], nextY);
        } else {
          curY[cIdx] = nextY;
        }
      }
    } else if (mode === "paginate") {
      // Mode 4: Auto-paginate across multiple A4 pages with orphan-heading protection
      const cols = targetCols || 1;
      const colW = cols === 2 ? (contentW - GAP_X) * 0.5 : contentW;
      const colX = cols === 2 ? [contentLeft, contentLeft + colW + GAP_X] : [contentLeft];
      const maxY = pageH - MARGIN_Y;
      const usableH = maxY - MARGIN_Y;

      let pageIdx = 0;
      let colIdx = 0;
      let curY = MARGIN_Y;

      for (let i = 0; i < activeBody.length; i++) {
        const blk = activeBody[i];
        const td = tidiedMap.get(blk.id);
        const bw = td.box[2] - td.box[0], bh = td.box[3] - td.box[1];
        const isBanner = blk.kind === "title" && cols === 2 && bw > colW * 1.1;
        const availW = isBanner || cols === 1 ? contentW : colW;
        let scale = 1;
        if (bw > availW) scale = Math.min(scale, availW / bw);
        if (bh * scale > usableH) scale = Math.min(scale, usableH / bh);
        const sw = bw * scale, sh = bh * scale;

        // Orphan heading prevention: if title + next block won't fit, move title to next column/page
        let neededH = sh;
        if (blk.kind === "title" && i + 1 < activeBody.length) {
          const nextTd = tidiedMap.get(activeBody[i + 1].id);
          const nextH = Math.min(usableH * 0.4, nextTd.box[3] - nextTd.box[1]);
          neededH = sh + GAP_Y + nextH;
        }

        const advanceSlot = () => {
          if (cols === 2 && colIdx === 0 && !isBanner) {
            colIdx = 1;
            curY = MARGIN_Y;
          } else {
            pageIdx++;
            colIdx = 0;
            curY = MARGIN_Y;
          }
        };

        if (curY > MARGIN_Y + 4 && curY + neededH > maxY) {
          advanceSlot();
        }

        let obs = getObs(pageIdx);
        let x = isBanner ? contentLeft : colX[colIdx];
        let cand = pushDownPastObstacles([x, curY, x + sw, curY + sh], obs, GAP_Y);
        if (cand[3] > maxY && curY > MARGIN_Y + 4) {
          advanceSlot();
          obs = getObs(pageIdx);
          x = isBanner ? contentLeft : colX[colIdx];
          cand = pushDownPastObstacles([x, curY, x + sw, curY + sh], obs, GAP_Y);
        }

        const finalBox = placeBlockWithTransform(blk, td, cand[0], cand[1], scale, pageIdx);
        obs.push(finalBox);
        curY = finalBox[3] + GAP_Y;
      }
    }

    // Place margin notes in dedicated right margin column (never overlapping body or each other)
    if (activeMargin.length) {
      const mLeft = contentRight + GAP_X;
      let mPage = 0;
      let mY = MARGIN_Y;
      for (let i = 0; i < activeMargin.length; i++) {
        const blk = activeMargin[i];
        const td = tidiedMap.get(blk.id);
        const bw = td.box[2] - td.box[0], bh = td.box[3] - td.box[1];
        const scale = bw > marginColW ? marginColW / bw : 1;
        const sw = bw * scale, sh = bh * scale;
        const desiredY = mode === "align" ? Math.max(mY, blk.box[1]) : mY;
        let obs = getObs(mPage);
        let cand = pushDownPastObstacles([mLeft, desiredY, mLeft + sw, desiredY + sh], obs, 10);
        if (mode === "paginate" && cand[3] > pageH - MARGIN_Y && mY > MARGIN_Y + 4) {
          mPage++;
          mY = MARGIN_Y;
          obs = getObs(mPage);
          cand = pushDownPastObstacles([mLeft, mY, mLeft + sw, mY + sh], obs, 10);
        }
        const finalBox = placeBlockWithTransform(blk, td, cand[0], cand[1], scale, mPage);
        obs.push(finalBox);
        mY = finalBox[3] + 12;
      }
    }

    // Assemble multi-page & flat outputs
    let maxPageIdx = 0;
    const flatItems = [];
    const blocksOut = [];
    for (const br of blockResults.values()) {
      blocksOut.push(br);
      if (br.pageIndex > maxPageIdx) maxPageIdx = br.pageIndex;
      for (let i = 0; i < br.items.length; i++) {
        flatItems.push(br.items[i]);
      }
    }

    const pages = [];
    for (let p = 0; p <= maxPageIdx; p++) {
      const pBlocks = blocksOut.filter((b) => b.pageIndex === p);
      const pItems = [];
      for (let i = 0; i < pBlocks.length; i++) {
        for (let j = 0; j < pBlocks[i].items.length; j++) {
          const clone = deepClone(pBlocks[i].items[j]);
          delete clone.pageIndex;
          pItems.push(clone);
        }
      }
      pages.push({
        pageIndex: p,
        size: size.slice(),
        paper,
        tint,
        items: isMap ? Object.fromEntries(pItems.map((it) => [it.id, it])) : pItems,
        itemsList: pItems,
        blocks: pBlocks
      });
    }

    const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;

    return {
      mode,
      size: size.slice(),
      paper,
      tint,
      isMap,
      detectedColumns: struct.detectedColumns,
      elapsedMs,
      blocks: blocksOut,
      items: flatItems,
      pages
    };
  }

  // =========================================================================
  // 1.10 APPLY & SINGLE-STEP UNDO SNAPSHOT
  // =========================================================================
  function createSnapshot(pageOrItems) {
    return JSON.stringify(pageOrItems);
  }

  function restoreSnapshot(snapshotStr) {
    return JSON.parse(snapshotStr);
  }

  function applyPlan(pageOrItems, plan) {
    const snapshot = createSnapshot(pageOrItems);
    const p0 = plan.pages[0] || { items: plan.isMap ? {} : [], itemsList: [] };
    let nextPage;
    if (Array.isArray(pageOrItems)) {
      nextPage = p0.itemsList.map(deepClone);
    } else {
      nextPage = deepClone(pageOrItems);
      nextPage.items = plan.isMap
        ? Object.fromEntries(p0.itemsList.map((it) => [it.id, deepClone(it)]))
        : p0.itemsList.map(deepClone);
      if (plan.pages.length > 1) {
        nextPage.overflowPages = plan.pages.slice(1).map((pg) => ({
          size: pg.size.slice(),
          paper: pg.paper,
          tint: pg.tint,
          items: plan.isMap
            ? Object.fromEntries(pg.itemsList.map((it) => [it.id, deepClone(it)]))
            : pg.itemsList.map(deepClone)
        }));
      } else {
        delete nextPage.overflowPages;
      }
    }
    return {
      page: nextPage,
      pages: plan.pages,
      undo: () => restoreSnapshot(snapshot),
      snapshot
    };
  }

  // =========================================================================
  // 1.11 PURE RENDERERS: Canvas 2D draw(ctx, item) & SVG string toSVG()
  // =========================================================================
  const escXML = (s) => String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function adaptColor(c, darkPaper, isAccent = false) {
    if (!darkPaper) return c || (isAccent ? "#4C5E70" : "#1d2530");
    const low = String(c || "").toLowerCase();
    if (!low || low === "#1d2530" || low === "#1e262e" || low === "#000000" || low === "#000") return "#e4eaf0";
    if (low === "#4c5e70") return "#A4B3C2";
    return c;
  }

  function draw(ctx, rawItem, opts = {}) {
    if (!ctx || !rawItem) return;
    const it = rawItem._pts ? rawItem : sanitizeItem(rawItem, 0);
    if (!it) return;
    const darkPaper = Boolean(opts.darkPaper);
    ctx.save();
    if (it.t === "s") {
      const pts = it._pts || unpackPoints(it.p);
      if (pts.length) {
        const isMarker = it.k === "marker";
        const isTape = it.k === "tape";
        ctx.globalAlpha = isMarker ? 0.35 : isTape ? 0.85 : it.k === "pencil" ? 0.82 : 1;
        ctx.strokeStyle = adaptColor(it.c, darkPaper);
        ctx.lineWidth = Math.max(0.6, it.w || 2.2);
        ctx.lineCap = isTape ? "butt" : "round";
        ctx.lineJoin = "round";
        if (it.d) ctx.setLineDash(it.d === 2 ? [1, it.w * 2.4] : [it.w * 2.5 + 2, it.w * 2 + 2]);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        if (pts.length === 1) {
          ctx.lineTo(pts[0][0] + 0.1, pts[0][1]);
        } else {
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
            const my = (pts[i][1] + pts[i + 1][1]) * 0.5;
            ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last[0], last[1]);
        }
        ctx.stroke();
      }
    } else if (it.t === "x") {
      if (it.bg) {
        ctx.fillStyle = it.bg;
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeStyle = "rgba(76,94,112,0.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(it.x, it.y, it.w, it.h);
      }
      ctx.fillStyle = it.bg ? (it.c || "#1d2530") : adaptColor(it.c, darkPaper);
      const fSize = it.size || 15;
      ctx.font = `${it.bold || fSize >= 20 ? "600 " : ""}${fSize}px "Segoe UI","Noto Sans TC","PingFang TC",sans-serif`;
      ctx.textBaseline = "top";
      const text = it.tex || it.text || "";
      const lines = text.split("\n");
      const lh = fSize * 1.32;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], it.x + (it.bg ? 6 : 2), it.y + (it.bg ? 6 : 2) + i * lh, Math.max(20, it.w - 4));
      }
    } else if (it.t === "i") {
      const pic = opts.images && opts.images[it.id];
      if (pic && pic.complete && pic.naturalWidth) {
        ctx.drawImage(pic, it.x, it.y, it.w, it.h);
      } else {
        ctx.fillStyle = it.fill || "rgba(76,94,112,0.12)";
        ctx.strokeStyle = it.c || "#4C5E70";
        ctx.lineWidth = 1.4;
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeRect(it.x, it.y, it.w, it.h);
        // Subtle minimalist image icon lines inside placeholder
        ctx.beginPath();
        ctx.moveTo(it.x + it.w * 0.15, it.y + it.h * 0.78);
        ctx.lineTo(it.x + it.w * 0.42, it.y + it.h * 0.45);
        ctx.lineTo(it.x + it.w * 0.62, it.y + it.h * 0.65);
        ctx.lineTo(it.x + it.w * 0.78, it.y + it.h * 0.48);
        ctx.lineTo(it.x + it.w * 0.90, it.y + it.h * 0.78);
        ctx.stroke();
        if (it.label) {
          ctx.fillStyle = "#4C5E70";
          ctx.font = '500 12px "Segoe UI","Noto Sans TC",sans-serif';
          ctx.textBaseline = "top";
          ctx.fillText(it.label, it.x + 8, it.y + 8, Math.max(20, it.w - 16));
        }
      }
    } else if (it.t === "b") {
      ctx.strokeStyle = it.c || "#4C5E70";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let r = 0; r <= it.rows; r++) {
        const y = it.y + (it.h * r) / it.rows;
        ctx.moveTo(it.x, y); ctx.lineTo(it.x + it.w, y);
      }
      for (let c = 0; c <= it.cols; c++) {
        const x = it.x + (it.w * c) / it.cols;
        ctx.moveTo(x, it.y); ctx.lineTo(x, it.y + it.h);
      }
      ctx.stroke();
      if (Array.isArray(it.cells)) {
        ctx.fillStyle = "#1d2530";
        ctx.font = '12px "Segoe UI","Noto Sans TC",sans-serif';
        ctx.textBaseline = "middle";
        const cw = it.w / it.cols, ch = it.h / it.rows;
        for (let r = 0; r < it.rows; r++) {
          const rowArr = it.cells[r];
          if (!Array.isArray(rowArr)) continue;
          for (let c = 0; c < it.cols; c++) {
            if (rowArr[c]) ctx.fillText(String(rowArr[c]), it.x + c * cw + 6, it.y + (r + 0.5) * ch, Math.max(8, cw - 10));
          }
        }
      }
    } else if (it.t === "c") {
      const [x1, y1, x2, y2] = it.q;
      const [nx1, ny1, nx2, ny2] = it.n || [0, 0, 0, 0];
      const k = Math.max(20, Math.hypot(x2 - x1, y2 - y1) * 0.35);
      ctx.strokeStyle = it.c || "#4C5E70";
      ctx.fillStyle = it.c || "#4C5E70";
      ctx.lineWidth = it.lw || 2;
      ctx.lineCap = "round";
      if (it.d) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      if (nx1 || ny1 || nx2 || ny2) {
        ctx.bezierCurveTo(x1 + nx1 * k, y1 + ny1 * k, x2 + nx2 * k, y2 + ny2 * k, x2, y2);
      } else {
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (it.e !== 0) {
        const ang = (nx2 || ny2) ? Math.atan2(-ny2, -nx2) : Math.atan2(y2 - y1, x2 - x1);
        const r = 7 + (it.lw || 2) * 2;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - r * Math.cos(ang - 0.42), y2 - r * Math.sin(ang - 0.42));
        ctx.lineTo(x2 - r * Math.cos(ang + 0.42), y2 - r * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawPaper(ctx, size, paper, tint) {
    const [w, h] = size;
    const isDark = /^#[0-4]/.test(tint || "");
    ctx.save();
    ctx.fillStyle = tint || "#fbf6e9";
    ctx.fillRect(0, 0, w, h);
    const rule = isDark ? "#3f4650" : "#cdd8e4";
    if (paper === "lines" || paper === "narrow") {
      const step = paper === "narrow" ? 24 : 32;
      ctx.strokeStyle = rule;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let y = 96; y <= h - 28; y += step) {
        ctx.moveTo(36, y); ctx.lineTo(w - 24, y);
      }
      ctx.stroke();
    } else if (paper === "grid") {
      ctx.strokeStyle = rule;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let x = 24; x < w; x += 24) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = 24; y < h; y += 24) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
    } else if (paper === "dots") {
      ctx.fillStyle = rule;
      for (let x = 24; x < w; x += 24) {
        for (let y = 24; y < h; y += 24) ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      }
    }
    ctx.restore();
  }

  function drawPage(ctx, pageOrItems, opts = {}) {
    const { list, size, paper, tint } = extractItemsList(pageOrItems);
    const usedTint = opts.tint || tint;
    const darkPaper = /^#[0-4]/.test(usedTint || "");
    drawPaper(ctx, size, opts.paper || paper, usedTint);
    const layer = (s) => (s.t === "i" ? 0 : s.bg || s.t === "b" ? 1 : s.k === "marker" ? 2 : s.k === "tape" ? 4 : 3);
    list.sort((a, b) => layer(a) - layer(b) || num(a.at) - num(b.at));
    const itemOpts = { ...opts, darkPaper };
    for (let i = 0; i < list.length; i++) draw(ctx, list[i], itemOpts);
  }

  function toSVG(pageOrItems, opts = {}) {
    const { list, size, paper, tint } = extractItemsList(pageOrItems);
    const [w, h] = size;
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${opts.width || w}" height="${opts.height || h}">`,
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${escXML(opts.tint || tint)}"/>`
    ];
    if (paper === "lines" || paper === "narrow") {
      const step = paper === "narrow" ? 24 : 32;
      let d = "";
      for (let y = 96; y <= h - 28; y += step) d += `M36 ${y}H${w - 24}`;
      parts.push(`<path d="${d}" stroke="#cdd8e4" stroke-width="0.8" fill="none"/>`);
    }

    const layer = (s) => (s.t === "i" ? 0 : s.bg || s.t === "b" ? 1 : s.k === "marker" ? 2 : s.k === "tape" ? 4 : 3);
    list.sort((a, b) => layer(a) - layer(b) || num(a.at) - num(b.at));

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (it.t === "s") {
        const pts = it._pts || unpackPoints(it.p);
        if (!pts.length) continue;
        let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
        if (pts.length === 1) {
          d += ` l0.1 0`;
        } else {
          for (let j = 1; j < pts.length - 1; j++) {
            const mx = ((pts[j][0] + pts[j + 1][0]) * 0.5).toFixed(1);
            const my = ((pts[j][1] + pts[j + 1][1]) * 0.5).toFixed(1);
            d += ` Q${pts[j][0].toFixed(1)} ${pts[j][1].toFixed(1)} ${mx} ${my}`;
          }
          const last = pts[pts.length - 1];
          d += ` L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
        }
        const op = it.k === "marker" ? 0.35 : it.k === "pencil" ? 0.82 : 1;
        parts.push(`<path d="${d}" fill="none" stroke="${escXML(it.c)}" stroke-width="${(it.w || 2.2).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`);
      } else if (it.t === "x") {
        if (it.bg) {
          parts.push(`<rect x="${it.x.toFixed(1)}" y="${it.y.toFixed(1)}" width="${it.w.toFixed(1)}" height="${it.h.toFixed(1)}" fill="${escXML(it.bg)}" stroke="rgba(76,94,112,0.28)"/>`);
        }
        const fSize = it.size || 15;
        const lines = String(it.tex || it.text || "").split("\n");
        const lh = fSize * 1.32;
        for (let j = 0; j < lines.length; j++) {
          const tx = (it.x + (it.bg ? 6 : 2)).toFixed(1);
          const ty = (it.y + (it.bg ? 6 : 2) + fSize + j * lh).toFixed(1);
          parts.push(`<text x="${tx}" y="${ty}" fill="${escXML(it.c)}" font-size="${fSize}" font-family="Segoe UI,Noto Sans TC,sans-serif">${escXML(lines[j])}</text>`);
        }
      } else if (it.t === "i") {
        parts.push(`<rect x="${it.x.toFixed(1)}" y="${it.y.toFixed(1)}" width="${it.w.toFixed(1)}" height="${it.h.toFixed(1)}" fill="rgba(76,94,112,0.12)" stroke="${escXML(it.c || "#4C5E70")}" stroke-width="1.4"/>`);
        if (it.label) {
          parts.push(`<text x="${(it.x + 8).toFixed(1)}" y="${(it.y + 20).toFixed(1)}" fill="#4C5E70" font-size="12" font-family="Segoe UI,Noto Sans TC,sans-serif">${escXML(it.label)}</text>`);
        }
      } else if (it.t === "b") {
        let d = "";
        for (let r = 0; r <= it.rows; r++) {
          const y = (it.y + (it.h * r) / it.rows).toFixed(1);
          d += `M${it.x.toFixed(1)} ${y}H${(it.x + it.w).toFixed(1)}`;
        }
        for (let c = 0; c <= it.cols; c++) {
          const x = (it.x + (it.w * c) / it.cols).toFixed(1);
          d += `M${x} ${it.y.toFixed(1)}V${(it.y + it.h).toFixed(1)}`;
        }
        parts.push(`<path d="${d}" fill="none" stroke="${escXML(it.c)}" stroke-width="1.2"/>`);
      } else if (it.t === "c") {
        const [x1, y1, x2, y2] = it.q;
        const [nx1, ny1, nx2, ny2] = it.n || [0, 0, 0, 0];
        const k = Math.max(20, Math.hypot(x2 - x1, y2 - y1) * 0.35);
        const d = (nx1 || ny1 || nx2 || ny2)
          ? `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1 + nx1 * k).toFixed(1)} ${(y1 + ny1 * k).toFixed(1)} ${(x2 + nx2 * k).toFixed(1)} ${(y2 + ny2 * k).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
          : `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
        parts.push(`<path d="${d}" fill="none" stroke="${escXML(it.c)}" stroke-width="${it.lw || 2}" stroke-linecap="round"/>`);
        if (it.e !== 0) {
          const ang = (nx2 || ny2) ? Math.atan2(-ny2, -nx2) : Math.atan2(y2 - y1, x2 - x1);
          const r = 7 + (it.lw || 2) * 2;
          const p1x = (x2 - r * Math.cos(ang - 0.42)).toFixed(1), p1y = (y2 - r * Math.sin(ang - 0.42)).toFixed(1);
          const p2x = (x2 - r * Math.cos(ang + 0.42)).toFixed(1), p2y = (y2 - r * Math.sin(ang + 0.42)).toFixed(1);
          parts.push(`<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${p1x},${p1y} ${p2x},${p2y}" fill="${escXML(it.c)}"/>`);
        }
      }
    }
    parts.push("</svg>");
    return parts.join("");
  }

  const Core = {
    A4,
    packPoints,
    unpackPoints,
    sanitizeItem,
    extractItemsList,
    getBox,
    MathParser,
    bindImageGroups,
    groupStrokesToLines,
    analyzePageStructure,
    computePlan,
    applyPlan,
    createSnapshot,
    restoreSnapshot,
    draw,
    drawPage,
    toSVG
  };

  // =========================================================================
  // PART 2: UI LAYER (Browser / WebView2, integrates with host helpers)
  // =========================================================================
  function createUI(host) {
    const T = host.T || ((zh) => zh);
    const h = host.h;
    const icon = host.icon || ((n) => n);
    const btn = host.btn;
    const menu = host.menu;
    const row = host.row;
    const shut = host.shut || (() => {});
    const say = host.say || (() => {});

    const MODES = [
      { id: "align", zh: "只對齊", en: "Align only" },
      { id: "spacing", zh: "統一行距與縮排", en: "Uniform spacing" },
      { id: "reflow", zh: "重新分欄", en: "Reflow columns" },
      { id: "paginate", zh: "自動換頁", en: "Auto-paginate" }
    ];

    const ROLES = [
      { id: "auto", zh: "自動", en: "Auto" },
      { id: "body", zh: "正文", en: "Body" },
      { id: "margin", zh: "旁註", en: "Margin" },
      { id: "locked", zh: "鎖定", en: "Locked" }
    ];

    const KIND_LABEL = {
      title: () => T("標題", "Heading"),
      paragraph: () => T("段落", "Paragraph"),
      list: () => T("清單", "List"),
      math: () => T("算式推導", "Equation"),
      margin: () => T("旁註", "Margin"),
      image_group: () => T("圖片與標註", "Image group"),
      table: () => T("表格", "Table"),
      drawing: () => T("手繪圖", "Drawing"),
      locked: () => T("已鎖定", "Locked"),
      connector: () => T("連接線", "Connector"),
      other: () => T("物件", "Item")
    };

    let modalEl = null;
    let state = null;
    let keyHandler = null;

    function closePreview() {
      if (keyHandler) {
        document.removeEventListener("keydown", keyHandler);
        keyHandler = null;
      }
      if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
      modalEl = null;
      state = null;
    }

    function openPreview({ page, selection = null, initialMode = "spacing", onApply }) {
      closePreview();
      state = {
        page,
        selection,
        mode: initialMode,
        columns: null,
        disabledBlocks: new Set(),
        roleOverrides: {},
        previewPageIdx: 0,
        selectedBlockId: null,
        plan: null
      };

      const recompute = () => {
        state.plan = Core.computePlan(state.page, {
          mode: state.mode,
          selection: state.selection,
          columns: state.columns,
          disabledBlocks: Array.from(state.disabledBlocks),
          roleOverrides: state.roleOverrides
        });
        if (state.previewPageIdx >= state.plan.pages.length) {
          state.previewPageIdx = Math.max(0, state.plan.pages.length - 1);
        }
        renderModalContent();
      };

      modalEl = h("div", { class: "ty-backdrop", role: "dialog", "aria-modal": "true" });
      const panel = h("div", { class: "ty-modal" });
      modalEl.appendChild(panel);

      // Header bar
      const titleEl = h("div", { class: "ty-title" }, T("自動排版預覽", "Auto-Tidy Preview"));
      const modeTabs = h("div", { class: "ty-modes", role: "tablist" });
      const colWrap = h("div", { class: "ty-cols" });
      const statsEl = h("div", { class: "ty-stats" });
      const closeBtn = btn("close", T("關閉", "Close"), closePreview, { class: "ty-icon-btn" });
      const header = h("div", { class: "ty-header" }, titleEl, modeTabs, colWrap, statsEl, closeBtn);

      // Main split area: left original, right tidied, far-right block inspector
      const origCanvas = h("canvas", { class: "ty-canvas" });
      const tidyCanvas = h("canvas", { class: "ty-canvas" });
      const pagePager = h("div", { class: "ty-pager" });

      const leftPane = h("div", { class: "ty-pane" },
        h("div", { class: "ty-pane-head" }, T("原始頁面", "Original")),
        h("div", { class: "ty-canvas-wrap" }, origCanvas)
      );
      const rightPane = h("div", { class: "ty-pane" },
        h("div", { class: "ty-pane-head" }, h("span", {}, T("排版預覽", "Tidied")), pagePager),
        h("div", { class: "ty-canvas-wrap" }, tidyCanvas)
      );
      const blockListEl = h("div", { class: "ty-block-list", tabindex: "0" });
      const sidePane = h("div", { class: "ty-side" },
        h("div", { class: "ty-pane-head" }, T("區塊控制", "Blocks")),
        blockListEl
      );

      const body = h("div", { class: "ty-body" }, leftPane, rightPane, sidePane);

      // Footer
      const applyBtn = h("button", { class: "ty-btn ty-btn-primary", type: "button" }, T("套用排版", "Apply"));
      const cancelBtn = h("button", { class: "ty-btn", type: "button" }, T("取消", "Cancel"));
      applyBtn.addEventListener("click", () => {
        if (!state || !state.plan) return;
        const result = Core.applyPlan(state.page, state.plan);
        closePreview();
        if (typeof onApply === "function") onApply(result);
        say(T("已套用自動排版（可復原）", "Auto-tidy applied (undoable)"));
      });
      cancelBtn.addEventListener("click", closePreview);
      const footer = h("div", { class: "ty-footer" }, cancelBtn, applyBtn);

      panel.appendChild(header);
      panel.appendChild(body);
      panel.appendChild(footer);

      // Click on preview canvas to toggle a block on/off
      const handleCanvasClick = (canvas, isTidied) => (ev) => {
        if (!state || !state.plan) return;
        const rect = canvas.getBoundingClientRect();
        const [pw, ph] = state.plan.size;
        const px = ((ev.clientX - rect.left) / rect.width) * pw;
        const py = ((ev.clientY - rect.top) / rect.height) * ph;
        const candidates = state.plan.blocks.filter((b) =>
          b.inSelection && (!isTidied || b.pageIndex === state.previewPageIdx)
        );
        for (let i = candidates.length - 1; i >= 0; i--) {
          const b = candidates[i];
          const box = isTidied ? b.newBox : b.origBox;
          if (px >= box[0] - 6 && px <= box[2] + 6 && py >= box[1] - 6 && py <= box[3] + 6) {
            state.selectedBlockId = b.id;
            if (b.role !== "locked") {
              if (state.disabledBlocks.has(b.id)) state.disabledBlocks.delete(b.id);
              else state.disabledBlocks.add(b.id);
              recompute();
            } else {
              renderModalContent();
            }
            return;
          }
        }
      };

      origCanvas.addEventListener("click", handleCanvasClick(origCanvas, false));
      tidyCanvas.addEventListener("click", handleCanvasClick(tidyCanvas, true));

      // Double-click on canvas block to cycle role (auto -> body -> margin -> locked)
      const handleCanvasDblClick = (canvas, isTidied) => (ev) => {
        if (!state || !state.plan) return;
        const rect = canvas.getBoundingClientRect();
        const [pw, ph] = state.plan.size;
        const px = ((ev.clientX - rect.left) / rect.width) * pw;
        const py = ((ev.clientY - rect.top) / rect.height) * ph;
        const candidates = state.plan.blocks.filter((b) =>
          b.inSelection && (!isTidied || b.pageIndex === state.previewPageIdx)
        );
        for (let i = candidates.length - 1; i >= 0; i--) {
          const b = candidates[i];
          const box = isTidied ? b.newBox : b.origBox;
          if (px >= box[0] - 6 && px <= box[2] + 6 && py >= box[1] - 6 && py <= box[3] + 6) {
            const cur = state.roleOverrides[b.id] || b.role || "auto";
            const order = ["auto", "body", "margin", "locked"];
            const next = order[(order.indexOf(cur) + 1) % order.length];
            state.roleOverrides[b.id] = next;
            state.selectedBlockId = b.id;
            recompute();
            return;
          }
        }
      };
      origCanvas.addEventListener("dblclick", handleCanvasDblClick(origCanvas, false));
      tidyCanvas.addEventListener("dblclick", handleCanvasDblClick(tidyCanvas, true));

      // Keyboard navigation inside preview modal
      keyHandler = (ev) => {
        if (!state || !state.plan) return;
        if (ev.key === "Escape") {
          ev.preventDefault();
          closePreview();
        } else if (ev.key === "Enter" && document.activeElement?.tagName !== "SELECT") {
          ev.preventDefault();
          applyBtn.click();
        } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
          const blks = state.plan.blocks.filter((b) => b.inSelection);
          if (!blks.length) return;
          ev.preventDefault();
          const curIdx = blks.findIndex((b) => b.id === state.selectedBlockId);
          const nextIdx = ev.key === "ArrowDown"
            ? (curIdx + 1) % blks.length
            : (curIdx - 1 + blks.length) % blks.length;
          state.selectedBlockId = blks[nextIdx].id;
          renderModalContent();
        } else if (ev.key === " " && state.selectedBlockId) {
          ev.preventDefault();
          if (state.disabledBlocks.has(state.selectedBlockId)) state.disabledBlocks.delete(state.selectedBlockId);
          else state.disabledBlocks.add(state.selectedBlockId);
          recompute();
        }
      };
      document.addEventListener("keydown", keyHandler);

      function drawPreviewCanvas(canvas, pageData, blocks, isTidied) {
        const [pw, ph] = state.plan.size;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const dispW = 360;
        const dispH = Math.round((dispW * ph) / pw);
        canvas.width = dispW * dpr;
        canvas.height = dispH * dpr;
        canvas.style.width = `${dispW}px`;
        canvas.style.height = `${dispH}px`;
        const ctx = canvas.getContext("2d");
        ctx.save();
        ctx.scale((dispW * dpr) / pw, (dispH * dpr) / ph);
        Core.drawPage(ctx, pageData);

        // Draw block frames using active theme CSS variables
        const cs = getComputedStyle(document.documentElement);
        const colAccent = cs.getPropertyValue("--accent").trim() || "#4C5E70";
        const colDim = cs.getPropertyValue("--dim").trim() || "#647382";
        const colInk = cs.getPropertyValue("--ink").trim() || "#1e262e";
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i];
          if (!b.inSelection) continue;
          if (isTidied && b.pageIndex !== state.previewPageIdx) continue;
          const box = isTidied ? b.newBox : b.origBox;
          const isSel = b.id === state.selectedBlockId;
          ctx.save();
          ctx.lineWidth = isSel ? 2.4 : 1.4;
          if (b.role === "locked") {
            ctx.strokeStyle = colDim;
            ctx.setLineDash([3, 3]);
          } else if (!b.enabled) {
            ctx.strokeStyle = colDim;
            ctx.globalAlpha = 0.55;
            ctx.setLineDash([6, 4]);
          } else if (b.kind === "image_group") {
            ctx.strokeStyle = colAccent;
          } else {
            ctx.strokeStyle = isSel ? colInk : colAccent;
            if (!isSel) ctx.globalAlpha = 0.6;
          }
          ctx.strokeRect(box[0] - 3, box[1] - 3, (box[2] - box[0]) + 6, (box[3] - box[1]) + 6);
          ctx.restore();
        }
        ctx.restore();
      }

      function renderModalContent() {
        const plan = state.plan;
        // Mode buttons
        modeTabs.textContent = "";
        for (let i = 0; i < MODES.length; i++) {
          const m = MODES[i];
          const b = h("button", {
            class: `ty-mode-btn${state.mode === m.id ? " is-active" : ""}`,
            type: "button",
            role: "tab",
            "aria-selected": String(state.mode === m.id)
          }, T(m.zh, m.en));
          b.addEventListener("click", () => { state.mode = m.id; recompute(); });
          modeTabs.appendChild(b);
        }

        // Column selector for reflow / paginate
        colWrap.textContent = "";
        if (state.mode === "reflow" || state.mode === "paginate") {
          for (const c of [1, 2]) {
            const active = (state.columns || (state.mode === "reflow" ? (plan.detectedColumns === 2 ? 1 : 2) : 1)) === c;
            const cb = h("button", {
              class: `ty-col-btn${active ? " is-active" : ""}`,
              type: "button"
            }, c === 1 ? T("單欄", "1 Col") : T("雙欄", "2 Cols"));
            cb.addEventListener("click", () => { state.columns = c; recompute(); });
            colWrap.appendChild(cb);
          }
        }

        statsEl.textContent = `${plan.blocks.length} ${T("區塊", "blocks")} · ${plan.elapsedMs.toFixed(1)} ms`;

        // Multi-page switcher
        pagePager.textContent = "";
        if (plan.pages.length > 1) {
          for (let p = 0; p < plan.pages.length; p++) {
            const pb = h("button", {
              class: `ty-page-btn${state.previewPageIdx === p ? " is-active" : ""}`,
              type: "button"
            }, `${p + 1}`);
            pb.addEventListener("click", () => { state.previewPageIdx = p; renderModalContent(); });
            pagePager.appendChild(pb);
          }
        }

        // Draw canvases
        drawPreviewCanvas(origCanvas, state.page, plan.blocks, false);
        const pg = plan.pages[state.previewPageIdx] || plan.pages[0];
        drawPreviewCanvas(tidyCanvas, pg, plan.blocks, true);

        // Block list
        blockListEl.textContent = "";
        for (let i = 0; i < plan.blocks.length; i++) {
          const b = plan.blocks[i];
          if (!b.inSelection) continue;
          const cb = h("input", { type: "checkbox" });
          cb.checked = b.enabled;
          cb.disabled = b.role === "locked";
          cb.addEventListener("change", () => {
            if (cb.checked) state.disabledBlocks.delete(b.id);
            else state.disabledBlocks.add(b.id);
            recompute();
          });

          const sel = h("select", { class: "ty-role-sel", "aria-label": T("區塊類型", "Block role") });
          for (let r = 0; r < ROLES.length; r++) {
            const opt = h("option", { value: ROLES[r].id }, T(ROLES[r].zh, ROLES[r].en));
            if ((state.roleOverrides[b.id] || b.role || "auto") === ROLES[r].id) opt.selected = true;
            sel.appendChild(opt);
          }
          sel.addEventListener("change", () => {
            state.roleOverrides[b.id] = sel.value;
            recompute();
          });

          const labelFn = KIND_LABEL[b.kind] || KIND_LABEL.other;
          const itemRow = h("div", {
            class: `ty-block-row${state.selectedBlockId === b.id ? " is-selected" : ""}${!b.enabled ? " is-off" : ""}`
          },
            cb,
            h("span", { class: "ty-block-name" }, `${labelFn()} (${b.items.length})`),
            sel
          );
          itemRow.addEventListener("click", (ev) => {
            if (ev.target === cb || ev.target === sel) return;
            state.selectedBlockId = b.id;
            renderModalContent();
          });
          blockListEl.appendChild(itemRow);
        }
      }

      document.body.appendChild(modalEl);
      recompute();
    }

    function openMenu(anchorBtn, { getPage, getSelection, onApply }) {
      const items = MODES.map((m) =>
        row("tidy", T(m.zh, m.en), () => {
          shut();
          openPreview({
            page: getPage(),
            selection: typeof getSelection === "function" ? getSelection() : null,
            initialMode: m.id,
            onApply
          });
        })
      );
      menu(anchorBtn, ...items);
    }

    return { openPreview, openMenu, closePreview };
  }

  return {
    Core,
    createUI,
    // Convenience top-level aliases
    computePlan: Core.computePlan,
    applyPlan: Core.applyPlan,
    draw: Core.draw,
    drawPage: Core.drawPage,
    toSVG: Core.toSVG,
    MathParser: Core.MathParser
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = TidyPage;
}
