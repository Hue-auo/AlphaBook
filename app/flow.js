// Where pictures go: several at once in rows over as many pages as they need, and the way others make room for one that grew.
"use strict";
const Flow = (() => {
  const M = 36, G = 14;
  const hits = (a, b, g = 0) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
  const cap = (o, size, m = M) => { const k = Math.min(1, (size[0] - 2 * m) / o.w, (size[1] - 2 * m) / o.h); return { ...o, w: o.w * k, h: o.h * k }; };
  // Rows as wide as the page; the last one keeps the height of the others.
  const rows = (list, size) => {
    const W = size[0] - 2 * M, n = list.length, t = size[1] * (n < 3 ? 0.42 : n < 5 ? 0.36 : 0.27), out = []; let row = [], sum = 0;
    const end = (last) => { if (!row.length) return; const h = Math.min((W - G * (row.length - 1)) / sum, last ? t : t * 1.35, size[1] - 2 * M); out.push({ h, items: row.map(([i, a]) => ({ i, w: a * h })) }); row = []; sum = 0; };
    list.forEach((o, i) => { const a = Math.min(8, Math.max(0.12, o.w / o.h)); if (row.length && (sum + a) * t > W * 1.25) end(false); row.push([i, a]); sum += a; if (sum * t >= W * 0.9) end(false); });
    end(true); return out;
  };
  const place = (list, size, boxes = []) => {
    const out = [], bottom = boxes.reduce((v, b) => Math.max(v, b.y + b.h), 0); let page = 0, y = boxes.length ? Math.max(M, bottom + G) : M;
    for (const r of rows(list, size)) {
      if (y + r.h > size[1] - M + 0.5 && (y > M || (page === 0 && boxes.length))) { page++; y = M; }
      let x = (size[0] - r.items.reduce((v, o) => v + o.w, 0) - G * (r.items.length - 1)) / 2;
      for (const o of r.items) { const q = list[o.i], f = Math.min(o.w / q.w, r.h / q.h); out[o.i] = { page, x: x + (o.w - q.w * f) / 2, y, w: q.w * f, h: q.h * f }; x += o.w + G; }
      y += r.h + G;
    }
    return out;
  };
  // The first free place on a page for something of this size, or nothing.
  const spot = (size, boxes, o) => {
    const xs = [M, ...boxes.map((b) => b.x + b.w + G)], ys = [M, ...boxes.map((b) => b.y + b.h + G)].sort((a, b) => a - b);
    for (const y of ys) { if (y + o.h > size[1] - M + 0.5) break; for (const x of xs) if (x + o.w <= size[0] - M + 0.5 && !boxes.some((b) => hits({ x, y, w: o.w, h: o.h }, b, G - 1))) return { x, y }; }
    return null;
  };
  // `was` became `now`. Pictures it runs into move down, those that find no room are given back in `over`. What it already lay on stays.
  const grow = (size, others, was, now, edge = 8) => {
    const k = Math.min(1, (size[0] - 2 * edge) / now.w, (size[1] - 2 * edge) / now.h), me = { w: now.w * k, h: now.h * k };
    me.x = Math.min(Math.max(now.x, edge), Math.max(edge, size[0] - edge - me.w)); me.y = Math.min(Math.max(now.y, edge), Math.max(edge, size[1] - edge - me.h));
    // Pictures before this one keep their place: this one gives way to them, or stays a little smaller.
    const near = others.filter((o) => !hits(o, was)), above = near.filter((o) => o.y + o.h / 2 < was.y), left = near.filter((o) => !above.includes(o) && o.y < was.y + was.h / 2 && o.x + o.w / 2 < was.x); let kk = k;
    const t = { ...me }, up = above.filter((o) => hits(t, o)); if (up.length) t.y = Math.max(...up.map((o) => o.y + o.h)) + edge;
    const by = left.filter((o) => hits(t, o)); if (by.length) t.x = Math.max(...by.map((o) => o.x + o.w)) + edge;
    if (up.length || by.length) { const q = Math.min(1, (size[1] - edge - t.y) / me.h, (size[0] - edge - t.x) / me.w); if (q * me.h >= was.h * 0.98) { Object.assign(me, { x: t.x, y: t.y, w: me.w * q, h: me.h * q }); kk = k * q; } }
    const fixed = [me], moves = [], over = [];
    for (const o of [...others].filter((q) => !hits(q, was)).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const p = { ...o }; for (let n = 0; n < 200; n++) { const l = fixed.filter((f) => hits(p, f, f === me && p.y === o.y ? 0 : edge - 1)); if (!l.length) break; p.y = Math.max(...l.map((f) => f.y + f.h)) + edge; }
      if (p.y !== o.y && p.y + p.h > size[1] - edge + 0.5) { over.push(o); continue; }
      if (p.y !== o.y) moves.push(p); fixed.push(p);
    }
    return { k: kk, me, moves, over };
  };
  return { M, G, hits, cap, rows, place, spot, grow };
})();
if (typeof module !== "undefined") module.exports = Flow;
