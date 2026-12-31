// Cutting a picture: what is cut away stays in the file and can be brought back.
"use strict";
const Crop = ({ T, h }) => (pic, cut, done) => {
  const W = Math.min(innerWidth - 56, 760), H = Math.min(innerHeight - 200, 640), k = Math.min(W / pic.width, H / pic.height, 4), w = pic.width * k, t = pic.height * k;
  let r = cut ? [...cut] : [0, 0, 1, 1], on = null;
  const c = h("canvas", { width: Math.round(w * 1.5), height: Math.round(t * 1.5), style: `width:${w}px;height:${t}px` }), f = h("div", { class: "cropbox" }, ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((n) => h("i", { class: "h " + n, "data-h": n })));
  c.getContext("2d").drawImage(pic, 0, 0, c.width, c.height);
  const box = h("div", { class: "cropper", style: `width:${w}px;height:${t}px` }, c, f), show = () => { f.style.left = r[0] * w + "px"; f.style.top = r[1] * t + "px"; f.style.width = r[2] * w + "px"; f.style.height = r[3] * t + "px"; };
  const min = Math.min(0.5, 32 / Math.min(w, t)), lim = (v, a, b) => Math.min(Math.max(v, a), b);
  box.addEventListener("pointerdown", (e) => { if (on) return; const n = e.target.dataset?.h || (e.target === f ? "move" : ""); if (!n) return; e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch {} on = { id: e.pointerId, n, x: e.clientX, y: e.clientY, r: [...r] }; });
  box.addEventListener("pointermove", (e) => {
    if (!on || e.pointerId !== on.id) return; const dx = (e.clientX - on.x) / w, dy = (e.clientY - on.y) / t; let [x, y, a, b] = on.r, x2 = x + a, y2 = y + b;
    if (on.n === "move") { x = lim(x + dx, 0, 1 - a); y = lim(y + dy, 0, 1 - b); x2 = x + a; y2 = y + b; }
    else { if (on.n.includes("w")) x = lim(x + dx, 0, x2 - min); if (on.n.includes("e")) x2 = lim(x2 + dx, x + min, 1); if (on.n.includes("n")) y = lim(y + dy, 0, y2 - min); if (on.n.includes("s")) y2 = lim(y2 + dy, y + min, 1); }
    r = [x, y, x2 - x, y2 - y]; show();
  });
  for (const n of ["pointerup", "pointercancel"]) box.addEventListener(n, (e) => { if (on && e.pointerId === on.id) on = null; });
  const d = h("div", { class: "veil" }, h("div", { class: "card cropcard", role: "dialog", "aria-label": T("裁切圖片", "Crop the picture") }, h("b", {}, T("裁切圖片", "Crop the picture")), box,
    h("div", { class: "end" }, h("button", { type: "button", onclick: () => { r = [0, 0, 1, 1]; show(); } }, T("還原整張", "Whole picture")), h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")), h("button", { type: "button", class: "main", onclick: () => { d.remove(); done(r[2] > 0.995 && r[3] > 0.995 ? null : r); } }, T("完成", "Done")))));
  document.body.append(d); show();
};
