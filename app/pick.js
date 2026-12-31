// Choosing on the shelf: a long press begins it, sliding on takes the neighbours along, a press adds or takes away.
"use strict";
const Pick = ({ T, h, icon, menu, shut, app, acts, changed }) => {
  let set = null, grid = null, head = null, was = null, bar = null, s = null, eat = 0, roll = 0;
  const keys = () => [...grid.querySelectorAll(".note[data-key]")], at = (x, y) => document.elementFromPoint(x, y)?.closest(".note[data-key]");
  const show = () => {
    app.classList.toggle("picking", !!set); if (!grid) return;
    for (const e of keys()) { const on = !!set?.has(e.dataset.key); e.classList.toggle("picked", on); const b = e.querySelector(".cover"); if (set) b?.setAttribute("aria-pressed", String(on)); else b?.removeAttribute("aria-pressed"); }
    if (!set) { if (was) { head.replaceChildren(...was); head.style.minHeight = ""; head.classList.remove("pick-head"); was = null; } bar?.remove(); bar = null; return; }
    const all = keys(), n = set.size, full = n > 0 && n === all.length;
    if (!was) { head.style.minHeight = head.offsetHeight + "px"; was = [...head.childNodes]; head.classList.add("pick-head"); }
    head.replaceChildren(
      h("button", { type: "button", class: "pick-all" + (full ? " on" : ""), "aria-pressed": String(full), onclick: () => { set = new Set(full ? [] : all.map((e) => e.dataset.key)); show(); } }, h("i", { class: "pick-badge" }, icon("check")), h("span", {}, T("全選", "All"))),
      h("b", { role: "status" }, n ? T(`已選取 ${n} 個`, `${n} selected`) : T("選取項目", "Select items")),
      h("button", { type: "button", class: "pick-end", onclick: end }, T("取消", "Cancel")));
    if (!bar) { bar = h("div", { class: "pick-bar", role: "toolbar", "aria-label": T("選取的項目", "Selected items") }); app.append(bar); }
    bar.replaceChildren(...acts([...set]).filter(Boolean).map(([i, w, fn, o = {}]) => h("button", { type: "button", class: (o.warn ? "warn " : "") + (o.pop ? "b on-pop" : ""), disabled: !n || !!o.off, onclick: (e) => fn(e.currentTarget) }, icon(i), h("span", {}, w))));
  };
  const begin = (k) => { set ||= new Set(); if (k) set.add(k); changed(true); show(); };
  const end = () => { if (!set) return false; set = null; s = null; cancelAnimationFrame(roll); shut(); changed(false); show(); return true; };
  const reach = (x, y) => {
    const e = at(x, y); if (!e || !s?.on) return; const l = keys(), i = l.indexOf(e); if (i < 0 || i === s.i) return; s.i = i;
    set = new Set(s.base); for (let k = Math.min(s.from, i); k <= Math.max(s.from, i); k++) set.add(l[k].dataset.key); show();
  };
  const scroller = () => { let e = grid; while (e && !(e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e || document.scrollingElement; };
  const rolling = () => { if (!s?.on) return; const y = s.y, d = y < 110 ? (y - 110) / 9 : y > innerHeight - 150 ? (y - innerHeight + 150) / 9 : 0; if (!d) { roll = 0; return; } s.box.scrollTop += d; reach(s.x, y); roll = requestAnimationFrame(rolling); };
  const drop = () => { clearTimeout(s?.t); cancelAnimationFrame(roll); roll = 0; if (s?.on) eat = performance.now(); s = null; };
  const watch = (g, hd) => {
    grid = g; head = hd; was = null; bar?.remove(); bar = null; drop();
    g.addEventListener("pointerdown", (e) => {
      if (s) { drop(); return; } if (e.pointerType === "mouse" || e.button) return; const n = e.target.closest(".note[data-key]"); if (!n) return;
      eat = 0; s = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
      s.t = setTimeout(() => { if (!s || !n.isConnected) return; const l = keys(); s.on = true; s.from = s.i = l.indexOf(n); s.box = scroller(); s.base = new Set(set || []); navigator.vibrate?.(15); begin(n.dataset.key); }, 420);
    });
    g.addEventListener("contextmenu", (e) => { const n = e.target.closest(".note[data-key]"); if (!n) return; e.preventDefault(); if (e.pointerType === "mouse" || (!s && !eat)) begin(n.dataset.key); });
    g.addEventListener("touchmove", (e) => { if (s?.on && e.cancelable) e.preventDefault(); }, { passive: false });
    g.addEventListener("click", (e) => {
      if (performance.now() - eat < 500) { eat = 0; e.preventDefault(); e.stopPropagation(); return; }
      if (!set) return; const n = e.target.closest(".note[data-key]"); e.preventDefault(); e.stopPropagation(); if (!n) return; const k = n.dataset.key; if (!set.delete(k)) set.add(k); show();
    }, true);
    if (set) { const l = new Set(keys().map((e) => e.dataset.key)); for (const k of set) if (!l.has(k)) set.delete(k); show(); }
  };
  addEventListener("pointermove", (e) => {
    if (!s || e.pointerId !== s.id) return; s.x = e.clientX; s.y = e.clientY;
    if (!s.on) { if (Math.hypot(s.x - s.x0, s.y - s.y0) > 10) drop(); return; }
    reach(s.x, s.y); if (!roll) roll = requestAnimationFrame(rolling);
  });
  for (const t of ["pointerup", "pointercancel"]) addEventListener(t, (e) => { if (s && e.pointerId === s.id) drop(); });
  return { watch, begin, end, show, refresh: () => { if (set) { const l = new Set(keys().map((e) => e.dataset.key)); for (const k of set) if (!l.has(k)) set.delete(k); } show(); }, get on() { return !!set; } };
};
