// Colour wheels: the ring with its square for choosing a colour, and the round field for tinting shadows, middle and lights.
"use strict";
const Wheel = (() => {
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const css = (H, s, v) => { const l = v * (1 - s / 2), q = l && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0; return `hsl(${H} ${q * 100}% ${l * 100}%)`; };
  const field = (size, word, press) => {
    const c = document.createElement("canvas"), k = Math.min(3, devicePixelRatio || 1); c.width = c.height = Math.round(size * k); c.className = "wheel"; c.style.width = c.style.height = size + "px"; c.setAttribute("role", "slider"); c.setAttribute("aria-label", word); c.tabIndex = 0;
    const to = (e, first) => { const r = c.getBoundingClientRect(); press(((e.clientX - r.left) / r.width) * size, ((e.clientY - r.top) / r.height) * size, first); };
    c.addEventListener("pointerdown", (e) => { e.preventDefault(); c.setPointerCapture(e.pointerId); to(e, true); });
    c.addEventListener("pointermove", (e) => { if (c.hasPointerCapture(e.pointerId)) to(e, false); });
    const g = c.getContext("2d"); g.scale(k, k); return [c, g];
  };
  const knob = (g, x, y, fill, r = 9) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke(); g.beginPath(); g.arc(x, y, r + 2, 0, TAU); g.lineWidth = 1; g.strokeStyle = "#0007"; g.stroke(); };
  const ring = (word, set, size = 236) => {
    const M = size / 2, R = M - 3, T = 25, a = (R - T - 7) / Math.SQRT2; let H = 0, s = 0, v = 0, part = "";
    const paint = () => {
      g.clearRect(0, 0, size, size); const q = g.createConicGradient(-Math.PI / 2, M, M); for (let i = 0; i <= 12; i++) q.addColorStop(i / 12, `hsl(${i * 30} 100% 50%)`);
      g.beginPath(); g.arc(M, M, R, 0, TAU); g.arc(M, M, R - T, 0, TAU, true); g.fillStyle = q; g.fill();
      const x = M - a, w = a * 2; g.save(); g.beginPath(); g.roundRect(x, x, w, w, 7); g.clip(); let l = g.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, "#fff"); l.addColorStop(1, `hsl(${H} 100% 50%)`); g.fillStyle = l; g.fillRect(x, x, w, w); l = g.createLinearGradient(0, x, 0, x + w); l.addColorStop(0, "#0000"); l.addColorStop(1, "#000"); g.fillStyle = l; g.fillRect(x, x, w, w); g.restore();
      const t = (H / 360) * TAU - Math.PI / 2; knob(g, M + Math.cos(t) * (R - T / 2), M + Math.sin(t) * (R - T / 2), `hsl(${H} 100% 50%)`, 10); knob(g, x + s * w, x + (1 - v) * w, css(H, s, v), 9);
    };
    const [c, g] = field(size, word, (x, y, first) => { const d = Math.hypot(x - M, y - M); if (first) part = d > R - T - 4 ? "ring" : "square"; if (part === "ring") H = ((Math.atan2(y - M, x - M) + Math.PI / 2) / TAU * 360 + 360) % 360; else { s = clamp((x - M + a) / (a * 2)); v = 1 - clamp((y - M + a) / (a * 2)); } paint(); set(H, s, v); });
    return { el: c, put: (h, a1, b1) => { H = h; s = a1; v = b1; paint(); } };
  };
  const puck = (word, get, set, size = 86) => {
    const M = size / 2, R = M - 5; let last = 0;
    const paint = () => {
      const [h, s] = get(); g.clearRect(0, 0, size, size); const q = g.createConicGradient(-Math.PI / 2, M, M); for (let i = 0; i <= 12; i++) q.addColorStop(i / 12, `hsl(${i * 30} 75% 52%)`);
      g.beginPath(); g.arc(M, M, R, 0, TAU); g.fillStyle = q; g.fill(); const m = g.createRadialGradient(M, M, 0, M, M, R); m.addColorStop(0, "#8b8f94"); m.addColorStop(1, "#8b8f9400"); g.fillStyle = m; g.fill();
      const t = (h / 360) * TAU - Math.PI / 2, d = (s / 100) * R; knob(g, M + Math.cos(t) * d, M + Math.sin(t) * d, s ? `hsl(${h} ${s}% 55%)` : "#8b8f94", 7);
    };
    const [c, g] = field(size, word, (x, y, first) => { const n = performance.now(); if (first && n - last < 320) { last = 0; set(get()[0], 0); paint(); return; } if (first) last = n; const d = Math.hypot(x - M, y - M); set(Math.round(((Math.atan2(y - M, x - M) + Math.PI / 2) / TAU * 360 + 360) % 360), Math.round(clamp(d / R) * 100)); paint(); });
    paint(); return { el: c, paint };
  };
  return { ring, puck, css };
})();
