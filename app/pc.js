// AlphaBook on a PC: what the mouse, the right button and the keys do. The rules are in desk-input.js, the note in note.js.
"use strict";
const Pc = (o) => {
  const { T, h, icon, menu, row, say, mem, stage, app, store } = o, $ = (s) => document.querySelector(s), oops = o.oops;
  const type = (e) => !!e?.target && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable);
  const page = () => o.pages.get(o.note?.pages[o.nowPage()]), mid = () => [stage.clientWidth / 2, stage.clientHeight / 2], sel = () => o.sel, writing = () => o.note && !o.read;
  const press = (id) => () => $(id)?.click(), tool = (t) => () => o.setTool(t), pen = o.pen, kindOf = (k) => () => { pen.k = k; o.setTool("pen"); };
  let spotAt = null, gone = [], tabAt = null;
  const each = (f) => o.swapSel(f), nudge = (dx, dy) => (x) => { const d = x?.event?.shiftKey ? 10 : 1, s = sel(); if (!s) return; const n = s.items.map((q) => Ink.moved(q, (a, b) => [a + dx * d, b + dy * d])).map((q, i) => ({ ...q, id: s.items[i].id })); o.change(s.p, n, s.items); o.pickItems(s.p, n); };
  const line = (f) => () => { const s = sel(), l = s.items.filter((q) => q.t !== "c"), b = l.map((q) => Ink.box(q)), w = [Math.min(...b.map((q) => q[0])), Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[2])), Math.max(...b.map((q) => q[3]))], n = l.map((q, i) => { const [x, y] = f(b[i], w); return { ...Ink.moved(q, (a, c) => [a + x, c + y]), id: q.id }; }), rest = s.items.filter((q) => q.t === "c"); o.change(s.p, n, l); o.pickItems(s.p, [...n, ...rest]); };
  const words = (t) => { const p = spotAt || o.centre(); if (!t?.trim() || !p) return; o.lay(p.p, [{ t: "x", id: Ink.id(), x: p.x, y: p.y, w: Math.min(420, p.p.size[0] - p.x - 24), h: 30 * Math.max(1, t.split("\n").length), text: t.trim(), size: 17, c: Ink.dark(p.p) ? "#e8ecf1" : "#1d2530", at: Date.now() }]); };
  const clip = async (plain) => {
    if (!plain && o.clip) return o.paste(spotAt || undefined);
    try {
      if (!plain) for (const i of await navigator.clipboard.read()) { const k = i.types.find((x) => x.startsWith("image/")); if (k) { const b = await i.getType(k); return void (await o.putIn([new File([b], "picture." + k.split("/")[1].split("+")[0], { type: k })])); } }
      const t = await navigator.clipboard.readText(); if (t.trim()) words(t); else say(T("剪貼簿沒有可貼上的內容", "There is nothing to paste"));
    } catch { say(T("無法讀取剪貼簿，請改用 Ctrl+V", "The clipboard cannot be read; use Ctrl+V"), true); }
  };
  const tabs = () => o.tabs, step = (d) => () => { const l = tabs(), i = l.findIndex((t) => t.id === o.note?.id); if (l.length > 1) o.switchTab(l[(i + d + l.length) % l.length].id).catch(oops); };
  const close = async (id) => { const t = tabs().find((x) => x.id === id); if (t) gone.push(t.id); await o.closeTab(id); };
  const closeMany = (f) => async () => { const at = tabAt || o.note?.id, l = [...tabs()], i = l.findIndex((t) => t.id === at); if (at !== o.note?.id) await o.switchTab(at); for (const [k, t] of l.entries()) if (f(k, i)) await close(t.id); };
  const size = (d) => () => { const m = o.toolNow() === "marker" ? "marker" : pen.k, v = pen.w[m] || 2; pen.w[m] = Math.round(Ink.clamp(v + d * (m === "marker" ? 2 : 0.4), m === "marker" ? 8 : 0.8, m === "marker" ? 40 : m === "brush" ? 14 : 8) * 10) / 10; o.keepPen(); o.tools(); };
  const colour = (i) => () => { const m = o.toolNow() === "marker", c = (m ? pen.marks : pen.colors)[i]; if (!c) return; if (m) pen.mc = c; else pen.c = c; if (!["pen", "marker"].includes(o.toolNow())) o.setTool("pen"); o.keepPen(); o.tools(); };
  const inNote = {
    "edit.undo": () => o.undo(false), "edit.redo": () => o.undo(true), "edit.redoAlt": () => o.undo(true), "edit.selectAll": () => { const p = page(); if (!p) return; o.setTool("lasso"); o.pickItems(p, Object.values(p.items).filter((s) => !s.lock)); },
    "edit.find": () => o.search(), "file.save": () => o.flush(), "file.rename": () => o.rename(), "file.print": press("#t-share"), "file.exportPdf": press("#t-share"), "file.open": async () => o.putIn(await o.pick("application/pdf,image/*")), "file.import": async () => o.putIn(await o.pick("application/pdf,image/*")),
    "tab.close": () => close(tabAt || o.note.id), "tab.closeOthers": closeMany((k, i) => k !== i), "tab.closeRight": closeMany((k, i) => k > i), "tab.next": step(1), "tab.prev": step(-1), "nav.back": () => window.appBack(),
    "view.zoomIn": () => o.zoomAt(1.2, ...mid()), "view.zoomOut": () => o.zoomAt(1 / 1.2, ...mid()), "view.zoomReset": () => o.zoomAt(1 / o.zoom, ...mid()), "view.fullscreen": () => o.whole(), "view.readMode": () => o.setRead(!o.read), "nav.homeBoard": () => o.board.home(),
    "nav.prevPage": () => o.go(o.nowPage() - 1), "nav.nextPage": () => o.go(o.nowPage() + 1), "nav.firstPage": () => o.go(0), "nav.lastPage": () => o.go(o.note.pages.length - 1),
    "view.zoomFitPage": () => (o.isBoard() ? o.board.fitAll() : o.fit()), "view.zoomFitWidth": () => o.wide(), "view.togglePages": press("#b-pages"), "view.toggleRuler": () => o.setRuler(),
    "page.addAfter": () => o.addPage(o.nowPage() + 1), "page.addBefore": () => o.addPage(o.nowPage()), "page.duplicate": () => o.dup(o.nowPage()), "page.delete": () => o.delPages([o.note.pages[o.nowPage()]]), "page.bookmark": () => o.mark(o.note.pages[o.nowPage()]), "page.background": () => o.paperMenu(anchor(), page()),
    "page.layoutVertical": () => o.setPageDir("vertical"), "page.layoutHorizontal": () => o.setPageDir("horizontal"), "page.layoutSpread": () => o.setPageDir("spread"),
    "edit.paste": () => clip(false), "edit.pastePlain": () => clip(true), "insert.image": async () => o.putIn(await o.pick("application/pdf,image/*")), "insert.table": () => o.tableMenu(anchor()), "insert.formula": () => o.formulaIn(), "insert.file": () => o.attach(), "insert.sticky": tool("note"),
    "tool.pen": tool("pen"), "tool.brushPen": kindOf("brush"), "tool.marker": tool("marker"), "tool.eraser": tool("eraser"), "tool.lasso": tool("lasso"), "tool.text": tool("text"), "tool.shape": tool("shape"), "tool.sticky": tool("note"), "tool.tape": tool("tape"), "tool.laser": tool("laser"), "tool.hand": tool("hand"), "tool.connector": press("#t-link"),
    "tool.penSizeDown": size(-1), "tool.penSizeUp": size(1), ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`tool.penColor${i + 1}`, colour(i)])), "tool.timer": () => o.setTimer(0), "tool.record": () => o.record(),
  };
  const chosen = {
    "edit.cut": () => o.copySel(true), "edit.copy": () => o.copySel(), "edit.duplicate": () => o.twinSel(), "edit.delete": () => { const s = sel(); o.drop(); o.change(s.p, [], s.items); }, "edit.deselectNote": () => o.drop(),
    "obj.bringToFront": () => o.order2(true), "obj.sendToBack": () => o.order2(false), "obj.lock": () => { const s = sel(); o.drop(); o.change(s.p, s.items.map((x) => o.anew(x, { lock: 1 })), s.items); },
    "obj.saveImage": () => o.shareSel(), "obj.nudgeUp": nudge(0, -1), "obj.nudgeDown": nudge(0, 1), "obj.nudgeLeft": nudge(-1, 0), "obj.nudgeRight": nudge(1, 0),
  };
  const around = (d) => () => { const p = sel()?.p || page(); if (!p) return; const l = Object.values(p.items).filter((s) => !s.lock && s.t !== "s").sort((a, b) => a.y - b.y || a.x - b.x), k = l.length ? l : Object.values(p.items).filter((s) => !s.lock), i = k.findIndex((s) => s.id === sel()?.items[0].id); if (!k.length) return; o.setTool("lasso"); o.pickItems(p, [k[i < 0 ? (d > 0 ? 0 : k.length - 1) : (i + d + k.length) % k.length]]); };
  inNote["edit.nextObject"] = around(1); inNote["edit.prevObject"] = around(-1);
  const FIGS = { "fig.calc": "live-calc", "fig.plot": "plots", "fig.circuit": "circuits", "fig.mech": "mechanics", "fig.diagram": "diagrams", "fig.sketch": "sketch" }, fig = (id) => () => o.figures.choose(anchor(), id, (k, i) => { const r = o.words.live ? o.words.live.figure(k, i) : o.figureIn(k, i); r.catch(oops); });
  if (o.figures) for (const [k, id] of Object.entries(FIGS)) inNote[k] = fig(id);
  const every1 = () => [["n1", "新增筆記", "New note", "file.newNote"], ["n3", "新增無邊際白板", "New board", "file.newBoard"], ["n4", "新增繪圖", "New painting", "file.newPaint"], ...desk.keys.list().map((a) => [a.id, a.zh, a.en, a.id])].filter(([, , , id]) => find(id)).map(([k, zh, en, id]) => [k, zh, en, () => host.run(id)]);
  const looks = (w) => () => o.extras()?.find(w, w === "commands" ? every1() : null).catch(oops);
  inNote["insert.mind"] = () => o.mindIn().catch(oops); inNote["insert.photo"] = () => o.photoIn().catch(oops); inNote["obj.tidy"] = () => o.tidyView().catch(oops);
  inNote["ai.digest"] = () => { if (!o.isBoard()) o.flush().then(() => o.digest()?.open(o.note)).catch(oops); };
  inNote["insert.menu"] = () => { spotAt = null; const l = [["image", T("圖片或 PDF", "Picture or PDF"), "insert.image"], ["table", T("表格", "Table"), "insert.table"], ["sigma", T("公式（LaTeX）", "Formula (LaTeX)"), "insert.formula"], ["text", T("文字", "Text"), "tool.text"], ["shape", T("形狀", "Shape"), "tool.shape"], ["note", T("便利貼", "Sticky note"), "insert.sticky"], ["clip", T("檔案", "File"), "insert.file"]]; menu(anchor(), ...l.map(([i, w, id]) => row(i, w, () => { o.shut(); host.run(id); })), ...o.figureRows(mark)); tips.open(); };
  chosen["edit.deleteAlt"] = chosen["edit.delete"];
  const several = { "obj.alignLeft": line((b, w) => [w[0] - b[0], 0]), "obj.alignCenter": line((b, w) => [(w[0] + w[2] - b[0] - b[2]) / 2, 0]), "obj.alignRight": line((b, w) => [w[2] - b[2], 0]), "obj.alignTop": line((b, w) => [0, w[1] - b[1]]), "obj.alignMiddle": line((b, w) => [0, (w[1] + w[3] - b[1] - b[3]) / 2]), "obj.alignBottom": line((b, w) => [0, w[3] - b[3]]) };
  const one = {
    "image.crop": [(s) => s.t === "i" && !s.tex, () => o.cropSel()], "formula.edit": [(s) => !!s.tex, () => o.formulaIn(sel().items[0])],
    "obj.playAudio": [(s) => !!s.rec, () => { const s = sel().items[0]; o.drop(); o.playAt(s); }],
  };
  const always = { "app.findAll": () => looks("all")(), "app.commands": () => looks("commands")(), "file.newNote": () => window.appDo("quick"), "file.newInk": () => window.appDo("ink"), "file.newBoard": () => window.appDo("board"), "file.newPaint": () => window.appDo("paint"), "tab.reopen": async () => { const id = gone.pop(); if (id) await window.appDo("open", id); } };
  const shelf = { "file.newFolder": () => o.newFolder(), "file.open": () => o.bringIn(), "file.import": () => o.bringIn(), "edit.find": () => $(".shelf input[type=search]")?.focus() };
  const typed = { "insert.mind": (w) => () => w.mind(), "ai.act": (w) => () => { spotAt = null; w.aiOpen(document.querySelector("#w-ai") || anchor()); }, "file.open": () => () => o.bringIn(), ...Object.fromEntries(Object.entries(FIGS).map(([k, id]) => [k, () => fig(id)])), "tab.close": (w) => () => o.closeTyped(tabAt || w.note.id), "tab.next": (w) => () => side(1, w), "tab.prev": (w) => () => side(-1, w), "file.save": (w) => () => w.save(), "file.rename": (w) => () => w.named(), "view.readMode": (w) => () => w.setRead(!w.read), "view.fullscreen": () => () => o.whole(), "file.print": (w) => () => w.page.print(), "file.exportPdf": (w) => () => w.share() };
  const side = (d, w) => { const l = tabs(), i = l.findIndex((t) => t.id === w.note.id); if (l.length > 1) return o.openNote(l[(i + d + l.length) % l.length].id); };
  // Without anything chosen the arrows go through the note: by its layout, and over a page that is larger than the window first.
  const arrow = (dx, dy) => () => {
    if (o.isBoard()) return o.board.pan(-dx * 90, -dy * 90);
    const n = o.nowPage(), s = 90, up = o.mode === "vertical";
    if (up ? dy : dy || o.wideNow()) { if (o.nudgeView(dx * s, dy * s)) return; }
    const d = dx + dy, two = o.mode === "spread" && n + d > 0 ? 2 : 1; o.go(Math.max(0, Math.min(o.note.pages.length - 1, n + d * two)));
  };
  Object.assign(inNote, { "obj.nudgeLeft": arrow(-1, 0), "obj.nudgeRight": arrow(1, 0), "obj.nudgeUp": arrow(0, -1), "obj.nudgeDown": arrow(0, 1) });
  const NOPAPER = new Set(["page.addAfter", "page.addBefore", "page.duplicate", "page.delete", "page.bookmark", "page.background", "page.layoutVertical", "page.layoutHorizontal", "page.layoutSpread", "nav.prevPage", "nav.nextPage", "nav.firstPage", "nav.lastPage", "view.togglePages", "view.toggleRuler", "view.zoomFitWidth"]), READ = /^(view|nav|tab|file)\.|^edit\.find|^obj\.nudge/;
  const find = (id) => {
    const w = o.words.live; if (w) return typed[id]?.(w) || always[id]; if (o.easel.live) return null;
    if (o.paperText?.on && /^(insert\.mind|ai\.act)$/.test(id)) return id === "ai.act" ? () => o.aiPaper() : () => o.paperHost.mind();
    if (!o.note) return shelf[id] || always[id];
    if (o.read && !READ.test(id)) return null;
    if (o.isBoard() ? NOPAPER.has(id) : id === "nav.homeBoard" || id === "tool.connector") return null;
    if (id === "file.rename" && tabAt && tabAt !== o.note.id) return null;
    if (/^tab\.close(Others|Right)$/.test(id)) { const l = tabs(), i = l.findIndex((t) => t.id === (tabAt || o.note.id)); if (l.length < 2 || (id === "tab.closeRight" && i === l.length - 1)) return null; }
    const s = sel(); if (s && chosen[id]) return chosen[id]; if (s?.items.length > 1 && several[id]) return several[id]; if (s?.items.length === 1 && one[id]?.[0](s.items[0])) return one[id][1];
    return inNote[id] || always[id];
  };
  const wired = (id, ctx) => {
    const e = ctx?.event;
    if (id === "tab.reopen" && !gone.length) return false;
    if (e?.type === "keydown") {
      if (document.querySelector(".veil") && !type(e)) return false;
      if (o.words.live ? /^(edit|text|insert(?!\.mind)|tool|obj|page|nav)\./.test(id) : type(e) && !/^(fig|app|ai)\.|^insert\.mind$/.test(id) && !/^(file\.save|tab\.)/.test(id)) return false;
      if (id === "edit.paste" && !o.clip) return false;
      if (/Object$/.test(id) && (type(e) || e.target.closest?.("button,[role=dialog],.pop"))) return false;
      if (/^nav\.(prev|next)Page$/.test(id) || !e.ctrlKey) spotAt = null;
      tabAt = null;
    }
    return !!find(id);
  };
  // Tab goes on through the buttons when one of them has the focus.
  let mark = null;
  const anchor = () => { mark?.remove(); const [x, y] = spotAt?.at || [innerWidth / 2, innerHeight / 3]; mark = h("i", { style: `position:fixed;left:${x}px;top:${y}px;width:1px;height:1px` }); document.body.append(mark); return mark; };
  const host = {
    ownPan: true, offers: (id) => !!(inNote[id] || chosen[id] || several[id] || one[id] || always[id] || shelf[id] || /^(view\.(cheatsheet|settings)|tool\.quickRing)$/.test(id)), loadConfig: () => { try { return JSON.parse(mem.npKeys || "null"); } catch { return null; } }, saveConfig: (v) => { mem.npKeys = typeof v === "string" ? v : JSON.stringify(v); },
    getScope: () => (o.words.live || o.paperText?.on ? "text" : o.easel.live ? "easel" : !o.note ? "shelf" : o.isBoard() ? "board" : "note"), hasAction: wired, run: (id, ctx) => { try { const r = find(id)?.(ctx); r?.catch?.(oops); } catch (e) { oops(e); } },
    getLayoutMode: () => o.mode, onZoom: (k, x, y) => o.zoomAt(k, x, y), onScroll: (dx, dy) => o.scroll(dx, dy), onFlipPage: (n) => o.go(o.nowPage() + n),
    toggleRing: (x, y) => { const r = stage.getBoundingClientRect(); if (writing()) o.ring(x - r.left, y - r.top); }, openRing: (x, y) => host.toggleRing(x, y),
    resolveContext: (el, kind, e) => {
      const r = stage.getBoundingClientRect(), q = o.hit(e.clientX - r.left, e.clientY - r.top); spotAt = q ? { ...q, at: [e.clientX, e.clientY] } : { at: [e.clientX, e.clientY], ...o.centre() }; tabAt = null;
      if (!q || o.read) return { menuKind: "blank" };
      const s = o.under(q), had = sel(); if (!s) { if (had) o.drop(); return { menuKind: "blank" }; }
      if (!had?.items.some((x) => x.id === s.id)) { o.setTool("lasso"); o.pickItems(q.p, [s]); }
      return { menuKind: s.tex ? "formula" : { s: "stroke", i: "image", b: "table", c: "connector" }[s.t] || (s.k === "note" || s.t === "n" ? "sticky" : "stroke") };
    },
  };
  const desk = DeskInput({ T, h, icon: (n) => { try { return icon(n); } catch { return h("i"); } }, host });
  desk.attach(stage, "note");
  const tips = KeyTips();
  // A button pressed with the mouse does not keep the frame that shows where the keys are.
  document.addEventListener("click", (e) => { const b = e.detail > 0 && e.target.closest?.("button"); if (b && !b.closest(".veil,.typed") && document.activeElement === b) b.blur(); });
  document.addEventListener("contextmenu", (e) => {
    const t = e.target.closest?.(".tab"); if (type(e) || (o.words.live && !t)) return;
    e.preventDefault();
    if (t && (o.note || o.words.live)) { spotAt = null; tabAt = tabs()[[...t.parentElement.children].indexOf(t)]?.id; if (tabAt) desk.menu("tab", t, { x: e.clientX, y: e.clientY }); }
  });
  // On the shelf the right button shows what can be done with the note or the folder below it.
  window.addEventListener("contextmenu", (e) => {
    const n = !o.note && !o.easel.live && e.target.closest?.(".note[data-key]"); if (!n || app.classList.contains("picking")) return;
    e.preventDefault(); e.stopImmediatePropagation(); spotAt = { at: [e.clientX, e.clientY] }; const a = anchor(), key = n.dataset.key;
    menu(a, row("goto", T("開啟", "Open"), () => { o.shut(); n.querySelector(".cover")?.click(); }), h("hr"), ...o.pickActs([key]).filter((x) => x && !x[3]?.off).map(([i, w, fn]) => row(i, w, () => { const b = anchor(); o.shut(); fn(b); })), h("hr"), row("check", T("選取", "Select"), () => { o.shut(); o.picks.begin(key); }));
  }, true);
  return desk;
};
if (typeof module !== "undefined") module.exports = Pc;
