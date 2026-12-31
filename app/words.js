// A typed note on the screen: the page itself is typing.js, this is what stands around it. Loaded when the first one is opened.
"use strict";
const Words = (c) => {
  const { T, h, btn, icon, menu, shut, row, say, oops, give, store, app, fill1, ask } = c;
  const script = (n) => new Promise((ok, no) => { const e = document.createElement("script"); e.src = n; e.onload = ok; e.onerror = () => no(new Error(T("打字頁無法載入", "The typing page could not be loaded"))); document.head.append(e); });
  let loaded = null, more = null, live = null;
  const parts = () => (loaded ||= (async () => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "typing.css"; const css = new Promise((ok) => { l.onload = l.onerror = ok; }); document.head.append(l); await Promise.all([script("typing.js"), css]); })().catch((e) => { loaded = null; throw e; })), exchange = () => (more ||= script("exchange.js").catch((e) => { more = null; throw e; }));
  const formula = { svg: async (tex, display) => ((await c.hasTex()) ? c.formula.svg(tex, display).then(sized) : { svg: null, fault: T("需要 LaTeX 套件", "The LaTeX add-on is needed") }), open: async (o) => ((await c.needTex()) ? c.formula.open(o) : undefined) };
  // As large as the letters around it, and on the same line, wherever it stands.
  const sized = (r) => { const e = r.svg, b = e?.viewBox?.baseVal; if (b?.width) { e.removeAttribute("width"); e.removeAttribute("height"); e.style.cssText = `width:${b.width / 1000}em;height:${b.height / 1000}em;vertical-align:${-(b.y + b.height) / 1000}em;max-width:100%`; } return r; };
  // The look of the first lines, for the shelf.
  const picture = (doc, plain) => {
    const e = document.createElement("canvas"), g = e.getContext("2d"), W = 340, H = 452; e.width = W; e.height = H; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); let y = 34;
    for (const b of doc.blocks) {
      if (y > H - 20) break; const big = { h1: 23, h2: 19, h3: 16 }[b.t] || 12.5, step = big * 1.55, x0 = 24 + (b.in || 0) * 14 + (/^(ul|ol|todo)$/.test(b.t) ? 14 : 0); g.fillStyle = "#1d2530"; g.font = `${/^h/.test(b.t) && b.t !== "hr" ? 650 : 400} ${big}px system-ui, "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      if (b.t === "hr") { g.fillStyle = "#c9ced4"; g.fillRect(24, y - 4, W - 48, 1); y += 14; continue; }
      if (b.t === "table") { const r = Math.min((b.rows || []).length, 6), k = Math.max(1, b.rows?.[0]?.length || 1); g.strokeStyle = "#c9ced4"; for (let i = 0; i <= r; i++) { g.beginPath(); g.moveTo(24, y - 8 + i * 17); g.lineTo(W - 24, y - 8 + i * 17); g.stroke(); } for (let i = 0; i <= k; i++) { const x = 24 + ((W - 48) * i) / k; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y - 8 + r * 17); g.stroke(); } y += r * 17 + 16; continue; }
      if (b.t === "img") { g.fillStyle = "#e7eaee"; g.fillRect(24, y - 8, W - 48, 74); y += 86; continue; }
      if (/^(ul|ol|todo)$/.test(b.t)) { g.beginPath(); g.arc(x0 - 8, y - big * 0.32, 2, 0, 7); g.fill(); }
      const t = b.t === "math" ? b.tex || "" : b.t === "code" ? b.text || "" : plain({ v: 1, blocks: [b] }); let s = ""; const out = []; for (const ch of t.slice(0, 400)) { if (ch === "\n" || g.measureText(s + ch).width > W - 24 - x0) { out.push(s); s = ch === "\n" ? "" : ch; if (out.length > 5) break; } else s += ch; } if (s && out.length < 6) out.push(s);
      for (const l of out.length ? out : [""]) { if (y > H - 12) break; g.fillText(l, x0, y); y += step; } y += /^h/.test(b.t) ? 6 : 4;
    }
    const u = e.toDataURL("image/webp", 0.8); e.width = 0; return u;
  };
  const api = (id) => Typing({ T, h, icon, btn, menu, row, shut, say, oops, give, formula, pickFiles: (a) => c.pick(a), listNotes: async () => (await store.list()).filter((n) => !n.trash && n.id !== live?.note.id).map((n) => ({ id: n.id, title: n.title })), openNote: (id) => c.go(id).catch(oops),
    extras: () => [{ id: "mind", zh: "心智圖", en: "Mind map", kw: "mind map xinzhitu", run: () => host().mind().catch(oops) }].concat((c.figures()?.KINDS || []).flatMap(([id, , w, kw, l]) => l.map((q, i) => ({ id: `${id}-${i}`, zh: q, en: q, kw: `${kw} ${id} ${w}`, run: () => host().figure(id, i).catch(oops) })))), figure: (pk) => (pk.p === "mind" ? c.extras().mind(pk.d) : c.figures()?.again(pk)),
    files: { put: (n, b) => store.putFile(id ?? live.note.id, n, b), url: (n) => store.url(id ?? live.note.id, n) } });
  const host = () => live || c.paper();
  const make = (n, doc) => { n.kind = "doc"; n.pages = []; n.first = doc || null; return n; };
  const open = async (note, tabs) => {
    await parts(); const ty = api(note.id); let doc = note.first || { v: 1, blocks: [{ id: Ink.id(), t: "p", r: [] }] };
    if (note.doc) { const b = await store.file(note.id, note.doc); if (!b) throw new Error(T("這台裝置沒有這份筆記的內容，請先同步", "The text of this note is not on this device. Synchronise first.")); doc = JSON.parse(await b.text()); }
    let changed = !!note.first, saver = 0, saving = null, gone = false; doc = ty.clean(doc);
    const mark = h("span", { id: "status", "aria-live": "polite" }), words = [];
    // The new text is there before the note points to it, so an end in between keeps the one before.
    const save = () => {
      clearTimeout(saver); saver = 0; if (!changed) return saving || Promise.resolve();
      const p = (saving || Promise.resolve()).then(async () => {
        if (!changed) return; changed = false;
        const f = Ink.id() + ".json", old = note.doc, oldFirst = note.first, oldGone = note.goneRecs, d = !gone ? (doc = page.doc) : doc;
        let wrote = false;
        try {
          await store.putFile(note.id, f, new Blob([JSON.stringify(d)], { type: "application/json" }));
          wrote = true;
          note.doc = f; note.first = null; note.words = ty.plain(d).slice(0, 60000).trim(); note.thumb = picture(d, ty.plain); note.updated = Date.now(); note.read = note.updated;
          if (old) note.goneRecs = [...(oldGone || []), old.split(".")[0]].slice(-300);
          await store.saveNote(note);
        } catch (e) {
          note.doc = old; note.first = oldFirst; note.goneRecs = oldGone;
          if (wrote) await store.dropFile(note.id, f).catch(() => {});
          changed = true; mark.textContent = T("儲存失敗", "Save failed"); oops(e); return;
        }
        c.extras()?.remember(note.id, d, note.title);
        if (old) await store.dropFile(note.id, old).catch(() => {});
        mark.textContent = changed ? "" : T("已儲存", "Saved");
      }).finally(() => { if (saving === p) { saving = null; if (!gone && changed && !saver) saver = setTimeout(save, 4000); } });
      return (saving = p);
    };
    const box = h("div", { class: "typed" }), word = h("span", {}, note.title), named = () => ask(T("筆記名稱", "Name of the note"), note.title, (t) => { if (!t) return; note.title = word.textContent = t; const q = tabs.find((x) => x.id === note.id); if (q) q.title = t; changed = true; save(); });
    const out = async (k) => { try { await exchange(); const name = (note.title || "note").replace(/[\\/:*?"<>|]/g, "_").slice(0, 80), d = await full(), b = await AlphaExchange.formats[k](d); give(b instanceof Blob ? b : new Blob([b.bytes || b.data || b]), name + (k === "exportDocx" ? ".docx" : ".epub")); } catch (e) { oops(e); } };
    // For Word the pictures go inside the file.
    const full = async () => { const d = JSON.parse(JSON.stringify(page.doc)); d.title = note.title; for (const b of d.blocks) if (b.t === "img" && b.f && !/^data:/.test(b.f)) { const f = await store.file(note.id, b.f); if (f) b.src = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); }); } else if (b.t === "table") { b.headerRow = b.head !== false; b.rows = b.rows.map((r) => r.map((x) => (Array.isArray(x) ? { r: x } : x))); } return d; };
    const share = (e) => menu(e.currentTarget, row("print", T("列印或存成 PDF", "Print or save as PDF"), () => { shut(); page.print(); }), row("file", "Word（.docx）", () => { shut(); out("exportDocx"); }), row("sigma", "LaTeX（.tex）", () => { shut(); page.exportAs("tex"); }), row("text", "Markdown（.md）", () => { shut(); page.exportAs("md"); }), row("book", "EPUB", () => { shut(); out("exportEpub"); }), row("file", T("網頁（.html）", "Web page (.html)"), () => { shut(); page.exportAs("html"); }));
    const strip = () => h("div", { class: "tabs", role: "tablist" }, tabs.map((t) => { const on = t.id === note.id; return h("div", { class: "tab" + (on ? " on" : ""), role: "tab", "aria-selected": String(on) }, h("button", { type: "button", class: "tab-name", title: on ? T("重新命名", "Rename") : t.title, onclick: () => (on ? named() : c.go(t.id).catch(oops)) }, on ? word : h("span", {}, t.title)), h("button", { type: "button", class: "tab-x", "aria-label": T("關閉分頁", "Close tab"), onclick: () => c.closeTab(t.id).catch(oops) }, icon("close"))); }));
    const bar = h("header", { class: "row1" }, btn("shelf", T("所有筆記", "All notes"), () => leave().catch(oops), { id: "b-back" }), strip(), h("div", { class: "group last" }, btn("plus", T("插入", "Insert"), (e) => { if (read) return; menu(e.currentTarget, row("sigma", T("公式（LaTeX）", "Formula (LaTeX)"), async () => { const o = await formula.open({}); if (o && !gone && !read) page.insert([{ t: "math", tex: o.tex }]); }), row("table", T("表格", "Table"), () => { if (!gone && !read) page.insert([{ t: "table", head: true, rows: [0, 1, 2].map(() => [0, 1, 2].map(() => [])) }]); }), ...c.figureRows(e.currentTarget)); }, { class: "on-pop", id: "w-insert" }), c.extras() && window.BookApp?.engine && btn("spark", T("AI 處理", "AI"), (e) => aiOpen(e.currentTarget), { class: "on-pop", id: "w-ai" }), btn("search", T("尋找與取代", "Find and replace"), () => page.find(), { id: "w-find" }), btn("share", T("匯出", "Export"), share, { class: "on-pop", id: "w-share" }), btn("more", T("更多", "More"), (e) => menu(e.currentTarget, c.extras() && row("connect", T("由全文產生心智圖", "Mind map of the whole note"), () => mind(true).catch(oops)), c.extras() && row("clock", T("版本紀錄", "Versions"), () => live.versions().catch(oops)), row("eye", T("唯讀模式", "Reading only"), () => setRead(!read)), row("full", T("全螢幕", "Full screen"), () => c.whole?.())), { class: "on-pop", id: "w-more" })));
    app.className = "open words"; fill1(app, bar, h("main", { class: "workspace" }, mark, box));
    const page = ty.open(box, doc, (d) => { if (!d) return; doc = d; changed = true; mark.textContent = T("儲存中", "Saving"); clearTimeout(saver); if (!gone) saver = setTimeout(save, 900); });
    let read = false; const eyeBtn = btn("eye", T("唯讀模式（Ctrl+Shift+R）", "Reading only (Ctrl+Shift+R)"), () => setRead(!read), { id: "w-read" }), stopIt = (e) => { if (read) { e.preventDefault(); e.stopImmediatePropagation(); } };
    const setRead = (on) => { read = on; app.classList.toggle("reading", on); eyeBtn.classList.toggle("on", on); eyeBtn.setAttribute("aria-pressed", String(on)); shut(); if (on) document.activeElement?.blur?.(); say(on ? T("唯讀模式", "Reading only") : T("可以編輯", "Editing")); };
    for (const t of ["beforeinput", "paste", "cut", "compositionstart"]) box.addEventListener(t, (e) => { if (read && !e.target.closest?.(".tp-find-row:first-child")) stopIt(e); }, true);
    for (const t of ["drop", "dragstart"]) box.addEventListener(t, stopIt, true);
    box.addEventListener("pointerdown", (e) => { if (read && e.target.closest?.(".tp-bar,.tp-handle,.tp-col-rz,.tp-img-rz,.tp-tbl-bar,.tp-code-lang,.tp-find-row:nth-child(2)")) stopIt(e); }, true);
    box.addEventListener("dblclick", (e) => { if (read && e.target.closest?.(".tp-fig")) stopIt(e); }, true);
    box.addEventListener("change", (e) => { if (read && !e.target.closest?.(".tp-find-row:first-child")) stopIt(e); }, true);
    box.addEventListener("keydown", (e) => { if (!read || ((e.ctrlKey || e.metaKey) && /^Key[ACFP]$/.test(e.code)) || (!e.altKey && /^(Arrow|Page|Home|End)/.test(e.key)) || /^(Escape|F\d)/.test(e.key) || e.target.closest?.(".tp-find-row:first-child")) return; if (e.ctrlKey || e.metaKey || e.altKey) { if (/^(Key[NWRTOS]|Tab|Slash)$/.test(e.code)) return; } stopIt(e); }, true);
    box.addEventListener("click", (e) => { if (read && (e.target.closest?.(".tp-find-row:nth-child(2)") || !e.target.closest("a,[data-n],[data-ref],.tp-toc-rail,.tp-find-row:first-child,[data-copy]"))) { e.stopImmediatePropagation(); if (e.target.closest("button,input,[role=checkbox]")) e.preventDefault(); } }, true);
    bar.querySelector(".group").prepend(eyeBtn);
    const off = async () => { if (gone) return; doc = page.doc || doc; gone = true; clearTimeout(saver); page.close(); await save(); if (changed) await save(); live = null; };
    const leave = async () => { await off(); await c.close(); };
    const mind = async (all) => { if (read) return; const m = await c.extras().mind(all ? { ...page.doc, title: note.title } : null); if (m) await putFig(m); }, figure = async (id, i) => { if (read) return; const m = await c.figures().make(id, i); if (m) await putFig(m); };
    const aiPut = (t, over) => { if (gone || read) return; const d = ty.fromMarkdown(t); if (!over) return page.insert(d.blocks); page.replace(d); }, aiOpen = (at) => { if (read) return; const t = page.selected(), whole = !t.trim(); c.extras().ai(at, () => (whole ? ty.toMarkdown(page.doc) : t), (x, over) => aiPut(x, over && whole)); };
    const putFig = async (m) => { if (gone || read) return; const f = Ink.id() + ".png"; await store.putFile(note.id, f, m.blob); if (gone || read) return; page.insert([{ t: "img", f, w: Math.min(720, Math.max(160, Math.round(m.w))), alt: m.word || "", pk: m.pk }]); };
    live = { note, words: true, page, figure, mind, aiOpen, versions: () => c.extras().versions(note.id, ty.plain, (d) => { if (!gone && !read) page.replace(d); }), setRead, get read() { return read; }, save, off, leave, named, share: () => app.querySelector("#w-share").click(), rest() {}, esc: () => false, get doc() { return doc; }, retab: () => bar.querySelector(".tabs").replaceWith(strip()) };
    if (changed) save(); requestAnimationFrame(() => page.focus()); return live;
  };
  addEventListener("pagehide", () => live?.save()); document.addEventListener("visibilitychange", () => { if (document.hidden) live?.save(); });
  return { open, make, exchange, parts, api, picture: (d) => picture(d, api().plain), get live() { return live; } };
};
