// Figures of the subjects (calculation, plots, circuits, mechanics, diagrams, sketches): each comes from its add-on, stands on the page
// as a picture and keeps what it was made of, so that it can be opened again.
"use strict";
const Figures = ({ T, h: h0, icon, btn, menu, row, shut, say, packs, svgOf }) => {
  // Modules write `onClick` or `className` as well: here both mean the same.
  const h = (t, a, ...k) => h0(t, a && Object.fromEntries(Object.entries(a).map(([n, v]) => [/^on[A-Z]/.test(n) ? n.toLowerCase() : n === "className" ? "class" : n, v])) || {}, ...k);
  const KINDS = [
    ["live-calc", "sigma", T("計算與單位", "Calculation with units"), "calc", [T("計算與單位", "Calculation with units")]],
    ["plots", "adjust", T("函數圖形與物理", "Plots and physics"), "plot", [T("2D 函數圖形", "Function plot"), T("向量場與等高線", "Vector field and contours"), T("3D 曲面", "3D surface"), T("物理與光學圖", "Physics and optics"), T("統計圖", "Statistics")]],
    ["circuits", "bits", T("電路與訊號", "Circuits and signals"), "circuit", [T("電路圖", "Circuit"), T("邏輯與卡諾圖", "Logic and Karnaugh map"), T("數位波形", "Waveforms"), T("波德圖", "Bode plot")]],
    ["mechanics", "cube", T("力學與結構", "Mechanics and structures"), "mechanics", [T("自由體圖", "Free body diagram"), T("梁分析", "Beam"), T("桁架分析", "Truss"), T("斷面性質", "Section"), T("莫耳圓", "Mohr's circle"), T("2D 工程圖", "Engineering drawing"), T("機構簡圖", "Mechanism")]],
    ["diagrams", "shape", T("圖表與程式碼", "Diagrams and code"), "diagram", [T("流程圖與 UML", "Flowchart and UML"), T("資料結構示意", "Data structures"), T("程式碼", "Code"), T("邏輯與複雜度表", "Logic and complexity")]],
    ["sketch", "pen", T("草圖變工整圖", "Sketch to figure"), "sketch", [T("草圖變工整圖", "Sketch to figure")]],
    ["chemistry", "bits", T("化學", "Chemistry"), "chemistry", [T("分子結構", "Structure"), T("化學方程式", "Equation"), T("週期表與軌域", "Periodic table and orbitals"), T("滴定曲線與相圖", "Titration curves and phase diagrams"), T("製程流程圖", "Process diagram")]],
  ];
  const made = new Map(), makers = new Map(), glyph = (n) => { try { return icon(n); } catch { return icon("shape"); } };
  window.AlphaPack = (id, make) => { makers.set(id, make); };
  const tex = new Map(), formula = { svg: (t, big) => { const k = (big ? "D" : "I") + t; if (!tex.has(k)) { tex.set(k, ""); svgOf(t, big).then((r) => { if (r.svg) tex.set(k, r.svg.outerHTML); }).catch(() => {}); } return tex.get(k) || `<span>${t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</span>`; } };
  const load = (id) => { if (!made.has(id)) made.set(id, (async () => {
    const base = await packs.base(id), info = (await packs.list())[id]; if (!base) throw new Error(T("找不到套件", "The add-on is missing"));
    if (info.files.includes(`${id}.css`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = `${base}${id}.css`; document.head.append(l); }
    await new Promise((ok, no) => { const s = document.createElement("script"); s.src = `${base}${id}.js`; s.onload = ok; s.onerror = () => no(new Error(T("套件無法載入", "The add-on could not be loaded"))); document.head.append(s); });
    const make = makers.get(id); if (!make) throw new Error(T("套件無法載入", "The add-on could not be loaded")); return make({ T, h, icon: glyph, btn: (i, t, f, o = {}) => { const { id: i2, ...q } = o || {}; const b = h("button", { type: "button", class: "b " + (q.class || ""), title: t, "aria-label": t, onclick: f }, glyph(i)); if (i2) b.id = i2; return b; }, menu, row: (i, t, f) => h("button", { type: "button", class: "row", onclick: () => { shut(); f?.(); } }, glyph(i), h("span", {}, t)), shut, say, formula });
  })().catch((e) => { made.delete(id); throw e; })); return made.get(id); };
  const DAY = { "--bg": "#ffffff", "--float": "#ffffff", "--line": "#c9ced4", "--ink": "#1d2530", "--dim": "#66717d", "--accent": "#4C5E70", "--barbg": "#eef0f3", "--tabs": "#e3e6ea" };
  // On the page it is always as on paper: dark on white.
  const picture = async (id, d) => {
    let s = String((await load(id)).svg(d) || ""); s = s.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/g, (m, k) => DAY[k] || "#1d2530").replace(/currentColor/g, "#1d2530"); if (!/xmlns=/.test(s.slice(0, 400))) s = s.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const e = new DOMParser().parseFromString(s, "image/svg+xml").documentElement, vb = (e.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number), w = parseFloat(e.getAttribute("width")) && !/%/.test(e.getAttribute("width")) ? parseFloat(e.getAttribute("width")) : vb[2] || 480, t = parseFloat(e.getAttribute("height")) && !/%/.test(e.getAttribute("height")) ? parseFloat(e.getAttribute("height")) : vb[3] || 320; if (e.nodeName !== "svg") throw new Error(T("無法畫出這張圖", "This figure cannot be drawn"));
    e.setAttribute("width", w); e.setAttribute("height", t); const i = new Image(); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(e)); await i.decode();
    const k = Math.min(3, 3600 / Math.max(w, t)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(t * k)); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); const blob = await new Promise((ok) => c.toBlob(ok, "image/png")); c.width = 0; return { blob, w, h: t };
  };
  const finish = async (id, d) => { if (!d) return null; const p = await picture(id, d), q = JSON.parse(JSON.stringify(d)); delete q.still; let word = ""; try { word = String((await load(id)).text(d) || "").slice(0, 2000); } catch { /* only for searching */ } return { ...p, pk: { p: id, d: q }, word }; };
  const make = async (id, n = 0) => { if (!(await packs.need(id))) return null; const m = await load(id), i = m.insert[n] || m.insert[0]; return finish(id, await i.run()); };
  const again = async (pk) => { if (!(await packs.need(pk.p))) return null; return finish(pk.p, await (await load(pk.p)).edit(structuredClone(pk.d))); };
  const choose = (at, id, done) => { const k = KINDS.find((x) => x[0] === id); if (k[4].length === 1) return done(id, 0); menu(at, h("b", { class: "cap2" }, k[2]), ...k[4].map((w, i) => row(k[1], w, () => { shut(); done(id, i); }))); };
  return { KINDS, make, again, choose, h };
};
