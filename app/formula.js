// Formulas: LaTeX is typed, seen at once, and put on the page as a sharp picture that remembers its source.
"use strict";
const Formula = ({ T, h, icon, say, need = async () => "tex/" }) => {
  let ready = null;
  const load = () => (ready ||= need().then((base) => new Promise((ok, no) => {
    if (base == null) { ready = null; return no(new Error(T("需要 LaTeX 套件", "The LaTeX add-on is needed"))); }
    window.MathJax = { startup: { typeset: false }, options: { enableMenu: false }, svg: { fontCache: "none" }, tex: { packages: { "[+]": ["ams", "physics", "mhchem", "cancel", "color", "boldsymbol", "mathtools", "cases", "gensymb", "newcommand"] }, macros: { RR: "\\mathbb{R}", CC: "\\mathbb{C}", NN: "\\mathbb{N}", ZZ: "\\mathbb{Z}", QQ: "\\mathbb{Q}", unit: ["\\,\\mathrm{#1}", 1], SI: ["#1\\,\\mathrm{#2}", 2], ohm: "\\Omega" } } };
    const s = document.createElement("script"); s.src = base + "mathjax.js"; s.onload = () => MathJax.startup.promise.then(ok, no); s.onerror = () => { ready = null; no(new Error(T("無法載入公式引擎", "The formula engine did not load"))); }; document.head.append(s);
  })));
  // Never leaves a half typed formula without an answer: the fault is named and the last good picture stays.
  const svg = async (tex, display = true) => {
    await load(); MathJax.texReset(); const e = (await MathJax.tex2svgPromise(tex, { display })).querySelector("svg"), bad = e.querySelector("[data-mjx-error]"), odd = e.querySelector('[data-mml-node="merror"]');
    return { svg: e, fault: bad?.getAttribute("data-mjx-error") || (odd ? "error" : "") };
  };
  const fitted = (e, size, W, H) => { const b = e.viewBox.baseVal, w = (b.width / 1000) * size, t = (b.height / 1000) * size, k = Math.min(1, W / w, H / t); e.removeAttribute("width"); e.removeAttribute("height"); e.style.cssText = `width:${w * k}px;height:${t * k}px;flex:none`; };
  const draw = async (tex, size, color, k = 3) => {
    const { svg: e, fault } = await svg(tex); if (fault) throw new Error(fault);
    const b = e.viewBox.baseVal, w = Math.max(4, (b.width / 1000) * size), t = Math.max(4, (b.height / 1000) * size), pad = 2, f = Math.min(k, 4096 / Math.max(w, t));
    e.setAttribute("width", w); e.setAttribute("height", t); e.setAttribute("color", color); e.style.color = color; e.setAttribute("xmlns", "http://www.w3.org/2000/svg"); e.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    const i = new Image(); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(e)); await i.decode();
    const c = document.createElement("canvas"); c.width = Math.ceil((w + pad * 2) * f); c.height = Math.ceil((t + pad * 2) * f); c.getContext("2d").drawImage(i, pad * f, pad * f, w * f, t * f);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png")); const o = { blob, w: c.width / f, h: c.height / f }; c.width = 0; return o;
  };
  const SETS = [
    [T("常用", "Common"), ["\\frac{▢}{▢}", "▢^{▢}", "▢_{▢}", "\\sqrt{▢}", "\\sqrt[▢]{▢}", "\\sum_{▢}^{▢}", "\\int_{▢}^{▢}", "\\lim_{▢ \\to ▢}", "\\left( ▢ \\right)", "\\left| ▢ \\right|", "\\vec{▢}", "\\hat{▢}", "\\bar{▢}", "\\pm", "\\times", "\\cdot", "\\div", "\\infty"]],
    [T("希臘", "Greek"), "alpha beta gamma delta epsilon varepsilon zeta eta theta lambda mu nu xi pi rho sigma tau phi varphi chi psi omega Gamma Delta Theta Lambda Sigma Phi Psi Omega".split(" ").map((x) => "\\" + x)],
    [T("關係", "Relations"), ["=", "\\neq", "\\approx", "\\equiv", "\\leq", "\\geq", "\\ll", "\\gg", "\\sim", "\\propto", "\\in", "\\notin", "\\subset", "\\subseteq", "\\cup", "\\cap", "\\forall", "\\exists", "\\to", "\\Rightarrow", "\\Leftrightarrow", "\\mapsto", "\\perp", "\\parallel"]],
    [T("微積分", "Calculus"), ["\\frac{d▢}{d▢}", "\\frac{\\partial ▢}{\\partial ▢}", "\\nabla", "\\int", "\\iint", "\\iiint", "\\oint", "\\prod_{▢}^{▢}", "\\dot{▢}", "\\ddot{▢}", "\\mathcal{L}\\{ ▢ \\}", "\\mathcal{F}\\{ ▢ \\}", "\\left. ▢ \\right|_{▢}^{▢}"]],
    [T("矩陣", "Matrices"), ["\\begin{pmatrix} ▢ & ▢ \\\\ ▢ & ▢ \\end{pmatrix}", "\\begin{bmatrix} ▢ & ▢ \\\\ ▢ & ▢ \\end{bmatrix}", "\\begin{vmatrix} ▢ & ▢ \\\\ ▢ & ▢ \\end{vmatrix}", "\\begin{cases} ▢ & ▢ \\\\ ▢ & ▢ \\end{cases}", "\\begin{aligned} ▢ &= ▢ \\\\ &= ▢ \\end{aligned}", "\\cdots", "\\vdots", "\\ddots", "\\det", "^{T}", "^{-1}"]],
    [T("理工", "Science"), ["\\SI{▢}{▢}", "\\ohm", "\\ce{H2O}", "\\ce{A + B -> C}", "\\ce{A <=> B}", "\\ce{SO4^2-}", "\\ce{^{235}_{92}U}", "\\ket{▢}", "\\bra{▢}", "\\braket{▢}{▢}", "\\hbar", "\\angle ▢^\\circ", "j\\omega", "\\vb{▢}", "\\curl", "\\divergence", "\\cancel{▢}", "\\boxed{▢}"]],
  ];
  const SNIPS = [[/(?:([A-Za-z0-9]+|\([^()]*\)))?\/\/$/, (m) => `\\frac{${(m[1] || "▢").replace(/^\((.*)\)$/, "$1")}}{▢}`], [/->$/, () => "\\to "], [/=>$/, () => "\\Rightarrow "], [/!=$/, () => "\\neq "], [/<=$/, () => "\\leq "], [/>=$/, () => "\\geq "], [/\+-$/, () => "\\pm "], [/(^|[^\\a-zA-Z])oo$/, (m) => m[1] + "\\infty "]];
  const ALL = [...new Set(SETS.flatMap((s) => s[1]).concat(["\\text{▢}", "\\mathbf{▢}", "\\mathbb{▢}", "\\mathcal{▢}", "\\overline{▢}", "\\underline{▢}", "\\underbrace{▢}_{▢}", "\\overbrace{▢}^{▢}", "\\binom{▢}{▢}", "\\log", "\\ln", "\\sin", "\\cos", "\\tan", "\\arcsin", "\\arccos", "\\arctan", "\\exp", "\\max", "\\min", "\\begin{align} ▢ &= ▢ \\end{align}", "\\begin{array}{cc} ▢ & ▢ \\end{array}", "\\qquad", "\\quad", "\\ldots", "\\therefore", "\\because", "\\left[ ▢ \\right]", "\\left\\{ ▢ \\right\\}"]))].filter((x) => x[0] === "\\");
  // `was`: { tex, size, color }; gives the same back, or nothing.
  const open = (was = {}) => new Promise((done) => {
    let size = was.size || 26, color = was.color || "#1d2530", set = 0, n = 0, picked = 0, undone = false;
    const t = h("textarea", { class: "texin", rows: 3, spellcheck: false, autocapitalize: "off", autocomplete: "off", "aria-label": "LaTeX" }), see = h("div", { class: "texsee", "aria-live": "polite" }), fault = h("small", { class: "texfault", role: "status" }), tabs = h("div", { class: "gradetabs", role: "tablist" }), keys = h("div", { class: "texkeys" }), more = h("div", { class: "texmore", role: "listbox", hidden: true }), d = h("div", { class: "veil", onclick: (e) => e.target === d && end() });
    const end = (r) => { d.remove(); done(r); };
    const hole = (from) => { const i = t.value.indexOf("▢", from), j = i < 0 ? t.value.indexOf("▢") : i; if (j < 0) return false; t.setSelectionRange(j, j + 1); return true; };
    const type = (x, a = t.selectionStart, b = t.selectionEnd) => { t.focus(); t.setSelectionRange(a, b); if (!document.execCommand("insertText", false, x)) t.setRangeText(x, a, b, "end"); if (x.includes("▢")) hole(a); show(); };
    const show = async () => {
      const i = ++n, x = t.value.trim(); if (!x) { see.replaceChildren(); fault.textContent = ""; return; }
      try { const r = await svg(x.replace(/▢/g, "\\square ")); if (i !== n) return; fault.textContent = r.fault ? (r.fault === "error" ? T("算式不完整", "The formula is not complete") : r.fault) : ""; if (!r.fault) { fitted(r.svg, 27, 520, 200); see.replaceChildren(r.svg); } see.classList.toggle("old", !!r.fault); } catch (e) { if (i === n) fault.textContent = String(e?.message || e); }
    };
    const word = () => /\\([a-zA-Z]*)$/.exec(t.value.slice(0, t.selectionStart));
    const offer = () => { const m = word(), l = m && m[1] ? ALL.filter((x) => x.slice(1).toLowerCase().startsWith(m[1].toLowerCase()) && x !== m[0]).slice(0, 7) : []; more.hidden = !l.length; picked = 0; more.replaceChildren(...l.map((x, i) => h("button", { type: "button", role: "option", class: i ? "" : "on", onpointerdown: (e) => { e.preventDefault(); take(x); } }, x.replace(/▢/g, "·")))); more.list = l; };
    const take = (x) => { const m = word(), b = t.selectionStart; type(/[a-z]$/i.test(x) ? x + " " : x, b - (m?.[0].length || 0), b); more.hidden = true; };
    t.addEventListener("input", (e) => { if (e.inputType === "insertText" && !undone) { const a = t.selectionStart, left = t.value.slice(0, a); for (const [r, f] of SNIPS) { const m = r.exec(left); if (m) { type(f(m), a - m[0].length, a); break; } } } undone = e.inputType?.startsWith("history"); offer(); show(); });
    t.addEventListener("keydown", (e) => {
      const at = e.altKey && !e.ctrlKey && /^Digit([1-9])$/.exec(e.code); if (at && SETS[at[1] - 1]) { e.preventDefault(); set = at[1] - 1; board(); return; }
      if (!more.hidden && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); picked = (picked + (e.key === "ArrowDown" ? 1 : -1) + more.list.length) % more.list.length; [...more.children].forEach((b, i) => b.classList.toggle("on", i === picked)); return; }
      if (e.key === "Tab" || (e.key === "Enter" && !more.hidden && !e.ctrlKey)) { if (!more.hidden) { e.preventDefault(); take(more.list[picked]); return; } if (hole(t.selectionEnd)) e.preventDefault(); return; }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ok(); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!more.hidden) more.hidden = true; else end(); }
      const pair = { "{": "}", "(": ")", "[": "]" }[e.key]; if (pair && !e.ctrlKey && t.selectionStart === t.selectionEnd && !/\\$/.test(t.value.slice(0, t.selectionStart))) { e.preventDefault(); const a = t.selectionStart; type(e.key + pair); t.setSelectionRange(a + 1, a + 1); }
      else if ("})]".includes(e.key) && t.value[t.selectionStart] === e.key && t.selectionStart === t.selectionEnd) { e.preventDefault(); t.setSelectionRange(t.selectionStart + 1, t.selectionStart + 1); }
    });
    const board = () => { tabs.replaceChildren(...SETS.map(([w], i) => h("button", { type: "button", role: "tab", "aria-selected": String(i === set), class: i === set ? "on" : "", onclick: () => { set = i; board(); } }, w))); keys.replaceChildren(...SETS[set][1].map((x) => { const b = h("button", { type: "button", "aria-label": x.replace(/▢/g, " "), title: x.replace(/▢/g, " "), onclick: () => type(/[a-z]$/i.test(x) ? x + " " : x) }); svg(x.replace(/▢/g, "\\square "), false).then((r) => { fitted(r.svg, 17, 52, 38); b.replaceChildren(r.svg); }).catch(() => { b.textContent = x; }); return b; })); };
    const num = h("input", { type: "number", min: 8, max: 200, value: size, "aria-label": T("字級", "Font size"), onchange: () => { size = Math.min(200, Math.max(8, +num.value || 26)); num.value = size; } });
    const ok = async () => { const tex = t.value.replace(/▢/g, "").trim(); if (!tex) return end(); try { const r = await svg(tex); if (r.fault) { fault.textContent = r.fault === "error" ? T("算式不完整", "The formula is not complete") : r.fault; return; } } catch (e) { fault.textContent = String(e?.message || e); return; } end({ tex, size, color }); };
    t.value = was.tex || "";
    d.append(h("form", { class: "card texcard", role: "dialog", "aria-label": T("公式", "Formula"), onsubmit: (e) => { e.preventDefault(); ok(); } },
      h("div", { class: "top" }, h("b", {}, T("公式", "Formula")), h("button", { type: "button", class: "b", title: T("複製 LaTeX", "Copy LaTeX"), "aria-label": T("複製 LaTeX", "Copy LaTeX"), onclick: () => navigator.clipboard?.writeText(t.value).then(() => say(T("已複製 LaTeX", "LaTeX copied"))) }, icon("copy")), h("button", { type: "button", class: "b", title: T("關閉", "Close"), "aria-label": T("關閉", "Close"), onclick: () => end() }, icon("close"))),
      see, h("div", { class: "texbox" }, t, more), fault, tabs, keys,
      h("div", { class: "end" }, h("label", { class: "line2" }, h("span", {}, T("字級", "Size")), num), h("button", { type: "button", onclick: () => end() }, T("取消", "Cancel")), h("button", { class: "main" }, was.tex ? T("更新", "Update") : T("插入", "Insert")))));
    document.body.append(d); board(); show(); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
  });
  return { open, draw, svg };
};
