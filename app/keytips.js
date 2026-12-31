// Everything with the keys: a press of Alt puts a sign on each thing that can be pressed, and typing the sign presses it.
"use strict";
const KeyTips = ({ busy = () => false } = {}) => {
  const WHAT = 'button,a[href],select,input,textarea,[role="menuitem"],[role="tab"],summary,label.dot', LETTERS = "ASDFGHJKLEWRTUIOPCVBNMXYZQ";
  let box = null, list = [], typed = "", alone = false, next = 0;
  // The window on top is meant: an open menu, then a dialog, then the page.
  const layer = () => { const l = [...document.querySelectorAll('.desk-menu,[role="menu"],.pop:not(.bye),.quick'), ...document.querySelectorAll(".veil")].filter((e) => e.isConnected && e.getClientRects().length); const menus = l.filter((e) => !e.classList.contains("veil")), veil = l.filter((e) => e.classList.contains("veil")).at(-1); return menus.at(-1) || veil || document.body; };
  const seen = (e) => {
    if (e.disabled || e.closest("[inert],[hidden]") || (e.tagName === "INPUT" && e.type === "hidden")) return null;
    const r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.bottom < 4 || r.right < 4 || r.top > innerHeight - 4 || r.left > innerWidth - 4) return null;
    const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1), at = document.elementFromPoint(x, y); return at && (e.contains(at) || at.contains(e) || e.closest("label")?.contains(at)) ? r : null;
  };
  // One sign as long as they last, 1 to 9 first in a menu; when there are more, some letters begin a sign of two.
  const signs = (n, menu) => {
    const one = [...(menu ? "123456789" : ""), ...LETTERS]; if (n <= one.length) return one.slice(0, n);
    let lead = 1; while (one.length - lead + lead * LETTERS.length < n && lead < LETTERS.length) lead++;
    const out = one.slice(0, one.length - lead); for (const a of one.slice(one.length - lead)) for (const b of LETTERS) if (out.length < n) out.push(a + b); return out;
  };
  const shut = () => { cancelAnimationFrame(next); box?.remove(); box = null; list = []; typed = ""; };
  const draw = () => { for (const t of list) { const on = t.s.startsWith(typed); t.e.hidden = !on; t.e.replaceChildren(Object.assign(document.createElement("b"), { textContent: t.s.slice(0, typed.length) }), t.s.slice(typed.length)); } };
  const open = () => {
    shut(); const root = layer(), menu = root !== document.body && !root.classList.contains("veil"), l = [...root.querySelectorAll(WHAT)].filter((e) => !e.closest(".keytips")).map((e) => [e, seen(e)]).filter((x) => x[1]); if (!l.length) return false;
    const s = signs(l.length, menu); box = document.createElement("div"); box.className = "keytips"; box.setAttribute("aria-hidden", "true");
    list = l.slice(0, s.length).map(([to, r], i) => { const e = document.createElement("span"), wide = r.width > 150; e.style.left = Math.min(Math.max(wide ? r.left + 4 : r.left + r.width / 2, 12), innerWidth - 14) + "px"; e.style.top = Math.min(wide ? r.top + r.height / 2 - 9 : r.bottom - 9, innerHeight - 20) + "px"; if (!wide) e.style.transform = "translateX(-50%)"; box.append(e); return { s: s[i], e, to }; });
    document.body.append(box); draw(); return true;
  };
  const text = (e) => /TEXTAREA|SELECT/.test(e.tagName) || e.isContentEditable || (e.tagName === "INPUT" && !/checkbox|radio|button|color|file|range/.test(e.type));
  const press = (e) => {
    const before = layer(); shut(); if (text(e)) { e.focus(); return; } if (/range/.test(e.type || "")) { e.focus(); return; }
    // A menu may listen to the pointer; the click alone is what every button here answers to.
    const r = e.getBoundingClientRect(); e.focus?.({ preventScroll: true }); if (e.tagName === "LABEL") e.click(); else e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    // What opened by this press gets its signs at once, so that a way through several menus is typed in one go.
    const tab = e.getAttribute("role") === "tab"; let n = 0; const look = () => { if (box) return; const now = layer(); if (tab && now === before) { if (n++ > 6) open(); else next = requestAnimationFrame(look); return; } if (now !== before && now !== document.body && now.isConnected) { if (!text(document.activeElement || document.body)) open(); return; } if (n++ < 20) next = requestAnimationFrame(look); }; next = requestAnimationFrame(look);
  };
  const keys = (e) => {
    if (e.key === "Alt" && !e.ctrlKey && !e.shiftKey && !e.metaKey) { alone = !e.repeat || alone; e.preventDefault(); return; }
    alone = false; if (!box) return;
    if (e.ctrlKey || e.metaKey || e.altKey) { shut(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === "Escape") { shut(); return; } if (e.key === "Backspace") { if (typed) { typed = typed.slice(0, -1); draw(); } else shut(); return; }
    const c = /^Key([A-Z])$/.exec(e.code)?.[1] || /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (!c) { if (!/^(Shift|Control|Meta|Alt)$/.test(e.key)) shut(); return; }
    const l = list.filter((t) => t.s.startsWith(typed + c)); if (!l.length) return; typed += c; const hit = l.find((t) => t.s === typed); if (hit) press(hit.to); else draw();
  };
  const up = (e) => { if (e.key !== "Alt") return; e.preventDefault(); if (alone && !busy()) box ? shut() : open(); alone = false; };
  addEventListener("keydown", keys, true); addEventListener("keyup", up, true); addEventListener("pointerdown", () => { alone = false; shut(); }, true); addEventListener("wheel", shut, { capture: true, passive: true }); addEventListener("resize", shut); addEventListener("blur", () => { alone = false; shut(); });
  return { open, shut, signs, get on() { return !!box; } };
};
if (typeof module !== "undefined") module.exports = KeyTips;
