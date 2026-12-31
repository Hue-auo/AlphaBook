// The page's side of making a picture larger: progress, stopping, and a part of the old picture so that faint lines stay.
"use strict";
const Upscale = ({ T, h }) => {
  const MOST = 640 * 640; let has = null, base = "kit/";
  const ready = async () => (has ??= !!(await fetch(base + "sr.onnx", { method: "HEAD" }).then((r) => r.ok, () => false)));
  const run = (pic) => new Promise((ok, no) => {
    const w = pic.width, k = pic.height, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }); c.width = w; c.height = k; g.drawImage(pic, 0, 0); const px = g.getImageData(0, 0, w, k).data;
    let clear = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break; }
    if (clear) { const b = document.createElement("canvas"); b.width = w; b.height = k; const q = b.getContext("2d"); q.fillStyle = "#fff"; q.fillRect(0, 0, w, k); q.drawImage(pic, 0, 0); px.set(q.getImageData(0, 0, w, k).data); }
    const o = document.createElement("canvas"), og = o.getContext("2d"); o.width = w * 4; o.height = k * 4;
    const bar = h("i"), say = h("span", { role: "status" }, T("準備中", "Getting ready")), t0 = performance.now(), W = new Worker("upscale-worker.js");
    const d = h("div", { class: "veil" }, h("div", { class: "card upcard", role: "dialog", "aria-label": T("AI 放大", "AI upscaling") }, h("b", {}, T("AI 放大圖片", "Making the picture larger")), say, h("div", { class: "upbar" }, bar), h("small", {}, T("全程在這台裝置上執行，不會上傳。", "All of it runs on this device; nothing is uploaded.")), h("div", { class: "end" }, h("button", { type: "button", onclick: () => stop(null) }, T("取消", "Cancel")))));
    const stop = (v, e) => { W.terminate(); d.remove(); if (e) no(e); else ok(v); };
    W.onerror = (e) => stop(null, new Error(e.message || "worker"));
    W.onmessage = (e) => {
      const m = e.data; if (m.error) return stop(null, new Error(T("無法放大這張圖片", "This picture could not be made larger")));
      if (!m.end) { og.putImageData(new ImageData(m.out, m.w, m.h), m.x, m.y); bar.style.width = m.done * 100 + "%"; const left = ((performance.now() - t0) / m.done) * (1 - m.done) / 1000; say.textContent = m.done < 1 ? T(`完成 ${Math.round(m.done * 100)}%，約剩 ${Math.max(1, Math.round(left))} 秒`, `${Math.round(m.done * 100)}% done, about ${Math.max(1, Math.round(left))} s left`) : ""; return; }
      const f = Math.min(1, 2600 / Math.max(o.width, o.height)), r = document.createElement("canvas"), q = r.getContext("2d"); r.width = Math.round(o.width * f); r.height = Math.round(o.height * f); q.imageSmoothingQuality = "high";
      q.drawImage(o, 0, 0, r.width, r.height); o.width = 0; q.globalAlpha = 0.22; q.drawImage(pic, 0, 0, r.width, r.height); q.globalAlpha = 1;
      if (clear) { q.globalCompositeOperation = "destination-in"; q.drawImage(pic, 0, 0, r.width, r.height); }
      r.toBlob((b) => (b ? stop({ blob: b, ext: clear ? "png" : "jpg" }) : stop(null, new Error("picture"))), clear ? "image/png" : "image/jpeg", 0.93);
    };
    document.body.append(d); W.postMessage({ base: new URL(base, location.href).href, w, h: k, rgba: px }, [px.buffer]);
  });
  return { ready, run, MOST, set base(v) { base = v; has = null; } };
};
