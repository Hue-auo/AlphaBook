"use strict";

const BoardPhoto = (() => {
  /* =========================================================================
   * CORE (Pure computation — runs in Node.js and Browser without DOM)
   * ========================================================================= */
  function createCore() {
    const A4_RATIO = 297 / 210;
    const LETTER_RATIO = 11 / 8.5;
    // Allow 30–45 deg oblique shots: interior corner angles down to ~32 deg
    const MAX_ANGLE_COS = Math.cos((32 * Math.PI) / 180);
    const LOW_CONF_DEFAULT = 0.78;

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function escXml(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function medianOf(arr) {
      if (!arr || arr.length === 0) return 0;
      const copy = Array.from(arr).sort((a, b) => a - b);
      const mid = copy.length >> 1;
      return copy.length & 1 ? copy[mid] : 0.5 * (copy[mid - 1] + copy[mid]);
    }

    function percentileOf(arr, p) {
      if (!arr || arr.length === 0) return 0;
      const copy = Array.from(arr).sort((a, b) => a - b);
      const idx = clamp(Math.floor(copy.length * p), 0, copy.length - 1);
      return copy[idx];
    }

    function histPercentile(hist, total, pct) {
      const target = Math.floor(total * pct);
      let acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc > target) return i;
      }
      return 255;
    }

    function cloneImage(img) {
      if (!img || !img.data) return { width: 1, height: 1, data: new Uint8ClampedArray(4) };
      return {
        width: img.width | 0,
        height: img.height | 0,
        data: new Uint8ClampedArray(img.data)
      };
    }

    function sampleBilinear(arr, w, h, fx, fy) {
      const x = clamp(fx, 0, w - 1);
      const y = clamp(fy, 0, h - 1);
      const x0 = x | 0;
      const y0 = y | 0;
      const x1 = x0 + 1 < w ? x0 + 1 : x0;
      const y1 = y0 + 1 < h ? y0 + 1 : y0;
      const tx = x - x0;
      const ty = y - y0;
      const r0 = y0 * w;
      const r1 = y1 * w;
      const top = arr[r0 + x0] * (1 - tx) + arr[r0 + x1] * tx;
      const bot = arr[r1 + x0] * (1 - tx) + arr[r1 + x1] * tx;
      return top * (1 - ty) + bot * ty;
    }

    function sampleImageRGB(img, fx, fy) {
      const w = img.width;
      const h = img.height;
      const d = img.data;
      const x = clamp(fx, 0, w - 1);
      const y = clamp(fy, 0, h - 1);
      const x0 = x | 0;
      const y0 = y | 0;
      const x1 = x0 + 1 < w ? x0 + 1 : x0;
      const y1 = y0 + 1 < h ? y0 + 1 : y0;
      const tx = x - x0;
      const ty = y - y0;
      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;
      const i00 = (y0 * w + x0) * 4;
      const i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4;
      const i11 = (y1 * w + x1) * 4;
      return [
        d[i00] * w00 + d[i10] * w10 + d[i01] * w01 + d[i11] * w11,
        d[i00 + 1] * w00 + d[i10 + 1] * w10 + d[i01 + 1] * w01 + d[i11 + 1] * w11,
        d[i00 + 2] * w00 + d[i10 + 2] * w10 + d[i01 + 2] * w01 + d[i11 + 2] * w11
      ];
    }

    function morph1D(src, dst, w, h, radius, isMax, horiz) {
      if (horiz) {
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const a = x - radius < 0 ? 0 : x - radius;
            const b = x + radius >= w ? w - 1 : x + radius;
            let v = src[row + a];
            if (isMax) {
              for (let i = a + 1; i <= b; i++) if (src[row + i] > v) v = src[row + i];
            } else {
              for (let i = a + 1; i <= b; i++) if (src[row + i] < v) v = src[row + i];
            }
            dst[row + x] = v;
          }
        }
      } else {
        for (let y = 0; y < h; y++) {
          const a = y - radius < 0 ? 0 : y - radius;
          const b = y + radius >= h ? h - 1 : y + radius;
          const row = y * w;
          for (let x = 0; x < w; x++) {
            let v = src[a * w + x];
            if (isMax) {
              for (let i = a + 1; i <= b; i++) {
                const t = src[i * w + x];
                if (t > v) v = t;
              }
            } else {
              for (let i = a + 1; i <= b; i++) {
                const t = src[i * w + x];
                if (t < v) v = t;
              }
            }
            dst[row + x] = v;
          }
        }
      }
    }

    function blur5(src, dst, tmp, w, h) {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const x0 = x < 2 ? 0 : x - 2;
          const x1 = x < 1 ? 0 : x - 1;
          const x3 = x + 1 >= w ? w - 1 : x + 1;
          const x4 = x + 2 >= w ? w - 1 : x + 2;
          tmp[row + x] =
            (src[row + x0] + 4 * src[row + x1] + 6 * src[row + x] + 4 * src[row + x3] + src[row + x4]) * 0.0625;
        }
      }
      for (let y = 0; y < h; y++) {
        const y0 = (y < 2 ? 0 : y - 2) * w;
        const y1 = (y < 1 ? 0 : y - 1) * w;
        const y2 = y * w;
        const y3 = (y + 1 >= h ? h - 1 : y + 1) * w;
        const y4 = (y + 2 >= h ? h - 1 : y + 2) * w;
        for (let x = 0; x < w; x++) {
          dst[y2 + x] =
            (tmp[y0 + x] + 4 * tmp[y1 + x] + 6 * tmp[y2 + x] + 4 * tmp[y3 + x] + tmp[y4 + x]) * 0.0625;
        }
      }
    }

    function smoothGrid(grid, cols, rows, loClamp) {
      const lo = loClamp == null ? 8 : loClamp;
      const tmp = new Float32Array(cols * rows);
      for (let pass = 0; pass < 2; pass++) {
        for (let r = 0; r < rows; r++) {
          const row = r * cols;
          if (cols >= 3) {
            tmp[row] = clamp((3 * grid[row] + 2 * grid[row + 1] - grid[row + 2]) * 0.25, lo, 255);
            for (let c = 1; c < cols - 1; c++) {
              tmp[row + c] = (grid[row + c - 1] + 2 * grid[row + c] + grid[row + c + 1]) * 0.25;
            }
            tmp[row + cols - 1] = clamp(
              (3 * grid[row + cols - 1] + 2 * grid[row + cols - 2] - grid[row + cols - 3]) * 0.25,
              lo,
              255
            );
          } else {
            for (let c = 0; c < cols; c++) tmp[row + c] = grid[row + c];
          }
        }
        for (let c = 0; c < cols; c++) {
          if (rows >= 3) {
            grid[c] = clamp((3 * tmp[c] + 2 * tmp[cols + c] - tmp[2 * cols + c]) * 0.25, lo, 255);
            for (let r = 1; r < rows - 1; r++) {
              grid[r * cols + c] =
                (tmp[(r - 1) * cols + c] + 2 * tmp[r * cols + c] + tmp[(r + 1) * cols + c]) * 0.25;
            }
            const last = (rows - 1) * cols + c;
            grid[last] = clamp((3 * tmp[last] + 2 * tmp[last - cols] - tmp[last - 2 * cols]) * 0.25, lo, 255);
          } else {
            for (let r = 0; r < rows; r++) grid[r * cols + c] = tmp[r * cols + c];
          }
        }
      }
    }

    /* -----------------------------------------------------------------------
     * A. Safe Recursive-Descent Math Parser & TeX Converter (No eval/Function)
     * ----------------------------------------------------------------------- */
    const GREEK_MAP = {
      alpha: "\\alpha", beta: "\\beta", gamma: "\\gamma", delta: "\\delta",
      epsilon: "\\epsilon", theta: "\\theta", lambda: "\\lambda", mu: "\\mu",
      pi: "\\pi", rho: "\\rho", sigma: "\\sigma", tau: "\\tau",
      phi: "\\phi", psi: "\\psi", omega: "\\omega",
      Delta: "\\Delta", Sigma: "\\Sigma", Omega: "\\Omega", Theta: "\\Theta", Pi: "\\Pi"
    };
    const UNICODE_OP_MAP = {
      "×": "*", "·": "*", "÷": "/", "−": "-", "–": "-",
      "≤": "<=", "≥": ">=", "≠": "!=", "≈": "~=", "±": "+-",
      "∞": "infinity", "∑": "sum", "∫": "int", "√": "sqrt",
      "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta",
      "θ": "theta", "λ": "lambda", "μ": "mu", "π": "pi",
      "σ": "sigma", "φ": "phi", "ω": "omega", "Δ": "Delta", "Σ": "Sigma"
    };
    const FUNC_SET = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "log", "ln", "exp", "lim", "sqrt", "sum", "int", "max", "min"]);

    function tokenizeMath(input) {
      let s = String(input || "").trim();
      for (const [k, v] of Object.entries(UNICODE_OP_MAP)) {
        if (s.includes(k)) s = s.split(k).join(" " + v + " ");
      }
      const tokens = [];
      let i = 0;
      while (i < s.length) {
        const ch = s[i];
        if (/\s/.test(ch)) { i++; continue; }
        if (/[0-9.]/.test(ch)) {
          let j = i;
          while (j < s.length && /[0-9.]/.test(s[j])) j++;
          tokens.push({ type: "num", value: s.slice(i, j) });
          i = j;
          continue;
        }
        if (ch === "\\") {
          let j = i + 1;
          while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
          tokens.push({ type: "ident", value: s.slice(i + 1, j) || "\\" });
          i = j;
          continue;
        }
        if (/[A-Za-z]/.test(ch)) {
          let j = i;
          while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
          const word = s.slice(i, j);
          tokens.push({ type: "ident", value: word });
          i = j;
          continue;
        }
        const two = s.slice(i, i + 2);
        if (two === "<=" || two === ">=" || two === "!=" || two === "~=" || two === "+-" || two === "->") {
          tokens.push({ type: "op", value: two });
          i += 2;
          continue;
        }
        if ("+-*/^_=<>()[]{},".includes(ch)) {
          const type = "()[]{}".includes(ch) ? "paren" : ch === "," ? "comma" : "op";
          tokens.push({ type, value: ch });
          i++;
          continue;
        }
        tokens.push({ type: "sym", value: ch });
        i++;
      }
      return tokens;
    }

    function parseMath(input) {
      const tokens = tokenizeMath(input);
      let pos = 0;
      const peek = () => tokens[pos] || null;
      const next = () => tokens[pos++] || null;

      function parseRel() {
        let left = parseAdd();
        while (peek() && peek().type === "op" && ["=", "<", ">", "<=", ">=", "!=", "~=", "->"].includes(peek().value)) {
          const op = next().value;
          const right = parseAdd();
          left = { type: "bin", op, left, right };
        }
        return left;
      }

      function parseAdd() {
        let left = parseMul();
        while (peek() && peek().type === "op" && ["+", "-", "+-"].includes(peek().value)) {
          const op = next().value;
          const right = parseMul();
          left = { type: "bin", op, left, right };
        }
        return left;
      }

      function parseMul() {
        let left = parseUnary();
        while (peek()) {
          const t = peek();
          if (t.type === "op" && (t.value === "*" || t.value === "/")) {
            const op = next().value;
            const right = parseUnary();
            left = { type: "bin", op, left, right };
          } else if (
            left &&
            (t.type === "ident" || t.type === "num" || (t.type === "paren" && (t.value === "(" || t.value === "{")))
          ) {
            const right = parseUnary();
            left = { type: "mul_implicit", left, right };
          } else {
            break;
          }
        }
        return left;
      }

      function parseUnary() {
        const t = peek();
        if (t && t.type === "op" && (t.value === "-" || t.value === "+" || t.value === "+-")) {
          const op = next().value;
          return { type: "unary", op, arg: parseUnary() };
        }
        return parsePow();
      }

      function parsePow() {
        let base = parsePrimary();
        while (peek() && peek().type === "op" && (peek().value === "^" || peek().value === "_")) {
          const op = next().value;
          const exp = parseUnary();
          base = { type: op === "^" ? "pow" : "sub", base, exp };
        }
        return base;
      }

      function parsePrimary() {
        const t = peek();
        if (!t) return { type: "empty" };
        if (t.type === "num") {
          next();
          return { type: "num", value: t.value };
        }
        if (t.type === "ident") {
          next();
          if (FUNC_SET.has(t.value)) {
            if (peek() && peek().type === "paren" && (peek().value === "(" || peek().value === "{")) {
              const open = next().value;
              const close = open === "(" ? ")" : "}";
              const args = [];
              if (peek() && !(peek().type === "paren" && peek().value === close)) {
                args.push(parseRel());
                while (peek() && peek().type === "comma") {
                  next();
                  args.push(parseRel());
                }
              }
              if (peek() && peek().type === "paren" && peek().value === close) next();
              return { type: "call", name: t.value, args };
            }
            if (t.value === "sqrt" && peek()) {
              return { type: "call", name: "sqrt", args: [parsePrimary()] };
            }
          }
          return { type: "ident", value: t.value };
        }
        if (t.type === "paren" && (t.value === "(" || t.value === "[" || t.value === "{")) {
          const open = next().value;
          const close = open === "(" ? ")" : open === "[" ? "]" : "}";
          const inner = parseRel();
          if (peek() && peek().type === "paren" && peek().value === close) next();
          return { type: "group", open, close, body: inner };
        }
        next();
        return { type: "sym", value: t.value };
      }

      const ast = tokens.length ? parseRel() : { type: "empty" };
      const tex = astToTeX(ast);
      return { ast, tex, tokens, valid: tokens.length > 0 };
    }

    function astToTeX(node) {
      if (!node || node.type === "empty") return "";
      if (node.type === "num" || node.type === "sym") return node.value;
      if (node.type === "ident") {
        if (node.value === "infinity") return "\\infty";
        if (GREEK_MAP[node.value]) return GREEK_MAP[node.value];
        if (FUNC_SET.has(node.value)) return "\\" + node.value;
        return node.value;
      }
      if (node.type === "unary") {
        const op = node.op === "+-" ? "\\pm " : node.op;
        return op + astToTeX(node.arg);
      }
      if (node.type === "group") {
        const inner = astToTeX(node.body);
        if (node.open === "{") return "{" + inner + "}";
        if (node.open === "[") return "\\left[" + inner + "\\right]";
        return "\\left(" + inner + "\\right)";
      }
      if (node.type === "pow") {
        return astToTeX(node.base) + "^{" + stripOuterParens(astToTeX(node.exp)) + "}";
      }
      if (node.type === "sub") {
        return astToTeX(node.base) + "_{" + stripOuterParens(astToTeX(node.exp)) + "}";
      }
      if (node.type === "mul_implicit") {
        return astToTeX(node.left) + " " + astToTeX(node.right);
      }
      if (node.type === "call") {
        if (node.name === "sqrt") {
          return "\\sqrt{" + (node.args[0] ? stripOuterParens(astToTeX(node.args[0])) : "") + "}";
        }
        const args = node.args.map(astToTeX).join(", ");
        return "\\" + node.name + "\\left(" + args + "\\right)";
      }
      if (node.type === "bin") {
        if (node.op === "/") {
          return "\\frac{" + stripOuterParens(astToTeX(node.left)) + "}{" + stripOuterParens(astToTeX(node.right)) + "}";
        }
        const opMap = {
          "*": " \\cdot ",
          "+-": " \\pm ",
          "<=": " \\le ",
          ">=": " \\ge ",
          "!=": " \\neq ",
          "~=": " \\approx ",
          "->": " \\to "
        };
        const sep = opMap[node.op] || (" " + node.op + " ");
        return astToTeX(node.left) + sep + astToTeX(node.right);
      }
      return "";
    }

    function stripOuterParens(s) {
      if (s.startsWith("\\left(") && s.endsWith("\\right)")) {
        return s.slice(6, -7);
      }
      if (s.startsWith("{") && s.endsWith("}")) {
        return s.slice(1, -1);
      }
      return s;
    }

    function toTeX(expr) {
      return parseMath(expr).tex;
    }

    /* -----------------------------------------------------------------------
     * B. Board Corner Detection (Green/Black/Whiteboard, Screen, Paper; 30-45°)
     * ----------------------------------------------------------------------- */
    function angDiff(a, b) {
      let d = Math.abs(a - b);
      if (d > Math.PI * 0.5) d = Math.PI - d;
      return d;
    }

    function intersectLines(a, b, cx, cy) {
      const det = a.cos * b.sin - a.sin * b.cos;
      if (Math.abs(det) < 1e-4) return null;
      const dx = (a.rho * b.sin - a.sin * b.rho) / det;
      const dy = (a.cos * b.rho - a.rho * b.cos) / det;
      return [cx + dx, cy + dy];
    }

    function intersectNormalLines(l1, l2) {
      const det = l1.nx * l2.ny - l1.ny * l2.nx;
      if (Math.abs(det) < 1e-4) return null;
      const x = (l1.d * l2.ny - l1.ny * l2.d) / det;
      const y = (l1.nx * l2.d - l1.d * l2.nx) / det;
      return [x, y];
    }

    function orderCorners(pts) {
      let cx = 0, cy = 0;
      for (let i = 0; i < 4; i++) {
        cx += pts[i][0];
        cy += pts[i][1];
      }
      cx *= 0.25;
      cy *= 0.25;
      const cw = pts.slice().sort(
        (a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx)
      );
      let rx = 1e-6, ry = 1e-6;
      for (let i = 0; i < 4; i++) {
        rx = Math.max(rx, Math.abs(cw[i][0] - cx));
        ry = Math.max(ry, Math.abs(cw[i][1] - cy));
      }
      let tlIdx = 0;
      let best = Infinity;
      for (let i = 0; i < 4; i++) {
        const s = (cw[i][0] - cx) / rx + (cw[i][1] - cy) / ry;
        if (s < best) {
          best = s;
          tlIdx = i;
        }
      }
      return [cw[tlIdx], cw[(tlIdx + 1) & 3], cw[(tlIdx + 2) & 3], cw[(tlIdx + 3) & 3]];
    }

    function isConvexQuad(pts, minArea) {
      if (!Array.isArray(pts) || pts.length !== 4) return false;
      let area2 = 0;
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) & 3];
        const c = pts[(i + 2) & 3];
        if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 0) return false;
        area2 += a[0] * b[1] - b[0] * a[1];
      }
      return Math.abs(area2) * 0.5 >= (minArea || 1);
    }

    function checkQuadGeometry(pts, w, h, margin) {
      for (let i = 0; i < 4; i++) {
        const x = pts[i][0], y = pts[i][1];
        if (x < -margin || x > w + margin || y < -margin || y > h + margin) return null;
      }
      let area2 = 0;
      const lens = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) & 3];
        const c = pts[(i + 2) & 3];
        const dx1 = b[0] - a[0], dy1 = b[1] - a[1];
        const dx2 = c[0] - b[0], dy2 = c[1] - b[1];
        if (dx1 * dy2 - dy1 * dx2 <= 0) return null;
        const len = Math.hypot(dx1, dy1);
        if (len < 1e-3) return null;
        lens[i] = len;
        area2 += a[0] * b[1] - b[0] * a[1];
      }
      const area = Math.abs(area2) * 0.5;
      const imgArea = w * h;
      if (area < 0.10 * imgArea || area > 0.99 * imgArea) return null;

      for (let i = 0; i < 4; i++) {
        const prev = pts[(i + 3) & 3];
        const curr = pts[i];
        const next = pts[(i + 1) & 3];
        const ux = prev[0] - curr[0], uy = prev[1] - curr[1];
        const vx = next[0] - curr[0], vy = next[1] - curr[1];
        const cosA = (ux * vx + uy * vy) / (lens[(i + 3) & 3] * lens[i]);
        if (Math.abs(cosA) > MAX_ANGLE_COS) return null;
      }

      const minL = Math.min(lens[0], lens[1], lens[2], lens[3]);
      const maxL = Math.max(lens[0], lens[1], lens[2], lens[3]);
      if (minL < 0.14 * Math.min(w, h) || maxL / minL > 5.0) return null;
      // Wide tolerance for 45-degree oblique perspective foreshortening
      if (Math.max(lens[0] / lens[2], lens[2] / lens[0]) > 3.2) return null;
      if (Math.max(lens[1] / lens[3], lens[3] / lens[1]) > 3.2) return null;
      return { area, lens };
    }

    function fitLineIRLS(xs, ys, count, initNx, initNy, minThresh) {
      const wts = new Float32Array(count);
      const res = new Float32Array(count);
      const absRes = new Float32Array(count);
      wts.fill(1);
      let nx = initNx, ny = initNy, d = 0;

      for (let iter = 0; iter < 4; iter++) {
        let sw = 0, mx = 0, my = 0;
        for (let i = 0; i < count; i++) {
          const wt = wts[i];
          sw += wt;
          mx += wt * xs[i];
          my += wt * ys[i];
        }
        if (sw < 1e-6) return null;
        mx /= sw;
        my /= sw;
        let sxx = 0, sxy = 0, syy = 0;
        for (let i = 0; i < count; i++) {
          const wt = wts[i];
          const dx = xs[i] - mx;
          const dy = ys[i] - my;
          sxx += wt * dx * dx;
          sxy += wt * dx * dy;
          syy += wt * dy * dy;
        }
        const phi = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        nx = -Math.sin(phi);
        ny = Math.cos(phi);
        if (nx * initNx + ny * initNy < 0) {
          nx = -nx;
          ny = -ny;
        }
        d = nx * mx + ny * my;

        for (let i = 0; i < count; i++) {
          const r = nx * xs[i] + ny * ys[i] - d;
          res[i] = r;
          absRes[i] = Math.abs(r);
        }
        absRes.sort();
        const mad = absRes[count >> 1];
        const thresh = Math.max(minThresh, 1.8 * mad);
        for (let i = 0; i < count; i++) {
          const ar = Math.abs(res[i]);
          wts[i] = ar <= thresh ? 1 : (thresh / ar) * (thresh / ar);
        }
      }
      let inliers = 0;
      for (let i = 0; i < count; i++) {
        if (Math.abs(nx * xs[i] + ny * ys[i] - d) <= minThresh * 2.5) inliers++;
      }
      return { nx, ny, d, inliers };
    }

    function classifySurface(img, pts) {
      const W = img.width;
      const H = img.height;
      const q = pts && pts.length === 4 ? pts : [[0, 0], [W, 0], [W, H], [0, H]];
      const rs = [], gs = [], bs = [];
      for (let iy = 0; iy < 7; iy++) {
        const v = 0.14 + 0.12 * iy;
        for (let ix = 0; ix < 7; ix++) {
          const u = 0.14 + 0.12 * ix;
          const x = (1 - v) * ((1 - u) * q[0][0] + u * q[1][0]) + v * ((1 - u) * q[3][0] + u * q[2][0]);
          const y = (1 - v) * ((1 - u) * q[0][1] + u * q[1][1]) + v * ((1 - u) * q[3][1] + u * q[2][1]);
          const rgb = sampleImageRGB(img, x, y);
          rs.push(rgb[0]);
          gs.push(rgb[1]);
          bs.push(rgb[2]);
        }
      }
      const r = medianOf(rs);
      const g = medianOf(gs);
      const b = medianOf(bs);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 1 ? (maxC - minC) / maxC : 0;

      // Greenboard: dark-to-mid luminance with clear green dominance
      if (luma < 145 && g > r + 10 && g > b + 8) {
        return { surface: "greenboard", rgb: [r, g, b], isDark: true };
      }
      // Blackboard: dark neutral surface
      if (luma < 105) {
        return { surface: "blackboard", rgb: [r, g, b], isDark: true };
      }
      // Aspect ratio check for paper vs whiteboard/screen
      const topW = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
      const leftH = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]);
      const aspect = Math.max(topW, leftH) / Math.max(1, Math.min(topW, leftH));
      // Warm/neutral bright surface
      if (luma >= 165 && sat < 0.18) {
        if (Math.abs(aspect - A4_RATIO) < 0.12 || Math.abs(aspect - LETTER_RATIO) < 0.12) {
          if (leftH > topW) return { surface: "paper", rgb: [r, g, b], isDark: false };
        }
        // Slightly cool bright surface is often projection screen
        if (b >= r + 4 && aspect >= 1.25 && aspect <= 1.9) {
          return { surface: "screen", rgb: [r, g, b], isDark: false };
        }
        return { surface: "whiteboard", rgb: [r, g, b], isDark: false };
      }
      return { surface: luma < 130 ? "blackboard" : "whiteboard", rgb: [r, g, b], isDark: luma < 130 };
    }

    function detectBoard(img) {
      if (!img || !img.data || img.width < 32 || img.height < 32) return null;
      const W = img.width;
      const H = img.height;
      const data = img.data;
      const longSide = Math.max(W, H);
      const scale = longSide > 320 ? 320 / longSide : 1;
      const w = Math.max(16, Math.round(W * scale));
      const h = Math.max(16, Math.round(H * scale));
      const sx = W / w;
      const sy = H / h;

      // Downsample R, G, B separately so chroma edges (e.g. greenboard on grey wall) are preserved
      const chR = new Float32Array(w * h);
      const chG = new Float32Array(w * h);
      const chB = new Float32Array(w * h);
      const luma = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const fy0 = y * sy;
        const fy1 = (y + 1) * sy;
        const y0 = Math.floor(fy0);
        const y1 = Math.min(H, Math.ceil(fy1));
        for (let x = 0; x < w; x++) {
          const fx0 = x * sx;
          const fx1 = (x + 1) * sx;
          const x0 = Math.floor(fx0);
          const x1 = Math.min(W, Math.ceil(fx1));
          let sr = 0, sg = 0, sb = 0, wSum = 0;
          for (let yy = y0; yy < y1; yy++) {
            const wy = Math.min(yy + 1, fy1) - Math.max(yy, fy0);
            let idx = (yy * W + x0) * 4;
            for (let xx = x0; xx < x1; xx++, idx += 4) {
              const wx = Math.min(xx + 1, fx1) - Math.max(xx, fx0);
              const ww = wx * wy;
              sr += ww * data[idx];
              sg += ww * data[idx + 1];
              sb += ww * data[idx + 2];
              wSum += ww;
            }
          }
          const inv = wSum > 0 ? 1 / wSum : 0;
          const r = sr * inv, g = sg * inv, b = sb * inv;
          const o = y * w + x;
          chR[o] = r;
          chG[o] = g;
          chB[o] = b;
          luma[o] = 0.299 * r + 0.587 * g + 0.114 * b;
        }
      }

      // Suppress periodic projector stripes on downsampled channels before edge detection
      const downRGBA = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        downRGBA[i * 4] = clamp(Math.round(chR[i]), 0, 255);
        downRGBA[i * 4 + 1] = clamp(Math.round(chG[i]), 0, 255);
        downRGBA[i * 4 + 2] = clamp(Math.round(chB[i]), 0, 255);
        downRGBA[i * 4 + 3] = 255;
      }
      const dsRes = removeStripes({ width: w, height: h, data: downRGBA });
      if (dsRes.removed) {
        const dd = dsRes.image.data;
        for (let i = 0; i < w * h; i++) {
          chR[i] = dd[i * 4];
          chG[i] = dd[i * 4 + 1];
          chB[i] = dd[i * 4 + 2];
          luma[i] = 0.299 * chR[i] + 0.587 * chG[i] + 0.114 * chB[i];
        }
      }

      // Smooth linear channels first to suppress sensor noise on dark blackboards,
      // then take log-luminance to normalize multiplicative shadow gradients
      const tmp = new Float32Array(w * h);
      const linR = new Float32Array(w * h);
      const linG = new Float32Array(w * h);
      const linB = new Float32Array(w * h);
      blur5(chR, linR, tmp, w, h);
      blur5(chG, linG, tmp, w, h);
      blur5(chB, linB, tmp, w, h);

      const smR = new Float32Array(w * h);
      const smG = new Float32Array(w * h);
      const smB = new Float32Array(w * h);
      const logR = new Float32Array(w * h);
      const logG = new Float32Array(w * h);
      const logB = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        logR[i] = Math.log(linR[i] + 32);
        logG[i] = Math.log(linG[i] + 32);
        logB[i] = Math.log(linB[i] + 32);
      }
      blur5(logR, smR, tmp, w, h);
      blur5(logG, smG, tmp, w, h);
      blur5(logB, smB, tmp, w, h);

      // Color-aware Sobel: pick strongest channel gradient direction at each pixel
      const gx = new Float32Array(w * h);
      const gy = new Float32Array(w * h);
      const mag = new Float32Array(w * h);
      const lumGx = new Float32Array(w * h);
      const lumGy = new Float32Array(w * h);

      for (let y = 1; y < h - 1; y++) {
        const r0 = (y - 1) * w;
        const r1 = y * w;
        const r2 = (y + 1) * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = r1 + x;
          const dxR = ((smR[r0 + x + 1] + 2 * smR[r1 + x + 1] + smR[r2 + x + 1]) - (smR[r0 + x - 1] + 2 * smR[r1 + x - 1] + smR[r2 + x - 1])) * 0.125;
          const dyR = ((smR[r2 + x - 1] + 2 * smR[r2 + x] + smR[r2 + x + 1]) - (smR[r0 + x - 1] + 2 * smR[r0 + x] + smR[r0 + x + 1])) * 0.125;
          const dxG = ((smG[r0 + x + 1] + 2 * smG[r1 + x + 1] + smG[r2 + x + 1]) - (smG[r0 + x - 1] + 2 * smG[r1 + x - 1] + smG[r2 + x - 1])) * 0.125;
          const dyG = ((smG[r2 + x - 1] + 2 * smG[r2 + x] + smG[r2 + x + 1]) - (smG[r0 + x - 1] + 2 * smG[r0 + x] + smG[r0 + x + 1])) * 0.125;
          const dxB = ((smB[r0 + x + 1] + 2 * smB[r1 + x + 1] + smB[r2 + x + 1]) - (smB[r0 + x - 1] + 2 * smB[r1 + x - 1] + smB[r2 + x - 1])) * 0.125;
          const dyB = ((smB[r2 + x - 1] + 2 * smB[r2 + x] + smB[r2 + x + 1]) - (smB[r0 + x - 1] + 2 * smB[r0 + x] + smB[r0 + x + 1])) * 0.125;

          const mR = Math.hypot(dxR, dyR);
          const mG = Math.hypot(dxG, dyG);
          const mB = Math.hypot(dxB, dyB);
          let bdx = dxG, bdy = dyG, bm = mG;
          if (mR > bm) { bdx = dxR; bdy = dyR; bm = mR; }
          if (mB > bm) { bdx = dxB; bdy = dyB; bm = mB; }
          gx[idx] = bdx;
          gy[idx] = bdy;
          mag[idx] = bm;
          lumGx[idx] = 0.299 * dxR + 0.587 * dxG + 0.114 * dxB;
          lumGy[idx] = 0.299 * dyR + 0.587 * dyG + 0.114 * dyB;
        }
      }

      // Interpolated NMS
      const nms = new Float32Array(w * h);
      const nmsVals = new Float32Array(w * h);
      let nmsCount = 0;
      for (let y = 2; y < h - 2; y++) {
        const row = y * w;
        for (let x = 2; x < w - 2; x++) {
          const idx = row + x;
          const m = mag[idx];
          if (m < 0.012) continue;
          const inv = 1 / m;
          const ux = gx[idx] * inv;
          const uy = gy[idx] * inv;
          const m1 = sampleBilinear(mag, w, h, x + ux, y + uy);
          const m2 = sampleBilinear(mag, w, h, x - ux, y - uy);
          if (m >= m1 && m >= m2) {
            nms[idx] = m;
            if (m > 0.014) nmsVals[nmsCount++] = m;
          }
        }
      }
      if (nmsCount < 40) return null;

      const sortedVals = nmsVals.subarray(0, nmsCount);
      sortedVals.sort();
      const p85 = sortedVals[Math.floor(nmsCount * 0.85)];
      const highT = clamp(p85 * 0.58, 0.028, 0.085);
      const lowT = Math.max(0.014, highT * 0.44);

      // Hysteresis edge tracking
      const edges = new Uint8Array(w * h);
      const stack = new Int32Array(w * h);
      let sp = 0;
      for (let y = 2; y < h - 2; y++) {
        const row = y * w;
        for (let x = 2; x < w - 2; x++) {
          const idx = row + x;
          if (nms[idx] >= highT && !edges[idx]) {
            edges[idx] = 1;
            stack[sp++] = idx;
          }
        }
      }
      while (sp > 0) {
        const idx = stack[--sp];
        const cx0 = idx % w;
        const cy0 = (idx - cx0) / w;
        for (let dy = -1; dy <= 1; dy++) {
          const ny0 = cy0 + dy;
          if (ny0 < 2 || ny0 >= h - 2) continue;
          const nRow = ny0 * w;
          for (let dx = -1; dx <= 1; dx++) {
            const nx0 = cx0 + dx;
            if (nx0 < 2 || nx0 >= w - 2) continue;
            const ni = nRow + nx0;
            if (!edges[ni] && nms[ni] >= lowT) {
              edges[ni] = 1;
              stack[sp++] = ni;
            }
          }
        }
      }

      // Centered gradient-guided Hough transform
      const nT = 180;
      const hCx = w * 0.5;
      const hCy = h * 0.5;
      const maxR = Math.ceil(Math.hypot(w, h) * 0.5) + 2;
      const nR = 2 * maxR + 1;
      const cosT = new Float32Array(nT);
      const sinT = new Float32Array(nT);
      for (let t = 0; t < nT; t++) {
        const rad = (t * Math.PI) / 180;
        cosT[t] = Math.cos(rad);
        sinT[t] = Math.sin(rad);
      }
      const acc = new Float32Array(nT * nR);
      const kW = [0.45, 0.85, 1.0, 0.85, 0.45];

      for (let y = 2; y < h - 2; y++) {
        const row = y * w;
        const py = y + 0.5 - hCy;
        for (let x = 2; x < w - 2; x++) {
          const idx = row + x;
          if (!edges[idx]) continue;
          const px = x + 0.5 - hCx;
          let ang = Math.atan2(gy[idx], gx[idx]);
          if (ang < 0) ang += Math.PI;
          if (ang >= Math.PI) ang -= Math.PI;
          const t0 = Math.round((ang * 180) / Math.PI) % 180;
          const wEdge = 0.5 + 0.5 * Math.min(1, mag[idx] / highT);
          for (let dt = -2; dt <= 2; dt++) {
            const wt = (t0 + dt + 180) % 180;
            const rhoF = px * cosT[wt] + py * sinT[wt] + maxR;
            const r0 = Math.floor(rhoF);
            const frac = rhoF - r0;
            const vw = wEdge * kW[dt + 2];
            const base = wt * nR;
            if (r0 >= 0 && r0 < nR) acc[base + r0] += vw * (1 - frac);
            if (r0 + 1 >= 0 && r0 + 1 < nR) acc[base + r0 + 1] += vw * frac;
          }
        }
      }

      // Wrap-aware NMS in Hough space
      const minVotes = Math.max(10, 0.075 * Math.min(w, h));
      const sectors = [[], [], [], [], [], []];
      for (let t = 0; t < nT; t++) {
        const base = t * nR;
        for (let r = 0; r < nR; r++) {
          const v = acc[base + r];
          if (v < minVotes) continue;
          let isMax = true;
          for (let dt = -6; dt <= 6 && isMax; dt++) {
            let wt = t + dt;
            let flip = false;
            if (wt < 0) { wt += 180; flip = true; }
            else if (wt >= 180) { wt -= 180; flip = true; }
            const wBase = wt * nR;
            const cr = flip ? 2 * maxR - r : r;
            const rLo = Math.max(0, cr - 8);
            const rHi = Math.min(nR - 1, cr + 8);
            for (let wr = rLo; wr <= rHi; wr++) {
              if (wt === t && wr === r) continue;
              const nv = acc[wBase + wr];
              if (nv > v || (nv === v && (wt < t || (wt === t && wr < r)))) {
                isMax = false;
                break;
              }
            }
          }
          if (isMax) {
            sectors[Math.floor(t / 30)].push({
              theta: (t * Math.PI) / 180,
              cos: cosT[t],
              sin: sinT[t],
              rho: r - maxR,
              votes: v
            });
          }
        }
      }

      const lines = [];
      const extra = [];
      for (let s = 0; s < 6; s++) {
        sectors[s].sort((a, b) => b.votes - a.votes);
        for (let i = 0; i < Math.min(3, sectors[s].length); i++) lines.push(sectors[s][i]);
        for (let i = 3; i < Math.min(7, sectors[s].length); i++) extra.push(sectors[s][i]);
      }
      extra.sort((a, b) => b.votes - a.votes);
      for (let i = 0; i < extra.length && lines.length < 24; i++) lines.push(extra[i]);
      if (lines.length < 4) return null;

      // Candidate opposite-side pairs (wider angle tolerance for 30-45° oblique shots)
      const pairs = [];
      const maxOppAng = (62 * Math.PI) / 180;
      const minSep = 0.12 * Math.min(w, h);
      for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
          if (angDiff(lines[i].theta, lines[j].theta) > maxOppAng) continue;
          const dotN = lines[i].cos * lines[j].cos + lines[i].sin * lines[j].sin;
          const sep = Math.abs(lines[i].rho - (dotN >= 0 ? lines[j].rho : -lines[j].rho));
          if (sep < minSep && angDiff(lines[i].theta, lines[j].theta) < 0.12) continue;
          pairs.push([i, j]);
        }
      }

      const minCrossAng = (28 * Math.PI) / 180;
      const edgeDotMin = Math.max(0.022, lowT * 0.85);
      const normalOffs = [-1.6, -0.8, 0, 0.8, 1.6];
      let bestQuad = null;
      let bestScore = -1;

      function scoreQuad(pts, geom) {
        let sumEdgeCov = 0;
        let minEdgeCov = 1;
        let sumContrastCov = 0;
        let sumDot = 0;
        const M = 32;

        for (let s = 0; s < 4; s++) {
          const A = pts[s];
          const B = pts[(s + 1) & 3];
          const len = geom.lens[s];
          const tx = (B[0] - A[0]) / len;
          const ty = (B[1] - A[1]) / len;
          const nx = -ty; // inward normal for CW quad
          const ny = tx;

          let hits = 0;
          let hits0 = 0;
          let hits2 = 0;
          let contrastHits = 0;
          let contrastDen = 0;
          let sideDot = 0;

          for (let k = 0; k < M; k++) {
            const t = 0.06 + (0.88 * k) / (M - 1);
            const px = A[0] + t * (B[0] - A[0]);
            const py = A[1] + t * (B[1] - A[1]);
            const fx = px - 0.5;
            const fy = py - 0.5;

            let bestAbsDot = 0;
            let bestAlign = 0;
            for (let oi = 0; oi < 5; oi++) {
              const d = normalOffs[oi];
              const sx0 = fx + d * nx;
              const sy0 = fy + d * ny;
              const gxs = sampleBilinear(gx, w, h, sx0, sy0);
              const gys = sampleBilinear(gy, w, h, sx0, sy0);
              const absDot = Math.abs(gxs * nx + gys * ny);
              if (absDot > bestAbsDot) {
                bestAbsDot = absDot;
                const ms = Math.hypot(gxs, gys);
                bestAlign = ms > 1e-6 ? absDot / ms : 0;
              }
            }
            if (bestAbsDot >= edgeDotMin && bestAlign >= 0.70) {
              hits++;
              sideDot += bestAbsDot;
              if (k < 10) hits0++;
              else if (k >= 22) hits2++;
            }

            // Color distance between interior and exterior (works for bright, dark, AND green boards)
            const ox = px - 3.5 * nx;
            const oy = py - 3.5 * ny;
            if (ox >= 0.5 && ox <= w - 0.5 && oy >= 0.5 && oy <= h - 0.5) {
              const inR = sampleBilinear(chR, w, h, fx + 4 * nx, fy + 4 * ny);
              const inG = sampleBilinear(chG, w, h, fx + 4 * nx, fy + 4 * ny);
              const inB = sampleBilinear(chB, w, h, fx + 4 * nx, fy + 4 * ny);
              const outR = sampleBilinear(chR, w, h, fx - 4 * nx, fy - 4 * ny);
              const outG = sampleBilinear(chG, w, h, fx - 4 * nx, fy - 4 * ny);
              const outB = sampleBilinear(chB, w, h, fx - 4 * nx, fy - 4 * ny);
              const dist = Math.hypot(inR - outR, inG - outG, inB - outB);
              contrastDen++;
              if (dist >= 18) contrastHits++;
            }
          }

          const edgeCov = hits / M;
          const outerCov = (hits0 + hits2) / 20;
          const cCov = contrastDen > 0 ? contrastHits / contrastDen : 0.65;
          if (edgeCov < 0.48 || outerCov < 0.30 || cCov < 0.50) return -1;
          sumEdgeCov += edgeCov;
          if (edgeCov < minEdgeCov) minEdgeCov = edgeCov;
          sumContrastCov += cCov;
          sumDot += hits > 0 ? sideDot / hits : 0;
        }

        const meanEdgeCov = sumEdgeCov * 0.25;
        const meanContrastCov = sumContrastCov * 0.25;
        if (meanEdgeCov < 0.62 || meanContrastCov < 0.62) return -1;

        const meanDot = sumDot * 0.25;
        const areaFrac = geom.area / (w * h);
        return (
          meanEdgeCov * 0.42 +
          minEdgeCov * 0.24 +
          meanContrastCov * 0.21 +
          Math.min(1, meanDot / 0.12) * 0.13
        ) * (0.82 + 0.18 * Math.sqrt(areaFrac));
      }

      for (let pi = 0; pi < pairs.length; pi++) {
        const a1 = lines[pairs[pi][0]];
        const a2 = lines[pairs[pi][1]];
        for (let pj = pi + 1; pj < pairs.length; pj++) {
          const b1Idx = pairs[pj][0];
          const b2Idx = pairs[pj][1];
          if (b1Idx === pairs[pi][0] || b1Idx === pairs[pi][1] ||
              b2Idx === pairs[pi][0] || b2Idx === pairs[pi][1]) continue;
          const b1 = lines[b1Idx];
          const b2 = lines[b2Idx];
          if (angDiff(a1.theta, b1.theta) < minCrossAng) continue;

          const p0 = intersectLines(a1, b1, hCx, hCy);
          if (!p0 || p0[0] < -3 || p0[0] > w + 3 || p0[1] < -3 || p0[1] > h + 3) continue;
          const p1 = intersectLines(a1, b2, hCx, hCy);
          if (!p1 || p1[0] < -3 || p1[0] > w + 3 || p1[1] < -3 || p1[1] > h + 3) continue;
          const p2 = intersectLines(a2, b2, hCx, hCy);
          if (!p2 || p2[0] < -3 || p2[0] > w + 3 || p2[1] < -3 || p2[1] > h + 3) continue;
          const p3 = intersectLines(a2, b1, hCx, hCy);
          if (!p3 || p3[0] < -3 || p3[0] > w + 3 || p3[1] < -3 || p3[1] > h + 3) continue;

          const ordered = orderCorners([p0, p1, p2, p3]);
          const geom = checkQuadGeometry(ordered, w, h, 3);
          if (!geom) continue;
          const sc = scoreQuad(ordered, geom);
          if (sc > bestScore) {
            bestScore = sc;
            bestQuad = ordered;
          }
        }
      }
      if (!bestQuad) return null;

      // Subpixel IRLS refinement on 320px color gradient magnitude
      const stageALines = [];
      for (let s = 0; s < 4; s++) {
        const A = bestQuad[s];
        const B = bestQuad[(s + 1) & 3];
        const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const tx = (B[0] - A[0]) / len;
        const ty = (B[1] - A[1]) / len;
        const nx = -ty;
        const ny = tx;
        const initLine = { nx, ny, d: nx * A[0] + ny * A[1] };

        const M = 56;
        const candX = new Float32Array(M);
        const candY = new Float32Array(M);
        const candV = new Float32Array(M);
        const dots = new Float32Array(19);
        let cnt = 0;

        for (let k = 0; k < M; k++) {
          const t = 0.07 + (0.86 * k) / (M - 1);
          const px = A[0] + t * (B[0] - A[0]);
          const py = A[1] + t * (B[1] - A[1]);
          let bi = 0;
          let bv = -1e9;
          for (let j = 0; j < 19; j++) {
            const d = (j - 9) * 0.5;
            const gxs = sampleBilinear(gx, w, h, px - 0.5 + d * nx, py - 0.5 + d * ny);
            const gys = sampleBilinear(gy, w, h, px - 0.5 + d * nx, py - 0.5 + d * ny);
            const v = Math.abs(gxs * nx + gys * ny);
            dots[j] = v;
            if (v > bv) { bv = v; bi = j; }
          }
          let dOff = (bi - 9) * 0.5;
          if (bi > 0 && bi < 18 && dots[bi] > dots[bi - 1] && dots[bi] > dots[bi + 1]) {
            const denom = dots[bi - 1] - 2 * dots[bi] + dots[bi + 1];
            if (Math.abs(denom) > 1e-9) {
              dOff += clamp(0.25 * (dots[bi - 1] - dots[bi + 1]) / denom, -0.25, 0.25);
            }
          }
          candX[cnt] = px + dOff * nx;
          candY[cnt] = py + dOff * ny;
          candV[cnt] = bv;
          cnt++;
        }

        const vCopy = candV.slice(0, cnt);
        vCopy.sort();
        const vMin = Math.max(0.02, 0.35 * vCopy[cnt >> 1]);
        const fxArr = new Float32Array(cnt);
        const fyArr = new Float32Array(cnt);
        let fCnt = 0;
        for (let i = 0; i < cnt; i++) {
          if (candV[i] >= vMin) {
            fxArr[fCnt] = candX[i];
            fyArr[fCnt] = candY[i];
            fCnt++;
          }
        }
        let chosen = initLine;
        if (fCnt >= 12) {
          const fit = fitLineIRLS(fxArr, fyArr, fCnt, nx, ny, 0.35);
          if (fit) {
            const cosDiff = fit.nx * nx + fit.ny * ny;
            const midX = 0.5 * (A[0] + B[0]);
            const midY = 0.5 * (A[1] + B[1]);
            const shift = Math.abs(fit.nx * midX + fit.ny * midY - fit.d);
            if (cosDiff > Math.cos((8 * Math.PI) / 180) && shift <= 4.5) chosen = fit;
          }
        }
        stageALines.push(chosen);
      }

      let refinedScaled = bestQuad;
      const sp0 = intersectNormalLines(stageALines[3], stageALines[0]);
      const sp1 = intersectNormalLines(stageALines[0], stageALines[1]);
      const sp2 = intersectNormalLines(stageALines[1], stageALines[2]);
      const sp3 = intersectNormalLines(stageALines[2], stageALines[3]);
      if (sp0 && sp1 && sp2 && sp3) {
        const candA = orderCorners([sp0, sp1, sp2, sp3]);
        if (checkQuadGeometry(candA, w, h, 3)) refinedScaled = candA;
      }

      const finalPts = orderCorners(refinedScaled.map((p) => [clamp(p[0] * sx, 0, W), clamp(p[1] * sy, 0, H)]));
      if (!checkQuadGeometry(finalPts, W, H, 2)) return null;
      const surf = classifySurface(img, finalPts);
      return {
        corners: finalPts,
        surface: surf.surface,
        surfaceRgb: surf.rgb,
        isDark: surf.isDark,
        score: bestScore
      };
    }

    function corners(img) {
      const res = detectBoard(img);
      return res ? res.corners : null;
    }

    function computeOutputSize(pts, outW, outH) {
      if (outW > 0 && outH > 0) {
        return { w: Math.max(1, Math.round(outW)), h: Math.max(1, Math.round(outH)) };
      }
      const topW = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const botW = Math.hypot(pts[2][0] - pts[3][0], pts[2][1] - pts[3][1]);
      const leftH = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
      const rightH = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
      // Use max of opposite sides to compensate oblique foreshortening
      const estW = Math.max(1, 0.35 * (topW + botW) + 0.3 * Math.max(topW, botW));
      const estH = Math.max(1, 0.35 * (leftH + rightH) + 0.3 * Math.max(leftH, rightH));
      const longDim = Math.min(2400, Math.max(1, Math.round(Math.max(estW, estH))));
      const landscape = estW >= estH;
      const aspect = landscape ? estW / estH : estH / estW;

      const dA4 = Math.abs(aspect - A4_RATIO) / A4_RATIO;
      const dLet = Math.abs(aspect - LETTER_RATIO) / LETTER_RATIO;
      let targetRatio = aspect;
      if (!landscape && Math.min(dA4, dLet) <= 0.05) {
        targetRatio = dA4 <= dLet ? A4_RATIO : LETTER_RATIO;
      }

      if (outW > 0) {
        const w = Math.max(1, Math.round(outW));
        const h = Math.max(1, Math.round(landscape ? w / targetRatio : w * targetRatio));
        return { w, h };
      }
      if (outH > 0) {
        const h = Math.max(1, Math.round(outH));
        const w = Math.max(1, Math.round(landscape ? h * targetRatio : h / targetRatio));
        return { w, h };
      }
      const shortDim = Math.max(1, Math.round(longDim / targetRatio));
      return landscape ? { w: longDim, h: shortDim } : { w: shortDim, h: longDim };
    }

    function computeHomography(pts, outW, outH) {
      const x0 = pts[0][0], y0 = pts[0][1];
      const x1 = pts[1][0], y1 = pts[1][1];
      const x2 = pts[2][0], y2 = pts[2][1];
      const x3 = pts[3][0], y3 = pts[3][1];
      const dx1 = x1 - x2;
      const dx2 = x3 - x2;
      const sx = x0 - x1 + x2 - x3;
      const dy1 = y1 - y2;
      const dy2 = y3 - y2;
      const sy = y0 - y1 + y2 - y3;
      const det = dx1 * dy2 - dx2 * dy1;
      let g = 0, h = 0;
      if (Math.abs(det) > 1e-12 && (Math.abs(sx) > 1e-12 || Math.abs(sy) > 1e-12)) {
        g = (sx * dy2 - sy * dx2) / det;
        h = (dx1 * sy - dy1 * sx) / det;
      }
      const a = x1 - x0 + g * x1;
      const b = x3 - x0 + h * x3;
      const c = x0;
      const d = y1 - y0 + g * y1;
      const e = y3 - y0 + h * y3;
      const f = y0;
      return [a / outW, b / outH, c, d / outW, e / outH, f, g / outW, h / outH];
    }

    function warpRows(img, H, outW, outData, yStart, yEnd) {
      const srcW = img.width;
      const srcH = img.height;
      const src = img.data;
      const maxX = srcW - 1;
      const maxY = srcH - 1;
      const h0 = H[0], h1 = H[1], h2 = H[2];
      const h3 = H[3], h4 = H[4], h5 = H[5];
      const h6 = H[6], h7 = H[7];

      for (let y = yStart; y < yEnd; y++) {
        const py = y + 0.5;
        let numX = h0 * 0.5 + h1 * py + h2;
        let numY = h3 * 0.5 + h4 * py + h5;
        let den = h6 * 0.5 + h7 * py + 1;
        let outIdx = y * outW * 4;

        for (let x = 0; x < outW; x++) {
          const invD = 1 / den;
          let fx = numX * invD - 0.5;
          let fy = numY * invD - 0.5;
          if (fx < 0) fx = 0;
          else if (fx > maxX) fx = maxX;
          if (fy < 0) fy = 0;
          else if (fy > maxY) fy = maxY;

          const x0 = fx | 0;
          const y0 = fy | 0;
          const x1 = x0 < maxX ? x0 + 1 : x0;
          const y1 = y0 < maxY ? y0 + 1 : y0;
          const tx = fx - x0;
          const ty = fy - y0;
          const w00 = (1 - tx) * (1 - ty);
          const w10 = tx * (1 - ty);
          const w01 = (1 - tx) * ty;
          const w11 = tx * ty;

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = (y0 * srcW + x1) * 4;
          const i01 = (y1 * srcW + x0) * 4;
          const i11 = (y1 * srcW + x1) * 4;

          outData[outIdx] = (src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11 + 0.5) | 0;
          outData[outIdx + 1] = (src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11 + 0.5) | 0;
          outData[outIdx + 2] = (src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11 + 0.5) | 0;
          outData[outIdx + 3] = 255;

          outIdx += 4;
          numX += h0;
          numY += h3;
          den += h6;
        }
      }
    }

    function warp(img, pts, outW, outH) {
      const size = computeOutputSize(pts, outW, outH);
      const H = computeHomography(pts, size.w, size.h);
      const outData = new Uint8ClampedArray(size.w * size.h * 4);
      warpRows(img, H, size.w, outData, 0, size.h);
      return { width: size.w, height: size.h, data: outData };
    }

    /* -----------------------------------------------------------------------
     * C. Stripe Removal, Glare Suppression, Shadow Removal & Chalk/Marker Boost
     * ----------------------------------------------------------------------- */
    function removeStripes(img) {
      const W = img.width;
      const H = img.height;
      const src = img.data;
      if (W < 32 || H < 32) return { image: cloneImage(img), removed: false };

      // Compute 1D row and column mean luma profiles
      const rowMean = new Float32Array(H);
      const colMean = new Float32Array(W);
      for (let y = 0; y < H; y++) {
        let s = 0;
        let idx = y * W * 4;
        for (let x = 0; x < W; x++, idx += 4) {
          const l = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
          s += l;
          colMean[x] += l;
        }
        rowMean[y] = s / W;
      }
      for (let x = 0; x < W; x++) colMean[x] /= H;

      function extractPeriodic(prof) {
        const N = prof.length;
        // High-pass residual via moving average (window ~ 19)
        const hp = new Float32Array(N);
        const rad = Math.min(12, Math.max(4, Math.floor(N / 24)));
        for (let i = 0; i < N; i++) {
          let sum = 0, cnt = 0;
          const a = Math.max(0, i - rad);
          const b = Math.min(N - 1, i + rad);
          for (let j = a; j <= b; j++) { sum += prof[j]; cnt++; }
          hp[i] = prof[i] - sum / cnt;
        }
        // Check energy and periodicity via normalized autocorrelation for lags 3..24
        let energy = 0;
        for (let i = 0; i < N; i++) energy += hp[i] * hp[i];
        const rms = Math.sqrt(energy / N);
        if (rms < 2.2) return null;

        let bestLag = 0;
        let bestCorr = 0;
        const maxLag = Math.min(28, Math.floor(N / 4));
        for (let lag = 3; lag <= maxLag; lag++) {
          let dot = 0, e1 = 0, e2 = 0;
          for (let i = 0; i < N - lag; i++) {
            dot += hp[i] * hp[i + lag];
            e1 += hp[i] * hp[i];
            e2 += hp[i + lag] * hp[i + lag];
          }
          const c = e1 > 1e-6 && e2 > 1e-6 ? dot / Math.sqrt(e1 * e2) : 0;
          if (c > bestCorr) { bestCorr = c; bestLag = lag; }
        }
        if (bestCorr < 0.45) return null;

        // Estimate pure periodic wave by phase-folding hp modulo bestLag
        const phaseSum = new Float32Array(bestLag);
        const phaseCnt = new Int32Array(bestLag);
        for (let i = 0; i < N; i++) {
          const p = i % bestLag;
          phaseSum[p] += hp[i];
          phaseCnt[p]++;
        }
        const correction = new Float32Array(N);
        for (let i = 0; i < N; i++) {
          const p = i % bestLag;
          correction[i] = phaseCnt[p] > 0 ? phaseSum[p] / phaseCnt[p] : 0;
        }
        return { correction, lag: bestLag, corr: bestCorr, rms };
      }

      const rowFix = extractPeriodic(rowMean);
      const colFix = extractPeriodic(colMean);
      if (!rowFix && !colFix) return { image: cloneImage(img), removed: false };

      const out = new Uint8ClampedArray(src.length);
      for (let y = 0; y < H; y++) {
        const dr = rowFix ? rowFix.correction[y] : 0;
        let idx = y * W * 4;
        for (let x = 0; x < W; x++, idx += 4) {
          const dc = colFix ? colFix.correction[x] : 0;
          const delta = dr + dc;
          out[idx] = clamp(Math.round(src[idx] - delta), 0, 255);
          out[idx + 1] = clamp(Math.round(src[idx + 1] - delta), 0, 255);
          out[idx + 2] = clamp(Math.round(src[idx + 2] - delta), 0, 255);
          out[idx + 3] = 255;
        }
      }
      return {
        image: { width: W, height: H, data: out },
        removed: true,
        rowLag: rowFix ? rowFix.lag : 0,
        colLag: colFix ? colFix.lag : 0
      };
    }

    function detectGlare(img, isDark) {
      const W = img.width;
      const H = img.height;
      const src = img.data;
      const mask = new Uint8Array(W * H);
      const clipped = new Uint8Array(W * H);
      let clippedCount = 0;

      for (let i = 0, p = 0; p < W * H; p++, i += 4) {
        const r = src[i], g = src[i + 1], b = src[i + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 1 ? (maxC - minC) / maxC : 0;
        if (r >= 248 && g >= 248 && b >= 248) {
          clipped[p] = 1;
          clippedCount++;
        }
        if (isDark) {
          if (luma > 180 && sat < 0.14) mask[p] = 1;
        } else {
          if (luma > 246 && sat < 0.06) mask[p] = 1;
        }
      }

      // Extract bounding boxes of large contiguous clipped glare blobs (potential unrecoverable)
      const glareRegions = [];
      if (clippedCount > 48) {
        const visited = new Uint8Array(W * H);
        const qx = new Int32Array(W * H);
        const qy = new Int32Array(W * H);
        const minBlob = Math.max(64, Math.floor(W * H * 0.004));
        for (let y = 0; y < H; y += 2) {
          for (let x = 0; x < W; x += 2) {
            const p = y * W + x;
            if (!clipped[p] || visited[p]) continue;
            let head = 0, tail = 0;
            qx[tail] = x; qy[tail] = y; tail++;
            visited[p] = 1;
            let minX = x, maxX = x, minY = y, maxY = y;
            while (head < tail) {
              const cx = qx[head], cy = qy[head]; head++;
              if (cx < minX) minX = cx;
              if (cx > maxX) maxX = cx;
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;
              const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
              for (let d = 0; d < 4; d++) {
                const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
                if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
                  const np = ny * W + nx;
                  if (clipped[np] && !visited[np]) {
                    visited[np] = 1;
                    qx[tail] = nx; qy[tail] = ny; tail++;
                  }
                }
              }
            }
            if (tail >= minBlob) {
              const bw = maxX - minX + 1;
              const bh = maxY - minY + 1;
              // Don't flag the entire whiteboard as glare — only localized blobs (< 45% area)
              if (bw * bh < W * H * 0.45 && tail / (bw * bh) > 0.35) {
                glareRegions.push({ x: minX, y: minY, w: bw, h: bh, reason: "glare" });
              }
            }
          }
        }
      }
      return { mask, clipped, glareRegions };
    }

    function estimateBoardBg(img, isDark) {
      const W = img.width;
      const H = img.height;
      const data = img.data;
      const cell = Math.max(12, Math.round(Math.min(W, H) / 16));
      const cols = Math.max(2, Math.min(32, Math.min(W, Math.round(W / cell))));
      const rows = Math.max(2, Math.min(32, Math.min(H, Math.round(H / cell))));
      const n = cols * rows;
      const bgR = new Float32Array(n);
      const bgG = new Float32Array(n);
      const bgB = new Float32Array(n);
      const histR = new Int32Array(256);
      const histG = new Int32Array(256);
      const histB = new Int32Array(256);
      const pct = isDark ? 0.22 : 0.80;

      for (let gy = 0; gy < rows; gy++) {
        const y0 = Math.floor((gy * H) / rows);
        const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * H) / rows));
        for (let gx = 0; gx < cols; gx++) {
          const x0 = Math.floor((gx * W) / cols);
          const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * W) / cols));
          histR.fill(0);
          histG.fill(0);
          histB.fill(0);
          let cnt = 0;
          const step = (x1 - x0 >= 4 && y1 - y0 >= 4) ? 2 : 1;
          for (let y = y0; y < y1; y += step) {
            const row = y * W;
            for (let x = x0; x < x1; x += step) {
              const i = (row + x) * 4;
              histR[data[i]]++;
              histG[data[i + 1]]++;
              histB[data[i + 2]]++;
              cnt++;
            }
          }
          const ci = gy * cols + gx;
          bgR[ci] = Math.max(8, histPercentile(histR, cnt, pct));
          bgG[ci] = Math.max(8, histPercentile(histG, cnt, pct));
          bgB[ci] = Math.max(8, histPercentile(histB, cnt, pct));
        }
      }

      const medR = bgR.slice().sort()[n >> 1];
      const medG = bgG.slice().sort()[n >> 1];
      const medB = bgB.slice().sort()[n >> 1];
      if (isDark) {
        const ceilR = Math.min(240, medR * 2.2 + 35);
        const ceilG = Math.min(240, medG * 2.2 + 35);
        const ceilB = Math.min(240, medB * 2.2 + 35);
        for (let i = 0; i < n; i++) {
          if (bgR[i] > ceilR) bgR[i] = ceilR;
          if (bgG[i] > ceilG) bgG[i] = ceilG;
          if (bgB[i] > ceilB) bgB[i] = ceilB;
        }
      } else {
        const floorR = Math.max(24, medR * 0.35);
        const floorG = Math.max(24, medG * 0.35);
        const floorB = Math.max(24, medB * 0.35);
        for (let i = 0; i < n; i++) {
          if (bgR[i] < floorR) bgR[i] = floorR;
          if (bgG[i] < floorG) bgG[i] = floorG;
          if (bgB[i] < floorB) bgB[i] = floorB;
        }
      }

      smoothGrid(bgR, cols, rows, isDark ? 8 : 24);
      smoothGrid(bgG, cols, rows, isDark ? 8 : 24);
      smoothGrid(bgB, cols, rows, isDark ? 8 : 24);
      return { cols, rows, bgR, bgG, bgB, med: [medR, medG, medB] };
    }

    function enhance(img, opts) {
      const o = opts || {};
      const surfInfo = o.surface && o.surface !== "auto"
        ? {
            surface: o.surface,
            isDark: o.surface === "blackboard" || o.surface === "greenboard"
          }
        : classifySurface(img);
      const isDark = surfInfo.isDark;
      const theme = o.theme === "dark" ? "dark" : "light";

      // 1. Remove periodic projection screen stripes if present
      const stripeRes = removeStripes(img);
      const workImg = stripeRes.image;
      const W = workImg.width;
      const H = workImg.height;
      const src = workImg.data;

      // 2. Detect localized glare blobs
      const glareInfo = detectGlare(workImg, isDark);

      // 3. Estimate smooth local background (removes shadows, uneven lighting, and broad glare gradients)
      const bg = estimateBoardBg(workImg, isDark);
      const { cols, rows, bgR, bgG, bgB } = bg;

      const x0Arr = new Int32Array(W);
      const x1Arr = new Int32Array(W);
      const txArr = new Float32Array(W);
      for (let x = 0; x < W; x++) {
        const fx = ((x + 0.5) * cols) / W - 0.5;
        const x0 = cols <= 2 ? 0 : fx < 0 ? 0 : fx >= cols - 1 ? cols - 2 : Math.floor(fx);
        x0Arr[x] = x0;
        x1Arr[x] = Math.min(cols - 1, x0 + 1);
        txArr[x] = fx - x0;
      }

      // Clean target canvas colors
      const darkCanvas = surfInfo.surface === "greenboard" ? [28, 49, 41] : [26, 33, 40];
      const lightCanvas = [252, 253, 254];
      const outData = new Uint8ClampedArray(W * H * 4);

      for (let y = 0; y < H; y++) {
        const fy = ((y + 0.5) * rows) / H - 0.5;
        const y0 = rows <= 2 ? 0 : fy < 0 ? 0 : fy >= rows - 1 ? rows - 2 : Math.floor(fy);
        const y1 = Math.min(rows - 1, y0 + 1);
        const ty = fy - y0;
        const ity = 1 - ty;
        const r0 = y0 * cols;
        const r1 = y1 * cols;
        let idx = y * W * 4;

        for (let x = 0; x < W; x++, idx += 4) {
          const x0 = x0Arr[x], x1 = x1Arr[x], tx = txArr[x], itx = 1 - tx;
          const bR = clamp(ity * (itx * bgR[r0 + x0] + tx * bgR[r0 + x1]) + ty * (itx * bgR[r1 + x0] + tx * bgR[r1 + x1]), 8, 255);
          const bG = clamp(ity * (itx * bgG[r0 + x0] + tx * bgG[r0 + x1]) + ty * (itx * bgG[r1 + x0] + tx * bgG[r1 + x1]), 8, 255);
          const bB = clamp(ity * (itx * bgB[r0 + x0] + tx * bgB[r0 + x1]) + ty * (itx * bgB[r1 + x0] + tx * bgB[r1 + x1]), 8, 255);

          const r = src[idx], g = src[idx + 1], b = src[idx + 2];

          if (isDark) {
            // Chalk on blackboard/greenboard: foreground is brighter than local background
            const dr = Math.max(0, r - bR);
            const dg = Math.max(0, g - bG);
            const db = Math.max(0, b - bB);
            const strength = Math.max(dr, dg, db);
            // Soft threshold to clean board background dust while boosting faint chalk
            const alpha = clamp((strength - 18) / 72, 0, 1);
            const boost = alpha * alpha * (3 - 2 * alpha); // smoothstep

            // Normalize chalk hue
            const maxD = Math.max(1, strength);
            const cr = dr / maxD;
            const cg = dg / maxD;
            const cb = db / maxD;

            if (theme === "dark") {
              // Bright crisp chalk on clean dark board
              const tr = darkCanvas[0] + boost * (50 + 205 * cr - darkCanvas[0]);
              const tg = darkCanvas[1] + boost * (50 + 205 * cg - darkCanvas[1]);
              const tb = darkCanvas[2] + boost * (50 + 205 * cb - darkCanvas[2]);
              outData[idx] = clamp(Math.round(tr), 0, 255);
              outData[idx + 1] = clamp(Math.round(tg), 0, 255);
              outData[idx + 2] = clamp(Math.round(tb), 0, 255);
            } else {
              // Invert chalk to dark crisp ink on light note canvas while preserving hue
              const inkR = 30 + (1 - Math.min(1, (1 - cr) * 1.4)) * 155;
              const inkG = 36 + (1 - Math.min(1, (1 - cg) * 1.4)) * 135;
              const inkB = 44 + (1 - Math.min(1, (1 - cb) * 1.4)) * 155;
              // If chalk is nearly white, map to crisp dark slate ink
              const isNeutral = Math.max(cr, cg, cb) - Math.min(cr, cg, cb) < 0.22;
              const fr = isNeutral ? 30 : inkR * 0.72;
              const fg = isNeutral ? 41 : inkG * 0.72;
              const fb = isNeutral ? 51 : inkB * 0.72;
              outData[idx] = clamp(Math.round(lightCanvas[0] * (1 - boost) + fr * boost), 0, 255);
              outData[idx + 1] = clamp(Math.round(lightCanvas[1] * (1 - boost) + fg * boost), 0, 255);
              outData[idx + 2] = clamp(Math.round(lightCanvas[2] * (1 - boost) + fb * boost), 0, 255);
            }
          } else {
            // Marker/ink on whiteboard/paper/screen: divide out local background
            const vr = r / Math.max(24, bR);
            const vg = g / Math.max(24, bG);
            const vb = b / Math.max(24, bB);
            const bp = 0.04;
            const invRange = 1 / (0.94 - bp);
            let fr = clamp((vr - bp) * invRange, 0, 1);
            let fg = clamp((vg - bp) * invRange, 0, 1);
            let fb = clamp((vb - bp) * invRange, 0, 1);

            // Clean near-background smudges to pure canvas while boosting marker contrast
            const minF = Math.min(fr, fg, fb);
            const inkStrength = clamp((0.92 - minF) / 0.45, 0, 1);
            const s = inkStrength * inkStrength * (3 - 2 * inkStrength);
            // Slight saturation boost for whiteboard markers
            const avgF = (fr + fg + fb) / 3;
            fr = clamp(avgF + (fr - avgF) * 1.25, 0, 1);
            fg = clamp(avgF + (fg - avgF) * 1.25, 0, 1);
            fb = clamp(avgF + (fb - avgF) * 1.25, 0, 1);

            if (theme === "light") {
              outData[idx] = clamp(Math.round(lightCanvas[0] * (1 - s) + fr * 235 * s), 0, 255);
              outData[idx + 1] = clamp(Math.round(lightCanvas[1] * (1 - s) + fg * 235 * s), 0, 255);
              outData[idx + 2] = clamp(Math.round(lightCanvas[2] * (1 - s) + fb * 235 * s), 0, 255);
            } else {
              // Dark theme output for whiteboard: invert dark ink to crisp bright chalk-like strokes
              const isNeutral = Math.max(fr, fg, fb) - Math.min(fr, fg, fb) < 0.16;
              const dr = isNeutral ? 236 : clamp(Math.round((1 - (1 - fr) * 0.25) * 245), 90, 255);
              const dg = isNeutral ? 242 : clamp(Math.round((1 - (1 - fg) * 0.25) * 245), 90, 255);
              const db = isNeutral ? 248 : clamp(Math.round((1 - (1 - fb) * 0.25) * 245), 90, 255);
              outData[idx] = clamp(Math.round(darkCanvas[0] * (1 - s) + dr * s), 0, 255);
              outData[idx + 1] = clamp(Math.round(darkCanvas[1] * (1 - s) + dg * s), 0, 255);
              outData[idx + 2] = clamp(Math.round(darkCanvas[2] * (1 - s) + db * s), 0, 255);
            }
          }
          outData[idx + 3] = 255;
        }
      }

      return {
        image: { width: W, height: H, data: outData },
        surface: surfInfo.surface,
        isDark,
        theme,
        stripeRemoved: stripeRes.removed,
        glareRegions: glareInfo.glareRegions
      };
    }

    /* -----------------------------------------------------------------------
     * D. Multi-Photo Burst (Person Removal) & Panorama Stitching
     * ----------------------------------------------------------------------- */
    function toGrayDown(img, maxSide) {
      const W = img.width, H = img.height;
      const scale = Math.max(W, H) > maxSide ? maxSide / Math.max(W, H) : 1;
      const w = Math.max(8, Math.round(W * scale));
      const h = Math.max(8, Math.round(H * scale));
      const out = new Float32Array(w * h);
      const sx = W / w, sy = H / h;
      const d = img.data;
      for (let y = 0; y < h; y++) {
        const syi = Math.min(H - 1, Math.floor((y + 0.5) * sy));
        for (let x = 0; x < w; x++) {
          const sxi = Math.min(W - 1, Math.floor((x + 0.5) * sx));
          const i = (syi * W + sxi) * 4;
          out[y * w + x] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        }
      }
      return { w, h, scale, data: out };
    }

    function estimateShift(refImg, movImg, maxFracX, maxFracY) {
      const a = toGrayDown(refImg, 120);
      const b = toGrayDown(movImg, 120);
      const maxDx = Math.floor(Math.min(a.w, b.w) * (maxFracX || 0.78));
      const maxDy = Math.floor(Math.min(a.h, b.h) * (maxFracY || 0.25));
      let bestDx = 0, bestDy = 0, bestCorr = -2;

      // Coarse search (step 3)
      for (let dy = -maxDy; dy <= maxDy; dy += 3) {
        for (let dx = -maxDx; dx <= maxDx; dx += 3) {
          const c = nccAt(a, b, dx, dy, 2);
          if (c > bestCorr) { bestCorr = c; bestDx = dx; bestDy = dy; }
        }
      }
      // Fine search around best
      const cDx = bestDx, cDy = bestDy;
      for (let dy = cDy - 3; dy <= cDy + 3; dy++) {
        for (let dx = cDx - 3; dx <= cDx + 3; dx++) {
          const c = nccAt(a, b, dx, dy, 1);
          if (c > bestCorr) { bestCorr = c; bestDx = dx; bestDy = dy; }
        }
      }

      const fullDx = Math.round(bestDx / a.scale);
      const fullDy = Math.round(bestDy / a.scale);
      const ox = Math.max(0, Math.min(refImg.width, fullDx + movImg.width) - Math.max(0, fullDx));
      const oy = Math.max(0, Math.min(refImg.height, fullDy + movImg.height) - Math.max(0, fullDy));
      const overlapRatio = (ox * oy) / Math.max(1, Math.min(refImg.width * refImg.height, movImg.width * movImg.height));
      return { dx: fullDx, dy: fullDy, corr: bestCorr, overlapRatio };
    }

    function nccAt(a, b, dx, dy, step) {
      const x0 = Math.max(0, dx);
      const y0 = Math.max(0, dy);
      const x1 = Math.min(a.w, dx + b.w);
      const y1 = Math.min(a.h, dy + b.h);
      const ow = x1 - x0;
      const oh = y1 - y0;
      if (ow < Math.min(a.w, b.w) * 0.16 || oh < Math.min(a.h, b.h) * 0.5) return -2;

      let sumA = 0, sumB = 0, cnt = 0;
      for (let y = y0; y < y1; y += step) {
        const ra = y * a.w;
        const rb = (y - dy) * b.w - dx;
        for (let x = x0; x < x1; x += step) {
          sumA += a.data[ra + x];
          sumB += b.data[rb + x];
          cnt++;
        }
      }
      if (cnt < 24) return -2;
      const mA = sumA / cnt;
      const mB = sumB / cnt;
      let num = 0, dA = 0, dB = 0;
      for (let y = y0; y < y1; y += step) {
        const ra = y * a.w;
        const rb = (y - dy) * b.w - dx;
        for (let x = x0; x < x1; x += step) {
          const va = a.data[ra + x] - mA;
          const vb = b.data[rb + x] - mB;
          num += va * vb;
          dA += va * va;
          dB += vb * vb;
        }
      }
      const den = Math.sqrt(dA * dB);
      if (den <= 1e-6) return -2;
      const corr = num / den;
      return corr > 0 ? corr * (0.90 + 0.10 * (ow / Math.min(a.w, b.w))) : corr;
    }

    function shiftImage(img, dx, dy, outW, outH) {
      const out = new Uint8ClampedArray(outW * outH * 4);
      const mask = new Uint8Array(outW * outH);
      const src = img.data;
      const sw = img.width, sh = img.height;
      for (let y = 0; y < outH; y++) {
        const sy = y - dy;
        if (sy < 0 || sy >= sh) continue;
        for (let x = 0; x < outW; x++) {
          const sx = x - dx;
          if (sx < 0 || sx >= sw) continue;
          const si = (sy * sw + sx) * 4;
          const di = (y * outW + x) * 4;
          out[di] = src[si];
          out[di + 1] = src[si + 1];
          out[di + 2] = src[si + 2];
          out[di + 3] = 255;
          mask[y * outW + x] = 1;
        }
      }
      return { width: outW, height: outH, data: out, mask };
    }

    function mergeBurst(frames, opts) {
      if (!frames || frames.length === 0) return null;
      if (frames.length === 1) {
        return { image: cloneImage(frames[0]), mode: "single", unrecoverable: [], shifts: [{ dx: 0, dy: 0 }] };
      }
      const ref = frames[0];
      const W = ref.width;
      const H = ref.height;
      const aligned = [{ width: W, height: H, data: ref.data, mask: new Uint8Array(W * H).fill(1) }];
      const shifts = [{ dx: 0, dy: 0 }];

      for (let k = 1; k < frames.length; k++) {
        const sh = estimateShiftRobust(ref, frames[k], 0.14, 0.14);
        shifts.push({ dx: sh.dx, dy: sh.dy });
        aligned.push(shiftImage(frames[k], sh.dx, sh.dy, W, H));
      }

      // Estimate board surface color from reference + frames for 2-frame tie-breaking & persistent-occluder check
      const surf = classifySurface(ref);
      const bgR = surf.rgb[0], bgG = surf.rgb[1], bgB = surf.rgb[2];
      const N = aligned.length;
      const out = new Uint8ClampedArray(W * H * 4);
      const unrecMask = new Uint8Array(W * H);

      const rs = new Float32Array(N);
      const gs = new Float32Array(N);
      const bs = new Float32Array(N);

      for (let p = 0; p < W * H; p++) {
        let cnt = 0;
        const pi = p * 4;
        for (let k = 0; k < N; k++) {
          if (aligned[k].mask[p]) {
            rs[cnt] = aligned[k].data[pi];
            gs[cnt] = aligned[k].data[pi + 1];
            bs[cnt] = aligned[k].data[pi + 2];
            cnt++;
          }
        }
        if (cnt === 0) {
          unrecMask[p] = 1;
          out[pi] = bgR; out[pi + 1] = bgG; out[pi + 2] = bgB; out[pi + 3] = 255;
          continue;
        }
        if (cnt === 1) {
          out[pi] = rs[0]; out[pi + 1] = gs[0]; out[pi + 2] = bs[0]; out[pi + 3] = 255;
          continue;
        }
        if (cnt === 2) {
          // Compare difference; if large disagreement, pick pixel closer to board surface prior
          const diff = Math.abs(rs[0] - rs[1]) + Math.abs(gs[0] - gs[1]) + Math.abs(bs[0] - bs[1]);
          if (diff > 75) {
            const d0 = Math.hypot(rs[0] - bgR, gs[0] - bgG, bs[0] - bgB);
            const d1 = Math.hypot(rs[1] - bgR, gs[1] - bgG, bs[1] - bgB);
            const pick = d0 <= d1 ? 0 : 1;
            out[pi] = rs[pick]; out[pi + 1] = gs[pick]; out[pi + 2] = bs[pick]; out[pi + 3] = 255;
          } else {
            out[pi] = (rs[0] + rs[1]) * 0.5;
            out[pi + 1] = (gs[0] + gs[1]) * 0.5;
            out[pi + 2] = (bs[0] + bs[1]) * 0.5;
            out[pi + 3] = 255;
          }
          continue;
        }

        // N >= 3: robust median per channel removes transient moving person
        const rSlice = rs.subarray(0, cnt).sort();
        const gSlice = gs.subarray(0, cnt).sort();
        const bSlice = bs.subarray(0, cnt).sort();
        const mid = cnt >> 1;
        const mr = cnt & 1 ? rSlice[mid] : 0.5 * (rSlice[mid - 1] + rSlice[mid]);
        const mg = cnt & 1 ? gSlice[mid] : 0.5 * (gSlice[mid - 1] + gSlice[mid]);
        const mb = cnt & 1 ? bSlice[mid] : 0.5 * (bSlice[mid - 1] + bSlice[mid]);
        out[pi] = mr;
        out[pi + 1] = mg;
        out[pi + 2] = mb;
        out[pi + 3] = 255;

        // Check if pixel is severely clipped in ALL frames (persistent glare)
        if (rSlice[0] >= 248 && gSlice[0] >= 248 && bSlice[0] >= 248) {
          unrecMask[p] = 2;
        }
      }

      // Also check for large solid persistent occluder (dark/foreign blob present in ALL frames)
      // Detected as large contiguous region far from board background with low internal variance
      const blockSize = Math.max(12, Math.round(Math.min(W, H) / 24));
      const bCols = Math.ceil(W / blockSize);
      const bRows = Math.ceil(H / blockSize);
      const occGrid = new Uint8Array(bCols * bRows);
      for (let by = 0; by < bRows; by++) {
        for (let bx = 0; bx < bCols; bx++) {
          const x0 = bx * blockSize, y0 = by * blockSize;
          const x1 = Math.min(W, x0 + blockSize), y1 = Math.min(H, y0 + blockSize);
          let farCnt = 0, glareCnt = 0, tot = 0;
          for (let y = y0; y < y1; y += 2) {
            for (let x = x0; x < x1; x += 2) {
              const p = y * W + x;
              const pi = p * 4;
              if (unrecMask[p] === 2) glareCnt++;
              const dBg = Math.hypot(out[pi] - bgR, out[pi + 1] - bgG, out[pi + 2] - bgB);
              if (dBg > 105) farCnt++;
              tot++;
            }
          }
          if (tot > 0 && glareCnt / tot > 0.72) occGrid[by * bCols + bx] = 2;
          else if (tot > 0 && farCnt / tot > 0.85) occGrid[by * bCols + bx] = 1;
        }
      }

      const unrecoverable = extractGridBlobs(occGrid, bCols, bRows, blockSize, W, H, 6);
      return {
        image: { width: W, height: H, data: out },
        mode: "burst",
        unrecoverable,
        shifts
      };
    }

    function extractGridBlobs(grid, cols, rows, cell, W, H, minCells) {
      const vis = new Uint8Array(cols * rows);
      const blobs = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = y * cols + x;
          const kind = grid[idx];
          if (!kind || vis[idx]) continue;
          const q = [[x, y]];
          vis[idx] = 1;
          let minX = x, maxX = x, minY = y, maxY = y, cnt = 0;
          while (q.length) {
            const [cx, cy] = q.pop();
            cnt++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (const [dx, dy] of dirs) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
                const ni = ny * cols + nx;
                if (!vis[ni] && grid[ni] === kind) {
                  vis[ni] = 1;
                  q.push([nx, ny]);
                }
              }
            }
          }
          if (cnt >= minCells && cnt < cols * rows * 0.55) {
            blobs.push({
              x: minX * cell,
              y: minY * cell,
              w: Math.min(W - minX * cell, (maxX - minX + 1) * cell),
              h: Math.min(H - minY * cell, (maxY - minY + 1) * cell),
              reason: kind === 2 ? "glare" : "occluded"
            });
          }
        }
      }
      return blobs;
    }

    function stitchBoards(frames) {
      if (!frames || frames.length === 0) return null;
      if (frames.length === 1) {
        return { image: cloneImage(frames[0]), mode: "single", unrecoverable: [], placements: [{ x: 0, y: 0 }] };
      }

      const placements = [{ x: 0, y: 0 }];
      let minX = 0, minY = 0;
      let maxX = frames[0].width, maxY = frames[0].height;
      const unrecoverable = [];

      for (let i = 1; i < frames.length; i++) {
        const prev = frames[i - 1];
        const curr = frames[i];
        const sh = estimateShift(prev, curr, 0.85, 0.35);
        let px = placements[i - 1].x + sh.dx;
        let py = placements[i - 1].y + sh.dy;
        // If correlation is very weak, place side-by-side and flag seam as unrecoverable
        if (sh.corr < 0.25) {
          px = placements[i - 1].x + prev.width;
          py = placements[i - 1].y;
          unrecoverable.push({ x: px - 8, y: py, w: 16, h: curr.height, reason: "seam" });
        }
        placements.push({ x: px, y: py });
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px + curr.width > maxX) maxX = px + curr.width;
        if (py + curr.height > maxY) maxY = py + curr.height;
      }

      const outW = Math.min(4800, Math.max(1, maxX - minX));
      const outH = Math.min(3200, Math.max(1, maxY - minY));
      const accR = new Float32Array(outW * outH);
      const accG = new Float32Array(outW * outH);
      const accB = new Float32Array(outW * outH);
      const accW = new Float32Array(outW * outH);

      for (let k = 0; k < frames.length; k++) {
        const f = frames[k];
        const ox = placements[k].x - minX;
        const oy = placements[k].y - minY;
        const fw = f.width, fh = f.height;
        const fd = f.data;
        const feather = Math.max(8, Math.min(48, Math.floor(Math.min(fw, fh) * 0.12)));

        for (let y = 0; y < fh; y++) {
          const dy = oy + y;
          if (dy < 0 || dy >= outH) continue;
          const wy = Math.min(1, Math.min(y + 1, fh - y) / feather);
          for (let x = 0; x < fw; x++) {
            const dx = ox + x;
            if (dx < 0 || dx >= outW) continue;
            const wx = Math.min(1, Math.min(x + 1, fw - x) / feather);
            const wt = Math.max(0.02, wx * wy);
            const si = (y * fw + x) * 4;
            const di = dy * outW + dx;
            accR[di] += fd[si] * wt;
            accG[di] += fd[si + 1] * wt;
            accB[di] += fd[si + 2] * wt;
            accW[di] += wt;
          }
        }
      }

      const surf = classifySurface(frames[0]);
      const out = new Uint8ClampedArray(outW * outH * 4);
      for (let p = 0; p < outW * outH; p++) {
        const pi = p * 4;
        if (accW[p] > 0) {
          const inv = 1 / accW[p];
          out[pi] = clamp(Math.round(accR[p] * inv), 0, 255);
          out[pi + 1] = clamp(Math.round(accG[p] * inv), 0, 255);
          out[pi + 2] = clamp(Math.round(accB[p] * inv), 0, 255);
        } else {
          out[pi] = surf.rgb[0];
          out[pi + 1] = surf.rgb[1];
          out[pi + 2] = surf.rgb[2];
        }
        out[pi + 3] = 255;
      }

      for (const u of unrecoverable) {
        u.x = clamp(u.x - minX, 0, outW);
        u.y = clamp(u.y - minY, 0, outH);
      }
      return {
        image: { width: outW, height: outH, data: out },
        mode: "stitch",
        unrecoverable,
        placements: placements.map((p) => ({ x: p.x - minX, y: p.y - minY }))
      };
    }

    function estimateShiftRobust(refImg, movImg, maxFracX, maxFracY) {
      const a = toGrayDown(refImg, 100);
      const b = toGrayDown(movImg, 100);
      const bg = medianOf(a.data);
      const maxDx = Math.floor(Math.min(a.w, b.w) * (maxFracX || 0.14));
      const maxDy = Math.floor(Math.min(a.h, b.h) * (maxFracY || 0.14));

      function scoreAt(dx, dy, step) {
        const x0 = Math.max(0, dx), y0 = Math.max(0, dy);
        const x1 = Math.min(a.w, dx + b.w), y1 = Math.min(a.h, dy + b.h);
        if (x1 - x0 < a.w * 0.5 || y1 - y0 < a.h * 0.5) return -1;
        let inliers = 0, strokeInliers = 0, total = 0;
        for (let y = y0; y < y1; y += step) {
          const ra = y * a.w;
          const rb = (y - dy) * b.w - dx;
          for (let x = x0; x < x1; x += step) {
            const va = a.data[ra + x];
            const vb = b.data[rb + x];
            const diff = Math.abs(va - vb);
            if (diff < 18) {
              inliers++;
              if (Math.abs(va - bg) > 28) strokeInliers++;
            }
            total++;
          }
        }
        return total > 0 ? (inliers / total) : -1;
      }

      let bestDx = 0, bestDy = 0, bestScore = scoreAt(0, 0, 1);
      for (let dy = -maxDy; dy <= maxDy; dy += 2) {
        for (let dx = -maxDx; dx <= maxDx; dx += 2) {
          const sc = scoreAt(dx, dy, 2);
          if (sc > bestScore + 0.015) { bestScore = sc; bestDx = dx; bestDy = dy; }
        }
      }
      const cDx = bestDx, cDy = bestDy;
      for (let dy = cDy - 2; dy <= cDy + 2; dy++) {
        for (let dx = cDx - 2; dx <= cDx + 2; dx++) {
          const sc = scoreAt(dx, dy, 1);
          if (sc > bestScore + 0.005) { bestScore = sc; bestDx = dx; bestDy = dy; }
        }
      }
      return {
        dx: Math.round(bestDx / a.scale),
        dy: Math.round(bestDy / a.scale),
        score: bestScore
      };
    }

    function processMulti(frames, opts) {
      if (!frames || frames.length === 0) return null;
      if (frames.length === 1) {
        return { image: cloneImage(frames[0]), mode: "single", unrecoverable: [] };
      }
      const reqMode = (opts && opts.mode) || "auto";
      if (reqMode === "burst") return mergeBurst(frames, opts);
      if (reqMode === "stitch") return stitchBoards(frames, opts);

      const a0 = toGrayDown(frames[0], 120);
      const b0 = toGrayDown(frames[1], 120);
      const sh = estimateShift(frames[0], frames[1], 0.85, 0.35);
      const shiftDist = Math.hypot(sh.dx / Math.max(1, frames[0].width), sh.dy / Math.max(1, frames[0].height));

      function overlapInlier(dx, dy) {
        const x0 = Math.max(0, dx), y0 = Math.max(0, dy);
        const x1 = Math.min(a0.w, dx + b0.w), y1 = Math.min(a0.h, dy + b0.h);
        if (x1 - x0 < 8 || y1 - y0 < 8) return 0;
        let ok = 0, tot = 0;
        for (let y = y0; y < y1; y++) {
          const ra = y * a0.w;
          const rb = (y - dy) * b0.w - dx;
          for (let x = x0; x < x1; x++) {
            if (Math.abs(a0.data[ra + x] - b0.data[rb + x]) < 18) ok++;
            tot++;
          }
        }
        return tot > 0 ? ok / tot : 0;
      }

      const inl0 = overlapInlier(0, 0);
      const inlSh = overlapInlier(Math.round(sh.dx * a0.scale), Math.round(sh.dy * a0.scale));
      if (shiftDist > 0.16 && sh.overlapRatio < 0.86 && sh.corr > 0.65 && inlSh > 0.88 && inlSh > inl0 + 0.08) {
        return stitchBoards(frames, opts);
      }
      return mergeBurst(frames, opts);
    }

    /* -----------------------------------------------------------------------
     * E. Layout Analysis (Reading Order, Columns, Headings, Lists, Tables, Math, Footer)
     * ----------------------------------------------------------------------- */
    function normBox(box) {
      if (!box) return { x: 0, y: 0, w: 0, h: 0 };
      if (Array.isArray(box)) {
        return {
          x: Number(box[0]) || 0,
          y: Number(box[1]) || 0,
          w: Math.max(0, Number(box[2]) || 0),
          h: Math.max(0, Number(box[3]) || 0)
        };
      }
      return {
        x: Number(box.x) || 0,
        y: Number(box.y) || 0,
        w: Math.max(0, Number(box.w != null ? box.w : box.width) || 0),
        h: Math.max(0, Number(box.h != null ? box.h : box.height) || 0)
      };
    }

    function normSure(sure) {
      const v = Number(sure);
      if (!Number.isFinite(v)) return 1;
      return v > 1 ? clamp(v / 100, 0, 1) : clamp(v, 0, 1);
    }

    function isPageNumberText(s) {
      const t = s.trim();
      return /^(p\.?|page|頁|第)?\s*\d{1,4}(\s*[/／\-]\s*\d{1,4})?\s*(頁)?$/i.test(t);
    }

    function isSchoolText(s) {
      return /(大學|學院|中學|高中|國中|國小|學校|系所|研究所|實驗室|University|College|School|Institute|Department|Dept\.|Faculty)/i.test(s);
    }

    function isMathText(s) {
      const t = s.trim();
      if (!t) return false;
      if (/[∑∫√±≤≥≠≈×÷∞αβγδθλμπσφωΔΣ^_]/.test(t)) return true;
      if (/\\(frac|sqrt|sum|int|lim|alpha|beta|theta|pi|sin|cos|tan|log)/.test(t)) return true;
      // Equation pattern: e.g. f(x) = ax^2 + bx + c or y = 2x + 1 or E = mc^2
      if (/=/.test(t) && /[+\-*/^()0-9]/.test(t) && t.length <= 80) {
        const chineseRatio = (t.match(/[\u4e00-\u9fff]/g) || []).length / Math.max(1, t.length);
        if (chineseRatio < 0.25) return true;
      }
      if (/^\s*(sin|cos|tan|log|ln|lim)\s*\(/.test(t)) return true;
      return false;
    }

    function parseListPrefix(s) {
      const t = s.trim();
      const mOrd = t.match(/^(\d+[.)]|[(（]\d+[)）]|[a-zA-Z][.)]|[一二三四五六七八九十]+、)\s+(.+)$/);
      if (mOrd) return { ordered: true, marker: mOrd[1], text: mOrd[2] };
      const mBul = t.match(/^([•·▪▫◦‣\-*—–])\s+(.+)$/);
      if (mBul) return { ordered: false, marker: mBul[1], text: mBul[2] };
      return null;
    }

    function detectRuledTables(img) {
      if (!img || !img.data || img.width < 40 || img.height < 40) return [];
      const W = img.width, H = img.height, d = img.data;
      const surf = classifySurface(img);
      const isDark = surf.isDark;

      // Binary foreground mask
      const fg = new Uint8Array(W * H);
      for (let p = 0, i = 0; p < W * H; p++, i += 4) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        fg[p] = isDark ? (l > 110 ? 1 : 0) : (l < 190 ? 1 : 0);
      }

      // Detect long horizontal runs and vertical runs
      const minH = Math.max(40, Math.floor(W * 0.16));
      const minV = Math.max(30, Math.floor(H * 0.10));
      const hLines = [];
      const vLines = [];

      for (let y = 2; y < H - 2; y++) {
        let run = 0, start = 0;
        const row = y * W;
        for (let x = 0; x <= W; x++) {
          const on = x < W && (fg[row + x] || fg[row - W + x] || fg[row + W + x]);
          if (on) {
            if (run === 0) start = x;
            run++;
          } else {
            if (run >= minH) hLines.push({ y, x0: start, x1: x - 1 });
            run = 0;
          }
        }
      }
      for (let x = 2; x < W - 2; x++) {
        let run = 0, start = 0;
        for (let y = 0; y <= H; y++) {
          const on = y < H && (fg[y * W + x] || fg[y * W + x - 1] || fg[y * W + x + 1]);
          if (on) {
            if (run === 0) start = y;
            run++;
          } else {
            if (run >= minV) vLines.push({ x, y0: start, y1: y - 1 });
            run = 0;
          }
        }
      }

      // Cluster nearby parallel lines
      function clusterLines(lines, key, spanA, spanB, tol) {
        const out = [];
        for (const ln of lines) {
          let merged = false;
          for (const g of out) {
            if (Math.abs(g[key] - ln[key]) <= tol && ln[spanB] >= g[spanA] - tol && ln[spanA] <= g[spanB] + tol) {
              g[key] = (g[key] * g.n + ln[key]) / (g.n + 1);
              g[spanA] = Math.min(g[spanA], ln[spanA]);
              g[spanB] = Math.max(g[spanB], ln[spanB]);
              g.n++;
              merged = true;
              break;
            }
          }
          if (!merged) out.push({ [key]: ln[key], [spanA]: ln[spanA], [spanB]: ln[spanB], n: 1 });
        }
        return out;
      }

      const hc = clusterLines(hLines, "y", "x0", "x1", 5);
      const vc = clusterLines(vLines, "x", "y0", "y1", 5);
      if (hc.length < 3 || vc.length < 3) return [];

      // Find intersecting grid groups
      const tables = [];
      const hUsed = new Uint8Array(hc.length);
      for (let i = 0; i < hc.length; i++) {
        if (hUsed[i]) continue;
        // Find all vLines intersecting hc[i]
        const vs = vc.filter((v) => v.x >= hc[i].x0 - 8 && v.x <= hc[i].x1 + 8 && hc[i].y >= v.y0 - 8 && hc[i].y <= v.y1 + 8);
        if (vs.length < 3) continue;
        const minVx = Math.min(...vs.map((v) => v.x));
        const maxVx = Math.max(...vs.map((v) => v.x));
        const minVy = Math.min(...vs.map((v) => v.y0));
        const maxVy = Math.max(...vs.map((v) => v.y1));
        const hs = [];
        for (let j = 0; j < hc.length; j++) {
          if (hc[j].y >= minVy - 8 && hc[j].y <= maxVy + 8 && hc[j].x1 >= minVx - 8 && hc[j].x0 <= maxVx + 8) {
            hs.push(hc[j]);
            hUsed[j] = 1;
          }
        }
        if (hs.length >= 3) {
          const ys = hs.map((l) => Math.round(l.y)).sort((a, b) => a - b);
          const xs = vs.map((l) => Math.round(l.x)).sort((a, b) => a - b);
          tables.push({
            box: { x: xs[0], y: ys[0], w: xs[xs.length - 1] - xs[0], h: ys[ys.length - 1] - ys[0] },
            rowYs: ys,
            colXs: xs,
            ruled: true
          });
        }
      }
      return tables;
    }

    function groupTokensToLines(tokens) {
      if (!tokens.length) return [];
      const sorted = tokens.slice().sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
      const lines = [];
      for (const tok of sorted) {
        const cy = tok.box.y + tok.box.h * 0.5;
        let placed = false;
        for (const ln of lines) {
          const lcy = ln.y + ln.h * 0.5;
          const overlap = Math.min(tok.box.y + tok.box.h, ln.y + ln.h) - Math.max(tok.box.y, ln.y);
          if (overlap > Math.min(tok.box.h, ln.h) * 0.45 || Math.abs(cy - lcy) < Math.max(tok.box.h, ln.h) * 0.45) {
            ln.tokens.push(tok);
            const x0 = Math.min(ln.x, tok.box.x);
            const y0 = Math.min(ln.y, tok.box.y);
            const x1 = Math.max(ln.x + ln.w, tok.box.x + tok.box.w);
            const y1 = Math.max(ln.y + ln.h, tok.box.y + tok.box.h);
            ln.x = x0; ln.y = y0; ln.w = x1 - x0; ln.h = y1 - y0;
            placed = true;
            break;
          }
        }
        if (!placed) {
          lines.push({
            x: tok.box.x,
            y: tok.box.y,
            w: tok.box.w,
            h: tok.box.h,
            tokens: [tok]
          });
        }
      }
      for (const ln of lines) {
        ln.tokens.sort((a, b) => a.box.x - b.box.x);
        ln.text = joinLineTokens(ln.tokens);
        ln.avgH = medianOf(ln.tokens.map((t) => t.box.h));
      }
      lines.sort((a, b) => a.y - b.y || a.x - b.x);
      return lines;
    }

    function joinLineTokens(tokens) {
      let out = "";
      for (let i = 0; i < tokens.length; i++) {
        const s = tokens[i].s;
        if (i === 0) {
          out = s;
        } else {
          const prev = tokens[i - 1];
          const gap = tokens[i].box.x - (prev.box.x + prev.box.w);
          const needSpace = gap > Math.min(prev.box.h, tokens[i].box.h) * 0.18 || (/[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(s));
          out += (needSpace ? " " : "") + s;
        }
      }
      return out.trim();
    }

    function splitIntoColumns(tokens, imgW, medianH) {
      if (tokens.length < 4 || imgW < 100) return [tokens];
      // Build horizontal occupancy histogram
      const bins = new Int32Array(imgW);
      for (const t of tokens) {
        const x0 = clamp(Math.floor(t.box.x), 0, imgW - 1);
        const x1 = clamp(Math.ceil(t.box.x + t.box.w), 0, imgW);
        for (let x = x0; x < x1; x++) bins[x]++;
      }
      const minGutter = Math.max(Math.round(imgW * 0.045), Math.round(medianH * 1.8));
      const splits = [];
      let inGap = false, gapStart = 0;
      const margin = Math.floor(imgW * 0.15);
      for (let x = margin; x < imgW - margin; x++) {
        if (bins[x] === 0) {
          if (!inGap) { inGap = true; gapStart = x; }
        } else {
          if (inGap && x - gapStart >= minGutter) {
            splits.push(Math.round((gapStart + x) * 0.5));
          }
          inGap = false;
        }
      }
      if (!splits.length) return [tokens];

      // Only accept splits that actually separate meaningful content on both sides (at least 2 lines each)
      const bounds = [0, ...splits, imgW];
      const cols = [];
      for (let i = 0; i < bounds.length - 1; i++) {
        const lo = bounds[i], hi = bounds[i + 1];
        const colToks = tokens.filter((t) => {
          const cx = t.box.x + t.box.w * 0.5;
          return cx >= lo && cx < hi;
        });
        if (colToks.length) cols.push(colToks);
      }
      // Verify it's not a borderless table (where every row spans across the gap with 1 short cell per column)
      if (cols.length >= 2) {
        const lines0 = groupTokensToLines(cols[0]);
        const lines1 = groupTokensToLines(cols[1]);
        let sameRowCount = 0;
        for (const l0 of lines0) {
          if (lines1.some((l1) => Math.abs((l0.y + l0.h * 0.5) - (l1.y + l1.h * 0.5)) < medianH * 0.6)) {
            sameRowCount++;
          }
        }
        const avgWords0 = cols[0].length / Math.max(1, lines0.length);
        const avgWords1 = cols[1].length / Math.max(1, lines1.length);
        // If rows align 1-to-1 and each side only has 1-2 short cells, treat as table rather than text columns
        if (sameRowCount >= Math.min(lines0.length, lines1.length) * 0.75 && avgWords0 <= 2.2 && avgWords1 <= 2.2) {
          return [tokens];
        }
      }
      return cols.length ? cols : [tokens];
    }

    function detectBorderlessTableRun(lines, startIdx, medianH) {
      // Split each line into horizontal cell clusters separated by wide gaps (> 1.5 * medianH)
      function splitCells(ln) {
        const cells = [];
        let cur = [ln.tokens[0]];
        for (let i = 1; i < ln.tokens.length; i++) {
          const prev = ln.tokens[i - 1];
          const curr = ln.tokens[i];
          const gap = curr.box.x - (prev.box.x + prev.box.w);
          if (gap > Math.max(medianH * 1.4, 20)) {
            cells.push(cur);
            cur = [curr];
          } else {
            cur.push(curr);
          }
        }
        cells.push(cur);
        return cells.map((c) => {
          const x0 = Math.min(...c.map((t) => t.box.x));
          const x1 = Math.max(...c.map((t) => t.box.x + t.box.w));
          return { x0, x1, text: joinLineTokens(c), words: c };
        });
      }

      const firstCells = splitCells(lines[startIdx]);
      if (firstCells.length < 2) return null;
      const runRows = [firstCells];
      let endIdx = startIdx;

      for (let i = startIdx + 1; i < lines.length; i++) {
        const vGap = lines[i].y - (lines[i - 1].y + lines[i - 1].h);
        if (vGap > medianH * 2.2) break;
        const cells = splitCells(lines[i]);
        if (cells.length < 2) break;
        // Check column alignment with first row
        let aligned = 0;
        for (const c of cells) {
          if (firstCells.some((fc) => Math.abs(c.x0 - fc.x0) < medianH * 2.2 || (c.x0 < fc.x1 && c.x1 > fc.x0))) {
            aligned++;
          }
        }
        if (aligned < Math.min(cells.length, firstCells.length) * 0.7) break;
        runRows.push(cells);
        endIdx = i;
      }

      if (runRows.length < 2) return null;
      const colCount = Math.max(...runRows.map((r) => r.length));
      // Build unified column anchors
      const colAnchors = firstCells.map((c) => c.x0).sort((a, b) => a - b);
      const gridRows = runRows.map((cells) => {
        const row = new Array(colCount).fill("");
        const rowWords = new Array(colCount).fill(null).map(() => []);
        for (let ci = 0; ci < cells.length; ci++) {
          let bestCol = Math.min(ci, colCount - 1);
          let bestDist = Infinity;
          for (let a = 0; a < colAnchors.length; a++) {
            const dist = Math.abs(cells[ci].x0 - colAnchors[a]);
            if (dist < bestDist) { bestDist = dist; bestCol = a; }
          }
          row[bestCol] = row[bestCol] ? row[bestCol] + " " + cells[ci].text : cells[ci].text;
          rowWords[bestCol].push(...cells[ci].words);
        }
        return { cells: row, words: rowWords };
      });

      const subLines = lines.slice(startIdx, endIdx + 1);
      const x0 = Math.min(...subLines.map((l) => l.x));
      const y0 = Math.min(...subLines.map((l) => l.y));
      const x1 = Math.max(...subLines.map((l) => l.x + l.w));
      const y1 = Math.max(...subLines.map((l) => l.y + l.h));

      return {
        endIdx,
        block: {
          id: "",
          type: "table",
          ruled: false,
          box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
          rows: gridRows.map((r) => r.cells),
          words: subLines.flatMap((l) => l.tokens)
        }
      };
    }

    function analyzeLayout(img, ocrTokens, opts) {
      const W = img ? img.width : 1000;
      const H = img ? img.height : 700;
      const rawTokens = Array.isArray(ocrTokens) ? ocrTokens : [];
      const tokens = rawTokens
        .map((t, idx) => ({
          id: "w" + idx,
          s: String(t && t.s != null ? t.s : "").trim(),
          box: normBox(t && t.box),
          sure: normSure(t && t.sure),
          edited: false
        }))
        .filter((t) => t.s.length > 0 && t.box.w > 0 && t.box.h > 0);

      const medianH = tokens.length ? Math.max(8, medianOf(tokens.map((t) => t.box.h))) : 20;
      const allLines = groupTokensToLines(tokens);

      // 1. Separate footer small text, page numbers, school/institution names
      const footer = [];
      const bodyTokenSet = new Set();
      for (const ln of allLines) {
        const nearBottom = ln.y + ln.h > H * 0.87;
        const nearTop = ln.y < H * 0.08;
        const isSmall = ln.avgH < medianH * 0.82;
        const txt = ln.text;
        let metaType = null;
        if ((nearBottom || nearTop) && isPageNumberText(txt)) {
          metaType = "page_number";
        } else if ((nearBottom || nearTop) && isSchoolText(txt) && (isSmall || ln.avgH <= medianH * 1.05)) {
          metaType = "school";
        } else if (nearBottom && isSmall) {
          metaType = "footer";
        }
        if (metaType) {
          footer.push({
            id: "f" + footer.length,
            type: metaType,
            text: txt,
            box: { x: ln.x, y: ln.y, w: ln.w, h: ln.h },
            sure: Math.min(...ln.tokens.map((t) => t.sure)),
            words: ln.tokens
          });
        } else {
          for (const t of ln.tokens) bodyTokenSet.add(t);
        }
      }
      const bodyTokens = Array.from(bodyTokenSet);

      // 2. Detect ruled tables from image & assign tokens inside them
      const ruledTables = img ? detectRuledTables(img) : [];
      const blocks = [];
      const usedTokens = new Set();

      for (const rt of ruledTables) {
        const rows = [];
        const tableWords = [];
        for (let r = 0; r < rt.rowYs.length - 1; r++) {
          const y0 = rt.rowYs[r], y1 = rt.rowYs[r + 1];
          const rowCells = [];
          for (let c = 0; c < rt.colXs.length - 1; c++) {
            const x0 = rt.colXs[c], x1 = rt.colXs[c + 1];
            const cellToks = bodyTokens.filter((t) => {
              const cx = t.box.x + t.box.w * 0.5;
              const cy = t.box.y + t.box.h * 0.5;
              return cx >= x0 - 4 && cx <= x1 + 4 && cy >= y0 - 4 && cy <= y1 + 4;
            });
            for (const ct of cellToks) { usedTokens.add(ct); tableWords.push(ct); }
            cellToks.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
            rowCells.push(joinLineTokens(cellToks));
          }
          rows.push(rowCells);
        }
        blocks.push({
          id: "",
          type: "table",
          ruled: true,
          box: rt.box,
          rows,
          words: tableWords
        });
      }

      const remTokens = bodyTokens.filter((t) => !usedTokens.has(t));

      // 3. Separate full-width top title from multi-column body if applicable
      const topFull = [];
      const colPool = [];
      const remLines = groupTokensToLines(remTokens);
      for (const ln of remLines) {
        if (ln.y < H * 0.22 && ln.avgH >= medianH * 1.32 && ln.w > W * 0.35) {
          topFull.push(ln);
        } else {
          for (const t of ln.tokens) colPool.push(t);
        }
      }

      for (const ln of topFull) {
        blocks.push({
          id: "",
          type: "heading",
          level: ln.avgH >= medianH * 1.55 ? 1 : 2,
          text: ln.text,
          box: { x: ln.x, y: ln.y, w: ln.w, h: ln.h },
          words: ln.tokens,
          column: 0
        });
      }

      // 4. Split remaining tokens into columns and process in reading order
      const columns = splitIntoColumns(colPool, W, medianH);
      for (let colIdx = 0; colIdx < columns.length; colIdx++) {
        const lines = groupTokensToLines(columns[colIdx]);
        let i = 0;
        while (i < lines.length) {
          const ln = lines[i];

          // Borderless table check
          const bt = detectBorderlessTableRun(lines, i, medianH);
          if (bt) {
            bt.block.column = colIdx;
            blocks.push(bt.block);
            i = bt.endIdx + 1;
            continue;
          }

          // Math formula check
          if (isMathText(ln.text)) {
            const parsed = parseMath(ln.text);
            blocks.push({
              id: "",
              type: "math",
              text: ln.text,
              tex: parsed.tex || ln.text,
              ast: parsed.ast,
              display: true,
              box: { x: ln.x, y: ln.y, w: ln.w, h: ln.h },
              words: ln.tokens,
              column: colIdx
            });
            i++;
            continue;
          }

          // List check (group consecutive list items)
          const lp = parseListPrefix(ln.text);
          if (lp) {
            const items = [{ text: lp.text, marker: lp.marker, indent: 0, words: ln.tokens }];
            const baseX = ln.x;
            let x0 = ln.x, y0 = ln.y, x1 = ln.x + ln.w, y1 = ln.y + ln.h;
            let j = i + 1;
            while (j < lines.length) {
              const nextLp = parseListPrefix(lines[j].text);
              if (!nextLp || nextLp.ordered !== lp.ordered) break;
              const vGap = lines[j].y - (lines[j - 1].y + lines[j - 1].h);
              if (vGap > medianH * 2.2) break;
              const indent = Math.max(0, Math.round((lines[j].x - baseX) / Math.max(12, medianH)));
              items.push({ text: nextLp.text, marker: nextLp.marker, indent, words: lines[j].tokens });
              x0 = Math.min(x0, lines[j].x);
              y0 = Math.min(y0, lines[j].y);
              x1 = Math.max(x1, lines[j].x + lines[j].w);
              y1 = Math.max(y1, lines[j].y + lines[j].h);
              j++;
            }
            blocks.push({
              id: "",
              type: "list",
              ordered: lp.ordered,
              items,
              box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
              words: items.flatMap((it) => it.words),
              column: colIdx
            });
            i = j;
            continue;
          }

          // Heading check
          if (ln.avgH >= medianH * 1.26 && ln.text.length <= 60) {
            const level = ln.avgH >= medianH * 1.55 ? 1 : ln.avgH >= medianH * 1.35 ? 2 : 3;
            blocks.push({
              id: "",
              type: "heading",
              level,
              text: ln.text,
              box: { x: ln.x, y: ln.y, w: ln.w, h: ln.h },
              words: ln.tokens,
              column: colIdx
            });
            i++;
            continue;
          }

          // Paragraph (merge tightly-spaced body lines)
          const paraLines = [ln];
          let x0 = ln.x, y0 = ln.y, x1 = ln.x + ln.w, y1 = ln.y + ln.h;
          let j = i + 1;
          while (j < lines.length) {
            const nl = lines[j];
            const vGap = nl.y - (lines[j - 1].y + lines[j - 1].h);
            if (vGap > medianH * 1.15) break;
            if (nl.avgH >= medianH * 1.26 || isMathText(nl.text) || parseListPrefix(nl.text)) break;
            if (detectBorderlessTableRun(lines, j, medianH)) break;
            paraLines.push(nl);
            x0 = Math.min(x0, nl.x);
            y0 = Math.min(y0, nl.y);
            x1 = Math.max(x1, nl.x + nl.w);
            y1 = Math.max(y1, nl.y + nl.h);
            j++;
          }
          blocks.push({
            id: "",
            type: "paragraph",
            text: paraLines.map((l) => l.text).join("\n"),
            box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
            words: paraLines.flatMap((l) => l.tokens),
            column: colIdx
          });
          i = j;
        }
      }

      // 5. Extract non-text graphic regions (charts, flowcharts, line drawings, or clean crops)
      const excludeBoxes = [
        ...tokens.map((t) => t.box),
        ...ruledTables.map((t) => t.box)
      ];
      const graphics = img ? extractGraphics(img, excludeBoxes, tokens, opts) : [];
      for (const g of graphics) {
        g.column = columns.length > 1 && g.box.x > W * 0.5 ? 1 : 0;
        blocks.push(g);
      }

      // Final reading order: top full-width headings first, then column-by-column top-to-bottom
      blocks.sort((a, b) => {
        const aTop = a.type === "heading" && a.box.y < H * 0.22 && a.box.w > W * 0.35 ? 0 : 1;
        const bTop = b.type === "heading" && b.box.y < H * 0.22 && b.box.w > W * 0.35 ? 0 : 1;
        if (aTop !== bTop) return aTop - bTop;
        const ca = a.column || 0;
        const cb = b.column || 0;
        if (ca !== cb) return ca - cb;
        return a.box.y - b.box.y || a.box.x - b.box.x;
      });

      blocks.forEach((b, idx) => { b.id = "b" + (idx + 1); });
      return { blocks, footer, columnCount: columns.length, medianH };
    }

    /* -----------------------------------------------------------------------
     * F. Graphic / Diagram Vectorization (Bar, Line, Flowchart, Line Drawing)
     *    with fallback clean crop & "useOriginal" toggle
     * ----------------------------------------------------------------------- */
    function extractGraphics(img, excludeBoxes, allTokens, opts) {
      if (!img || !img.data || img.width < 48 || img.height < 48) return [];
      const W = img.width, H = img.height, d = img.data;
      const surf = classifySurface(img);
      const isDark = surf.isDark;

      // Foreground mask excluding OCR text boxes and ruled tables
      const fg = new Uint8Array(W * H);
      for (let p = 0, i = 0; p < W * H; p++, i += 4) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        fg[p] = isDark ? (l > 95 ? 1 : 0) : (l < 205 ? 1 : 0);
      }
      for (const eb of excludeBoxes || []) {
        const x0 = clamp(Math.floor(eb.x - 4), 0, W);
        const y0 = clamp(Math.floor(eb.y - 4), 0, H);
        const x1 = clamp(Math.ceil(eb.x + eb.w + 4), 0, W);
        const y1 = clamp(Math.ceil(eb.y + eb.h + 4), 0, H);
        for (let y = y0; y < y1; y++) {
          fg.fill(0, y * W + x0, y * W + x1);
        }
      }

      // Grid-based clustering of remaining foreground strokes
      const cell = Math.max(8, Math.round(Math.min(W, H) / 48));
      const gW = Math.ceil(W / cell);
      const gH = Math.ceil(H / cell);
      const occ = new Uint8Array(gW * gH);
      for (let gy = 0; gy < gH; gy++) {
        const y0 = gy * cell, y1 = Math.min(H, y0 + cell);
        for (let gx = 0; gx < gW; gx++) {
          const x0 = gx * cell, x1 = Math.min(W, x0 + cell);
          let cnt = 0;
          for (let y = y0; y < y1; y++) {
            const row = y * W;
            for (let x = x0; x < x1; x++) if (fg[row + x]) cnt++;
          }
          if (cnt >= 3) occ[gy * gW + gx] = 1;
        }
      }

      // Dilate grid by 1 cell to merge nearby parts of the same chart/diagram
      const dil = new Uint8Array(gW * gH);
      for (let gy = 0; gy < gH; gy++) {
        for (let gx = 0; gx < gW; gx++) {
          if (!occ[gy * gW + gx]) continue;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = gy + dy;
            if (ny < 0 || ny >= gH) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = gx + dx;
              if (nx >= 0 && nx < gW) dil[ny * gW + nx] = 1;
            }
          }
        }
      }

      // Connected components on grid
      const vis = new Uint8Array(gW * gH);
      const regions = [];
      for (let gy = 0; gy < gH; gy++) {
        for (let gx = 0; gx < gW; gx++) {
          const idx = gy * gW + gx;
          if (!dil[idx] || vis[idx]) continue;
          const stack = [[gx, gy]];
          vis[idx] = 1;
          let minX = gx, maxX = gx, minY = gy, maxY = gy, activeCells = 0;
          while (stack.length) {
            const [cx, cy] = stack.pop();
            if (occ[cy * gW + cx]) activeCells++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < gW && ny >= 0 && ny < gH) {
                const ni = ny * gW + nx;
                if (dil[ni] && !vis[ni]) { vis[ni] = 1; stack.push([nx, ny]); }
              }
            }
          }
          const bx = Math.max(0, minX * cell);
          const by = Math.max(0, minY * cell);
          const bw = Math.min(W - bx, (maxX - minX + 1) * cell);
          const bh = Math.min(H - by, (maxY - minY + 1) * cell);
          if (bw >= 44 && bh >= 36 && activeCells >= 6) {
            regions.push({ x: bx, y: by, w: bw, h: bh });
          }
        }
      }

      const graphics = [];
      for (const box of regions) {
        graphics.push(vectorizeRegion(img, fg, box, allTokens || [], isDark));
      }
      return graphics;
    }

    function rdpSimplify(pts, eps) {
      if (pts.length <= 2) return pts;
      let maxD = 0, idx = 0;
      const A = pts[0], B = pts[pts.length - 1];
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 1;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + B[0] * A[1] - B[1] * A[0]) / len;
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > eps) {
        const left = rdpSimplify(pts.slice(0, idx + 1), eps);
        const right = rdpSimplify(pts.slice(idx), eps);
        return left.slice(0, -1).concat(right);
      }
      return [A, B];
    }

    function vectorizeRegion(img, fg, box, allTokens, isDark) {
      const W = img.width;
      const rx = box.x, ry = box.y, rw = box.w, rh = box.h;

      // Local foreground density & axis detection
      const colCnt = new Int32Array(rw);
      const rowCnt = new Int32Array(rh);
      let totalFg = 0;
      for (let y = 0; y < rh; y++) {
        const row = (ry + y) * W + rx;
        for (let x = 0; x < rw; x++) {
          if (fg[row + x]) {
            colCnt[x]++;
            rowCnt[y]++;
            totalFg++;
          }
        }
      }
      const density = totalFg / Math.max(1, rw * rh);

      // 1. Check for L-shaped axes (chart candidate)
      let yAxisX = -1, yAxisMax = 0;
      for (let x = 0; x < Math.floor(rw * 0.28); x++) {
        if (colCnt[x] > yAxisMax) { yAxisMax = colCnt[x]; yAxisX = x; }
      }
      let xAxisY = -1, xAxisMax = 0;
      for (let y = Math.floor(rh * 0.68); y < rh; y++) {
        if (rowCnt[y] > xAxisMax) { xAxisMax = rowCnt[y]; xAxisY = y; }
      }
      const hasAxes = yAxisMax >= rh * 0.52 && xAxisMax >= rw * 0.52;

      if (hasAxes) {
        // Measure plot area inside axes
        const px0 = yAxisX + 4;
        const px1 = rw - 3;
        const py0 = 3;
        const py1 = xAxisY - 3;
        const pw = Math.max(1, px1 - px0);
        const ph = Math.max(1, py1 - py0);

        // Distinguish Bar Chart vs Line Chart:
        // In a bar chart, columns with foreground have tall contiguous vertical fills anchored near xAxisY
        const barColFill = new Float32Array(pw);
        const colTopY = new Int32Array(pw).fill(py1);
        const colSpan = new Int32Array(pw);
        for (let x = 0; x < pw; x++) {
          let filled = 0, minY = py1, maxY = py0;
          for (let y = py0; y < py1; y++) {
            if (fg[(ry + y) * W + (rx + px0 + x)]) {
              filled++;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
          barColFill[x] = filled / ph;
          colTopY[x] = minY;
          colSpan[x] = filled > 0 ? (maxY - minY + 1) : 0;
        }

        // Segment contiguous vertical bar columns (thick columns touching bottom)
        const bars = [];
        let inBar = false, bStart = 0;
        for (let x = 0; x <= pw; x++) {
          const isBarCol = x < pw && colSpan[x] > ph * 0.14 && barColFill[x] > 0.12 && (py1 - colTopY[x]) > ph * 0.14;
          if (isBarCol) {
            if (!inBar) { inBar = true; bStart = x; }
          } else {
            if (inBar) {
              const bw = x - bStart;
              if (bw >= Math.max(5, pw * 0.04)) {
                let sumTop = 0, fillSum = 0;
                for (let k = bStart; k < x; k++) { sumTop += colTopY[k]; fillSum += barColFill[k]; }
                const avgTop = sumTop / bw;
                const avgFill = fillSum / bw;
                const val = clamp((py1 - avgTop) / ph, 0.05, 1);
                // Verify bar is solid or tall outlined box (not a thin curve)
                if (avgFill > 0.16) {
                  bars.push({
                    label: String(bars.length + 1),
                    value: Math.round(val * 100),
                    x: (bStart / pw),
                    w: (bw / pw)
                  });
                }
              }
              inBar = false;
            }
          }
        }

        if (bars.length >= 2) {
          // Attach any nearby OCR labels below x-axis
          const belowToks = allTokens.filter(
            (t) => t.box.x + t.box.w > rx && t.box.x < rx + rw && t.box.y >= ry + xAxisY - 4 && t.box.y <= ry + rh + 28
          );
          for (let bi = 0; bi < bars.length; bi++) {
            const bxCenter = rx + px0 + (bars[bi].x + bars[bi].w * 0.5) * pw;
            let bestTok = null, bestD = pw / Math.max(2, bars.length);
            for (const t of belowToks) {
              const d0 = Math.abs(t.box.x + t.box.w * 0.5 - bxCenter);
              if (d0 < bestD) { bestD = d0; bestTok = t; }
            }
            if (bestTok) bars[bi].label = bestTok.s;
          }
          return {
            id: "",
            type: "graphic",
            kind: "bar_chart",
            box,
            confidence: 0.86,
            useOriginal: false,
            data: { bars, xLabel: "", yLabel: "" }
          };
        }

        // Line chart: trace foreground y-centroid across columns inside plot area
        const rawPts = [];
        const step = Math.max(2, Math.floor(pw / 32));
        for (let x = 0; x < pw; x += step) {
          let sy = 0, sc = 0;
          for (let y = py0; y < py1; y++) {
            if (fg[(ry + y) * W + (rx + px0 + x)]) { sy += y; sc++; }
          }
          if (sc > 0 && sc < ph * 0.45) {
            rawPts.push([x / pw, clamp((py1 - sy / sc) / ph, 0, 1)]);
          }
        }
        if (rawPts.length >= 4) {
          const simp = rdpSimplify(rawPts, 0.035).map((p) => [
            Math.round(p[0] * 1000) / 1000,
            Math.round(p[1] * 1000) / 1000
          ]);
          return {
            id: "",
            type: "graphic",
            kind: "line_chart",
            box,
            confidence: 0.82,
            useOriginal: false,
            data: { series: [{ name: "Series 1", points: simp }] }
          };
        }
      }

      // 2. Check for Flowchart (multiple closed rectangular/diamond/oval boxes + connecting lines)
      const shapes = detectClosedBoxes(fg, W, rx, ry, rw, rh);
      if (shapes.length >= 2) {
        const nodes = shapes.map((sh, i) => {
          const insideToks = allTokens.filter((t) => {
            const cx = t.box.x + t.box.w * 0.5;
            const cy = t.box.y + t.box.h * 0.5;
            return cx >= rx + sh.x && cx <= rx + sh.x + sh.w && cy >= ry + sh.y && cy <= ry + sh.y + sh.h;
          });
          return {
            id: "n" + (i + 1),
            shape: sh.shape,
            x: Math.round((sh.x / rw) * 1000) / 1000,
            y: Math.round((sh.y / rh) * 1000) / 1000,
            w: Math.round((sh.w / rw) * 1000) / 1000,
            h: Math.round((sh.h / rh) * 1000) / 1000,
            label: insideToks.length ? joinLineTokens(insideToks) : "Step " + (i + 1)
          };
        });
        // Infer edges between nearest sequential nodes (top-to-bottom or left-to-right)
        const edges = [];
        for (let i = 0; i < nodes.length - 1; i++) {
          edges.push({ from: nodes[i].id, to: nodes[i + 1].id, arrow: true });
        }
        return {
          id: "",
          type: "graphic",
          kind: "flowchart",
          box,
          confidence: 0.78,
          useOriginal: false,
          data: { nodes, edges }
        };
      }

      // 3. Line drawing (clean sparse strokes -> extract straight line segments)
      if (density < 0.22) {
        const segs = extractLineSegments(fg, W, rx, ry, rw, rh);
        if (segs.length >= 2 && segs.length <= 40) {
          return {
            id: "",
            type: "graphic",
            kind: "drawing",
            box,
            confidence: 0.68,
            useOriginal: false,
            data: { shapes: segs }
          };
        }
      }

      // 4. Uncertain / complex graphic -> clean cropped image fallback, with useOriginal = true
      return {
        id: "",
        type: "graphic",
        kind: "image",
        box,
        confidence: 0.35,
        useOriginal: true,
        data: { shapes: [] }
      };
    }

    function detectClosedBoxes(fg, W, rx, ry, rw, rh) {
      // Flood-fill background from region border; interior holes are candidate flowchart nodes
      const bg = new Uint8Array(rw * rh);
      const qx = new Int32Array(rw * rh);
      const qy = new Int32Array(rw * rh);
      let head = 0, tail = 0;
      const push = (x, y) => {
        const p = y * rw + x;
        if (!bg[p] && !fg[(ry + y) * W + (rx + x)]) {
          bg[p] = 1;
          qx[tail] = x; qy[tail] = y; tail++;
        }
      };
      for (let x = 0; x < rw; x++) { push(x, 0); push(x, rh - 1); }
      for (let y = 0; y < rh; y++) { push(0, y); push(rw - 1, y); }
      while (head < tail) {
        const cx = qx[head], cy = qy[head]; head++;
        if (cx > 0) push(cx - 1, cy);
        if (cx + 1 < rw) push(cx + 1, cy);
        if (cy > 0) push(cx, cy - 1);
        if (cy + 1 < rh) push(cx, cy + 1);
      }

      // Connected components of enclosed interior holes
      const vis = new Uint8Array(rw * rh);
      const boxes = [];
      const minArea = Math.max(120, Math.floor(rw * rh * 0.015));
      for (let y = 1; y < rh - 1; y++) {
        for (let x = 1; x < rw - 1; x++) {
          const p = y * rw + x;
          if (bg[p] || fg[(ry + y) * W + (rx + x)] || vis[p]) continue;
          let h0 = 0, t0 = 0;
          qx[t0] = x; qy[t0] = y; t0++;
          vis[p] = 1;
          let minX = x, maxX = x, minY = y, maxY = y;
          while (h0 < t0) {
            const cx = qx[h0], cy = qy[h0]; h0++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (const [dx, dy] of dirs) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < rw && ny >= 0 && ny < rh) {
                const np = ny * rw + nx;
                if (!bg[np] && !fg[(ry + ny) * W + (rx + nx)] && !vis[np]) {
                  vis[np] = 1; qx[t0] = nx; qy[t0] = ny; t0++;
                }
              }
            }
          }
          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          if (t0 >= minArea && bw >= 16 && bh >= 12) {
            const fillRatio = t0 / (bw * bh);
            const shape = fillRatio > 0.80 ? "rect" : fillRatio > 0.62 ? "oval" : "diamond";
            boxes.push({ x: minX, y: minY, w: bw, h: bh, shape });
          }
        }
      }
      boxes.sort((a, b) => a.y - b.y || a.x - b.x);
      return boxes.slice(0, 12);
    }

    function extractLineSegments(fg, W, rx, ry, rw, rh) {
      // Extract horizontal & vertical & diagonal stroke runs simplified to normalized segments
      const segs = [];
      const minLen = Math.max(12, Math.round(Math.min(rw, rh) * 0.12));
      // Horizontal
      for (let y = 0; y < rh; y += 2) {
        let run = 0, st = 0;
        for (let x = 0; x <= rw; x++) {
          const on = x < rw && fg[(ry + y) * W + (rx + x)];
          if (on) { if (!run) st = x; run++; }
          else {
            if (run >= minLen) {
              segs.push({ type: "line", x1: st / rw, y1: y / rh, x2: (x - 1) / rw, y2: y / rh });
            }
            run = 0;
          }
        }
      }
      // Vertical
      for (let x = 0; x < rw; x += 2) {
        let run = 0, st = 0;
        for (let y = 0; y <= rh; y++) {
          const on = y < rh && fg[(ry + y) * W + (rx + x)];
          if (on) { if (!run) st = y; run++; }
          else {
            if (run >= minLen) {
              segs.push({ type: "line", x1: x / rw, y1: st / rh, x2: x / rw, y2: (y - 1) / rh });
            }
            run = 0;
          }
        }
      }
      // Merge nearly duplicate segments
      const merged = [];
      for (const s of segs) {
        const dup = merged.some(
          (m) => Math.abs(m.x1 - s.x1) < 0.04 && Math.abs(m.y1 - s.y1) < 0.04 &&
                 Math.abs(m.x2 - s.x2) < 0.04 && Math.abs(m.y2 - s.y2) < 0.04
        );
        if (!dup) merged.push({
          type: "line",
          x1: Math.round(s.x1 * 1000) / 1000,
          y1: Math.round(s.y1 * 1000) / 1000,
          x2: Math.round(s.x2 * 1000) / 1000,
          y2: Math.round(s.y2 * 1000) / 1000
        });
      }
      return merged;
    }

    /* -----------------------------------------------------------------------
     * G. Pure JSON Document Model & Fault-Tolerant Sanitizer
     * ----------------------------------------------------------------------- */
    function sanitizeBox(b) {
      const nb = normBox(b);
      return {
        x: Math.round(nb.x * 10) / 10,
        y: Math.round(nb.y * 10) / 10,
        w: Math.round(nb.w * 10) / 10,
        h: Math.round(nb.h * 10) / 10
      };
    }

    function sanitizeWord(w, idx) {
      if (!w || typeof w !== "object") {
        return { id: "w" + idx, s: String(w || ""), box: { x: 0, y: 0, w: 0, h: 0 }, sure: 1, edited: false };
      }
      return {
        id: String(w.id || "w" + idx),
        s: String(w.s != null ? w.s : w.text != null ? w.text : ""),
        box: sanitizeBox(w.box),
        sure: normSure(w.sure != null ? w.sure : w.confidence != null ? w.confidence : 1),
        edited: Boolean(w.edited)
      };
    }

    function sanitizeBlock(b, idx) {
      if (!b || typeof b !== "object") {
        return { id: "b" + (idx + 1), type: "paragraph", text: String(b || ""), box: { x: 0, y: 0, w: 0, h: 0 }, words: [] };
      }
      const id = String(b.id || "b" + (idx + 1));
      const box = sanitizeBox(b.box);
      const words = Array.isArray(b.words) ? b.words.map(sanitizeWord) : [];
      const type = String(b.type || "paragraph");

      if (type === "heading") {
        return {
          id, type: "heading",
          level: clamp(Math.round(Number(b.level) || 1), 1, 3),
          text: String(b.text != null ? b.text : ""),
          box, words
        };
      }
      if (type === "list") {
        const items = Array.isArray(b.items)
          ? b.items.map((it) =>
              typeof it === "string"
                ? { text: it, marker: "-", indent: 0, words: [] }
                : {
                    text: String((it && it.text) || ""),
                    marker: String((it && it.marker) || "-"),
                    indent: clamp(Math.round(Number(it && it.indent) || 0), 0, 4),
                    words: Array.isArray(it && it.words) ? it.words.map(sanitizeWord) : []
                  }
            )
          : [];
        return { id, type: "list", ordered: Boolean(b.ordered), items, box, words };
      }
      if (type === "table") {
        const rows = Array.isArray(b.rows)
          ? b.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c == null ? "" : c)) : [String(r == null ? "" : r)]))
          : [];
        return { id, type: "table", ruled: Boolean(b.ruled), rows, box, words };
      }
      if (type === "math") {
        const rawText = String(b.text != null ? b.text : b.tex != null ? b.tex : "");
        const tex = String(b.tex != null ? b.tex : toTeX(rawText));
        return { id, type: "math", text: rawText, tex, display: b.display !== false, box, words };
      }
      if (type === "graphic") {
        const validKinds = new Set(["bar_chart", "line_chart", "flowchart", "drawing", "image"]);
        const kind = validKinds.has(b.kind) ? b.kind : "image";
        const data = b.data && typeof b.data === "object" ? JSON.parse(JSON.stringify(b.data)) : {};
        return {
          id,
          type: "graphic",
          kind,
          box,
          confidence: normSure(b.confidence != null ? b.confidence : 0.5),
          useOriginal: Boolean(b.useOriginal),
          data
        };
      }
      return {
        id,
        type: "paragraph",
        text: String(b.text != null ? b.text : ""),
        box,
        words
      };
    }

    function sanitizeDoc(raw) {
      let obj = raw;
      if (typeof raw === "string") {
        try { obj = JSON.parse(raw); } catch (_) { obj = {}; }
      }
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) obj = {};

      const validSurfaces = new Set(["greenboard", "blackboard", "whiteboard", "screen", "paper"]);
      const surface = validSurfaces.has(obj.surface) ? obj.surface : "whiteboard";
      const theme = obj.theme === "dark" ? "dark" : "light";
      const validModes = new Set(["single", "burst", "stitch"]);
      const mode = validModes.has(obj.mode) ? obj.mode : "single";
      const w = Math.max(1, Math.round(Number(obj.width) || 1000));
      const h = Math.max(1, Math.round(Number(obj.height) || 700));

      let cornersArr = null;
      if (Array.isArray(obj.corners) && obj.corners.length === 4) {
        const parsed = obj.corners.map((p) =>
          Array.isArray(p) ? [Number(p[0]) || 0, Number(p[1]) || 0] : [Number(p && p.x) || 0, Number(p && p.y) || 0]
        );
        if (parsed.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) cornersArr = parsed;
      }

      const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : Array.isArray(obj.items) ? obj.items : [];
      const blocks = rawBlocks.map(sanitizeBlock);

      const rawFooter = Array.isArray(obj.footer) ? obj.footer : Array.isArray(obj.meta) ? obj.meta : [];
      const footer = rawFooter
        .filter((f) => f && typeof f === "object")
        .map((f, idx) => ({
          id: String(f.id || "f" + idx),
          type: ["page_number", "school", "footer"].includes(f.type) ? f.type : "footer",
          text: String(f.text || ""),
          box: sanitizeBox(f.box),
          sure: normSure(f.sure != null ? f.sure : 1)
        }));

      const unrecoverable = Array.isArray(obj.unrecoverable)
        ? obj.unrecoverable
            .filter((u) => u && typeof u === "object")
            .map((u) => ({
              x: Math.max(0, Number(u.x) || 0),
              y: Math.max(0, Number(u.y) || 0),
              w: Math.max(0, Number(u.w) || 0),
              h: Math.max(0, Number(u.h) || 0),
              reason: String(u.reason || "occluded")
            }))
        : [];

      return {
        v: 1,
        width: w,
        height: h,
        surface,
        theme,
        mode,
        corners: cornersArr,
        columnCount: Math.max(1, Math.round(Number(obj.columnCount) || 1)),
        lowConfThreshold: clamp(Number(obj.lowConfThreshold) || LOW_CONF_DEFAULT, 0.1, 0.99),
        unrecoverable,
        blocks,
        footer
      };
    }

    function serialize(doc) {
      return JSON.stringify(sanitizeDoc(doc), null, 2);
    }

    function deserialize(jsonOrObj) {
      return sanitizeDoc(jsonOrObj);
    }

    /* -----------------------------------------------------------------------
     * H. Dual Vector Renderer: toSVG(obj) AND draw(ctx, obj)
     * ----------------------------------------------------------------------- */
    function paletteFor(theme) {
      if (theme === "dark") {
        return { bg: "#171d23", surface: "#202830", line: "#34414e", ink: "#e7edf2", dim: "#9aa8b6", accent: "#a4b3c2" };
      }
      return { bg: "#ffffff", surface: "#f4f6f8", line: "#d4dce3", ink: "#1e2933", dim: "#5d6e7e", accent: "#4c5e70" };
    }

    function graphicToSVG(block, theme) {
      const pal = paletteFor(theme || "light");
      const w = Math.max(180, Math.round(block.box && block.box.w ? block.box.w : 320));
      const h = Math.max(120, Math.round(block.box && block.box.h ? block.box.h : 200));
      const pad = 24;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      const parts = [];
      parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`);
      parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${pal.bg}" />`);

      if (block.kind === "bar_chart") {
        const bars = (block.data && Array.isArray(block.data.bars)) ? block.data.bars : [];
        const maxVal = Math.max(1, ...bars.map((b) => Number(b.value) || 0));
        parts.push(`<line x1="${pad}" y1="${pad}" x2="${pad}" y2="${h - pad}" stroke="${pal.ink}" stroke-width="1.5"/>`);
        parts.push(`<line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="${pal.ink}" stroke-width="1.5"/>`);
        const slot = pw / Math.max(1, bars.length);
        bars.forEach((b, i) => {
          const bw = Math.max(8, slot * 0.62);
          const bx = pad + i * slot + (slot - bw) * 0.5;
          const bh = Math.max(2, ((Number(b.value) || 0) / maxVal) * (ph - 12));
          const by = h - pad - bh;
          parts.push(`<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${pal.accent}" rx="2"/>`);
          parts.push(`<text x="${(bx + bw * 0.5).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="11" fill="${pal.dim}">${escXml(b.label || i + 1)}</text>`);
          parts.push(`<text x="${(bx + bw * 0.5).toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="${pal.ink}">${escXml(b.value)}</text>`);
        });
      } else if (block.kind === "line_chart") {
        const series = (block.data && Array.isArray(block.data.series)) ? block.data.series : [];
        parts.push(`<line x1="${pad}" y1="${pad}" x2="${pad}" y2="${h - pad}" stroke="${pal.ink}" stroke-width="1.5"/>`);
        parts.push(`<line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="${pal.ink}" stroke-width="1.5"/>`);
        for (const s of series) {
          const pts = (s.points || []).map((p) => [pad + clamp(p[0], 0, 1) * pw, h - pad - clamp(p[1], 0, 1) * ph]);
          if (pts.length >= 2) {
            const dStr = pts.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
            parts.push(`<path d="${dStr}" fill="none" stroke="${pal.accent}" stroke-width="2"/>`);
            for (const p of pts) {
              parts.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${pal.ink}"/>`);
            }
          }
        }
      } else if (block.kind === "flowchart") {
        const nodes = (block.data && Array.isArray(block.data.nodes)) ? block.data.nodes : [];
        const edges = (block.data && Array.isArray(block.data.edges)) ? block.data.edges : [];
        const nodeMap = new Map();
        for (const n of nodes) {
          const nx = pad + clamp(n.x, 0, 0.9) * pw;
          const ny = pad + clamp(n.y, 0, 0.9) * ph;
          const nw = Math.max(44, clamp(n.w || 0.25, 0.1, 0.8) * pw);
          const nh = Math.max(24, clamp(n.h || 0.2, 0.08, 0.6) * ph);
          nodeMap.set(n.id, { nx, ny, nw, nh, cx: nx + nw * 0.5, cy: ny + nh * 0.5 });
        }
        parts.push(`<defs><marker id="bp-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="${pal.accent}"/></marker></defs>`);
        for (const e of edges) {
          const a = nodeMap.get(e.from);
          const b = nodeMap.get(e.to);
          if (a && b) {
            parts.push(`<line x1="${a.cx.toFixed(1)}" y1="${a.cy.toFixed(1)}" x2="${b.cx.toFixed(1)}" y2="${b.cy.toFixed(1)}" stroke="${pal.accent}" stroke-width="1.6" marker-end="url(#bp-arr)"/>`);
          }
        }
        for (const n of nodes) {
          const g = nodeMap.get(n.id);
          if (n.shape === "diamond") {
            const pts = `${g.cx},${g.ny} ${g.nx + g.nw},${g.cy} ${g.cx},${g.ny + g.nh} ${g.nx},${g.cy}`;
            parts.push(`<polygon points="${pts}" fill="${pal.surface}" stroke="${pal.accent}" stroke-width="1.6"/>`);
          } else if (n.shape === "oval") {
            parts.push(`<ellipse cx="${g.cx.toFixed(1)}" cy="${g.cy.toFixed(1)}" rx="${(g.nw * 0.5).toFixed(1)}" ry="${(g.nh * 0.5).toFixed(1)}" fill="${pal.surface}" stroke="${pal.accent}" stroke-width="1.6"/>`);
          } else {
            parts.push(`<rect x="${g.nx.toFixed(1)}" y="${g.ny.toFixed(1)}" width="${g.nw.toFixed(1)}" height="${g.nh.toFixed(1)}" rx="5" fill="${pal.surface}" stroke="${pal.accent}" stroke-width="1.6"/>`);
          }
          parts.push(`<text x="${g.cx.toFixed(1)}" y="${(g.cy + 4).toFixed(1)}" text-anchor="middle" font-size="12" fill="${pal.ink}">${escXml(n.label || "")}</text>`);
        }
      } else if (block.kind === "drawing") {
        const shapes = (block.data && Array.isArray(block.data.shapes)) ? block.data.shapes : [];
        for (const s of shapes) {
          if (s.type === "line") {
            const x1 = pad + clamp(s.x1, 0, 1) * pw;
            const y1 = pad + clamp(s.y1, 0, 1) * ph;
            const x2 = pad + clamp(s.x2, 0, 1) * pw;
            const y2 = pad + clamp(s.y2, 0, 1) * ph;
            parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${pal.ink}" stroke-width="1.8" stroke-linecap="round"/>`);
          }
        }
      } else {
        parts.push(`<rect x="${pad}" y="${pad}" width="${pw}" height="${ph}" fill="${pal.surface}" stroke="${pal.line}" stroke-dasharray="4 3"/>`);
      }

      parts.push(`</svg>`);
      return parts.join("");
    }

    function toSVG(docOrBlock, opts) {
      if (!docOrBlock || typeof docOrBlock !== "object") return `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>`;
      if (docOrBlock.type === "graphic") {
        return graphicToSVG(docOrBlock, (opts && opts.theme) || "light");
      }
      const doc = sanitizeDoc(docOrBlock);
      const theme = (opts && opts.theme) || doc.theme;
      const pal = paletteFor(theme);
      const W = 800;
      let y = 32;
      const body = [];

      for (const b of doc.blocks) {
        if (b.type === "heading") {
          const fs = b.level === 1 ? 22 : b.level === 2 ? 18 : 15;
          body.push(`<text x="28" y="${y}" font-size="${fs}" font-weight="700" fill="${pal.ink}">${escXml(b.text)}</text>`);
          y += fs + 14;
        } else if (b.type === "paragraph") {
          for (const line of String(b.text || "").split("\n")) {
            body.push(`<text x="28" y="${y}" font-size="14" fill="${pal.ink}">${escXml(line)}</text>`);
            y += 20;
          }
          y += 8;
        } else if (b.type === "list") {
          for (let i = 0; i < b.items.length; i++) {
            const it = b.items[i];
            const px = 36 + (it.indent || 0) * 18;
            const pref = b.ordered ? `${i + 1}. ` : "• ";
            body.push(`<text x="${px}" y="${y}" font-size="14" fill="${pal.ink}">${escXml(pref + it.text)}</text>`);
            y += 20;
          }
          y += 8;
        } else if (b.type === "math") {
          body.push(`<rect x="28" y="${y - 16}" width="${W - 56}" height="32" rx="4" fill="${pal.surface}" stroke="${pal.line}"/>`);
          body.push(`<text x="${W * 0.5}" y="${y + 4}" text-anchor="middle" font-family="Consolas, monospace" font-size="14" fill="${pal.ink}">${escXml(b.tex || b.text)}</text>`);
          y += 38;
        } else if (b.type === "table") {
          const rows = b.rows || [];
          const cols = Math.max(1, ...rows.map((r) => r.length));
          const cw = (W - 56) / cols;
          const rh = 26;
          for (let r = 0; r < rows.length; r++) {
            for (let c = 0; c < cols; c++) {
              const cx = 28 + c * cw;
              const cy = y + r * rh;
              body.push(`<rect x="${cx.toFixed(1)}" y="${cy}" width="${cw.toFixed(1)}" height="${rh}" fill="${r === 0 ? pal.surface : pal.bg}" stroke="${pal.line}"/>`);
              body.push(`<text x="${(cx + 8).toFixed(1)}" y="${cy + 17}" font-size="13" fill="${pal.ink}">${escXml(rows[r][c] || "")}</text>`);
            }
          }
          y += rows.length * rh + 16;
        } else if (b.type === "graphic") {
          const gw = Math.min(W - 56, Math.max(220, Math.round((b.box && b.box.w) || 360)));
          const gh = Math.max(130, Math.round((b.box && b.box.h) || 180));
          const inner = graphicToSVG({ ...b, box: { x: 0, y: 0, w: gw, h: gh } }, theme);
          body.push(`<g transform="translate(28,${y})">${inner}</g>`);
          y += gh + 16;
        }
      }

      if (doc.footer.length) {
        body.push(`<line x1="28" y1="${y}" x2="${W - 28}" y2="${y}" stroke="${pal.line}"/>`);
        y += 18;
        body.push(`<text x="28" y="${y}" font-size="11" fill="${pal.dim}">${escXml(doc.footer.map((f) => f.text).join("  |  "))}</text>`);
        y += 20;
      }

      const H = Math.max(120, y + 16);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${pal.bg}"/>${body.join("")}</svg>`;
    }

    function draw(ctx, docOrBlock, opts) {
      if (!ctx || !docOrBlock || typeof docOrBlock !== "object") return;
      const theme = (opts && opts.theme) || docOrBlock.theme || "light";
      const pal = paletteFor(theme);

      if (docOrBlock.type === "graphic") {
        drawGraphic(ctx, docOrBlock, 0, 0, (opts && opts.width) || 320, (opts && opts.height) || 200, pal);
        return;
      }

      const doc = sanitizeDoc(docOrBlock);
      const W = (opts && opts.width) || (ctx.canvas && ctx.canvas.width) || 800;
      const H = (opts && opts.height) || (ctx.canvas && ctx.canvas.height) || 600;
      ctx.save();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);
      let y = 32;

      for (const b of doc.blocks) {
        if (b.type === "heading") {
          const fs = b.level === 1 ? 22 : b.level === 2 ? 18 : 15;
          ctx.fillStyle = pal.ink;
          ctx.font = `700 ${fs}px "Segoe UI", sans-serif`;
          ctx.fillText(b.text || "", 24, y);
          y += fs + 12;
        } else if (b.type === "paragraph") {
          ctx.fillStyle = pal.ink;
          ctx.font = `400 14px "Segoe UI", sans-serif`;
          for (const ln of String(b.text || "").split("\n")) {
            ctx.fillText(ln, 24, y);
            y += 20;
          }
          y += 8;
        } else if (b.type === "list") {
          ctx.fillStyle = pal.ink;
          ctx.font = `400 14px "Segoe UI", sans-serif`;
          b.items.forEach((it, i) => {
            const pref = b.ordered ? `${i + 1}. ` : "• ";
            ctx.fillText(pref + it.text, 34 + (it.indent || 0) * 16, y);
            y += 20;
          });
          y += 8;
        } else if (b.type === "math") {
          ctx.fillStyle = pal.surface;
          ctx.strokeStyle = pal.line;
          ctx.fillRect(24, y - 16, W - 48, 30);
          ctx.strokeRect(24, y - 16, W - 48, 30);
          ctx.fillStyle = pal.ink;
          ctx.font = `400 14px Consolas, monospace`;
          ctx.fillText(b.tex || b.text || "", 36, y + 4);
          y += 34;
        } else if (b.type === "table") {
          const rows = b.rows || [];
          const cols = Math.max(1, ...rows.map((r) => r.length));
          const cw = (W - 48) / cols;
          const rh = 24;
          ctx.font = `400 13px "Segoe UI", sans-serif`;
          for (let r = 0; r < rows.length; r++) {
            for (let c = 0; c < cols; c++) {
              const cx = 24 + c * cw;
              const cy = y + r * rh;
              ctx.fillStyle = r === 0 ? pal.surface : pal.bg;
              ctx.fillRect(cx, cy, cw, rh);
              ctx.strokeStyle = pal.line;
              ctx.strokeRect(cx, cy, cw, rh);
              ctx.fillStyle = pal.ink;
              ctx.fillText(rows[r][c] || "", cx + 6, cy + 16);
            }
          }
          y += rows.length * rh + 14;
        } else if (b.type === "graphic") {
          const gw = Math.min(W - 48, 360);
          const gh = 180;
          drawGraphic(ctx, b, 24, y, gw, gh, pal);
          y += gh + 16;
        }
      }

      if (doc.footer.length) {
        ctx.strokeStyle = pal.line;
        ctx.beginPath();
        ctx.moveTo(24, y);
        ctx.lineTo(W - 24, y);
        ctx.stroke();
        ctx.fillStyle = pal.dim;
        ctx.font = `400 11px "Segoe UI", sans-serif`;
        ctx.fillText(doc.footer.map((f) => f.text).join("  |  "), 24, y + 16);
      }
      ctx.restore();
    }

    function drawGraphic(ctx, block, ox, oy, w, h, pal) {
      const pad = 22;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = pal.line;
      ctx.strokeRect(0, 0, w, h);

      if (block.kind === "bar_chart") {
        const bars = (block.data && Array.isArray(block.data.bars)) ? block.data.bars : [];
        const maxVal = Math.max(1, ...bars.map((b) => Number(b.value) || 0));
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pad, pad);
        ctx.lineTo(pad, h - pad);
        ctx.lineTo(w - pad, h - pad);
        ctx.stroke();
        const slot = pw / Math.max(1, bars.length);
        bars.forEach((b, i) => {
          const bw = Math.max(8, slot * 0.6);
          const bx = pad + i * slot + (slot - bw) * 0.5;
          const bh = Math.max(2, ((Number(b.value) || 0) / maxVal) * (ph - 10));
          ctx.fillStyle = pal.accent;
          ctx.fillRect(bx, h - pad - bh, bw, bh);
        });
      } else if (block.kind === "line_chart") {
        const series = (block.data && Array.isArray(block.data.series)) ? block.data.series : [];
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pad, pad);
        ctx.lineTo(pad, h - pad);
        ctx.lineTo(w - pad, h - pad);
        ctx.stroke();
        for (const s of series) {
          const pts = s.points || [];
          if (pts.length >= 2) {
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 2;
            ctx.beginPath();
            pts.forEach((p, i) => {
              const px = pad + clamp(p[0], 0, 1) * pw;
              const py = h - pad - clamp(p[1], 0, 1) * ph;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.stroke();
          }
        }
      } else if (block.kind === "flowchart") {
        const nodes = (block.data && Array.isArray(block.data.nodes)) ? block.data.nodes : [];
        const edges = (block.data && Array.isArray(block.data.edges)) ? block.data.edges : [];
        const map = new Map();
        for (const n of nodes) {
          const nx = pad + clamp(n.x, 0, 0.9) * pw;
          const ny = pad + clamp(n.y, 0, 0.9) * ph;
          const nw = Math.max(40, clamp(n.w || 0.25, 0.1, 0.8) * pw);
          const nh = Math.max(22, clamp(n.h || 0.2, 0.08, 0.6) * ph);
          map.set(n.id, { nx, ny, nw, nh, cx: nx + nw * 0.5, cy: ny + nh * 0.5 });
        }
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.5;
        for (const e of edges) {
          const a = map.get(e.from), b = map.get(e.to);
          if (a && b) {
            ctx.beginPath();
            ctx.moveTo(a.cx, a.cy);
            ctx.lineTo(b.cx, b.cy);
            ctx.stroke();
          }
        }
        ctx.font = `400 11px "Segoe UI", sans-serif`;
        for (const n of nodes) {
          const g = map.get(n.id);
          ctx.fillStyle = pal.surface;
          ctx.strokeStyle = pal.accent;
          ctx.fillRect(g.nx, g.ny, g.nw, g.nh);
          ctx.strokeRect(g.nx, g.ny, g.nw, g.nh);
          ctx.fillStyle = pal.ink;
          ctx.fillText(n.label || "", g.nx + 6, g.cy + 4);
        }
      } else if (block.kind === "drawing") {
        const shapes = (block.data && Array.isArray(block.data.shapes)) ? block.data.shapes : [];
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.6;
        for (const s of shapes) {
          if (s.type === "line") {
            ctx.beginPath();
            ctx.moveTo(pad + clamp(s.x1, 0, 1) * pw, pad + clamp(s.y1, 0, 1) * ph);
            ctx.lineTo(pad + clamp(s.x2, 0, 1) * pw, pad + clamp(s.y2, 0, 1) * ph);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    /* -----------------------------------------------------------------------
     * I. Undo Stack & End-to-End Pipeline
     * ----------------------------------------------------------------------- */
    function createUndoStack(initial, limit) {
      const maxLen = limit || 60;
      const past = [];
      const future = [];
      let current = JSON.parse(JSON.stringify(initial));

      return {
        get: () => current,
        push(nextState) {
          past.push(JSON.parse(JSON.stringify(current)));
          if (past.length > maxLen) past.shift();
          current = JSON.parse(JSON.stringify(nextState));
          future.length = 0;
          return current;
        },
        undo() {
          if (!past.length) return null;
          future.push(JSON.parse(JSON.stringify(current)));
          current = past.pop();
          return current;
        },
        redo() {
          if (!future.length) return null;
          past.push(JSON.parse(JSON.stringify(current)));
          current = future.pop();
          return current;
        },
        canUndo: () => past.length > 0,
        canRedo: () => future.length > 0
      };
    }

    async function process(images, opts) {
      const o = opts || {};
      const list = Array.isArray(images) ? images : [images];
      if (!list.length || !list[0]) return null;

      // 1. Detect & warp each photo
      const warpedFrames = [];
      let detectedSurface = o.surface || "auto";
      let firstCorners = null;

      for (let i = 0; i < list.length; i++) {
        const src = list[i];
        let pts = o.cornersList && o.cornersList[i] ? o.cornersList[i] : (i === 0 && o.corners ? o.corners : null);
        if (!pts) {
          const det = detectBoard(src);
          if (det) {
            pts = det.corners;
            if (i === 0 && detectedSurface === "auto") detectedSurface = det.surface;
          } else {
            pts = [[0, 0], [src.width, 0], [src.width, src.height], [0, src.height]];
          }
        }
        if (i === 0) firstCorners = pts;
        const outW = i > 0 && o.multiMode === "burst" ? warpedFrames[0].width : 0;
        const outH = i > 0 && o.multiMode === "burst" ? warpedFrames[0].height : 0;
        warpedFrames.push(warp(src, pts, outW, outH));
      }

      // 2. Multi-photo merge or stitch
      const multi = processMulti(warpedFrames, { mode: o.multiMode || "auto" });
      const warpedImg = multi.image;

      // 3. Enhance (stripe removal, glare suppression, shadow removal, chalk/marker boost)
      const enh = enhance(warpedImg, {
        surface: detectedSurface,
        theme: o.theme || "light"
      });
      const cleanImg = enh.image;

      // 4. External OCR via see(img)
      let ocrTokens = [];
      if (typeof o.see === "function") {
        const res = await o.see(cleanImg);
        if (Array.isArray(res)) ocrTokens = res;
      }

      // 5. Layout analysis + diagram vectorization
      const layout = analyzeLayout(cleanImg, ocrTokens, o);
      const unrecoverable = [...(multi.unrecoverable || []), ...(enh.glareRegions || [])];

      const doc = sanitizeDoc({
        v: 1,
        width: cleanImg.width,
        height: cleanImg.height,
        surface: enh.surface,
        theme: enh.theme,
        mode: multi.mode,
        corners: firstCorners,
        columnCount: layout.columnCount,
        lowConfThreshold: o.lowConfThreshold || LOW_CONF_DEFAULT,
        unrecoverable,
        blocks: layout.blocks,
        footer: layout.footer
      });

      return {
        doc,
        warpedImage: warpedImg,
        cleanImage: cleanImg,
        stripeRemoved: enh.stripeRemoved
      };
    }

    return {
      parseMath,
      toTeX,
      classifySurface,
      detectBoard,
      corners,
      warp,
      computeOutputSize,
      computeHomography,
      warpRows,
      isConvexQuad,
      orderCorners,
      removeStripes,
      detectGlare,
      estimateBoardBg,
      enhance,
      estimateShift,
      mergeBurst,
      stitchBoards,
      processMulti,
      analyzeLayout,
      extractGraphics,
      sanitizeDoc,
      serialize,
      deserialize,
      toSVG,
      draw,
      createUndoStack,
      process
    };
  }

  const core = createCore();

  /* =========================================================================
   * UI (Browser / WebView2 — uses AlphaBook host helpers)
   * ========================================================================= */
  function defaultHelpers(opts) {
    const o = opts || {};
    const T = typeof o.T === "function" ? o.T : (zh, en) => zh || en;

    function h(tag, attrs, ...children) {
      const el = document.createElement(tag);
      if (attrs && typeof attrs === "object") {
        for (const [k, v] of Object.entries(attrs)) {
          if (v == null || v === false) continue;
          if (k === "class") el.className = v;
          else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
          else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
          else el.setAttribute(k, v === true ? "" : String(v));
        }
      }
      for (const ch of children.flat()) {
        if (ch == null || ch === false) continue;
        if (typeof ch === "string" || typeof ch === "number") el.appendChild(document.createTextNode(String(ch)));
        else el.appendChild(ch);
      }
      return el;
    }

    const ICON_PATHS = {
      detect: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4",
      whole: "M4 4h16v16H4z",
      rotate: "M17 7a7 7 0 1 0 2 5M17 3v4h-4",
      theme: "M12 3a9 9 0 1 0 0 18V3z",
      surface: "M3 5h18v12H3zM8 21h8M12 17v4",
      multi: "M4 6h12v10H4zM8 10h12v10H8z",
      undo: "M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 0 10h-2",
      redo: "M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2",
      view: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
      image: "M4 5h16v14H4zM4 15l4-4 3 3 4-5 5 6",
      vector: "M5 5h4v4H5zM15 15h4v4h-4zM9 7h6v6M7 9v6h8",
      edit: "M4 20h4l11-11-4-4L4 16v4z",
      trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
      check: "M5 13l4 4L19 7",
      close: "M6 6l12 12M18 6L6 18",
      export: "M12 3v12M8 11l4 4 4-4M4 17v3h16v-3",
      add: "M12 5v14M5 12h14"
    };

    function icon(name) {
      if (typeof o.icon === "function") return o.icon(name);
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.8");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", ICON_PATHS[name] || ICON_PATHS.whole);
      svg.appendChild(p);
      return svg;
    }

    function btn(ic, label, fn, extra) {
      if (typeof o.btn === "function") return o.btn(ic, label, fn, extra);
      const b = h("button", {
        type: "button",
        class: "bp-btn" + (extra && extra.class ? " " + extra.class : ""),
        id: extra && extra.id ? extra.id : undefined,
        title: label,
        "aria-label": label
      });
      if (ic) b.appendChild(icon(ic));
      if (extra && extra.text) b.appendChild(document.createTextNode(extra.text));
      if (typeof fn === "function") b.addEventListener("click", fn);
      return b;
    }

    let openPop = null;
    function shut() {
      if (typeof o.shut === "function") o.shut();
      if (openPop && openPop.parentNode) openPop.parentNode.removeChild(openPop);
      openPop = null;
    }

    function row(ic, text, fn) {
      if (typeof o.row === "function") return o.row(ic, text, fn);
      const r = h("button", { type: "button", class: "bp-btn", style: { width: "100%", justifyContent: "flex-start" } });
      if (ic) r.appendChild(icon(ic));
      r.appendChild(document.createTextNode(text));
      r.addEventListener("click", () => { shut(); if (typeof fn === "function") fn(); });
      return r;
    }

    function menu(anchor, ...items) {
      if (typeof o.menu === "function") return o.menu(anchor, ...items);
      shut();
      const rect = anchor.getBoundingClientRect();
      const pop = h("div", {
        class: "bp-crop-pop",
        style: { width: "180px", left: Math.max(8, rect.left) + "px", top: (rect.bottom + 6) + "px", gap: "2px", padding: "6px" }
      }, ...items);
      document.body.appendChild(pop);
      openPop = pop;
      return pop;
    }

    function say(text) {
      if (typeof o.say === "function") o.say(text);
    }

    const formula = o.formula && typeof o.formula.svg === "function"
      ? o.formula
      : {
          svg(tex) {
            return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="28" viewBox="0 0 240 28"><text x="120" y="19" text-anchor="middle" font-family="Consolas, monospace" font-size="14" fill="currentColor">${core.toTeX(tex) || tex}</text></svg>`;
          }
        };

    return {
      T,
      h: typeof o.h === "function" ? o.h : h,
      icon,
      btn,
      menu,
      row,
      shut,
      say,
      formula
    };
  }

  function rotateImageCW(img, steps) {
    const k = ((steps % 4) + 4) % 4;
    if (k === 0) return img;
    const W = img.width, H = img.height, src = img.data;
    const outW = k === 2 ? W : H;
    const outH = k === 2 ? H : W;
    const dst = new Uint8ClampedArray(outW * outH * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let nx, ny;
        if (k === 1) { nx = H - 1 - y; ny = x; }
        else if (k === 2) { nx = W - 1 - x; ny = H - 1 - y; }
        else { nx = y; ny = W - 1 - x; }
        const si = (y * W + x) * 4;
        const di = (ny * outW + nx) * 4;
        dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = 255;
      }
    }
    return { width: outW, height: outH, data: dst };
  }

  async function decodeInputImage(item) {
    if (item && item.width && item.height && item.data) return item;
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(item);
      try {
        const longSide = Math.max(bmp.width, bmp.height);
        const scale = longSide > 1600 ? 1600 / longSide : 1;
        const w = Math.max(1, Math.round(bmp.width * scale));
        const h = Math.max(1, Math.round(bmp.height * scale));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0, w, h);
        const id = ctx.getImageData(0, 0, w, h);
        cv.width = 0; cv.height = 0;
        return { width: w, height: h, data: id.data };
      } finally {
        if (typeof bmp.close === "function") bmp.close();
      }
    }
    throw new Error("Unsupported image input");
  }

  function mount(container, opts) {
    const o = opts || {};
    const ui = defaultHelpers(o);
    const { T, h, btn, menu, row, shut, say, formula } = ui;

    let rawImages = [];
    let activeIdx = 0;
    let cornersList = [];
    let outputTheme = o.outputTheme === "dark" ? "dark" : "light";
    let surfaceMode = "auto";
    let multiMode = "auto";
    let rightView = "notes"; // "notes" | "clean"
    let selectedBlockId = null;
    let editingBlockId = null;
    let activeWordHighlight = null;
    let cropPopover = null;
    let lastWarped = null;
    let lastClean = null;
    let dispRect = { x: 0, y: 0, w: 1, h: 1 };
    let undoStack = core.createUndoStack({ cornersList: [], doc: core.sanitizeDoc({}) }, 60);

    const root = h("div", { class: "bp-root" });
    container.innerHTML = "";
    container.appendChild(root);

    // Top bar
    const btnDetect = btn("detect", T("自動找角", "Detect corners"), () => autoDetectCurrent());
    const btnWhole = btn("whole", T("整張範圍", "Whole image"), () => setWholeCorners());
    const btnRotate = btn("rotate", T("旋轉 90 度", "Rotate 90 deg"), () => rotateCurrent());
    const btnSurface = btn("surface", T("板面類型", "Surface type"), () => openSurfaceMenu());
    const btnOutTheme = btn("theme", T("淺色／深色結果", "Light / Dark output"), () => toggleOutputTheme());
    const btnMulti = btn("multi", T("多張模式", "Multi-photo mode"), () => openMultiMenu());
    const btnUndo = btn("undo", T("復原", "Undo"), () => doUndo());
    const btnRedo = btn("redo", T("重做", "Redo"), () => doRedo());
    const btnView = btn("view", T("切換乾淨圖片／區塊", "Toggle clean image / blocks"), () => toggleRightView());
    const btnExport = btn("export", T("匯出 JSON / SVG", "Export JSON / SVG"), () => openExportMenu());
    const btnDone = btn("check", T("完成", "Done"), () => {
      if (typeof o.onDone === "function") {
        o.onDone({ doc: getDoc(), cleanImage: lastClean, svg: core.toSVG(getDoc()) });
      }
    }, { class: "bp-btn-primary" });
    const btnCancel = o.onCancel ? btn("close", T("取消", "Cancel"), () => o.onCancel()) : null;

    const leftTools = h("div", { class: "bp-bar-group" },
      btnDetect, btnWhole, btnRotate,
      h("span", { class: "bp-sep" }),
      btnSurface, btnOutTheme, btnMulti,
      h("span", { class: "bp-sep" }),
      btnUndo, btnRedo
    );
    const rightTools = h("div", { class: "bp-bar-group" },
      btnView, btnExport, btnCancel, btnDone
    );
    const topBar = h("div", { class: "bp-bar" }, leftTools, rightTools);

    // Left pane: original photo + quad handles
    const photoCanvas = h("canvas", { class: "bp-photo" });
    const svgNS = "http://www.w3.org/2000/svg";
    const overlay = document.createElementNS(svgNS, "svg");
    overlay.setAttribute("class", "bp-overlay");
    const maskPath = document.createElementNS(svgNS, "path");
    maskPath.setAttribute("class", "bp-mask");
    const quadPoly = document.createElementNS(svgNS, "polygon");
    quadPoly.setAttribute("class", "bp-quad");
    const unrecGroup = document.createElementNS(svgNS, "g");
    const highlightRect = document.createElementNS(svgNS, "rect");
    highlightRect.setAttribute("class", "bp-highlight-box");
    highlightRect.style.display = "none";
    overlay.append(maskPath, quadPoly, unrecGroup, highlightRect);

    const loupe = h("canvas", { class: "bp-loupe", width: "112", height: "112" });
    const handleNames = [
      T("左上角", "Top-left"),
      T("右上角", "Top-right"),
      T("右下角", "Bottom-right"),
      T("左下角", "Bottom-left")
    ];
    const handles = handleNames.map((lbl) => {
      const b = h("button", { type: "button", class: "bp-handle", "aria-label": lbl });
      b.appendChild(h("span", { class: "bp-handle-dot" }));
      return b;
    });

    const stage = h("div", { class: "bp-stage" }, photoCanvas, overlay, ...handles, loupe);
    const thumbStrip = h("div", { class: "bp-strip" });
    const leftPane = h("div", { class: "bp-pane bp-pane-left" },
      h("div", { class: "bp-pane-head" }, h("span", { class: "bp-pane-title" }, T("原圖", "Original"))),
      stage,
      thumbStrip
    );

    // Right pane: clean image & editable structured blocks
    const rightTitle = h("span", { class: "bp-pane-title" }, T("結果", "Result"));
    const resultScroll = h("div", { class: "bp-result-scroll" });
    const rightPane = h("div", { class: "bp-pane bp-pane-right" },
      h("div", { class: "bp-pane-head" }, rightTitle),
      resultScroll
    );

    const mainSplit = h("div", { class: "bp-main" }, leftPane, rightPane);
    const statusLeft = h("span", {});
    const statusRight = h("span", {});
    const statusBar = h("div", { class: "bp-status" }, statusLeft, statusRight);

    root.append(topBar, mainSplit, statusBar);

    function getDoc() {
      return undoStack.get().doc;
    }

    function updateUndoButtons() {
      btnUndo.disabled = !undoStack.canUndo();
      btnRedo.disabled = !undoStack.canRedo();
    }

    function commitState(nextDoc, nextCorners) {
      undoStack.push({
        cornersList: nextCorners || cornersList.map((q) => q.map((p) => [p[0], p[1]])),
        doc: nextDoc || getDoc()
      });
      updateUndoButtons();
    }

    function closeCropPopover() {
      if (cropPopover && cropPopover.parentNode) cropPopover.parentNode.removeChild(cropPopover);
      cropPopover = null;
      activeWordHighlight = null;
      highlightRect.style.display = "none";
    }

    function layoutPhoto() {
      const img = rawImages[activeIdx];
      if (!img) return;
      const cw = stage.clientWidth - 32;
      const ch = stage.clientHeight - 32;
      if (cw <= 0 || ch <= 0) return;
      const s = Math.min(cw / img.width, ch / img.height);
      const dw = Math.max(1, Math.round(img.width * s));
      const dh = Math.max(1, Math.round(img.height * s));
      const dx = Math.round((stage.clientWidth - dw) * 0.5);
      const dy = Math.round((stage.clientHeight - dh) * 0.5);
      dispRect = { x: dx, y: dy, w: dw, h: dh };
      photoCanvas.style.width = dw + "px";
      photoCanvas.style.height = dh + "px";
      overlay.style.left = dx + "px";
      overlay.style.top = dy + "px";
      overlay.setAttribute("width", String(dw));
      overlay.setAttribute("height", String(dh));
      overlay.setAttribute("viewBox", `0 0 ${dw} ${dh}`);
      updateOverlay();
    }

    function updateOverlay() {
      const img = rawImages[activeIdx];
      const pts = cornersList[activeIdx];
      if (!img || !pts) return;
      const sx = dispRect.w / img.width;
      const sy = dispRect.h / img.height;
      const q = pts.map((p) => [p[0] * sx, p[1] * sy]);
      quadPoly.setAttribute("points", q.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "));
      maskPath.setAttribute(
        "d",
        `M0,0 H${dispRect.w} V${dispRect.h} H0 Z ` +
        `M${q[0][0].toFixed(1)},${q[0][1].toFixed(1)} ` +
        `L${q[1][0].toFixed(1)},${q[1][1].toFixed(1)} ` +
        `L${q[2][0].toFixed(1)},${q[2][1].toFixed(1)} ` +
        `L${q[3][0].toFixed(1)},${q[3][1].toFixed(1)} Z`
      );
      for (let i = 0; i < 4; i++) {
        handles[i].style.left = (dispRect.x + q[i][0]) + "px";
        handles[i].style.top = (dispRect.y + q[i][1]) + "px";
      }
      // Show active word highlight mapped from clean image back to source quad
      if (activeWordHighlight && lastClean) {
        const Hmat = core.computeHomography(pts, lastClean.width, lastClean.height);
        const mapPt = (x, y) => {
          const den = Hmat[6] * x + Hmat[7] * y + 1;
          return [
            ((Hmat[0] * x + Hmat[1] * y + Hmat[2]) / den) * sx,
            ((Hmat[3] * x + Hmat[4] * y + Hmat[5]) / den) * sy
          ];
        };
        const b = activeWordHighlight;
        const p0 = mapPt(b.x, b.y);
        const p2 = mapPt(b.x + b.w, b.y + b.h);
        highlightRect.setAttribute("x", String(Math.min(p0[0], p2[0]) - 3));
        highlightRect.setAttribute("y", String(Math.min(p0[1], p2[1]) - 3));
        highlightRect.setAttribute("width", String(Math.max(8, Math.abs(p2[0] - p0[0]) + 6)));
        highlightRect.setAttribute("height", String(Math.max(8, Math.abs(p2[1] - p0[1]) + 6)));
        highlightRect.style.display = "";
      }
    }

    function drawLoupe(idx) {
      const img = rawImages[activeIdx];
      const pts = cornersList[activeIdx];
      if (!img || !pts) return;
      const p = pts[idx];
      const spx = dispRect.x + (p[0] / img.width) * dispRect.w;
      const spy = dispRect.y + (p[1] / img.height) * dispRect.h;
      const size = 112;
      let lx = spx - size * 0.5;
      let ly = spy - size - 28;
      if (ly < 8) ly = spy + 28;
      lx = clamp(lx, 8, Math.max(8, stage.clientWidth - size - 8));
      ly = clamp(ly, 8, Math.max(8, stage.clientHeight - size - 8));
      loupe.style.left = lx + "px";
      loupe.style.top = ly + "px";
      loupe.style.display = "block";
      const ctx = loupe.getContext("2d");
      ctx.clearRect(0, 0, size, size);
      const span = (size / 2.5) * (img.width / Math.max(1, dispRect.w));
      ctx.drawImage(photoCanvas, p[0] - span * 0.5, p[1] - span * 0.5, span, span, 0, 0, size, size);
      ctx.strokeStyle = getComputedStyle(root).getPropertyValue("--accent").trim() || "#4c5e70";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(size * 0.5 - 10, size * 0.5);
      ctx.lineTo(size * 0.5 + 10, size * 0.5);
      ctx.moveTo(size * 0.5, size * 0.5 - 10);
      ctx.lineTo(size * 0.5, size * 0.5 + 10);
      ctx.stroke();
    }

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

    function renderActivePhoto() {
      const img = rawImages[activeIdx];
      if (!img) return;
      photoCanvas.width = img.width;
      photoCanvas.height = img.height;
      photoCanvas.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
      layoutPhoto();
    }

    function renderThumbnails() {
      thumbStrip.innerHTML = "";
      if (rawImages.length <= 1) return;
      rawImages.forEach((im, idx) => {
        const cv = h("canvas", { width: "56", height: "40" });
        const tmp = document.createElement("canvas");
        tmp.width = im.width; tmp.height = im.height;
        tmp.getContext("2d").putImageData(new ImageData(im.data, im.width, im.height), 0, 0);
        cv.getContext("2d").drawImage(tmp, 0, 0, 56, 40);
        const tb = h("button", {
          type: "button",
          class: "bp-thumb" + (idx === activeIdx ? " bp-thumb-active" : ""),
          "aria-label": T(`照片 ${idx + 1}`, `Photo ${idx + 1}`)
        }, cv);
        tb.addEventListener("click", () => {
          activeIdx = idx;
          renderActivePhoto();
          renderThumbnails();
        });
        thumbStrip.appendChild(tb);
      });
    }

    // Bind corner drag + keyboard nudging
    for (let i = 0; i < 4; i++) {
      const handle = handles[i];
      let dragging = false;
      let ptrId = null;

      handle.addEventListener("pointerdown", (e) => {
        if (!rawImages[activeIdx]) return;
        e.preventDefault();
        dragging = true;
        ptrId = e.pointerId;
        handle.focus();
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
        drawLoupe(i);
      });

      handle.addEventListener("pointermove", (e) => {
        if (!dragging || e.pointerId !== ptrId) return;
        const img = rawImages[activeIdx];
        if (!img) return;
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const nx = clamp(((e.clientX - rect.left - dispRect.x) / Math.max(1, dispRect.w)) * img.width, 0, img.width);
        const ny = clamp(((e.clientY - rect.top - dispRect.y) / Math.max(1, dispRect.h)) * img.height, 0, img.height);
        const cand = cornersList[activeIdx].map((p, idx) => (idx === i ? [nx, ny] : p));
        if (core.isConvexQuad(cand, img.width * img.height * 0.002)) {
          cornersList[activeIdx] = cand;
          updateOverlay();
          drawLoupe(i);
        }
      });

      const endDrag = (e) => {
        if (!dragging || e.pointerId !== ptrId) return;
        dragging = false;
        ptrId = null;
        loupe.style.display = "none";
        try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
        reprocess(true);
      };
      handle.addEventListener("pointerup", endDrag);
      handle.addEventListener("pointercancel", endDrag);

      handle.addEventListener("keydown", (e) => {
        const img = rawImages[activeIdx];
        if (!img) return;
        const step = e.shiftKey ? Math.max(10, Math.round(img.width * 0.025)) : Math.max(2, Math.round(img.width * 0.005));
        let dx = 0, dy = 0;
        if (e.key === "ArrowLeft") dx = -step;
        else if (e.key === "ArrowRight") dx = step;
        else if (e.key === "ArrowUp") dy = -step;
        else if (e.key === "ArrowDown") dy = step;
        else return;
        e.preventDefault();
        const cand = cornersList[activeIdx].map((p, idx) =>
          idx === i ? [clamp(p[0] + dx, 0, img.width), clamp(p[1] + dy, 0, img.height)] : p
        );
        if (core.isConvexQuad(cand, img.width * img.height * 0.002)) {
          cornersList[activeIdx] = cand;
          updateOverlay();
          reprocess(true);
        }
      });
    }

    function openWordCropPopover(anchorEl, blockId, wordObj) {
      closeCropPopover();
      if (!lastWarped) return;
      activeWordHighlight = wordObj.box;
      updateOverlay();

      const cropCanvas = h("canvas", { class: "bp-crop-canvas", width: "260", height: "96" });
      const pad = Math.max(10, Math.round(wordObj.box.h * 0.5));
      const sx = clamp(Math.floor(wordObj.box.x - pad), 0, lastWarped.width - 1);
      const sy = clamp(Math.floor(wordObj.box.y - pad), 0, lastWarped.height - 1);
      const sw = clamp(Math.ceil(wordObj.box.w + pad * 2), 1, lastWarped.width - sx);
      const sh = clamp(Math.ceil(wordObj.box.h + pad * 2), 1, lastWarped.height - sy);

      const srcCv = document.createElement("canvas");
      srcCv.width = lastWarped.width;
      srcCv.height = lastWarped.height;
      srcCv.getContext("2d").putImageData(new ImageData(lastWarped.data, lastWarped.width, lastWarped.height), 0, 0);
      const cctx = cropCanvas.getContext("2d");
      cctx.fillStyle = getComputedStyle(root).getPropertyValue("--bg").trim() || "#f4f6f8";
      cctx.fillRect(0, 0, 260, 96);
      const scale = Math.min(252 / sw, 88 / sh);
      const dw = sw * scale, dh = sh * scale;
      cctx.drawImage(srcCv, sx, sy, sw, sh, (260 - dw) * 0.5, (96 - dh) * 0.5, dw, dh);
      srcCv.width = 0; srcCv.height = 0;

      const inp = h("input", { type: "text", class: "bp-input", value: wordObj.s });
      const applyFix = () => {
        const nextDoc = JSON.parse(JSON.stringify(getDoc()));
        const blk = nextDoc.blocks.find((b) => b.id === blockId);
        if (blk && Array.isArray(blk.words)) {
          const wTarget = blk.words.find((w) => w.id === wordObj.id);
          if (wTarget) {
            const oldStr = wTarget.s;
            wTarget.s = inp.value;
            wTarget.sure = 1;
            wTarget.edited = true;
            if (typeof blk.text === "string" && oldStr) {
              blk.text = blk.text.replace(oldStr, inp.value);
            }
            if (blk.type === "math") {
              blk.tex = core.toTeX(blk.text);
            }
          }
        }
        commitState(nextDoc);
        closeCropPopover();
        renderResult();
      };

      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); applyFix(); }
        else if (e.key === "Escape") { e.preventDefault(); closeCropPopover(); }
      });

      const pct = Math.round(wordObj.sure * 100);
      const pop = h("div", { class: "bp-crop-pop" },
        cropCanvas,
        h("div", { class: "bp-crop-meta" },
          h("span", {}, T("原圖放大", "Zoomed original")),
          h("span", {}, `${pct}%`)
        ),
        inp,
        h("div", { class: "bp-editor-actions" },
          btn("close", T("取消", "Cancel"), () => closeCropPopover()),
          btn("check", T("套用", "Apply"), () => applyFix(), { class: "bp-btn-primary" })
        )
      );

      const rect = anchorEl.getBoundingClientRect();
      const left = clamp(rect.left, 8, Math.max(8, window.innerWidth - 292));
      const top = rect.bottom + 210 < window.innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - 210);
      pop.style.left = left + "px";
      pop.style.top = top + "px";
      document.body.appendChild(pop);
      cropPopover = pop;
      inp.focus();
      inp.select();
    }

    function renderWordsInline(block) {
      const doc = getDoc();
      const thresh = doc.lowConfThreshold || 0.78;
      if (!Array.isArray(block.words) || !block.words.length) {
        return [document.createTextNode(block.text || "")];
      }
      const nodes = [];
      block.words.forEach((w, idx) => {
        if (idx > 0) nodes.push(document.createTextNode(" "));
        if (w.sure < thresh && !w.edited) {
          const wb = h("button", {
            type: "button",
            class: "bp-word-low",
            title: `${Math.round(w.sure * 100)}%`
          }, w.s);
          wb.addEventListener("click", (e) => {
            e.stopPropagation();
            openWordCropPopover(wb, block.id, w);
          });
          nodes.push(wb);
        } else {
          nodes.push(document.createTextNode(w.s));
        }
      });
      return nodes;
    }

    function renderCropImage(box, sourceImg) {
      if (!sourceImg || !box || box.w <= 0 || box.h <= 0) return null;
      const sx = clamp(Math.floor(box.x), 0, sourceImg.width - 1);
      const sy = clamp(Math.floor(box.y), 0, sourceImg.height - 1);
      const sw = clamp(Math.ceil(box.w), 1, sourceImg.width - sx);
      const sh = clamp(Math.ceil(box.h), 1, sourceImg.height - sy);
      const cv = h("canvas", { class: "bp-graphic-img", width: String(sw), height: String(sh) });
      const tmp = document.createElement("canvas");
      tmp.width = sourceImg.width; tmp.height = sourceImg.height;
      tmp.getContext("2d").putImageData(new ImageData(sourceImg.data, sourceImg.width, sourceImg.height), 0, 0);
      cv.getContext("2d").drawImage(tmp, sx, sy, sw, sh, 0, 0, sw, sh);
      tmp.width = 0; tmp.height = 0;
      return cv;
    }

    function startEditBlock(blockId) {
      editingBlockId = blockId;
      selectedBlockId = blockId;
      renderResult();
    }

    function deleteBlock(blockId) {
      const nextDoc = JSON.parse(JSON.stringify(getDoc()));
      nextDoc.blocks = nextDoc.blocks.filter((b) => b.id !== blockId);
      if (selectedBlockId === blockId) selectedBlockId = null;
      if (editingBlockId === blockId) editingBlockId = null;
      commitState(nextDoc);
      renderResult();
    }

    function toggleGraphicOriginal(blockId) {
      const nextDoc = JSON.parse(JSON.stringify(getDoc()));
      const blk = nextDoc.blocks.find((b) => b.id === blockId);
      if (!blk || blk.type !== "graphic") return;
      blk.useOriginal = !blk.useOriginal;
      commitState(nextDoc);
      renderResult();
    }

    function renderBlockEditor(block) {
      let val = "";
      if (block.type === "table") {
        val = (block.rows || []).map((r) => r.join("\t")).join("\n");
      } else if (block.type === "list") {
        val = (block.items || []).map((it) => it.text).join("\n");
      } else if (block.type === "math") {
        val = block.tex || block.text || "";
      } else if (block.type === "graphic") {
        val = JSON.stringify(block.data || {}, null, 2);
      } else {
        val = block.text || "";
      }

      const ta = h("textarea", { class: "bp-textarea", rows: String(Math.min(10, Math.max(2, val.split("\n").length + 1))) });
      ta.value = val;

      const save = () => {
        const nextDoc = JSON.parse(JSON.stringify(getDoc()));
        const target = nextDoc.blocks.find((b) => b.id === block.id);
        if (target) {
          if (target.type === "table") {
            target.rows = ta.value.split("\n").filter((l) => l.trim().length > 0).map((l) => l.split("\t"));
          } else if (target.type === "list") {
            target.items = ta.value.split("\n").filter((l) => l.trim().length > 0).map((t) => ({ text: t, marker: "-", indent: 0, words: [] }));
          } else if (target.type === "math") {
            target.tex = ta.value.trim();
            target.text = ta.value.trim();
          } else if (target.type === "graphic") {
            try { target.data = JSON.parse(ta.value); } catch (_) { say(T("JSON 格式無效", "Invalid JSON")); return; }
          } else {
            target.text = ta.value;
            target.words = [];
          }
        }
        editingBlockId = null;
        commitState(nextDoc);
        renderResult();
      };

      ta.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); editingBlockId = null; renderResult(); }
        else if (e.key === "Enter" && (e.ctrlKey || (block.type === "heading" && !e.shiftKey))) {
          e.preventDefault(); save();
        }
      });

      const box = h("div", { class: "bp-editor-box" },
        ta,
        h("div", { class: "bp-editor-actions" },
          btn("close", T("取消", "Cancel"), () => { editingBlockId = null; renderResult(); }),
          btn("check", T("儲存", "Save"), () => save(), { class: "bp-btn-primary" })
        )
      );
      setTimeout(() => { ta.focus(); }, 0);
      return box;
    }

    function renderResult() {
      const doc = getDoc();
      resultScroll.innerHTML = "";
      rightTitle.textContent = rightView === "clean"
        ? T("乾淨圖片", "Clean image")
        : T("可編輯區塊", "Editable blocks");
      btnView.setAttribute("aria-pressed", rightView === "clean" ? "true" : "false");
      btnOutTheme.setAttribute("aria-pressed", outputTheme === "dark" ? "true" : "false");

      if (doc.unrecoverable && doc.unrecoverable.length > 0) {
        resultScroll.appendChild(h("div", { class: "bp-unrec-notice" },
          T(`標記 ${doc.unrecoverable.length} 處無法還原區域`, `${doc.unrecoverable.length} unrecoverable area(s) marked`)
        ));
      }

      if (rightView === "clean" && lastClean) {
        const cv = h("canvas", { class: "bp-clean-canvas", width: String(lastClean.width), height: String(lastClean.height) });
        const ctx = cv.getContext("2d");
        ctx.putImageData(new ImageData(lastClean.data, lastClean.width, lastClean.height), 0, 0);
        // Mark unrecoverable areas clearly without hallucinating
        if (doc.unrecoverable && doc.unrecoverable.length) {
          ctx.save();
          ctx.strokeStyle = "#4c5e70";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          for (const u of doc.unrecoverable) {
            ctx.strokeRect(u.x, u.y, u.w, u.h);
          }
          ctx.restore();
        }
        resultScroll.appendChild(h("div", { class: "bp-clean-wrap" }, cv));
        return;
      }

      const listEl = h("div", { class: "bp-blocks" });
      for (const b of doc.blocks) {
        const isSel = selectedBlockId === b.id;
        const isEdit = editingBlockId === b.id;
        const blkEl = h("div", {
          class: "bp-block" + (isSel ? " bp-selected" : ""),
          tabindex: "0",
          "data-block-id": b.id
        });

        blkEl.addEventListener("click", () => {
          selectedBlockId = b.id;
          for (const el of listEl.querySelectorAll(".bp-block")) {
            el.classList.toggle("bp-selected", el.getAttribute("data-block-id") === b.id);
          }
        });
        blkEl.addEventListener("dblclick", (e) => {
          e.stopPropagation();
          startEditBlock(b.id);
        });
        blkEl.addEventListener("keydown", (e) => {
          if (editingBlockId) return;
          if (e.key === "Enter") { e.preventDefault(); startEditBlock(b.id); }
          else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); deleteBlock(b.id); }
          else if (e.key === "ArrowDown") {
            e.preventDefault();
            const next = blkEl.nextElementSibling;
            if (next) { next.focus(); selectedBlockId = next.getAttribute("data-block-id"); }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            const prev = blkEl.previousElementSibling;
            if (prev) { prev.focus(); selectedBlockId = prev.getAttribute("data-block-id"); }
          }
        });

        // Floating block actions
        const tools = h("div", { class: "bp-block-tools" });
        if (b.type === "graphic") {
          tools.appendChild(btn(
            b.useOriginal ? "vector" : "image",
            b.useOriginal ? T("使用向量圖形", "Use vector graphic") : T("換回原圖", "Revert to original image"),
            (e) => { e.stopPropagation(); toggleGraphicOriginal(b.id); }
          ));
        }
        tools.appendChild(btn("edit", T("編輯", "Edit"), (e) => { e.stopPropagation(); startEditBlock(b.id); }));
        tools.appendChild(btn("trash", T("刪除", "Delete"), (e) => { e.stopPropagation(); deleteBlock(b.id); }));
        blkEl.appendChild(tools);

        if (isEdit) {
          blkEl.appendChild(renderBlockEditor(b));
        } else if (b.type === "heading") {
          const tag = b.level === 1 ? "h1" : b.level === 2 ? "h2" : "h3";
          const hd = h(tag, { class: "bp-" + tag }, ...renderWordsInline(b));
          blkEl.appendChild(hd);
        } else if (b.type === "paragraph") {
          blkEl.appendChild(h("p", { class: "bp-para" }, ...renderWordsInline(b)));
        } else if (b.type === "list") {
          const lEl = h(b.ordered ? "ol" : "ul", { class: "bp-list" });
          for (const it of b.items) {
            const li = h("li", { style: it.indent ? { marginLeft: (it.indent * 16) + "px" } : undefined });
            if (it.words && it.words.length) {
              li.append(...renderWordsInline({ id: b.id, text: it.text, words: it.words }));
            } else {
              li.textContent = it.text;
            }
            lEl.appendChild(li);
          }
          blkEl.appendChild(lEl);
        } else if (b.type === "table") {
          const tbl = h("table", { class: "bp-table" });
          (b.rows || []).forEach((r, ri) => {
            const tr = h("tr", {});
            r.forEach((cell) => tr.appendChild(h(ri === 0 ? "th" : "td", {}, cell)));
            tbl.appendChild(tr);
          });
          blkEl.appendChild(h("div", { class: "bp-table-wrap" }, tbl));
        } else if (b.type === "math") {
          const mWrap = h("div", { class: "bp-math" });
          try {
            const svgStr = formula.svg(b.tex || b.text, b.display !== false);
            if (typeof svgStr === "string" && svgStr.trim().startsWith("<svg")) {
              const parser = new DOMParser();
              const parsed = parser.parseFromString(svgStr, "image/svg+xml");
              if (parsed.documentElement && parsed.documentElement.tagName.toLowerCase() === "svg") {
                mWrap.appendChild(document.importNode(parsed.documentElement, true));
              } else {
                mWrap.appendChild(h("span", { class: "bp-math-raw" }, b.tex || b.text));
              }
            } else {
              mWrap.appendChild(h("span", { class: "bp-math-raw" }, b.tex || b.text));
            }
          } catch (_) {
            mWrap.appendChild(h("span", { class: "bp-math-raw" }, b.tex || b.text));
          }
          blkEl.appendChild(mWrap);
        } else if (b.type === "graphic") {
          const gWrap = h("div", { class: "bp-graphic-box" });
          if (b.useOriginal || b.kind === "image") {
            const crop = renderCropImage(b.box, b.useOriginal ? lastWarped : lastClean);
            if (crop) gWrap.appendChild(crop);
          } else {
            const svgBox = h("div", { class: "bp-graphic-svg" });
            const svgStr = core.toSVG(b, { theme: outputTheme });
            const parsed = new DOMParser().parseFromString(svgStr, "image/svg+xml");
            if (parsed.documentElement && parsed.documentElement.tagName.toLowerCase() === "svg") {
              svgBox.appendChild(document.importNode(parsed.documentElement, true));
            }
            gWrap.appendChild(svgBox);
          }
          blkEl.appendChild(gWrap);
        }
        listEl.appendChild(blkEl);
      }
      resultScroll.appendChild(listEl);

      // Separated footer / metadata section
      if (doc.footer && doc.footer.length) {
        const fSec = h("div", { class: "bp-footer-sec" },
          h("div", { class: "bp-footer-title" }, T("頁尾與附註", "Footer & metadata")),
          h("div", { class: "bp-footer-list" },
            ...doc.footer.map((f) => {
              const tagLbl = f.type === "page_number"
                ? T("頁碼", "Page")
                : f.type === "school"
                  ? T("機構", "Institution")
                  : T("頁尾", "Footer");
              return h("span", { class: "bp-footer-chip" },
                h("span", { class: "bp-footer-tag" }, tagLbl),
                document.createTextNode(f.text)
              );
            })
          )
        );
        resultScroll.appendChild(fSec);
      }
    }

    async function reprocess(recordHistory) {
      if (!rawImages.length) return;
      closeCropPopover();
      statusLeft.textContent = T("處理中…", "Processing…");
      const res = await core.process(rawImages, {
        cornersList,
        surface: surfaceMode,
        theme: outputTheme,
        multiMode,
        see: o.see
      });
      if (!res) return;
      lastWarped = res.warpedImage;
      lastClean = res.cleanImage;
      if (recordHistory) {
        commitState(res.doc, cornersList);
      } else {
        undoStack = core.createUndoStack({
          cornersList: cornersList.map((q) => q.map((p) => [p[0], p[1]])),
          doc: res.doc
        }, 60);
        updateUndoButtons();
      }
      const surfNames = {
        greenboard: T("綠板", "Greenboard"),
        blackboard: T("黑板", "Blackboard"),
        whiteboard: T("白板", "Whiteboard"),
        screen: T("投影幕", "Screen"),
        paper: T("紙張", "Paper")
      };
      statusLeft.textContent = `${surfNames[res.doc.surface] || res.doc.surface} · ${res.doc.width}×${res.doc.height}`;
      statusRight.textContent = T(`${res.doc.blocks.length} 個區塊`, `${res.doc.blocks.length} block(s)`);
      renderResult();
    }

    function autoDetectCurrent() {
      const img = rawImages[activeIdx];
      if (!img) return;
      const det = core.detectBoard(img);
      cornersList[activeIdx] = det
        ? det.corners
        : [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]];
      updateOverlay();
      reprocess(true);
    }

    function setWholeCorners() {
      const img = rawImages[activeIdx];
      if (!img) return;
      cornersList[activeIdx] = [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]];
      updateOverlay();
      reprocess(true);
    }

    function rotateCurrent() {
      const img = rawImages[activeIdx];
      if (!img) return;
      const oldH = img.height;
      rawImages[activeIdx] = rotateImageCW(img, 1);
      const rot = (p) => [oldH - p[1], p[0]];
      const q = cornersList[activeIdx];
      cornersList[activeIdx] = [rot(q[3]), rot(q[0]), rot(q[1]), rot(q[2])];
      renderActivePhoto();
      renderThumbnails();
      reprocess(true);
    }

    function toggleOutputTheme() {
      outputTheme = outputTheme === "light" ? "dark" : "light";
      reprocess(true);
    }

    function toggleRightView() {
      rightView = rightView === "notes" ? "clean" : "notes";
      renderResult();
    }

    function openSurfaceMenu() {
      const items = [
        ["auto", T("自動偵測", "Auto")],
        ["greenboard", T("綠板", "Greenboard")],
        ["blackboard", T("黑板", "Blackboard")],
        ["whiteboard", T("白板", "Whiteboard")],
        ["screen", T("投影幕", "Projection screen")],
        ["paper", T("紙張", "Paper")]
      ].map(([k, lbl]) => row(k === surfaceMode ? "check" : null, lbl, () => { surfaceMode = k; reprocess(true); }));
      menu(btnSurface, ...items);
    }

    function openMultiMenu() {
      const items = [
        ["auto", T("自動判斷", "Auto")],
        ["burst", T("連拍去人影", "Burst person removal")],
        ["stitch", T("多張拼接", "Panorama stitch")]
      ].map(([k, lbl]) => row(k === multiMode ? "check" : null, lbl, () => { multiMode = k; reprocess(true); }));
      menu(btnMulti, ...items);
    }

    function openExportMenu() {
      menu(btnExport,
        row("export", T("匯出 JSON", "Export JSON"), () => {
          const blob = new Blob([core.serialize(getDoc())], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = "board-note.json"; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 500);
        }),
        row("export", T("匯出 SVG", "Export SVG"), () => {
          const blob = new Blob([core.toSVG(getDoc(), { theme: outputTheme })], { type: "image/svg+xml" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = "board-note.svg"; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 500);
        })
      );
    }

    function doUndo() {
      const prev = undoStack.undo();
      if (!prev) return;
      cornersList = prev.cornersList.map((q) => q.map((p) => [p[0], p[1]]));
      updateUndoButtons();
      updateOverlay();
      renderResult();
    }

    function doRedo() {
      const next = undoStack.redo();
      if (!next) return;
      cornersList = next.cornersList.map((q) => q.map((p) => [p[0], p[1]]));
      updateUndoButtons();
      updateOverlay();
      renderResult();
    }

    // Global keyboard shortcuts (Ctrl+Z, Ctrl+Y, Esc)
    function onKeyDown(e) {
      if (e.key === "Escape") {
        if (cropPopover) { e.preventDefault(); closeCropPopover(); return; }
        shut();
        if (editingBlockId) { e.preventDefault(); editingBlockId = null; renderResult(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && !editingBlockId && !cropPopover) {
        if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
        else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); doRedo(); }
      }
    }
    document.addEventListener("keydown", onKeyDown);

    const onResize = () => layoutPhoto();
    window.addEventListener("resize", onResize);

    async function load(inputs) {
      const arr = Array.isArray(inputs) ? inputs : [inputs];
      rawImages = [];
      cornersList = [];
      for (const item of arr) {
        const dec = await decodeInputImage(item);
        rawImages.push(dec);
        const det = core.detectBoard(dec);
        cornersList.push(det ? det.corners : [[0, 0], [dec.width, 0], [dec.width, dec.height], [0, dec.height]]);
      }
      activeIdx = 0;
      renderActivePhoto();
      renderThumbnails();
      await reprocess(false);
    }

    function destroy() {
      closeCropPopover();
      shut();
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      container.innerHTML = "";
    }

    if (o.images) load(o.images);

    return {
      load,
      getDoc,
      getCleanImage: () => lastClean,
      toSVG: () => core.toSVG(getDoc(), { theme: outputTheme }),
      undo: doUndo,
      redo: doRedo,
      destroy
    };
  }

  return Object.assign({}, core, {
    core,
    mount
  });
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = BoardPhoto;
}
