// The three panels at the top right of a note: a new page, sharing and showing, more about the page.
// `c` is what note.js lends: its helpers, the open note and what may be done with it.
"use strict";
const Panels = (c) => {
  const { T, h, btn, icon, menu, shut, pen, keepPen } = c;
  const line = (n, word, fn, o = {}) => h("button", { type: "button", class: "row" + (o.bad ? " bad" : "") + (o.on ? " chosen" : ""), "aria-pressed": o.on == null ? null : String(o.on), onclick: () => { if (!o.stay) shut(); fn(); } }, icon(n), h("span", {}, word, o.sub && h("small", {}, o.sub)), o.note && h("small", { class: "aside" }, o.note), o.on && icon("check"));
  const group = (title, ...l) => [title && h("div", { class: "cap2" }, title), h("div", { class: "group2" }, l)];
  const flip = (word, on, set) => h("label", { class: "row flip" }, h("span", {}, word), h("input", { type: "checkbox", class: "switch", role: "switch", checked: on, onchange: (e) => set(e.target.checked) }));
  const open = (b, title, ...l) => { menu(b, h("div", { class: "head2" }, h("b", {}, title)), ...l); };
  const NAME = { blank: T("空白", "Blank"), dots: T("點", "Dots"), grid: T("方格", "Squares"), narrow: T("細橫線", "Narrow lines"), lines: T("橫線", "Lines"), cornell: T("康乃爾", "Cornell"), todo: T("待辦", "To-do"), week: T("週計畫", "Week"), keys: T("重點整理", "Key points"), music: T("五線譜", "Music") };
  const small = (q, w = 74) => { const [a, b] = q.size, k = Math.min(w / a, (w * 1.42) / b), D = Math.min(devicePixelRatio || 1, 2), e = h("canvas", { width: Math.round(a * k * D), height: Math.round(b * k * D) }), g = e.getContext("2d"); e.style.width = a * k + "px"; g.scale(k * D, k * D); Ink.paper(g, q, 1.6); return e; };
  const tile = (q, word, fn, on) => h("button", { type: "button", class: "tile" + (on ? " on" : ""), "aria-pressed": on == null ? null : String(on), onclick: () => { shut(); fn(); } }, small(q), h("span", {}, word));
  const like = (p) => ({ paper: p.bg ? "blank" : p.paper, tint: p.tint, size: p.size }), same = (a, b) => a.paper === b.paper && a.tint === b.tint && a.size.join() === b.size.join();
  const used = (q) => { pen.recents = [q, ...(pen.recents || []).filter((x) => !same(x, q))].slice(0, 6); keepPen(); };

  // All papers, in the three colours: for a new page or for the one that is open.
  const papers = (b, title, now, take) => { let tint = now.tint; const show = () => open(b, title, h("div", { class: "papers" }, [[Ink.TINT.white, T("白色", "White")], [Ink.TINT.cream, T("米色", "Cream")], [Ink.TINT.dark, T("深色", "Dark")]].map(([v, w]) => h("button", { type: "button", class: tint === v ? "on" : "", "aria-pressed": String(tint === v), onclick: () => { tint = v; show(); } }, w))), h("div", { class: "tiles2" }, Ink.PAPERS.map((k) => { const q = { paper: k, tint, size: now.size }; return tile(q, NAME[k], () => { used(q); take(q); }, k === now.paper && tint === now.tint); }))); show(); };

  let where = 1;
  const add = (b) => {
    const now = like(c.page()), at = () => (where === 0 ? c.at() : where === 1 ? c.at() + 1 : c.note().pages.length), put = (q) => { used(q); c.addPage(at(), q); };
    const recent = [now, ...(pen.recents || []), { ...now, paper: "blank" }, { ...now, paper: "lines" }, { ...now, paper: "grid" }].filter((q, i, l) => l.findIndex((x) => same(x, q)) === i).slice(0, 4);
    open(b, T("添加頁面", "Add a page"),
      h("div", { class: "papers" }, [T("之前", "Before"), T("之後", "After"), T("最末頁", "At the end")].map((w, i) => h("button", { type: "button", class: where === i ? "on" : "", "aria-pressed": String(where === i), onclick: () => { where = i; add(b); } }, w))),
      h("div", { class: "cap2" }, T("最近使用的範本", "Recent templates")), h("div", { class: "tiles2" }, recent.map((q, i) => tile(q, i ? NAME[q.paper] : T("目前範本", "Like this one"), () => put(q)))),
      group("", line("paper", T("更多範本", "More templates"), () => papers(b, T("選擇範本", "Choose a template"), now, put), { stay: true }), line("shelf", T("素材庫的範本", "Templates from the library"), () => c.library(at())), line("image", T("圖片", "Picture"), async () => c.pagesOf(await c.pick("image/*"), at())), c.canScan() && line("scan", T("掃描文件", "Scan a document"), () => c.scan(at())), line("camera", T("拍照", "Take a photo"), async () => c.pagesOf(await c.pick("image/*", false, true), at())), line("save", T("匯入檔案", "Import a file"), async () => c.pagesOf(await c.pick(".pdf,.sdocx,.xopp,.noteplus,.zip,image/*,application/pdf"), at()))));
  };

  const share = async (b) => {
    const others = await c.takers(), air = c.air(), way = (full) => () => c.cast(full), n = c.at() + 1;
    open(b, T("分享與匯出", "Share and export"),
      group(T("匯出", "Export"), line("page1", T("這一頁（PDF）", "This page (PDF)"), () => c.pdf([c.page().id], n), { note: String(n) }), line("save", T("整份筆記（PDF）", "The whole note (PDF)"), () => c.pdf(), { note: T(`${c.note().pages.length} 頁`, `${c.note().pages.length} pages`) }), line("image", T("這一頁（圖片）", "This page (picture)"), () => c.png(n)), c.pptx && line("file", T("PowerPoint（可編輯）", "PowerPoint (editable)"), () => c.pptx()), line("file", T("備份檔（含錄音）", "Backup file with recordings"), c.backup), line("print", T("列印", "Print"), c.print)),
      others.length > 0 && group(T("交給其他套件", "Hand over to another package"), others.map((o) => line(o.icon || "share", T(o.zh, o.en), () => c.onward(o)))),
      c.PC ? null : group(T("投影到電腦", "Show on the PC"), line("cast", T("跟隨畫面", "Follow my view"), way(false), { on: !!air && !air.full, sub: T("觀眾看到您正在看的範圍，不含工具", "Others see the part you look at, without the tools") }), line("page1", T("完整頁面", "The whole page"), way(true), { on: !!air && air.full, sub: T("觀眾看到整頁，不隨您放大", "Others see all of the page, whatever you zoom") }), air && line("close", T("結束投影", "Stop showing"), c.castOff, { bad: true })),
      c.PC ? null : group(T("直接投影到電視或投影機", "Straight to a TV or projector"), line("full", T("只留頁面並全螢幕", "Only the page, full screen"), c.mirror, { sub: T("再開啟系統的螢幕鏡像，或接上 HDMI，不需要電腦", "Then switch on screen mirroring or plug in HDMI; no PC needed") })));
  };

  const KINDS = [["pen", T("筆跡", "Pen strokes")], ["marker", T("螢光筆", "Highlighter")], ["tape", T("膠帶", "Tape")], ["text", T("文字", "Text")], ["note", T("便利貼", "Sticky notes")], ["picture", T("圖片", "Pictures")], ["table", T("表格", "Tables")], ["file", T("附加檔案", "Attached files")]];
  const kind = (s) => (s.t === "s" ? (s.k === "marker" || s.k === "tape" ? s.k : "pen") : s.t === "x" ? (s.bg ? "note" : "text") : { i: "picture", b: "table", f: "file" }[s.t]);
  const wipe = (b) => {
    const p = c.page(), n = {}; for (const s of Object.values(p.items)) n[kind(s)] = (n[kind(s)] || 0) + 1; const there = KINDS.filter(([k]) => n[k]), what = new Set();
    const go = h("button", { type: "button", class: "wide2 warn", disabled: true, onclick: () => { shut(); c.wipe(Object.values(p.items).filter((s) => what.has(kind(s)))); } }, T("刪除", "Delete"));
    open(b, T("刪除特定項目", "Delete certain things"), there.length ? h("div", { class: "group2" }, there.map(([k, w]) => h("label", { class: "row flip" }, h("span", {}, w), h("small", { class: "aside" }, String(n[k])), h("input", { type: "checkbox", onchange: (e) => { if (e.target.checked) what.add(k); else what.delete(k); go.disabled = !what.size; } })))) : h("p", {}, T("這一頁沒有可刪除的內容。", "There is nothing on this page.")), there.length ? go : null);
  };

  const more = (b) => {
    const p = c.page(), n = c.at() + 1, all = c.note().pages.length, marked = c.note().marks[p.id];
    const dir = c.getDir ? c.getDir() : "vertical";
    const coverSingle = c.getCoverSingle ? c.getCoverSingle() : false;
    const face = h("canvas", { class: "face" }); menu(b, h("div", { class: "head2" }, h("b", {}, T(`第 ${n} 頁`, `Page ${n}`)), face),
      group("", line("mark", marked != null ? T("移除書籤", "Remove the bookmark") : T("加入書籤", "Add a bookmark"), () => c.mark(p.id), { on: marked != null }), line("outline", T("加入大綱", "Add to the outline"), () => c.ask(T("大綱標題", "Title in the outline"), marked || "", (t) => c.mark(p.id, t)), { note: marked || "" }), line("copy", T("複製頁面", "Duplicate the page"), () => c.twin(p.id)), h("div", { class: "row pair" }, icon("turn"), h("span", {}, T("轉動頁面", "Rotate the page")), btn("undo", T("向左轉", "To the left"), () => c.turn(p.id, -1)), btn("redo", T("向右轉", "To the right"), () => c.turn(p.id, 1))), p.bg ? null : line("paper", T("變更範本", "Change the template"), () => papers(b, T("變更範本", "Change the template"), like(p), (q) => c.setPaper(p, q)), { stay: true }), line("goto", T("前往頁面", "Go to a page"), c.goTo, { note: `1–${all}` })),
      group(T("頁面方向", "Page direction"),
        h("div", { class: "papers" }, [["vertical", T("直向捲動", "Vertical")], ["horizontal", T("橫向翻頁", "Horizontal")], ["spread", T("雙頁並排", "Two-page")]].map(([v, w]) => h("button", { type: "button", class: dir === v ? "on" : "", "aria-pressed": String(dir === v), onclick: () => { c.setDir?.(v); more(b); } }, w))),
        dir === "spread" && flip(T("封面單頁", "Single cover page"), coverSingle, (v) => { c.setCoverSingle?.(v); more(b); })),
      group(T("清除", "Clear"), line("eraser", T("刪除特定項目", "Delete certain things"), () => wipe(b), { stay: true }), line("clear", T("清除頁面", "Clear the page"), () => c.wipe(Object.values(p.items)), { bad: true }), line("bin", T("刪除頁面", "Delete the page"), () => c.delPage(p.id), { bad: true })),
      group(T("書寫", "Writing"),
        c.soundLabel && line(c.soundOn?.() ? "sound" : "soundOff", T("書寫聲音", "Writing sound"), () => c.openSettings?.("sound"), { note: c.soundLabel() }),
        flip(T("物件對齊", "Align things"), pen.align !== false, (v) => { pen.align = v; keepPen(); }),
        flip(T("手指只移動頁面", "Fingers only move the page"), pen.finger, (v) => { pen.finger = v; keepPen(); }),
        flip(T("鎖定縮放", "Lock the zoom"), !!pen.lock, (v) => { pen.lock = v; keepPen(); }),
        flip(T("左手模式", "Left-handed"), !!pen.left, c.lefty),
        line("fit", T("符合寬度", "Fit the width"), c.fitWide)),
      group(T("筆記與設定", "Note & Settings"),
        c.openSettings && line("settings", T("設定", "Settings"), () => c.openSettings()),
        line("spark", T("AI 功能", "AI functions"), () => c.ai.panel(b), { stay: true, note: c.ai.count() ? T(`已開啟 ${c.ai.count()} 項`, `${c.ai.count()} on`) : T("關閉", "Off") }),
        line("help", T("使用導覽", "Take the tour"), c.tour),
        line("full", T("全螢幕", "Full screen"), c.whole),
        line("bin", T("移到垃圾桶", "Move to the bin"), c.trash, { bad: true })));
    c.mini(face, p, 44);
  };
  return { add, share, more };
};
