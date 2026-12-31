// Handwriting becomes text on this device, without a network: PP-OCRv5 (Apache-2.0) in ONNX Runtime
// Web (MIT). The strokes are drawn black on white, line by line, so ruled paper never disturbs.
"use strict";
const Reader = (() => {
  let base = "kit/", ko = null, w = null, n = 0; const wait = new Map(), NEEDS = ["ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm", "ocr.onnx", "ocr.yml", "ocr-ko.onnx", "ocr-ko.yml"];
  const fail = (e) => { for (const q of wait.values()) q.no(e); wait.clear(); w?.terminate(); w = null; };
  const read = (k, e) => new Promise((ok, no) => {
    if (!w) { w = new Worker("read-worker.js"); w.onmessage = ({ data: m }) => { const q = wait.get(m.id); wait.delete(m.id); if (m.e) q?.no(Object.assign(new Error(m.e), { status: m.status })); else q?.ok(m.r); }; w.onerror = (x) => fail(new Error(x.message || "worker")); }
    const p = e.getContext("2d").getImageData(0, 0, e.width, e.height); wait.set(++n, { ok, no }); w.postMessage({ id: n, k, p, base: new URL(base, location.href).href, ko: ko && new URL(ko, location.href).href }, [p.data.buffer]);
  });
  // The memory of the models goes back to the device; the next reading starts them again.
  const rest = () => { if (w && !wait.size) { w.terminate(); w = null; } };
  // One line of signs as a picture 48 high: the hand's slope is taken out, the pen is as thick as in print.
  const picture = (signs) => {
    const c = signs.map((g) => [(g.a + g.c) / 2, (g.b + g.d) / 2]), n = c.length, mx = c.reduce((a, q) => a + q[0], 0) / n, my = c.reduce((a, q) => a + q[1], 0) / n, xx = c.reduce((a, q) => a + (q[0] - mx) ** 2, 0), k = n > 3 ? Ink.clamp(c.reduce((a, q) => a + (q[0] - mx) * (q[1] - my), 0) / xx, -0.35, 0.35) : 0;
    const lines = signs.flatMap((g) => g.l.map((o) => o.q.map((q) => [q[0], q[1] - k * (q[0] - mx)]))); let a = 1e9, b = 1e9, r = -1e9, d = -1e9; for (const l of lines) for (const q of l) { a = Math.min(a, q[0]); r = Math.max(r, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[1]); }
    const H = 48, z = 38 / Math.max(12, d - b), W = Math.min(3200, Math.ceil((r - a) * z) + 20), e = document.createElement("canvas"); e.width = Math.max(48, W); e.height = H; const g = e.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, e.width, H); g.translate(10 - a * z, 5 + (38 - (d - b) * z) / 2 - b * z); g.scale(z, z); g.lineCap = g.lineJoin = "round"; g.lineWidth = 2.6 / z; for (const l of lines) { g.beginPath(); l.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); if (l.length === 1) g.lineTo(l[0][0] + 0.1, l[0][1]); g.stroke(); } return e;
  };
  const HANGUL = /[\uac00-\ud7a3]/g;
  // The lines of these strokes from top to bottom: `{ text, p (how sure), box }`. `said(part)` tells the progress.
  const lines = async (items, said = () => {}) => {
    const w = Ink.written(items); if (!w) return []; const out = [], l = w.lines.map((g) => g.sort((u, v) => u.a - v.a)).sort((u, v) => u[0].b + u[0].d - v[0].b - v[0].d);
    for (const [i, g] of l.entries()) {
      const e = picture(g); let r = await read("zh", e); if (r.p < 0.75 && ko !== "") { const q = await read("ko", e).catch(() => null); if (q && q.p > r.p && (q.t.match(HANGUL) || []).length) r = q; }
      if (r.t) out.push({ text: r.t, p: r.p, box: [Math.min(...g.map((s) => s.a)), Math.min(...g.map((s) => s.b)), Math.max(...g.map((s) => s.c)), Math.max(...g.map((s) => s.d))] }); said((i + 1) / l.length); await new Promise((ok) => setTimeout(ok));
    }
    return out;
  };

  // The sentences that say most, in their order: every sentence is compared with all others (TextRank)
  // by pairs of characters, so it works for any language and invents nothing.
  const gist = (text, part = 0.3) => {
    // A printed line that ends in the middle of a sentence goes on in the next one.
    text = text.replace(/([^\n]{18,}[^\s。！？!?.:：；;])\n(?=\S)/g, (_, a) => a + (/[\x20-\x7e]$/.test(a) ? " " : "")); const s = text.split(/(?<=[。！？!?；;])|(?<=\.)\s+|\n+/).map((x) => x.trim()).filter((x) => x.replace(/[\d\s.,%]/g, "").length > 3); if (s.length < 4) return s;
    const bag = s.map((x) => { const t = x.toLowerCase().replace(/[\s\p{P}]/gu, ""), m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; }), df = new Map(); for (const m of bag) for (const k of m.keys()) df.set(k, (df.get(k) || 0) + 1);
    const idf = (k) => Math.log(1 + s.length / df.get(k)), len = bag.map((m) => Math.sqrt([...m].reduce((a, [k, v]) => a + (v * idf(k)) ** 2, 0)) || 1), sim = s.map((_, i) => s.map((_, j) => { if (i === j) return 0; let a = 0; for (const [k, v] of bag[i]) { const u = bag[j].get(k); if (u) a += v * u * idf(k) ** 2; } return a / (len[i] * len[j]); })), sum = sim.map((r) => r.reduce((a, b) => a + b, 0) || 1);
    let r = s.map(() => 1 / s.length); for (let n = 0; n < 40; n++) r = r.map((_, i) => 0.15 / s.length + 0.85 * r.reduce((a, v, j) => a + (sim[j][i] / sum[j]) * v, 0)); const cue = s.map((x) => (/重點|注意|因此|所以|結論|定義|必須|關鍵|重要|definition|therefore|important|must|key|結論|つまり|重要|따라서|중요/i.test(x) ? 1.35 : 1) * Math.min(1, [...x].length / 14)), order = s.map((_, i) => i).sort((i, j) => r[j] * cue[j] - r[i] * cue[i]), take = [];
    for (const i of order) { if (take.length >= Math.max(3, Math.ceil(s.length * part))) break; if (take.every((j) => sim[i][j] < 0.6)) take.push(i); } return take.sort((a, b) => a - b).map((i) => s[i]);
  };
  return { NEEDS, lines, gist, picture, get base() { return base; }, set base(v) { if (base !== v) { base = v; if (!wait.size) { w?.terminate(); w = null; } } }, set ko(v) { ko = v; }, get loaded() { return !!w; }, rest };
})();
if (typeof module !== "undefined") module.exports = Reader;
