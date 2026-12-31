// The quick ring around the tip of the pen. The tool the pen is over opens its own second layer; a tool without choices has none.
"use strict";
const QuickRing = ({ h, icon, T, sheet, items, swap, change }) => {
  const R = 96, R2 = 152, NS = "http://www.w3.org/2000/svg", TAU = Math.PI * 2;
  let mid = null, wait = 0, last = null, box = null, list = [], at = -1, sub = [], pick = null, subs = [], word = null, arc = null, from = null, moved = false, held = null, spanAt = 0, far = 0, rest = 0, grab = null, press = 0;
  const shut = () => { cancelAnimationFrame(wait); wait = 0; mid = null; clearTimeout(rest); clearTimeout(press); grab = null; const b = box; box = null; if (b) { b.style.pointerEvents = "none"; if (!b.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) b.remove(); else b.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.9)" }], { duration: 160, easing: "cubic-bezier(.4,0,.8,.4)", fill: "forwards" }).onfinish = () => b.remove(); } at = -1; pick = null; subs = []; };
  const put = (e, a, k) => { e.style.left = Math.cos(a) * k + "px"; e.style.top = Math.sin(a) * k + "px"; };
  const angle = (i) => -Math.PI / 2 + (i * TAU) / list.length;
  const say = (t) => { word.textContent = t || ""; };
  const face = (o, cls) => {
    const e = h("button", { type: "button", class: `${cls} ${o.c ? "dot" : "b"}${o.w ? " width" : ""}${o.round ? " round" : ""}${o.on ? " on" : ""}`, title: o.word, "aria-label": o.word, role: "menuitem", disabled: !!o.off });
    if (o.tint) e.style.setProperty("--c", o.tint);
    if (o.c) e.style.setProperty("--c", o.c); else if (o.w) { e.style.setProperty("--w", o.w + "px"); e.append(h("i")); } else if (o.text) e.append(h("b", {}, o.text)); else e.append(icon(o.icon));
    return e;
  };
  const done = (o) => { if (!o || o.off) return; navigator.vibrate?.(8); shut(); o.run(); };
  const calm = () => !Element.prototype.animate || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fade = (e) => { e.style.pointerEvents = "none"; if (calm()) return e.remove(); e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: "ease-out", fill: "forwards" }).onfinish = () => e.remove(); };
  // The second layer lies outside the tool it belongs to.
  const second = (i) => {
    if (i === at) return;
    at = i; pick = null;
    if (arc.getAttribute("d")) { const old = arc.cloneNode(); arc.before(old); fade(old); } subs.forEach(fade); subs = []; arc.setAttribute("d", "");
    [...box.querySelectorAll(".r1")].forEach((e, n) => { e.classList.toggle("at", n === i); if (e.hasAttribute("aria-expanded")) e.setAttribute("aria-expanded", String(n === i)); });
    if (i < 0) { say(""); return; }
    say(list[i].word);
    sub = list[i].off ? [] : list[i].sub || [];
    if (!sub.length) return;
    navigator.vibrate?.(4);
    const step = 41 / R2, t = ((sub.length - 1) / 2) * step, a = angle(i), p = (q) => `${(Math.cos(q) * R2).toFixed(1)} ${(Math.sin(q) * R2).toFixed(1)}`;
    spanAt = t + step;
    arc.setAttribute("d", t ? `M${p(a - t)}A${R2} ${R2} 0 ${2 * t > Math.PI ? 1 : 0} 1 ${p(a + t)}` : `M${p(a)}l.01 0`);
    subs = sub.map((o, n) => { const e = face(o, "r2"); put(e, a - t + n * step, R2); e.addEventListener("click", () => done(o)); return e; });
    box.append(...subs);
    if (!calm()) {
      const slow = { duration: 220, easing: "cubic-bezier(.16,.84,.3,1)" };
      arc.animate([{ opacity: 0, transform: `translate(${Math.cos(a) * -18}px,${Math.sin(a) * -18}px)` }, { opacity: 1, transform: "none" }], slow);
      subs.forEach((e) => e.animate([{ opacity: 0, transform: `translate(-50%, -50%) translate(${Math.cos(a) * -18}px,${Math.sin(a) * -18}px)` }, { opacity: 1, transform: "translate(-50%, -50%)" }], slow));
    }
  };
  const over = (x, y, still) => {
    if (!box) return;
    const f = mid ||= box.getBoundingClientRect(), dx = x - f.left, dy = y - f.top, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), gap = (p, q) => Math.abs(((p - q + Math.PI * 3) % TAU) - Math.PI);
    const out = d > far + 0.2; far = d; clearTimeout(rest);
    if (d < 46) { point(null); return; }
    if (subs.length && d > R + 27 && gap(a, angle(at)) < spanAt) {
      const step = 41 / R2, n = Math.round(((((a - angle(at) + Math.PI * 3) % TAU) - Math.PI) / step) + (sub.length - 1) / 2);
      point(d < R2 + 34 ? n : null); return;
    }
    point(null);
    // On its way out to the second layer the pen may pass over the next tool; it counts only when the pen stays there.
    if (!still && out && subs.length && d > R + 3 && gap(a, angle(at)) < spanAt) { rest = setTimeout(() => over(x, y, true), 110); return; }
    // At the border of two tools the one in use stays until the pen is clearly over the other.
    if (at >= 0 && gap(a, angle(at)) < (TAU / list.length) * 0.62) return;
    if (d < R + 30) second(((Math.round(((a + Math.PI / 2) / TAU) * list.length) % list.length) + list.length) % list.length);
  };
  const point = (n) => { pick = n != null && sub[n] && subs[n] ? n : null; subs.forEach((e, k) => e.classList.toggle("at", k === pick)); if (at >= 0) say(pick == null ? list[at].word : sub[pick].word); };
  const open = (x, y, down) => {
    shut();
    list = items(); if (!list.length) return;
    const f = sheet().getBoundingClientRect(), need = R2 + 26, fit = (v, l) => (l < need * 2 ? l / 2 : Math.min(Math.max(v, need), l - need));
    const s = document.createElementNS(NS, "svg"), c = document.createElementNS(NS, "circle");
    arc = document.createElementNS(NS, "path"); arc.setAttribute("stroke-width", 42); arc.setAttribute("d", "");
    c.setAttribute("r", R); c.setAttribute("stroke-width", 52); s.append(arc, c);
    word = h("span", { class: "say1", role: "status" });
    box = h("div", { class: "quick round2", role: "menu", "aria-label": T("快捷圓環", "Quick ring") }, s, word);
    list.forEach((o, i) => {
      const e = face(o, "r1"); put(e, angle(i), R);
      if (o.sub?.length) { e.setAttribute("aria-haspopup", "true"); e.setAttribute("aria-expanded", "false"); }
      // A finger or a pen that is not seen in the air: the first press chooses the tool and shows its second layer.
      let seen = false;
      e.addEventListener("pointerdown", (v) => {
        if (grab) return;
        seen = at === i && moved; second(i); clearTimeout(press);
        const p = [v.clientX, v.clientY]; box._p = { id: v.pointerId, p };
        press = setTimeout(() => { if (!box) return; box._p = null; grab = { i, to: i, p, id: v.pointerId, moved: false }; second(-1); box.classList.add("editing"); e.classList.add("grab"); say(T("拖動換位置，放開可更換", "Drag to move, let go to change")); navigator.vibrate?.(18); }, 480);
      });
      e.addEventListener("focus", () => { if (e.matches(":focus-visible")) second(i); });
      e.addEventListener("click", (v) => {
        clearTimeout(press); if (box) box._p = null; if (grab || box?.classList.contains("editing")) return;
        if (o.off) return;
        if (!o.sub?.length || (seen && v.detail)) return done(o);
        if (e.dataset.done) return shut();
        e.dataset.done = "1"; navigator.vibrate?.(8); o.run(); second(i);
        [...box.querySelectorAll(".r1")].forEach((q) => q.classList.toggle("on", q === e));
      });
      box.append(e);
    });
    sheet().append(box);
    box.style.left = fit(x, f.width) + "px"; box.style.top = fit(y, f.height) + "px";
    from = null; moved = false; held = down ?? null;
    navigator.vibrate?.(12);
  };
  addEventListener("pointermove", (e) => {
    if (box && grab && e.pointerId === grab.id) {
      const f = box.getBoundingClientRect(), dx = e.clientX - f.left, dy = e.clientY - f.top; if (Math.hypot(e.clientX - grab.p[0], e.clientY - grab.p[1]) > 12) grab.moved = true; if (!grab.moved) return;
      const l = [...box.querySelectorAll(".r1")]; grab.to = ((Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / TAU) * list.length) % list.length) + list.length) % list.length;
      l[grab.i].style.left = dx + "px"; l[grab.i].style.top = dy + "px"; l.forEach((q, n) => q.classList.toggle("into", n === grab.to && n !== grab.i)); return;
    }
    if (box?._p && e.pointerId === box._p.id && Math.hypot(e.clientX - box._p.p[0], e.clientY - box._p.p[1]) > 14) { clearTimeout(press); box._p = null; }
    if (!box || grab || (held != null ? held !== e.pointerId : e.pointerType === "touch")) return;
    from ||= [e.clientX, e.clientY];
    if (!moved && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) return;
    moved = true; last = [e.clientX, e.clientY]; wait ||= requestAnimationFrame(() => { wait = 0; if (box && !grab) over(last[0], last[1]); });
  }, true);
  addEventListener("pointerup", (e) => {
    if (box?._p?.id === e.pointerId) { clearTimeout(press); box._p = null; }
    if (!box || !grab || e.pointerId !== grab.id) return; const g = grab, f = box.getBoundingClientRect(), o = sheet().getBoundingClientRect(); e.stopPropagation(); shut();
    if (g.moved && g.to !== g.i) { swap(g.i, g.to); open(f.left - o.left, f.top - o.top); } else change(g.i);
  }, true);
  addEventListener("pointerup", (e) => { if (!box || held !== e.pointerId) return; held = null; if (!moved) return; if (wait) { cancelAnimationFrame(wait); wait = 0; over(e.clientX, e.clientY); } moved = false; const o = pick != null ? sub[pick] : list[at]; const f = box.getBoundingClientRect(); if (o && Math.hypot(e.clientX - f.left, e.clientY - f.top) >= 46) done(o); }, true);
  addEventListener("pointercancel", (e) => {
    if (held === e.pointerId) held = null;
    if (box?._p?.id === e.pointerId) { clearTimeout(press); box._p = null; }
    if (box && grab && e.pointerId === grab.id) shut();
  }, true);
  return { open, shut, get on() { return !!box; }, get held() { return !!box && held != null; } };
};
