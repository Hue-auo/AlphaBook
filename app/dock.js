// The strip of the tool in use: held anywhere it goes with the finger, a small ball in the middle, a bar again near an edge.
"use strict";
const Dock = ({ sheet, strip, edge, setEdge, before }) => {
  let s = null, ate = false;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const long = () => { const r = strip(); if (!r) return; r.classList.toggle("long", r.scrollWidth > r.clientWidth + 2 || r.scrollHeight > r.clientHeight + 2); };
  const zone = (x, y, b) => { const l = [["l", x - b.left], ["r", b.right - x], ["t", y - b.top], ["b", b.bottom - y]].sort((p, q) => p[1] - q[1])[0], near = Math.min(96, Math.min(b.width, b.height) * 0.2); return { edge: l[0], near: l[1] < near }; };
  const clear = (r) => { r.classList.remove("held", "ball"); for (const k of ["left", "top", "right", "bottom", "transform"]) r.style[k] = ""; };
  const place = (x, y) => {
    const r = strip(); if (!r) return;
    const b = sheet().getBoundingClientRect(), q = zone(x, y, b); s.to = q.edge;
    r.classList.add("held"); r.classList.toggle("ball", !q.near); if (q.near) r.dataset.edge = q.edge;
    const w = r.offsetWidth / 2 + 6, h = r.offsetHeight / 2 + 6, lim = (v, m, n) => (n < m * 2 ? n / 2 : Math.min(Math.max(v, m), n - m));
    r.style.right = r.style.bottom = "auto"; r.style.transform = "translate(-50%,-50%)";
    r.style.left = lim(x - b.left, w, b.width) + "px"; r.style.top = lim(y - b.top, h, b.height) + "px";
  };
  addEventListener("pointermove", (e) => {
    if (!s || e.pointerId !== s.id) return;
    if (!s.moved) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) return; s.moved = ate = true; before(); try { strip()?.setPointerCapture(s.id); } catch {} }
    e.preventDefault(); place(e.clientX, e.clientY);
  });
  const end = (e) => {
    if (!s || e.pointerId !== s.id) return; const q = s; s = null; if (!q.moved) return;
    const r1 = strip(); if (!r1) { ate = false; return; }
    const a = r1.getBoundingClientRect(), to = e.type === "pointerup" ? (q.to || q.was) : q.was, ball = r1.classList.contains("ball");
    clear(r1); setEdge(to); long();
    const n = strip(); if (n && !still()) { const b = n.getBoundingClientRect(); n.animate([{ translate: `${a.left + a.width / 2 - b.left - b.width / 2}px ${a.top + a.height / 2 - b.top - b.height / 2}px`, scale: ball ? "0.35" : "1", opacity: 0.8 }, { translate: "0 0", scale: "1", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.22,.9,.3,1)" }); }
    navigator.vibrate?.(6); setTimeout(() => { ate = false; }, 60);
  };
  addEventListener("pointerup", end); addEventListener("pointercancel", end);
  const on = (r) => {
    if (r._dock) return; r._dock = true;
    r.addEventListener("pointerdown", (e) => { if (s || e.button || e.target.closest("input,select")) return; ate = false; s = { x: e.clientX, y: e.clientY, id: e.pointerId, was: edge(), moved: false }; });
    r.addEventListener("click", (e) => { if (ate) { e.stopPropagation(); e.preventDefault(); ate = false; } }, true);
  };
  return { on, long };
};
