// A note as an editable PowerPoint file: typed text as text, writing as curves, the paper behind it as one picture.
"use strict";
const SlidesOut = ({ store, flat, one }) => {
  const K = 0.75, SIZE = { h1: 24, h2: 20, h3: 17, p: 15, ul: 15, ol: 15, todo: 15 }, PLAIN = new Set(Object.keys(SIZE)), hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : d);
  const canvas = async (p, b, draw) => { const s = 2.5, c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b[2] * s)); c.height = Math.max(1, Math.round(b[3] * s)); const g = c.getContext("2d"); g.scale(s, s); g.translate(-b[0], -b[1]); await draw(g); const blob = await new Promise((ok) => c.toBlob(ok, "image/png")); c.width = 0; return { blob, x: b[0] * K, y: b[1] * K, w: b[2] * K, h: b[3] * K }; };
  // Only text that PowerPoint can hold as text; formulas, tables and code stay pictures.
  const typed = (s, ink) => {
    const l = s.pk?.p === "text" ? s.pk.d?.blocks : null; if (!l?.length || !l.every((b) => PLAIN.has(b.t) && (b.r || []).every((r) => !r.m && !r.k))) return null;
    const runs = []; let n = 0; l.forEach((b, i) => { const z = SIZE[b.t] * K, bold = /^h/.test(b.t); n = b.t === "ol" ? n + 1 : 0; const sign = "    ".repeat(b.in || 0) + (b.t === "ul" ? "•  " : b.t === "ol" ? `${n}.  ` : b.t === "todo" ? (b.done ? "☑  " : "☐  ") : ""); if (i) runs.push({ s: "\n", size: z }); if (sign) runs.push({ s: sign, size: z, b: bold }); for (const r of b.r || []) runs.push({ s: r.s || "", b: bold || !!r.b, i: !!r.i, u: !!r.u, size: z, c: hex(r.c, ink) }); });
    return { t: "x", x: s.x * K, y: s.y * K, w: s.w * K, h: s.h * K, runs, size: 11, c: ink };
  };
  const item = (s, ink) => {
    if (s.t === "s" && s.k !== "tape") { const p = []; for (const q of Ink.points(s)) p.push(q[0] * K, q[1] * K, s.k === "marker" || s.d ? 0.5 : q[2]); return p.length ? { t: "s", p, w: s.w * K, c: hex(s.c, ink), o: s.k === "marker" ? 0.4 : 1, k: s.k === "marker" ? "marker" : "pen", own: s } : null; }
    if (s.t === "x" && s.text && !s.a) return { t: "x", x: s.x * K, y: s.y * K, w: s.w * K, h: s.h * K, text: s.text, size: (s.size || 17) * K, c: hex(s.c, ink), b: !!s.b, i: !!s.i, u: !!s.u, a: s.align === "center" ? "c" : s.align === "right" ? "r" : "l" };
    if (s.t === "i") { const t = typed(s, ink); if (t && !s.a) return t; if (/\.(png|jpe?g)$/i.test(s.f || "") && !s.cut && !s.turn && !s.flip && !s.pk) return { t: "i", x: s.x * K, y: s.y * K, w: s.w * K, h: s.h * K, f: s.f, r: ((s.a || 0) * 180) / Math.PI }; }
    return { t: "own", own: s };
  };
  return async (note, ids, { signal, told } = {}) => {
    const pages = [];
    for (const id of ids) {
      if (signal && signal.aborted) throw signal.reason !== undefined ? signal.reason : Object.assign(new Error("Aborted"), { name: "AbortError" });
      const p = await store.page(note.id, id); if (!p) continue; const ink = Ink.dark(p) ? "#e8ecf1" : "#1d2530", items = Ink.order(p).map((s) => item(s, ink)).filter(Boolean), plain = p.paper === "blank" && !p.bg;
      pages.push({ size: p.size.map((x) => x * K), colour: hex(p.tint, "#ffffff"), items: plain ? items : [{ t: "back" }, ...items], page: p });
    }
    return PptxOut().make({ title: note.title, pages, signal, told, file: (f) => store.file(note.id, f), picture: async (q, l) => {
      const p = q.page, own = l.map((x) => x.own).filter(Boolean);
      if (l.some((x) => x.t === "back")) { const c = await flat(p); if (own.length) { const g = c.getContext("2d"); g.save(); g.scale(c.width / p.size[0], c.height / p.size[1]); for (const s of own) await one(g, s, note); g.restore(); } const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)); c.width = c.height = 0; return { blob, x: 0, y: 0, w: p.size[0] * K, h: p.size[1] * K }; }
      const b = own.map((s) => Ink.box(s)); if (!b.length) return null; const x0 = Math.min(...b.map((v) => v[0])) - 4, y0 = Math.min(...b.map((v) => v[1])) - 4, x1 = Math.max(...b.map((v) => v[2])) + 4, y1 = Math.max(...b.map((v) => v[3])) + 4;
      return canvas(p, [x0, y0, x1 - x0, y1 - y0], async (g) => { for (const s of own) await one(g, s, note); });
    } });
  };
};
