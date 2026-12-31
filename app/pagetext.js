// Typing right on the paper: the text of a page or a board is a rich text that is edited in place and drawn like everything else.
// A page has one running text that goes on by itself on the next page; a press beside it begins a free one.
"use strict";
const PageText = (c) => {
  const { T, h, oops, store, stage } = c, TOP = 64, SIDE = 64, LOW = 44, DAY = { "--bg": "#ffffff", "--float": "#ffffff", "--line": "#c9ced4", "--ink": "#1d2530", "--dim": "#66717d", "--accent": "#4C5E70", "--barbg": "#eef0f3", "--tabs": "#e3e6ea" }, NIGHT = { "--bg": "#1c1f24", "--float": "#262a30", "--line": "#4a5058", "--ink": "#e8ecf1", "--dim": "#a3abb5", "--accent": "#A4B3C2", "--barbg": "#2b3036", "--tabs": "#30353c" };
  const PAPER = ".tp-paper{background:none!important;height:auto!important;color:var(--ink);display:block!important}.tp-paper .tp-toc-rail,.tp-paper .tp-foot,.tp-paper .tp-print-title{display:none!important}.tp-paper .tp-body{display:block;height:auto;min-height:0}.tp-paper .tp-main{padding:0!important;overflow:visible!important}.tp-paper .tp-col{max-width:none!important}.tp-paper .tp-blocks{min-height:1.7em!important}.tp-paper .tp-blk{padding-left:0!important;content-visibility:visible!important}.tp-paper .tp-handle{left:-26px!important}";
  let live = null, css = null, line = Promise.resolve(); const isText = (s) => s?.t === "i" && s.pk?.p === "text", colours = (p) => (Ink.dark(p) ? NIGHT : DAY), dress = (e, p) => { for (const [k, v] of Object.entries(colours(p))) e.style.setProperty(k, v); };
  const sheet = async () => (css ??= await (await fetch("typing.css")).text());
  if (!document.querySelector("#tp-paper")) document.head.append(h("style", { id: "tp-paper" }, PAPER));
  const data = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(""); r.readAsDataURL(b); }), frame = () => new Promise((ok) => setTimeout(ok, 16));
  // The text as it will look, set beside the window: everything in it has arrived when this is done.
  const set = async (id, blocks, w, p) => {
    await c.words.parts(); const e = h("div", { style: `position:fixed;left:-20000px;top:0;width:${w}px` }); dress(e, p); document.body.append(e); const t = c.words.api(id).open(e, { v: 1, blocks }, () => {}), root = e.querySelector(".tp-root"); root.classList.add("tp-paper");
    const all = [...root.querySelectorAll(".tp-blk")], pics = blocks.map((b, i) => [b, all[i]]).filter(([b]) => b.t === "img" && b.f); await Promise.all(pics.map(async ([b, el]) => { const i = el?.querySelector("img"), f = i && (await store.file(id, b.f)); if (f) { i.src = await data(f); await i.decode().catch(() => {}); } }));
    const t0 = performance.now(), waits = () => [...root.querySelectorAll(".tp-imath")].some((x) => !x.childNodes.length) || [...root.querySelectorAll(".tp-math-view")].some((x) => !x.childNodes.length); while (waits() && performance.now() - t0 < 9000) await frame(); await frame();
    return { e, root, all, end: () => { t.close(); e.remove(); } };
  };
  const draw = async (s, p, from = 0, to = s.all.length) => {
    const w = s.e.clientWidth, box = s.root.querySelector(".tp-blocks").cloneNode(false), list = s.all.slice(from, to); let H = 0; for (const x of list) { const q = x.getBoundingClientRect(); H = Math.max(H, q.bottom - list[0].getBoundingClientRect().top); }
    box.removeAttribute("contenteditable"); for (const x of list) { const y = x.cloneNode(true), old = x.querySelectorAll("input"); y.querySelectorAll("input").forEach((i, k) => i.replaceWith(h("div", { class: i.className, style: "text-align:center" }, old[k].value))); for (const z of y.querySelectorAll(".tp-handle,textarea,button,select,.tp-tbl-bar,.tp-col-rz,.tp-img-rz")) z.remove(); y.querySelectorAll("[contenteditable]").forEach((z) => z.removeAttribute("contenteditable")); box.append(y); }
    const root = h("div", { class: "tp-root tp-paper", xmlns: "http://www.w3.org/1999/xhtml" }, h("style", {}, (await sheet()) + PAPER), box); dress(root, p); H = Math.ceil(H + 6); const x = new XMLSerializer().serializeToString(root), i = new Image();
    i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}"><foreignObject x="0" y="0" width="${w}" height="${H}">${x}</foreignObject></svg>`); await i.decode();
    const k = Math.min(3, 8000 / Math.max(w, H)), q = document.createElement("canvas"); q.width = Math.round(w * k); q.height = Math.round(H * k); q.getContext("2d").drawImage(i, 0, 0, q.width, q.height); const b = await new Promise((ok) => q.toBlob(ok, "image/png")); q.width = 0; return { b, H };
  };
  const plain = (blocks) => { try { return c.words.api("").plain({ v: 1, blocks }).slice(0, 20000); } catch { return ""; } }, empty = (l) => l.every((b) => /^(p|h\d|ul|ol|todo|quote)$/.test(b.t) && !(b.r || []).some((r) => (r.s || "").trim() || r.m));
  const item = async (id, p, s, from, to, blocks, o) => { const { b, H } = await draw(s, p, from, to), f = Ink.id() + ".png"; await store.putFile(id, f, b); return { t: "i", id: Ink.id(), f, x: o.x, y: o.y, w: s.e.clientWidth, h: H, pk: { p: "text", t: 1, ...(o.flow ? { flow: 1 } : {}), d: { v: 1, blocks } }, word: plain(blocks), at: o.at || Date.now() }; };

  // Lays blocks over pages: `page(i)` gives the page (a new one when there is none), `put(p, item, old)` places the drawn text.
  const pour = async (id, blocks, i, page, put, stop = () => false) => {
    for (;;) {
      const p = page(i), old = Object.values(p.items).find((x) => isText(x) && x.pk.flow), all = old ? [...blocks, ...old.pk.d.blocks] : blocks; if (!all.length) return i;
      const w = p.size[0] - SIDE * 2, room = p.size[1] - TOP - LOW, s = await set(id, all, w, p); let k = 0, last = i;
      try { let n = i; while (k < all.length) { const q = n === i ? p : page(n), top = s.all[k].getBoundingClientRect().top, r = q.size[1] - TOP - LOW || room; let j = k + 1; while (j < all.length && s.all[j].getBoundingClientRect().bottom - top <= r) j++; if (j < all.length && j - k > 1 && /^h\d$/.test(all[j - 1].t)) j--; const more = n > i && Object.values(q.items).find((x) => isText(x) && x.pk.flow); if (more) { blocks = all.slice(k); s.end(); return pour(id, blocks, n, page, put, stop); } put(q, await item(id, q, s, k, j, all.slice(k, j), { x: SIDE, y: TOP, flow: true }), n === i ? old : null); last = n; k = j; n++; if (stop()) break; } } finally { s.e.isConnected && s.end(); }
      return last;
    }
  };

  const place = () => { if (!live) return; const r = c.rectOf(live.p), v = c.view(); if (!r) return; Object.assign(live.e.style, { left: (r.x + live.x) * v.z - v.sx + "px", top: (r.y + live.y) * v.z - v.sy + "px", width: live.w + "px", transform: `scale(${v.z})` }); };
  let openSeq = 0;
  const open = async (p, o = {}) => {
    const n = c.note(), k = ++openSeq; end(); if (!n) return; await c.words.parts(); if (k !== openSeq || c.note() !== n) return; const old = o.item || null, blocks = old ? [...(o.before || []), ...structuredClone(old.pk.d.blocks)] : o.blocks || [{ id: Ink.id(), t: "p", r: [] }], e = h("div", { class: "onpaper" }); dress(e, p);
    const me = { e, p, n, old, x: old?.x ?? o.x ?? SIDE, y: old?.y ?? o.y ?? TOP, w: old?.w ?? o.w ?? p.size[0] - SIDE * 2, flow: old ? !!old.pk.flow : !!o.flow, changed: !!o.changed, doc: { v: 1, blocks } }; live = me; if (old) { old._edit = true; p._v = (p._v || 0) + 1; c.redraw(); }
    stage.append(e); place(); const page = c.words.api(n.id).open(e, me.doc, (d) => { if (live !== me) return; me.doc = d; me.changed = true; c.typed(); keep(me); spill(me).catch(oops); }); e.querySelector(".tp-root").classList.add("tp-paper"); me.page = page;
    for (const t of ["pointerdown", "pointerup", "click", "dblclick"]) e.addEventListener(t, (v) => v.stopPropagation());
    if (o.caret) page.focusAt(o.caret.id, o.caret.start); else if (o.client) { const q = document.caretRangeFromPoint?.(...o.client); if (q && e.contains(q.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(q); e.querySelector(".tp-blocks").focus({ preventScroll: true }); } else page.focusAt(blocks.at(-1).id, 1e9); } else page.focusAt(blocks.at(-1).id, 1e9);
    follow1(); return me;
  };
  // While writing, the text itself is saved with the page; its picture follows at the end.
  const keep = (me) => { if (!me.old && empty(me.doc.blocks)) return; const p = me.p; if (!me.temp) { me.temp = me.old ? me.old : { t: "i", id: Ink.id(), x: me.x, y: me.y, w: me.w, h: 40, pk: { p: "text", ...(me.flow ? { flow: 1 } : {}), d: me.doc }, at: Date.now(), _edit: true }; if (!me.old) p.items[me.temp.id] = me.temp; else { me.was = structuredClone(Object.fromEntries(Object.entries(me.old).filter(([k]) => k[0] !== "_"))); } } me.temp.pk = { ...me.temp.pk, d: me.doc }; me.temp.word = plain(me.doc.blocks); delete me.temp.f; me.temp.f = me.was?.f; c.touch(p); };
  const caretBlock = () => live?.page.caret();
  const follow1 = () => { if (!live) return; const q = getSelection(), r = q?.rangeCount && live.e.contains(q.anchorNode) ? q.getRangeAt(0).getBoundingClientRect() : null, b = r && r.height ? r : (q?.anchorNode?.nodeType === 1 ? q.anchorNode : q?.anchorNode?.parentElement)?.getBoundingClientRect?.(); if (!b || !live.e.contains(q.anchorNode)) return; const v = stage.getBoundingClientRect(), low = b.bottom - (v.bottom - 70), up = b.top - (v.top + 80); if (low > 0) c.scroll(low); else if (up < 0) c.scroll(up); };
  // What is below the lower edge goes on, on the next page, and the caret with it.
  const spill = async (me) => {
    follow1(); if (me.busy || c.isBoard() || !me.flow) return; const v = c.view().z, all = [...me.e.querySelectorAll(".tp-blk")], top = me.e.getBoundingClientRect().top, room = me.p.size[1] - LOW - me.y, k = all.findIndex((x) => (x.getBoundingClientRect().bottom - top) / v > room); if (k < 1) return;
    me.busy = true; const at = caretBlock(), l = me.doc.blocks, head = l.slice(0, k), tail = l.slice(k), i = c.indexOf(me.p), own = !!tail.find((b) => b.id === at?.id);
    // The next page takes the keys at once; the page before is drawn afterwards.
    if (own) { const p = c.pageAt(i + 1), next = Object.values(p.items).find((x) => isText(x) && x.pk.flow); me.doc = { v: 1, blocks: head }; me.e.style.clipPath = `inset(-40px -60px ${Math.max(0, me.e.offsetHeight - all[k].offsetTop)}px -60px)`; me.changed = true; c.show(p); const at2 = await open(p, { item: next, before: tail, blocks: tail, flow: true, changed: true, caret: at }); if (at2) { at2.changed = true; keep(at2); } }
    else { try { me.page.replace({ v: 1, blocks: head }); me.doc = { v: 1, blocks: head }; keep(me); if (at) me.page.focusAt(at.id, at.start); const first = c.pageAt(i + 1), work = line.then(() => pour(me.n.id, tail, i + 1, (n) => (n === i + 1 ? first : c.pageAt(n)), (p, it, old) => c.change(p, [it], old ? [old] : [], true, me.n), () => c.note() !== me.n)); line = work.catch(() => {}); await work; } finally { me.busy = false; } }
  };
  const end = () => {
    if (!live) return line; const me = live; live = null; if (!me.busy) me.page && (me.doc = me.page.doc);
    // Only when the picture is there does the page take the text back from the editor.
    return (line = line.then(async () => {
      const p = me.p, clear = () => { me.page?.close(); me.e.remove(); }, cur = me.temp; try {
        if (!me.changed) { if (me.old) delete me.old._edit; clear(); p._v = (p._v || 0) + 1; c.redraw(); return; }
        let it = null; if (!empty(me.doc.blocks)) { const s = await set(me.n.id, me.doc.blocks, me.w, p); try { it = await item(me.n.id, p, s, 0, s.all.length, me.doc.blocks, { x: me.x, y: me.y, flow: me.flow, at: me.old?.at }); await c.ready(me.n, it.f); } finally { s.end(); } }
        if (cur) delete p.items[cur.id]; if (me.old) { delete p.items[me.old.id]; if (me.was) p.items[me.was.id] = me.was; } const o = me.was || me.old; if (o) delete o._edit; c.change(p, it ? [it] : [], o ? [o] : [], false, me.n); clear();
      } catch (x) { if (cur) delete cur._edit; if (me.old) delete me.old._edit; clear(); oops(x); }
    }));
  };
  // A press with the text tool: into the text that is there, on with the running one, or a free one.
  const press = (q, client) => { const l = Object.values(q.p.items).filter(isText).reverse(), hit = l.find((s) => q.x > s.x - 6 && q.x < s.x + s.w + 6 && q.y > s.y - 6 && q.y < s.y + s.h + 6), flow = l.find((s) => s.pk.flow); if (hit) return open(q.p, { item: hit, client }); if (!c.isBoard()) { if (flow && q.y > flow.y + flow.h) return open(q.p, { item: flow }); if (!flow && q.y < q.p.size[1] * 0.5 && q.x < q.p.size[0] * 0.5) return open(q.p, { flow: true }); } const x = Math.max(12, q.x), most = c.isBoard() ? 520 : q.p.size[0] - x - 24; return open(q.p, { x: most < 160 ? q.p.size[0] - 184 : x, y: Math.max(12, q.y - 14), w: Math.max(160, Math.min(520, most)) }); };
  // Text whose formulas were put down before there was an engine to draw them.
  const formulas = (s) => s.pk.d.blocks.some((b) => b.t === "math" || (b.r || []).some((r) => r.m !== undefined) || (b.rows || []).some((r) => r.some((x) => (Array.isArray(x) ? x : x?.r || []).some((q) => q.m !== undefined))));
  const heal = (p, s) => { if (s._heal || s._edit) return; s._heal = true; const n = c.note(); line = line.then(async () => { const g = await set(n.id, s.pk.d.blocks, s.w, p); try { const it = await item(n.id, p, g, 0, g.all.length, s.pk.d.blocks, { x: s.x, y: s.y, flow: s.pk.flow, at: s.at }); if (p.items[s.id] === s && c.note() === n) c.change(p, [it], [s], true); } finally { g.end(); } }).catch(() => {}); };
  return { isText, formulas, open, end, place, press, heal, pour, set, get on() { return !!live; }, get live() { return live; }, get busy() { return line; } };
};
