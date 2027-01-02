// Ink: the model of a page, how a stroke looks, and what a hand does with it. No page of its own:
// note.js gives it a place to draw. The same file runs in AlphaZet, in the app and in a browser.
"use strict";
const Ink = (() => {
  const A4 = [794, 1123], DEV = (() => { try { return localStorage.npDev ||= Math.random().toString(36).slice(2, 8); } catch { return "x" + Math.random().toString(36).slice(2, 7); } })();
  let count = 0, lastMs = 0;
  const id = () => { const now = Date.now(); if (now > lastMs) { lastMs = now; count = 0; } else if (count >= 1296) { lastMs++; count = 0; } return lastMs.toString(36) + (count++).toString(36).padStart(2, "0") + DEV; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ── points: x, y in 1/10 unit, pressure 0-255, time in ms since the stroke began ──
  // Kept as differences in base 64, a page of writing stays small.
  const pack = (p) => {
    const b = []; const put = (n) => { n = n < 0 ? -n * 2 - 1 : n * 2; while (n > 127) { b.push((n & 127) | 128); n = Math.floor(n / 128); } b.push(n); };
    let x = 0, y = 0, q = 0, t = 0;
    for (const o of p) { const X = Math.round(o[0] * 10), Y = Math.round(o[1] * 10), Q = Math.round(o[2] * 255), T = Math.round(o[3]); put(X - x); put(Y - y); put(Q - q); put(T - t); x = X; y = Y; q = Q; t = T; }
    let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.slice(i, i + 8192)); return btoa(s);
  };
  const unpack = (s) => {
    const b = atob(s), o = []; let i = 0, x = 0, y = 0, q = 0, t = 0;
    const get = () => { let n = 0, m = 1, c; do { c = b.charCodeAt(i++); n += (c & 127) * m; m *= 128; } while (c > 127 && i < b.length); return n % 2 ? -(n + 1) / 2 : n / 2; };
    while (i < b.length) { x += get(); y += get(); q += get(); t += get(); o.push([x / 10, y / 10, q / 255, t]); }
    return o;
  };
  const points = (s) => (s._p ||= typeof s.p === "string" ? unpack(s.p) : s.p);

  // ── shape of a stroke ──
  // Restrained widths: Chinese characters look bad when a little more pressure doubles a line.
  const PENS = { ball: { least: 0.9, most: 1.1, curve: 0.75 }, fountain: { least: 0.55, most: 1.35, curve: 0.75 }, brush: { least: 0.25, most: 1.8, curve: 1.15 }, pencil: { least: 0.7, most: 1.15, curve: 0.9 }, marker: { least: 1, most: 1, curve: 1 }, tape: { least: 1, most: 1, curve: 1 } };
  const wide = (s, q) => { const k = PENS[s.k] || PENS.ball; return s.w * (k.least + (k.most - k.least) * Math.pow(clamp((q - 0.08) / 0.84, 0, 1), k.curve)); };
  // A filled outline: both sides follow the pressure, round at the ends.
  let oCap = 0, oLx = new Float64Array(0), oLy = new Float64Array(0), oRx = new Float64Array(0), oRy = new Float64Array(0), oSeg = new Float64Array(0);
  const ensureOutlineBuf = (n) => {
    if (n <= oCap) return;
    oCap = n <= 4096 ? Math.max(256, n * 2) : n;
    oLx = new Float64Array(oCap);
    oLy = new Float64Array(oCap);
    oRx = new Float64Array(oCap);
    oRy = new Float64Array(oCap);
    oSeg = new Float64Array(oCap);
  };
  const outline = (s, p = points(s)) => {
    const path = new Path2D(), n = p.length; if (!n) return path;
    if (s.k === "marker" || s.k === "tape" || s.d) { path.moveTo(p[0][0], p[0][1]); if (n === 1) path.lineTo(p[0][0] + 0.1, p[0][1]); for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); if (n > 1) path.lineTo(p[n - 1][0], p[n - 1][1]); return path; }
    ensureOutlineBuf(n);
    let all = 0;
    oSeg[0] = 0;
    for (let i = 1; i < n; i++) {
      const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1];
      const sd = Math.sqrt(dx * dx + dy * dy);
      oSeg[i] = sd;
      all += sd;
    }
    if (n === 1 || all < 0.4) { path.arc(p[0][0], p[0][1], Math.max(0.4, wide(s, p[n - 1][2]) / 2), 0, 7); return path; }
    const penK = PENS[s.k] || PENS.ball, baseW = s.w * 0.5, spanW = penK.most - penK.least, curveW = penK.curve;
    let w = baseW * (penK.least + spanW * Math.pow(clamp((p[0][2] - 0.08) / 0.84, 0, 1), curveW));
    let run = 0, tip = w, head = w, ux = 1, uy = 0;
    const taper = Math.min(5, all / 4);
    for (let i = 1; i < n; i++) {
      const dx0 = p[i][0] - p[0][0], dy0 = p[i][1] - p[0][1], d0 = Math.sqrt(dx0 * dx0 + dy0 * dy0);
      if (d0 > 1e-6) { ux = dx0 / d0; uy = dy0 / d0; break; }
    }
    for (let i = 0; i < n; i++) {
      const a = p[i > 0 ? i - 1 : 0], b = p[i + 1 < n ? i + 1 : n - 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-6) { ux = dx / d; uy = dy / d; }
      const tw = baseW * (penK.least + spanW * Math.pow(clamp((p[i][2] - 0.08) / 0.84, 0, 1), curveW));
      w += (tw - w) * 0.55;
      run += oSeg[i];
      const end = run < all - run ? run : all - run, v = w;
      if (end < taper) w *= 0.55 + 0.45 * (end / taper);
      const px = p[i][0], py = p[i][1];
      oLx[i] = px - uy * w; oLy[i] = py + ux * w;
      oRx[i] = px + uy * w; oRy[i] = py - ux * w;
      if (i === 0) head = w;
      tip = w;
      w = v;
    }
    path.moveTo(oLx[0], oLy[0]);
    for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(oLx[i], oLy[i], (oLx[i] + oLx[i + 1]) * 0.5, (oLy[i] + oLy[i + 1]) * 0.5);
    path.lineTo(oLx[n - 1], oLy[n - 1]);
    const a1 = Math.atan2(oLy[n - 1] - p[n - 1][1], oLx[n - 1] - p[n - 1][0]);
    path.arc(p[n - 1][0], p[n - 1][1], Math.max(0.2, tip), a1, a1 - Math.PI, true);
    path.lineTo(oRx[n - 1], oRy[n - 1]);
    for (let i = n - 2; i > 0; i--) path.quadraticCurveTo(oRx[i], oRy[i], (oRx[i] + oRx[i - 1]) * 0.5, (oRy[i] + oRy[i - 1]) * 0.5);
    path.lineTo(oRx[0], oRy[0]);
    const a0 = Math.atan2(oRy[0] - p[0][1], oRx[0] - p[0][0]);
    path.arc(p[0][0], p[0][1], Math.max(0.2, head), a0, a0 - Math.PI, true);
    path.closePath();
    return path;
  };
  const box = (s) => {
    if (s._b) return s._b; if (s.a) { const c = Math.abs(Math.cos(s.a)), n = Math.abs(Math.sin(s.a)), w = (s.w * c + s.h * n) / 2, k = (s.w * n + s.h * c) / 2, x = s.x + s.w / 2, y = s.y + s.h / 2; return (s._b = [x - w, y - k, x + w, y + k]); } if (s.t !== "s") return (s._b = [s.x, s.y, s.x + s.w, s.y + s.h]);
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of points(s)) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } const m = s.w * 1.3; return (s._b = [a - m, b - m, c + m, d + m]);
  };
  const paint = (g, s, dim) => {
    const m = s.k === "marker"; if (s.k === "tape") { const o = (s._o ||= outline(s)); g.save(); g.lineCap = "butt"; g.lineJoin = "round"; if (s.open) { g.globalAlpha = 0.16; g.strokeStyle = s.c; g.lineWidth = s.w; g.stroke(o); } else { g.strokeStyle = s.c; g.lineWidth = s.w; g.stroke(o); g.globalAlpha = 0.16; g.strokeStyle = "#fff"; g.lineWidth = s.w * 0.72; g.setLineDash([3, 7]); g.stroke(o); } g.restore(); return; } g.save(); g.globalAlpha = (dim ? 0.18 : 1) * (m ? 0.36 : s.k === "pencil" ? 0.82 : 1); const o = (s._o ||= outline(s));
    if (m) { g.globalCompositeOperation = "multiply"; g.strokeStyle = s.c; g.lineWidth = s.w; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(o); } else if (s.d) { const w = Math.max(0.6, s.w); g.strokeStyle = s.c; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.setLineDash(s.d === 2 ? [0.01, w * 2.4] : [w * 2.2 + 3, w * 2 + 3]); g.stroke(o); } else { g.fillStyle = s.c; g.fill(o); } g.restore();
  };

  // ── a shape drawn by hand, held still at its end, becomes a clean one ──
  const shape = (p) => {
    const n = p.length; if (n < 6) return null; const a = p[0], z = p[n - 1]; let len = 0; for (let i = 1; i < n; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (len < 24) return null; const q = p.reduce((v, o) => v + o[2], 0) / n, make = (l) => { const o = []; for (let i = 0; i + 1 < l.length; i++) { const k = Math.max(2, Math.round(Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]) / 6)); for (let j = 0; j < k; j++) o.push([l[i][0] + (l[i + 1][0] - l[i][0]) * j / k, l[i][1] + (l[i + 1][1] - l[i][1]) * j / k, q, 0]); } o.push([...l[l.length - 1], q, 0]); return o; };
    const d = Math.hypot(z[0] - a[0], z[1] - a[1]); const off = Math.max(...p.map((o) => Math.abs((z[1] - a[1]) * o[0] - (z[0] - a[0]) * o[1] + z[0] * a[1] - z[1] * a[0]) / (d || 1)));
    if (d > len * 0.9 && off < Math.max(6, d * 0.08)) { const w = Math.atan2(z[1] - a[1], z[0] - a[0]), s = Math.round(w / (Math.PI / 12)) * (Math.PI / 12), e = Math.abs(w - s) < 0.06 ? [a[0] + Math.cos(s) * d, a[1] + Math.sin(s) * d] : [z[0], z[1]]; return { name: "line", points: make([[a[0], a[1]], e]) }; }
    if (d > len * 0.22) return null; let l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (const o of p) { l = Math.min(l, o[0]); t = Math.min(t, o[1]); r = Math.max(r, o[0]); b = Math.max(b, o[1]); }
    const cx = (l + r) / 2, cy = (t + b) / 2, rx = (r - l) / 2, ry = (b - t) / 2; if (rx < 5 || ry < 5) return null;
    // Corners by the Ramer-Douglas-Peucker line, then what they make.
    const rdp = (s, e, out) => { let m = 0, at = 0; const A = p[s], B = p[e], D = Math.hypot(B[0] - A[0], B[1] - A[1]); for (let i = s + 1; i < e; i++) { const v = D < Math.min(rx, ry) * 0.5 ? Math.hypot(p[i][0] - A[0], p[i][1] - A[1]) : Math.abs((B[1] - A[1]) * p[i][0] - (B[0] - A[0]) * p[i][1] + B[0] * A[1] - B[1] * A[0]) / D; if (v > m) { m = v; at = i; } } if (m > Math.min(rx, ry) * 0.24) { rdp(s, at, out); out.push(at); rdp(at, e, out); } };
    const c = [0]; rdp(0, n - 1, c); const fit = p.reduce((v, o) => v + Math.abs(Math.hypot((o[0] - cx) / rx, (o[1] - cy) / ry) - 1), 0) / n;
    if (fit < 0.12) { const k = rx / ry > 0.86 && rx / ry < 1.16, R = (rx + ry) / 2, X = k ? R : rx, Y = k ? R : ry, o = []; for (let i = 0; i <= 64; i++) o.push([cx + X * Math.cos(i * Math.PI / 32), cy + Y * Math.sin(i * Math.PI / 32), q, 0]); return { name: "circle", points: o }; }
    const tight = Math.min(rx, ry) * 0.3; let v = c.map((i) => [p[i][0], p[i][1]]); v = v.filter((o, i) => !i || Math.hypot(o[0] - v[i - 1][0], o[1] - v[i - 1][1]) > tight); if (v.length > 3 && Math.hypot(v[0][0] - v[v.length - 1][0], v[0][1] - v[v.length - 1][1]) < tight) v.pop();
    // A point in the middle of a straight side is no corner.
    v = v.filter((o, i) => { const e = v[(i + 1) % v.length], f = v[(i + v.length - 1) % v.length], g = Math.abs(Math.atan2(e[1] - o[1], e[0] - o[0]) - Math.atan2(o[1] - f[1], o[0] - f[0])) % (2 * Math.PI); return Math.min(g, 2 * Math.PI - g) > 0.35; }); if (v.length === 3) return { name: "triangle", points: make([...v, v[0]]) };
    if (v.length === 4) { const flat = v.every((o, i) => { const e = v[(i + 1) % 4], w = Math.abs(Math.atan2(e[1] - o[1], e[0] - o[0])) % (Math.PI / 2); return Math.min(w, Math.PI / 2 - w) < 0.2; }); return { name: "box", points: make(flat ? [[l, t], [r, t], [r, b], [l, b], [l, t]] : [...v, v[0]]) }; }
    return null;
  };

  // ── a quick back and forth over writing takes it away ──
  // Many sharp turns along one line, close together: letters and shading by hand do not come out like this so fast.
  const scribble = (p, ms) => {
    const n = p.length; if (n < 24 || ms > 2600) return null; let l = 1e9, t = 1e9, r = -1e9, b = -1e9, len = 0;
    for (let i = 0; i < n; i++) { l = Math.min(l, p[i][0]); r = Math.max(r, p[i][0]); t = Math.min(t, p[i][1]); b = Math.max(b, p[i][1]); if (i) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); }
    const d = Math.hypot(r - l, b - t); if (d < 34 || len < d * 4.5) return null;
    let mx = 0, my = 0, xx = 0, xy = 0, yy = 0; for (const q of p) { mx += q[0] / n; my += q[1] / n; } for (const q of p) { const x = q[0] - mx, y = q[1] - my; xx += x * x; xy += x * y; yy += y * y; }
    const a = Math.atan2(2 * xy, xx - yy) / 2, u = p.map((q) => (q[0] - mx) * Math.cos(a) + (q[1] - my) * Math.sin(a)), span = Math.max(...u) - Math.min(...u); let far = u[0], dir = 0, turns = 0, runs = [];
    let last = u[0]; for (const v of u) { if (!dir) { if (Math.abs(v - far) > span * 0.2) { dir = Math.sign(v - far); far = v; } continue; } if ((v - far) * dir > 0) far = v; else if ((far - v) * dir > span * 0.28) { turns++; runs.push(Math.abs(far - last)); last = far; dir = -dir; far = v; } }
    // Round and round (a spiral, a filled circle) turns as often across as along.
    const o = p.map((q) => (q[1] - my) * Math.cos(a) - (q[0] - mx) * Math.sin(a)), side = Math.max(...o) - Math.min(...o); if (side > span * 0.5) { let g = o[0], e = 0, m = 0; for (const v of o) { if (!e) { if (Math.abs(v - g) > side * 0.2) { e = Math.sign(v - g); g = v; } } else if ((v - g) * e > 0) g = v; else if ((g - v) * e > side * 0.28) { m++; e = -e; g = v; } } if (m > 3) return null; }
    if (turns < 5) return null; const mean = runs.slice(1).reduce((v, q) => v + q, 0) / Math.max(1, runs.length - 1); return mean > span * 0.45 ? [l, t, r, b] : null;
  };
  const rubbed = (s, p, w) => { const q = points(s); let n = 0; for (const o of q) { for (let i = 0; i < p.length; i++) if (Math.hypot(p[i][0] - o[0], p[i][1] - o[1]) < w) { n++; break; } } return n >= q.length * 0.6; };

  // ── erasing and choosing ──
  const near = (s, x, y, r) => {
    if (s.t !== "s") return false;
    const b = box(s);
    if (x < b[0] - r || y < b[1] - r || x > b[2] + r || y > b[3] + r) return false;
    const p = points(s), R = r + s.w / 2, R2 = R * R;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[i + 1] || a, dx = c[0] - a[0], dy = c[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const ex = a[0] + dx * k - x, ey = a[1] + dy * k - y;
      if (ex * ex + ey * ey < R2) return true;
    }
    return false;
  };
  const cut = (s, x, y, r) => {
    const p = points(s), R = r + s.w / 4, R2 = R * R, step = Math.max(1, r / 2), dense = [];
    for (let i = 0; i < p.length; i++) {
      dense.push(p[i]);
      const n = p[i + 1];
      if (n) {
        const dx = n[0] - p[i][0], dy = n[1] - p[i][1], k = Math.floor(Math.sqrt(dx * dx + dy * dy) / step);
        for (let j = 1; j < k; j++) dense.push(p[i].map((v, a) => v + (n[a] - v) * j / k));
      }
    }
    const out = []; let run = [];
    for (const o of dense) {
      const dx = o[0] - x, dy = o[1] - y;
      if (dx * dx + dy * dy < R2) { if (run.length > 1) out.push(run); run = []; } else run.push(o);
    }
    if (run.length > 1) out.push(run);
    return out.map((q) => ({ t: "s", id: id(), k: s.k, c: s.c, w: s.w, ...(s.d ? { d: s.d } : {}), at: s.at + q[0][3], rec: s.rec, p: pack(q.map((o) => [o[0], o[1], o[2], o[3] - q[0][3]])) }));
  };
  const inside = (l, x, y) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  const caught = (s, l) => {
    let lb = l._b;
    if (!lb || l._bn !== l.length) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < l.length; i++) {
        const q = l[i];
        if (q[0] < x0) x0 = q[0];
        if (q[1] < y0) y0 = q[1];
        if (q[0] > x1) x1 = q[0];
        if (q[1] > y1) y1 = q[1];
      }
      lb = l._b = [x0, y0, x1, y1];
      l._bn = l.length;
    }
    if (s.t !== "s") {
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
      if (cx < lb[0] || cx > lb[2] || cy < lb[1] || cy > lb[3]) return false;
      return inside(l, cx, cy);
    }
    const sb = box(s);
    if (sb[2] < lb[0] || sb[0] > lb[2] || sb[3] < lb[1] || sb[1] > lb[3]) return false;
    const p = points(s), len = p.length, need = len * 0.6;
    let n = 0;
    for (let i = 0; i < len; i++) {
      const o = p[i];
      if (o[0] >= lb[0] && o[0] <= lb[2] && o[1] >= lb[1] && o[1] <= lb[3] && inside(l, o[0], o[1])) {
        if (++n > need) return true;
      }
      if (n + (len - 1 - i) <= need) return false;
    }
    return false;
  };
  const moved = (s, f) => { const o = { ...s, id: id() }; for (const k of ["_p", "_o", "_b"]) delete o[k]; const p0 = f(0, 0), px = f(1, 0), py = f(0, 1), dx1 = px[0] - p0[0], dy1 = px[1] - p0[1], dx2 = py[0] - p0[0], dy2 = py[1] - p0[1], sx = Math.hypot(dx1, dy1), sy = Math.hypot(dx2, dy2); if (s.t === "s") { o.p = pack(points(s).map((q) => [...f(q[0], q[1]), q[2], q[3]])); o.w = s.w * sx; } else { const c = f(s.x + s.w / 2, s.y + s.h / 2), det = dx1 * dy2 - dy1 * dx2, ang = Math.atan2(dy1, dx1); o.w = s.w * sx; o.h = s.h * sy; o.x = c[0] - o.w / 2; o.y = c[1] - o.h / 2; if (det > 0 && Math.abs(ang) > 1e-6 && s.t === "i") o.a = (s.a || 0) + ang; if (s.t === "c") o.q = [...f(s.q[0], s.q[1]), ...f(s.q[2], s.q[3])]; } return o; };

  const page = (paper = "lines", size = A4, tint = "#fbf6e9") => ({ id: id(), size, paper, tint, items: {}, gone: {} });
  const merge = (a, b) => { const gone = { ...a.gone, ...b.gone }, items = {}; for (const s of [a, b]) for (const [k, v] of Object.entries(s.items || {})) if (!gone[k]) items[k] = v; const n = (b.at || 0) > (a.at || 0) ? b : a; const out = { ...n, items, gone }; delete out._s; delete out._n; return out; };
  const clean = (p) => {
    const out = {};
    // The same order as before: what is stored stays the same, letter by letter.
    for (const k in p) if (k.charCodeAt(0) !== 95) out[k] = k === "items" ? null : p[k];
    const items = {};
    for (const k in p.items) {
      const v = p.items[k], c = {};
      for (const m in v) if (m.charCodeAt(0) !== 95) c[m] = v[m];
      items[k] = c;
    }
    out.items = items;
    return out;
  };
  // Pictures lie at the bottom, then notes and tables, highlighter, ink; tape covers all.
  const layer = (s) => (s.t === "i" ? 0 : s.bg || s.t === "b" || s.t === "f" ? 1 : s.k === "marker" ? 2 : s.k === "tape" ? 4 : 3);
  const order = (p) => p._s && p._n === p._v ? p._s : (p._n = p._v, p._s = Object.values(p.items).sort((a, b) => layer(a) - layer(b) || a.at - b.at));
  // ── shapes drawn from corner to corner ──
  const figure = (k, a, b, q = 0.5) => { const [x, y] = a, [u, v] = b, P = (l) => { const o = []; for (let i = 0; i + 1 < l.length; i++) { const n = Math.max(2, Math.round(Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]) / 8)); for (let j = 0; j < n; j++) o.push([l[i][0] + (l[i + 1][0] - l[i][0]) * j / n, l[i][1] + (l[i + 1][1] - l[i][1]) * j / n, q, 0]); } o.push([...l[l.length - 1], q, 0]); return o; }, tip = (f, t, n = 13) => { const w = Math.atan2(t[1] - f[1], t[0] - f[0]); return P([[t[0] - n * Math.cos(w - 0.45), t[1] - n * Math.sin(w - 0.45)], t, [t[0] - n * Math.cos(w + 0.45), t[1] - n * Math.sin(w + 0.45)]]); };
    if (k === "line") return [P([a, b])]; if (k === "arrow") return [P([a, b]), tip(a, b)]; if (k === "box") return [P([[x, y], [u, y], [u, v], [x, v], [x, y]])]; if (k === "triangle") return [P([[(x + u) / 2, y], [u, v], [x, v], [(x + u) / 2, y]])]; if (k === "axes") { const m = [(x + u) / 2, (y + v) / 2], l = Math.min(x, u), R = Math.max(x, u), t = Math.min(y, v), d = Math.max(y, v); return [P([[l, m[1]], [R, m[1]]]), tip([l, m[1]], [R, m[1]], 11), P([[m[0], d], [m[0], t]]), tip([m[0], d], [m[0], t], 11)]; }
    const o = []; for (let i = 0; i <= 64; i++) o.push([(x + u) / 2 + (u - x) / 2 * Math.cos(i * Math.PI / 32), (y + v) / 2 + (v - y) / 2 * Math.sin(i * Math.PI / 32), q, 0]); return [o]; };

  // ── tidier writing: the hand stays, the lines become straight ──
  // Works on shapes alone, so it is the same for Chinese, Japanese, Korean and Latin letters.
  const mid = (l) => { const q = [...l].sort((a, b) => a - b); return q.length ? q[q.length >> 1] : 0; };
  const steady = (p) => p.map((o, i) => { const a = p[i - 1], b = p[i + 1]; if (!a || !b) return o; const w = Math.abs(Math.atan2(b[1] - o[1], b[0] - o[0]) - Math.atan2(o[1] - a[1], o[0] - a[0])) % (2 * Math.PI); if (Math.min(w, 2 * Math.PI - w) > 0.7) return o; return [o[0] * 0.5 + (a[0] + b[0]) * 0.25, o[1] * 0.5 + (a[1] + b[1]) * 0.25, o[2] * 0.6 + (a[2] + b[2]) * 0.2, o[3]]; });
  const step2 = (p) => ({ lines: 32, cornell: 32, narrow: 24 })[p?.paper];
  const written = (items) => {
    const ink = items.filter((s) => s.t === "s" && s.k !== "marker" && s.k !== "tape"); if (!ink.length) return null;
    const m = ink.map((s) => { const q = points(s); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const o of q) { a = Math.min(a, o[0]); b = Math.min(b, o[1]); c = Math.max(c, o[0]); d = Math.max(d, o[1]); } return { s, q, a, b, c, d, y: (b + d) / 2, x: (a + c) / 2 }; }).sort((u, v) => u.s.at - v.s.at);
    // Strokes that touch are one sign; parts written one after the other in one square belong to it too.
    const grow = (l) => l.reduce((g, o) => ({ l: [...g.l, ...(o.l || [o])], a: Math.min(g.a, o.a), b: Math.min(g.b, o.b), c: Math.max(g.c, o.c), d: Math.max(g.d, o.d), i: Math.min(g.i, o.i), n: Math.max(g.n, o.n) }), { l: [], a: 1e9, b: 1e9, c: -1e9, d: -1e9, i: 1e9, n: -1 }); m.forEach((o, i) => { o.i = o.n = i; });
    const join = (l, f) => { for (let again = true; again; ) { again = false; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (f(l[i], l[j])) { l[i] = grow([l[i], l[j]]); l.splice(j--, 1); again = true; } } return l; };
    let signs = join(m.map((o) => grow([o])), (u, v) => Math.min(Math.abs(u.i - v.n), Math.abs(v.i - u.n)) <= 6 && u.a < v.c + 2 && v.a < u.c + 2 && u.b < v.d + 2 && v.b < u.d + 2);
    const sizes = signs.map((g) => Math.max(g.d - g.b, g.c - g.a)).sort((a, b) => a - b), tall = Math.max(10, sizes[Math.floor(sizes.length * 0.65)]);
    signs = join(signs, (u, v) => { if (Math.min(Math.abs(u.i - v.n), Math.abs(v.i - u.n)) > 1) return false; const g = grow([u, v]), w = Math.min(u.c, v.c) - Math.max(u.a, v.a), h = Math.min(u.d, v.d) - Math.max(u.b, v.b); return g.d - g.b < tall * 1.25 && g.c - g.a < tall * 1.2 && (w > Math.min(u.c - u.a, v.c - v.a) * 0.4 || (h > Math.min(u.d - u.b, v.d - v.b) * 0.5 && w > -tall * 0.16)); }).sort((u, v) => u.i - v.i);
    const lines = []; for (const g of signs) { const x = (g.a + g.c) / 2, y = (g.b + g.d) / 2; let best = null, near = tall * 0.7; for (const l of lines) { const e = l.reduce((u, v) => (Math.abs((v.a + v.c) / 2 - x) < Math.abs((u.a + u.c) / 2 - x) ? v : u)), k = Math.abs((e.b + e.d) / 2 - y); if (k < near) { near = k; best = l; } } best ? best.push(g) : lines.push([g]); }
    return { lines, tall };
  };
  const tidy = (items, p, whole = false) => {
    const w0 = written(items); if (!w0) return null; const { lines, tall } = w0;
    const add = [], drop = []; let next = -1e9, base = 0;
    // The whole page: lines one below the other without holes, starting at the same edge or one step in.
    // What is much larger than writing is a drawing: it stays as it is and only makes room.
    if (whole) { const art = []; for (let i = lines.length; i--; ) { lines[i] = lines[i].filter((g) => { const big = g.d - g.b > tall * 2.3 || (g.c - g.a > tall * 5 && g.d - g.b > tall * 1.2); if (big) art.push(g); return !big; }); if (!lines[i].length) lines.splice(i, 1); } const top = (l) => mid(l.map((g) => (g.b + g.d) / 2)); for (const g of art) lines.push(Object.assign([g], { art: true })); lines.sort((a, b) => top(a) - top(b)); const lefts = lines.filter((l) => !l.art).map((l) => Math.min(...l.map((g) => g.a))).sort((a, b) => a - b); base = lefts.length ? Math.max(28, lefts[Math.floor(lefts.length * 0.2)]) : 40; }
    for (const l of lines) {
      if (l.art) { const g = l[0], dy = Math.max(0, next + tall * 0.4 - g.b); for (const o of g.l) { if (dy) { const t = { ...o.s, id: id(), p: pack(o.q.map((v) => [v[0], v[1] + dy, v[2], v[3]])) }; for (const e of ["_p", "_o", "_b"]) delete t[e]; add.push(t); drop.push(o.s); } } next = Math.max(next, g.d + dy); continue; }
      const ch = l.sort((u, v) => u.a - v.a);
      const H = mid(ch.map((g) => g.d - g.b).filter((v) => v > tall * 0.35)) || tall, X = mid(ch.map((g) => (g.a + g.c) / 2)); let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (const g of ch) if (g.d - g.b > H * 0.45) { const x = (g.a + g.c) / 2, y = (g.b + g.d) / 2; n++; sx += x; sy += y; xx += x * x; xy += x * y; } const D = n * xx - sx * sx, k = n > 2 && D > 1 ? clamp((n * xy - sx * sy) / D, -0.5, 0.5) : 0, Y0 = n ? (sy - k * sx) / n + k * X : (ch[0].b + ch[0].d) / 2;
      // Onto the printed line, if there is one: its foot a little above it.
      let Y = Y0; const step = { lines: 32, cornell: 32, narrow: 24 }[p?.paper]; if (step) { const foot = Y0 + H / 2 + 4, i = Math.round((foot - 96) / step); if (i >= 0 && Math.abs(96 + i * step - foot) <= step * 0.54) Y = 96 + i * step - 4 - H / 2; }
      let from = 0, shift = null;
      if (whole) { const pitch = step2(p) || Math.max(tall * 1.45, H * 1.5), top = Y - H / 2, least = next + pitch * 0.18; if (top < least) Y += Math.ceil((least - top) / pitch) * pitch; else if (next > -1e8) { const hole = Math.floor((top - least) / pitch); if (hole > 1) Y -= (hole - 1) * pitch; } next = Y + H / 2; const indent = Math.round(clamp((ch[0].a - base) / (tall * 1.6), 0, 4)); from = base + indent * tall * 1.6; let at = from; shift = new Map(); ch.forEach((g, i) => { if (i) { const gap = g.a - ch[i - 1].c; at += gap > H * 0.75 ? Math.min(gap, H * 1.3) : clamp(gap, H * 0.1, H * 0.26); } shift.set(g, at - g.a); at += g.c - g.a; }); }
      const square = ch.filter((g) => { const w = g.c - g.a, h = g.d - g.b; return h > H * 0.65 && h < H * 1.5 && w > h * 0.45 && w < h * 1.7; }).length > ch.length * 0.6;
      for (const g of ch) { const cx = (g.a + g.c) / 2, cy = (g.b + g.d) / 2, h = g.d - g.b, big = square && h > H * 0.6, z = big ? clamp(1 + (H / h - 1) * 0.65, 0.75, 1.35) : 1, at = Y0 + k * (cx - X), dy = Y - at + (big ? (at - cy) * 0.75 : 0); for (const o of g.l) { const q = steady(steady(o.q)).map((v) => [cx + (shift?.get(g) || 0) + (v[0] - cx) * z, cy + (v[1] - cy) * z + dy, v[2], v[3]]), t = { ...o.s, id: id(), p: pack(q) }; for (const e of ["_p", "_o", "_b"]) delete t[e]; add.push(t); drop.push(o.s); } }
    }
    return { add, drop };
  };

  // ── papers ── drawn, not pictures: sharp at every size and in a PDF.
  const TINT = { cream: "#fbf6e9", white: "#ffffff", dark: "#24272c" }, SIZES = { a4: [794, 1123], pad: [834, 1112], letter: [816, 1056], wide: [1120, 700] };
  const PAPERS = ["blank", "dots", "grid", "narrow", "lines", "cornell", "todo", "week", "keys", "music"], STEP = { lines: 32, cornell: 32, narrow: 24, keys: 32 };
  const dark = (p) => /^#[0-4]/.test(p.tint || "");
  const paper = (g, p, bold = 1) => {
    if (p.paper?.startsWith("p:") && typeof Papers === "object") { const [w2, h2] = p.size || A4; g.save(); g.fillStyle = p.tint || TINT.cream; g.fillRect(0, 0, w2, h2); Papers.draw(g, p.paper.slice(2), { w: w2, h: h2, tint: p.tint || TINT.cream, dark: dark(p) }); g.restore(); return; }
    const [w, h] = p.size, night = dark(p), rule = night ? "#454b54" : "#c6d2e2", soft = night ? "#383d45" : "#e4eaf2", red = night ? "#7d4f4f" : "#e8b7b2", ink = night ? "#aab3bf" : "#6d7a8a"; g.fillStyle = p.tint || TINT.cream; g.fillRect(0, 0, w, h); g.lineWidth = 0.8;
    const line = (c, l, k = 0.8) => { g.strokeStyle = c; g.lineWidth = k * bold; g.beginPath(); for (const [a, b, d, e] of l) { g.moveTo(a, b); g.lineTo(d, e); } g.stroke(); }, rows = (top, step, a, b, end = h - 28) => { const l = []; for (let y = top; y <= end; y += step) l.push([a, y, b, y]); return l; }, word = (t, x, y, k = 15) => { g.fillStyle = ink; g.font = `600 ${k}px "Segoe UI","Noto Sans TC","PingFang TC",sans-serif`; g.textBaseline = "middle"; g.fillText(t, x, y); }, T = globalThis.Store?.T || ((zh) => zh), k = p.paper;
    if (k === "lines" || k === "narrow") line(rule, rows(96, STEP[k], 36, w - 24));
    if (k === "grid") { const a = [], b = []; for (let x = 0, i = 0; x <= w; x += 20, i++) (i % 5 ? a : b).push([x, 0, x, h]); for (let y = 0, i = 0; y <= h; y += 20, i++) (i % 5 ? a : b).push([0, y, w, y]); line(soft, a); line(rule, b); }
    if (k === "dots") { g.fillStyle = night ? "#59606a" : "#b3c0d1"; for (let x = 24; x < w; x += 24) for (let y = 24; y < h; y += 24) g.fillRect(x - 0.9 * bold, y - 0.9 * bold, 1.8 * bold, 1.8 * bold); }
    if (k === "cornell") { const c = Math.round(w * 0.29), f = Math.round((h * 0.8 - 96) / 32) * 32 + 96; line(rule, [...rows(96, 32, c + 14, w - 24, f - 8), ...rows(f + 48, 32, 24, w - 24)]); line(red, [[c, 72, c, f], [24, f, w - 24, f], [24, 72, w - 24, 72]], 1.3); word(T("主題", "Topic"), 26, 44); word(T("重點", "Cues"), 26, 92, 12); word(T("摘要", "Summary"), 26, f + 18, 12); }
    if (k === "keys") { const m = (h - 120) / 3; word(T("重點整理", "Key points"), 28, 44, 18); for (let i = 0; i < 3; i++) { const y = 84 + i * m; g.fillStyle = night ? "#2f3a48" : ["#e7f0fb", "#fdf1dc", "#e8f5ea"][i]; g.fillRect(24, y, w - 48, 30); word(`${i + 1}`, 36, y + 16); line(rule, rows(y + 62, 32, 24, w - 24, y + m - 18)); } }
    if (k === "todo") { word(T("待辦事項", "To do"), 28, 46, 18); g.strokeStyle = ink; g.lineWidth = 1.3; for (let y = 88; y < h - 40; y += 36) g.strokeRect(30, y, 16, 16); line(rule, rows(112, 36, 58, w - 28)); }
    if (k === "week") { const d = T("一二三四五六日", "MTWTFSS"), m = (h - 90) / 4, c = w / 2; word(T("本週計畫", "This week"), 28, 42, 18); for (let i = 0; i < 8; i++) { const x = (i % 2) * c, y = 74 + (i >> 1) * m; line(rule, rows(y + 58, 28, x + 24, x + c - 24, y + m - 18)); word(i < 7 ? (d.length === 7 && d[0] === "一" ? "週" + d[i] : d[i]) : T("備註", "Notes"), x + 26, y + 26); } line(red, [[c, 74, c, h - 20], ...[0, 1, 2, 3].map((i) => [24, 74 + i * m, w - 24, 74 + i * m])], 1.1); }
    if (k === "music") { const l = []; for (let y = 90; y < h - 70; y += 92) for (let i = 0; i < 5; i++) l.push([30, y + i * 9, w - 30, y + i * 9]); line(night ? "#6b737e" : "#8b98a8", l, 0.9); }
  };
  // A connection between two things on the board: from side to side, with an arrow at its end.
  const join = (c, s) => {
    const [x1, y1, x2, y2] = s.q, [a, b, d, e] = s.n || [0, 0, 0, 0], k = Math.max(24, Math.hypot(x2 - x1, y2 - y1) * 0.38), m = [x1 + a * k, y1 + b * k], n = [x2 + d * k, y2 + e * k], t = d || e ? Math.atan2(-e, -d) : Math.atan2(y2 - y1, x2 - x1), r = 7 + s.lw * 2.4;
    c.save(); c.strokeStyle = c.fillStyle = s.c; c.lineWidth = s.lw; c.lineCap = c.lineJoin = "round"; if (s.d) c.setLineDash([s.lw * 3.2, s.lw * 2.8]); c.beginPath(); c.moveTo(x1, y1); c.bezierCurveTo(m[0], m[1], n[0], n[1], x2, y2); c.stroke(); c.setLineDash([]);
    if (s.e !== 0) { c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - r * Math.cos(t - 0.42), y2 - r * Math.sin(t - 0.42)); c.lineTo(x2 - r * Math.cos(t + 0.42), y2 - r * Math.sin(t + 0.42)); c.closePath(); c.fill(); }
    c.restore();
  };
  const route = (s, A, B) => {
    const mid = (r) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], o = { ...s }, a = A ? mid(A) : [s.q[0], s.q[1]], b = B ? mid(B) : [s.q[2], s.q[3]], dx = b[0] - a[0], dy = b[1] - a[1], wide = Math.abs(dx) * (A || B ? 1 : 1) > Math.abs(dy), n = wide ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1], gap = 5;
    const out = (r, p, v) => (r ? [v[0] ? (v[0] > 0 ? r[2] + gap : r[0] - gap) : p[0], v[1] ? (v[1] > 0 ? r[3] + gap : r[1] - gap) : p[1]] : p), p = out(A, a, n), q = out(B, b, [-n[0], -n[1]]);
    o.q = [...p, ...q]; o.n = [n[0], n[1], -n[0], -n[1]]; const m = 16; o.x = Math.min(p[0], q[0]) - m; o.y = Math.min(p[1], q[1]) - m; o.w = Math.abs(p[0] - q[0]) + m * 2; o.h = Math.abs(p[1] - q[1]) + m * 2; return o;
  };
  const item = (c, s, pic, dim) => { if (s.t === "c") return join(c, s); if (s.t === "s") paint(c, s, dim); else if (s.t === "x") TextBox.draw(c, s); else if (s.t === "b") { c.save(); c.strokeStyle = s.c; c.lineWidth = 1.3; c.beginPath(); for (let i = 0; i <= s.rows; i++) { c.moveTo(s.x, s.y + (s.h * i) / s.rows); c.lineTo(s.x + s.w, s.y + (s.h * i) / s.rows); } for (let i = 0; i <= s.cols; i++) { c.moveTo(s.x + (s.w * i) / s.cols, s.y); c.lineTo(s.x + (s.w * i) / s.cols, s.y + s.h); } c.stroke(); c.restore(); } else if (s.t === "f") { c.save(); c.fillStyle = "#eef2f7"; c.strokeStyle = "#b9c4d2"; c.beginPath(); if (c.roundRect) c.roundRect(s.x, s.y, s.w, s.h, 10); else c.rect(s.x, s.y, s.w, s.h); c.fill(); c.stroke(); c.fillStyle = "#2b63ab"; c.fillRect(s.x + 12, s.y + s.h * 0.22, s.h * 0.42, s.h * 0.56); c.fillStyle = "#1d2530"; c.font = `600 ${s.h * 0.27}px "Segoe UI","Noto Sans TC",sans-serif`; c.textBaseline = "middle"; c.fillText(s.name.length > 24 ? s.name.slice(0, 22) + "…" : s.name, s.x + s.h * 0.75, s.y + s.h / 2, s.w - s.h * 0.85); c.restore(); } else if (pic && (s.a || s.cut)) { const q = s.r || 0, o = q % 2 ? [s.h, s.w] : [s.w, s.h], u = s.cut || [0, 0, 1, 1], pw = pic.width, ph = pic.height; c.save(); c.translate(s.x + s.w / 2, s.y + s.h / 2); c.rotate((q * Math.PI) / 2 + (s.a || 0)); c.drawImage(pic, u[0] * pw, u[1] * ph, u[2] * pw, u[3] * ph, -o[0] / 2, -o[1] / 2, ...o); c.restore(); } else { if (pic && s.r) { const o = s.r % 2 ? [s.h, s.w] : [s.w, s.h]; c.save(); c.translate(s.x + s.w / 2, s.y + s.h / 2); c.rotate((s.r * Math.PI) / 2); c.drawImage(pic, -o[0] / 2, -o[1] / 2, ...o); c.restore(); } else if (pic) c.drawImage(pic, s.x, s.y, s.w, s.h); } };
  return { route, item, written, figure, A4, TINT, SIZES, PAPERS, dark, DEV, wide, tidy, id, clamp, pack, unpack, points, outline, box, paint, shape, scribble, rubbed, near, cut, inside, caught, moved, page, merge, clean, order, paper, PENS };
})();
if (typeof module !== "undefined") module.exports = Ink;
