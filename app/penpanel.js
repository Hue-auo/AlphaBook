// The settings of a tool, all built the same way: how it looks, its kinds, sliders, then switches.
"use strict";
const PenPanel = ({ T, h, icon, menu, shut, pen, keepPen, tools, kinds, shapes, marks, tapes, slips, style, paint, acts, openRing, clearPage }) => {
  const save = () => { keepPen(); tools(); };
  const head = (word, back) => h("div", { class: "head2 ph" }, back && h("button", { type: "button", class: "pback", "aria-label": T("返回", "Back"), onclick: back }, icon("back")), h("b", {}, word));
  const tiles = (l, on, pick) => h("div", { class: "ptiles", style: `--n:${Math.min(4, l.length)}` }, l.map(([k, n, w]) => h("button", { type: "button", class: k === on ? "on" : "", "aria-pressed": String(k === on), onclick: () => pick(k) }, icon(n), h("span", {}, w))));
  const slide = (word, v, [min, max, step], text, put, end) => { const o = h("output", {}, text(v)), i = h("input", { type: "range", min, max, step, value: v, "aria-label": word, oninput: () => { put(+i.value); o.textContent = text(+i.value); fill(); }, onchange: () => { keepPen(); end?.(); } }), fill = () => i.style.setProperty("--p", ((i.value - min) / (max - min)) * 100 + "%"); fill(); return h("div", { class: "pslide" }, h("div", {}, h("span", {}, word), o), i); };
  const flip = (word, v, put) => h("label", { class: "prow" }, h("span", {}, word), h("input", { type: "checkbox", class: "switch", role: "switch", checked: v, onchange: (e) => { put(e.target.checked); keepPen(); } }));
  const go = (word, fn, more) => h("button", { type: "button", class: "prow", onclick: fn }, h("span", {}, word), more && h("small", {}, more), icon("goto2"));
  const choose = (word, l, v, put) => h("label", { class: "prow" }, h("span", {}, word), h("select", { onchange: (e) => { put(e.target.value); keepPen(); } }, l.map(([k, w]) => h("option", { value: k, selected: k === v }, w))));
  const group = (...k) => h("div", { class: "pgroup" }, ...k), cap = (w) => h("div", { class: "pcap" }, w);
  const dots = (l, v, pick) => h("div", { class: "pdots" }, l.map((c) => h("button", { type: "button", class: "dot" + (c === v ? " on" : ""), style: `--c:${c}`, "aria-label": T("顏色 ", "Colour ") + c, onclick: () => pick(c) })));
  const dashes = (again) => h("div", { class: "pdash" }, [[0, T("實線", "Solid")], [1, T("虛線", "Dashed")], [2, T("點線", "Dotted")]].map(([v, w]) => h("button", { type: "button", class: (pen.dash || 0) === v ? "on" : "", "aria-label": w, title: w, onclick: () => { pen.dash = v; save(); again(); } }, h("i", { "data-d": v }))));
  // The very stroke the tool makes, drawn with the same code.
  const sample = () => { const c = h("canvas", { class: "psample", width: 640, height: 190 }); c.redo = () => { const g = c.getContext("2d"), s = style(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 640, 190); g.scale(2, 2); const ink = getComputedStyle(c).color, p = Array.from({ length: 70 }, (_, i) => { const u = i / 69; return [58 + u * 204, 48 - Math.sin(u * 6.1 - 0.5) * 22, s.k === "marker" || s.k === "tape" ? 0.5 : Math.min(1, Math.max(0.03, 0.5 + (0.12 + Math.sin(u * 3.1) * 0.72 - 0.5) * (pen.sense ?? 1))), i * 9]; }); paint(g, { ...s, t: "s", c: s.c === "#1d2530" ? ink : s.c, _p: p }); }; requestAnimationFrame(c.redo); return c; };
  const pct = (v) => Math.round(v * 100) + "%", px = (v) => (Math.round(v * 10) / 10).toString();
  const open = (at) => {
    const box = h("div", { class: "ppanel" }), put = (...k) => { box.replaceChildren(...k.flat(9).filter((x) => x != null && x !== false)); };
    const main = () => {
      const t = pen.tool;
      if (t === "marker") { const s = sample(); return put(head(T("螢光筆", "Highlighter")), s, slide(T("粗細", "Width"), pen.w.marker, [8, 40, 1], px, (v) => { pen.w.marker = v; s.redo(); }, tools), group(flip(T("畫成直線", "Draw straight lines"), !!pen.straight, (v) => { pen.straight = v; }))); }
      if (t === "eraser") { const c = h("div", { class: "prub" }, h("i", { style: `--r:${pen.eraser.r * 2}px` })); return put(head(T("橡皮擦", "Eraser")), c, tiles([[false, "partial", T("擦掉部分", "Partial")], [true, "whole", T("擦掉整筆", "Whole stroke")]], pen.eraser.whole, (v) => { pen.eraser.whole = v; save(); main(); }), slide(T("大小", "Size"), pen.eraser.r, [4, 40, 1], px, (v) => { pen.eraser.r = v; c.firstChild.style.setProperty("--r", v * 2 + "px"); }, tools),
        cap(T("設定", "Settings")), group(flip(T("只擦螢光筆", "Highlighter only"), !!pen.eraser.mark, (v) => { pen.eraser.mark = v; }), flip(T("擦完自動換回筆", "Back to the pen after erasing"), !!pen.eraser.back, (v) => { pen.eraser.back = v; })), group(h("button", { type: "button", class: "prow warn", onclick: () => { shut(); clearPage(); } }, h("span", {}, T("清除這一頁的筆跡", "Clear the writing of this page"))))); }
      if (t === "shape") return put(head(T("形狀", "Shape")), tiles(shapes.map(([k, w]) => [k, "s_" + k, w]), pen.shape, (k) => { pen.shape = k; save(); main(); }), slide(T("粗細", "Width"), pen.w[pen.k], [0.8, 8, 0.2], px, (v) => { pen.w[pen.k] = v; }, tools), cap(T("線條", "Line")), dashes(main));
      if (t === "tape") { const s = sample(); return put(head(T("膠帶", "Tape")), s, slide(T("寬度", "Width"), pen.w.tape, [12, 48, 1], px, (v) => { pen.w.tape = v; s.redo(); }, tools), cap(T("顏色", "Colour")), dots(tapes, pen.tc, (c) => { pen.tc = c; save(); main(); })); }
      if (t === "note") return put(head(T("便利貼", "Sticky note")), cap(T("顏色", "Colour")), dots(slips, pen.nc, (c) => { pen.nc = c; save(); main(); }));
      if (t === "lasso") return put(head(T("圈選", "Circle")), cap(T("圈選時包含", "Circling takes")), group(marks.map(([k, , w]) => flip(w, !(pen.skip || []).includes(k), (v) => { const l = new Set(pen.skip || []); v ? l.delete(k) : l.add(k); pen.skip = [...l]; tools(); }))), group(flip(T("移動時自動對齊", "Align while moving"), pen.align !== false, (v) => { pen.align = v; })));
      const s = sample(), k = pen.k;
      put(head(kinds.find((q) => q[0] === k)?.[1] || T("筆", "Pen")), s, tiles(kinds.map(([n, w]) => [n, n, w]), k, (n) => { pen.k = n; save(); main(); }),
        slide(T("粗細", "Width"), pen.w[k], [0.8, k === "brush" ? 14 : 8, 0.1], px, (v) => { pen.w[k] = v; s.redo(); }, tools), slide(T("筆畫穩定", "Steadiness"), pen.steady ?? 0.2, [0, 1, 0.05], pct, (v) => { pen.steady = v; }), slide(T("筆壓", "Pressure"), pen.sense ?? 1, [0, 2, 0.1], pct, (v) => { pen.sense = v; s.redo(); }),
        cap(T("線條", "Line")), dashes(main), cap(T("設定", "Settings")), group(go(T("筆側鍵", "Pen button"), button), go(T("書寫輔助", "Writing aids"), aids), go(T("快捷圓環", "Quick ring"), () => { shut(); openRing(); })));
    };
    const button = () => put(head(T("筆側鍵", "Pen button"), main), group(choose(T("按一下", "One press"), acts, pen.act1 || "ring", (v) => { pen.act1 = v; }), choose(T("按兩下", "Two presses"), acts, pen.act2 || "eraser", (v) => { pen.act2 = v; }), choose(T("按住書寫", "Held while writing"), [["eraser", T("橡皮擦", "Eraser")], ["lasso", T("圈選", "Circle")], ["marker", T("螢光筆", "Highlighter")]], pen.act3 || "eraser", (v) => { pen.act3 = v; })));
    const aids = () => put(head(T("書寫輔助", "Writing aids"), main), group(flip(T("減少延遲", "Less delay"), pen.ahead !== false, (v) => { pen.ahead = v; }), flip(T("畫完停住變成形狀", "Draw and hold to make a shape"), pen.hold !== false, (v) => { pen.hold = v; }), flip(T("塗抹刪除", "Scribble to delete"), pen.scribble !== false, (v) => { pen.scribble = v; }), flip(T("手指只移動頁面", "Fingers only move the page"), !!pen.finger, (v) => { pen.finger = v; })));
    main(); menu(at, box);
  };
  return { open };
};
