// AlphaBook / Note Plus: library, nested folders, 3-mode pages, zoom engine, tools, settings, .sdocx import.
"use strict";
(async () => {
  const store = await Store.open(), T = Store.T, $ = (s, r = document) => r.querySelector(s), app = $("#app"), PC = store.kind === "pc", NAME = PC ? "Note Plus" : "AlphaBook";
  document.title = NAME;

  // Pens, colours and switches. On the PC the storage of the page is emptied after closing, so they are kept by AlphaZet.
  const mem = PC ? await (async () => {
    const o = { ...((await az.call("state.get", { key: "prefs" }).catch(() => null)) || {}) };
    let t = 0;
    const put = () => { clearTimeout(t); t = 0; az.call("state.set", { key: "prefs", value: o }).catch(() => {}); };
    addEventListener("pagehide", () => t && put());
    return new Proxy(o, {
      set: (q, k, v) => { q[k] = String(v); clearTimeout(t); t = setTimeout(put, 250); return true; },
      deleteProperty: (q, k) => { delete q[k]; clearTimeout(t); t = setTimeout(put, 250); return true; },
    });
  })() : (() => {
    const o = Object.create(null);
    return new Proxy(o, {
      get: (q, k) => { if (typeof k !== "string") return undefined; if (k in q) return q[k]; try { return localStorage.getItem(k) ?? undefined; } catch { return undefined; } },
      set: (q, k, v) => { const s = String(v); try { localStorage.setItem(k, s); delete q[k]; } catch { q[k] = s; } return true; },
      deleteProperty: (q, k) => { delete q[k]; try { localStorage.removeItem(k); } catch {} return true; },
    });
  })();

  // Migrate legacy mem.npLook collision safely (separating npTheme from npView)
  if (mem.npLook && !mem.npTheme && !mem.npView) {
    if (mem.npLook.startsWith("{")) mem.npView = mem.npLook;
    else mem.npTheme = mem.npLook;
  }
  const safeJson = (s, fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };

  const hear = () => Sound.set({ on: !!+mem.npScratch, vol: +mem.npScratch || 0.5 });
  hear();
  const colours = () => { if (!PC) document.documentElement.dataset.look = mem.npTheme || ""; };
  colours();

  let deviceMode = "tablet", hwKey = window.BookApp?.keyboard === true || mem.npKeyboard === "1", plan = null;
  const installedPacks = new Set(safeJson(mem.npPacks, []));
  const isTouchDevice = () => (!!window.BookApp?.keep && !BookApp.pc) || matchMedia("(pointer:coarse)").matches;
  const planDevice = () => (PC || window.BookApp?.pc ? "pc" : deviceMode === "phone" ? "phone" : deviceMode === "tablet" || isTouchDevice() ? "tablet" : "pc");
  const syncPlan = () => {
    const dev = planDevice();
    plan = typeof TouchPlan === "function"
      ? TouchPlan({ device: dev, pen: mem.npPenSeen === "1", keyboard: dev === "pc" ? true : (typeof window.BookApp?.keyboard === "boolean" ? window.BookApp.keyboard : hwKey), packs: installedPacks, T })
      : { has: () => true, grid: () => [], insert: () => ["latex", "camera", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage", "pictures", "pdf", "stickyNote"].map((id) => ({ id })), tools: () => ["circling", "writing", "marker", "eraser", "textBox", "shapes", "audioSync"].map((id) => ({ id })), kit: () => [], settings: () => [] };
    return plan;
  };
  const updateDevice = () => {
    let next = PC || window.BookApp?.pc ? "desktop" : Folders.classifyDevice(innerWidth, innerHeight);
    if (next === "desktop" && !PC && !window.BookApp?.pc && isTouchDevice()) next = "tablet";
    deviceMode = next;
    document.documentElement.dataset.device = next;
    syncPlan();
    return next;
  };
  updateDevice();
  addEventListener("keydown", (e) => {
    if (!hwKey && !PC && !window.BookApp?.pc && !/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || "") && !e.target?.isContentEditable && e.key && e.key !== "Unidentified" && (e.key.length === 1 || ["Enter", "Tab", "Backspace", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey)) {
      hwKey = true; mem.npKeyboard = "1"; syncPlan(); if (note) tools();
    }
  }, true);

  const h = (t, a = {}, ...k) => {
    const e = document.createElement(t);
    for (const [n, v] of Object.entries(a || {}))
      if (n.startsWith("on")) e.addEventListener(n.slice(2), v);
      else if (n === "class") e.className = v;
      else if (v === true) e.setAttribute(n, "");
      else if (v !== false && v != null) e.setAttribute(n, v);
    e.append(...k.flat(9).filter((x) => x != null && x !== false));
    return e;
  };

  const I = { goto2: "M9 5l7 7-7 7", twin: "M4 4h11v11H4zM9 18.500V20h11V9h-1.500M9.500 7v5M7 9.500h5", close3: "M12 3a9 9 0 100 18 9 9 0 000-18zM7.900 12h.200M11.900 12h.200M15.900 12h.200", cut: "M6.500 9a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM6.500 20a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM8.600 7.800L20 17M8.600 16.200L20 7", crop: "M7 3v14h14M3 7h14v14", help: "M12 3a9 9 0 100 18 9 9 0 000-18zM9.300 9.200a2.800 2.800 0 115 1.800c-1 .900-2.300 1.300-2.300 2.900M12 17v.200", samsung: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5", shelf: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.500 13l1.200 2.500 2.800.300-2 1.900.500 2.800-2.500-1.400-2.500 1.400.500-2.800-2-1.900 2.800-.300z", brush2: "M20 3c-5 3-9 7-11 11l3 3c4-2 8-6 11-11zM8 15c-3 0-3 3-5 5 3 1 8 0 8-3", smudge: "M8 20c-3-2-4-6-3-9l2-6 3 1-1 4 7-5 2 2-5 6c4-1 5 2 3 5-2 2-5 3-8 2", fill: "M4 12l8-8 8 8-8 8zM4 12h16M20 16c1 2 2 3 1 4s-3 0-3-1 1-2 2-3", picker: "M14 6l4 4M12 8l4 4-8 8H4v-4zM15 5l2-2 4 4-2 2", move: "M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3", liquify: "M3 8c4-5 7 4 11 0 3-3 5-2 7 0M3 16c4-5 7 4 11 0 3-3 5-2 7 0", hand: "M7 12V6a1.500 1.500 0 013 0v5V4a1.500 1.500 0 013 0v7V5a1.500 1.500 0 013 0v7l1-2a1.500 1.500 0 013 1l-3 7c-1 2-3 3-5 3-4 0-6-2-8-6l-1-2a1.500 1.500 0 013-1z", layers: "M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5", adjust: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4", unseen: "M3 3l18 18M10 6c6-1 10 3 11 6-1 2-2 3-4 4M7 8c-2 1-3 2-4 4 2 4 7 7 12 5", upward: "M12 20V5M6 11l6-6 6 6", downward: "M12 4v15M6 13l6 6 6-6", merge: "M5 4h14v6H5zM12 13v7M9 17l3 3 3-3", cube: "M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9", mirror: "M12 3v18M9 7L3 17h6zM15 7l6 10h-6z", help: "M12 21a9 9 0 100-18 9 9 0 000 18M9.500 9.500a2.500 2.500 0 114 2c-1 .700-1.500 1.200-1.500 2.500M12 17h.01", share: "M12 15V3M8 7l4-4 4 4M5 11v9h14v-9", print: "M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z", outline: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01", turn: "M20 12a8 8 0 11-3-6.200M20 3v5h-5", goto: "M4 5h9v14H4zM11 12h10M17 8l4 4-4 4", clear: "M6 3h12v18H6zM9 9l6 6M15 9l-6 6", camera: "M4 7h4l2-3h4l2 3h4v13H4zM12 17a4 4 0 100-8 4 4 0 000 8", scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5", paper: "M6 3h12v18H6zM6 8h12M6 13h12", cast: "M3 8V6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2h-5M3 12a8 8 0 018 8M3 16a4 4 0 014 4", full: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5", unfull: "M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5", page1: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4", curtain: "M3 5h18v11H3zM3 5l18 11M9 20h6M12 16v4", shape: "M4 13h8v7H4zM14 4l6 9H8.500zM17 15a3 3 0 100 6 3 3 0 000-6z", note: "M5 4h14v10l-5 6H5zM14 20v-6h5", tape: "M3 9h18v7H3zM7 9v7M11 9v7M15 9v7", laser: "M4 20l9-9M12 8l4 4M18 3v3M21 6h-3M20 11l-2-1M13 4l1 2", kit: "M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v3", ruler: "M3 9h18v7H3zM7 9v3M11 9v4M15 9v3M19 9v4", clock: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2", table: "M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14M15 5v14", bits: "M5 5h6v6H5zM16 4l4 4-4 4-4-4zM5 14h6v6H5zM17 14a3 3 0 100 6 3 3 0 000-6z", clip: "M18 9l-7.500 7.500a2.500 2.500 0 01-3.500-3.500L15 5a3.800 3.800 0 015.500 5.500L12 19a5.500 5.500 0 01-8-8l7-7", eye: "M3 12c4-7 14-7 18 0-4 7-14 7-18 0zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z", s_line: "M5 19L19 5", s_arrow: "M5 19L19 5M10 5h9v9", s_box: "M4 6h16v12H4z", s_oval: "M12 5c5 0 8.500 3 8.500 7S17 19 12 19s-8.500-3-8.500-7S7 5 12 5z", s_triangle: "M12 5l8 14H4z", s_axes: "M12 21V4M9 7l3-3 3 3M3 13h17M17 10l3 3-3 3", fountain: "M12 21l-5-9 5-9 5 9zM12 3v9M12 12a1.500 1.500 0 100 3 1.500 1.500 0 000-3z", ball: "M9 3h6v9l-2 6h-2l-2-6zM9 9h6M12 18v3", pencil: "M8 21l-1-5L15 3l4 2.500L11 19zM7 16l4 3", brush: "M12 21c-3-2-3-6 0-10 3 4 3 8 0 10zM10 12V3h4v9", partial: "M4 17c4-6 6 4 9-2M16 10l4-4M8 19h12", whole: "M4 12c4-7 8 7 16 0M7 5l10 14", addpage: "M7 3h7l4 4v14H7zM12 10v7M8.500 13.500h7", star: "M12 4l2.500 5.200 5.500.700-4 3.900 1 5.600-5-2.700-5 2.700 1-5.600-4-3.900 5.500-.700z", camera: "M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10.500a3 3 0 100 6 3 3 0 000-6z", quick: "M13 3L5 14h6l-1 7 8-11h-6z", book: "M6 4h12v16H6zM9 4v16", pen: "M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3", marker: "M5 20h6M7 16l9-11 4 3-9 11-5 1 1-4z", eraser: "M9 19l-5-5 9-9 7 7-7 7H9zM8 10l7 7M9 19h11", lasso: "M12 5c5 0 8 2 8 5s-3 5-8 5-8-2-8-5 3-5 8-5zM7 14c-1 2 0 4 2 5", text: "M5 6V4h14v2M12 4v16M9 20h6", image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01", hand: "M8 12V6a1.5 1.5 0 013 0v5V4.500a1.500 1.500 0 013 0V11V6a1.500 1.500 0 013 0v8c0 4-2 6-5 6-4 0-5-2-7-6 0-1 1-2 3-1z", mic: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4", undo: "M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3", redo: "M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3", pages: "M5 4h9v13H5zM10 20h9V7", plus: "M12 5v14M5 12h14", back: "M15 5l-7 7 7 7", more: "M6 12h.01M12 12h.01M18 12h.01", mark: "M7 4h10v16l-5-4-5 4z", bin: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", copy: "M8 8h11v12H8zM5 16V4h10", play: "M8 5l11 7-11 7z", pause: "M8 5v14M16 5v14", stop: "M7 7h10v10H7z", save: "M12 4v11M8 11l4 4 4-4M5 20h14", search: "M11 5a6 6 0 100 12 6 6 0 000-12zM16 16l4 4", folder: "M4 6h6l2 2h8v11H4z", phone: "M8 3h8v18H8zM11 18h2", check: "M5 12.500l5 5L19 7", ring: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 9a3 3 0 100 6 3 3 0 000-6z", bar: "M4 9h16v6H4zM9 9v6M15 9v6", spark: "M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2z", file: "M7 3h7l4 4v14H7zM14 3v4h4", tidy: "M4 7h16M4 17h16M7 14l3-4 3 4 3-4", lock: "M6 11h12v9H6zM8 11V8a4 4 0 018 0v3", fit: "M3 5v14M21 5v14M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3", close: "M6 6l12 12M18 6L6 18", up: "M12 19V6M7 11l5-5 5 5", down: "M12 5v13M7 13l5 5 5-5", settings: "M12 9a3 3 0 100 6 3 3 0 000-6zM4 12h2M18 12h2M12 4v2M12 18v2" };
  const fill1 = (e, ...k) => e.replaceChildren(...k.flat(9).filter((x) => x != null && x !== false));
  Object.assign(I, TextBox.icons);
  const icon = (n) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.innerHTML = window.NoteSkin?.icons?.[n] || BookIcons[n] || `<path d="${I[n] || ""}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    return s;
  };
  const btn = (n, tip, fn, o = {}) => h("button", { type: "button", class: "b " + (o.class || ""), title: tip, "aria-label": tip, onclick: fn, id: o.id, disabled: o.disabled || false }, icon(n), o.word && h("span", {}, o.word));
  const say = (t, bad) => { const e = h("div", { class: "say" + (bad ? " bad" : ""), role: "status" }, t); document.body.append(e); setTimeout(() => e.remove(), bad ? 6000 : 2600); };
  const oops = (e) => say(e?.name === "QuotaExceededError" ? T("儲存空間不足，這份筆記尚未存檔。請清出空間後再離開。", "Storage is full and this note is not saved yet. Free some space before leaving it.") : e?.text || e?.message || String(e), true);
  const when = (t) => { const d = new Date(t), p2 = (n) => String(n).padStart(2, "0"); return `${d.getFullYear() === new Date().getFullYear() ? "" : `${d.getFullYear()}/`}${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const clock = (ms) => { const s = Math.floor(ms / 1000), z = (n) => String(n).padStart(2, "0"); return (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + z(Math.floor(s / 60) % 60) + ":" + z(s % 60); };

  // One small window at a time; Esc or a press beside it closes it.
  let pop = null, from = null;
  const shut = () => {
    if (!pop) return;
    const e = pop;
    pop = null;
    from?.classList.remove("open");
    from?.setAttribute("aria-expanded", "false");
    from = null;
    e.inert = true;
    e.classList.add("bye");
    e.tip?.remove();
    setTimeout(() => e.remove(), 130);
  };
  const menu = (at, ...kids) => {
    const again = pop && from === at;
    if (again) { pop.tip?.remove(); pop.remove(); pop = null; } else shut();
    const r = at.getBoundingClientRect();
    from = at;
    at.classList.add("open");
    at.setAttribute("aria-expanded", "true");
    pop = h("div", { class: "pop" + (again ? " still" : ""), role: "dialog" }, ...kids);
    document.body.append(pop);
    if (innerHeight - r.bottom > 330) pop.style.maxHeight = innerHeight - r.bottom - 16 + "px";
    else pop.style.maxHeight = Math.max(240, innerHeight - 32) + "px";
    const w = pop.offsetWidth, k = pop.offsetHeight;
    pop.style.left = Ink.clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + "px";
    pop.style.top = (r.bottom + k + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - k - 6)) + "px";
    pop.style.transformOrigin = `${r.left + r.width / 2 - parseFloat(pop.style.left)}px ${parseFloat(pop.style.top) > r.top ? 0 : k}px`;
    if (innerWidth >= 600 && at.closest(".easelbar")) {
      pop.style.maxHeight = innerHeight - 24 + "px";
      pop.style.left = r.right + 12 + "px";
      pop.style.top = Ink.clamp(r.top - 6, 12, Math.max(12, innerHeight - pop.offsetHeight - 12)) + "px";
      pop.style.transformOrigin = "0 20px";
      return;
    }
    const side = at.closest(".props:is([data-edge=l],[data-edge=r])");
    if (side) {
      const l = side.dataset.edge === "l", b = side.getBoundingClientRect();
      pop.style.left = Ink.clamp(l ? b.right + 12 : b.left - w - 12, 8, innerWidth - w - 8) + "px";
      pop.style.top = Ink.clamp(r.top + r.height / 2 - k / 2, 8, Math.max(8, innerHeight - k - 8)) + "px";
    }
    // A pointer from the window to what opened it, left out where the window covers that.
    const X = parseFloat(pop.style.left), Y = parseFloat(pop.style.top), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const way = getComputedStyle(pop).bottom === "0px" ? "" : Y >= r.bottom ? "t" : Y + k <= r.top ? "b" : X >= r.right ? "l" : X + w <= r.left ? "r" : "";
    if (way) {
      const v = way === "t" || way === "b";
      pop.tip = h("i", { class: "pop-tip", "data-way": way, style: v ? `left:${Ink.clamp(x, X + 22, X + w - 22)}px;top:${way === "t" ? Y : Y + k}px` : `top:${Ink.clamp(y, Y + 22, Y + k - 22)}px;left:${way === "l" ? X : X + w}px` });
      document.body.append(pop.tip);
    }
  };
  addEventListener("pointerdown", (e) => {
    if (!pop || pop.contains(e.target)) return;
    const b = e.target.closest(".b.on-pop");
    if (!b) return shut();
    if (b === from) {
      shut();
      const skip = (v) => { v.stopImmediatePropagation(); v.preventDefault(); };
      b.addEventListener("click", skip, { once: true, capture: true });
      addEventListener("pointerup", () => setTimeout(() => b.removeEventListener("click", skip, true), 60), { once: true });
    }
  }, true);

  const row = (n, word, fn) => h("button", { type: "button", class: "row", onclick: () => { shut(); fn(); } }, icon(n), h("span", {}, word));
  const ask = (title, value, fn) => {
    const i = h("input", { value, "aria-label": title });
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("form", { class: "card", onsubmit: (e) => { e.preventDefault(); d.remove(); fn(i.value.trim()); } },
        h("b", {}, title), i,
        h("div", { class: "end" },
          h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")),
          h("button", { class: "main" }, T("確定", "OK")))));
    document.body.append(d); i.focus(); i.select();
  };
  const sure = (title, word, fn) => {
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("div", { class: "card", role: "alertdialog" },
        h("b", {}, title),
        h("div", { class: "end" },
          h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")),
          h("button", { type: "button", class: "main warn", onclick: () => { d.remove(); fn(); } }, word))));
    document.body.append(d); d.querySelector(".end button").focus();
  };
  const pick = (accept, many = true, camera = false) => new Promise((ok) => {
    const i = h("input", { type: "file", accept, multiple: many, capture: camera && "environment" });
    i.onchange = () => ok([...i.files]);
    i.oncancel = () => ok([]);
    i.click();
  });

  // ───────────────────────── folders & persistence ─────────────────────────
  let folders = [], folderId = null;
  const loadFolders = async () => {
    try {
      const raw = store.listFolders ? await store.listFolders() : safeJson(mem.npFolders, []);
      folders = Folders.normalize(raw);
    } catch { folders = Folders.normalize(safeJson(mem.npFolders, [])); }
    return folders;
  };
  const saveAllFolders = async (nextList) => {
    const prevIds = new Set(folders.map((f) => f.id));
    folders = Folders.normalize(nextList);
    if (store.saveFolder && store.removeFolder) {
      const nextIds = new Set(folders.map((f) => f.id));
      for (const id of prevIds) if (!nextIds.has(id)) await store.removeFolder(id).catch(() => {});
      for (const f of folders) await store.saveFolder(f).catch(() => {});
    } else {
      mem.npFolders = JSON.stringify(folders);
    }
  };
  const migrateFoldersIfNeeded = async (allNotes) => {
    const res = Folders.migrateLegacy(folders, allNotes);
    if (res.foldersChanged) await saveAllFolders(res.folders);
    else folders = res.folders;
    for (const n of res.touchedNotes) await store.saveNote(n).catch(() => {});
  };

  // ───────────────────────── state ─────────────────────────
  let netAi = null, hearing = null, desk = null, digest = null, extras = null, models = null, welcome = null; const DOCS1 = /\.(docx|pptx|xlsx|csv|md|txt|html?|epub|srt|vtt)$/i;
  let notes = [], note = null, openTabs = [], pages = new Map(), dirty = new Set(), saver = 0, seen = "";
  const WIDTHS = { ball: [1.2, 1.6, 2.6], fountain: [1.6, 2.4, 4.2], brush: [3, 5, 9], pencil: [1.4, 2, 3.2], marker: [14, 22, 32], tape: [18, 26, 38] };
  const KINDS = [["fountain", T("鋼筆", "Fountain pen")], ["ball", T("原子筆", "Ballpoint")], ["pencil", T("鉛筆", "Pencil")], ["brush", T("毛筆", "Brush")]];
  const pen = {
    shape: "line", tc: "#e8a13c", nc: "#ffe58a", auto: false, bits: [], tool: "pen", k: "fountain", c: "#1d2530", mc: "#ffd84d",
    w: { ball: 1.6, fountain: 2.4, brush: 5, pencil: 2, marker: 22, tape: 26 },
    colors: ["#1d2530", "#1f6fe5", "#d8342b", "#2f9e4f", "#f08c1a"],
    marks: ["#ffd84d", "#a6e36b", "#7fd6f2", "#ffb0c8"],
    finger: false, eraser: { r: 10, whole: false }, edge: "t", defaultDir: "horizontal",
    ...safeJson(mem.npPen2, {}),
  };
  // Pages turn sideways, as in a book. Earlier versions kept the other way without having asked.
  if (!pen.dir2) { pen.dir2 = 1; pen.defaultDir = PC ? "vertical" : "horizontal"; }
  if (!pen.bar2) { pen.bar2 = 1; pen.edge = pen.left ? "r" : "l"; }
  const keepPen = () => { mem.npPen2 = JSON.stringify(pen); };
  const COLORS = ["#1d2530", "#5b6673", "#1f4fa3", "#2f8fd6", "#1c8a5b", "#7aa821", "#c23b32", "#e2772b", "#8a4fb0", "#c74a8a"];
  const MARKS = ["#ffd84d", "#a6e36b", "#7fd6f2", "#ffb0c8", "#ffb870", "#cdb6f5"];

  const status = (t) => { const e = $("#status"); if (e) e.textContent = t; };
  const PENDING_KEY = "npPending";
  const readPending = () => { try { const v = JSON.parse(localStorage.getItem(PENDING_KEY) || "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  const writePending = (m) => { try { if (Object.keys(m).length) localStorage.setItem(PENDING_KEY, JSON.stringify(m)); else localStorage.removeItem(PENDING_KEY); } catch {} };
  const clearPending = (nid) => { if (PC) return; const all = readPending(); if (nid in all) { delete all[nid]; writePending(all); } };
  const cleanSnap = (pg) => ({ ...Ink.clean(pg), at: pg.at });
  const replayPending = async () => {
    if (PC) return;
    const pending = readPending(), ids = Object.keys(pending);
    if (!ids.length) return;
    const left = {};
    for (const nid of ids) {
      const rec = pending[nid];
      if (!rec || typeof rec !== "object") continue;
      try {
        const curN = await store.note(nid);
        if (!curN) continue;
        if (rec.note && (rec.note.id !== nid || (curN.kind || "") !== (rec.note.kind || ""))) continue;
        if (curN.trash && !rec.note?.trash) continue;
        const noteNewer = !!(rec.note && (curN.updated || 0) < (rec.note.updated || 0));
        const allowed = new Set(noteNewer ? (rec.note.pages || []) : (curN.pages || []));
        const gone = new Set(noteNewer ? (rec.note.gonePages || []) : (curN.gonePages || []));
        for (const pg of Array.isArray(rec.pages) ? rec.pages : []) {
          if (!pg || typeof pg.id !== "string" || !allowed.has(pg.id) || gone.has(pg.id)) continue;
          const cur = await store.page(nid, pg.id);
          if (!cur || (cur.at || 0) < (pg.at || 0)) await store.savePage(nid, pg);
        }
        if (noteNewer) await store.saveNote(rec.note);
      } catch {
        left[nid] = rec;
      }
    }
    writePending(left);
  };
  let flushing = null, dirtyNote = false, since = 0, inFlight = null;
  const stashPending = () => {
    if (PC) return;
    const byNote = new Map();
    if (inFlight?.note) {
      const pm = new Map();
      for (const pg of inFlight.pages) if (pg) pm.set(pg.id, cleanSnap(pg));
      byNote.set(inFlight.note.id, { note: inFlight.note, pages: pm });
    }
    if (note && (dirty.size || dirtyNote)) {
      const nCopy = { ...note, updated: Math.max(Date.now(), (note.updated || 0) + 1) };
      const rec = byNote.get(note.id) || { note: nCopy, pages: new Map() };
      rec.note = nCopy;
      for (const p of dirty) if (pages.has(p)) {
        const pg = pages.get(p);
        rec.pages.set(pg.id, cleanSnap(typing?.p === pg && typing.old ? { ...pg, items: { ...pg.items, [typing.old.id]: typing.old } } : pg));
      }
      byNote.set(note.id, rec);
    }
    if (!byNote.size) return;
    const all = readPending();
    for (const [nid, rec] of byNote) all[nid] = { note: rec.note, pages: [...rec.pages.values()] };
    writePending(all);
  };
  const flush = () => {
    clearTimeout(saver); saver = 0; since = 0;
    const step = async () => {
      if (paperText && !paperText.on) await paperText.busy;
      if (!note || (!dirty.size && !dirtyNote)) return;
      const n = note, d = [...dirty], hadNote = dirtyNote;
      const snaps = [];
      for (const p of d) if (pages.has(p)) {
        const pg = pages.get(p);
        snaps.push(typing?.p === pg && typing.old ? { ...pg, items: { ...pg.items, [typing.old.id]: typing.old } } : pg);
      }
      dirty.clear(); dirtyNote = false;
      n.updated = Math.max(Date.now(), (n.updated || 0) + 1);
      inFlight = { note: { ...n }, pages: snaps };
      try {
        for (const pg of snaps) await store.savePage(n.id, pg);
        await store.saveNote(n);
        inFlight = null;
        if (!(note === n && (dirty.size || dirtyNote))) clearPending(n.id);
        status(T("已儲存", "Saved"));
      } catch (e) {
        inFlight = null;
        if (note === n) { d.forEach((p) => dirty.add(p)); dirtyNote = dirtyNote || hadNote; }
        oops(e);
        throw e;
      }
      if (note === n && (dirty.size || dirtyNote)) await step();
    };
    const p = (flushing ? flushing.catch(() => {}) : Promise.resolve()).then(step);
    const mine = flushing = p.finally(() => { if (flushing === mine) flushing = null; });
    mine.catch(() => {});
    return p;
  };
  const touch = (p) => {
    dirtyNote = true;
    if (p) { dirty.add(p.id); p.at = Math.max(Date.now(), (p.at || 0) + 1); p._v = (p._v || 0) + 1; }
    status(T("儲存中", "Saving"));
    clearTimeout(saver);
    since ||= performance.now();
    saver = setTimeout(() => { flush().catch(() => {}); }, Math.max(0, Math.min(400, 1500 - (performance.now() - since))));
  };
  const unloadSave = () => { placeText(true); stashPending(); flush().catch(() => {}); };
  addEventListener("beforeunload", unloadSave);
  addEventListener("pagehide", unloadSave);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      shutRing();
      clearTimeout(crisp); crisp = 0;
      clearTimeout(hold); hold = 0;
      clearTimeout(rest); rest = 0;
      clearTimeout(wait); wait = 0;
      fresh = [];
      cancelAnimationFrame(drawn); drawn = 0;
      stopAnim();
      cancelAnimationFrame(shines); shines = 0;
      glow.length = 0;
      if (cur?.kind === "erase" && (cur.add.length || cur.drop.length)) {
        const p = cur.p;
        for (const s of cur.add) delete p.items[s.id];
        for (const s of cur.drop) p.items[s.id] = s;
        p._v = (p._v || 0) + 1;
        if (p.board) board.changed([...cur.add, ...cur.drop]);
      }
      if (cur) { cancelAnimationFrame(cur.f); cur = null; dry(); }
      if (sel?.lift) drop();
      fingers.clear(); pinch = null; tap = null; heldTool = null; twist = null; deaf = false; space = false; stage.style.cursor = ""; dropPull();
      if (flip) { flip.t.cancel(); flip = null; }
      book.stop();
      placeText(true);
      stashPending();
      flush().catch(() => {});
      away = Date.now();
    } else if (note?.lock && canLock() && Date.now() - away > 30000 && !window.appUnlocked) closeNote().catch(() => {});
  });
  const getPage = async (id) => {
    if (!pages.has(id)) {
      const p = (await store.page(note.id, id)) || { ...Ink.page(), id };
      pages.set(id, p);
    }
    return pages.get(id);
  };

  // ───────────────────────── sheet, 3-mode layout & zoom engine ─────────────────────────
  const base = h("canvas"), live = h("canvas"), stage = h("div", { class: "stage", tabindex: 0 }, base, live);
  const g = base.getContext("2d", { alpha: false }), lg = live.getContext("2d", { desynchronized: true });
  let W = 0, H = 0, D = 1, z = 1, sx = 0, sy = 0, roof = 0;
  let layoutObj = { rects: [], slots: [], width: 794, height: 1123, mode: "vertical" };
  let cache = new Map(), drawn = 0, crisp = 0, sel = null, pillTimer = 0, animFrame = 0;

  const pageDir = () => { const d = note?.view?.dir || pen.defaultDir || "vertical"; return d === "spread" && !plan.has("twoPageSpread") ? "horizontal" : d; };
  const coverSingle = () => note?.view?.coverSingle === true;
  const pageRect = (i) => layoutObj.rects[i] || { x: 0, y: 0, w: Ink.A4[0], h: Ink.A4[1], slot: 0 };

  const isBoard = () => note?.kind === "board";
  const board = Board({
    stage,
    canvas: base,
    ctx: g,
    getSize: () => ({ w: W, h: H, d: D }),
    drawItem: (q, it) => one(q, it),
    overlay: () => {
      const p = note && pages.get(note.pages[0]);
      if (!p) return null;
      if (trial?.p === p && !trial.old) return { drop: trial.drop, add: trial.add };
      if (sel?.p === p && sel.lift) return { drop: sel.items, add: [] };
      return null;
    },
    onView: (v) => { sx = v.sx; sy = v.sy; z = v.z; placeText(); },
    onMove: (p) => { if (isBoard()) touch(p); },
    title: () => note?.title || T("無邊際白板", "Endless board"),
    ground: (b) => { const p = note && pages.get(note.pages[0]); if (!p) return; const show = () => { touch(p); board.close(); board.open(p); draw(true); }; menu(b, h("div", { class: "head2" }, h("b", {}, T("背景", "Background"))), h("div", { class: "papers" }, [["blank", T("空白", "Plain")], ["dots", T("點", "Dots")], ["grid", T("方格", "Grid")], ["lines", T("橫線", "Lines")]].map(([k, w]) => h("button", { type: "button", class: p.paper === k ? "on" : "", "aria-pressed": String(p.paper === k), onclick: () => { p.paper = k; shut(); show(); } }, w))), h("div", { class: "dots" }, [...Object.values(Ink.TINT), "#eef2f6", "#eef5ee", "#1b1d21"].map((c) => colorBtn(c, p.tint === c, () => { p.tint = c; shut(); show(); })))); },
    T
  });

  const layout = () => {
    if (!note) { board.close(); return; }
    if (isBoard()) {
      const p = pages.get(note.pages[0]);
      const sz = p?.size || Ink.A4;
      layoutObj = { mode: "board", rects: [{ x: 0, y: 0, w: sz[0], h: sz[1], slot: 0 }], slots: [{ x: 0, y: 0, w: sz[0], h: sz[1], pages: [0] }], width: sz[0], height: sz[1] };
      if (p) board.open(p);
      return;
    }
    board.close();
    const sizes = note.pages.map((id) => pages.get(id)?.size || Ink.A4);
    layoutObj = ZoomEngine.computeLayout(sizes, pageDir(), { gap: 22, spineGap: 8, spreadGap: still2() ? 44 : 4000, coverSingle: coverSingle() });
  };
  const bounds = (idx) => isBoard() ? { min: 0.05, max: 8, home: 1 } : ZoomEngine.zoomBounds(layoutObj, idx ?? nowPage(), W || 800, H || 600, deviceMode === "phone" ? 10 : 18);
  const limit = () => {
    if (isBoard()) return;
    const c = ZoomEngine.clampCamera(sx, sy, z, layoutObj, W, H, roof);
    sx = c.sx; sy = c.sy;
    // In a book one opening is seen at a time: the view stays with it.
    const s = layoutObj.mode !== "vertical" && !still2() && layoutObj.slots[layoutObj.rects[nowPage()]?.slot];
    if (s) sx = s.w * z + 36 <= W ? (s.x + s.w / 2) * z - W / 2 : Ink.clamp(sx, s.x * z - 18, (s.x + s.w) * z - W + 18);
  };
  const showWherePill = () => {
    const w = $("#where");
    if (!w) return;
    w.classList.remove("dim");
    clearTimeout(pillTimer);
    pillTimer = setTimeout(() => { w.classList.add("dim"); }, 2000);
  };
  const fit = () => {
    const c = $(".sheet");
    if (!c || !note) return;
    roof = parseFloat(getComputedStyle(c).getPropertyValue("--roof")) || 0;
    W = c.clientWidth; H = c.clientHeight;
    D = Math.min(devicePixelRatio || 1, 2.5);
    for (const e of [base, live]) { e.width = Math.max(1, Math.round(W * D)); e.height = Math.max(1, Math.round(H * D)); }
    if (!isBoard()) limit();
    draw(true);
  };
  const wide = (idx) => {
    if (isBoard()) { draw(true); return; }
    const b = bounds(idx);
    z = b.home;
    const cam = ZoomEngine.focusPage(layoutObj, idx ?? nowPage(), z, W, H, roof);
    sx = cam.sx; sy = cam.sy;
    limit();
  };
  const hit = (x, y) => {
    if (isBoard()) {
      const p = pages.get(note.pages[0]);
      if (!p) return null;
      const [px, py] = board.toPage(x, y);
      return { p, i: 0, x: px, y: py, rect: { x: 0, y: 0, w: p.size[0], h: p.size[1], slot: 0 } };
    }
    const r = ZoomEngine.hitTest(layoutObj, sx, sy, z, x, y);
    if (!r) return null;
    const p = pages.get(note.pages[r.index]);
    return p && { p, i: r.index, x: r.x, y: r.y, rect: r.rect };
  };
  const nowPage = () => isBoard() ? 0 : ZoomEngine.currentPage(layoutObj, sx, sy, z, W, H);

  const stopAnim = () => { board.stop(); if (animFrame) { cancelAnimationFrame(animFrame); animFrame = 0; } };
  const animateCam = (tx, ty, tz, ms = 190) => {
    stopAnim();
    const x0 = sx, y0 = sy, z0 = z, t0 = performance.now();
    const step = (now) => {
      if (fingers.size || cur) { animFrame = 0; return; }
      const p = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      sx = x0 + (tx - x0) * e;
      sy = y0 + (ty - y0) * e;
      z = z0 + (tz - z0) * e;
      placeText();
      draw(true);
      if (p < 1) animFrame = requestAnimationFrame(step);
      else { animFrame = 0; rough(); }
    };
    animFrame = requestAnimationFrame(step);
  };

  const setPageDir = (dir) => {
    if (!note || isBoard()) return;
    const curIdx = nowPage();
    note.view = { ...(note.view || {}), dir };
    layout();
    wide(curIdx);
    touch();
    placeText();
    draw(true);
    showWherePill();
  };
  const setCoverSingle = (v) => {
    if (!note || isBoard()) return;
    const curIdx = nowPage();
    note.view = { ...(note.view || {}), coverSingle: v };
    layout();
    wide(curIdx);
    touch();
    placeText();
    draw(true);
  };

  // Back bitmaps & image cache
  const let_go = (m) => { if (m?.close) m.close(); else if (m && "width" in m && m.getContext) m.width = m.height = 0; };
  const backs = new Map();
  const back = (p, s) => {
    if (!p.bg || !note) return null;
    const k = p.id, b = backs.get(k);
    if ((!b || b.s < s * 0.75 || b.s > s * 2.4) && !b?.busy) {
      backs.set(k, { ...(b || {}), busy: true, s: b?.s || 0 });
      const of = note.id;
      Paper.render(p, s, store, note).then((m) => {
        if (note?.id !== of) { let_go(m); return; }
        if (document.hidden) { let_go(m); let_go(backs.get(k)?.m); backs.delete(k); return; }
        let_go(backs.get(k)?.m); backs.set(k, { m, s });
        if (backs.size > 14) for (const [q, o] of backs) if (q !== k && !visible().includes(q)) { let_go(o.m); backs.delete(q); break; }
        let_go(cache.get(k)?.e); cache.delete(k); draw();
      }).catch((e) => { if (note?.id !== of) return; let_go(backs.get(k)?.m); backs.set(k, { s, m: null }); oops(e); });
    }
    return backs.get(k)?.m;
  };
  const visible = () => note.pages.filter((id, i) => {
    const r = layoutObj.rects[i];
    if (!r) return false;
    return r.x * z < sx + W + 240 && (r.x + r.w) * z > sx - 240 && r.y * z < sy + H + 240 && (r.y + r.h) * z > sy - 240;
  });
  const bitmap = async (f, b) => {
    if (!/\.svg$/i.test(f)) {
      const m = await createImageBitmap(b), k = 2600 / Math.max(m.width, m.height);
      if (k >= 1) return m;
      const o = await createImageBitmap(m, { resizeWidth: Math.round(m.width * k), resizeHeight: Math.round(m.height * k), resizeQuality: "high" }).catch(() => null);
      if (o) m.close();
      return o || m;
    }
    const t = await b.text(), v = t.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), [w, k] = v ? [+v[1], +v[2]] : [300, 300];
    return materials.raster(t, w, k, 4);
  };
  const pics = new Map();
  const picture = (f) => {
    if (!pics.has(f) && note) {
      pics.set(f, null);
      const of = note.id;
      store.file(note.id, f).then((b) => bitmap(f, b)).then((b) => {
        if (note?.id !== of) { let_go(b); return; }
        if (document.hidden) { let_go(b); pics.delete(f); return; }
        let_go(pics.get(f)); pics.set(f, b);
        if (pics.size > 24) { const seen2 = new Set(visible().flatMap((id) => Object.values(pages.get(id)?.items || {}).map((x) => x.f))); for (const [q, o] of pics) if (o && q !== f && !seen2.has(q)) { let_go(o); pics.delete(q); if (pics.size <= 18) break; } }
        for (const v of cache.values()) let_go(v?.e);
        cache.clear(); draw();
      }).catch(() => {});
    }
    return pics.get(f);
  };
  const free = () => { for (const m of [cache, backs, pics]) { for (const v of m.values()) let_go(v?.e || v?.m || v); m.clear(); } };
  Rest.light(() => { if (!cur) free(); });
  Rest.deep(() => { Reader.rest(); Paper.rest(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && note) draw(); });

  const isPdf = (p) => !!(p?.bg && /\.pdf$/i.test(p.bg.f));
  const markPainter = typeof PdfMark === "function" ? PdfMark({}) : null;
  const pdfRoot = h("div", { class: "pdf-pop" });
  let pdfMark = null, pdfNote = null;
  const clearPdf = (quiet) => {
    if (pdfMark) { pdfMark.close(); pdfMark = null; pdfNote = null; if (!quiet && note) draw(); }
    pdfRoot.replaceChildren();
  };
  addEventListener("pointerdown", (e) => {
    if (pdfRoot.childElementCount && !pdfRoot.contains(e.target) && cur?.kind !== "pdf") clearPdf();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pdfMark && pdfRoot.childElementCount && !quickRing.on && !pop && !$(".veil")) { e.stopImmediatePropagation(); clearPdf(); }
  }, true);
  const ensurePdfMark = () => {
    if (typeof PdfMark !== "function" || !note) return null;
    if (pdfMark && pdfNote === note) return pdfMark;
    clearPdf(true);
    if (!pdfRoot.isConnected) document.body.append(pdfRoot);
    pdfNote = note;
    pdfMark = PdfMark({
      T, h, say,
      icon: (n) => icon({ highlight: "marker", trash: "bin", ai: "spark" }[n] || n),
      shut: () => shut(),
      words: (p) => (note && isPdf(p) ? Paper.boxes(p, store, note) : []),
      change: (p, addItems, dropItems) => {
        if (!note || !pages.has(p.id)) return;
        const dropIds = new Set(dropItems.map((s) => s.id));
        const next = addItems.map((s) => (dropIds.has(s.id) ? { ...s, id: Ink.id(), at: Date.now() } : s));
        change(p, next, dropItems);
      },
      insert: (blocks) => {
        const text = (blocks || []).map((b) => (b.cite ? `${b.text} (${b.cite})` : b.text)).filter(Boolean).join("\n\n");
        if (!text) return;
        if (pourer) appendText(blocks.map((b) => ({ id: Ink.id(), t: "p", r: [{ s: b.cite ? `${b.text} (${b.cite})` : b.text }] }))).catch(oops);
        else answer({ do: "write", text }).catch(oops);
      },
      search: (q) => toggleNoteSearch(q),
      ai: (info) => {
        if (!info?.text) return;
        if (PC) az.call("chat.attach", { paths: [], text: info.text }).then(() => say(T("已放入右側的訊息框，確認後送出。", "It is in the message box at the right. Check it and send."))).catch(oops);
        else navigator.clipboard?.writeText(info.text).then(() => say(T("已複製，可貼上給 AI", "Copied; paste it to AI"))).catch(oops);
      },
      go: (pgNum, _y, target) => {
        if (!note) return;
        let idx = target?.pageId ? note.pages.indexOf(target.pageId) : -1;
        if (idx < 0 && Number.isFinite(pgNum)) idx = note.pages.findIndex((id) => pages.get(id)?.bg?.n === pgNum);
        if (idx < 0 && Number.isFinite(pgNum)) idx = Ink.clamp(pgNum - 1, 0, note.pages.length - 1);
        if (idx >= 0) jump(idx);
      },
      redraw: () => draw(),
      view: {
        get note() { return note; },
        pages: () => (note ? note.pages.map((id) => pages.get(id)).filter(Boolean) : []),
        root: pdfRoot,
        screen: (p, x, y) => {
          const i = note ? note.pages.indexOf(p.id) : -1, o = stage.getBoundingClientRect();
          if (i < 0) return { x: o.left + W / 2, y: o.top + H / 2 };
          const r = pageRect(i), sx2 = o.left + (r.x + x) * z - sx, sy2 = o.top + (r.y + y) * z - sy;
          return { x: Ink.clamp(sx2, 12, Math.max(12, innerWidth - 300)), y: Ink.clamp(sy2 + 12, 12, Math.max(12, innerHeight - 140)) };
        },
      },
    });
    return pdfMark;
  };
  const startPdf = (q0, pid, ptype, ev, fallbackClient) => {
    const pm = ensurePdfMark();
    if (!pm) return false;
    const c = { kind: "pdf", type: ptype, id: pid, p: q0.p, i: q0.i, q: q0, moved: false, ready: false, up: false, dead: false };
    cur = c;
    const done = (ok) => {
      if (c.dead || pdfMark !== pm) { if (cur === c) cur = null; return; }
      if (ok) {
        c.ready = true;
        if (c.moved) pm.move(c.p, c.q.x, c.q.y);
        if (c.up) pm.up(c.p, c.q.x, c.q.y);
        return;
      }
      if (cur === c) cur = null;
      if (pdfRoot.childElementCount) clearPdf();
      if (fallbackClient && !c.moved && note && pages.has(q0.p.id)) textAt(q0, null, fallbackClient);
    };
    const res = pm.down(q0.p, q0.x, q0.y, ev);
    if (res && typeof res.then === "function") {
      res.then((ok) => { done(ok); }).catch(() => { if (cur === c) cur = null; });
      return true;
    }
    if (res) { c.ready = true; return true; }
    done(false);
    return false;
  };
  const one = (c, s) => { if (s._edit) return; if (pourer && s.pk?.p === "text" && !s.pk.t && !s._heal && pourer.formulas(s)) { const p = note && [...pages.values()].find((q) => q.items[s.id] === s); if (p) pourer.heal(p, s); } if (s.t === "i" && !s.f) return; return one0(c, s); }, one0 = (c, s) => (s.t === "h" ? markPainter?.draw(c, { items: [s] }) : Ink.item(c, s, s.t === "i" ? picture(s.f) : null));
  // Pages whose picture is in a leaf that is still moving.
  const turning = new Map();
  const sheet = (p) => {
    if (p.board) {
      board.open(p);
      return { e: board.snapshot(1024), s: 1, v: p._v || 0, t: -1 };
    }
    const s = ZoomEngine.safeCanvasScale(p.size[0], p.size[1], z * D);
    let c = cache.get(p.id);
    if (c && Math.abs(c.s - s) < 0.01 && c.v === (p._v || 0) && c.t === -1) return c;
    if (c && crisp) return c;
    const e = c?.e || document.createElement("canvas");
    e.width = Math.max(1, Math.ceil(p.size[0] * s));
    e.height = Math.max(1, Math.ceil(p.size[1] * s));
    const q = e.getContext("2d");
    q.setTransform(s, 0, 0, s, 0, 0);
    Ink.paper(q, p);
    const b = back(p, s);
    if (b) q.drawImage(b, 0, 0, p.size[0], p.size[1]);
    const show2 = trial?.p === p && !trial.old;
    const off = new Set(show2 ? trial.drop.map((x) => x.id) : sel?.p === p && sel.lift ? sel.items.map((x) => x.id) : []);
    for (const it of Ink.order(p)) if (!off.has(it.id)) one(q, it);
    if (show2) for (const it of trial.add) one(q, it);
    c = { e, s, v: p._v || 0, t: -1 };
    cache.set(p.id, c);
    for (const [k, t] of turning) if (performance.now() - t > 1600) turning.delete(k);
    if (cache.size > 9) for (const k of cache.keys()) if (k !== p.id && !turning.has(k) && !visible().includes(k)) { let_go(cache.get(k)?.e); cache.delete(k); break; }
    return c;
  };

  const draw = (now) => {
    const f = () => {
      drawn = 0;
      if (!note) { board.close(); clearPdf(true); return; }
      if (pdfMark && pdfNote !== note) clearPdf(true);
      if (isBoard()) {
        const p = pages.get(note.pages[0]);
        if (!p) return;
        board.open(p);
        board.draw();
        choice();
        const wEl = $("#where");
        if (wEl) { wEl.textContent = ""; wEl.classList.add("dim"); }
        air?.look();
        return;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      const sheetEl = $(".sheet");
      g.fillStyle = (sheetEl && getComputedStyle(sheetEl).getPropertyValue("--table").trim()) || getComputedStyle(stage).backgroundColor;
      g.fillRect(0, 0, base.width, base.height);
      const v = visible();
      note.pages.forEach((id, i) => {
        if (!v.includes(id)) return;
        const p = pages.get(id);
        if (!p) return;
        const r = pageRect(i), c = sheet(p);
        const x = (r.x * z - sx) * D, y = (r.y * z - sy) * D;
        g.shadowColor = "#0003"; g.shadowBlur = 8 * D; g.shadowOffsetY = 1.5 * D;
        g.fillStyle = "#fff";
        g.fillRect(x, y, p.size[0] * z * D, p.size[1] * z * D);
        g.shadowColor = "transparent";
        g.drawImage(c.e, x, y, p.size[0] * z * D, p.size[1] * z * D);
        if (pdfMark && isPdf(p) && (cur?.kind === "pdf" || pdfRoot.childElementCount > 0)) {
          g.save();
          g.setTransform(z * D, 0, 0, z * D, x, y);
          pdfMark.draw(g, { id: p.id, items: {} });
          g.restore();
        }
      });
      choice();
      const n = nowPage();
      const wEl = $("#where");
      if (wEl) wEl.textContent = `${n + 1} / ${note.pages.length}`;
      if (n !== draw.n) {
        draw.n = n;
        note.last = { page: n, z, w: W };
        $("#markit")?.classList.toggle("on", note.marks[note.pages[n]] != null);
        document.querySelectorAll(".thumb").forEach((e, i) => e.classList.toggle("on", i === n));
        showWherePill();
        if (!flip) warmRest();
      }
      air?.look();
    };
    if (now) { cancelAnimationFrame(drawn); f(); } else drawn ||= requestAnimationFrame(f);
  };

  // Crisp redraw within 90ms (<100ms spec) after zoom/pan stops without white flash
  const rough = () => { clearTimeout(crisp); crisp = setTimeout(() => { crisp = 0; draw(true); }, 90); draw(); };
  const zoomAt = (k, x, y) => {
    if (pen.lock) return;
    if (isBoard()) { board.zoomAt(x, y, k); return; }
    const b = bounds();
    const n = Ink.clamp(z * k, b.min, b.max), r = n / z;
    sx = (sx + x) * r - x;
    sy = (sy + y) * r - y;
    z = n;
    limit(); placeText(); showWherePill(); rough();
  };

  let trail = [];
  const jump = (i) => { trail.push(nowPage()); if (trail.length > 10) trail.shift(); go(i); const wb = $("#wayback"); if (wb) wb.hidden = false; };
  // ───────────────────────── a book of paper: turning, tearing out, putting in ─────────────────────────
  const still2 = () => matchMedia("(prefers-reduced-motion: reduce)").matches || mem.npFlip === "0";
  const deskOf = () => { const s = $(".sheet"); return (s && getComputedStyle(s).getPropertyValue("--table").trim()) || getComputedStyle(stage).backgroundColor; };
  const tintNow = () => (note && pages.get(note.pages[Math.min(nowPage(), note.pages.length - 1)])?.tint) || Ink.TINT.cream;
  const book = Book.create({ stage, dpr: () => Math.min(D, 2), reduced: still2, shade: () => ({ paper: tintNow() }) });
  const bookish = () => !isBoard() && layoutObj.mode !== "vertical" && z <= bounds().home * 1.08 && !still2();
  let warmId = 0, warmIdle = false;
  const cancelWarm = () => {
    if (!warmId) return;
    if (warmIdle && typeof cancelIdleCallback === "function") cancelIdleCallback(warmId);
    else clearTimeout(warmId);
    warmId = 0; warmIdle = false;
  };
  const warmRest = () => {
    cancelWarm();
    if (!note || isBoard() || document.hidden || flip || !bookish()) return;
    const who = note;
    const run = () => {
      warmId = 0; warmIdle = false;
      if (note !== who || isBoard() || document.hidden || flip || cur || fingers.size || crisp || !bookish()) return;
      const s = layoutObj.rects[nowPage()]?.slot;
      if (s == null) return;
      for (const si of [s + 1, s - 1]) {
        const sl = layoutObj.slots[si];
        if (!sl) continue;
        for (const i of sl.pages) {
          const p = pages.get(note.pages[i]);
          if (p && !p.board) sheet(p);
        }
      }
    };
    if (typeof requestIdleCallback === "function") {
      warmIdle = true;
      warmId = requestIdleCallback(run, { timeout: 350 });
    } else {
      warmIdle = false;
      warmId = setTimeout(run, 180);
    }
  };
  // Where a page lies when its opening is in the middle of the view.
  const leaf = (i) => {
    const p = pages.get(note.pages[i]), q = pageRect(i);
    if (!p) return null;
    turning.set(p.id, performance.now());
    const b = bounds(), sp = layoutObj.slots[layoutObj.rects[i]?.slot]?.pages[0] ?? i, t = bounds(sp);
    const k = Math.abs(z - b.home) < b.home * 0.04 ? t.home : Math.min(z, t.home);
    const c = ZoomEngine.focusPage(layoutObj, i, k, W, H, roof);
    return { img: sheet(p).e, rect: { x: q.x * k - c.sx, y: q.y * k - c.sy, w: q.w * k, h: q.h * k } };
  };
  const spreadOf = (s) => {
    const l = layoutObj.slots[s]?.pages || [];
    if (layoutObj.mode !== "spread") return l.length ? { right: leaf(l[0]) } : {};
    if (l.length === 1) return { [s === 0 && layoutObj.slots.length > 1 || pageRect(l[0]).x > layoutObj.slots[s].x + 1 ? "right" : "left"]: leaf(l[0]) };
    const o = {};
    for (const i of l) o[pageRect(i).x > layoutObj.slots[s].x + 1 ? "right" : "left"] = leaf(i);
    return o;
  };
  const leaves = (from, to) => {
    const dir = to > from ? 1 : -1, a = spreadOf(from), n = spreadOf(to);
    const single = layoutObj.mode !== "spread" || (dir > 0 ? !a.right || !n.left : !a.left || !n.right);
    if (single && layoutObj.mode === "spread") {
      const af = dir > 0 ? a.right || a.left : a.left || a.right;
      const nf = dir > 0 ? n.left || n.right : n.right || n.left;
      return { dir, single, from: af ? { right: af } : {}, to: nf ? { right: nf } : {}, back: null, desk: deskOf() };
    }
    return { dir, single, from: a, to: n, back: single ? null : (dir > 0 ? n.left : n.right) || null, desk: deskOf() };
  };
  const layPage = (i) => {
    const b = bounds(), t = bounds(i);
    z = Math.abs(z - b.home) < b.home * 0.04 ? t.home : Math.min(z, t.home);
    const c = ZoomEngine.focusPage(layoutObj, i, z, W, H, roof);
    sx = c.sx; sy = c.sy;
    limit(); placeText(); draw(true); showWherePill();
  };
  // The finger holds the outer corner; the leaf follows a little faster than the finger, as its other side has twice the way.
  let flip = null, flipSeq = 0;
  const settleFlip = (v = 0) => {
    if (!flip || flip.ending) return;
    const g = flip; g.ending = true;
    g.turned = !!g.t.end(g.fresh ? 0 : v);
    if (g.turned) g.land();
  };
  const finishFlip = () => {
    if (!flip) return;
    const g = flip; flip = null;
    if (g.ending) { if (g.turned) g.land(); book.stop(); }
    else g.t.cancel();
  };
  // Behind the last page lies a new one: it becomes part of the note when the leaf is turned.
  const newLeaf = () => {
    const i = nowPage(), a = leaf(i), o = pages.get(note.pages[note.pages.length - 1]), p = Ink.page(o?.bg ? "blank" : o?.paper, o?.size && !o.bg ? o.size : Ink.A4, o?.tint || Ink.TINT.cream);
    const k = Math.min(a.rect.w / p.size[0], a.rect.h / p.size[1]), w = p.size[0] * k, hh = p.size[1] * k;
    return { dir: 1, single: true, from: { right: a }, to: { right: { img: sheet(p).e, rect: { x: a.rect.x + (a.rect.w - w) / 2, y: a.rect.y + (a.rect.h - hh) / 2, w, h: hh } } }, back: null, desk: deskOf(), page: p };
  };
  const flipTo = (dx, dy, y) => {
    if (!flip) {
      const from = layoutObj.rects[nowPage()]?.slot ?? 0, to = from + (dx < 0 ? 1 : -1);
      const more2 = to >= layoutObj.slots.length && layoutObj.mode === "horizontal" && pull?.on && !read;
      if (to < 0 || (to >= layoutObj.slots.length && !more2)) return false;
      const o = more2 ? newLeaf() : leaves(from, to), f = o.dir > 0 || o.single ? (o.dir > 0 ? o.from.right : o.to.right) : o.from.left;
      if (!f) return false;
      const seq = ++flipSeq, who = note, pid = o.page?.id || note?.pages[layoutObj.slots[to]?.pages[0]];
      const g = flip = { to, dir: o.dir, rect: f.rect, low: y > f.rect.y + f.rect.h / 2, single: o.single, fresh: !!o.page, t: book.turn({ ...o, y, near: o.page ? 0.32 : 0.16 }) };
      // The page counts as turned when the finger lets go; the leaf only comes to rest over it. So a quick next turn starts from the right page.
      g.land = () => {
        if (g.landed || flipSeq !== seq || note !== who) return; g.landed = true;
        if (o.page) { pages.set(pid, o.page); note.pages.push(pid); touch(o.page); layout(); setTimeout(() => note === who && side(), 420); }
        const idx = pid == null ? -1 : note.pages.indexOf(pid); if (idx >= 0) layPage(idx);
      };
      cancelWarm();
      g.t.done.then((ok) => { if (flip === g) flip = null; if (ok) g.land(); if (o.page && !g.landed) cache.delete(o.page.id); if (!flip && note === who) warmRest(); });
    }
    const q = flip.rect, way = Math.max(0, -dx * flip.dir), cy = flip.low ? q.y + q.h : q.y, up2 = Math.min(q.h * 0.09, way * 0.3) * (flip.low ? -1 : 1);
    flip.t.move(flip.dir > 0 ? q.x + q.w - way * (flip.fresh ? 1.1 : 1.9) : q.x + way * 1.9, cy + up2 + dy * 0.6);
    if (flip.fresh) { const far = flip.t.progress > 0.32; if (far && !flip.told) navigator.vibrate?.(12); flip.told = far; }
    return true;
  };
  const leafTo = (i) => {
    if (flip?.ending) finishFlip();
    const from = layoutObj.rects[nowPage()]?.slot, to = layoutObj.rects[i]?.slot;
    if (from == null || to == null || from === to || !bookish() || flip || !W) return false;
    const o = leaves(from, to);
    if (!(o.dir > 0 || o.single ? (o.dir > 0 ? o.from.right : o.to.right) : o.from.left)) return false;
    cancelWarm();
    const seq = ++flipSeq, who = note, pid = note?.pages[i];
    book.play(o).then(() => { if (!flip && note === who) warmRest(); });
    if (flipSeq === seq && note === who && pid != null) layPage(i);
    return true;
  };
  const go = (i, plain) => {
    if (isBoard()) { if (!plain) board.home(); return; }
    if (!plain && leafTo(i)) return;
    if (flip) finishFlip();
    ++flipSeq;
    book.stop();
    const cam = ZoomEngine.focusPage(layoutObj, i, z, W, H, roof);
    sx = cam.sx; sy = cam.sy;
    limit(); placeText(); draw(true); showWherePill();
  };

  // ───────────────────────── undo / redo with disabled states ─────────────────────────
  let past = [], ahead = [];
  const syncUndoButtons = () => {
    const u = $("#b-undo"), r = $("#b-redo");
    if (u) u.disabled = !past.length && !trial;
    if (r) r.disabled = !ahead.length;
  };
  // What a connection joins may be moved or deleted: the connection goes along in the same step.
  const follow = (p, add, gone) => {
    const lines = p.board ? Object.values(p.items).filter((s) => s.t === "c" && (s.a || s.b) && !gone.includes(s)) : []; if (!lines.length) return [add, gone];
    const next = new Map(gone.length === add.length ? gone.map((s, i) => [s.id, add[i]]) : gone.length ? gone.map((s) => [s.id, null]) : []), A = [...add], G = [...gone];
    for (const s of lines) {
      if (!next.has(s.a) && !next.has(s.b)) continue;
      const end = (id) => (id ? (next.has(id) ? next.get(id) : p.items[id] || null) : null), a = end(s.a), b = end(s.b), n = Ink.route({ ...s, _b: null }, a && Ink.box(a), b && Ink.box(b));
      n.a = a?.id || null; n.b = b?.id || null; n.id = Ink.id(); delete n._b; A.push(n); G.push(s);
    }
    return [A, G];
  };
  const change = (p, add, dropItems, quiet) => {
    if (!quiet) [add, dropItems] = follow(p, add, dropItems);
    for (const s of dropItems) { delete p.items[s.id]; p.gone[s.id] = Date.now(); }
    for (const s of add) { p.items[s.id] = s; delete p.gone[s.id]; }
    if (p.board) board.changed([...add, ...dropItems]);
    if (!quiet) { past.push([p, add, dropItems]); if (past.length > 200) past.shift(); ahead = []; }
    syncUndoButtons(); touch(p); draw(); thumb(p);
  };
  // Several changes, also on several pages and with new pages, that are taken back with one step.
  const commit = (ops, made = []) => {
    for (const m of made) { pages.set(m.p.id, m.p); note.pages.splice(m.i, 0, m.p.id); }
    if (made.length) { layout(); side(); }
    ops = ops.map(([p, a, d]) => [p, ...follow(p, a, d)]);
    for (const [p, a, d] of ops) change(p, a, d, true);
    past.push({ ops, made }); if (past.length > 200) past.shift(); ahead = []; syncUndoButtons();
  };
  const redoAll = ({ ops, made }) => {
    for (const m of made) { pages.set(m.p.id, m.p); note.pages.splice(Math.min(m.i, note.pages.length), 0, m.p.id); note.gonePages = (note.gonePages || []).filter((x) => x !== m.p.id); }
    if (made.length) { layout(); side(); }
    for (const [p, a, d] of ops) change(p, a, d, true);
  };
  const undoAll = ({ ops, made }) => {
    for (const [p, a, d] of [...ops].reverse()) change(p, d, a, true);
    if (!made.length) return;
    const keep = note.pages[nowPage()], ids = made.map((m) => m.p.id);
    note.pages = note.pages.filter((x) => !ids.includes(x)); note.gonePages = [...new Set([...(note.gonePages || []), ...ids])];
    for (const x of ids) { pages.delete(x); dirty.delete(x); store.dropPage(note.id, x).catch(oops); }
    const i = note.pages.indexOf(keep); layout(); side(); layPage(i < 0 ? Math.max(0, Math.min(made[0].i - 1, note.pages.length - 1)) : i); touch(); draw(true);
  };
  const undo = (f, t) => {
    if (trial) return endTrial(false);
    const isUndo = f === past;
    if (typing) placeText(true);
    f = isUndo ? past : ahead; t = isUndo ? ahead : past;
    const e = f.pop();
    if (!e) return;
    if (e.ops) { drop(); (isUndo ? undoAll : redoAll)(e); t.push(e); syncUndoButtons(); const q = e.ops[0]?.[0]; if (q && note.pages.includes(q.id)) go2(q); return; }
    const [p, a, d] = e;
    drop(); change(p, d, a, true); t.push([p, d, a]);
    syncUndoButtons(); go2(p);
  };
  const go2 = (p) => { if (!isBoard() && !visible().includes(p.id)) go(note.pages.indexOf(p.id)); };

  // ───────────────────────── pen, touch & zoom gestures ─────────────────────────
  let penSeen = mem.npPenSeen === "1", cur = null, fingers = new Map(), pinch = null, lastPen = 0, hold = 0;
  let lastTap = null, flick = null, tap = null, rest = 0, mouse = null, swipeStart = null;
  let heldTool = null;
  const tool = () => heldTool || (pen.tool);
  if (!pen.w.tape) pen.w.tape = 26;
  const night = "#eef1f5";
  const style = () => (tool() === "tape" ? { k: "tape", c: pen.tc, w: pen.w.tape } : tool() === "marker" ? { k: "marker", c: pen.mc, w: pen.w.marker } : { k: pen.k, c: pen.c, w: pen.w[pen.k], ...(pen.dash ? { d: pen.dash } : {}) });
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let same = 0, last = -1;
  const flat = (e) => { if (e.pointerType !== "pen") return true; if (e.pressure === last) same++; else { same = 0; last = e.pressure; } return same > 24 || !e.pressure; };
  // How much the pressure does is the choice of the writer: nothing at 0, as it comes at 1.
  const force = (e, a, b, dt) => { const v = force1(e, a, b, dt), k = pen.sense ?? 1; return flat(e) || k === 1 ? v : Ink.clamp(0.5 + (v - 0.5) * k, 0.02, 1); };
  const force1 = (e, a, b, dt) => {
    if (!flat(e)) { const v = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, dt); return e.pressure * (1 - Math.min(0.18, v * 0.05)); }
    if (style().k === "marker") return 0.5;
    const v = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, dt);
    return Ink.clamp(0.72 - v * 0.16, 0.3, 0.72);
  };
  const at = (e) => {
    let [X, Y] = spot(e);
    if (ruler && (cur.kind === "ink" || cur.kind === "shape") && cur.edge !== false) {
      const q = alongRuler(X, Y, cur.edge);
      if (q && !cur.edge && cur.pts.length < 3) cur.edge = q.edge;
      if (q && cur.edge) { X = q.x; Y = q.y; } else if (cur.pts.length > 3 && !cur.edge) cur.edge = false;
    }
    const r = pageRect(cur.i);
    return [(X + sx) / z - r.x, (Y + sy) / z - r.y];
  };
  const add = (e, keep = true) => {
    const l = cur.pts[cur.pts.length - 1], [x, y] = at(e), t = e.timeStamp - cur.t0, d = Math.hypot(x - l[0], y - l[1]) * z;
    if (keep && d < 0.35) return l;
    const v = (d / Math.max(1, t - l[3])) * 1000, b = cur.pts[cur.pts.length - 2];
    let k = Ink.clamp(0.32 + ((v - 150) / 650) * 0.5, 0.32, 0.84);
    if (b && d > 1.5) {
      const w = Math.abs(Math.atan2(y - l[1], x - l[0]) - Math.atan2(l[1] - b[1], l[0] - b[0])) % (2 * Math.PI);
      if (Math.min(w, 2 * Math.PI - w) > 0.8) k = 1;
    }
    if (cur.kind === "ink") k *= 1 - 0.86 * Math.max(0, (pen.steady ?? 0.2) - 0.2) / 0.8, k = Math.min(1, k + Math.max(0, 0.2 - (pen.steady ?? 0.2)) * 3);
    const q = [l[0] + (x - l[0]) * k, l[1] + (y - l[1]) * k, 0, t], f = force(e, l, q, t - l[3]);
    q[2] = l[2] + (f - l[2]) * (e.pointerType === "pen" ? 0.5 : 0.18);
    if (keep) cur.pts.push(q);
    return q;
  };
  // The smallest thing under a point; a connection may begin and end on it.
  const thing = (p, q, not) => { let best = null, size1 = Infinity; for (const s of Object.values(p.items)) { if (s === not || s.t === "c" || s.k === "marker" || s.k === "tape") continue; const b = Ink.box(s), m = 10 / z; if (q[0] < b[0] - m || q[0] > b[2] + m || q[1] < b[1] - m || q[1] > b[3] + m) continue; const a = (b[2] - b[0] + 1) * (b[3] - b[1] + 1); if (a < size1) { best = s; size1 = a; } } return best; };
  const linked = (a, b, from, to, c) => Ink.route({ t: "c", id: Ink.id(), a: a?.id || null, b: b?.id || null, c, lw: 2.4, e: 1, q: [from[0], from[1], to[0], to[1]], at: Date.now() }, a && Ink.box(a), b && Ink.box(b));
  const wet = () => {
    cur.f = 0;
    const p = cur.p, r = pageRect(cur.i);
    const m = (c) => c.setTransform(z * D, 0, 0, z * D, (r.x * z - sx) * D, (r.y * z - sy) * D);
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, live.width, live.height); m(lg);
    if (cur.kind === "laser") return;
    if (cur.kind === "link") {
      const e = cur.to || cur.pts[0], over = thing(p, e, cur.a), l = linked(cur.a, over, cur.pts[0], e, cur.s.c); if (Math.hypot(e[0] - cur.pts[0][0], e[1] - cur.pts[0][1]) > 6 / z) Ink.item(lg, l);
      lg.strokeStyle = HUE(); lg.lineWidth = 2 / z; for (const s of [cur.a, over]) if (s) { const b = Ink.box(s), m2 = 5; lg.beginPath(); lg.roundRect?.(b[0] - m2, b[1] - m2, b[2] - b[0] + m2 * 2, b[3] - b[1] + m2 * 2, 8); lg.stroke(); }
      return;
    }
    if (cur.kind === "shape") {
      const e = cur.pts[cur.pts.length - 1];
      for (const l of Ink.figure(pen.shape, cur.pts[0], square(cur.pts[0], e))) Ink.paint(lg, { ...cur.s, k: "ball", _o: Ink.outline({ ...cur.s, k: "ball" }, l) });
      air?.wet(cur, Ink.figure(pen.shape, cur.pts[0], square(cur.pts[0], e)));
    } else if (cur.kind === "ink") {
      const s = { ...cur.s, _o: null }; s._o = Ink.outline(s, [...cur.pts, ...cur.next]);
      lg.save(); if (!p.board) { lg.beginPath(); lg.rect(0, 0, ...p.size); lg.clip(); } Ink.paint(lg, s); lg.restore();
      air?.wet(cur);
    } else if (cur.kind === "lasso") {
      lg.strokeStyle = "#2b63ab"; lg.lineWidth = 1.4 / z; lg.setLineDash([5 / z, 4 / z]);
      lg.beginPath(); cur.pts.forEach((q, i) => (i ? lg.lineTo(q[0], q[1]) : lg.moveTo(q[0], q[1]))); lg.stroke(); lg.setLineDash([]);
    } else if (cur.kind === "erase") {
      const q = cur.pts[cur.pts.length - 1]; lg.strokeStyle = "#5b6673"; lg.lineWidth = 1 / z;
      lg.beginPath(); lg.arc(q[0], q[1], pen.eraser.r / z, 0, 7); lg.stroke();
    }
  };
  const dry = () => { lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, live.width, live.height); };
  const rub = (q) => {
    const r = pen.eraser.r / z, p = cur.p;
    const m = r + 40, there = p.board ? board.around(q[0] - m, q[1] - m, q[0] + m, q[1] + m).filter((s) => p.items[s.id] === s) : Object.values(p.items);
    for (const s of there) if (!s.lock && (!pen.eraser.mark || s.k === "marker") && Ink.near(s, q[0], q[1], r)) {
      const keep = pen.eraser.whole ? [] : Ink.cut(s, q[0], q[1], r);
      delete p.items[s.id];
      const was = cur.add.indexOf(s);
      if (was >= 0) cur.add.splice(was, 1); else cur.drop.push(s);
      for (const k of keep) { p.items[k.id] = k; cur.add.push(k); }
      if (p.board) board.changed([s, ...keep]);
      p._v = (p._v || 0) + 1; draw();
    }
  };

  // Pulled on past the last page, the note grows by a page. Only a pull that begins at the end counts, so a quick scroll adds nothing.
  let pull = null;
  const PULL = 150;
  const atEnd = () => {
    if (read || !note || isBoard()) return false;
    if (layoutObj.mode === "vertical") {
      const last = pages.get(note.pages[note.pages.length - 1]);
      if (last && !last.bg && !Object.keys(last.items).length) return false;
    }
    if (layoutObj.mode === "vertical") return sy >= ZoomEngine.clampCamera(sx, 1e7, z, layoutObj, W, H, roof).sy - 4;
    return (layoutObj.rects[nowPage()]?.slot ?? 0) === layoutObj.slots.length - 1 && sx >= endX() - 12;
  };
  const endX = () => {
    const s = layoutObj.slots[layoutObj.slots.length - 1];
    return s ? Math.max((s.x + s.w / 2) * z - W / 2, (s.x + s.w) * z - W + 18) : 0;
  };
  const dropPull = () => { pull = null; };
  const panBy = (dx, dy) => {
    if (isBoard()) { board.pan(dx, dy); return; }
    if (!pull) pull = { on: atEnd(), n: 0 };
    const v = layoutObj.mode === "vertical", was = pull.n;
    if (!v && (flip && !flip.ending || (!flip || flip.ending) && (!pull.on || layoutObj.mode === "horizontal" || (pull.dx || 0) + dx > 0) && !pull.n) && bookish()) {
      pull.dx = (pull.dx || 0) + dx; pull.dy = (pull.dy || 0) + dy;
      if ((!flip || flip.ending) && Math.abs(pull.dx) < 5) return;
      if (flip?.ending) {
        const from = layoutObj.rects[nowPage()]?.slot ?? 0, to = from + (pull.dx < 0 ? 1 : -1);
        const more2 = to >= layoutObj.slots.length && layoutObj.mode === "horizontal" && pull?.on && !read;
        if (to < 0 || (to >= layoutObj.slots.length && !more2)) return;
        finishFlip();
      }
      if (flipTo(pull.dx, pull.dy, pull.y ?? H * 0.75)) return;
      pull.dx = 0; pull.dy = 0;
    }
    sx -= dx; sy -= dy;
    if (v) {
      const want = sy;
      limit();
      if (pull.on && (was > 0 || want > sy)) {
        pull.n = Math.max(0, was - dy);
        if (pull.n) sy = ZoomEngine.clampCamera(sx, 1e7, z, layoutObj, W, H, roof).sy;
      }
    } else if (pull.on && (was > 0 || sx > endX())) {
      limit();
      pull.n = Math.max(0, was - dx);
      if (pull.n) sx = Math.max(sx, endX());
    } else if (!still2() || z > bounds().home * 1.08) {
      const free = sx;
      limit();
      if (z > bounds().home * 1.08) pull.over = free === sx ? 0 : (pull.over || 0) + free - sx;
    }
    const full = pull.n >= PULL;
    if (full && !pull.told) navigator.vibrate?.(8);
    pull.told = full;
  };
  const endPull = (e) => {
    if (isBoard()) {
      if (flick && e.type === "pointerup" && e.timeStamp - flick[2] < 60) board.glide(flick[0], flick[1]);
      flick = null; dropPull();
      return true;
    }
    if (flip) {
      if (!flip.ending) {
        const v = flick && e.timeStamp - flick[2] < 80 ? flick[0] / 12 : 0;
        settleFlip(v);
      }
      dropPull(); flick = null; swipeStart = null;
      return true;
    }
    // An enlarged page is turned by drawing well past its edge.
    if (Math.abs(pull?.over || 0) > 90 && e.type === "pointerup") {
      const to = layoutObj.slots[(layoutObj.rects[nowPage()]?.slot ?? 0) + (pull.over > 0 ? 1 : -1)];
      if (to) { dropPull(); flick = null; swipeStart = null; go(to.pages[0], true); return true; }
    }
    const go1 = pull?.on && pull.n >= PULL && e.type === "pointerup";
    dropPull();
    if (!go1) return false;
    flick = null; swipeStart = null;
    addPage(note.pages.length);
    return true;
  };

  const snapHorizontalSlot = (vx = 0) => {
    if (layoutObj.mode === "vertical" || !layoutObj.slots.length) return;
    // Pages may differ in size: whether the view is enlarged is judged by the page the finger began on.
    const from = Math.min(swipeStart?.slot ?? layoutObj.rects[nowPage()]?.slot ?? 0, layoutObj.slots.length - 1);
    const b = bounds(layoutObj.slots[from].pages[0]);
    if (z > Math.max(b.home, b.fitWidth) * 1.08) { limit(); draw(); return; }
    let slotIdx = from;
    if (Math.abs(vx) > 6) {
      slotIdx = Ink.clamp(slotIdx + (vx < 0 ? 1 : -1), 0, layoutObj.slots.length - 1);
    } else if (swipeStart) {
      const dx = sx - swipeStart.sx;
      if (Math.abs(dx) > W * 0.22) slotIdx = Ink.clamp(swipeStart.slot + (dx > 0 ? 1 : -1), 0, layoutObj.slots.length - 1);
    }
    const targetPage = layoutObj.slots[slotIdx].pages[0];
    const t = bounds(targetPage), tz = Math.abs(z - b.home) < b.home * 0.04 ? t.home : Math.min(z, Math.max(t.home, t.fitWidth));
    const cam = ZoomEngine.focusPage(layoutObj, targetPage, tz, W, H, roof);
    animateCam(cam.sx, cam.sy, tz, 210);
  };

  const down = (e) => {
    if (e.target !== live) return;
    if (e.pointerType === "touch" && (cur?.type === "pen" || cur?.type === "mouse" || performance.now() - lastPen < 350 || ZoomEngine.isPalm(e, performance.now() - lastPen < 1500))) return;
    cancelWarm(); shut(); shutRing(); stopAnim(); $(".pastehere")?.remove();
    const [X, Y] = spot(e);
    if (e.pointerType === "mouse" && e.button === 2) { if (!read && !desk && plan.has("rightClick")) quick(X, Y); return; }
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 1) return;
    if (e.pointerType === "mouse") {
      clearTimeout(rest); tap = null;
      if (flip?.ending) finishFlip(); else if (flip) settleFlip(0); else book.stop();
      dropPull(); pinch = null; twist = null; deaf = false; fingers.clear(); swipeStart = null; flick = null;
      if (cur?.type === "touch") {
        cancelAnimationFrame(cur.f); clearTimeout(hold);
        if (cur.kind === "erase" && (cur.add.length || cur.drop.length)) {
          const p = cur.p;
          for (const s of cur.add) delete p.items[s.id];
          for (const s of cur.drop) p.items[s.id] = s;
          p._v = (p._v || 0) + 1;
          if (p.board) board.changed([...cur.add, ...cur.drop]);
          draw();
        }
        cur = null; dry();
      }
      if (sel?.lift) drop();
    }
    if (e.pointerType === "pen") {
      lastPen = performance.now();
      if (!penSeen) { penSeen = true; mem.npPenSeen = "1"; syncPlan(); tools(); }
      clearTimeout(rest); tap = null;
      if (flip) { flip.t.cancel(); flip = null; }
      book.stop(); dropPull(); pinch = null; twist = null; deaf = false; fingers.clear(); swipeStart = null; flick = null;
      if (cur?.type === "touch") {
        cancelAnimationFrame(cur.f); clearTimeout(hold);
        if (cur.kind === "erase" && (cur.add.length || cur.drop.length)) {
          const p = cur.p;
          for (const s of cur.add) delete p.items[s.id];
          for (const s of cur.drop) p.items[s.id] = s;
          p._v = (p._v || 0) + 1;
          if (p.board) board.changed([...cur.add, ...cur.drop]);
          draw();
        }
        cur = null; dry();
      }
      if (sel?.lift) drop();
    }
    if (pdfMark && (e.pointerType === "pen" || tool() !== "text")) clearPdf();
    if (e.pointerType === "touch") {
      fingers.set(e.pointerId, [X, Y]);
      try { live.setPointerCapture(e.pointerId); } catch {}
      clearTimeout(rest);
      if (flip) { flip.t.cancel(); flip = null; }
      book.stop();
      tap = fingers.size === 1
        ? { t: e.timeStamp, n: 1, far: 0, at: [X, Y] }
        : tap && { ...tap, n: Math.max(tap.n, fingers.size), at: [(tap.at[0] + X) / 2, (tap.at[1] + Y) / 2] };
      const pdfHit = fingers.size === 1 && !read && tool() === "text" && hit(X, Y);
      if (pdfHit && isPdf(pdfHit.p)) {
        tap.pdf = { q: pdfHit, client: [e.clientX, e.clientY] };
        rest = setTimeout(() => {
          if (!cur && tap?.pdf && tap.far < 10 && fingers.size === 1) {
            const q0 = tap.pdf.q;
            tap = null; dropPull(); if (flip) { flip.t.cancel(); flip = null; }
            navigator.vibrate?.(12);
            startPdf(q0, e.pointerId, "touch", { button: 0, detail: 2, timeStamp: Date.now() }, null);
          }
        }, 420);
        flick = null;
        swipeStart = { sx, sy, slot: layoutObj.rects[nowPage()]?.slot ?? 0, t: e.timeStamp };
        return;
      }
      if (fingers.size === 1 && !read && (penSeen || pen.finger)) {
        rest = setTimeout(() => { if (!cur && tap && tap.far < 8 && fingers.size === 1) { tap = null; dropPull(); if (flip) { flip.t.cancel(); flip = null; } quick(X, Y, e.pointerId); } }, 480);
      }
      if (fingers.size === 2) {
        dropPull();
        if (cur?.type === "touch") {
          cancelAnimationFrame(cur.f); clearTimeout(hold);
          if (cur.kind === "pdf") clearPdf();
          if (cur.kind === "erase" && (cur.add.length || cur.drop.length)) {
            const p = cur.p;
            for (const s of cur.add) delete p.items[s.id];
            for (const s of cur.drop) p.items[s.id] = s;
            p._v = (p._v || 0) + 1;
            if (p.board) board.changed([...cur.add, ...cur.drop]);
            draw();
          }
          cur = null; dry();
        }
        if (sel && !sel.shape && !read && startTwist()) return;
        if (sel?.lift) drop();
        const [a, b] = [...fingers.values()];
        pinch = isBoard() ? { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist: Math.hypot(b[0] - a[0], b[1] - a[1]) } : ZoomEngine.createPinchState(a, b, { sx, sy, z });
        swipeStart = null;
        return;
      }
      const touchNavOnly = penSeen || pen.finger || tool() === "hand" || read || fingers.size > 1 || (layoutObj.mode !== "vertical" && pen.finger);
      const grab = sel && !sel.shape && fingers.size === 1 && tool() === "lasso" && !read && hit(X, Y);
      if (touchNavOnly && !(grab && inSel({ ...grab, touch: true }))) {
        flick = null;
        swipeStart = { sx, sy, slot: layoutObj.rects[nowPage()]?.slot ?? 0, t: e.timeStamp };
        return;
      }
    }
    if (cur) return;
    const held = e.pointerType === "pen" && e.buttons & 2 ? pen.act3 || "eraser" : null;
    const rubber = !!(e.buttons & 32) || held === "eraser";
    heldTool = held && held !== "eraser" ? held : null;
    if (trial && (rubber || tool() !== "hand")) { heldTool = null; return; }
    if (!rubber && tool() === "hand" && e.button !== 1) {
      const q = hit(X, Y);
      if (q && peel(q.p, [q.x, q.y])) { heldTool = null; return; }
      const f = q && Object.values(q.p.items).find((s) => s.t === "f" && q.x > s.x && q.x < s.x + s.w && q.y > s.y && q.y < s.y + s.h);
      if (f) { heldTool = null; fileOut(f); return; }
    }
    if (!rubber && (e.button === 1 || tool() === "hand" || space)) {
      heldTool = null;
      cur = { kind: "pan", type: e.pointerType, id: e.pointerId, x: X, y: Y };
      swipeStart = { sx, sy, slot: layoutObj.rects[nowPage()]?.slot ?? 0, t: e.timeStamp };
      live.setPointerCapture(e.pointerId);
      return;
    }
    const q = hit(X, Y); if (!q) { placeText(true); heldTool = null; return; }
    e.preventDefault(); placeText(true); live.setPointerCapture(e.pointerId);
    const k = rubber ? "erase" : { pen: "ink", marker: "ink", tape: "ink", eraser: "erase", lasso: "lasso", text: "text", image: "lasso", shape: "shape", laser: "laser", note: "note", link: q.p.board ? "link" : "ink" }[tool()] || "ink";
    if (sel && (k === "lasso" || sel.shape)) {
      let m = inSel({ ...q, touch: e.pointerType === "touch" });
      if (sel.shape && k !== "lasso" && (m !== "size" || sel.at[0] !== sel.b[0] || sel.at[1] !== sel.b[1])) m = "";
      if (m) { cur = { kind: m, type: e.pointerType, id: e.pointerId, p: q.p, i: q.i, x: q.x, y: q.y, pts: [], next: [] }; lift(); return; }
    }
    drop();
    if (k === "text") {
      heldTool = null;
      if (e.pointerType === "mouse" && e.button === 0 && isPdf(q.p)) {
        const hadPdfUi = pdfRoot.childElementCount > 0;
        startPdf(q, e.pointerId, e.pointerType, e, hadPdfUi ? null : [e.clientX, e.clientY]);
        return;
      }
      if (pdfMark && !isPdf(q.p)) clearPdf();
      textAt(q, null, [e.clientX, e.clientY]);
      return;
    }
    if (k === "note") { heldTool = null; textAt(q, { bg: pen.nc, c: "#2b2a24", w: 190 }); return; }
    const s = style();
    if (s.c === "#1d2530" && Ink.dark(q.p)) s.c = night;
    cur = { kind: k, type: e.pointerType, id: e.pointerId, p: q.p, i: q.i, t0: e.timeStamp, pts: [[q.x, q.y, e.pointerType === "pen" ? Math.max(0.05, e.pressure) : 0.55, 0]], next: [], add: [], drop: [], s: { t: "s", id: Ink.id(), k: s.k, c: s.c, w: s.w, ...(s.d ? { d: s.d } : {}), at: Date.now(), ...(rec.on ? { rec: rec.on.id, at: Math.round(rec.now()) } : {}) } };
    cur.day = Date.now();
    if (ruler && (k === "ink" || k === "shape")) {
      const c = alongRuler(X, Y);
      if (c) { cur.edge = c.edge; cur.pts[0][0] = (c.x + sx) / z - q.rect.x; cur.pts[0][1] = (c.y + sy) / z - q.rect.y; }
    }
    if (k === "link") { cur.a = thing(q.p, [q.x, q.y]); return; }
    if (k === "laser") { cur.trail = { p: [[q.x, q.y, 0.5, 0]], page: q.p, i: q.i, t: performance.now() }; glow.push(cur.trail); shine(); air?.light(cur.pts[0], true); return; }
    if (k === "erase") {
      rub(cur.pts[0]);
      if (cur.p.board && (cur.add.length || cur.drop.length)) board.changed([...cur.add, ...cur.drop]);
    }
    wet(); still();
  };

  const reshape = ([x, y]) => {
    const o = cur.made; if (!o.moved && Math.hypot(x - o.g[0], y - o.g[1]) * z < 7) return;
    o.moved = true;
    if (o.name === "line") {
      const a = o.pts[0], w = Math.atan2(y - a[1], x - a[0]), q = Math.round(w / (Math.PI / 12)) * (Math.PI / 12), d = Math.hypot(x - a[0], y - a[1]);
      const e = Math.abs(w - q) < 0.05 ? [a[0] + Math.cos(q) * d, a[1] + Math.sin(q) * d] : [x, y];
      cur.pts = Ink.figure("line", [a[0], a[1]], e, a[2])[0];
    } else {
      const k = Ink.clamp(Math.hypot(x - o.m[0], y - o.m[1]) / Math.max(4, Math.hypot(o.g[0] - o.m[0], o.g[1] - o.m[1])), 0.12, 12);
      cur.pts = o.pts.map((p) => [o.m[0] + (p[0] - o.m[0]) * k, o.m[1] + (p[1] - o.m[1]) * k, p[2], p[3]]);
    }
    cur.f ||= requestAnimationFrame(() => cur && wet());
  };
  const square = (a, b, even = cur?.even) => {
    const x = b[0] - a[0], y = b[1] - a[1];
    if (pen.shape === "line" || pen.shape === "arrow") return Math.abs(y) < Math.abs(x) * 0.045 ? [b[0], a[1]] : Math.abs(x) < Math.abs(y) * 0.045 ? [a[0], b[1]] : [b[0], b[1]];
    if (!even && Math.abs(Math.abs(x) - Math.abs(y)) > 9) return [b[0], b[1]];
    const m = Math.max(Math.abs(x), Math.abs(y));
    return [a[0] + Math.sign(x || 1) * m, a[1] + Math.sign(y || 1) * m];
  };
  const peel = (p, q) => { const s = Object.values(p.items).filter((x) => x.k === "tape").find((x) => Ink.near(x, q[0], q[1], 2)); if (!s) return false; change(p, [{ ...s, id: Ink.id(), open: !s.open, _o: null, _b: null }], [s]); return true; };
  const glow = []; let shines = 0;
  const shine = () => {
    shines ||= requestAnimationFrame(() => {
      shines = 0; const n = performance.now();
      for (let i = glow.length; i--; ) if (n - glow[i].t > 1100 && cur?.trail !== glow[i]) glow.splice(i, 1);
      dry();
      for (const t of glow) {
        const a = cur?.trail === t ? 1 : 1 - (n - t.t) / 1100, r = pageRect(t.i);
        lg.save(); lg.setTransform(z * D, 0, 0, z * D, (r.x * z - sx) * D, (r.y * z - sy) * D);
        lg.globalAlpha = Math.max(0, a); lg.lineCap = lg.lineJoin = "round"; lg.beginPath();
        t.p.forEach((q, i) => (i ? lg.lineTo(q[0], q[1]) : lg.moveTo(q[0], q[1])));
        if (t.p.length === 1) lg.lineTo(t.p[0][0] + 0.1, t.p[0][1]);
        lg.strokeStyle = "#ff3b3066"; lg.lineWidth = 11 / z; lg.stroke();
        lg.strokeStyle = "#ff3b30"; lg.lineWidth = 4 / z; lg.stroke(); lg.restore();
      }
      if (glow.length) shine();
    });
  };
  let fresh = [], wait = 0;
  const later = (p, s) => {
    if (fresh.length && fresh[0].p !== p) fresh = [];
    fresh.push({ p, s }); clearTimeout(wait);
    const who = note;
    wait = setTimeout(() => { const l = fresh.map((x) => x.s).filter((x) => p.items[x.id]); fresh = []; if (document.hidden || note !== who || !pages.has(p.id) || l.length < 3 || cur) return; const t = Ink.tidy(l, p); if (t) change(p, t.add, t.drop); }, 1300);
  };
  const still = () => {
    clearTimeout(hold); if (cur?.kind !== "ink" || cur.shape || pen.hold === false) return;
    const c = cur, n = c.pts.length;
    hold = setTimeout(() => {
      if (cur !== c || c.pts.length > n + 3) return;
      const s = Ink.shape(c.pts);
      if (s) {
        const l = c.pts[c.pts.length - 1], b = [1e9, 1e9, -1e9, -1e9];
        for (const q of s.points) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
        c.made = { name: s.name, pts: s.points, m: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], g: [l[0], l[1]], moved: false };
        c.pts = s.points; c.next = []; c.shape = true; navigator.vibrate?.(8); wet();
      }
    }, 480);
  };
  live.addEventListener("pointermove", (e) => { mouse = spot(e); });

  const move = (e) => {
    if (quickRing.held) return;
    if (e.pointerType === "touch" && (twist || deaf)) { if (twist && fingers.has(e.pointerId)) { fingers.set(e.pointerId, spot(e)); doTwist(); } return; }
    if (e.pointerType === "touch" && fingers.has(e.pointerId)) {
      const [X, Y] = spot(e), o = fingers.get(e.pointerId);
      if (tap) { tap.far += Math.hypot(X - o[0], Y - o[1]); if (tap.far > 14) { tap = null; clearTimeout(rest); } }
      fingers.set(e.pointerId, [X, Y]);
      if (fingers.size === 2) {
        if (cur?.type === "pen") return;
        dropPull();
        if (flip) { flip.t.cancel(); book.stop(); flip = null; }
        const [a, b] = [...fingers.values()];
        if (isBoard()) {
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (!pinch?.mid) pinch = { mid, dist };
          board.pan(mid[0] - pinch.mid[0], mid[1] - pinch.mid[1]);
          if (!pen.lock && pinch.dist > 10 && dist > 10) board.zoomAt(mid[0], mid[1], dist / pinch.dist);
          pinch.mid = mid; pinch.dist = dist;
          return;
        }
        if (!pinch) pinch = ZoomEngine.createPinchState(a, b, { sx, sy, z });
        const step = ZoomEngine.stepPinch(pinch, a, b, bounds(), !!pen.lock);
        sx = step.sx; sy = step.sy; z = step.z;
        limit(); placeText(); showWherePill(); rough();
        return;
      }
      if (fingers.size === 1 && !cur) {
        stopAnim();
        pull ||= { on: atEnd(), n: 0 }; pull.y ??= o[1];
        panBy(X - o[0], Y - o[1]);
        flick = [X - o[0], Y - o[1], e.timeStamp];
        placeText(); showWherePill(); draw();
      }
      if (!cur) return;
    }
    if (!cur || cur.id !== e.pointerId) { if (e.pointerType === "pen") lastPen = performance.now(); return; }
    if (cur.type === "pen") lastPen = performance.now();
    if (cur.kind === "pan") {
      const [X, Y] = spot(e);
      panBy(X - cur.x, Y - cur.y);
      flick = [X - cur.x, Y - cur.y, e.timeStamp];
      cur.x = X; cur.y = Y;
      placeText(); showWherePill(); draw();
      return;
    }
    if (cur.kind === "pdf") {
      const [X, Y] = spot(e), q2 = hit(X, Y);
      if (q2) { cur.moved = true; cur.p = q2.p; cur.i = q2.i; cur.q = q2; pdfMark?.move(q2.p, q2.x, q2.y); }
      return;
    }
    if (cur.kind === "move" || cur.kind === "size" || cur.kind === "side" || cur.kind === "turn") { const [x, y] = at(e); drag(x, y); return; }
    if (cur.shape) { reshape(at(e)); return; }
    if (cur.kind === "shape") { cur.even = e.shiftKey; cur.pts.push([...at(e), 0.5, 0]); cur.f ||= requestAnimationFrame(() => cur && wet()); return; }
    if (cur.kind === "link") { cur.to = at(e); cur.f ||= requestAnimationFrame(() => cur && wet()); return; }
    if (cur.kind === "laser") { const q = at(e); cur.trail.p.push([...q, 0.5, 0]); cur.trail.t = performance.now(); air?.light(q); return; }
    const n = cur.pts.length, l = e.getCoalescedEvents?.() || [];
    for (const q of l.length ? l : [e]) add(q);
    if (cur.kind === "erase") {
      const a0 = cur.add.length, d0 = cur.drop.length;
      for (const q of cur.pts.slice(n)) rub(q);
      if (cur.p.board && (cur.add.length > a0 || cur.drop.length > d0)) {
        board.changed([...cur.add.slice(a0), ...cur.drop.slice(d0)]);
      }
    }
    cur.next = [];
    if (cur.kind === "ink" && cur.s.k === "marker" && pen.straight && cur.pts.length > 2) { const a = cur.pts[0], q = cur.pts[cur.pts.length - 1], flat2 = Math.abs(q[1] - a[1]) < Math.abs(q[0] - a[0]) * 0.12; cur.pts = [a, [q[0], flat2 ? a[1] : q[1], q[2], q[3]]]; }
    if (cur.kind === "ink" && cur.type === "pen" && pen.ahead !== false) {
      const a = cur.pts[cur.pts.length - 1];
      for (const q of (e.getPredictedEvents?.() || []).slice(0, 2)) {
        const b = add(q, false);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) * z < 12) cur.next.push(b);
      }
    }
    if (cur.pts.length > n) still();
    cur.f ||= requestAnimationFrame(() => cur && wet());
  };

  const up = (e) => {
    if (heldTool && e.pointerType === "pen") setTimeout(() => { heldTool = null; }, 0);
    if (e.pointerType === "touch" && (twist || deaf)) { fingers.delete(e.pointerId); if (twist) { twist = null; if (sel) settle(); } deaf = fingers.size > 0; swipeStart = null; flick = null; tap = null; return; }
    if (fingers.delete(e.pointerId)) {
      clearTimeout(rest);
      const wasPinch = !!pinch;
      // Zero jump when 1 finger lifts: end pinch, settle overshoot, keep remaining finger anchored
      if (pinch && fingers.size < 2) {
        if (isBoard()) {
          pinch = null;
        } else {
          const mx = pinch.lastMx, my = pinch.lastMy;
          pinch = null;
          const b = bounds();
          const settledZ = ZoomEngine.settleZoom(z, b);
          const cx = (sx + mx) / z, cy = (sy + my) / z;
          const targetCam = ZoomEngine.clampCamera(cx * settledZ - mx, cy * settledZ - my, settledZ, layoutObj, W, H, roof);
          if (Math.abs(settledZ - z) > 0.005 || Math.abs(targetCam.sx - sx) > 1 || Math.abs(targetCam.sy - sy) > 1) {
            animateCam(targetCam.sx, targetCam.sy, settledZ, 180);
          } else {
            limit(); rough();
          }
        }
      }
      // Two-finger / three-finger tap for undo / redo
      if (!fingers.size && tap?.n > 1 && e.timeStamp - tap.t < 340 && e.type === "pointerup") {
        const n = tap.n; tap = null; flick = null; dropPull();
        if (flip) { flip.t.cancel(); book.stop(); flip = null; }
        if (read) return;
        if (n === 2) undo(past, ahead); else undo(ahead, past);
        return;
      }
      if (!fingers.size && !wasPinch && tap?.pdf && tap.far < 14 && e.type === "pointerup" && !cur) {
        const { q: q0, client } = tap.pdf, hadPdfUi = pdfRoot.childElementCount > 0;
        tap = null; flick = null; dropPull();
        if (Object.values(q0.p.items).some((s) => s.t === "h")) {
          const pm = ensurePdfMark();
          Promise.resolve(pm?.down(q0.p, q0.x, q0.y, { button: 0, detail: 1, timeStamp: Date.now() })).then((ok) => {
            if (ok) pm.up(q0.p, q0.x, q0.y);
            else if (!hadPdfUi && !penSeen && !pen.finger && note && pages.has(q0.p.id)) textAt(q0, null, client);
          }).catch(() => {});
        } else if (hadPdfUi) {
          clearPdf();
        } else if (!penSeen && !pen.finger) {
          textAt(q0, null, client);
        }
        return;
      }
      if (!fingers.size && !wasPinch && tap?.n === 1 && tap.far < 14 && e.timeStamp - tap.t < 280 && e.type === "pointerup" && !cur) {
        if (read || tool() === "hand") {
          const q = hit(tap.at[0], tap.at[1]);
          if (q && peel(q.p, [q.x, q.y])) { lastTap = null; tap = null; flick = null; dropPull(); return; }
          const f = q && Object.values(q.p.items).find((s) => s.t === "f" && q.x > s.x && q.x < s.x + s.w && q.y > s.y && q.y < s.y + s.h);
          if (f) { lastTap = null; tap = null; flick = null; dropPull(); fileOut(f); return; }
        }
        if (!pen.lock) {
          const nowT = e.timeStamp;
          if (lastTap && nowT - lastTap.t < 340 && Math.hypot(tap.at[0] - lastTap.at[0], tap.at[1] - lastTap.at[1]) < 36) {
            const [tx, ty] = tap.at;
            lastTap = null; tap = null; flick = null; dropPull();
            if (flip) { flip.t.cancel(); book.stop(); flip = null; }
            if (isBoard()) { board.zoomAt(tx, ty, (z < 1.5 ? 2 : 1) / z); return; }
            const b = bounds();
            const targetZ = ZoomEngine.doubleTapTarget(z, b);
            const cx = (sx + tx) / z, cy = (sy + ty) / z;
            const cam = ZoomEngine.clampCamera(cx * targetZ - tx, cy * targetZ - ty, targetZ, layoutObj, W, H, roof);
            animateCam(cam.sx, cam.sy, targetZ, 220);
            return;
          }
          lastTap = { t: nowT, at: tap.at };
        }
      }
      if (!fingers.size && !wasPinch && !cur && endPull(e)) return;
      if (!fingers.size && !wasPinch && !cur) {
        const ok = e.type === "pointerup";
        if (layoutObj.mode !== "vertical") {
          const vx = ok && flick && e.timeStamp - flick[2] < 80 ? flick[0] : 0;
          snapHorizontalSlot(vx);
          swipeStart = null;
        } else if (ok && flick && e.timeStamp - flick[2] < 60) {
          glide(flick[0], flick[1]);
        }
        flick = null;
      }
      if (cur?.id !== e.pointerId) return;
    }
    if (!cur || cur.id !== e.pointerId) return;
    clearTimeout(hold); cancelAnimationFrame(cur.f);
    const c = cur; cur = null;
    if (c.kind === "pan") {
      if (endPull(e)) return;
      if (layoutObj.mode !== "vertical") {
        const vx = e.type === "pointerup" && flick && e.timeStamp - flick[2] < 80 ? flick[0] : 0;
        snapHorizontalSlot(vx);
        swipeStart = null;
      }
      flick = null;
      return;
    }
    if (c.kind === "pdf") {
      if (e.type === "pointerup") {
        const [X, Y] = spot(e), q2 = hit(X, Y);
        if (q2) { c.p = q2.p; c.q = q2; }
        c.up = true;
        if (c.ready) pdfMark?.up(c.p, c.q.x, c.q.y);
      } else {
        c.dead = true;
        clearPdf();
      }
      return;
    }
    if (c.kind === "laser") return;
    if (c.kind === "move" || c.kind === "size" || c.kind === "side" || c.kind === "turn") { if (sel) settle(); return; }
    if (e.type === "pointercancel" && c.type === "touch" && c.kind !== "erase") { dry(); return; }
    if (c.kind === "link") { dry(); const e2 = c.to || c.pts[0], b2 = thing(c.p, e2, c.a); if (Math.hypot(e2[0] - c.pts[0][0], e2[1] - c.pts[0][1]) < 14 / z) return; change(c.p, [linked(c.a, b2, c.pts[0], e2, c.s.c)], []); return; }
    if (c.kind === "shape") {
      dry();
      const e2 = c.pts[c.pts.length - 1], a2 = c.pts[0];
      if (Math.hypot(e2[0] - a2[0], e2[1] - a2[1]) < 6) return;
      const l = Ink.figure(pen.shape, a2, c.even ? square(a2, e2, true) : square(a2, e2)).map((q, n) => ({ t: "s", id: Ink.id(), k: "ball", c: c.s.c, w: c.s.w, ...(c.s.d ? { d: c.s.d } : {}), at: Date.now() + n, p: Ink.pack(q) }));
      change(c.p, l, []);
      return;
    }
    if (c.kind === "ink" && c.s.k === "tape") {
      const a2 = c.pts[0], e2 = c.pts[c.pts.length - 1];
      if (Math.hypot(e2[0] - a2[0], e2[1] - a2[1]) < 8) { dry(); peel(c.p, a2); return; }
      c.pts = Ink.figure("line", a2, Math.abs(e2[1] - a2[1]) < 14 ? [e2[0], a2[1]] : e2)[0];
    }
    if (c.kind === "ink" && pen.scribble !== false && !c.shape && c.s.k !== "marker" && c.s.k !== "tape" && !c.edge) {
      const b = Ink.scribble(c.pts, c.pts[c.pts.length - 1][3]);
      const hitBy = b && Object.values(c.p.items).filter((s) => s.t === "s" && !s.lock && s.k !== "tape" && Ink.box(s)[0] < b[2] && Ink.box(s)[2] > b[0] && Ink.box(s)[1] < b[3] && Ink.box(s)[3] > b[1] && Ink.rubbed(s, c.pts, 9 + s.w));
      if (hitBy?.length) { dry(); change(c.p, [], hitBy); navigator.vibrate?.(10); if (!mem.npScribble) { mem.npScribble = "1"; say(T("已塗抹刪除。兩指點一下可復原，可在設定關閉", "Scribbled away. Tap with two fingers to undo; can be turned off in the settings")); } return; }
    }
    if (c.kind === "ink") {
      c.s.p = Ink.pack(c.pts);
      if (c.s.rec == null) c.s.at = c.day;
      const t = cache.get(c.p.id), v = c.p._v || 0;
      c.p.items[c.s.id] = c.s; past.push([c.p, [c.s], []]); ahead = []; syncUndoButtons(); touch(c.p);
      if (c.p.board) board.changed([c.s]);
      else if (t && t.v === v && c.s.k !== "marker" && c.s.k !== "tape") { const q = t.e.getContext("2d"); Ink.paint(q, c.s); t.v = c.p._v; }
      draw(true); thumb(c.p);
      if (c.shape) { pickItems(c.p, [c.s]); sel.shape = true; $(".choice")?.remove(); }
      if (pen.auto && c.s.k !== "marker" && c.s.k !== "tape" && !c.shape) later(c.p, c.s);
    } else if (c.kind === "erase") {
      if (c.add.length || c.drop.length) {
        for (const s of c.drop) c.p.gone[s.id] = Date.now();
        if (c.p.board) board.changed([...c.add, ...c.drop]);
        past.push([c.p, c.add, c.drop]); ahead = []; syncUndoButtons(); touch(c.p); draw(); thumb(c.p);
        if (pen.eraser.back && pen.tool === "eraser" && !heldTool) { dry(); setTool(["pen", "marker"].includes(penAct.was) ? penAct.was : "pen"); }
      }
    } else if (c.kind === "lasso") choose(c);
    dry(); air?.wipe();
  };

  const glide = (vx, vy) => {
    stopAnim();
    let t = performance.now();
    const f = (n) => {
      if (fingers.size || cur) { animFrame = 0; return; }
      const d = Math.min(40, n - t); t = n;
      const k = Math.exp(-d / 325);
      vx *= k; vy *= k; sx -= (vx * d) / 16; sy -= (vy * d) / 16;
      limit(); placeText(); draw(); showWherePill();
      if (Math.hypot(vx, vy) > 0.4) animFrame = requestAnimationFrame(f);
      else animFrame = 0;
    };
    animFrame = requestAnimationFrame(f);
  };

  live.addEventListener("pointerdown", down);
  live.addEventListener("pointermove", move);
  live.addEventListener("pointerup", up);
  live.addEventListener("pointercancel", up);
  Sound.tie(live, () => ((cur?.kind === "ink" && cur.s.k !== "tape") || cur?.kind === "erase" ? (rec.on ? null : { kind: cur.kind === "erase" ? "eraser" : cur.s.k, paper: mem.npGrain || "plain" }) : null));
  live.addEventListener("contextmenu", (e) => e.preventDefault());
  for (const t of ["touchstart", "touchmove"]) live.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  window.addEventListener("touchstart", cancelWarm, { capture: true, passive: true });
  // A finger whose end was never told (a system gesture, a window in front) must not keep the next one from working.
  let touchClean = 0;
  window.addEventListener("touchstart", () => { clearTimeout(touchClean); touchClean = 0; }, { capture: true, passive: true });
  for (const t of ["touchend", "touchcancel"]) window.addEventListener(t, (e) => {
    if (e.touches.length) return;
    clearTimeout(touchClean);
    touchClean = setTimeout(() => {
      touchClean = 0;
      if (!fingers.size || cur?.type === "touch") return;
      clearTimeout(rest); fingers.clear(); pinch = null; twist = null; deaf = false; tap = null; swipeStart = null; flick = null; dropPull();
      if (flip && !flip.ending) settleFlip(0);
      if (!flip) draw();
    }, 60);
  }, true);
  stage.addEventListener("wheel", (e) => {
    if (desk) return;
    e.preventDefault();
    const [X, Y] = spot(e);
    if (e.ctrlKey) zoomAt(Math.exp(-e.deltaY / 260), X, Y);
    else {
      if (layoutObj.mode !== "vertical" && Math.abs(e.deltaY) > Math.abs(e.deltaX)) sx += e.deltaY;
      else { sx += e.shiftKey ? e.deltaY : e.deltaX; sy += e.shiftKey ? 0 : e.deltaY; }
      limit(); placeText(); draw(); showWherePill();
    }
  }, { passive: false });

  // ───────────────────────── lasso / selection ─────────────────────────
  const KIND = (s) => (s.t === "s" ? (s.k === "marker" ? "marker" : s.k === "tape" ? "tape" : "ink") : s.t === "i" ? "image" : "text"), wanted = (s) => !(pen.skip || []).includes(KIND(s));
  const choose = (c) => {
    const l = c.pts;
    if (l.length < 4) {
      const s = Object.values(c.p.items).reverse().find((s) => wanted(s) && (s.t === "s" ? Ink.near(s, l[0][0], l[0][1], 6 / z) : l[0][0] > s.x && l[0][0] < s.x + s.w && l[0][1] > s.y && l[0][1] < s.y + s.h));
      const q = { p: c.p, x: l[0][0], y: l[0][1] };
      if (s?.lock) return chip(T("解鎖", "Unlock"), q, () => { const n = anew(s); delete n.lock; change(c.p, [n], [s]); pickItems(c.p, [n]); });
      if (s) return pickItems(c.p, [s]);
      if (clip) chip(T("貼上", "Paste"), q, () => paste(q));
      return;
    }
    pickItems(c.p, Object.values(c.p.items).filter((s) => !s.lock && wanted(s) && Ink.caught(s, l)));
  };
  const pickItems = (p, items) => {
    if (!items.length) return;
    const b = [1e9, 1e9, -1e9, -1e9];
    for (const s of items) { const q = Ink.box(s); b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); }
    sel = { p, items, b, o: [...b], dx: 0, dy: 0, k: 1, a: 0, at: [b[0], b[1]], turns: items.every((s) => s.t === "s" || s.t === "i"), wide: items.length === 1 && !items[0].a && ["i", "b", "f"].includes(items[0].t) };
    draw(); bar();
  };
  const drop = () => { if (!sel) return; const s = sel; sel = null; $(".choice")?.remove(); if (s.lift) { s.p._v++; } draw(); };
  const TURN = 32;
  const inSel = (q) => {
    if (q.p !== sel.p) return ""; const b = sel.b, far = q.touch ? 26 : 16, r = Math.min(far / z, Math.max(9 / z, Math.min(b[2] - b[0], b[3] - b[1]) / 3 + 6 / z));
    if (sel.turns && !sel.shape && Math.hypot(q.x - (b[0] + b[2]) / 2, q.y - b[3] - TURN / z) < 20 / z) return "turn";
    for (const [i, j, x, y] of [[2, 3, 0, 1], [0, 1, 2, 3], [2, 1, 0, 3], [0, 3, 2, 1]]) if (Math.hypot(q.x - b[i], q.y - b[j]) < r) { sel.at = [b[x], b[y]]; return "size"; }
    if (sel.wide) for (const [i, j] of [[0, 2], [2, 0]]) if (Math.hypot(q.x - b[i], q.y - (b[1] + b[3]) / 2) < r) { sel.at = [b[j], b[1]]; return "side"; }
    return q.x > b[0] - r && q.x < b[2] + r && q.y > b[1] - r && q.y < b[3] + r ? "move" : "";
  };
  const lift = () => { if (!sel.lift) { $(".choice")?.remove(); sel.lift = true; sel.p._v = (sel.p._v || 0) + 1; draw(); } };
  const drag = (x, y) => {
    const o = sel.o, [ax, ay] = sel.at;
    if (cur.kind === "turn") {
      const cx = (o[0] + o[2]) / 2, cy = (o[1] + o[3]) / 2; let a = Math.atan2(y - cy, x - cx) - Math.PI / 2; const q = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
      sel.a = Math.abs(a - q) < 0.07 ? q : a; draw(); bar(); return;
    }
    if (cur.kind === "side") { const v = (x - ax) / (cur.x - ax || 1), k = Math.max(24 / Math.abs(o[2] - o[0]), Math.min(v, Math.abs((cur.x > ax ? sel.p.size[0] - 8 - ax : ax - 8) / (o[2] - o[0])))); sel.b = [ax + (o[0] - ax) * k, o[1], ax + (o[2] - ax) * k, o[3]]; draw(); return; }
    if (cur.kind === "move") {
      sel.dx = x - cur.x; sel.dy = y - cur.y; sel.lines = null;
      if (pen.align !== false) {
        sel.near ||= Object.values(sel.p.items).filter((s) => s.t !== "s" && !sel.items.includes(s)).map((s) => Ink.box(s));
        const a = Align.snap([o[0] + sel.dx, o[1] + sel.dy, o[2] + sel.dx, o[3] + sel.dy], sel.near, sel.p.size, 6 / z);
        sel.dx += a.dx; sel.dy += a.dy; sel.lines = a.lines;
      }
    } else { const vx = cur.x - ax, vy = cur.y - ay; sel.k = Ink.clamp(((x - ax) * vx + (y - ay) * vy) / Math.max(1, vx * vx + vy * vy), 0.1, 12); }
    const f = (v, a, d) => a + (v - a) * sel.k + d;
    sel.b = [f(o[0], ax, sel.dx), f(o[1], ay, sel.dy), f(o[2], ax, sel.dx), f(o[3], ay, sel.dy)];
    draw(); bar();
  };
  const isPhoto = (s) => s.t === "i" && !s.deco, asBox = (s) => { const b = Ink.box(s); return { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }; };
  const anew = (s, more) => { const n = { ...s, id: Ink.id(), ...more }; for (const k of ["_p", "_o", "_b", "_l"]) delete n[k]; return n; };
  // Pictures that find no room on a page go to the next one, or to a new one after it.
  const passOn = (p, list, ops, made) => {
    const at2 = note.pages.indexOf(p.id), next = pages.get(note.pages[at2 + 1]), open = next && !next.bg && next.size[0] === p.size[0] && next.size[1] === p.size[1] ? [{ p: next, boxes: Object.values(next.items).map(asBox), add: [] }] : [];
    let blanks = 0;
    for (const s of list) {
      const b = asBox(s), c = Flow.cap(b, p.size); let to = null, q = null;
      for (const o of open) { q = Flow.spot(o.p.size, o.boxes, c); if (q) { to = o; break; } }
      if (!to) { const n = Ink.page(p.bg ? "blank" : p.paper, p.size, p.tint); made.push({ p: n, i: at2 + 1 + blanks++ }); to = { p: n, boxes: [], add: [] }; open.push(to); q = { x: Flow.M, y: Flow.M }; }
      const k = c.w / b.w, w = s.w * k, hh = s.h * k; to.boxes.push({ ...q, w: c.w, h: c.h }); to.add.push(anew(s, { x: q.x + (c.w - w) / 2, y: q.y + (c.h - hh) / 2, w, h: hh }));
    }
    for (const o of open) if (o.add.length) ops.push([o.p, o.add, []]);
  };
  const turnedBy = (s, a, cx, cy) => {
    const c = Math.cos(a), n = Math.sin(a), f = (x, y) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c];
    if (s.t === "s") { const o = Ink.moved(s, f); o.w = s.w; return o; }
    const m = f(s.x + s.w / 2, s.y + s.h / 2); let t = ((s.a || 0) + a) % (Math.PI * 2); if (Math.abs(t) < 0.001 || Math.abs(Math.abs(t) - Math.PI * 2) < 0.001) t = 0;
    return anew(s, { x: m[0] - s.w / 2, y: m[1] - s.h / 2, a: t });
  };
  const unionOf = (l) => l.map(Ink.box).reduce((v, b) => [Math.min(v[0], b[0]), Math.min(v[1], b[1]), Math.max(v[2], b[2]), Math.max(v[3], b[3])], [1e9, 1e9, -1e9, -1e9]);
  const settle = () => {
    const { p, items, o, dx, dy, k, a } = sel, [ax, ay] = sel.at, again = sel.shape; sel.lift = false;
    if (sel.wide && sel.b[2] - sel.b[0] !== o[2] - o[0] && k === 1 && !a && !dx) { const n = [anew(items[0], { x: sel.b[0], w: sel.b[2] - sel.b[0] })]; change(p, n, items); pickItems(p, n); return; }
    if (!dx && !dy && k === 1 && !a) { p._v = (p._v || 0) + 1; draw(); bar(); return; }
    const scaled = (l, f, kk) => l.map((s) => Ink.moved(s, f)).map((s, i) => (l[i].t === "x" ? { ...s, size: l[i].size * kk } : s));
    let n = a ? items.map((s) => turnedBy(s, a, (o[0] + o[2]) / 2, (o[1] + o[3]) / 2)) : items;
    if (dx || dy || k !== 1) n = scaled(n, (x, y) => [ax + dx + (x - ax) * k, ay + dy + (y - ay) * k], k);
    if (k === 1 && !a && !isBoard()) {
      const i = note.pages.indexOf(p.id), from = pageRect(i), gx = from.x + (o[0] + o[2]) / 2 + dx, gy = from.y + (o[1] + o[3]) / 2 + dy, j = layoutObj.rects.findIndex((r) => gx > r.x && gx < r.x + r.w && gy > r.y && gy < r.y + r.h), to = j >= 0 && j !== i && visible().includes(note.pages[j]) ? pages.get(note.pages[j]) : null;
      if (to) { const r2 = pageRect(j), l = scaled(n, (x, y) => [x + from.x - r2.x, y + from.y - r2.y], 1); commit([[p, [], items], [to, l, []]]); pickItems(to, l); return; }
    }
    if (k > 1 && !isBoard() && !p.board && items.some(isPhoto)) {
      const others = Object.values(p.items).filter((s) => isPhoto(s) && !items.includes(s)), b = unionOf(n), g2 = Flow.grow(p.size, others.map((s) => ({ ...asBox(s), s })), { x: o[0], y: o[1], w: o[2] - o[0], h: o[3] - o[1] }, { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] });
      n = scaled(n, (x, y) => [g2.me.x + (x - b[0]) * g2.k, g2.me.y + (y - b[1]) * g2.k], g2.k);
      const add = [...n], gone = [...items], made = [], more2 = [];
      for (const m of g2.moves) { add.push(anew(m.s, { y: m.s.y + m.y - asBox(m.s).y })); gone.push(m.s); }
      if (g2.over.length) { gone.push(...g2.over.map((m) => m.s)); passOn(p, g2.over.map((m) => m.s), more2, made); }
      commit([[p, add, gone], ...more2], made); pickItems(p, n);
      if (g2.over.length) say(T(`${g2.over.length} 張圖片移到後面的頁面`, `${g2.over.length} picture(s) moved to a page after this one`));
      return;
    }
    change(p, n, items); pickItems(p, n);
    if (again) { sel.shape = true; $(".choice")?.remove(); }
  };
  let twist = null, deaf = false;
  const startTwist = () => {
    const [a, b] = [...fingers.values()], i = note.pages.indexOf(sel.p.id), r = pageRect(i), o = sel.o, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = [(m[0] + sx) / z - r.x, (m[1] + sy) / z - r.y], e = 40 / z;
    if (q[0] < o[0] - e || q[0] > o[2] + e || q[1] < o[1] - e || q[1] > o[3] + e) return false;
    if (cur) { cancelAnimationFrame(cur.f); cur = null; dry(); } clearTimeout(hold); clearTimeout(rest); tap = null; pinch = null; swipeStart = null; dropPull();
    sel.at = [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2]; sel.dx = sel.dy = 0; sel.k = 1; sel.a = 0; sel.b = [...o]; sel.lines = null;
    twist = { d: Math.hypot(b[0] - a[0], b[1] - a[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), m }; lift(); return true;
  };
  const doTwist = () => {
    const [a, b] = [...fingers.values()]; if (!b) return; const o = sel.o, [ax, ay] = sel.at;
    let t = Math.atan2(b[1] - a[1], b[0] - a[0]) - twist.a; t = Math.atan2(Math.sin(t), Math.cos(t)); const q = Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
    sel.a = !sel.turns || Math.abs(t - q) < 0.12 ? (sel.turns ? q : 0) : t; sel.k = Ink.clamp(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(20, twist.d), 0.1, 12);
    sel.dx = ((a[0] + b[0]) / 2 - twist.m[0]) / z; sel.dy = ((a[1] + b[1]) / 2 - twist.m[1]) / z;
    const f = (v, c, d) => c + (v - c) * sel.k + d; sel.b = [f(o[0], ax, sel.dx), f(o[1], ay, sel.dy), f(o[2], ax, sel.dx), f(o[3], ay, sel.dy)]; draw();
  };
  const HUE = () => getComputedStyle(app).getPropertyValue("--accent").trim() || "#4c5e70";
  const choice = () => {
    if (!sel) return;
    const i = note.pages.indexOf(sel.p.id), r = pageRect(i), [ax, ay] = sel.at;
    const m = [z * D, 0, 0, z * D, (r.x * z - sx) * D, (r.y * z - sy) * D], b = sel.b, mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
    g.save(); g.setTransform(...m);
    if (sel.a) { g.translate(mx, my); g.rotate(sel.a); g.translate(-mx, -my); }
    if (sel.lift) { const wide2 = cur?.kind === "side" ? (b[2] - b[0]) / (sel.o[2] - sel.o[0]) : 1; g.save(); g.translate(ax + sel.dx, ay + sel.dy); g.scale(sel.k * wide2, sel.k); g.translate(-ax, -ay); sel.items.forEach((s) => one(g, s)); g.restore(); }
    if (sel.lift && sel.lines?.length) Align.guides(g, sel.lines, z, "#e2492f");
    const line = Ink.dark(sel.p) ? "#a4b3c2" : HUE(); g.strokeStyle = line; g.lineWidth = 1.6 / z; g.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    const knob = (x, y, q) => { g.beginPath(); g.arc(x, y, q / z, 0, 7); g.fillStyle = "#fff"; g.fill(); g.stroke(); };
    if (!sel.lift || cur?.kind === "size") { g.lineWidth = 2 / z; if (sel.shape) knob(b[2], b[3], 7); else for (const [x, y] of [[0, 1], [2, 1], [0, 3], [2, 3]]) knob(b[x], b[y], 7); }
    if (sel.wide && (!sel.lift || cur?.kind === "side")) { const f = g.fillStyle; for (const x of [b[0], b[2]]) { g.beginPath(); g.arc(x, my, 6 / z, 0, 7); g.fillStyle = line; g.fill(); } g.fillStyle = f; }
    if (sel.turns && !sel.shape && (!sel.lift || cur?.kind === "turn")) { const y = b[3] + TURN / z; knob(mx, y, 11); g.lineWidth = 1.6 / z; g.beginPath(); g.arc(mx, y, 5 / z, -2.6, 1.6); g.stroke(); g.beginPath(); g.moveTo(mx - 7.5 / z, y - 4.5 / z); g.lineTo(mx - 4.2 / z, y - 2.4 / z); g.lineTo(mx - 3 / z, y - 6.2 / z); g.stroke(); }
    g.restore();
  };

  // ───────────────────────── cut, copy, paste, order, crop ─────────────────────────
  let clip = null;
  const bare = (s) => Object.fromEntries(Object.entries(s).filter(([k]) => k[0] !== "_" && k !== "rec"));
  const copySel = (cut2) => { if (!sel) return; clip = { from: note.id, items: sel.items.map(bare), b: [...sel.b] }; const s = sel; if (cut2) { drop(); change(s.p, [], s.items); } say(cut2 ? T("已剪下。用圈選工具點一下頁面即可貼上", "Cut. Tap a page with the circling tool to paste") : T("已複製。用圈選工具點一下頁面即可貼上", "Copied. Tap a page with the circling tool to paste")); };
  const paste = async (q = centre()) => {
    if (!clip || !note) return; const n0 = note, names = new Map();
    try {
      if (clip.from !== n0.id) for (const s of clip.items) if (s.f && !names.has(s.f)) { const b2 = await store.file(clip.from, s.f); if (!b2 || note !== n0) return; const f = Ink.id() + "." + s.f.split(".").pop(); await store.putFile(n0.id, f, b2); names.set(s.f, f); }
      if (note !== n0) return;
      const b = clip.b, w = b[2] - b[0], k = b[3] - b[1], x = Ink.clamp(q.x - w / 2, 8, Math.max(8, q.p.size[0] - w - 8)), y = Ink.clamp(q.y - k / 2, 8, Math.max(8, q.p.size[1] - k - 8));
      lay(q.p, clip.items.map((s) => ({ ...Ink.moved(s, (u, v) => [u + x - b[0], v + y - b[1]]), ...(names.has(s.f) ? { f: names.get(s.f) } : {}), ...(s.t === "c" ? { a: null, b: null } : {}), at: Date.now() })));
    } catch (e) { oops(e); }
  };
  const swapSel = (f) => { const p = sel.p, was = sel.items, n = was.map((s, i) => anew(s, f(s, i))); change(p, n, was); pickItems(p, n); };
  const order2 = (up) => { const l = Object.values(sel.p.items).map((s) => s.at || 0), m = up ? Math.max(Date.now(), ...l) + 1 : Math.min(...l) - sel.items.length - 1; swapSel((s, i) => ({ at: m + i })); };
  const upscaler = Upscale({ T, h });
  const largerSel = async () => {
    if (!sel) return; if (packs) { const was = sel; if (!(await readerReady()) || !sel || sel !== was) return; }
    const s = sel.items[0], p = sel.p, n0 = note, b = await store.file(n0.id, s.f), pic = await createImageBitmap(b);
    if (pic.width * pic.height > upscaler.MOST) { pic.close(); return say(T("這張圖片的解析度已經足夠，不需要放大", "This picture is already large enough")); }
    try {
      const r = await upscaler.run(pic); if (!r || note !== n0 || !p.items[s.id]) return;
      const f = Ink.id() + "." + r.ext; await store.putFile(n0.id, f, r.blob); if (note !== n0) return; const n = anew(s, { f }); change(p, [n], [s]); setTool("lasso"); pickItems(p, [n]); say(T("已提高圖片解析度，可復原", "The picture is sharper now; it can be undone"));
    } finally { pic.close(); }
  };
  let canLarger = !!window.BookApp?.keep; if (!canLarger) upscaler.ready().then((v) => { canLarger = v; });
  const cropper = Crop({ T, h });
  const cropSel = async () => {
    const s = sel.items[0], p = sel.p, n0 = note, pic = pics.get(s.f) || (await bitmap(s.f, await store.file(n0.id, s.f))); pics.has(s.f) && pics.get(s.f) || pics.set(s.f, pic);
    cropper(pic, s.cut, (cut2) => {
      if (note !== n0 || !p.items[s.id]) return; const o = s.cut || [0, 0, 1, 1], c = cut2 || [0, 0, 1, 1], q = (s.r || 0) % 2, kw = c[2] / o[2], kh = c[3] / o[3], w = s.w * (q ? kh : kw), hh = s.h * (q ? kw : kh), k = Math.min(1, (p.size[0] - 16) / w, (p.size[1] - 16) / hh);
      const n = anew(s, { cut: cut2 || undefined, w: w * k, h: hh * k, x: s.x + (s.w - w * k) / 2, y: s.y + (s.h - hh * k) / 2 }); if (!cut2) delete n.cut;
      if (!s.r && !s.a) { n.x = s.x + ((c[0] - o[0]) / o[2]) * s.w; n.y = s.y + ((c[1] - o[1]) / o[3]) * s.h; }
      n.x = Ink.clamp(n.x, 8, Math.max(8, p.size[0] - n.w - 8)); n.y = Ink.clamp(n.y, 8, Math.max(8, p.size[1] - n.h - 8)); change(p, [n], [s]); setTool("lasso"); pickItems(p, [n]);
    });
  };
  const twinSel = () => { const p = sel.p, n = sel.items.map((s) => Ink.moved(s, (x, y) => [x + 18, y + 18])).map((s) => (s.t === "c" ? { ...s, a: null, b: null } : s)); change(p, n, []); pickItems(p, n); };
  const shareSel = async () => {
    const s = sel.items[0], one1 = sel.items.length === 1 && s.t === "i" && !s.cut && !/\.svg$/.test(s.f), b = one1 ? await store.file(note.id, s.f) : await shot(sel.p, sel.items, sel.b), f = new File([b], `${note.title}.${one1 ? s.f.split(".").pop() : "png"}`, { type: b.type || "image/png" });
    try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else give(f, f.name); } catch (e) { if (e?.name !== "AbortError") oops(e); }
  };
  const moreSel = (b) => {
    const pic = sel.items.length === 1 && sel.items[0].t === "i", ink2 = sel.items.some((s) => s.t === "s"), tile = (n, word, fn) => h("button", { type: "button", onclick: () => { shut(); fn(); } }, icon(n), h("span", {}, word));
    const many2 = sel.items.length > 1, lineUp = (f) => { const p = sel.p, was = sel.items.filter((s) => s.t !== "c"), bx = was.map((s) => Ink.box(s)), all = sel.o, to = f(bx, all), n = was.map((s, i) => Ink.moved(s, (x, y) => [x + to[i][0], y + to[i][1]])); change(p, n, was); pickItems(p, n); }, spread = (k) => (bx) => { const o = bx.map((q, i) => [q, i]).sort((m, n) => m[0][k] - n[0][k]), len = o.reduce((m, [q]) => m + q[k + 2] - q[k], 0), a = o[0][0][k], e = Math.max(...bx.map((q) => q[k + 2])), gap = (e - a - len) / Math.max(1, o.length - 1), out = []; let at3 = a; for (const [q, i] of o) { out[i] = k ? [0, at3 - q[k]] : [at3 - q[k], 0]; at3 += q[k + 2] - q[k] + gap; } return out; };
    const LINES = [["al", T("靠左", "Left"), (l, o) => l.map((q) => [o[0] - q[0], 0])], ["ac", T("水平置中", "Centre"), (l, o) => l.map((q) => [(o[0] + o[2] - q[0] - q[2]) / 2, 0])], ["ar", T("靠右", "Right"), (l, o) => l.map((q) => [o[2] - q[2], 0])], ["at", T("靠上", "Top"), (l, o) => l.map((q) => [0, o[1] - q[1]])], ["am", T("垂直置中", "Middle"), (l, o) => l.map((q) => [0, (o[1] + o[3] - q[1] - q[3]) / 2])], ["ab", T("靠下", "Bottom"), (l, o) => l.map((q) => [0, o[3] - q[3]])], ["ah", T("水平等距", "Spread across"), spread(0)], ["av", T("垂直等距", "Spread down"), spread(1)]];
    menu(b, many2 && sel.items.every((s) => s.t !== "s") && h("div", { class: "aligns" }, LINES.map(([n, w, f]) => btn(n, w, () => { shut(); lineUp(f); }))), h("div", { class: "tiles" }, tile("cut", T("剪下", "Cut"), () => copySel(true)), tile("upward", T("置頂", "To front"), () => order2(true)), tile("downward", T("置底", "To back"), () => order2(false))), h("hr"),
      row("copy", T("複製", "Copy"), () => copySel()), row("twin", T("製作副本", "Duplicate"), twinSel), clip && row("clip", T("貼上", "Paste"), () => paste()),
      row("lock", T("鎖定位置", "Lock in place"), () => { const s = sel; drop(); change(s.p, s.items.map((x) => anew(x, { lock: 1 })), s.items); say(T("已鎖定。用圈選工具點一下即可解鎖", "Locked. Tap it with the circling tool to unlock")); }), h("hr"),
      pic && row("crop", T("裁切", "Crop"), () => cropSel().catch(oops)), pic && canLarger && !/\.svg$/.test(sel.items[0].f) && row("spark", T("AI 放大", "AI upscaling"), () => largerSel().catch(oops)),
      sel.turns && row("turn", T("向右轉 90°", "Turn right 90°"), () => { const p = sel.p, was = sel.items, o = sel.o, n = was.map((s) => turnedBy(s, Math.PI / 2, (o[0] + o[2]) / 2, (o[1] + o[3]) / 2)); change(p, n, was); pickItems(p, n); }),
      sel.items.some((s) => s.t !== "i" && s.t !== "f") && row("bits", T("建立素材", "Keep as an element"), keepBit),
      ink2 && row("tidy", T("整理字跡", "Tidy the writing"), () => { const t = Ink.tidy(sel.items, sel.p); if (!t) return; const p = sel.p, rest2 = sel.items.filter((s) => !t.drop.includes(s)); tryOut(p, t.add, t.drop, () => pickItems(p, [...t.add, ...rest2])); }),
      sel.items.some((s) => s.rec) && row("play", T("播放當時的錄音", "Play what was said"), () => { const s = sel.items.filter((q) => q.rec).sort((a, c) => a.at - c.at)[0]; drop(); Player.open(s.rec, Math.max(0, s.at - 1500)); }),
      row("spark", T("AI", "AI"), () => { if (!ai.is("link")) return ai.panel(b); menu(b, ASKS.filter((x2) => x2[0] !== "text").map(([n, w, t]) => row(n, w, () => askAi(t)))); }), h("hr"),
      row("share", T("分享", "Share"), () => shareSel().catch(oops)));
  };
  const chip = (word, q, fn) => { const r = pageRect(note.pages.indexOf(q.p.id)), e = h("button", { type: "button", class: "pastehere" }, word); $(".pastehere")?.remove(); e.style.left = Ink.clamp((r.x + q.x) * z - sx, 50, W - 50) + "px"; e.style.top = Ink.clamp((r.y + q.y) * z - sy - 34, 30, H - 30) + "px"; e.onclick = () => { e.remove(); fn(); }; stage.append(e); };

  const bar = () => {
    $(".choice")?.remove();
    if (!sel || sel.lift || (sel.shape && tool() !== "lasso")) return;
    const i = note.pages.indexOf(sel.p.id), r = pageRect(i), x = (r.x + (sel.b[0] + sel.b[2]) / 2) * z - sx, y = (r.y + sel.b[1]) * z - sy, low = (r.y + sel.b[3]) * z - sy;
    const again = (f) => { const p = sel.p, was = sel.items, n = was.map((s) => anew(s, f(s))); change(p, n, was); pickItems(p, n); };
    const pic = sel.items.length === 1 && sel.items[0].t === "i", ink2 = sel.items.some((s) => s.t === "s"), line = () => h("span", { class: "sep" });
    const b = h("div", { class: "choice", role: "toolbar", "aria-label": T("選取的內容", "What is chosen") },
      sel.items.length === 1 && sel.items[0].pk && figures ? [btn("pen", T("編輯", "Edit"), () => figureIn(null, 0, sel.items[0]).catch(oops)), line()] : sel.items.length === 1 && sel.items[0].tex ? [btn("sigma", T("編輯公式", "Edit the formula"), () => formulaIn(sel.items[0]).catch(oops)), line()] : pic && [btn("crop", T("裁切", "Crop"), () => cropSel().catch(oops)), line()],
      ai.is("text") && ink2 && btn("text", T("轉文字", "To text"), () => toText(sel.items)),
      sel.items.some((s) => s.t !== "i" && s.t !== "f") && [btn("picker", T("顏色", "Colour"), (e) => menu(e.currentTarget, h("div", { class: "dots" }, COLORS.map((c) => colorBtn(c, false, () => { shut(); if (sel) again(() => ({ c })); })))), { class: "on-pop" }), line()],
      btn("cut", T("剪下", "Cut"), () => copySel(true)), btn("twin", T("製作副本", "Duplicate"), () => twinSel()),
      btn("bin", T("刪除", "Delete"), () => { const s = sel; sel = null; b.remove(); change(s.p, [], s.items); }, { class: "warn" }),
      btn("close3", T("更多", "More"), (e) => moreSel(e.currentTarget), { class: "on-pop" }));
    stage.append(b);
    b.style.left = Ink.clamp(x - b.offsetWidth / 2, 6, Math.max(6, W - b.offsetWidth - 6)) + "px";
    b.style.top = (y - 60 > 6 ? y - 60 : low + 104 < H ? low + 54 : 8) + "px";
  };

  // ───────────────────────── AI & OCR ─────────────────────────
  // On a phone and in the PC program the reader and LaTeX are add-ons; inside AlphaZet they come from the program.
  const packs = window.BookApp?.keep ? Packs({ T, h, icon, btn, say, store: Shelf(BookApp).raw, pick, sure, inside: BookApp.pc ? { latex: "tex/" } : {} }) : null;
  const packReader = async () => { const b = await packs.base("reader"); if (!b) return false; Reader.base = b; Reader.ko = (await packs.base("reader-ko")) || ""; upscaler.base = b; return true; };
  const ai = Assist({ T, h, btn, icon, menu, shut, mem, PC, pen, keepPen, ready: () => readerReady() });
  const hasReader = async (v) => packs ? packReader() : Reader.loaded || !!(await caches?.match("kit/ocr.onnx").catch(() => null)) || Reader.NEEDS.every((id) => v?.have?.includes(id));
  const readerReady = async () => {
    if (packs) return (await packReader()) || ((await packs.need("reader")) && packReader());
    const v = await Store.kit.state().catch(() => null); if (await hasReader(v)) return true;
    if (!v) { const r = await fetch("kit/ocr.yml", { method: "HEAD" }).catch(() => null); if (r?.ok) return true; say(T("第一次使用轉文字時，請先連線到電腦以取得辨識模型", "To convert to text for the first time, connect to the PC to get the recognition model"), true); return false; }
    const all = (await Store.kit.list().catch(() => null))?.files || [], bytes = all.filter((f) => Reader.NEEDS.includes(f.id)).reduce((a, f) => a + f.bytes, 0);
    return new Promise((ok) => {
      const d = h("div", { class: "veil" }), goBtn = h("button", { type: "button", class: "main", onclick: async () => { goBtn.disabled = true; goBtn.textContent = T("下載中", "Downloading"); const t = setInterval(async () => { const q = await Store.kit.state().catch(() => null); if (q?.busy) goBtn.textContent = `${Math.round((q.done * 100) / q.bytes)}%`; }, 700); try { await Store.kit.get(Reader.NEEDS); d.remove(); ok(true); } catch (e) { d.remove(); oops(e); ok(false); } clearInterval(t); } }, T("下載", "Download"));
      d.append(h("div", { class: "card", role: "dialog" }, h("b", {}, T("手寫辨識模型", "Reader for handwriting")), h("span", {}, T(`支援中文、日文、韓文與英文。下載一次，${Math.round(bytes / 1e6)} MB。`, `CJK and English. One download, ${Math.round(bytes / 1e6)} MB.`)), h("div", { class: "end" }, h("button", { type: "button", onclick: () => { d.remove(); ok(false); } }, T("取消", "Cancel")), goBtn)));
      document.body.append(d);
    });
  };
  const toText = async (items, p, short) => {
    const print2 = p ? await Paper.words(p, store, note).catch(() => "") : "", ink = items.some((s) => s.t === "s" && s.k !== "marker" && s.k !== "tape");
    if (ink && !(await readerReady())) return;
    const area = h("textarea", { class: "words", spellcheck: "false", "aria-label": T("辨識結果", "What was read") }), info = h("small", { role: "status" }, T("辨識中", "Reading")), seg = h("div", { class: "papers" }), end = h("div", { class: "end" });
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }, h("div", { class: "card read", role: "dialog", "aria-label": T("轉文字", "To text") }, h("div", { class: "top" }, h("b", {}, T("轉文字", "To text")), btn("close", T("關閉", "Close"), () => d.remove())), seg, area, info, end));
    document.body.append(d);
    let l; try { l = !ink ? [] : await Reader.lines(items, (k) => { info.textContent = T(`辨識中 ${Math.round(k * 100)}%`, `Reading ${Math.round(k * 100)}%`); }); } catch (e) { d.remove(); return oops(e); }
    const typed2 = items.filter((s) => s.t === "x" && s.text).map((s) => ({ text: s.text, p: 1, box: [s.x, s.y] })), all = [...l, ...typed2].sort((a, b) => a.box[1] - b.box[1]), text = [print2, all.map((x) => x.text).join("\n")].filter(Boolean).join("\n\n"), weak = l.filter((x) => x.p < 0.85).length;
    let mode = short ? 1 : 0; const keep2 = [text, ""];
    const show = () => { if (mode && !keep2[1]) keep2[1] = Reader.gist(keep2[0]).map((x) => `• ${x}`).join("\n"); area.value = keep2[mode]; fill1(seg, [T("全文", "All of it"), T("重點", "Main points")].map((w, i) => h("button", { type: "button", class: mode === i ? "on" : "", "aria-pressed": String(mode === i), onclick: () => { keep2[mode] = area.value; if (i) keep2[1] = ""; mode = i; show(); } }, w))); seg.hidden = !ai.is("gist"); info.textContent = !text ? T("沒有可辨識的文字", "Nothing could be read") : mode ? T("由原文摘出的句子，未改寫", "Sentences taken from the text, not rewritten") : weak ? T(`${weak} 行不確定，請核對`, `${weak} lines are uncertain; please check`) : T("請核對後使用，原本的筆跡會保留", "Check it before use. The handwriting stays."); };
    fill1(end, h("button", { type: "button", onclick: () => navigator.clipboard.writeText(area.value).then(() => say(T("已複製", "Copied")), oops) }, T("複製", "Copy")), h("button", { type: "button", class: "main", onclick: async () => { const t = area.value.trim(); d.remove(); if (t) await answer({ do: "write", title: mode ? T("重點", "Main points") : "", text: t }); } }, T("放到新的一頁", "Put on a new page")));
    show();
  };
  const ASKS = [["spark", T("解題或解方程式", "Solve it"), T("請解這張圖片中的題目或方程式，列出每一步，並檢查答案。", "Solve the problem or equation in this picture. Show every step and check the answer.")], ["search", T("搜尋相關資料", "Look it up"), T("請搜尋這張圖片中內容的相關資料，附上來源。", "Look up what this picture is about and name the sources.")], ["file", T("說明內容", "Explain it"), T("請說明這張圖片中的筆記內容，並指出可能的錯誤。", "Explain the notes in this picture and point out possible mistakes.")], ["text", T("轉成文字", "Turn it into text"), T("請把這張圖片中的手寫內容逐字轉成文字，數學式以 LaTeX 表示，看不清楚的地方請標示。", "Write out the handwriting in this picture word for word, formulas in LaTeX, and mark what cannot be read.")]];
  const shot = (p, items, b) => { const m = 16, k = Math.min(3, 2400 / Math.max(b[2] - b[0], b[3] - b[1])), c = document.createElement("canvas"); c.width = (b[2] - b[0] + 2 * m) * k; c.height = (b[3] - b[1] + 2 * m) * k; const q = c.getContext("2d"); q.fillStyle = "#fff"; q.fillRect(0, 0, c.width, c.height); q.setTransform(k, 0, 0, k, (m - b[0]) * k, (m - b[1]) * k); const o = backs.get(p.id)?.m; if (o) q.drawImage(o, 0, 0, ...p.size); items.forEach((s) => one(q, s)); return new Promise((ok) => c.toBlob(ok, "image/png")); };
  const askAi = async (text) => {
    try {
      const b = await shot(sel.p, sel.items, sel.b), o = await ai.outgoing(b, text); if (!o) return;
      if (o.how === "chat") { const f = Ink.id() + ".png"; await store.putFile(note.id, f, b); await az.call("chat.attach", { paths: [await store.where(note.id, f)], text: o.text }); say(T("已放入右側的訊息框，確認後送出。", "It is in the message box at the right. Check it and send.")); return; }
      if (o.how === "open") { const w = window.open("", "_blank"); await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); if (w) w.location = ai.linked()[2]; say(T(`圖片已複製，請在 ${ai.linked()[1]} 貼上`, `The picture is copied. Paste it in ${ai.linked()[1]}`)); return; }
      const f = new File([b], `${note.title}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], text: o.text });
      else say(T("這個瀏覽器無法分享圖片。", "This browser cannot share pictures."), true);
    } catch (e) { if (e?.name !== "AbortError") oops(e); }
  };

  // ───────────────────────── typed text ─────────────────────────
  let typing = null;
  const textDef = { ...TextBox.defaults };
  let textPin = false;

  const pourer = window.BookApp?.keep ? PageText({ T, h, oops, store, stage, words: { parts: () => words.parts(), api: (id) => words.api(id) }, note: () => note, isBoard: () => isBoard(), redraw: () => draw(), touch: (p) => touch(p), typed: () => status(T("儲存中", "Saving")), view: () => ({ z, sx, sy }), rectOf: (p) => { const i = note ? note.pages.indexOf(p.id) : -1; return i < 0 ? null : pageRect(i); }, scroll: (d) => { if (isBoard()) return; sy += d; limit(); draw(); paperText?.place(); }, indexOf: (p) => note.pages.indexOf(p.id), show: (p) => { const i = note.pages.indexOf(p.id); if (i >= 0 && i !== nowPage()) go(i, true); },
    pageAt: (i) => { if (i >= note.pages.length) addPage(note.pages.length, pages.get(note.pages.at(-1))); return pages.get(note.pages[i]); }, change: (p, add, out, quiet, n) => { if (n && n !== note) return; change(p, add, out, quiet); if (quiet) { touch(p); draw(); } }, ready: async (n, f) => { const b = await store.file(n.id, f); if (b) pics.set(f, await bitmap(f, b)); } }) : null, paperText = pourer;
  const canPaperType = () => !!paperText && plan.has("paperTyping");
  const pcPaper = () => !!window.BookApp?.pc && canPaperType();
  const syncPacks = async () => {
    if (!packs) return;
    let changed = false;
    const saved = safeJson(mem.npPacks, []);
    for (const [pk, id] of [["reader", "handwriting"], ["latex", "latex"], ["typing", "typing"], ["office", "office"], ["transcripts", "transcripts"], ["subject-math", "subject-math"], ["subject-physics", "subject-physics"], ["subject-chemistry", "subject-chemistry"], ["subject-music", "subject-music"], ["subject-language", "subject-language"]]) {
      const ok = await packs.has(pk).catch(() => false);
      if (ok && !installedPacks.has(id)) { installedPacks.add(id); changed = true; }
      else if (!ok && installedPacks.has(id) && !saved.includes(id)) { installedPacks.delete(id); changed = true; }
    }
    if (changed) { syncPlan(); if (note) tools(); }
  };
  syncPacks();
  const paperHost = paperText && { figure: async (id, i) => { const m = await figures.make(id, i); if (m) await paperHost.put(m); }, mind: async () => { const m = await extras.mind(null); if (m) await paperHost.put(m); }, put: async (m) => { const l = paperText.live; if (!l) return putFigure(m); const f = Ink.id() + ".png"; await store.putFile(l.n.id, f, m.blob); if (paperText.live === l) l.page.insert([{ t: "img", f, w: Math.min(l.w, Math.round(m.w)), alt: m.word || "", pk: m.pk }]); } };
  const textAt = (q, more, client) => {
    if (canPaperType() && !more) return void paperText.press(q, client).catch(oops);
    if (typing) placeText(true);
    const old = Object.values(q.p.items).find((s) => s.t === "x" && q.x > s.x - 4 && q.x < s.x + s.w + 4 && q.y > s.y - 4 && q.y < s.y + s.h + 4);
    const baseC = textDef.c || (Ink.dark(q.p) && pen.c === "#1d2530" ? night : pen.c);
    const tx = q.p.board ? q.x : Math.min(q.x, Math.max(8, q.p.size[0] - 120)), tw = q.p.board ? 360 : Math.max(80, Math.min(420, q.p.size[0] - tx - 20));
    const s = old
      ? { ...old, box: old.box ? { ...old.box } : null, _l: null }
      : { ...TextBox.styleOf(textDef), t: "x", id: Ink.id(), x: tx, y: q.y - 11, w: tw, h: 30, text: "", c: baseC, at: Date.now(), ...more };
    if (old) { delete q.p.items[old.id]; q.p._v = (q.p._v || 0) + 1; draw(); }
    const e = h("textarea", { class: "type", spellcheck: "false" }); e.value = s.text;
    const grow = () => {
      if (s.list === "num") {
        s.text = e.value;
        Object.assign(e.style, TextBox.css(s, z));
      }
      e.style.height = "0";
      e.style.height = e.scrollHeight + "px";
    };
    typing = { e, s, old, p: q.p, grow, z: 0 }; stage.append(e); placeText();
    e.oninput = grow; grow(); setTimeout(() => e.focus(), 0);
  };
  const placeText = (end) => {
    if (paperText?.on) { if (end) paperText.end(); else paperText.place(); }
    if (sel) bar();
    if (!typing) return;
    const { e, s, p, old } = typing;
    if (end) {
      typing = null;
      const text = e.value.replace(/\s+$/, "");
      e.remove();
      if (old) p.items[old.id] = old;
      const styled = !!(old && (s.c !== old.c || JSON.stringify(TextBox.styleOf(s)) !== JSON.stringify(TextBox.styleOf(old))));
      const hasBox = !!(s.bg || (s.box && (s.box.fill || s.box.line)));
      if (text !== (old?.text || "") || styled || (hasBox && !old)) {
        change(p, text || hasBox ? [{ ...s, id: Ink.id(), text, _b: null, _l: null }] : [], old ? [old] : []);
      } else { p._v = (p._v || 0) + 1; draw(); }
      return;
    }
    const pi = note ? note.pages.indexOf(p.id) : -1;
    if (pi < 0) return;
    const r = pageRect(pi);
    Object.assign(e.style, TextBox.css(s, z), {
      left: (r.x + s.x) * z - sx + "px",
      top: (r.y + s.y) * z - sy + "px",
      width: s.w * z + "px"
    });
    if (typing.z !== z) {
      typing.z = z;
      e.style.height = "0";
      e.style.height = e.scrollHeight + "px";
    }
  };
  const textControls = () => TextBox.bar({
    T, h, btn, menu, icon, colours: COLORS,
    palette: (at2, now, pick2) => menu(at2, h("b", { class: "cap2" }, T("顏色", "Colours")), h("div", { class: "dots" }, COLORS.map((c) => colorBtn(c, c === now, () => { pick2(c); shut(); tools(); })))),
    get: () => { const s = typing ? typing.s : textDef; return { ...TextBox.styleOf(s), c: s.c || pen.c, pin: textPin }; },
    set: (patch) => {
      const { pin, ...style2 } = patch;
      if (pin != null) { textPin = !!pin; if (textPin && typing) Object.assign(textDef, TextBox.styleOf(typing.s)); }
      if (typing) {
        Object.assign(typing.s, style2); typing.s._l = null; placeText(); typing.grow();
        if (textPin) Object.assign(textDef, TextBox.styleOf(typing.s));
      } else Object.assign(textDef, style2);
    },
  });

  // ───────────────────────── recordings ─────────────────────────
  const rec = Recorder(store, () => note, (w, x) => { if (w === "error") return oops(x); if ((w === "stop" || w === "cut" || !rec.on) && along) along.end().catch(oops); if (w === "cut") say(T("系統中斷了錄音，已保留錄到的部分", "The system interrupted the recording. What was recorded is kept."), true); touch(); recBar(); });
  const Player = (() => {
    const a = new Audio(); let e = null, r = null, f = 0, u0 = "", seq = 0;
    const tick = () => { cancelAnimationFrame(f); f = 0; if (!e) return; const t = a.currentTime * 1000; $("input", e).value = t; $("time", e).textContent = `${clock(t)} / ${clock(r.ms)}`; if (!a.paused) f = requestAnimationFrame(tick); };
    const shutIt = () => { seq++; a.pause(); cancelAnimationFrame(f); f = 0; a.onplay = a.onpause = null; a.removeAttribute("src"); a.load(); if (u0.startsWith("blob:")) URL.revokeObjectURL(u0); u0 = ""; e?.remove(); e = null; };
    const open = async (id, from2 = 0) => {
      const n0 = note, rec0 = n0?.recs.find((x) => x.id === id); if (!rec0) return;
      const my = ++seq;
      const u = await store.url(n0.id, rec0.file);
      if (!u) { if (note === n0 && my === seq) say(T("這台裝置沒有這段錄音", "This recording is not on this device"), true); return; }
      if (note !== n0 || my !== seq || !$(".sheet")) { if (u.startsWith("blob:")) URL.revokeObjectURL(u); return; }
      shutIt(); r = rec0; u0 = u; a.playbackRate = 1; a.src = u;
      const b = btn("pause", T("播放或暫停", "Play or pause"), () => (a.paused ? a.play() : a.pause()));
      a.onplay = () => { b.replaceChildren(icon("pause")); tick(); };
      a.onpause = () => b.replaceChildren(icon("play"));
      e = h("div", { class: "player" }, b, h("span", { class: "nm" }, r.name), h("input", { type: "range", min: 0, max: r.ms, step: 100, value: from2, "aria-label": T("時間", "Time"), oninput: (v) => { a.currentTime = v.target.value / 1000; tick(); } }), h("time", {}), h("select", { "aria-label": T("速度", "Speed"), onchange: (v) => { a.playbackRate = +v.target.value; } }, [1, 1.25, 1.5, 2, 0.75].map((v) => h("option", { value: v }, v + "×"))), btn("close", T("關閉", "Close"), shutIt));
      $(".sheet").append(e); a.currentTime = from2 / 1000; a.play().catch(oops);
    };
    return { open, shut: shutIt };
  })();
  let beat = 0;
  const recBar = () => {
    clearInterval(beat); beat = 0;
    const b = $("#rec"); if (!b) return;
    b.classList.toggle("live", !!rec.on); $(".recbar")?.remove();
    if (!rec.on) return;
    const t = h("time", {}, clock(rec.now()));
    $(".sheet").append(h("div", { class: "recbar" }, h("i"), t, btn(rec.paused ? "play" : "pause", rec.paused ? T("繼續錄音", "Continue") : T("暫停錄音", "Pause"), rec.pause), hearing?.live && btn("text", T("即時逐字稿", "Live transcript"), () => (along ? (along.box.hidden = false) : alongOn().catch(oops))), btn("stop", T("結束錄音", "Stop"), () => rec.stop())));
    beat = setInterval(() => { t.textContent = clock(rec.now()); }, 500);
  };
  const down1 = async (r) => { const b = await store.file(note.id, r.file); if (!b) return say(T("這台裝置沒有這段錄音", "This recording is not on this device"), true); if (PC) return az.call("files.save_as", { path: await store.where(note.id, r.file), name: `${note.title} ${r.name.replace(/:/g, "-")}` }).catch(oops); const a = h("a", { href: URL.createObjectURL(b), download: `${note.title} ${r.name.replace(/:/g, "-")}.${r.file.split(".").pop()}` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const recMenu = (e) => {
    const b = e.currentTarget;
    if (rec.on) return rec.stop();
    if (!note.recs.length && !hearing) return rec.start().catch(noMic);
    menu(b, row("mic", T("開始錄音", "Record"), () => rec.start().catch(noMic)), hearing && row("file", T("加入音檔或影片", "Add a sound or a film"), () => soundIn().catch(oops)), note.recs.length > 0 && h("hr"), note.recs.map((r) => h("div", { class: "rec" }, h("button", { type: "button", class: "row", onclick: () => { shut(); Player.open(r.id); } }, icon("play"), h("span", {}, r.name, h("small", {}, clock(r.ms)))), hearing && btn("text", T("逐字稿與重點", "Transcript and main points"), () => { shut(); const n0 = note; flush().then(() => hearing.open(n0, r)).catch(oops); }), btn("save", T("下載錄音", "Download the recording"), () => { shut(); down1(r); }), btn("bin", T("刪除錄音", "Delete the recording"), () => { shut(); sure(T(`刪除錄音「${r.name}」？筆跡會保留。`, `Delete the recording “${r.name}”? The writing stays.`), T("刪除", "Delete"), async () => { note.recs = note.recs.filter((x) => x !== r); note.goneRecs = [...(note.goneRecs || []), r.id]; touch(); }); }))));
  };
  const noMic = (e) => say(e?.name === "NotAllowedError" ? T("沒有麥克風權限，請在系統設定允許。", "No permission for the microphone. Allow it in system settings.") : e?.name === "NotFoundError" ? T("找不到麥克風。", "No microphone was found.") : e?.message || String(e), true);

  // ───────────────────────── in-note search ─────────────────────────
  const toggleNoteSearch = (query) => {
    const existing = $("#in-search");
    if (existing) {
      if (typeof query === "string") {
        const inp = $("input", existing);
        if (inp) { inp.value = query; inp.dispatchEvent(new Event("input")); inp.focus(); }
        return;
      }
      existing.remove(); return;
    }
    const input = h("input", { type: "search", placeholder: T("搜尋此筆記文字或書籤…", "Search text or bookmarks in this note…"), "aria-label": T("筆記內搜尋", "Search in note") });
    const count = h("small", {});
    let matches = [], idx = 0;
    let turn1 = 0;
    const runSearch = async () => {
      const q = input.value.trim().toLowerCase(), mine = ++turn1, n = note;
      matches = []; idx = 0;
      if (q && note) {
        const found = [];
        for (const [pi, pid] of [...n.pages].entries()) {
          if (mine !== turn1 || note !== n || !barEl.isConnected) return;
          const p = pages.get(pid) || (await store.page(n.id, pid).catch(() => null)), bm = String(n.marks?.[pid] || "");
          const txt = p ? Object.values(p.items).map((s) => (s.t === "x" ? s.text : s.t === "h" ? [s.quote, s.note].filter(Boolean).join(" ") : s.word) || "").join(" ") + " " + (p.bg ? await Paper.words(p, store, n).catch(() => "") : "") : "";
          if (mine !== turn1 || note !== n || !barEl.isConnected) return;
          if ((bm + " " + txt).toLowerCase().includes(q)) found.push(pi);
        }
        matches = found;
      }
      if (mine !== turn1 || note !== n || !barEl.isConnected) return;
      count.textContent = q ? (matches.length ? `${idx + 1} / ${matches.length}` : T("無結果", "No results")) : "";
      if (matches.length) go(matches[0]);
    };
    input.addEventListener("input", runSearch);
    const step = (d) => { if (!matches.length) return; idx = (idx + d + matches.length) % matches.length; count.textContent = `${idx + 1} / ${matches.length}`; go(matches[idx]); };
    const barEl = h("div", { id: "in-search", class: "in-search", role: "search" },
      icon("search"), input, count,
      btn("up", T("上一個", "Previous"), () => step(-1)),
      btn("down", T("下一個", "Next"), () => step(1)),
      btn("close", T("關閉搜尋", "Close search"), () => barEl.remove()));
    $(".sheet")?.append(barEl);
    if (typeof query === "string" && query) { input.value = query; runSearch(); }
    input.focus();
  };

  // ───────────────────────── pages at the side ─────────────────────────
  let many = null, onlyMarks = false;
  const thumbs = h("div", { class: "thumbs" }), tq = new Set();
  const thumb = (p) => { tq.add(p.id); clearTimeout(thumb.t); thumb.t = setTimeout(() => { for (const id of tq) { const e = thumbs.querySelector(`[data-p="${id}"] canvas`), q = pages.get(id); if (e && q && e.width) mini(e, q); } tq.clear(); }, 600); };
  const mini = (e, p) => {
    const w = 132, s = (w * D) / p.size[0];
    e.width = w * D; e.height = p.size[1] * s;
    const c = e.getContext("2d"); c.setTransform(s, 0, 0, s, 0, 0);
    Ink.paper(c, p);
    const b = backs.get(p.id)?.m;
    if (b) c.drawImage(b, 0, 0, ...p.size);
    else if (p.bg && note) {
      const of = note.id;
      Paper.render(p, s, store, note).then((m) => {
        if (!m) return;
        if (!e.isConnected || !e.width || (note && note.id !== of)) { let_go(m); return; }
        c.drawImage(m, 0, 0, ...p.size); let_go(m);
        Ink.order(p).forEach((x) => one(c, x));
      }).catch(() => {});
    }
    Ink.order(p).forEach((x) => one(c, x));
  };
  const look = new IntersectionObserver((l) => {
    for (const x of l) {
      const cv = $("canvas", x.target);
      if (!cv) continue;
      if (x.isIntersecting) { const p = pages.get(x.target.dataset.p); if (p && !cv.width) mini(cv, p); }
      else if (cv.width) cv.width = cv.height = 0;
    }
  }, { root: thumbs, rootMargin: "300px" });
  const side = () => {
    look.disconnect();
    for (const cv of thumbs.querySelectorAll("canvas")) cv.width = cv.height = 0;
    const n = nowPage();
    fill1(thumbs,
      h("div", { class: "head" },
        h("div", { class: "papers" }, [[false, T("頁面", "Pages")], [true, T("書籤", "Bookmarks")]].map(([k, w]) => h("button", { type: "button", class: onlyMarks === k ? "on" : "", onclick: () => { onlyMarks = k; side(); } }, w))),
        many ? h("button", { type: "button", onclick: () => { many = null; side(); } }, T("完成", "Done")) : h("button", { type: "button", onclick: () => { many = new Set(); side(); } }, T("選取", "Select"))),
      many ? h("div", { class: "acts" }, btn("copy", T("複製到其他筆記", "Copy to another note"), copyTo), btn("bin", T("刪除選取的頁", "Delete the chosen pages"), () => many.size && delPages([...many]))) : null,
      h("div", { class: "list" }, note.pages.map((id, i) => {
        if (onlyMarks && note.marks[id] == null) return null;
        const p = pages.get(id), e = h("div", { class: "thumb" + (i === n ? " on" : "") + (many?.has(id) ? " pick" : ""), "data-p": id, tabindex: 0, role: "button", "aria-label": T(`第 ${i + 1} 頁`, `Page ${i + 1}`), onclick: () => { if (many) { many.has(id) ? many.delete(id) : many.add(id); e.classList.toggle("pick"); } else jump(i); } },
          h("canvas", { width: 0, height: 0, style: `aspect-ratio:${p.size[0]}/${p.size[1]}` }), many && h("i", { class: "tick" }, icon("check")),
          !many && h("button", { type: "button", class: "flag" + (note.marks[id] != null ? " on" : ""), title: T("書籤", "Bookmark"), "aria-label": T("書籤", "Bookmark"), onclick: (ev) => { ev.stopPropagation(); mark(id); } }, icon("mark")),
          h("span", {}, String(i + 1), note.marks[id] ? " · " + note.marks[id] : ""),
          !many && btn("more", T("頁面選單", "Page menu"), (ev) => { ev.stopPropagation(); pageMenu(ev.currentTarget, i); }));
        carry(e, i); look.observe(e); return e;
      }), h("button", { type: "button", class: "addp", onclick: () => addPage(note.pages.length) }, icon("plus"), T("新增頁面", "Add a page"))));
  };
  const carry = (e, i) => {
    let s = null, t = 0;
    e.addEventListener("pointerdown", (v) => { if (many || onlyMarks || s || v.target.closest(".b,.flag")) return; clearTimeout(t); const y = v.clientY; const go1 = () => { s = { y, to: i, id: v.pointerId }; e.classList.add("held"); try { e.setPointerCapture(v.pointerId); } catch {} }; if (v.pointerType === "touch") t = setTimeout(go1, 350); else s = { y, wait: true, to: i, id: v.pointerId }; });
    e.addEventListener("pointermove", (v) => { if (!s) { clearTimeout(t); return; } if (v.pointerId !== s.id) return; if (s.wait) { if (Math.abs(v.clientY - s.y) < 8) return; s.wait = false; e.classList.add("held"); try { e.setPointerCapture(s.id); } catch {} } e.style.transform = `translateY(${v.clientY - s.y}px) rotate(-2.5deg) scale(1.06)`; const l = [...thumbs.querySelectorAll(".thumb")]; s.to = l.filter((q) => q !== e && q.getBoundingClientRect().top + q.offsetHeight / 2 < v.clientY).length; });
    const end = (v) => { clearTimeout(t); if (!s || v.pointerId !== s.id) return; const c = s; s = null; e.classList.remove("held"); e.style.transform = ""; if (v.type === "pointerup" && !c.wait && c.to !== i) { e.addEventListener("click", (q) => q.stopImmediatePropagation(), { once: true, capture: true }); const [id] = note.pages.splice(i, 1); note.pages.splice(c.to, 0, id); layout(); touch(); side(); go(c.to, true); const f = !still2() && onView(c.to); if (f) book.insert({ page: f, under: null, desk: deskOf() }); } };
    e.addEventListener("pointerup", end); e.addEventListener("pointercancel", end);
  };
  const mark = (id, name) => { if (name != null) note.marks[id] = name; else if (note.marks[id] != null) delete note.marks[id]; else note.marks[id] = ""; touch(); side(); draw.n = -1; draw(); };
  const putPages = (l, i) => { for (const [n, p] of l.entries()) { pages.set(p.id, p); note.pages.splice(i + n, 0, p.id); touch(p); } layout(); side();
    const under = bookish() && i > 0 ? leaf(i - 1) : null;
    go(i, true);
    const f = !still2() && l.length === 1 && W && z ? onView(i) : null;
    if (f) book.insert({ page: f, under: layoutObj.mode === "vertical" ? null : under, desk: deskOf() });
  };
  // A page as it is seen now, or nothing when it is out of sight.
  const onView = (i) => {
    const p = pages.get(note.pages[i]), q = pageRect(i);
    if (!p) return null;
    const c = { x: q.x * z - sx, y: q.y * z - sy, w: q.w * z, h: q.h * z };
    return c.x < W && c.x + c.w > 0 && c.y < H && c.y + c.h > 0 ? { img: sheet(p).e, rect: c } : null;
  };
  const addPage = (i, like) => { const o = like || pages.get(note.pages[Math.min(i, note.pages.length) - 1] || note.pages[0]); putPages([Ink.page(o?.bg ? "blank" : o?.paper, o?.size && !o.bg ? o.size : Ink.A4, o?.tint || Ink.TINT.cream)], i); };

  const pagesOf = async (l, i) => {
    for (const f of l) try {
      if (/\.sdocx$/i.test(f.name)) {
        await importSdocxFiles([f], { targetFolderId: note.folderId || null, openSingle: false });
      } else if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
        const name = Ink.id() + ".pdf", z2 = await Paper.sizes(f); await store.putFile(note.id, name, f);
        putPages(z2.map((q, n) => ({ ...Ink.page("blank", q), bg: { f: name, n: n + 1 } })), i); i += z2.length;
      } else if (/^image\//.test(f.type)) {
        const m = await createImageBitmap(f), name = Ink.id() + "." + ({ "image/png": "png", "image/webp": "webp" }[f.type] || "jpg");
        await store.putFile(note.id, name, f);
        putPages([{ ...Ink.page("blank", [794, Math.round((794 * m.height) / m.width)], Ink.TINT.white), bg: { f: name } }], i++); m.close();
      } else if (/\.(xopp|noteplus|zip)$/i.test(f.name)) {
        await Paper.unpack(f, store, note.folder || ""); say(T(`「${f.name}」已匯入為另一份筆記`, `“${f.name}” is now a note of its own`));
      } else say(T(`無法匯入「${f.name}」`, `“${f.name}” cannot be brought in`), true);
    } catch (e) { oops(e); }
  };

  const twin = (id) => { const o = Ink.clean(pages.get(id)), p = { ...o, id: Ink.id(), gone: {}, items: {} }; for (const s of Object.values(o.items)) { const k = Ink.id(); p.items[k] = { ...s, id: k }; } putPages([p], note.pages.indexOf(id) + 1); };
  const turnPage = (id, q) => {
    if (typing) placeText(true);
    const p = pages.get(id), [w, k] = p.size, add2 = [], gone = Object.values(p.items); q = ((q % 4) + 4) % 4;
    for (const s of gone) {
      if (s.t === "s") { add2.push(Ink.moved(s, (x, y) => Align.turn([x, y], [w, k], q))); add2.at(-1).w = s.w; continue; }
      const c = Align.turn([s.x + s.w / 2, s.y + (s.h || 0) / 2], [w, k], q), n = { ...s, id: Ink.id() }, pic = s.t === "i" && q % 2;
      for (const e of ["_p", "_o", "_b"]) delete n[e];
      if (pic) [n.w, n.h] = [s.h, s.w];
      if (s.t === "i") n.r = ((s.r || 0) + q) % 4;
      n.x = c[0] - n.w / 2; n.y = c[1] - (n.h || 0) / 2; add2.push(n);
    }
    drop(); if (q % 2) p.size = [k, w]; p.turn = ((p.turn || 0) + q) % 4;
    past = past.filter((e) => (e.ops ? !e.ops.some((o) => o[0] === p) : e[0] !== p)); ahead = []; syncUndoButtons();
    change(p, add2, gone, true);
    const bk = backs.get(id); if (bk) { let_go(bk.m); backs.delete(id); }
    const cc = cache.get(id); if (cc) { cc.e.width = 0; cc.e.height = 0; cache.delete(id); }
    layout(); limit(); side(); draw();
  };
  const setPaper = (p, q) => { p.paper = q.paper; p.tint = q.tint; cache.delete(p.id); touch(p); draw(); thumb(p); };
  const delPages = (ids) => {
    const n0 = note;
    return sure(ids.length > 1 ? T(`刪除 ${ids.length} 頁？`, `Delete ${ids.length} pages?`) : T("刪除這一頁？", "Delete this page?"), T("刪除", "Delete"), async () => {
      if (!note || note !== n0) return;
      if (sel && ids.includes(sel.p.id)) drop();
      if (typing && ids.includes(typing.p.id)) { typing.e.remove(); typing = null; }
      const at2 = ids.length === 1 ? note.pages.indexOf(ids[0]) : -1, out = at2 >= 0 && at2 === nowPage() && !still2() ? onView(at2) : null;
      note.pages = note.pages.filter((p) => !ids.includes(p));
      note.gonePages = [...(note.gonePages || []), ...ids];
      for (const p of ids) {
        const pg = pages.get(p); if (pg) dirty.delete(pg);
        dirty.delete(p);
        const bk = backs.get(p); if (bk) { let_go(bk.m); backs.delete(p); }
        const cc = cache.get(p); if (cc) { if (cc.e !== out?.img) { cc.e.width = 0; cc.e.height = 0; } cache.delete(p); }
        pages.delete(p); delete note.marks[p];
      }
      past = []; ahead = []; syncUndoButtons(); many = null;
      if (!note.pages.length) addPage(0);
      layout();
      if (layoutObj.mode !== "vertical") layPage(Math.min(Math.max(at2, 0), note.pages.length - 1)); else limit();
      touch(); side(); draw(true);
      if (out) book.remove({ page: out, next: onView(Math.min(at2, note.pages.length - 1)), desk: deskOf() });
      await flush();
      for (const p of ids) await store.dropPage(n0.id, p).catch(oops);
    });
  };
  const dup = (i) => { const o = pages.get(note.pages[i]), p = { ...Ink.clean(o), id: Ink.id(), gone: {} }; p.items = Object.fromEntries(Object.values(p.items).map((s) => { const n = Ink.id(); return [n, { ...s, id: n }]; })); pages.set(p.id, p); note.pages.splice(i + 1, 0, p.id); layout(); touch(p); side(); go(i + 1); };
  const NAMES = { blank: T("空白", "Blank"), dots: T("點狀紙", "Dotted"), grid: T("方格紙", "Squared"), narrow: T("橫線窄", "Narrow lines"), lines: T("橫線寬", "Wide lines"), cornell: T("康乃爾", "Cornell"), todo: T("待辦清單", "To-do list"), week: T("週計畫", "Week plan"), keys: T("重點整理", "Key points"), music: T("五線譜", "Music") };
  // The older drawings of these four stay for notes that use them.
  const papersList = [...Ink.PAPERS.filter((k) => !["cornell", "todo", "week", "music"].includes(k)).map((k) => [k, NAMES[k]]), ...Papers.list.map((x) => ["p:" + x.id, T(...x.name)])];
  for (const [k, w] of papersList) NAMES[k] = w;
  const pageMenu = (b, i) => {
    const id = note.pages[i], p = pages.get(id);
    menu(b,
      row("plus", T("在後面新增頁面", "Add a page after it"), () => addPage(i + 1)),
      row("copy", T("複製此頁", "Duplicate"), () => dup(i)),
      row("mark", note.marks[id] != null ? T("移除書籤", "Remove the bookmark") : T("加入書籤", "Bookmark"), () => { if (note.marks[id] != null) { delete note.marks[id]; touch(); side(); } else ask(T("書籤名稱", "Name of the bookmark"), "", (t) => { note.marks[id] = t; touch(); side(); }); }),
      !p.bg && row("file", T("更換紙張", "Change the paper"), () => paperMenu(b, p)),
      row("bin", T("刪除此頁", "Delete this page"), () => delPages([id])));
  };
  const sheetOf = (o, w) => { const s = o.size || Ink.A4, c = h("canvas", { width: w * 2, height: Math.round((w * 2 * s[1]) / s[0]) }), g2 = c.getContext("2d"); g2.scale((w * 2) / s[0], (w * 2) / s[0]); Ink.paper(g2, { ...o, size: s }, 2.4); return c; };
  const paperMenu = (b, p) => menu(b, h("div", { class: "mini" }, papersList.map(([k, w]) => h("button", { type: "button", class: p.paper === k ? "on" : "", onclick: () => { p.paper = k; touch(p); shut(); draw(); thumb(p); } }, sheetOf({ paper: k, tint: p.tint, size: p.size }, 62), h("small", {}, w)))), h("div", { class: "dots" }, Object.values(Ink.TINT).map((c) => colorBtn(c, p.tint === c, () => { p.tint = c; touch(p); shut(); draw(); thumb(p); }))));
  const copyTo = async () => {
    if (!many?.size || !note) return;
    const n0 = note, ids = n0.pages.filter((p) => many.has(p)), snaps = ids.map((id) => pages.get(id)).filter(Boolean).map((o) => Ink.clean(o));
    const l = (await store.list()).filter((n) => n.id !== n0.id && !n.trash && !n.kind);
    if (note !== n0) return;
    const anchor = thumbs.querySelector(".acts .b");
    if (!anchor) return;
    menu(anchor, l.length ? l.slice(0, 12).map((n) => row("file", n.title, async () => {
      try {
        const m = await store.note(n.id);
        if (!m || m.trash || m.kind) return;
        const copied = new Set();
        for (const o of snaps) {
          const p = { ...o, id: Ink.id() };
          for (const f of [p.bg?.f, ...Object.values(p.items).map((s) => s.f)]) {
            if (!f || copied.has(f)) continue;
            copied.add(f);
            const b = await store.file(n0.id, f);
            if (b) await store.putFile(m.id, f, b);
          }
          await store.savePage(m.id, p); m.pages.push(p.id);
        }
        m.updated = Date.now(); await store.saveNote(m);
        if (note === n0) { many = null; side(); }
        say(T(`已複製到「${m.title}」`, `Copied to “${m.title}”`));
      } catch (e) { oops(e); }
    })) : h("p", {}, T("沒有其他筆記", "No other notes")));
  };

  // ───────────────────────── bringing things in & .sdocx ─────────────────────────
  const soundLabel = () => {
    const v = mem.npScratch || "";
    return v === "0.2" ? T("小", "Soft") : v === "0.5" ? T("中", "Medium") : v === "1" ? T("大", "Loud") : T("關閉", "Off");
  };

  const askDuplicateAction = (title) => new Promise((ok) => {
    const d = h("div", { class: "veil", onclick: (e) => { if (e.target === d) { d.remove(); ok("skip"); } } },
      h("div", { class: "card", role: "dialog" },
        h("b", {}, T(`「${title}」已匯入過`, `“${title}” was already imported`)),
        h("p", {}, T("要更新原本的筆記、另存一份新筆記，還是跳過？", "Update the existing note, save as a new note, or skip?")),
        h("div", { class: "end" },
          h("button", { type: "button", onclick: () => { d.remove(); ok("skip"); } }, T("跳過", "Skip")),
          h("button", { type: "button", onclick: () => { d.remove(); ok("new"); } }, T("另存新筆記", "Save as new")),
          h("button", { type: "button", class: "main", onclick: () => { d.remove(); ok("update"); } }, T("更新原筆記", "Update")))));
    document.body.append(d);
  });

  const showImportReport = (importedCount, problemGroups) => {
    if (!problemGroups.length) return;
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("div", { class: "card read", role: "dialog", "aria-label": T("匯入回報", "Import report") },
        h("div", { class: "top" }, h("b", {}, T("匯入項目回報", "Import Report")), btn("close", T("關閉", "Close"), () => d.remove())),
        h("p", {}, T(`已匯入 ${importedCount} 份筆記，以下項目無法完整讀取（原始檔案未被修改）：`, `Imported ${importedCount} note(s). The following items could not be read completely (originals untouched):`)),
        h("div", { class: "group2 many" }, problemGroups.map((g2) => h("div", { class: "report-item" }, h("b", {}, g2.name), h("ul", {}, g2.items.map((p) => h("li", {}, T(p[0], p[1]))))))),
        h("div", { class: "end" }, h("button", { type: "button", class: "main", onclick: () => d.remove() }, T("知道了", "OK")))));
    document.body.append(d);
  };

  // Another program's notes are closed to every app on the phone: they come by its own Share, any number at once.
  const fromSamsung = () => {
    const ba = SdocxImport.bookApp(), d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("div", { class: "card read", role: "dialog", "aria-label": T("從三星筆記匯入", "Import from Samsung Notes") },
        h("div", { class: "top" }, h("b", {}, T("從三星筆記匯入", "Import from Samsung Notes")), btn("close", T("關閉", "Close"), () => d.remove())),
        h("ol", { class: "steps" },
          h("li", {}, T("在三星筆記長按一份筆記，再勾選其他要匯入的筆記，或選「全部」。", "In Samsung Notes, press and hold a note, then tick the others or choose All.")),
          h("li", {}, T("點「分享」，格式選「Samsung Notes 檔案」。", "Press Share and choose the Samsung Notes file format.")),
          h("li", {}, T("在分享清單選 AlphaBook，筆記就會匯入。", "Choose AlphaBook in the list. The notes are brought in."))),
        h("div", { class: "end" },
          h("button", { type: "button", onclick: () => { d.remove(); bringIn(); } }, T("選擇檔案", "Choose files")),
          ba?.openSamsung && h("button", { type: "button", class: "main", onclick: () => { if (ba.openSamsung()) d.remove(); else say(T("這台裝置沒有安裝三星筆記", "Samsung Notes is not installed on this device"), true); } }, T("開啟三星筆記", "Open Samsung Notes")))));
    document.body.append(d);
  };

  const ensureSamsungFolder = async () => {
    await loadFolders();
    const existing = folders.find((f) => !f.parentId && f.name === SdocxImport.SAMSUNG_FOLDER_NAME);
    if (existing) return existing;
    const created = Folders.create(folders, SdocxImport.SAMSUNG_FOLDER_NAME, null, "#2F7F79");
    await saveAllFolders(folders);
    return created;
  };

  const importSdocxFiles = async (fileList, opts = {}) => {
    const allExisting = await store.list();
    let targetFid = opts.targetFolderId ?? folderId ?? null;
    let targetPath = targetFid ? Folders.pathName(folders, targetFid) : "";
    if (opts.auto) {
      const sf = await ensureSamsungFolder();
      targetFid = sf.id;
      targetPath = sf.name;
    }
    const imported = [];
    const problemGroups = [];

    for (const f of fileList) {
      try {
        const buf = await f.arrayBuffer();
        const conv = SdocxImport.convert(new Uint8Array(buf), f.name, { folderId: targetFid, folder: targetPath });
        if (conv.locked) {
          problemGroups.push({ name: f.name, items: conv.problems });
          continue;
        }
        const dupNote = allExisting.find((n) => !n.trash && n.importedFrom?.kind === "sdocx" && n.importedFrom?.name === f.name);
        let action = "new";
        if (dupNote) {
          if (opts.auto) {
            action = conv.note.updated > (dupNote.importedFrom?.changed || 0) ? "update" : "skip";
          } else {
            action = await askDuplicateAction(conv.title);
          }
        }
        if (action === "skip") continue;
        const updatingOpen = action === "update" && note && note.id === dupNote.id;
        if (updatingOpen) await flush().catch(() => {});
        const saved = await SdocxImport.saveConverted(conv, store, action === "update" ? dupNote : null);
        const idx = allExisting.findIndex((n) => n.id === saved.id);
        if (idx >= 0) allExisting[idx] = saved; else allExisting.push(saved);
        if (updatingOpen && note && note.id === saved.id) {
          clearTimeout(saver); saver = 0; dirty.clear(); note = null;
          await openNote(saved.id);
        }
        imported.push(saved);
        if (conv.problems.length) problemGroups.push({ name: f.name, items: conv.problems });
      } catch (e) {
        problemGroups.push({ name: f.name, items: [[e?.message || String(e), e?.message || String(e)]] });
      }
    }

    if (opts.auto) {
      if (imported.length) say(T(`已自動匯入 ${imported.length} 份三星筆記到「${SdocxImport.SAMSUNG_FOLDER_NAME}」`, `Auto-imported ${imported.length} Samsung Note(s) into “${SdocxImport.SAMSUNG_FOLDER_NAME}”`));
      if (!note) await library();
    } else {
      if (problemGroups.length) showImportReport(imported.length, problemGroups);
      else if (imported.length) say(T(`已匯入 ${imported.length} 份三星筆記`, `Imported ${imported.length} Samsung Note(s)`));
      if (opts.openSingle !== false && imported.length === 1 && !problemGroups.length) {
        await openNote(imported[0].id);
      } else if (!note) {
        await library();
      }
    }
    return { imported, problemGroups };
  };

  const isPic = (f) => /^image\//.test(f.type);
  const putMany = async (l) => {
    const n0 = note, got = [], where = isBoard() ? pages.get(n0.pages[0]) : pages.get(n0.pages[nowPage()]);
    for (const f of l) try {
      const m = await createImageBitmap(f), o = { w: m.width, h: m.height, f: Ink.id() + "." + (f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") }; m.close();
      if (note !== n0) return; await store.putFile(n0.id, o.f, f); if (note !== n0) return; got.push(o);
    } catch { say(T(`無法放入「${f.name}」。`, `“${f.name}” cannot be put on a page.`), true); }
    if (!got.length || !where) return;
    const at2 = Date.now(), item = (o, i, q) => ({ t: "i", id: Ink.id(), f: o.f, x: q.x, y: q.y, w: q.w, h: q.h, at: at2 + i });
    if (isBoard()) {
      const col = Math.ceil(Math.sqrt(got.length)), c = hit(W / 2, H / 2) || { x: 0, y: 0 }, n = got.map((o, i) => { const k = Math.min(300 / o.w, 300 / o.h), w = o.w * k, hh = o.h * k; return item(o, i, { x: c.x + ((i % col) - col / 2) * 320 + (300 - w) / 2, y: c.y + (Math.floor(i / col) - got.length / col / 2) * 320 + (300 - hh) / 2, w, h: hh }); });
      lay(where, n); return;
    }
    const first = n0.pages.indexOf(where.id), full = !!where.bg, spots = Flow.place(got, where.size, full ? [{ x: 0, y: 0, w: where.size[0], h: where.size[1] }] : Object.values(where.items).map(asBox)), last = Math.max(...spots.map((q) => q.page)), made = [], per = [];
    for (let i = 1; i <= last; i++) made.push({ p: Ink.page(where.bg ? "blank" : where.paper, where.size, where.tint), i: first + i });
    spots.forEach((q, i) => { (per[q.page] ||= []).push(item(got[i], i, q)); });
    drop(); commit(per.map((n, i) => [i ? made[i - 1].p : where, n, []]).filter(Boolean), made);
    const i = per.findIndex(Boolean); if (i > 0) go(first + i);
    setTool("lasso"); if (per[i]?.length) pickItems(i ? made[i - 1].p : where, per[i]);
    say(last ? T(`已放入 ${got.length} 張圖片，新增 ${last} 頁`, `${got.length} pictures placed, ${last} page(s) added`) : T(`已放入 ${got.length} 張圖片`, `${got.length} pictures placed`));
  };
  // What to do with a document that comes in: its pages, a note made of it, or both.
  const isDoc = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name) || DOCS1.test(f.name);
  const askHow = (l) => new Promise((ok) => {
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && end(null) }), end = (v) => { d.remove(); if (v) mem.npBring = v; ok(v); }, big = (k, i, w, t) => h("button", { type: "button", class: "how" + ((mem.npBring || "pages") === k ? " on" : ""), onclick: () => end(k) }, icon(i), h("span", {}, w, h("small", {}, t)));
    d.append(h("div", { class: "card hows", role: "dialog", "aria-label": T("匯入", "Bring in") }, h("div", { class: "top" }, h("b", {}, l.length > 1 ? T(`匯入 ${l.length} 個檔案`, `Bring in ${l.length} files`) : l[0].name), btn("close", T("取消", "Cancel"), () => end(null))), big("pages", "addpage", T("放進筆記", "Put into the note"), T("加入原本的頁面，可以在上面書寫", "Its own pages, to write on")), big("note", "spark", T("整理成重點", "Make a note of it"), T("挑選要整理的頁，由 AI 寫成重點，接在這份筆記後面", "Choose the pages; the AI writes the points, which follow in this note")))); document.body.append(d); d.querySelector(".how.on")?.focus();
  });
  const textsOf = (blocks) => { const md = words.api("").toMarkdown(words.api("").clean({ v: 1, blocks })), o = []; let s = ""; for (const p of md.split(/\n(?=#{1,3} )|\n\n/)) { if ((s + p).length > 2600 && s) { o.push(s); s = ""; } s += (s ? "\n\n" : "") + p; } if (s.trim()) o.push(s); return o.map((q, i) => ({ no: i + 1, md: q })); };
  // A document that is only read: its pages stand in a place of their own until the note is made.
  const readOnly = async (l, into) => {
    const f = l[0], title = f.name.replace(/\.[^.]+$/, ""); if (DOCS1.test(f.name)) { await words.parts(); const d = await extras.document(f); return digest.open({ title, texts: textsOf(d.blocks), into }); }
    const t = { id: "tmp" + Ink.id(), title, pages: [], recs: [], temp: true, into }; for (const x of l) if (/pdf$/i.test(x.type) || /\.pdf$/i.test(x.name)) { const name = Ink.id() + ".pdf", z2 = await Paper.sizes(x); await store.putFile(t.id, name, x); for (const [k, q] of z2.entries()) { const p = { ...Ink.page("blank", q), bg: { f: name, n: k + 1 } }; await store.savePage(t.id, p); t.pages.push(p.id); } } return digest.open(t);
  };
  // A slide becomes a page that looks like it; its words are kept beside it for the search.
  const slides = async (f, n) => {
    const say1 = h("div", { class: "say", role: "status" }, T("讀取投影片中", "Reading the slides")); document.body.append(say1);
    try {
      const decode = async (q, m) => { const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(new Blob([q], { type: m })); }), i = new Image(); i.src = url; await i.decode(); return { url, w: i.naturalWidth, h: i.naturalHeight }; };
      const d = await Pptx({ T, decode }).open(f, { told: (a, b) => { say1.textContent = T(`讀取投影片 ${a} / ${b}`, `Reading slide ${a} of ${b}`); } }), out = [];
      for (const x of d.slides) { const name = Ink.id() + ".svg"; await store.putFile(n.id, name, new Blob([x.svg], { type: "image/svg+xml" })); out.push({ size: [Math.round((d.w * 96) / 72), Math.round((d.h * 96) / 72)], bg: { f: name, n: 1, t: [...x.words.map((w) => w.text), x.notes].filter(Boolean).join(" ").slice(0, 20000) } }); }
      if (d.missing.length) setTimeout(() => say(T(`部分內容無法顯示：${d.missing.slice(0, 3).join("、")}`, `Not shown: ${d.missing.slice(0, 3).join(", ")}`)), 600);
      return out;
    } finally { say1.remove(); }
  };
  const putIn = async (l, more2) => {
    if (digest && note && !more2 && l.some(isDoc)) {
      const docs = l.filter(isDoc), how = await askHow(docs); if (!how || !note) return; const n0 = note, row1 = { plain: true };
      if (how === "note") {
        await words.parts();
        await readOnly(docs, n0.id).catch(oops);
        l = l.filter((f) => !isDoc(f));
        if (!l.length) return;
      } else {
        if (docs.some((f) => DOCS1.test(f.name) && !/\.pptx$/i.test(f.name))) await words.parts();
        for (let idx = 0; idx < l.length; ) {
          if (note !== n0) return;
          const f = l[idx];
          if (DOCS1.test(f.name) && !/\.pptx$/i.test(f.name)) {
            const d = await extras.document(f).catch(oops);
            if (d) { for (const [k, b] of d.files) await store.putFile(n0.id, String(k), b); await appendText(d.blocks); }
            idx++;
          } else if (isPic(f)) {
            const run = [];
            while (idx < l.length && isPic(l[idx])) run.push(l[idx++]);
            await putIn(run, row1);
          } else {
            await putIn([f], row1);
            idx++;
          }
        }
        return;
      }
    }
    more2 ||= {};
    const { plain: _plain, first: _first, last: _last, ...itemExtra } = more2;
    for (let idx = 0; idx < l.length; ) try {
      const f = l[idx];
      if (note && isPic(f) && idx + 1 < l.length && isPic(l[idx + 1])) {
        const run = [];
        while (idx < l.length && isPic(l[idx])) run.push(l[idx++]);
        const li = more2.last ? note.pages.indexOf(more2.last) : nowPage();
        if (more2.last && li >= 0) go(li, true);
        const beforeLen = note.pages.length;
        await putMany(run);
        if (note && note.pages.length > beforeLen) more2.last = note.pages[Math.min(note.pages.length - 1, Math.max(0, li) + note.pages.length - beforeLen)];
        continue;
      }
      idx++;
      if (extras && DOCS1.test(f.name) && !(note && /\.pptx$/i.test(f.name))) { await extras.bring(f); continue; }
      if (hearing && note && (/^(audio|video)\//.test(f.type) || /\.(m4a|mp3|wav|aac|flac|ogg|mp4|mov|mkv|webm)$/i.test(f.name))) { await soundIn([f]); continue; }
      if (/\.sdocx$/i.test(f.name)) {
        await importSdocxFiles([f], { targetFolderId: note?.folderId || folderId || null, openSingle: !note });
      } else if (/pdf$/i.test(f.type) || /\.(pdf|pptx)$/i.test(f.name)) {
        const n0 = note, deck = /\.pptx$/i.test(f.name);
        if (!n0) continue;
        const made = deck ? await slides(f, n0) : null, s = made ? made.map((q) => q.size) : await Paper.sizes(f);
        if (!Array.isArray(s) || !s.length) throw new Error(T("無法讀取此 PDF。", "Could not read this PDF."));
        if (note !== n0) return;
        const name = Ink.id() + ".pdf";
        if (!deck) await store.putFile(n0.id, name, f);
        if (note !== n0) { for (const x of deck ? made.map((q) => q.bg.f) : [name]) await store.dropFile(n0.id, x).catch(() => {}); return; }
        placeText(true);
        let i = (n0.pages.indexOf(more2.last) >= 0 ? n0.pages.indexOf(more2.last) : nowPage()) + 1;
        const one1 = n0.pages.length === 1 && !Object.keys(pages.get(n0.pages[0]).items).length && !pages.get(n0.pages[0]).bg;
        if (one1) i = 0;
        const gone = one1 ? n0.pages[0] : null;
        s.forEach((q, n) => { const p = { ...Ink.page("blank", q), bg: deck ? made[n].bg : { f: name, n: n + 1 } }; pages.set(p.id, p); n0.pages.splice(i + n, 0, p.id); touch(p); });
        const start1 = (more2.first ||= n0.pages[i]); more2.last = n0.pages[i + s.length - 1];
        if (gone) { drop(); n0.pages = n0.pages.filter((x) => x !== gone); n0.gonePages = [...new Set([...(n0.gonePages || []), gone])]; pages.delete(gone); dirty.delete(gone); past = []; ahead = []; syncUndoButtons(); }
        layout(); side(); go(Math.max(0, n0.pages.indexOf(start1)));
        await flush();
        if (gone) await store.dropPage(n0.id, gone).catch(() => {});
      } else if (/^image\//.test(f.type)) {
        const n0 = note;
        if (!n0) continue;
        const m = await bitmap(f.name, f);
        if (note !== n0) { let_go(m); return; }
        const lastP = more2.last && pages.get(more2.last);
        const q = lastP ? { p: lastP, x: lastP.size[0] / 2, y: lastP.size[1] / 2 } : (hit(W / 2, H / 2) || (() => { const p = pages.get(n0.pages[nowPage()]); return p && { p, x: p.size[0] / 2, y: p.size[1] / 2 }; })());
        if (!q) { let_go(m); continue; }
        const name = Ink.id() + "." + ((f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png");
        try { await store.putFile(n0.id, name, f); } catch (e) { let_go(m); throw e; }
        if (note !== n0) { let_go(m); await store.dropFile(n0.id, name).catch(() => {}); return; }
        pics.set(name, m);
        const k = Math.min(1, (q.p.size[0] * 0.6) / m.width, (q.p.size[1] * 0.6) / m.height), w = m.width * k, hh = m.height * k;
        const s = { t: "i", id: Ink.id(), f: name, w, h: hh, x: Ink.clamp(q.x - w / 2, 10, Math.max(10, q.p.size[0] - w - 10)), y: Ink.clamp(q.y - hh / 2, 10, Math.max(10, q.p.size[1] - hh - 10)), at: Date.now(), ...itemExtra };
        change(q.p, [s], []); setTool("lasso"); pickItems(q.p, [s]);
      } else say(T(`無法放入「${f.name}」。`, `“${f.name}” cannot be put on a page.`), true);
    } catch (e) { oops(e); }
  };
  addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (note && f.length) { e.preventDefault(); putIn(f); } });
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => { e.preventDefault(); if (note && e.dataTransfer?.files?.length) putIn([...e.dataTransfer.files]); });

  // Which AI does what, and when the computer keeps quiet.
  const aiSettings = () => {
    const box = h("div", { class: "group2 ais" }), now = () => safeJson(mem.npAis, {}), pickAi = (use, w, first) => { const s = h("select", { class: "aipick", "aria-label": w, onchange: () => { mem.npAis = JSON.stringify({ ...now(), [use]: s.value }); } }), fill = (l) => { s.replaceChildren(h("option", { value: "" }, first), h("option", { value: "local" }, T("本機模型", "Local model")), ...l.flatMap((r) => [h("option", { value: r.id }, `${r.name}${r.model ? "：" + r.model : ""}`), ...(r.models || []).filter((m) => m !== r.model).map((m) => h("option", { value: `${r.id}|${m}` }, `${r.name}：${m}`))])); s.value = now()[use] || ""; if (s.selectedIndex < 0) s.value = ""; }; fill([]); digest.others().then(fill); return h("div", { class: "row pick tall" }, h("span", {}, w), s); };
    const quiet = h("div", { class: "papers" }), show = () => fill1(quiet, [["auto", T("自動", "Automatic")], ["always", T("一律安靜", "Always quiet")], ["never", T("不限制", "No limit")]].map(([k, w]) => h("button", { type: "button", class: (mem.npQuiet || "auto") === k ? "on" : "", "aria-pressed": String((mem.npQuiet || "auto") === k), onclick: () => { mem.npQuiet = k; show(); } }, w))); show();
    box.append(pickAi("digest", T("整理文件與筆記", "Notes out of documents"), T("預設（本機模型）", "Default (local model)")), pickAi("along", T("邊錄邊寫重點", "Points along with a talk"), T("預設（錄完再寫）", "Default (when it ends)")), pickAi("text", T("處理文字", "Work on text"), T("預設（本機模型）", "Default (local model)")));
    return [h("div", { class: "cap2" }, T("AI", "AI")), box, h("small", { class: "aihint" }, T("選擇雲端服務時，內容會傳送給該服務，並計入你的用量。", "With a cloud service the content is sent there and counts towards your usage.")), h("div", { class: "cap2" }, T("安靜模式", "Quiet mode")), quiet, h("small", { class: "aihint" }, T("自動：錄音中或使用電池時，以輕量模型、低耗電執行。", "Automatic: while recording or on the battery, a light model runs with little power."))];
  };
  // ───────────────────────── formal Settings modal ─────────────────────────
  const openSettings = (focusSection) => {
    shut();
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() });
    const card = h("div", { class: "card settings-card", role: "dialog", "aria-label": T("設定", "Settings") });

    const render = async () => {
      const seg = (items, curVal, onPick, isLang) => h("div", { class: "papers" }, items.map(([v, label]) =>
        h("button", { type: "button", lang: isLang ? (v || null) : null, class: curVal === v ? "on" : "", "aria-pressed": String(curVal === v), onclick: () => { onPick(v); render(); } }, label)));
      const sw = (label, checked, onChange) => h("label", { class: "row flip" }, h("span", {}, label), h("input", { type: "checkbox", class: "switch", role: "switch", checked, onchange: (e) => { onChange(e.target.checked); render(); } }));

      const ba = SdocxImport.bookApp();
      let watchedPath = "";
      if (ba) { try { watchedPath = String((await ba.watched?.()) || ""); } catch { watchedPath = ""; } }

      fill1(card,
        h("div", { class: "top" }, h("b", {}, T("設定", "Settings")), btn("close", T("關閉", "Close"), () => d.remove())),
        h("div", { class: "settings-body" },
          h("div", { class: "cap2" + (focusSection === "sound" ? " focus-cap" : "") }, T("書寫聲音", "Writing sound")),
          seg([["", T("關閉", "Off")], ["0.2", T("小", "Soft")], ["0.5", T("中", "Medium")], ["1", T("大", "Loud")]], mem.npScratch || "", (v) => { mem.npScratch = v; hear(); }),
          h("div", { class: "cap2" }, T("紙張觸感", "Paper texture")),
          seg([["smooth", T("平滑", "Smooth")], ["plain", T("一般", "Plain")], ["rough", T("粗糙", "Rough")]], mem.npGrain || "plain", (v) => { mem.npGrain = v; }),

          h("div", { class: "cap2" }, T("預設頁面方向", "Default page direction")),
          seg([["vertical", T("直向捲動", "Vertical")], ["horizontal", T("橫向翻頁", "Horizontal")], ...(plan.has("twoPageSpread") ? [["spread", T("雙頁並排", "Two-page")]] : [])], note ? pageDir() : (!plan.has("twoPageSpread") && pen.defaultDir === "spread" ? "horizontal" : (pen.defaultDir || "vertical")), (v) => { pen.defaultDir = v; keepPen(); if (note) setPageDir(v); }),

          desk && plan.has("shortcuts") && [h("div", { class: "cap2" }, T("滑鼠與鍵盤", "Mouse and keyboard")),
            h("div", { class: "group2" }, row("keyboard", T("快捷鍵與滾輪", "Shortcuts and wheel"), () => { d.remove(); desk.settings(); }), row("search", T("快捷鍵一覽（Ctrl+/）", "All shortcuts (Ctrl+/)"), () => { d.remove(); desk.sheet(); }))],
          (packs || plan.kit().length > 0) && [h("div", { class: "cap2" }, T("套件", "Add-ons")),
            h("div", { class: "group2" },
              plan.kit().map((p) => h("label", { class: "row flip" },
                h("span", {}, p.name, h("small", { style: "display:block;color:var(--dim);font-size:12px" }, `${p.size} MB · ${p.desc}`)),
                h("input", { type: "checkbox", class: "switch", role: "switch", checked: p.installed, onchange: async (e) => {
                  const on = e.target.checked;
                  if (on) {
                    const nativeId = p.id === "handwriting" ? "reader" : p.id;
                    if (packs && ["reader", "latex"].includes(nativeId) && !(await packs.has(nativeId).catch(() => false))) {
                      const ok = await packs.need(nativeId).catch(() => false);
                      if (!ok) { render(); return; }
                    }
                    installedPacks.add(p.id);
                  } else {
                    installedPacks.delete(p.id);
                  }
                  mem.npPacks = JSON.stringify([...installedPacks]);
                  syncPlan();
                  if (note) {
                    if (!canPaperType() && paperText?.on) placeText(true);
                    tools();
                  }
                  render();
                } }))),
              packs && row("bits", T("管理套件", "Manage add-ons"), () => { d.remove(); packs.sheet(); }))],
          digest && (netAi ? netAi.section() : aiSettings()),
          models && [h("div", { class: "cap2" }, T("模型", "Models")), models.section()],
          h("div", { class: "cap2" }, T("手寫與操作", "Writing & Controls")),
          h("div", { class: "group2" },
            h("div", { class: "row pick tall" }, h("span", {}, T("快捷圓環的工具", "Tools of the quick ring"), h("small", {}, T("依點選的順序排列，最多 12 個。在圓環上長按一格也能更換，拖動可換位置", "In the order they are chosen, up to 12. Holding a place on the ring changes it too, dragging moves it"))),
              h("div", { class: "ring-set" }, RING().map(([k, n, w]) => { const l = ringPick(), at2 = l.indexOf(k); return h("button", { type: "button", class: at2 >= 0 ? "on" : "", "aria-pressed": String(at2 >= 0), title: w, onclick: () => { const q = at2 >= 0 ? l.filter((v) => v !== k) : [...l, k]; if (!q.length || q.length > RING_MAX) return; pen.ring2 = q; keepPen(); render(); } }, icon(n), h("span", {}, w), at2 >= 0 && h("i", {}, String(at2 + 1))); }))),
            sw(T("書本動畫", "Book animations"), mem.npFlip !== "0", (v) => { mem.npFlip = v ? "1" : "0"; if (note) { const i = nowPage(); layout(); layPage(i); } }),
            sw(T("左手模式", "Left-handed mode"), !!pen.left, setLeft),
            sw(T("鎖定縮放", "Lock zoom"), !!pen.lock, (v) => { pen.lock = v; keepPen(); })),

          !PC && [
            h("div", { class: "cap2" }, T("語言 Language", "Language")),
            seg([["", T("跟隨系統", "System")], ["zh", "繁體中文"], ["en", "English"]], mem.npLang || "", (v) => { if (v) mem.npLang = v; else delete mem.npLang; location.reload(); }, true),
            h("div", { class: "cap2" }, T("配色", "Theme")),
            seg([["", T("冰川藍", "Glacier blue")], ["orange", T("暖橘", "Warm orange")]], mem.npTheme || "", (v) => { if (v) mem.npTheme = v; else delete mem.npTheme; colours(); }),
          ],

          h("div", { class: "cap2" }, T("備份", "Backup")),
          h("div", { class: "group2" }, h("div", { class: "backup" },
            h("button", { type: "button", onclick: async () => { try { const l = (await store.list()).filter((n) => !n.trash), shutOne = l.find((n) => n.lock); if (!l.length) return say(T("還沒有筆記", "No notes yet")); if (shutOne && canLock() && !(await unlock(shutOne.title))) return; await giveAll(l, false); } catch (e) { oops(e); } } }, T("備份全部筆記", "Back up all notes")), h("button", { type: "button", onclick: () => { d.remove(); bringIn().catch(oops); } }, T("還原備份", "Restore a backup")))),

          ba && [
            h("div", { class: "cap2" }, T("三星筆記自動匯入資料夾", "Samsung Notes auto-import folder")),
            h("div", { class: "group2 watch-box" },
              h("p", { class: "watch-info" }, watchedPath ? T(`目前監看：${watchedPath}`, `Watching: ${watchedPath}`) : T("尚未設定自動匯入資料夾。設定後，只要在 Samsung Notes 將筆記儲存為 .sdocx 到該資料夾，AlphaBook 就會自動匯入到「三星筆記」資料夾。", "Not set. Export .sdocx from Samsung Notes into a chosen folder to auto-import into “Samsung Notes”.")),
              h("div", { class: "end" },
                watchedPath && h("button", { type: "button", class: "warn", onclick: async () => { try { await ba.unwatch?.(); say(T("已停止自動匯入", "Stopped watching folder")); render(); } catch (e) { oops(e); } } }, T("停止監看", "Stop watching")),
                h("button", { type: "button", class: "main", onclick: async () => { try { ba.watchFolder(); addEventListener("focus", render, { once: true }); } catch (e) { oops(e); } } }, watchedPath ? T("更換資料夾", "Change folder") : T("選擇資料夾", "Choose folder")))),
          ]));
    };
    render().then(() => { if (focusSection === "ring") card.querySelector(".ring-set")?.closest(".row").scrollIntoView({ block: "start" }); });
    d.append(card);
    document.body.append(d);
  };

  // ───────────────────────── tools & Row 2 dockable bar ─────────────────────────
  const setTool = (t) => { pen.tool = t; keepPen(); app.classList.toggle("on-text", !read && canPaperType() && t === "text"); if (t !== "lasso") drop(); if (t !== "text") placeText(true); tools(); };
  const colorBtn = (c, on, fn) => h("button", { type: "button", class: "dot" + (on ? " on" : "") + (c.toLowerCase() === "#1d2530" || c.toLowerCase() === "#000000" ? " dark-ink" : ""), style: `--c:${c}`, "aria-label": T("顏色 ", "Colour ") + c, onclick: fn });

  const palette = (b) => {
    const m = tool() === "marker", l = m ? MARKS : COLORS;
    const set = (c) => { if (m) pen.mc = c; else pen.c = c; const k = m ? "marks" : "colors", n = m ? 4 : 5; if (!pen[k].includes(c)) pen[k] = [c, ...pen[k]].slice(0, n); keepPen(); tools(); };
    menu(b, h("b", { class: "cap2" }, T("顏色", "Colours")), h("div", { class: "dots" }, l.map((c) => colorBtn(c, c === (m ? pen.mc : pen.c), () => { set(c); shut(); })), h("label", { class: "dot any", title: T("其他顏色", "Another colour") }, h("input", { type: "color", value: m ? pen.mc : pen.c, onchange: (e) => { set(e.target.value); shut(); } }))));
  };

  const widthMenu = (b) => {
    const k = tool() === "marker" ? "marker" : pen.k, c = h("canvas", { class: "try", width: 460, height: 96 }), q = c.getContext("2d");
    const show = () => { q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, 460, 96); q.scale(2, 2); Ink.paint(q, { ...style(), _p: Array.from({ length: 60 }, (_, i) => [14 + i * 3.4, 24 + 11 * Math.sin(i / 7), k === "marker" ? 0.5 : 0.12 + 0.85 * Math.sin((i / 59) * Math.PI), i]) }); };
    menu(b, c, h("label", { class: "line" }, T("粗細", "Width"), h("input", { type: "range", min: k === "marker" ? 8 : 0.8, max: k === "marker" ? 40 : k === "brush" ? 14 : 8, step: 0.2, value: pen.w[k], oninput: (e) => { pen.w[k] = +e.target.value; keepPen(); show(); } })));
    show();
  };

  // Re-tapping active pen opens pen settings popover (pen type, width, colors, writing sound!)
  const LASSOED = [["ink", "pen", T("筆跡", "Writing")], ["marker", "marker", T("螢光筆", "Highlighter")], ["image", "image", T("圖片", "Pictures")], ["text", "text", T("文字、表格與檔案", "Text, tables and files")], ["tape", "tape", T("膠帶", "Tape")]];
  let toolPanel = null;
  const penSettingsPop = (b) => {
    toolPanel ||= PenPanel({ T, h, icon, menu, shut: () => shut(), pen, keepPen, tools: () => tools(), kinds: KINDS, shapes: SHAPE_KINDS, marks: LASSOED, tapes: TAPES, slips: SLIPS, style: () => style(), paint: Ink.paint, acts: PEN_ACTS, openRing: () => openSettings("ring"),
      clearPage: () => { const p = pages.get(note.pages[nowPage()]), l = Object.values(p.items).filter((s) => s.t === "s" && !s.lock && (!pen.eraser.mark || s.k === "marker")); if (l.length) { drop(); change(p, [], l); say(T("已清除這一頁的筆跡，可復原", "The writing of this page is cleared; it can be undone")); } } });
    toolPanel.open(b);
  };
  const markerSettingsPop = penSettingsPop, eraserSettingsPop = penSettingsPop;

  const edgeNow = () => (deviceMode === "phone" ? pen.edgeP || "b" : planDevice() === "tablet" ? pen.edgeT || (pen.left ? "l" : "r") : pen.edge || "l");
  const setEdge = (e) => { if (deviceMode === "phone") pen.edgeP = e; else if (planDevice() === "tablet") pen.edgeT = e; else pen.edge = e; keepPen(); tools(); fit(); };
  const setLeft = (v) => {
    pen.left = v;
    if (planDevice() === "pc") {
      if (v) { pen.edgeWas = pen.edge; pen.edge = "r"; } else if (pen.edge === "r") pen.edge = pen.edgeWas || "l";
    } else {
      pen.edgeT = v ? "l" : "r";
    }
    keepPen(); app.classList.toggle("lefty", v); dockRail(); if (note) fit();
  };
  const setSlim = (v) => { shut(); mem.npSlim = v ? "1" : "0"; app.classList.toggle("slim", v); fit(); };
  const dock = Dock({ sheet: () => $(".sheet"), strip: () => $(".props"), edge: () => edgeNow(), setEdge: (e) => setEdge(e), before: () => shut() });
  // First on the strip is the tool in use: pressed, it shows its settings.
  const dockNow = () => {
    const t = pen.tool, k = t === "pen" ? pen.k : t, more2 = t === "text" ? dockCycleMenu : penSettingsPop;
    const e = btn(k, T("設定。按住可拖到其他位置", "Settings. Hold and drag to move the strip"), (v) => more2(v.currentTarget), { class: "dock-now on-pop" });
    e.style.setProperty("--c", t === "marker" ? pen.mc : pen.c);
    e.addEventListener("keydown", (v) => { const q = { ArrowLeft: "l", ArrowRight: "r", ArrowUp: "t", ArrowDown: "b" }[v.key]; if (q) { v.preventDefault(); v.stopPropagation(); setEdge(q); $(".dock-now")?.focus(); } });
    return e;
  };
  const dockRail = () => { const r = $(".props"); if (r) r.dataset.edge = edgeNow(); };
  // On a phone the tools lie at the lower edge, and what belongs to the page stands beside its name.
  const placeBars = () => {
    const a = $(".row1"), b = $(".row2"), l = $(".nav-left"), n = $(".nav-right");
    if (!a || !b || !l) return;
    if (deviceMode === "phone") { a.insertBefore(l, $("#b-slim")); a.insertBefore(n, $("#b-slim")); }
    else { b.prepend(l); b.append(n); }
  };

  const buildActiveControls = () => {
    const t = pen.tool;
    const out = [];
    const black = (c) => (c === "#1d2530" && note && Ink.dark(pages.get(note.pages[nowPage()]) || {}) ? night : c);
    if (t === "lasso") {
      out.push(...LASSOED.map(([k, n, w]) => { const on = !(pen.skip || []).includes(k); const e = btn(n, on ? T(`圈選${w}：開`, `Circle ${w}: on`) : T(`圈選${w}：關`, `Circle ${w}: off`), () => { const l = new Set(pen.skip || []); on ? l.add(k) : l.delete(k); pen.skip = l.size > 4 ? [] : [...l]; keepPen(); tools(); }, { class: on ? "on" : "off2" }); e.setAttribute("aria-pressed", String(on)); return e; }));
    } else if (t === "pen" || t === "marker") {
      const m = t === "marker", k = m ? "marker" : pen.k;
      const near = WIDTHS[k].reduce((a, b) => (Math.abs(b - pen.w[k]) < Math.abs(a - pen.w[k]) ? b : a));
      out.push(
        ...WIDTHS[k].map((w, i) => {
          const q = h("button", { type: "button", class: "b width" + (w === near ? " on" : ""), style: `--w:${[2, 4, 7][i]}px`, title: T("粗細，再按一次可微調", "Width (tap again to adjust)"), "aria-label": T(`粗細 ${i + 1}`, `Width ${i + 1}`), onclick: () => { if (w === near) widthMenu(q); else { pen.w[k] = w; keepPen(); tools(); } } }, h("i"));
          return q;
        }),
        h("span", { class: "sep" }),
        ...(m ? pen.marks : pen.colors).map((c) => colorBtn(black(c), c === (m ? pen.mc : pen.c), () => { if (m) pen.mc = c; else pen.c = c; keepPen(); tools(); })),
        h("button", { type: "button", class: "dot add on-pop", title: T("更多顏色", "More colours"), "aria-label": T("更多顏色", "More colours"), onclick: (v) => palette(v.currentTarget) }, icon("plus")));
    } else if (t === "eraser") {
      out.push(
        ...[[false, "partial", T("擦掉碰到的部分", "Partial")], [true, "whole", T("擦掉整筆", "Whole stroke")]].map(([w, n, x]) => btn(n, x, () => { pen.eraser.whole = w; keepPen(); tools(); }, { class: pen.eraser.whole === w ? "on" : "" })),
        h("span", { class: "sep" }),
        ...[6, 12, 24].map((r2, i) => h("button", { type: "button", class: "b width round" + (pen.eraser.r === r2 ? " on" : ""), style: `--w:${[8, 14, 21][i]}px`, "aria-label": T(`大小 ${i + 1}`, `Size ${i + 1}`), onclick: () => { pen.eraser.r = r2; keepPen(); tools(); } }, h("i"))));
    } else if (t === "shape") {
      out.push(
        ...[["line", T("直線", "Line")], ["arrow", T("箭頭", "Arrow")], ["box", T("矩形", "Rectangle")], ["oval", T("橢圓", "Ellipse")], ["triangle", T("三角形", "Triangle")], ["axes", T("座標軸", "Axes")]].map(([n, w]) => btn("s_" + n, w, () => { pen.shape = n; keepPen(); tools(); }, { class: pen.shape === n ? "on" : "" })),
        h("span", { class: "sep" }),
        ...pen.colors.slice(0, 4).map((c) => colorBtn(black(c), c === pen.c, () => { pen.c = c; keepPen(); tools(); })));
    } else if (t === "tape") {
      out.push(...["#e8a13c", "#d9686b", "#5b9bd1", "#6aa76b", "#8b7bc0"].map((c) => colorBtn(c, c === pen.tc, () => { pen.tc = c; keepPen(); tools(); })));
    } else if (t === "note") {
      out.push(...["#ffe58a", "#ffc9a3", "#ffb9c6", "#c9e7a9", "#b5e0f2"].map((c) => colorBtn(c, c === pen.nc, () => { pen.nc = c; keepPen(); tools(); })));
    }
    return out;
  };

  const dockCycleMenu = (b) => {
    menu(b,
      h("div", { class: "head2" }, h("b", {}, T("工具列位置", "Toolbar position"))),
      h("div", { class: "papers" }, [["t", T("上", "Top")], ["b", T("下", "Bottom")], ["l", T("左", "Left")], ["r", T("右", "Right")]].map(([e, w]) =>
        h("button", { type: "button", class: edgeNow() === e ? "on" : "", onclick: () => { shut(); setEdge(e); } }, w))));
  };

  const barName = (e) => e.id.replace(/^t-/, "");
  const BAR = () => [["pen", pen.k || "pen", T("筆", "Pen")], ["marker", "marker", T("螢光筆", "Highlighter")], ["eraser", "eraser", T("橡皮擦", "Eraser")], ["lasso", "lasso", T("套索", "Lasso")], ["text", "text", T("文字", "Text")], ["insert", "image", T("圖片與素材", "Images & Elements")], ["shape", "shape", T("形狀", "Shape")], isBoard() && ["link", "connect", T("連接線", "Connection")], ["rec", "mic", T("錄音", "Recording")]].filter(Boolean);
  // The tools the reader took off the toolbar stay one tap away, under Accessories.
  const offBar = () => { const off = safeJson(mem.npBar, {})?.off || []; return BAR().filter((x) => off.includes(x[0])).map(([k, n, w]) => row(n, w, () => { const at = { currentTarget: $("#t-kit") }; if (k === "insert") insert(at.currentTarget); else if (k === "rec") recMenu(at); else setTool(k); })); };
  const tools = () => {
    const r2 = $(".bar-tools"), box = $(".props");
    if (!r2) return;
    app.classList.toggle("on-text", !read && canPaperType() && pen.tool === "text");
    $("#t-read")?.classList.toggle("on", read);
    if (air) airBar();
    if (read) {
      box.hidden = true;
      fill1(r2, h("div", { class: "tool-group" },
        btn("pen", T("開始書寫", "Start writing"), () => setRead(false), { word: T("書寫", "Write"), class: "main-pill" }),
        btn("mic", T("錄音", "Recording"), recMenu, { id: "rec", class: "on-pop" })));
      dockRail(); recBar(); return;
    }

    const penBtn = btn(pen.k || "pen", T("筆（再按一次開設定）", "Pen (tap again for settings)"), (e) => {
      if (pen.tool === "pen") penSettingsPop(e.currentTarget);
      else setTool("pen");
    }, { id: "t-pen", class: "on-pop" + (pen.tool === "pen" ? " on" : "") });
    penBtn.style.setProperty("--c", pen.c);

    const markBtn = btn("marker", T("螢光筆（再按一次開設定）", "Highlighter (tap again for settings)"), (e) => {
      if (pen.tool === "marker") markerSettingsPop(e.currentTarget);
      else setTool("marker");
    }, { id: "t-marker", class: "on-pop" + (pen.tool === "marker" ? " on" : "") });
    markBtn.style.setProperty("--c", pen.mc);

    const eraseBtn = btn("eraser", T("橡皮擦（再按一次開設定）", "Eraser (tap again for settings)"), (e) => {
      if (pen.tool === "eraser") eraserSettingsPop(e.currentTarget);
      else setTool("eraser");
    }, { id: "t-eraser", class: "on-pop" + (pen.tool === "eraser" ? " on" : "") });

    const lassoBtn = btn("lasso", T("套索", "Lasso"), () => setTool("lasso"), { id: "t-lasso", class: pen.tool === "lasso" ? "on" : "" });
    const textBtn = btn("text", T("文字", "Text"), () => setTool("text"), { id: "t-text", class: pen.tool === "text" ? "on" : "" });
    const insertBtn = btn("image", T("圖片與素材", "Images & Elements"), (e) => insert(e.currentTarget), { id: "t-insert", class: "on-pop" + (pen.tool === "note" ? " on" : "") });
    const shapeBtn = btn("shape", T("形狀", "Shape"), () => setTool("shape"), { id: "t-shape", class: pen.tool === "shape" ? "on" : "" });
    const linkBtn = isBoard() && btn("connect", T("連接線", "Connection"), () => setTool("link"), { id: "t-link", class: pen.tool === "link" ? "on" : "" });
    const recBtn = btn("mic", T("錄音", "Recording"), recMenu, { id: "rec", class: "on-pop" });
    const kitBtn = btn(["tape", "laser"].includes(pen.tool) ? pen.tool : "kit", T("配件", "Accessories"), (e) => kit(e.currentTarget), { id: "t-kit", class: "on-pop" + (["tape", "laser"].includes(pen.tool) ? " on" : "") });

    let items;
    if (planDevice() === "pc") {
      items = [lassoBtn, h("span", { class: "sep" }), penBtn, markBtn, eraseBtn, textBtn, insertBtn, shapeBtn, linkBtn, h("span", { class: "sep" }), recBtn, kitBtn];
    } else {
      const byId = { writing: penBtn, marker: markBtn, eraser: eraseBtn, circling: lassoBtn, shapes: shapeBtn, textBox: textBtn, paperTyping: textBtn, audioSync: recBtn };
      const used = new Set();
      items = [];
      for (const it of plan.tools()) {
        const el = byId[it.id];
        if (!el || used.has(el)) continue;
        if (el === recBtn) {
          if (!used.has(insertBtn)) { items.push(insertBtn); used.add(insertBtn); }
          if (linkBtn && !used.has(linkBtn)) { items.push(linkBtn); used.add(linkBtn); }
          items.push(h("span", { class: "sep" }));
        }
        items.push(el);
        used.add(el);
      }
      if (!used.has(insertBtn)) items.push(insertBtn);
      if (linkBtn && !used.has(linkBtn)) items.push(linkBtn);
      items.push(kitBtn);
    }

    const mine = safeJson(mem.npBar, null);
    if (mine) {
      const byName = new Map(items.filter((e) => e && e.id && e !== kitBtn).map((e) => [barName(e), e]));
      for (const k of [...(mine.order || [])].reverse()) if (byName.has(k)) { const e = byName.get(k); items.splice(items.indexOf(e), 1); items.unshift(e); }
      items = [...items.filter((e) => e && e.id && e !== kitBtn && !(mine.off || []).includes(barName(e))), h("span", { class: "sep" }), kitBtn];
    }
    fill1(r2, h("div", { class: "tool-group" }, items));
    const own = pen.tool === "text" ? textControls() : buildActiveControls();
    box.hidden = !own.length;
    fill1(box, dockNow(), h("span", { class: "sep" }), ...own); dock.on(box); requestAnimationFrame(dock.long);
    dockRail(); recBar();
  };

  // ───────────────────────── quick ring / accessories ─────────────────────────
  let space = false;
  addEventListener("keydown", (e) => { if (e.code === "Space" && note && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); space = true; stage.style.cursor = "grab"; } });
  addEventListener("keyup", (e) => { if (e.code === "Space") { space = false; stage.style.cursor = ""; } });
  const SHAPE_KINDS = [["line", T("直線", "Line")], ["arrow", T("箭頭", "Arrow")], ["box", T("矩形", "Rectangle")], ["oval", T("橢圓", "Ellipse")], ["triangle", T("三角形", "Triangle")], ["axes", T("座標軸", "Axes")]];
  const TAPES = ["#e8a13c", "#d9686b", "#5b9bd1", "#6aa76b", "#8b7bc0"], SLIPS = ["#ffe58a", "#ffc9a3", "#ffb9c6", "#c9e7a9", "#b5e0f2"];
  const subInk = (k) => {
    const m = k === "marker", near = WIDTHS[k].reduce((a, b) => (Math.abs(b - pen.w[k]) < Math.abs(a - pen.w[k]) ? b : a)), use = (f) => () => { if (!m) pen.k = k; f(); setTool(m ? "marker" : "pen"); };
    return [...WIDTHS[k].map((w, i) => ({ w: [2, 4, 7][i], word: [T("細", "Thin"), T("中", "Medium"), T("粗", "Thick")][i], on: w === near, run: use(() => { pen.w[k] = w; }) })),
      ...(m ? pen.marks : pen.colors).slice(0, 5).map((c) => ({ c, word: T("顏色", "Colour"), on: c === (m ? pen.mc : pen.c), run: use(() => { if (m) pen.mc = c; else pen.c = c; }) }))];
  };
  const subColours = (t, k, l) => l.map((c) => ({ c, word: T("顏色", "Colour"), on: pen[k] === c, run: () => { pen[k] = c; setTool(t); } }));
  const addBlank = () => addPage(nowPage() + 1);
  const RING = () => [
    ["pen", pen.k || "pen", T("書寫", "Write"), () => setTool("pen"), false, () => subInk(pen.k)],
    ...KINDS.map(([k, w]) => ["k_" + k, k, w, () => { pen.k = k; setTool("pen"); }, false, () => subInk(k)]),
    ...(pen.sets || []).map((q) => ["p_" + q.id, q.k, T("常用筆", "My pen"), () => { if (q.k === "marker") { pen.mc = q.c; pen.w.marker = q.w; setTool("marker"); } else { pen.k = q.k; pen.c = q.c; pen.w[q.k] = q.w; setTool("pen"); } }]),
    ["marker", "marker", T("螢光筆", "Highlighter"), () => setTool("marker"), false, () => subInk("marker")],
    ["eraser", "eraser", T("橡皮擦", "Eraser"), () => setTool("eraser"), false, () => [
      ...[[false, "partial", T("擦掉碰到的部分", "Partial")], [true, "whole", T("擦掉整筆", "Whole stroke")]].map(([v, n, word]) => ({ icon: n, word, on: pen.eraser.whole === v, run: () => { pen.eraser.whole = v; setTool("eraser"); } })),
      ...[6, 12, 24].map((v, i) => ({ w: [8, 14, 21][i], round: true, word: [T("小", "Small"), T("中", "Medium"), T("大", "Large")][i], on: pen.eraser.r === v, run: () => { pen.eraser.r = v; setTool("eraser"); } }))]],
    ["lasso", "lasso", T("圈選", "Circle"), () => setTool("lasso")],
    ["text", "text", T("文字", "Text"), () => setTool("text")],
    ["shape", "shape", T("形狀", "Shape"), () => setTool("shape"), false, () => SHAPE_KINDS.map(([n, word]) => ({ icon: "s_" + n, word, on: pen.shape === n, run: () => { pen.shape = n; setTool("shape"); } }))],
    ["insert", "image", T("插入", "Insert"), async () => putIn(await pick("application/pdf,image/*")), false, () => [
      { icon: "image", word: T("PDF 或圖片", "PDF or picture"), run: async () => putIn(await pick("application/pdf,image/*")) }, { icon: "note", word: T("便利貼", "Sticky note"), run: () => setTool("note") },
      { icon: "shelf", word: T("素材庫", "Library"), run: () => materials.open(["sticker", "tape", "frame", "shape", "paper"], useMaterial()) }, { icon: "clip", word: T("附加檔案", "Attach a file"), run: attach }]],
    ["note", "note", T("便利貼", "Sticky note"), () => setTool("note"), false, () => subColours("note", "nc", SLIPS)],
    ["tape", "tape", T("膠帶", "Tape"), () => setTool("tape"), false, () => subColours("tape", "tc", TAPES)],
    ["laser", "laser", T("雷射筆", "Laser pointer"), () => setTool("laser")],
    ["ruler", "ruler", T("尺", "Ruler"), setRuler], ["paste", "clip", T("貼上", "Paste"), () => paste(), !clip],
    ["undo", "undo", T("復原", "Undo"), () => undo(past, ahead), !past.length], ["redo", "redo", T("重做", "Redo"), () => undo(ahead, past), !ahead.length],
    ["add", "addpage", T("新增頁面", "Add a page"), addBlank, isBoard(), () => [{ icon: "addpage", word: T("在這頁之後", "After this page"), run: addBlank }, { icon: "back", word: T("在這頁之前", "Before this page"), run: () => addPage(nowPage()) }, { icon: "copy", word: T("複製此頁", "Duplicate this page"), run: () => dup(nowPage()) }]],
    ["prev", "back", T("上一頁", "Page before"), () => go(nowPage() - 1), nowPage() < 1], ["next", "more", T("下一頁", "Next page"), () => go(nowPage() + 1), !note || nowPage() >= note.pages.length - 1],
    ["pages", "pages", T("頁面縮圖", "Pages"), () => $("#b-pages").click()], ["search", "search", T("搜尋", "Search"), () => $("#b-search").click(), !$("#b-search")],
    ["fit", "fit", T("符合畫面", "Fit the page"), () => { fit(); draw(); }],
    ["tidy", "tidy", T("整理排版", "Arrange"), arrange, isBoard()],
    ["timer", "clock", T("計時器", "Timer"), () => setTimer(0), false, () => [...[5, 15, 25, 50].map((m) => ({ text: String(m), word: T(`${m} 分鐘`, `${m} minutes`), run: () => setTimer(m) })), { icon: "clock", word: T("碼表", "Stopwatch"), run: () => setTimer(0) }]],
    ["mic", rec.on ? "stop" : "mic", rec.on ? T("停止錄音", "Stop recording") : T("錄音", "Record"), () => (rec.on ? rec.stop() : rec.start().catch(noMic))],
    ["whole", whole ? "unfull" : "full", T("全螢幕", "Full screen"), () => setWhole(!whole)], ["read", "eye", T("唯讀模式", "Reading only"), () => setRead(true)],
  ];
  const RING_MAX = 12;
  const ringPick = () => { const all = RING(), l = (pen.ring2 || pen.ring || []).filter((k) => all.some((q) => q[0] === k)).slice(0, RING_MAX); return l.length ? l : ["pen", "marker", "eraser", "lasso", "text", "shape", "insert", "tape", "add", "undo", "redo", "ruler"]; };
  const ringTint = (k) => (k === "marker" ? pen.mc : k.startsWith("p_") ? pen.sets.find((q) => "p_" + q.id === k)?.c : k === "pen" || k.startsWith("k_") ? pen.c : null);
  const quickRing = QuickRing({ h, icon, T, sheet: () => $(".sheet"),
    items: () => { const all = RING(), t = pen.tool; return ringPick().map((k) => { const [, n, word, run, off, more2] = all.find((q) => q[0] === k), hide = pen.ringHide?.[k] || []; return { icon: n, word, run, off, on: t === k || (t === "pen" && k === "k_" + pen.k), sub: more2?.().filter((_, i) => !hide.includes(i)), tint: ringTint(k) }; }); },
    swap: (i, j) => { const l = ringPick(), [k] = l.splice(i, 1); l.splice(j, 0, k); pen.ring2 = l; keepPen(); }, change: (i) => ringSlot(i) });
  // One place of the ring: what is on it, and what its second layer shows.
  const ringSlot = (i) => {
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }), card = h("div", { class: "card ringcard", role: "dialog", "aria-label": T("自訂快捷圓環", "Change the quick ring") });
    const cell = (q, on, fn) => { const e = h("button", { type: "button", class: on ? "on" : "", "aria-pressed": String(on), onclick: fn }, icon(q[1]), h("span", {}, q[2])); const c = ringTint(q[0]); if (c) e.style.setProperty("--c", c); return e; };
    const show = () => {
      const l = ringPick(), all = RING(), k = l[i], me = all.find((q) => q[0] === k), more2 = me?.[5]?.() || [], hide = new Set(pen.ringHide?.[k] || []), set = (v) => { pen.ring2 = v; keepPen(); show(); };
      const pic = (o) => { const e = h("i", { class: "sub1" }); if (o.c) e.style.background = o.c; else if (o.w) { e.classList.add(o.round ? "round" : "bar"); e.style.setProperty("--w", o.w + "px"); } else e.append(o.text ? h("b", {}, o.text) : icon(o.icon)); return e; };
      fill1(card, h("div", { class: "top" }, h("b", {}, T(`第 ${i + 1} 格`, `Place ${i + 1}`)), btn("close", T("關閉", "Close"), () => d.remove())),
        h("div", { class: "cap2" }, T("內容", "What is here")), h("div", { class: "ring-set" }, all.map((q) => cell(q, q[0] === k, () => { const v = [...l], j = v.indexOf(q[0]); if (j >= 0) v[j] = v[i]; v[i] = q[0]; set(v); }))),
        h("div", { class: "end" }, h("button", { type: "button", disabled: (pen.sets || []).length >= 8 || !["pen", "marker"].includes(pen.tool), onclick: () => { const m = pen.tool === "marker", q = { id: Ink.id().slice(-6), k: m ? "marker" : pen.k, c: m ? pen.mc : pen.c, w: pen.w[m ? "marker" : pen.k] }; pen.sets = [...(pen.sets || []), q]; const v = [...l]; v[i] = "p_" + q.id; set(v); } }, T("把目前的筆放在這格", "Put the pen in use here")),
          k.startsWith("p_") && h("button", { type: "button", class: "warn", onclick: () => { pen.sets = pen.sets.filter((q) => "p_" + q.id !== k); const v = [...l]; v[i] = all.find((q) => !l.includes(q[0]) && !q[0].startsWith("p_"))[0]; set(v); } }, T("刪除這支常用筆", "Delete this pen"))),
        more2.length > 0 && [h("div", { class: "cap2" }, T("第二層顯示", "In the second layer")), h("div", { class: "subset" }, more2.map((o, n) => h("button", { type: "button", class: hide.has(n) ? "" : "on", "aria-pressed": String(!hide.has(n)), "aria-label": o.word, title: o.word, onclick: () => { hide.has(n) ? hide.delete(n) : hide.add(n); pen.ringHide = { ...(pen.ringHide || {}), [k]: [...hide] }; keepPen(); show(); } }, pic(o))))],
        h("div", { class: "end" }, l.length > 3 && h("button", { type: "button", class: "warn", onclick: () => { set(l.filter((_, n) => n !== i)); d.remove(); } }, T("移除這一格", "Remove this place")),
          l.length < RING_MAX && h("button", { type: "button", onclick: () => { const q = all.find((x) => !l.includes(x[0])); if (q) { const v = [...l]; v.splice(i + 1, 0, q[0]); i++; set(v); } } }, T("在後面加一格", "Add a place after it")), h("button", { type: "button", class: "main", onclick: () => d.remove() }, T("完成", "Done"))));
    };
    show(); d.append(card); document.body.append(d);
  };
  const shutRing = () => quickRing.shut(), quick = (x, y, held) => { shut(); quickRing.open(x, y, held); };

  // ───────────────────────── the button of the pen: one press, two presses, each as the writer likes ─────────────────────────
  const PEN_ACTS = [["ring", T("快捷圓環", "Quick ring")], ["eraser", T("切換橡皮擦", "Switch to the eraser")], ["marker", T("切換螢光筆", "Switch to the highlighter")], ["lasso", T("切換圈選", "Switch to circling")], ["back", T("上一個工具", "The tool before")], ["undo", T("復原", "Undo")], ["none", T("無", "Nothing")]];
  const penAct = (kind, x, y) => {
    if (!note || read) return;
    const a = kind === "double" ? pen.act2 || "eraser" : pen.act1 || "ring";
    if (a === "none") return;
    if (a === "ring") { if (quickRing.on) shutRing(); else quick(x ?? mouse?.[0] ?? W / 2, y ?? mouse?.[1] ?? H / 2); return; }
    navigator.vibrate?.(kind === "double" ? [10, 40, 10] : 10);
    if (a === "undo") return undo(past, ahead);
    const want = a === "back" ? penAct.was || "pen" : a;
    // The same presses again lead back to the tool in use before.
    if (pen.tool === want) setTool(penAct.was && penAct.was !== want ? penAct.was : "pen");
    else { penAct.was = pen.tool; setTool(want); }
  };
  const side2 = { down: 0, last: 0, t: 0, used: false, native: false };
  // Told by the shell (native) or by the pointer itself. A press during which the pen writes is the held eraser, not a press.
  const penButton = (on, x, y) => {
    const now = performance.now();
    if (on === !!side2.down) return;
    if (on) { clearTimeout(side2.t); side2.down = now; side2.used = !!cur; return; }
    const long = now - side2.down > 450;
    side2.down = 0;
    if (side2.used || long) { side2.last = 0; return; }
    clearTimeout(side2.t);
    if ((pen.act2 || "eraser") === "none") { side2.last = 0; penAct("single", x, y); return; }
    if (side2.last && now - side2.last < 420) { side2.last = 0; penAct("double", x, y); return; }
    side2.last = now;
    side2.t = setTimeout(() => { side2.last = 0; penAct("single", x, y); }, 300);
  };
  window.penButton = (on, x, y) => { side2.native = true; const o = stage.getBoundingClientRect(); penButton(!!on, x == null ? null : x - o.left, y == null ? null : y - o.top); };
  // Squeeze and double tap of a pen that reports them itself.
  window.penGesture = (kind, x, y) => { side2.native = true; clearTimeout(side2.t); side2.down = side2.last = 0; if (easel.press(kind === "double" ? "double" : "single")) return; const o = stage.getBoundingClientRect(); penAct(kind === "double" ? "double" : "single", x == null ? null : x - o.left, y == null ? null : y - o.top); };
  for (const t of ["pointermove", "pointerdown", "pointerup", "pointercancel"]) window.addEventListener(t, (e) => {
    if (e.pointerType !== "pen") return;
    if (t === "pointercancel") { clearTimeout(side2.t); side2.down = side2.last = 0; side2.used = false; return; }
    if (t === "pointerdown") { clearTimeout(side2.t); side2.last = 0; side2.used = true; }
    if (!side2.native) { const [X, Y] = spot(e); penButton(!!(e.buttons & 2), X, Y); }
    if (t === "pointerdown") side2.used = true;
  }, true);

  let trial = null;
  const endTrial = (keep) => { if (!trial) return; const { p, add: a2, drop: gone, e, then } = trial; trial = null; e.remove(); p._v = (p._v || 0) + 1; if (keep) { change(p, a2, gone); then?.(); } syncUndoButtons(); draw(); };
  const tryOut = (p, add2, gone, then) => { endTrial(false); drop(); const e = h("div", { class: "air trial", role: "toolbar", "aria-label": T("預覽", "Preview") }, h("span", { role: "status" }, T("預覽", "Preview")), h("div", { class: "papers" }, [T("原本", "Before"), T("整理後", "After")].map((w, i) => h("button", { type: "button", class: i ? "on" : "", "aria-pressed": String(!!i), onclick: () => { trial.old = !i; [...e.querySelectorAll(".papers button")].forEach((b, n) => { b.classList.toggle("on", n === i); b.setAttribute("aria-pressed", String(n === i)); }); p._v++; draw(); } }, w))), h("button", { type: "button", onclick: () => endTrial(false) }, T("取消", "Cancel")), h("button", { type: "button", class: "main", onclick: () => endTrial(true) }, T("套用", "Apply"))); trial = { p, add: add2, drop: gone, e, then, old: false }; $(".sheet").append(e); p._v = (p._v || 0) + 1; syncUndoButtons(); draw(); };
  const arrange = () => { const p = pages.get(note.pages[nowPage()]); if (p.bg) return say(T("PDF 頁面不重新排版，以免與內容錯位", "Pages of a PDF are not rearranged"), true); const t = Ink.tidy(Object.values(p.items), p, true); if (!t || !t.add.length) return say(T("這一頁沒有可排版的手寫內容", "No handwriting to arrange on this page"), true); tryOut(p, t.add, t.drop); };
  let read = false;
  const centre = () => { const q = hit(W / 2, H * 0.45) || (() => { const p = pages.get(note.pages[nowPage()]); return p && { p, x: p.size[0] / 2, y: p.size[1] / 2 }; })(); return q && { ...q, x: Ink.clamp(q.x, 60, q.p.size[0] - 60), y: Ink.clamp(q.y, 60, q.p.size[1] - 60) }; };
  const formula = Formula({ T, h, icon, say, need: async () => (packs && (await packs.base("latex"))) || "tex/" });
  const formulaIn = async (old) => {
    if (!old && paperText?.on) { const l = paperText.live; if (packs && !(await packs.need("latex"))) return; const o = await formula.open({}); if (o && paperText.live === l) l.page.insert([{ t: "math", tex: o.tex }]); return; }
    if (packs && !(await packs.has("latex"))) { const s0 = sel; if (!(await packs.need("latex")) || !note || (old && (!sel || sel !== s0))) return; }
    const n0 = note, q0 = old ? { p: sel.p, x: 0, y: 0 } : centre(); if (!q0) return;
    const o = await formula.open(old ? { ...old.tex } : { color: Ink.dark(q0.p) ? "#e8ecf1" : "#1d2530" }); if (!o || note !== n0) return;
    const m = await formula.draw(o.tex, o.size, o.color), f = Ink.id() + ".png"; await store.putFile(n0.id, f, m.blob); if (note !== n0) return;
    const p = q0.p, k = old ? old.w / Math.max(1, old.tex.w || old.w) : 1, w = m.w * k, t = m.h * k, tex = { ...o, w: m.w };
    if (old && p.items[old.id]) { const s = { ...bare(old), id: Ink.id(), f, w, h: t, x: old.x, y: old.y + (old.h - t) / 2, tex, at: Date.now() }; change(p, [s], [old]); setTool("lasso"); pickItems(p, [s]); }
    else lay(p, [{ t: "i", id: Ink.id(), f, w, h: t, x: Math.max(8, q0.x - w / 2), y: Math.max(8, q0.y - t / 2), tex, at: Date.now() }]);
  };
  const lay = (p, l) => { change(p, l, []); setTool("lasso"); pickItems(p, l); };
  // Figures of the subjects. `i` is which one of the add-on, `old` a figure on the page that is opened again.
  const figures = packs ? Figures({ T, h, icon, btn, menu: (...a) => menu(...a), row, shut: () => shut(), say, packs, svgOf: async (t, big) => ((await packs.has("latex")) ? formula.svg(t, big) : {}) }) : null;
  const figureIn = async (id, i, old) => {
    if (!old && paperText?.on) return paperHost.figure(id, i); if (old?.pk.p === "mind") return mindIn(old); const n0 = note, m = old ? await figures.again(old.pk) : await figures.make(id, i); if (!m || note !== n0) return; return putFigure(m, old);
  };
  const putFigure = async (m, old) => {
    const n0 = note, q0 = old ? { p: sel?.p || pages.get(note.pages[nowPage()]) } : centre(); if (!n0 || !q0) return;
    const f = Ink.id() + ".png"; await store.putFile(n0.id, f, m.blob); if (note !== n0) return; const p = q0.p, most = p.board ? 640 : p.size[0] - 60, k = old ? old.w / m.w : Math.min(1, most / m.w), w = m.w * k, t = m.h * k, one2 = { t: "i", id: Ink.id(), f, w, h: t, pk: m.pk, word: m.word, at: Date.now() };
    if (old && p.items[old.id]) { const s = { ...one2, x: old.x, y: old.y }; change(p, [s], [old]); setTool("lasso"); pickItems(p, [s]); } else lay(p, [{ ...one2, x: Math.max(8, q0.x - w / 2), y: Math.max(8, q0.y - t / 2) }]);
  };
  const figureRows = (b) => figures ? [extras && row("connect", T("心智圖", "Mind map"), () => (words.live ? words.live.mind() : mindIn()).catch(oops)), extras && !words.live && row("scan", T("照片整理（黑板、投影片）", "Photo of a board or slide"), () => photoIn().catch(oops))].concat(figures.KINDS).map((k) => !Array.isArray(k) ? k : (([id, ic, w]) => row(ic, w, () => figures.choose(b, id, (k, i) => (words.live ? words.live.figure(k, i) : figureIn(k, i)).catch(oops))))(k)) : [];
  const table = (rows, cols) => { const q = centre(), w = Math.min(q.p.size[0] - 80, cols * 110), k = rows * 40; lay(q.p, [{ t: "b", id: Ink.id(), rows, cols, w, h: k, x: Ink.clamp(q.x - w / 2, 20, q.p.size[0] - w - 20), y: Ink.clamp(q.y - k / 2, 20, q.p.size[1] - k - 20), c: Ink.dark(q.p) ? night : "#4a5563", at: Date.now() }]); };
  const tableMenu = (b) => { const say2 = h("p", {}, T("選擇表格大小", "Choose the size")), cells = []; for (let r2 = 1; r2 <= 7; r2++) for (let c2 = 1; c2 <= 6; c2++) { const e = h("button", { type: "button", "aria-label": `${r2} × ${c2}`, onclick: () => { shut(); table(r2, c2); }, onpointerenter: () => { say2.textContent = `${r2} × ${c2}`; cells.forEach(([x, i, j]) => x.classList.toggle("on", i <= r2 && j <= c2)); } }); cells.push([e, r2, c2]); } menu(b, say2, h("div", { class: "cells" }, cells.map((x) => x[0]))); };
  const attach = async () => { for (const f of await pick("*/*")) try { const ext = (f.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin", name = Ink.id() + "." + ext, q = centre(); await store.putFile(note.id, name, f); lay(q.p, [{ t: "f", id: Ink.id(), f: name, name: f.name, w: 250, h: 54, x: Ink.clamp(q.x - 125, 10, q.p.size[0] - 260), y: q.y, at: Date.now() }]); } catch (e) { oops(e); } };
  const fileOut = async (s) => { try { const b = await store.file(note.id, s.f); if (!b) return say(T("這台裝置沒有這個檔案", "This file is not on this device"), true); if (PC) return az.call("files.save_as", { path: await store.where(note.id, s.f), name: s.name.replace(/\.[^.]+$/, "") }); give(b, s.name); } catch (e) { oops(e); } };
  const useBit = (l) => { const q = centre(), b = [1e9, 1e9, -1e9, -1e9]; for (const s of l) { const k = Ink.box({ ...s }); b[0] = Math.min(b[0], k[0]); b[1] = Math.min(b[1], k[1]); b[2] = Math.max(b[2], k[2]); b[3] = Math.max(b[3], k[3]); } lay(q.p, l.map((s) => ({ ...Ink.moved(s, (x, y) => [x + q.x - (b[0] + b[2]) / 2, y + q.y - (b[1] + b[3]) / 2]), at: Date.now() }))); };
  const keepBit = () => { const l = sel.items.filter((s) => s.t === "s" || s.t === "b" || s.t === "x").map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k[0] !== "_" && k !== "rec"))); if (!l.length) return say(T("圖片與檔案不能存為素材", "Pictures and files cannot be kept as elements"), true); if (JSON.stringify(l).length > 60000) return say(T("內容太多，請選取較小的部分", "Too much; choose a smaller part"), true); pen.bits = [l, ...pen.bits].slice(0, 24); keepPen(); say(T("已加入素材，可在「圖片與素材」中使用", "Kept as an element in Images & Elements.")); };
  const bitsMenu = (b) => menu(b, pen.bits.length ? h("div", { class: "mini" }, pen.bits.map((l, i) => { const c = h("canvas", { width: 124, height: 124 }), g2 = c.getContext("2d"), k = [1e9, 1e9, -1e9, -1e9]; for (const s of l) { const q = Ink.box({ ...s }); k[0] = Math.min(k[0], q[0]); k[1] = Math.min(k[1], q[1]); k[2] = Math.max(k[2], q[2]); k[3] = Math.max(k[3], q[3]); } g2.fillStyle = "#fff"; g2.fillRect(0, 0, 124, 124); const f = Math.min(108 / (k[2] - k[0]), 108 / (k[3] - k[1]), 3); g2.setTransform(f, 0, 0, f, 62 - (f * (k[0] + k[2])) / 2, 62 - (f * (k[1] + k[3])) / 2); l.forEach((s) => one(g2, { ...s })); return h("div", { class: "bit" }, h("button", { type: "button", "aria-label": T(`素材 ${i + 1}`, `Element ${i + 1}`), onclick: () => { shut(); useBit(l); } }, c), btn("close", T("移除", "Remove"), () => { pen.bits.splice(i, 1); keepPen(); bitsMenu(b); })); })) : h("p", {}, T("圈選內容後按「建立素材」，之後可重複使用。", "Circle something and press “Keep as an element” to use it again.")));

  let ruler = null;
  const drawRuler = () => { const e = ruler.e; e.style.transform = `translate(${ruler.x - 260}px,${ruler.y}px) rotate(${ruler.a}rad)`; $("b", e).textContent = `${Math.round((((-ruler.a * 180) / Math.PI) % 180 + 180) % 180)}°`; };
  const setRuler = () => {
    if (ruler) { ruler.e.remove(); ruler = null; return; }
    const e = h("div", { class: "ruler" }, h("i"), h("b"), h("button", { type: "button", class: "turn", title: T("旋轉", "Turn"), "aria-label": T("旋轉尺", "Turn the ruler") }), btn("close", T("收起尺", "Put the ruler away"), setRuler));
    ruler = { e, x: W / 2, y: H * 0.45, a: 0 }; $(".sheet").append(e); drawRuler();
    let s = null;
    e.addEventListener("pointerdown", (v) => { if (s || !ruler || v.target.closest(".b")) return; v.preventDefault(); e.setPointerCapture(v.pointerId); s = v.target.closest(".turn") ? { id: v.pointerId, turn: true } : { id: v.pointerId, x: v.clientX - ruler.x, y: v.clientY - ruler.y }; });
    e.addEventListener("pointermove", (v) => { if (!s || !ruler || v.pointerId !== s.id) return; if (s.turn) { const f = $(".sheet").getBoundingClientRect(); let a = Math.atan2(v.clientY - f.top - ruler.y, v.clientX - f.left - ruler.x); const q = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); if (Math.abs(a - q) < 0.035) a = q; ruler.a = a; } else { ruler.x = v.clientX - s.x; ruler.y = v.clientY - s.y; } drawRuler(); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(t, (v) => { if (s && v.pointerId === s.id) s = null; });
  };
  const alongRuler = (X, Y, held) => { const c = Math.cos(ruler.a), n = Math.sin(ruler.a), dx = X - ruler.x, dy = Y - ruler.y, u = dx * c + dy * n, v = -dx * n + dy * c; if (Math.abs(u) > 262 || (!held && (v < -26 || v > 82))) return null; const e = held ?? (v < 28 ? "top" : "low"), k = e === "top" ? -1 : 57; return { x: ruler.x + u * c - k * n, y: ruler.y + u * n + k * c, edge: e }; };

  let clockOf = null;
  const setTimer = (min) => {
    clearInterval(clockOf?.t); if (clockOf?.vis) document.removeEventListener("visibilitychange", clockOf.vis); clockOf?.e.remove(); if (min == null) { clockOf = null; return; }
    const e = h("div", { class: "timer", role: "timer" }), o = { e, end: min ? Date.now() + min * 60000 : 0, from: Date.now(), left: 0, on: true }; clockOf = o;
    const w = h("time"), b = btn("pause", T("暫停或繼續", "Pause or go on"), () => { o.on = !o.on; if (o.on) { if (min) o.end = Date.now() + o.left; else o.from = Date.now() - o.left; if (!document.hidden) o.t = setInterval(show, 500); } else { o.left = min ? Math.max(0, o.end - Date.now()) : Date.now() - o.from; clearInterval(o.t); } b.replaceChildren(icon(o.on ? "pause" : "play")); });
    const show = () => { const m = min ? Math.max(0, o.end - Date.now()) : Date.now() - o.from; w.textContent = clock(m + (min ? 999 : 0)); if (min && !m) { o.on = false; clearInterval(o.t); document.removeEventListener("visibilitychange", o.vis); e.classList.add("done"); navigator.vibrate?.([200, 100, 200]); say(T("時間到", "Time is up")); b.remove(); } };
    o.vis = () => { clearInterval(o.t); if (!document.hidden && o.on) { show(); if (o.on) o.t = setInterval(show, 500); } };
    document.addEventListener("visibilitychange", o.vis);
    e.append(icon("clock"), w, b, btn("close", T("關閉計時器", "Close the timer"), () => setTimer(null))); $(".sheet").append(e); show(); if (!document.hidden && o.on) o.t = setInterval(show, 500);
  };
  const timerMenu = (b) => menu(b, h("div", { class: "papers" }, [5, 15, 25, 50].map((m) => h("button", { type: "button", onclick: () => { shut(); setTimer(m); } }, T(`${m} 分`, `${m} min`)))), row("clock", T("碼表", "Stopwatch"), () => setTimer(0)));
  const setRead = (on) => { read = on; app.classList.toggle("reading", on); if (on) setTool("hand"); else setTool("pen"); };

  let whole = false;
  const setWhole = (on) => {
    if (whole === on) return;
    whole = on; shut(); shutRing(); app.classList.toggle("whole", on);
    const e = document.documentElement;
    if (PC) az.call("view.full", { on }).catch(oops);
    else if (on) (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e, { navigationUI: "hide" })?.catch?.(() => {});
    else if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
    if (on && !read) say(PC ? T("按右鍵開啟工具，按 Esc 離開", "Right click for tools, Esc to leave") : T("長按頁面開啟工具", "Hold the page for tools"));
    if (note) requestAnimationFrame(() => fit());
  };
  for (const n of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(n, () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) setWhole(false); });

  // ───────────────────────── shown on the PC (Live cast) ─────────────────────────
  let air = null, airState = "";
  const airWord = () => ({ on: T("正在開啟電腦畫面", "Opening on the PC"), shown: T("投影中", "Showing"), wait: T("重新連線中", "Connecting again"), left: T("電腦已關閉畫面", "Closed on the PC") })[airState] || T("連線中", "Connecting");
  const airBar = () => {
    $(".air:not(.trial)")?.remove(); if (!air) return;
    const sheet = $(".sheet"); if (!sheet) return;
    const b = (n, tip, on, fn) => btn(n, tip, fn, { class: on ? "on" : "" });
    sheet.append(h("div", { class: "air", role: "toolbar", "aria-label": T("投影", "Showing on the PC"), "data-s": air.held ? "held" : airState }, h("i"), h("span", { role: "status" }, air.held ? T("已暫停", "Paused") : airWord()), airState === "left" ? btn("cast", T("重新顯示", "Show again"), () => air.again()) : [[["pen", T("書寫", "Write")], ["eraser", T("橡皮擦", "Eraser")], ["laser", T("雷射筆", "Laser pointer")]].map(([k, w]) => b(k, w, pen.tool === k, () => { if (read) setRead(false); setTool(k); })), b("undo", T("復原", "Undo"), false, () => undo(past, ahead)), h("em"), b("page1", T("顯示整頁", "Show the whole page"), air.full, () => { air.full = !air.full; airBar(); }), b("pause", T("暫停更新", "Pause"), air.held, () => { air.held = !air.held; airBar(); }), b("curtain", T("遮住電腦畫面", "Cover screen"), air.dark, () => { air.dark = !air.dark; airBar(); })], btn("close", T("結束投影", "Stop showing"), airOff)));
  };
  const airOff = () => { air?.end(); air = null; airState = ""; airBar(); };
  const airOn = () => {
    if (air) return airOff(); airState = "";
    air = Live.show({
      title: () => note?.title || "",
      picture: async (f) => { const c = pics.get(f); if (c) return c; const n0 = note; if (!n0) return null; const b = await store.file(n0.id, f); if (!b || note !== n0) return null; const m = await bitmap(f, b); if (note !== n0) { let_go(m); return null; } const prev = pics.get(f); if (prev) { let_go(m); return prev; } pics.set(f, m); return m; },
      back: (p) => Paper.render(p, 2.6, store, note),
      now: () => { if (!note) return null; const i = cur && cur.i != null ? cur.i : nowPage(), p = pages.get(note.pages[i]), r = pageRect(i); return p && { page: p, no: i + 1, of: note.pages.length, rect: [sx / z - r.x, (sy + roof) / z - r.y, (sx + W) / z - r.x, (sy + H) / z - r.y] }; },
      state: (s) => { if (["login", "none", "pack", "taken"].includes(s)) { airOff(); say({ login: T("請先登入遠端控制", "Sign in to remote control first"), none: T("請從電腦遠端控制開啟 AlphaBook", "Open from PC remote control first"), pack: T("電腦尚未開啟 Note Plus 套件", "Note Plus is not on at the PC"), taken: T("另一台裝置已開始投影", "Another device is showing now") }[s], true); return; } airState = s; airBar(); },
    }); airBar();
  };
  if (PC) {
    let st = null, box = null, asleep = 0;
    const out = (tell) => { if (!st) return; st.close(); st = box = null; az.call("view.full", { on: false }).catch(() => {}); if (tell) az.call("link.say", { say: { t: "left" } }).catch(() => {}); };
    const open = async () => {
      const word = h("span", {}), page2 = h("span", {}), more = btn("cast", T("移到另一個螢幕", "Move to the other screen"), () => az.call("view.full", { on: true, next: true })), bar2 = h("div", { class: "live-bar" }, word, page2, more, btn("close", T("結束（Esc）", "Close (Esc)"), () => out(true)));
      box = h("div", { class: "live" }); document.body.append(box); more.hidden = true; let name = "";
      st = Live.stage(box, { say: (m) => az.call("link.say", { say: m }).catch(() => {}), label: (m) => { if (m.t === "start") { name = `${m.name || ""} · ${m.title}`; word.textContent = name; } if (m.no) page2.textContent = `${m.no} / ${m.of}`; } });
      box.append(bar2); const wake = () => { bar2.classList.add("on"); box.style.cursor = ""; clearTimeout(asleep); asleep = setTimeout(() => { bar2.classList.remove("on"); if (box) box.style.cursor = "none"; }, 2600); }; box.addEventListener("pointermove", wake); box.lost = (on) => { word.textContent = on ? T("連線中斷，等待重新連線", "Connection lost, waiting to reconnect") : name; if (on) wake(); }; wake();
      const f = await az.call("view.full", { on: true, other: true }).catch(() => null); more.hidden = !(f?.screens > 1);
    };
    az.on("link", (m) => { if (m.t === "stop") return out(false); if (m.t === "gone") { box?.lost(true); return; } if (m.t === "start") { if (!st) open(); else box.lost(false); } else if (!st) return; st.on(m); });
    az.on("full", (on) => { if (!on) { if (st) out(true); setWhole(false); } });
    addEventListener("keydown", (e) => { if (st) { e.stopImmediatePropagation(); if (e.key === "Escape") out(true); } }, true);
    az.call("link.say", { say: { t: "want" } }).then((r) => { if (r?.on && !st) { open(); st.on({ t: "start", name: r.name, title: "" }); } }).catch(() => {});
  }

  const materials = Materials({ T, h, btn, icon, say, oops, PC, fill1 });
  const useMaterial = (where) => async (kind, i) => {
    try {
      if (kind === "paper") {
        const f = Ink.id() + ".svg"; await store.putFile(note.id, f, new Blob([T(i.svg.zh, i.svg.en)], { type: "image/svg+xml" }));
        const like = pages.get(note.pages[nowPage()]); putPages([{ ...Ink.page("blank", [...i.size], like?.tint), bg: { f } }], where ?? nowPage() + 1); return;
      }
      const f = Ink.id() + ".svg", dark = Ink.dark(pages.get(note.pages[nowPage()])), t = i.svg.replace(/currentColor/g, dark && pen.c === "#1d2530" ? night : pen.c), q = centre();
      await store.putFile(note.id, f, new Blob([t], { type: "image/svg+xml" }));
      const k = Math.min(1, (q.p.size[0] - 80) / i.w), w = i.w * k, hh = i.h * k;
      lay(q.p, [{ t: "i", deco: 1, id: Ink.id(), f, w, h: hh, x: Ink.clamp(q.x - w / 2, 10, q.p.size[0] - w - 10), y: Ink.clamp(q.y - hh / 2, 10, Math.max(10, q.p.size[1] - hh - 10)), at: Date.now() }]);
    } catch (e) { oops(e); }
  };
  const stickerMenu = (b) => menu(b, h("b", { class: "cap2" }, T("貼紙", "Stickers")), h("div", { class: "sticker-grid" }, Stickers.list.map((x) => {
    const c = h("canvas", { width: 104, height: 104 }), q = c.getContext("2d"), k = Math.min(92 / x.w, 92 / x.h), col = pen.c.toLowerCase() === "#1d2530" ? "#355c7d" : pen.c;
    q.translate(52 - (x.w * k) / 2, 52 - (x.h * k) / 2); q.scale(k, k); Stickers.draw(q, x.id, { color: col });
    return h("button", { type: "button", title: T(...x.name), "aria-label": T(...x.name), onclick: async () => {
      shut();
      const e = document.createElement("canvas"), s = Math.max(2, 420 / Math.max(x.w, x.h)); e.width = Math.ceil(x.w * s); e.height = Math.ceil(x.h * s);
      const g2 = e.getContext("2d"); g2.scale(s, s); Stickers.draw(g2, x.id, { color: col });
      putIn([new File([await blobOf(e)], `sticker-${x.id}.png`, { type: "image/png" })], { deco: 1 });
    } }, c);
  })));
  const insert = (b) => {
    if (planDevice() === "pc") {
      return menu(b, row("sigma", T("公式（LaTeX）", "Formula (LaTeX)"), () => formulaIn().catch(oops)), ...figureRows(b), row("spark", T("貼紙", "Stickers"), () => stickerMenu(b)), row("image", T("PDF 或圖片", "PDF or picture"), async () => putIn(await pick("application/pdf,image/*"))), row("note", T("便利貼", "Sticky note"), () => setTool("note")), row("table", T("表格", "Table"), () => tableMenu(b)), row("shelf", T("素材庫", "Library"), () => materials.open(["sticker", "tape", "frame", "shape", "paper"], useMaterial())), row("bits", T("我的素材", "My elements"), () => bitsMenu(b)), row("clip", T("附加檔案", "Attach a file"), attach));
    }
    const subjFeat = { math: "subjectMath", physics: "subjectPhysics", chemistry: "subjectChemistry", music: "subjectMusic", language: "subjectLanguage" };
    const mediaRow = row("image", T("PDF 或圖片", "PDF or picture"), async () => putIn(await pick(plan.has("officeDocs") && extras ? "application/pdf,image/*," + extras.DOCS : "application/pdf,image/*")));
    const byFeat = {
      camera: extras && !words.live && row("scan", T("照片整理（黑板、投影片）", "Photo of a board or slide"), () => photoIn().catch(oops)),
      pictures: mediaRow,
      pdf: mediaRow,
      stickyNote: row("note", T("便利貼", "Sticky note"), () => setTool("note")),
      latex: row("sigma", T("公式（LaTeX）", "Formula (LaTeX)"), () => formulaIn().catch(oops)),
    };
    if (figures) {
      for (const [id, ic, w] of figures.KINDS) {
        const fk = subjFeat[id];
        if (fk) byFeat[fk] = row(ic, w, () => figures.choose(b, id, (k, i) => (words.live ? words.live.figure(k, i) : figureIn(k, i)).catch(oops)));
      }
    }
    const ordered = [], used = new Set();
    for (const it of plan.insert()) {
      const el = byFeat[it.id];
      if (!el || used.has(el)) continue;
      ordered.push(el);
      used.add(el);
    }
    return menu(b, ...ordered, figures && extras && row("connect", T("心智圖", "Mind map"), () => (words.live ? words.live.mind() : mindIn()).catch(oops)), row("spark", T("貼紙", "Stickers"), () => stickerMenu(b)), row("table", T("表格", "Table"), () => tableMenu(b)), row("shelf", T("素材庫", "Library"), () => materials.open(["sticker", "tape", "frame", "shape", "paper"], useMaterial())), row("bits", T("我的素材", "My elements"), () => bitsMenu(b)), row("clip", T("附加檔案", "Attach a file"), attach), packs && row("plus", T("更多功能（公式、圖形、文字辨識）", "More (formulas, figures, text recognition)"), () => packs.sheet()));
  };
  const tidyView = async () => { const p = pages.get(note.pages[nowPage()]); if (p.bg) return arrange(); const n0 = note, raw1 = Ink.clean(p); await extras.tidy(raw1, null, (q) => { if (note !== n0 || !pages.has(p.id)) return; const was = Object.values(p.items), now = Object.values(q.items || {}).map((s) => ({ ...s, id: Ink.id() })); change(p, now, was); }); };
  const photoIn = async (l) => { const f = l?.length ? l : await pick("image/*"); if (!f.length) return; const b = await extras.photo(f); if (!b) return; if (!note) await create(); await putIn([new File([b], "board.jpg", { type: "image/jpeg" })]); };
  const mindIn = async (old) => { if (!old && paperText?.on) return paperHost.mind(); const n0 = note, m = await extras.mind(old?.pk.d); if (!m || note !== n0) return; await putFigure(m, old); };
  const kit = (b) => menu(b, ...offBar(), deviceMode === "phone" && row("search", T("筆記內搜尋", "Search in note"), () => toggleNoteSearch()), digest && deviceMode === "phone" && !isBoard() && row("spark", T("整理成筆記", "Make a note of this"), () => flush().then(() => digest.open(note)).catch(oops)), extras && row("tidy", T("自動排版（預覽）", "Arrange with a preview"), () => tidyView().catch(oops)), row("tidy", T("整理這一頁的排版", "Arrange this page"), arrange), ai.is("text") && plan.has("handwritingRead") && row("text", T("這一頁轉文字", "This page to text"), () => { const p = pages.get(note.pages[nowPage()]); toText(Object.values(p.items), p); }), ai.is("gist") && plan.has("localModel") && row("outline", T("摘出這一頁的重點", "Main points"), () => { const p = pages.get(note.pages[nowPage()]); toText(Object.values(p.items), p, true); }), row("tape", T("膠帶：遮住答案", "Tape: cover answers"), () => setTool("tape")), row("laser", T("雷射筆", "Laser pointer"), () => setTool("laser")), row("ruler", ruler ? T("收起尺", "Put the ruler away") : T("尺", "Ruler"), setRuler), row("clock", T("計時器", "Timer"), () => timerMenu(b)), row("eye", read ? T("離開唯讀模式", "Exit reading mode") : T("唯讀模式", "Reading only"), () => setRead(!read)), h("button", { type: "button", class: "row", onclick: () => ai.panel(b) }, icon("spark"), h("span", {}, T("AI 功能", "AI functions")), h("small", { class: "aside" }, ai.count() ? String(ai.count()) : T("關閉", "Off"))), row("adjust", T("自訂工具列", "Customise the toolbar"), () => { const l = [...document.querySelectorAll(".bar-tools .b")].map(barName), at = (x) => (l.includes(x[0]) ? l.indexOf(x[0]) : 99); arranger($("#t-kit"), BAR().sort((a, b) => at(a) - at(b)), "npBar", tools); }));

  // ───────────────────────── multi-note tabs & opening a note ─────────────────────────
  // A painting and a typed note each take the whole window; `easel.live` is the one that is open.
  const words = Words({ paper: () => paperHost, extras: () => extras, T, h, btn, icon, menu: (...a) => menu(...a), shut: () => shut(), row, say, oops, pick, give: (...a) => give(...a), store, app, fill1, ask, formula, figures: () => figures, figureRows, hasTex: async () => true, needTex: async () => !packs || packs.need("latex"),
    close: () => { openTabs = []; return library(); }, go: (id) => openNote(id), closeTab: async (id) => { const me = words.live?.note.id === id; openTabs = openTabs.filter((t) => t.id !== id); if (!me) return words.live?.retab(); if (openTabs.length) await openNote(openTabs.at(-1).id); else await words.live.leave(); } });
  const painter = Easel({ materials: () => materials, T, h, btn, icon, menu: (...a) => menu(...a), shut: () => shut(), row, say, oops, pick, give: (...a) => give(...a), store, mem, app, fill1, ask, sure, PC, close: () => library() });
  const easel = { open: painter.open, SIZES: painter.SIZES, press: (k) => painter.press(k), get live() { return painter.live || words.live; } };
  const createText = async (title, doc) => { const [n] = Store.newNote(title || today(), folderId ? Folders.pathName(folders, folderId) : ""); n.folderId = folderId || null; words.make(n, doc); await store.saveNote(n); await openNote(n.id); return n.id; };
  const newArt = (title, o) => {
    const fPath = folderId ? Folders.pathName(folders, folderId) : "";
    const [n] = Store.newNote(title || `${T("影像", "Picture")} ${new Date().getMonth() + 1}-${new Date().getDate()}`, fPath);
    n.folderId = folderId || null; n.pages = []; n.kind = "paint"; n.canvas = o;
    const at2 = $(".makenew"), c = document.createElement("canvas");
    c.width = 90; c.height = 120; const g2 = c.getContext("2d"); g2.fillStyle = "#fff"; g2.fillRect(0, 0, 90, 120);
    return store.saveNote(n).then(() => (at2 ? openBook(n.id, at2, h("span", {}, c)) : openNote(n.id))).catch(oops);
  };

  const rename = () => ask(T("筆記名稱", "Name of the note"), note.title, (t) => {
    if (!t) return;
    note.title = t;
    const tb = openTabs.find((x) => x.id === note.id);
    if (tb) tb.title = t;
    renderTabs(); touch();
  });
  const renderTabs = () => {
    const strip = $(".tabs");
    if (!strip || !note) return;
    fill1(strip, openTabs.map((tb) => {
      const active = tb.id === note.id;
      return h("div", { class: "tab" + (active ? " on" : ""), role: "tab", "aria-selected": String(active) },
        h("button", { type: "button", class: "tab-name", title: active ? T("重新命名", "Rename") : tb.title, onclick: () => (active ? rename() : switchTab(tb.id)) }, h("span", {}, tb.title)),
        h("button", { type: "button", class: "tab-x", "aria-label": T("關閉分頁", "Close tab"), onclick: (e) => { e.stopPropagation(); closeTab(tb.id); } }, icon("close")));
    }));
  };
  const switchTab = async (id) => {
    if (note && note.id === id) return;
    await flush();
    await openNote(id);
  };
  const closeTab = async (id) => {
    openTabs = openTabs.filter((x) => x.id !== id);
    if (note?.id === id) {
      if (openTabs.length) await switchTab(openTabs[openTabs.length - 1].id);
      else await closeNote();
    } else {
      renderTabs();
    }
  };

  let openSeq = 0;
  // A locked note opens with the finger, face or code of the phone. AlphaBook itself keeps no code.
  const canLock = () => !!window.BookApp?.unlock; let free1 = null, away = 0;
  const unlock = (word) => new Promise((ok) => { window.appUnlocked = (v) => { window.appUnlocked = null; if (v === "none") say(T("請先在手機設定螢幕鎖定", "Set a screen lock on the phone first"), true); ok(v === "yes"); }; BookApp.unlock(word); });
  const openNote = async (id) => {
    const seq = ++openSeq;
    if (note) { placeText(true); await flush(); if (seq !== openSeq) return; }
    const next = await store.note(id);
    if (seq !== openSeq || !next) return;
    if (next.lock && canLock() && free1 !== id) { if (!(await unlock(next.title)) || seq !== openSeq) { if (seq === openSeq && !note) await library(); return; } free1 = id; }
    window.BookApp?.secure?.(!!next.lock);
    if (words.live) { await words.live.off(); if (seq !== openSeq) return; }
    if (next.kind === "doc") {
      if (note) { letGo(); endTrial(false); airOff(); setTimer(null); if (ruler) { ruler.e.remove(); ruler = null; } placeText(true); if (rec.on) { await rec.stop(); if (seq !== openSeq) return; } if (dirty.size || dirtyNote) { await flush(); if (seq !== openSeq) return; } Player.shut(); drop(); shut(); shutRing(); }
      read = false; clearTimeout(saver); saver = 0; dirty.clear(); dirtyNote = false; trail = []; draw.n = -1; clearTimeout(thumb.t); tq.clear(); look.disconnect(); for (const cv of thumbs.querySelectorAll("canvas")) cv.width = cv.height = 0; thumbs.replaceChildren(); size.disconnect(); board.close(); note = null; setWhole(false); pages.clear(); free(); const t = openTabs.find((x) => x.id === next.id); if (t) t.title = next.title; else { openTabs.push({ id: next.id, title: next.title }); if (openTabs.length > 6) openTabs.shift(); }
      await words.open(next, openTabs); return;
    }
    if (next.kind === "paint") {
      openTabs = [];
      if (note) { letGo(); endTrial(false); airOff(); setTimer(null); if (ruler) { ruler.e.remove(); ruler = null; } read = false; placeText(true); if (rec.on) { await rec.stop(); if (seq !== openSeq) return; } if (dirty.size || dirtyNote) { await flush(); if (seq !== openSeq) return; } Player.shut(); drop(); shut(); shutRing(); }
      clearTimeout(saver); saver = 0; dirty.clear(); dirtyNote = false; trail = []; draw.n = -1; clearTimeout(thumb.t); tq.clear(); look.disconnect(); for (const cv of thumbs.querySelectorAll("canvas")) cv.width = cv.height = 0; thumbs.replaceChildren(); size.disconnect(); board.close(); note = null; setWhole(false); pages.clear(); free(); await easel.open(next); return;
    }
    const loaded = new Map();
    await Promise.all(next.pages.map(async (pid) => { loaded.set(pid, (await store.page(next.id, pid)) || { ...Ink.page(), id: pid }); }));
    if (seq !== openSeq) return;
    if (note) { letGo(); endTrial(false); setTimer(null); if (ruler) { ruler.e.remove(); ruler = null; } placeText(true); if (rec.on) { await rec.stop(); if (seq !== openSeq) return; } if (dirty.size || dirtyNote) { await flush(); if (seq !== openSeq) return; } Player.shut(); drop(); shut(); shutRing(); }
    clearTimeout(saver); saver = 0; dirty.clear(); dirtyNote = false; trail = []; draw.n = -1; clearTimeout(thumb.t); tq.clear();
    size.disconnect();
    note = next;
    if (!openTabs.some((t) => t.id === note.id)) {
      openTabs.push({ id: note.id, title: note.title });
      if (openTabs.length > 6) openTabs.shift();
    } else {
      openTabs.find((t) => t.id === note.id).title = note.title;
    }

    pages.clear(); free(); past = []; ahead = []; many = null;
    for (const [pid, p] of loaded) pages.set(pid, p);
    if (!note.pages.length) { const p = Ink.page(); pages.set(p.id, p); note.pages.push(p.id); touch(p); }

    updateDevice();
    const isPhone = deviceMode === "phone";
    app.className = "open" + (isPhone || mem.npSide !== "1" || note.kind === "board" ? " bare" : "") + (pen.left ? " lefty" : "") + (mem.npSlim === "1" ? " slim" : "") + (note.kind === "board" ? " board" : "");

    const row1 = h("header", { class: "row1" },
      btn("shelf", T("所有筆記", "All notes"), closeNote, { id: "b-back" }),
      h("div", { class: "tabs", role: "tablist", "aria-label": T("開啟的筆記", "Open notes") }),
      h("button", { type: "button", class: "b slim-btn", id: "b-slim", title: T("收起分頁列", "Hide the tabs"), "aria-label": T("收起分頁列", "Hide the tabs"), onclick: () => setSlim(true) }));
    const row2 = h("div", { class: "row2" },
      h("div", { class: "group nav-left" },
        note.kind !== "board" && btn("pages", T("頁面縮圖", "Pages"), () => { app.classList.toggle("bare"); mem.npSide = app.classList.contains("bare") ? "0" : "1"; fit(); }, { id: "b-pages" }),
        btn("search", T("筆記內搜尋", "Search in note"), toggleNoteSearch, { id: "b-search" })),
      h("div", { class: "bar-tools", role: "toolbar", "aria-label": T("書寫工具", "Writing tools") }),
      h("div", { class: "group nav-right" },
        btn("addpage", T("添加頁面", "Add a page"), (e) => panel.add(e.currentTarget), { class: "on-pop", id: "t-add" }),
        digest && note.kind !== "board" && btn("spark", T("整理成筆記", "Make a note of this"), () => flush().then(() => digest.open(note)).catch(oops), { id: "t-digest" }),
        btn("share", T("分享與匯出", "Share and export"), (e) => panel.share(e.currentTarget), { class: "on-pop", id: "t-share" }),
        btn("more", T("更多", "More"), (e) => panel.more(e.currentTarget), { class: "on-pop", id: "b-more" })));
    const sheetEl = h("div", { class: "sheet" },
      stage,
      h("div", { class: "undo" },
        btn("undo", T("復原", "Undo"), () => undo(past, ahead), { id: "b-undo", disabled: true }),
        btn("redo", T("重做", "Redo"), () => undo(ahead, past), { id: "b-redo", disabled: true })),
      h("div", { class: "props", role: "toolbar", "aria-label": T("工具屬性", "Tool settings"), hidden: true }),
      h("span", { id: "status", "aria-live": "polite" }),
      h("button", { type: "button", id: "where", title: T("前往頁面", "Go to a page"), onclick: () => ask(T(`前往第幾頁？（共 ${note.pages.length} 頁）`, `Which page of ${note.pages.length}?`), String(nowPage() + 1), (v) => +v && jump(+v - 1)) }),
      h("button", { type: "button", class: "slim-btn", id: "unslim", title: T("展開分頁列", "Show the tabs"), "aria-label": T("展開分頁列", "Show the tabs"), onclick: () => setSlim(false) }),
      btn("unfull", T("離開全螢幕", "Leave full screen"), () => setWhole(false), { id: "unfull" }),
      h("button", { type: "button", id: "wayback", hidden: true, onclick: (e) => { go(trail.pop() ?? 0); e.currentTarget.hidden = !trail.length; } }, T("回到上一處", "Back to where I was")));

    const dockWrap = h("div", { class: "dock-wrap" }, sheetEl);
    fill1(app, row1, row2, h("main", { class: "workspace" }, thumbs, dockWrap));
    placeBars();

    renderTabs();
    layout();
    W = sheetEl.clientWidth; H = sheetEl.clientHeight;
    wide(note.last?.page || 0);
    if (note.last?.z && Math.abs((note.last.w || 0) - W) < 20) z = Ink.clamp(note.last.z, bounds().min, bounds().max);
    read = isPhone && Object.keys(pages.get(note.pages[0]).items).length > 0;
    if (read) pen.tool = "hand"; else if (pen.tool === "hand") pen.tool = "pen";
    app.classList.toggle("reading", read);
    syncUndoButtons();
    app.classList.toggle("on-text", canPaperType() && pen.tool === "text"); fit(); tools(); side(); go(note.last?.page || 0, true);
    size.observe(sheetEl);
  };

  const handleViewportChange = () => {
    const prev = deviceMode;
    if (pop && innerWidth !== handleViewportChange.w) shut();
    handleViewportChange.w = innerWidth;
    const next = updateDevice();
    if (!note) return;
    const curIdx = nowPage();
    const oldW = W, oldH = H, oldZ = z, oldLayout = layoutObj;
    const oldCx = oldW > 0 && oldZ > 0 ? (sx + oldW / 2) / oldZ : 0;
    const oldCy = oldH > 0 && oldZ > 0 ? (sy + oldH / 2) / oldZ : 0;
    const wasFit = !isBoard() && Math.abs(z - ZoomEngine.zoomBounds(oldLayout, curIdx, oldW || 800, oldH || 600, prev === "phone" ? 10 : 18).home) < 0.08;
    let modeChanged = false;
    if (prev !== next) {
      shutRing();
      if (pdfRoot.childElementCount) clearPdf();
      if (!canPaperType() && paperText?.on) placeText(true);
      app.classList.toggle("bare", next === "phone" || mem.npSide !== "1" || isBoard());
      placeBars();
      if (!isBoard() && layoutObj.mode !== pageDir()) {
        layout();
        modeChanged = true;
      }
      tools();
      dockRail();
    }
    const sheetEl = $(".sheet");
    const resized = !!(sheetEl && (W !== sheetEl.clientWidth || H !== sheetEl.clientHeight));
    if (resized || modeChanged) {
      if (pdfRoot.childElementCount) clearPdf();
      fit();
      if (modeChanged) {
        wide(curIdx);
        go(curIdx, true);
      } else if (wasFit) {
        wide(curIdx);
        if (layoutObj.mode !== "vertical" || oldW <= 0 || oldH <= 0) {
          go(curIdx, true);
        } else {
          sx = oldCx * z - W / 2;
          sy = oldCy * z - H / 2;
          limit();
        }
      } else if (!isBoard()) {
        const b = bounds(curIdx);
        z = Ink.clamp(z, b.min, b.max);
        if (oldW > 0 && oldH > 0 && oldZ > 0) {
          sx = oldCx * z - W / 2;
          sy = oldCy * z - H / 2;
        }
        limit();
      }
      if (ruler) {
        ruler.x = Ink.clamp(ruler.x, 40, Math.max(40, W - 40));
        ruler.y = Ink.clamp(ruler.y, 40, Math.max(40, H - 40));
        drawRuler();
      }
      placeText();
      draw(true);
    }
  };
  const size = new ResizeObserver(handleViewportChange);
  addEventListener("resize", handleViewportChange);

  // Nothing begun by a finger or the pen may go on into the next note.
  const letGo = () => {
    for (const t of [rest, hold, wait, side2.t]) clearTimeout(t);
    fresh = []; side2.down = side2.last = 0; cancelAnimationFrame(shines); shines = 0; glow.length = 0;
    if (cur) { cancelAnimationFrame(cur.f); cur = null; dry(); }
    cancelWarm();
    clearPdf(true);
    fingers.clear(); pinch = null; flick = null; swipeStart = null; dropPull();
    if (flip) { flip.t.cancel(); flip = null; }
    book.stop();
  };
  const closeNote = async () => {
    if (!note) return;
    const seq = ++openSeq, n0 = note;
    letGo();
    endTrial(false); airOff(); setTimer(null); if (ruler) { ruler.e.remove(); ruler = null; } read = false;
    placeText(true); if (rec.on) await rec.stop(); if (seq !== openSeq || note !== n0) return; Player.shut(); drop(); await flush();
    if (seq !== openSeq || note !== n0) return;
    size.disconnect(); clearTimeout(pillTimer); clearTimeout(thumb.t); tq.clear(); look.disconnect();
    if (isBoard()) { note.thumb = board.snapshot(340).toDataURL("image/jpeg", 0.72); await store.saveNote(note).catch(oops); }
    if (seq !== openSeq || note !== n0) return;
    const f = still2() || document.hidden || isBoard() || note.lock ? null : pageNow(), id = note.id;
    board.close();
    for (const cv of thumbs.querySelectorAll("canvas")) cv.width = cv.height = 0;
    thumbs.replaceChildren();
    clearTimeout(saver); saver = 0; dirty.clear(); dirtyNote = false;
    note = null; openTabs = []; pages.clear(); past = []; ahead = []; trail = []; draw.n = -1; setWhole(false);
    base.width = live.width = 0; free();
    calm1 = true; await library();
    if (seq !== openSeq || note) return;
    const t = f && $(`.note[data-id="${id}"] .cover`), cover = t && asCanvas(t);
    if (cover && t.getBoundingClientRect().top < innerHeight) {
      const [e, air2] = inAir();
      t.style.opacity = "0";
      const end = () => { air2.stop(); t.style.opacity = ""; requestAnimationFrame(() => { e.remove(); cover.width = 0; f.page.width = 0; }); };
      flyBook(e, { cover, page: f.page, at: boxOf(t), rect: f.rect, tint: f.tint, open: false }).then(end, end);
    } else if (f) {
      if (cover) cover.width = 0;
      f.page.width = 0;
    }
  };

  // ───────────────────────── export / print / panels ─────────────────────────
  const shots = async (ids, n0 = note) => {
    const l = [];
    if (!n0) return l;
    try {
      for (const id of ids) {
        if (note !== n0) { for (const c of l) c.width = 0; return []; }
        const p = pages.get(id) || await store.page(n0.id, id);
        if (note !== n0) { for (const c of l) c.width = 0; return []; }
        if (!p) continue;
        const c = document.createElement("canvas"), k = 2.4, g2 = c.getContext("2d");
        c.width = p.size[0] * k; c.height = p.size[1] * k; g2.scale(k, k); Ink.paper(g2, p);
        if (p.bg) { const m = await Paper.render(p, k, store, n0); if (note !== n0) { let_go(m); c.width = 0; for (const q of l) q.width = 0; return []; } if (m) { g2.drawImage(m, 0, 0, ...p.size); let_go(m); } }
        for (const s of Ink.order(p)) {
          if (s._edit) continue;
          if (s.t === "i") {
            if (!s.f) continue;
            let m = note === n0 ? pics.get(s.f) : null, own = false;
            if (!m) { const b = await store.file(n0.id, s.f); if (note !== n0) { c.width = 0; for (const q of l) q.width = 0; return []; } if (b) { m = await bitmap(s.f, b); own = true; } }
            if (note !== n0) { if (own) let_go(m); c.width = 0; for (const q of l) q.width = 0; return []; }
            Ink.item(g2, s, m);
            if (own) let_go(m);
          } else one(g2, s);
        }
        l.push(c);
      }
      return l;
    } catch (e) {
      for (const c of l) c.width = 0;
      throw e;
    }
  };
  const blobOf = (c, type = "image/png") => new Promise((ok) => c.toBlob(ok, type, 0.92));
  const pptx = async () => {
    const n = note; if (!n) return; await flush(); const e = h("div", { class: "say", role: "status" }, T("產生 PowerPoint 中", "Making the PowerPoint file")); document.body.append(e);
    try {
      const back = async (p) => { const k = 2, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = p.size[0] * k; c.height = p.size[1] * k; g.scale(k, k); Ink.paper(g, p); if (p.bg) { const m = await Paper.render(p, k, store, n); if (m) { g.drawImage(m, 0, 0, ...p.size); let_go(m); } } return c; };
      const paint = async (g, s, m) => {
        if (s.t === "i") {
          if (!s.f) return;
          let pic = note === n ? pics.get(s.f) : null, own = false;
          if (!pic) { const b = await store.file(m.id, s.f); if (b) { pic = await bitmap(s.f, b); own = true; } }
          Ink.item(g, s, pic);
          if (own) let_go(pic);
        } else one0(g, s);
      };
      const b = await SlidesOut({ store, flat: back, one: paint })(n, n.pages, { told: (a, z) => { e.textContent = T(`產生 PowerPoint ${a} / ${z}`, `PowerPoint: page ${a} of ${z}`); } }), a = h("a", { href: URL.createObjectURL(b), download: `${n.title || "AlphaBook"}.pptx` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (x) { oops(x); } finally { e.remove(); }
  };
  const print = async () => {
    for (const old of document.querySelectorAll(".print")) { for (const i of old.children) URL.revokeObjectURL(i.src); old.remove(); }
    const n0 = note;
    if (!n0) return;
    const box = h("div", { class: "print" });
    const end = () => { for (const i of box.children) URL.revokeObjectURL(i.src); box.remove(); };
    try {
      const ids = [...n0.pages];
      for (const id of ids) {
        if (note !== n0) { end(); return; }
        const [c] = await shots([id], n0);
        if (!c || note !== n0) { if (c) c.width = 0; if (note !== n0) { end(); return; } continue; }
        let b;
        try { b = await blobOf(c, "image/jpeg"); } finally { c.width = 0; }
        if (!b || note !== n0) { if (note !== n0) { end(); return; } continue; }
        const i = new Image();
        i.src = URL.createObjectURL(b);
        try { await i.decode(); } catch (e) { URL.revokeObjectURL(i.src); throw e; }
        box.append(i);
      }
      if (note !== n0) { end(); return; }
      document.body.append(box);
      addEventListener("afterprint", end, { once: true });
      window.print();
    } catch (e) {
      removeEventListener("afterprint", end);
      end();
      oops(e);
    }
  };

  const tour = Tour({ T, h, PC, NAME, mem, before: () => { shut(); shutRing(); setWhole(false); if (read) setRead(false); else if (!["pen", "marker"].includes(pen.tool)) setTool("pen"); } });
  const panel = Panels({
    takers: () => takers(), onward: (o) => onward(o), library: (at2) => materials.open(["paper"], useMaterial(at2)),
    tour: tour.start, ai, T, h, btn, icon, menu, shut, pen, keepPen, pick, ask, mark, addPage, pagesOf, twin, turn: turnPage, setPaper, PC, print, pptx: typeof SlidesOut === "function" && pptx,
    mini: (e, p, w) => { mini(e, p); e.style.width = w + "px"; },
    note: () => note, page: () => pages.get(note.pages[nowPage()]), at: nowPage, air: () => air, delPage: (id) => delPages([id]),
    whole: () => setWhole(true), fitWide: () => { wide(); draw(true); }, castOff: () => airOff(),
    getDir: pageDir, setDir: setPageDir, getCoverSingle: coverSingle, setCoverSingle,
    openSettings, soundLabel, soundOn: () => !!+mem.npScratch,
    mirror: () => { setWhole(true); const i = /iPad|iPhone|Macintosh/.test(navigator.userAgent); setTimeout(() => say(i ? T("開啟控制中心，按「螢幕鏡像輸出」", "Open Control Centre → Screen Mirroring") : T("開啟快速設定，選擇投放或 Smart View", "Open quick settings → Cast / Smart View")), 2700); },
    cast: (full) => { if (!air) airOn(); if (air) { air.full = full; airBar(); } },
    wipe: (l) => { if (!l.length) return; drop(); change(pages.get(note.pages[nowPage()]), [], l); say(T("已刪除，按復原可回到原樣", "Deleted. Undo brings it back.")); },
    pdf: async (ids, n) => {
      const n0 = note;
      if (!n0) return;
      const list = ids || [...n0.pages], snap = new Map(pages), extra = new Map();
      try {
        for (const id of list) {
          const p = snap.get(id);
          if (!p) continue;
          for (const s of Object.values(p.items)) if (s.t === "i" && s.f && !extra.has(s.f)) {
            const b = await store.file(n0.id, s.f);
            if (note !== n0) return;
            const m = b ? await bitmap(s.f, b) : null;
            if (note !== n0) { let_go(m); return; }
            if (m) extra.set(s.f, m);
          }
        }
        if (note !== n0) return;
        const drawOne = (c, s) => {
          if (s._edit) return;
          if (s.t === "i") return s.f ? Ink.item(c, s, extra.get(s.f) || null) : undefined;
          return one(c, s);
        };
        const f = await Paper.pdf(ids ? { ...n0, pages: list } : n0, snap, store, drawOne);
        if (note === n0) await give(f, `${n0.title}${n ? ` ${n}` : ""}.pdf`);
      } catch (e) { oops(e); } finally {
        for (const m of extra.values()) let_go(m);
      }
    },
    png: async (n) => { const n0 = note; if (!n0) return; try { const [c] = await shots([n0.pages[n - 1]], n0); if (!c) return; try { const b = await blobOf(c); if (b && note === n0) give(b, `${n0.title} ${n}.png`); } finally { c.width = 0; } } catch (e) { oops(e); } },
    backup: () => Paper.zip(note, pages, store).then((f) => give(f, `${note.title}.noteplus`)).catch(oops),
    canScan: () => typeof Scan !== "undefined", scan: async (at2) => { const [f] = await pick("image/*", false, true); if (f) Scan.open(f, { T, done: (b) => pagesOf([new File([b], "scan.jpg", { type: "image/jpeg" })], at2), cancel: () => {} }); },
    lefty: setLeft,
    goTo: () => $("#where")?.click(),
    trash: async () => { note.trash = Date.now(); touch(); await closeNote(); say(T("已移到垃圾桶", "Moved to the bin")); },
  });

  const give = async (blob, name) => {
    name = name.replace(/[\\/:*?"<>|]/g, "-");
    if (PC) return az.call("files.save_as", { name, data: await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(blob); }) }).catch(oops);
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [f] }) && matchMedia("(pointer:coarse)").matches) return navigator.share({ files: [f] }).catch((e) => { if (e.name !== "AbortError") ready(f); });
    keep(f);
  };
  const keep = (f) => { const a = h("a", { href: URL.createObjectURL(f), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  const ready = (f) => { const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }, h("div", { class: "card", role: "dialog" }, h("b", {}, T("檔案已準備完成", "The file is ready")), h("span", {}, `${f.name} · ${f.size > 1e6 ? (f.size / 1e6).toFixed(1) + " MB" : Math.ceil(f.size / 1e3) + " KB"}`), h("div", { class: "end" }, h("button", { type: "button", onclick: () => { d.remove(); keep(f); } }, T("儲存", "Save")), h("button", { type: "button", class: "main", onclick: () => { d.remove(); navigator.share({ files: [f] }).catch(() => {}); } }, T("分享", "Share"))))); document.body.append(d); };
  const removeNote = (n) => sure(T(`永久刪除「${n.title}」和其中的錄音？此動作無法復原。`, `Delete “${n.title}” and its recordings for good? This cannot be undone.`), T("永久刪除", "Delete for good"), async () => { try { if (note) { note = null; size.disconnect(); clearTimeout(saver); } await store.remove(n.id); library(); } catch (e) { oops(e); } });

  // ───────────────────────── covers, new book & shelf ─────────────────────────
  const TONES = ["#355c7d", "#2f7f79", "#5b7f4b", "#c08a2e", "#b8573a", "#a84d63", "#6a5a94", "#434c5a"];
  const STYLES = [["label", T("題簽", "Title slip")], ["band", T("書腰", "Sleeve")], ["plain", T("素面", "Plain")], ["wave", T("遠山", "Hills")], ["dots", T("灑點", "Specks")], ["check", T("織紋", "Weave")]];
  STYLES.unshift(...Covers.list.map((x) => ["c:" + x.id, T(...x.name)]));
  // A picture of one's own as the cover is kept small inside the note, so that the shelf has it at once.
  const faces = new Map(), face = (u) => { let i = faces.get(u); if (!i) { i = new Image(); i.src = u; faces.set(u, i); if (faces.size > 60) faces.delete(faces.keys().next().value); } return i; };
  const facePic = async (f) => { const b = await createImageBitmap(f), e = document.createElement("canvas"), W = 420, H2 = 560, k = Math.max(W / b.width, H2 / b.height); e.width = W; e.height = H2; const g = e.getContext("2d"); g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H2); g.drawImage(b, (W - b.width * k) / 2, (H2 - b.height * k) / 2, b.width * k, b.height * k); b.close(); const u = e.toDataURL("image/jpeg", 0.84); e.width = 0; return u; };
  const coverOf = (c, w, k = 1.32, name = "") => {
    // A cover that cannot be read is a plain one: one damaged note must not close the whole shelf.
    if (!/^#[0-9a-f]{6}$/i.test(c?.c ?? "")) c = { ...c, c: TONES[0] };
    if (c.s === "pic" && c.pic) {
      const e3 = h("canvas", { width: w * 2, height: Math.round(w * 2 * k) }), q3 = e3.getContext("2d"), i = face(c.pic), put = () => { const W = e3.width, H3 = e3.height, z3 = Math.max(W / i.naturalWidth, H3 / i.naturalHeight); q3.imageSmoothingQuality = "high"; q3.drawImage(i, (W - i.naturalWidth * z3) / 2, (H3 - i.naturalHeight * z3) / 2, i.naturalWidth * z3, i.naturalHeight * z3); if (c.t && name) { q3.fillStyle = "rgba(20,24,30,.55)"; q3.fillRect(0, H3 * 0.8, W, H3 * 0.2); q3.fillStyle = "#fff"; q3.textBaseline = "middle"; q3.font = `600 ${W * 0.085}px system-ui, "Noto Sans TC", "Microsoft JhengHei", sans-serif`; q3.fillText(name, W * 0.07, H3 * 0.9, W * 0.86); } };
      q3.fillStyle = c.c || "#434c5a"; q3.fillRect(0, 0, e3.width, e3.height); if (i.complete && i.naturalWidth) put(); else i.addEventListener("load", put, { once: true }); return e3;
    }
    if (c.s?.startsWith("c:") && Covers.list.some((x) => x.id === c.s.slice(2))) {
      const e2 = h("canvas", { width: w * 2, height: Math.round(w * 2 * k) }), q2 = e2.getContext("2d");
      q2.scale(2, 2); Covers.draw(q2, c.s.slice(2), { w, h: w * k, color: c.c, title: name });
      return e2;
    }
    const e = h("canvas", { width: w * 2, height: Math.round(w * 2 * k) }), q = e.getContext("2d"), H2 = w * k, lite = (a) => `rgba(255,255,255,${a})`, dim = (a) => `rgba(0,0,0,${a})`;
    q.scale(2, 2); q.fillStyle = c.c; q.fillRect(0, 0, w, H2);
    let r = parseInt(c.c.slice(1), 16) || 1; const dice = () => (r = (r * 16807) % 2147483647) / 2147483647;
    q.lineWidth = 0.5;
    for (let i = 0; i < w * 0.9; i++) { q.strokeStyle = i % 2 ? lite(0.07) : dim(0.05); const x = dice() * w, y = dice() * H2, t = dice() * 3, l = 2 + dice() * 7; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); q.stroke(); }
    if (c.s === "wave") for (let i = 0; i < 3; i++) { q.fillStyle = lite(0.1 + i * 0.05); q.beginPath(); q.moveTo(0, H2); for (let x = 0; x <= w; x += 2) q.lineTo(x, H2 * (0.62 + i * 0.12) - Math.abs(Math.sin((x / w) * (2.3 + i) + i * 1.9)) * H2 * (0.15 - i * 0.035)); q.lineTo(w, H2); q.fill(); }
    if (c.s === "dots") { q.fillStyle = lite(0.3); for (let i = 0; i < 70; i++) { const y = dice(); q.beginPath(); q.arc(w * 0.16 + dice() * w * 0.8, H2 * (1 - y * y), w * (0.004 + dice() * 0.012), 0, 7); q.fill(); } }
    if (c.s === "check") { const u = w / 16; q.lineWidth = u * 0.3; for (let y = 0; y * u < H2; y++) for (let x = 0; x < 16; x++) { q.strokeStyle = lite((x + y) % 2 ? 0.15 : 0.07); q.beginPath(); if ((x + y) % 2) { q.moveTo(x * u, (y + 0.5) * u); q.lineTo((x + 0.9) * u, (y + 0.5) * u); } else { q.moveTo((x + 0.5) * u, y * u); q.lineTo((x + 0.5) * u, (y + 0.9) * u); } q.stroke(); } }
    const font = '"Noto Serif TC","Songti TC","PMingLiU",serif', ink = "#2b2620", paper = "#f6efe0", wide2 = /[\u2e80-\u9fff\uac00-\ud7a3\u3040-\u30ff]/, letters = [...name];
    if (c.s === "label") {
      const lw = w * 0.17, lh = H2 * 0.56, x = w * 0.2, y = H2 * 0.08;
      q.fillStyle = dim(0.16); q.fillRect(x + 1, y + 1.5, lw, lh); q.fillStyle = paper; q.fillRect(x, y, lw, lh);
      q.strokeStyle = "#2b262055"; q.lineWidth = 0.7; q.strokeRect(x + 2.2, y + 2.2, lw - 4.4, lh - 4.4);
      q.fillStyle = ink; q.textAlign = "center"; q.textBaseline = "middle";
      if (wide2.test(name)) { const n = letters.slice(0, 9), z2 = Math.min(lw * 0.62, (lh - 14) / n.length); q.font = `600 ${z2}px ${font}`; n.forEach((t, i) => q.fillText(i === 8 && letters.length > 9 ? "…" : t, x + lw / 2, y + 7 + z2 * (i + 0.5))); }
      else if (name) { q.save(); q.translate(x + lw / 2, y + lh / 2); q.rotate(Math.PI / 2); q.font = `600 ${lw * 0.5}px ${font}`; q.fillText(name.length > 18 ? name.slice(0, 17) + "…" : name, 0, 0, lh - 14); q.restore(); }
    }
    if (c.s === "band") { const y = H2 * 0.64, lh = H2 * 0.2; q.fillStyle = dim(0.14); q.fillRect(0, y + 1.5, w, lh); q.fillStyle = paper; q.fillRect(0, y, w, lh); q.fillStyle = c.c; q.fillRect(0, y + lh - 3, w, 1); if (name) { q.fillStyle = ink; q.textAlign = "left"; q.textBaseline = "middle"; const z2 = Math.min(lh * 0.36, w * 0.095); q.font = `600 ${z2}px ${font}`; let t = name; while (t.length > 1 && q.measureText(t).width > w * 0.76) t = t.slice(0, -1); q.fillText(t === name ? t : t.slice(0, -1) + "…", w * 0.17, y + lh * 0.47); } }
    const x = w * 0.075, gap = H2 / 5; q.strokeStyle = lite(0.72); q.lineWidth = Math.max(0.9, w * 0.008);
    q.beginPath(); q.moveTo(x, gap / 2); q.lineTo(x, H2 - gap / 2);
    for (let i = 0; i < 5; i++) { const y = gap * (i + 0.5); q.moveTo(0, y); q.lineTo(x, y); }
    q.moveTo(x, gap / 2); q.lineTo(x, 0); q.moveTo(x, H2 - gap / 2); q.lineTo(x, H2); q.stroke();
    return e;
  };

  // Any cover for one or several notes: ready ones in every colour, or a picture.
  const coverDialog = (ns, done) => {
    const first = ns[0]; let c = { s: "label", c: TONES[0], ...(first.cover || habit.cover) }, off = false;
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }), body = h("form", { class: "book", role: "dialog", "aria-label": T("封面", "Cover"), onsubmit: async (e) => { e.preventDefault(); d.remove(); try { for (const n of ns) { const now = await store.note(n.id); if (!now) continue; now.cover = off ? null : { ...c }; now.updated = Date.now(); if (now.read === n.updated) now.read = now.updated; await store.saveNote(now); } } catch (x) { oops(x); } done(); } });
    const show = () => {
      const top = body.querySelector(".gallery")?.scrollTop || 0, set = (q) => { c = { ...c, ...q }; off = false; show(); };
      fill1(body, h("div", { class: "top" }, btn("close", T("取消", "Cancel"), () => d.remove(), { class: "round" }), h("b", {}, T("封面", "Cover")), h("button", { class: "b round main", title: T("套用", "Apply") }, T("套用", "Apply"))),
        h("div", { class: "setup" }, h("div", { class: "sides" }, h("div", { class: "side on" }, off ? h("span", {}, T("無封面", "No cover")) : coverOf(c, 112, 1.32, first.title))), h("div", { class: "form" },
          h("button", { type: "button", onclick: async () => { const [f] = await pick("image/*", false); if (f) try { set({ s: "pic", pic: await facePic(f) }); } catch { say(T("無法讀取這張圖片", "This picture cannot be read"), true); } } }, T("使用圖片", "Use a picture")),
          c.s === "pic" && h("label", {}, h("span", {}, T("顯示名稱", "Show the name")), h("input", { type: "checkbox", class: "switch", role: "switch", checked: !!c.t, onchange: (e) => set({ t: e.target.checked }) })),
          h("button", { type: "button", class: off ? "on" : "", "aria-pressed": String(off), onclick: () => { off = !off; show(); } }, T("不使用封面", "No cover")))),
        h("div", { class: "gallery" }, h("div", { class: "dots tones" }, TONES.map((q) => colorBtn(q, c.c === q, () => set({ c: q }))), h("label", { class: "dot any", title: T("其他顏色", "Another colour") }, h("input", { type: "color", value: c.c, onchange: (e) => set({ c: e.target.value }) }))),
          h("div", { class: "tiles" }, STYLES.map(([k, w]) => h("button", { type: "button", class: !off && c.s === k ? "on" : "", "aria-pressed": String(!off && c.s === k), onclick: () => { const { pic, t, ...rest } = c; c = { ...rest, s: k }; off = false; show(); } }, coverOf({ ...c, s: k }, 104, 1.32, first.title), h("small", {}, w))))));
      body.querySelector(".gallery").scrollTop = top;
    };
    show(); d.append(body); document.body.append(d);
  };
  const PAGE = [["a4", "A4"], ["pad", T("平板 4:3", "Tablet 4:3")], ["letter", "Letter"], ["wide", T("寬版 16:10", "Wide 16:10")]];
  const habit = { paper: "lines", tint: Ink.TINT.cream, size: "a4", turn: false, covered: true, cover: { s: "label", c: TONES[0] }, ...safeJson(mem.npNew, {}) };
  const measure = (o) => { const q = [...Ink.SIZES[o.size]]; return o.turn ? q.reverse() : q; };
  const today = () => { const d = new Date(); return `${T("筆記", "Note")} ${d.getMonth() + 1}-${d.getDate()}`; };

  const newBook = () => {
    let tab = "paper", o = { ...habit, cover: { ...habit.cover } };
    const name = h("input", { placeholder: today(), "aria-label": T("名稱", "Name"), maxlength: 80 }), d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }), body = h("form", { class: "book", role: "dialog", "aria-label": T("新筆記本", "New notebook"), onsubmit: (e) => { e.preventDefault(); d.remove(); Object.assign(habit, o); mem.npNew = JSON.stringify(habit); create(name.value.trim()); } });
    const show = () => {
      const S = measure(o), top = body.querySelector(".gallery")?.scrollTop || 0;
      const pickOne = (key, l, on, set) => h("select", { "aria-label": key, onchange: (e) => { set(e.target.value); show(); } }, l.map(([v, w]) => h("option", { value: v, selected: String(on) === String(v) }, w)));
      const card = (k, w, e, n) => h("button", { type: "button", class: "side" + (tab === k ? " on" : ""), "aria-pressed": String(tab === k), onclick: () => { tab = k; show(); } }, h("small", {}, w), e, h("span", {}, n));
      fill1(body, h("div", { class: "top" }, btn("close", T("取消", "Cancel"), () => d.remove(), { class: "round" }), h("b", {}, T("新筆記本", "New notebook")), h("button", { class: "b round main", title: T("建立", "Create") }, T("建立", "Create"))),
        h("div", { class: "setup" }, h("div", { class: "sides" }, o.covered && card("cover", T("封面", "Cover"), coverOf(o.cover, 92, 1.32, name.value.trim() || today()), STYLES.find((x) => x[0] === o.cover.s)[1]), card("paper", T("紙張", "Paper"), sheetOf({ paper: o.paper, tint: o.tint, size: S }, S[0] > S[1] ? 122 : 92), NAMES[o.paper])), h("div", { class: "form" }, h("label", {}, h("span", {}, T("名稱", "Name")), name), h("label", {}, h("span", {}, T("封面", "Cover")), h("input", { type: "checkbox", class: "switch", role: "switch", checked: o.covered, onchange: (e) => { o.covered = e.target.checked; tab = o.covered ? "cover" : "paper"; show(); } })), h("label", {}, h("span", {}, T("尺寸", "Size")), pickOne(T("尺寸", "Size"), PAGE, o.size, (v) => { o.size = v; })), h("label", {}, h("span", {}, T("方向", "Direction")), pickOne(T("方向", "Direction"), [["false", T("直向", "Upright")], ["true", T("橫向", "Sideways")]], o.turn, (v) => { o.turn = v === "true"; })), h("label", { class: "tints" }, h("span", {}, T("紙張顏色", "Paper colour")), h("div", { class: "dots" }, Object.values(Ink.TINT).map((c) => colorBtn(c, o.tint === c, () => { o.tint = c; tab = "paper"; show(); })))))),
        h("div", { class: "gallery" }, tab === "cover" ? [h("div", { class: "dots tones" }, TONES.map((c) => colorBtn(c, o.cover.c === c, () => { o.cover.c = c; show(); })), h("label", { class: "dot any", title: T("其他顏色", "Another colour") }, h("input", { type: "color", value: o.cover.c, onchange: (e) => { o.cover.c = e.target.value; show(); } }))), h("div", { class: "tiles" }, STYLES.map(([k, w]) => h("button", { type: "button", class: o.cover.s === k ? "on" : "", "aria-pressed": String(o.cover.s === k), onclick: () => { o.cover.s = k; show(); } }, coverOf({ ...o.cover, s: k }, 104, 1.32, name.value.trim() || today()), h("small", {}, w))))] : [[T("基本", "Basic"), papersList.slice(0, 5)], [T("學習與計畫", "Learning and planning"), papersList.slice(5)]].map(([w, l]) => [h("h3", {}, w), h("div", { class: "tiles" }, l.map(([k, n]) => h("button", { type: "button", class: o.paper === k ? "on" : "", "aria-pressed": String(o.paper === k), onclick: () => { o.paper = k; show(); } }, sheetOf({ paper: k, tint: o.tint, size: S }, S[0] > S[1] ? 138 : 104), h("small", {}, n))))]).flat()));
      body.querySelector(".gallery").scrollTop = top;
    };
    show(); d.append(body); document.body.append(d); if (!matchMedia("(pointer:coarse)").matches) name.focus();
  };

  // Folder dialogs (create, recolor, move picker, delete asking what to do with contents)
  const newFolderDialog = () => {
    let color = Folders.COLORS[0];
    const inp = h("input", { placeholder: T("資料夾名稱", "Folder name"), "aria-label": T("資料夾名稱", "Folder name"), maxlength: 60 });
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() });
    const form = h("form", { class: "card", role: "dialog", onsubmit: async (e) => {
      e.preventDefault();
      const name = inp.value.trim();
      if (!name) return;
      d.remove();
      Folders.create(folders, name, folderId, color);
      await saveAllFolders(folders);
      library();
    } });
    const render = () => fill1(form,
      h("b", {}, T("新增資料夾", "New folder")),
      inp,
      h("div", { class: "dots" }, Folders.COLORS.map((c) => colorBtn(c, c === color, () => { color = c; render(); }))),
      h("div", { class: "end" },
        h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")),
        h("button", { class: "main" }, T("建立", "Create"))));
    render(); d.append(form); document.body.append(d); inp.focus();
  };

  const recolorFolderDialog = (f) => {
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("div", { class: "card", role: "dialog" },
        h("b", {}, T(`更換「${f.name}」顏色`, `Colour of “${f.name}”`)),
        h("div", { class: "dots" }, Folders.COLORS.map((c) => colorBtn(c, c === f.color, async () => { d.remove(); Folders.recolor(folders, f.id, c); await saveAllFolders(folders); library(); }))),
        h("div", { class: "end" }, h("button", { type: "button", onclick: () => d.remove() }, T("關閉", "Close")))));
    document.body.append(d);
  };

  const deleteFolderDialog = (f) => {
    const count = Folders.countIn(folders, notes, f.id);
    const hasKids = Folders.childrenOf(folders, f.id).length > 0;
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("div", { class: "card", role: "alertdialog" },
        h("b", {}, T(`刪除資料夾「${f.name}」？`, `Delete folder “${f.name}”?`)),
        h("p", {}, count || hasKids
          ? T(`裡面有 ${count} 份筆記。要怎麼處理裡面的內容？`, `Contains ${count} note(s). What should happen to its contents?`)
          : T("這個資料夾是空的，確定刪除嗎？", "This folder is empty. Delete it?")),
        h("div", { class: "end col-end" },
          h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")),
          (count || hasKids) && h("button", { type: "button", onclick: async () => {
            d.remove();
            const res = Folders.remove(folders, notes, f.id, "moveUp");
            await saveAllFolders(res.folders);
            for (const n of res.touchedNotes) await store.saveNote(n).catch(() => {});
            if (folderId === f.id) folderId = f.parentId || null;
            library();
          } }, T("保留內容移到上一層", "Keep contents (move up)")),
          h("button", { type: "button", class: "main warn", onclick: async () => {
            d.remove();
            const res = Folders.remove(folders, notes, f.id, "deleteAll");
            await saveAllFolders(res.folders);
            for (const n of res.touchedNotes) await store.saveNote(n).catch(() => {});
            if (folderId === f.id) folderId = f.parentId || null;
            library();
          } }, count || hasKids ? T("連同筆記移到垃圾桶", "Move contents to bin") : T("刪除資料夾", "Delete folder")))));
    document.body.append(d);
  };

  const pickFolderDialog = (title, excludeId, onSelect) => {
    const ban = [].concat(excludeId || []);
    const rows = [h("button", { type: "button", class: "row", onclick: () => { d.remove(); onSelect(null); } }, icon("book"), h("span", {}, T("最外層（所有筆記）", "Root (All notes)")))];
    const walk = (pid, depth) => {
      for (const f of Folders.childrenOf(folders, pid)) {
        if (ban.some((id) => f.id === id || Folders.isDescendant(folders, id, f.id))) continue;
        rows.push(h("button", { type: "button", class: "row", style: `padding-left:${14 + depth * 18}px`, onclick: () => { d.remove(); onSelect(f.id); } },
          h("i", { class: "fld-dot", style: `--fc:${f.color}` }), h("span", {}, f.name)));
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() },
      h("div", { class: "card read", role: "dialog" },
        h("div", { class: "top" }, h("b", {}, title), btn("close", T("關閉", "Close"), () => d.remove())),
        h("div", { class: "group2 many" }, rows)));
    document.body.append(d);
  };

  const TOUCH = (!!window.BookApp?.keep && !BookApp.pc) || matchMedia("(pointer:coarse)").matches;
  const badge = () => h("span", { class: "pick-badge", "aria-hidden": "true" }, icon("check"));
  const packed = async (n, pdf) => {
    const m = new Map(), mine = [];
    for (const p of n.pages) m.set(p, (await store.page(n.id, p)) || { ...Ink.page(), id: p });
    if (!pdf) return Paper.zip(n, m, store);
    try {
      for (const f of new Set([...m.values()].flatMap((p) => Object.values(p.items).filter((x) => x.t === "i").map((x) => x.f)))) if (!pics.get(f)) { const b = await store.file(n.id, f); pics.set(f, b ? await bitmap(f, b) : null); mine.push(f); }
      return await Paper.pdf(n, m, store, one);
    } finally { for (const f of mine) { let_go(pics.get(f)); pics.delete(f); } }
  };
  const giveAll = async (l, pdf) => {
    say(T("正在準備檔案…", "Preparing the files…"));
    const used = new Set(), files = [];
    for (const n of l) { let w = n.title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 80) || "AlphaBook", k = 2; const w0 = w; while (used.has(w)) w = `${w0} ${k++}`; used.add(w); const b = await packed(n, pdf); files.push(new File([b], `${w}.${pdf ? "pdf" : "noteplus"}`, { type: b.type || (pdf ? "application/pdf" : "application/zip") })); }
    if (files.length === 1) return give(files[0], files[0].name);
    if (!pdf) {
      const inner = await Promise.all(files.map(async (f, i) => [[...(l[i].folderId ? Folders.pathName(folders, l[i].folderId) : "").split("/").filter(Boolean).map((w) => w.replace(/[\\/:*?"<>|]/g, "-")), f.name].join("/"), new Uint8Array(await f.arrayBuffer())])), d = new Date(), p2 = (v) => String(v).padStart(2, "0");
      return give(Paper.bundle(inner), `AlphaBook ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}.zip`);
    }
    if (navigator.canShare?.({ files }) && matchMedia("(pointer:coarse)").matches) try { return await navigator.share({ files }); } catch (e) { if (e?.name === "AbortError") return; }
    for (const f of files) await (PC ? give(f, f.name) : keep(f));
  };
  const twinNote = async (n) => {
    const t = { ...n, id: Ink.id(), title: n.title + T("（複本）", " (copy)"), created: Date.now(), updated: Date.now() };
    for (const p of n.pages) { const q = await store.page(n.id, p); if (q) await store.savePage(t.id, q); }
    for (const f of await store.files(n.id)) { const b = await store.file(n.id, f); if (b) await store.putFile(t.id, f, b); }
    await store.saveNote(t);
  };
  const undoable = (w, fn) => { document.querySelector(".say.can")?.remove(); const e = h("div", { class: "say can", role: "status" }, h("span", {}, w), h("button", { type: "button", onclick: () => { e.remove(); fn(); } }, T("復原", "Undo"))); document.body.append(e); setTimeout(() => e.remove(), 6000); };
  const n0kind = (n) => ["paint", "doc", "board"].includes(n?.kind);
  const pickActs = (keys) => {
    const ns = keys.filter((k) => k[0] === "n").map((k) => notes.find((n) => n.id === k.slice(2))).filter(Boolean), fs = keys.filter((k) => k[0] === "f").map((k) => Folders.byId(folders, k.slice(2))).filter(Boolean), all = ns.length + fs.length;
    const run = (fn) => async (b) => { try { if ((await fn(b)) !== false) { picks.end(); await library(); } } catch (e) { oops(e); await library(); } };
    const inside = new Set(fs.flatMap((f) => [f.id, ...Folders.descendantIds(folders, f.id)])), deep = [...ns, ...notes.filter((n) => !n.trash && inside.has(n.folderId) && !ns.includes(n))];
    const open1 = async () => !canLock() || !deep.some((n) => n.lock) || (await unlock(deep.find((n) => n.lock).title));
    const saveAll = async (f) => { for (const n of ns) { f(n); n.updated = Date.now(); await store.saveNote(n); } };
    if (shelf === "bin") return [
      ["undo", T("還原", "Restore"), run(() => saveAll((n) => { n.trash = 0; }))],
      ["bin", T("永久刪除", "Delete for good"), () => sure(T(`永久刪除 ${ns.length} 份筆記？此動作無法復原。`, `Delete ${ns.length} note(s) for good? This cannot be undone.`), T("永久刪除", "Delete for good"), run(async () => { for (const n of ns) await store.remove(n.id); })), { warn: true }],
    ];
    const stars = ns.length > 0 && ns.every((n) => n.star), locks = ns.length > 0 && ns.every((n) => n.lock), plain = ns.length > 0 && !fs.length;
    return [
      ["folder", T("移動", "Move"), () => pickFolderDialog(T(`移動 ${all} 個項目到…`, `Move ${all} item(s) to…`), fs.map((f) => f.id), run(async (fid) => {
        for (const n of ns) { Folders.moveNote(folders, n, fid); n.updated = Date.now(); await store.saveNote(n); }
        if (fs.length) { const l = new Set(); for (const f of fs) { const r = Folders.moveFolder(folders, notes, f.id, fid); if (r.ok) for (const n of r.touched) l.add(n); } await saveAllFolders(folders); for (const n of l) await store.saveNote(n); }
      }))],
      ["star", stars ? T("取消最愛", "Unfavourite") : T("最愛", "Favourite"), run(() => saveAll((n) => { n.star = !stars; })), { off: !plain }],
      canLock() && ["lock", locks ? T("解除上鎖", "Unlock") : T("上鎖", "Lock"), run(async () => { if (!(await unlock(ns[0].title))) return false; await saveAll((n) => { n.lock = !locks; if (!locks) n.words = ""; }); }), { off: !plain }],
      ["share", T("分享", "Share"), (b) => menu(b, plain && ns.every((n) => !n.kind) && row("print", "PDF", run(async () => { if (!(await open1())) return false; await giveAll(ns, true); })), row("save", T("備份檔", "Backup file"), run(async () => { if (!(await open1())) return false; await giveAll(deep, false); }))), { off: !deep.length, pop: true }],
      digest && ["spark", T("整理成筆記", "Make a note of this"), async () => { const n = ns[0]; picks.end(); if (await open1()) digest.open(n); }, { off: !(all === 1 && plain && !n0kind(ns[0])) }],
      ["bin", T("刪除", "Delete"), async (b) => {
        if (fs.length === 1 && !ns.length) return deleteFolderDialog(fs[0]);
        const go2 = run(async () => {
          if (!(await open1())) return false;
          const now = Date.now(), ids = ns.map((n) => n.id); await saveAll((n) => { n.trash = now; });
          if (fs.length) { let l = folders; const t = new Set(); for (const f of fs) { const r = Folders.remove(l, notes, f.id, "deleteAll"); l = r.folders; for (const n of r.touchedNotes) t.add(n); } await saveAllFolders(l); for (const n of t) await store.saveNote(n); }
          else undoable(T(`${ids.length} 份筆記已移到垃圾桶`, `${ids.length} note(s) moved to the bin`), async () => { for (const id of ids) { const n = await store.note(id); if (n) await store.saveNote({ ...n, trash: 0 }); } if (!note) library(); });
        });
        if (fs.length) sure(T(`刪除 ${fs.length} 個資料夾？裡面的筆記會移到垃圾桶。`, `Delete ${fs.length} folder(s)? Their notes go to the bin.`), T("刪除", "Delete"), go2); else await go2(b);
      }, { warn: true }],
      ["more", T("更多", "More"), (b) => { const n = ns[0], f = fs[0]; menu(b,
        all === 1 && row("text", T("重新命名", "Rename"), () => ask(n ? T("筆記名稱", "Name of the note") : T("資料夾名稱", "Folder name"), (n || { title: f.name }).title, run(async (t) => { if (!t) return false; if (n) await saveAll((x) => { x.title = t; }); else { const l = Folders.rename(folders, notes, f.id, t); await saveAllFolders(folders); if (Array.isArray(l)) for (const x of l) await store.saveNote(x); } }))),
        plain && row("copy", T("建立複本", "Duplicate"), run(async () => { if (!(await open1())) return false; for (const x of ns) await twinNote(x); })),
        plain && row("book", T("更換封面", "Change the cover"), () => coverDialog(ns, () => { picks.end(); library(); })),
        all === 1 && f && row("spark", T("更換顏色", "Change colour"), () => { picks.end(); recolorFolderDialog(f); })); }, { pop: true, off: !(all === 1 || plain) }],
    ];
  };
  const picks = Pick({ T, h, icon, menu, shut, app, acts: pickActs, changed: () => {} });
  const eye = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { eye.unobserve(x.target); const f = x.target.due; x.target.due = null; f?.(); } }, { rootMargin: "300px" });
  const sight = (e, f) => { e.due = f; eye.observe(e); };
  // Covers are drawn when they come near the screen and given back when they are far: a shelf of some
  // hundred notes would hold hundreds of megabytes of pictures otherwise.
  const far = (n) => { const e = h("canvas", { width: 3, height: 4, style: `background:${/^#[0-9a-f]{6}$/i.test(n.cover.c ?? "") ? n.cover.c : TONES[0]}` }); e.of = n; near2.observe(e); return e; };
  const near2 = new IntersectionObserver((l) => {
    for (const x of l) {
      const e = x.target, n = e.of;
      if (!e.isConnected) { if (e.drawn) { near2.unobserve(e); e.width = 0; } continue; }
      if (x.isIntersecting === !!e.drawn) continue;
      near2.unobserve(e);
      if (x.isIntersecting) { const c = coverOf(n.cover, 170, 4 / 3, n.title); c.of = n; c.drawn = true; e.replaceWith(c); near2.observe(c); }
      else { e.replaceWith(far(n)); e.width = 0; }
    }
  }, { rootMargin: "400px", scrollMargin: "400px" });

  const Index = (() => {
    let busy = false;
    const wants = (n) => !n.trash && n.kind !== "paint" && n.kind !== "doc" && n.read !== n.updated, calm = () => !note && !document.hidden && !easel.live;
    const oneNote = async (n, pens) => {
      let t = "";
      for (const id of n.pages.slice(0, 80)) {
        if (!calm()) return;
        const p = await store.page(n.id, id); if (!p) continue;
        const l = Ink.order(p);
        t += l.filter((s) => (s.t === "x" && s.text) || s.word).map((s) => (s.text || s.word) + "\n").join("") + (await Paper.words(p, store, n).catch(() => "")) + "\n";
        if (pens && l.some((s) => s.t === "s" && s.k !== "marker" && s.k !== "tape")) t += (await Reader.lines(l).catch(() => [])).map((x) => x.text).join("\n") + "\n";
        if (t.length > 60000) break;
        await new Promise((ok) => setTimeout(ok, 30));
      }
      const now = await store.note(n.id); if (!now || now.updated !== n.updated || !calm()) return;
      Object.assign(now, { words: t.slice(0, 60000).trim(), read: now.updated }); await store.saveNote(now);
      Object.assign(n, { words: now.words, read: now.read }); return true;
    };
    const run = async (then = () => {}) => { if (busy || !(ai.is("find") || ai.is("sort"))) return; busy = true; let k = 0; try { const pens = await hasReader(await Store.kit.state().catch(() => null)); for (const n of notes.filter(wants)) { if (!calm()) break; if (await oneNote(n, pens)) k++; } if (k) then(); } catch {} finally { busy = false; if (!note) Reader.rest(); } };
    return { run };
  })();

  // The book is taken from the shelf, opened, and laid back closed; both are drawn over the whole window.
  const inAir = () => {
    const e = h("div", { class: "air-book" });
    document.body.append(e);
    return [e, Book.create({ stage: e, dpr: () => Math.min(devicePixelRatio || 1, 1.5), reduced: still2, shade: () => ({ paper: tintNow() }) })];
  };
  const boxOf = (e) => { const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; };
  const asCanvas = (e) => {
    const s = e?.querySelector("canvas, img");
    if (!s) return null;
    const isImg = s.tagName === "IMG";
    const w = isImg ? (s.complete ? s.naturalWidth : 0) : s.width;
    const ht = isImg ? (s.complete ? s.naturalHeight : 0) : s.height;
    if (!w || !ht) return null;
    const c = document.createElement("canvas"), g2 = c.getContext("2d");
    c.width = w; c.height = ht;
    try { g2.drawImage(s, 0, 0); } catch { c.width = 0; return null; }
    return c;
  };
  const pageNow = () => {
    const f = onView(nowPage());
    if (!f || !f.img || !f.img.width || !f.img.height) return null;
    const o = stage.getBoundingClientRect();
    const c = document.createElement("canvas"), k = Math.min(devicePixelRatio || 1, 1.5);
    c.width = Math.max(1, Math.round(f.rect.w * k)); c.height = Math.max(1, Math.round(f.rect.h * k));
    c.getContext("2d").drawImage(f.img, 0, 0, c.width, c.height);
    return { page: c, rect: { ...f.rect, x: f.rect.x + o.left, y: f.rect.y + o.top }, tint: tintNow() };
  };
  const flyBook = (e, { cover, page, at, rect, tint, open }) => new Promise((done) => {
    if (!(rect.w > 0 && rect.h > 0 && at.w > 0 && at.h > 0)) { done(); return; }
    const paper = tint || Ink.TINT.cream || "#f6f1e6";
    const dx = at.x - rect.x, dy = at.y - rect.y, sx = at.w / rect.w, sy = at.h / rect.h;
    const closedT = `translate3d(${dx}px,${dy}px,0) scale3d(${sx},${sy},${sx})`, openT = "translate3d(0,0,0) scale3d(1,1,1)";
    const wrap = h("div", { style: "position:fixed;inset:0;perspective:2600px;perspective-origin:50% 50%;pointer-events:none" });
    const bk = h("div", { style: `position:fixed;left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;transform-origin:0 0;transform-style:preserve-3d;will-change:transform` });
    page.style.cssText = "width:100%;height:100%;display:block";
    cover.style.cssText = "width:100%;height:100%;display:block";
    const pg = h("div", { style: `position:absolute;inset:0;background:${paper};box-shadow:0 10px 28px rgba(0,0,0,.18);transform:translateZ(-2px)` }, page);
    const leaf2 = h("div", { style: "position:absolute;inset:0;transform-origin:0 50%;transform-style:preserve-3d;will-change:transform,opacity" });
    const front = h("div", { style: `position:absolute;inset:0;background:${paper};backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:translateZ(1px)` }, cover);
    const inside = h("div", { style: `position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.05),rgba(0,0,0,.09) 86%,rgba(0,0,0,.15)),${paper};backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:rotateY(180deg) translateZ(1px)` });
    leaf2.append(front, inside);
    bk.append(pg, leaf2);
    wrap.append(bk);
    e.append(wrap);
    const dur = 620, ease = "cubic-bezier(.22,.82,.25,1)";
    const a1 = bk.animate([{ transform: open ? closedT : openT }, { transform: open ? openT : closedT }], { duration: dur, easing: ease, fill: "forwards" });
    const a2 = leaf2.animate([{ transform: open ? "rotateY(0deg)" : "rotateY(-178deg)" }, { transform: open ? "rotateY(-178deg)" : "rotateY(0deg)" }], { duration: dur, easing: ease, fill: "forwards" });
    const a3 = leaf2.animate(open ? [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }] : [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 1 }], { duration: dur, easing: "linear", fill: "forwards" });
    let fin = false;
    const stop2 = () => { if (fin) return; fin = true; clearTimeout(t); done(); };
    const t = setTimeout(stop2, dur + 200);
    Promise.all([a1.finished, a2.finished, a3.finished]).then(stop2, stop2);
  });
  const openBook = async (id, tileEl, face) => {
    const locked = canLock() && notes.find((n) => n.id === id)?.lock;
    const cover = locked || still2() || document.hidden ? null : asCanvas(face || tileEl), at2 = cover && boxOf(tileEl);
    if (!cover || !at2.w || !at2.h) { if (cover) cover.width = 0; return openNote(id); }
    const [e, air2] = inAir(), shut2 = h("div", { class: "air-cover", style: `left:${at2.x}px;top:${at2.y}px;width:${at2.w}px;height:${at2.h}px` }, cover);
    e.append(h("style", {}, ".easel .stage{visibility:hidden!important}"), shut2);
    stage.style.opacity = "0";
    let f = null, stopT = 0;
    const end = () => { clearTimeout(stopT); air2.stop(); stage.style.opacity = ""; e.remove(); cover.width = 0; if (f?.page) f.page.width = 0; };
    try {
      await openNote(id);
      await new Promise((ok) => { let n = 0, was = 0, done = false; const t0 = performance.now(), tick = (t) => { if (done) return; n = was && t - was < 34 ? n + 1 : 0; was = t; if (n > 1 || performance.now() - t0 > 450) { done = true; ok(); } else requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(() => { if (!done) { done = true; ok(); } }, 700); });
      f = !document.hidden && note?.id === id && !easel.live && !isBoard() && pageNow();
      if (!f) {
        if (easel.live) {
          const c = $(".easel .stage"), o = c && c.getBoundingClientRect();
          if (o && o.width > 0 && o.height > 0 && !document.hidden) {
            const tx = at2.x + at2.w / 2 - o.left - o.width / 2, ty = at2.y + at2.h / 2 - o.top - o.height / 2, sc = Math.min(at2.w / o.width, at2.h / o.height);
            const a = c.animate([{ transform: `translate3d(${tx}px,${ty}px,0) scale(${sc})` }, { transform: "translate3d(0,0,0) scale(1)" }], { duration: 300, easing: "cubic-bezier(.22,.8,.28,1)", fill: "both" });
            a.finished.finally(() => a.cancel()).catch(() => {});
          }
        } else if (isBoard() && !document.hidden) {
          const o = stage.getBoundingClientRect();
          if (o.width > 0 && o.height > 0) {
            const tx = at2.x + at2.w / 2 - o.left - o.width / 2, ty = at2.y + at2.h / 2 - o.top - o.height / 2, sc = Math.min(at2.w / o.width, at2.h / o.height);
            const a = stage.animate([{ transform: `translate3d(${tx}px,${ty}px,0) scale(${sc})`, opacity: 0 }, { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }], { duration: 280, easing: "cubic-bezier(.22,.8,.28,1)", fill: "both" });
            a.finished.finally(() => a.cancel()).catch(() => {});
          }
        }
        end();
        return;
      }
      shut2.remove();
      await flyBook(e, { cover, page: f.page, at: at2, rect: f.rect, tint: f.tint, open: true });
      stage.style.opacity = "";
      await new Promise((r) => requestAnimationFrame(r));
      end();
    } catch (x) {
      end();
      throw x;
    }
  };
  const flow = async (fn, e) => {
    const still2 = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || still2 || document.hidden) return fn();
    if (e) e.style.viewTransitionName = "book";
    const v = document.startViewTransition(async () => { if (e) e.style.viewTransitionName = ""; await fn(); const s = $(".stage"); if (e && s) s.style.viewTransitionName = "book"; });
    await v.updateCallbackDone.catch((x) => { throw x; });
    v.finished.finally(() => { const s = $(".stage"); if (s) s.style.viewTransitionName = ""; }).catch(() => {});
  };

  const sorting = (l) => {
    shut();
    const names = [...new Set([...folders.map((f) => Folders.pathName(folders, f.id)), ...l.map((x) => x.folder)].filter(Boolean))].sort();
    const pick2 = l.map(() => true), d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }), goBtn = h("button", { class: "main" });
    const count = () => { const n = pick2.filter(Boolean).length; goBtn.textContent = T(`移動 ${n} 則`, `Move ${n}`); goBtn.disabled = !n; };
    const rows = l.map((x, i) => h("label", { class: "row sorts" }, h("input", { type: "checkbox", checked: true, onchange: (e) => { pick2[i] = e.target.checked; count(); } }), h("span", {}, x.note.title, x.why && h("small", {}, x.why)), icon("goto"), h("input", { class: "into", list: "np-folders", value: x.folder, maxlength: 60, "aria-label": T(`「${x.note.title}」的資料夾`, `Folder of “${x.note.title}”`), oninput: (e) => { x.folder = e.target.value.trim(); } })));
    d.append(h("form", { class: "card read", role: "dialog", "aria-label": T("自動分類", "Sort my notes"), onsubmit: async (e) => {
      e.preventDefault(); goBtn.disabled = true;
      try {
        for (const [i, x] of l.entries()) if (pick2[i] && x.folder) {
          const target = Folders.ensurePath(folders, x.folder);
          const n = await store.note(x.note.id);
          if (n && target) { Folders.moveNote(folders, n, target.id); n.updated++; n.read = n.updated; await store.saveNote(n); }
        }
        await saveAllFolders(folders);
      } catch (x) { oops(x); }
      d.remove(); flow(library);
    } }, h("div", { class: "top" }, h("b", {}, T("自動分類", "Sort my notes")), btn("close", T("關閉", "Close"), () => d.remove())), h("datalist", { id: "np-folders" }, names.map((n) => h("option", { value: n }))), h("div", { class: "group2 many" }, rows), h("small", {}, T("在裝置上依標題與內容判斷。", "Judged on this device by title and content.")), h("div", { class: "end" }, h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")), goBtn)));
    count(); document.body.append(d);
  };

  const shown = { order: "changed", size: "large", kind: "all", ...safeJson(mem.npView, {}) };
  const ORDER = { changed: (a, b) => b.updated - a.updated, made: (a, b) => b.created - a.created, name: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }) };
  const lookMenu = (at2) => {
    const box = h("div", {}), part = (w, k, l) => [h("div", { class: "cap2" }, w), h("div", { class: "papers" }, l.map(([v, t]) => h("button", { type: "button", class: shown[k] === v ? "on" : "", "aria-pressed": String(shown[k] === v), onclick: () => { shown[k] = v; mem.npView = JSON.stringify(shown); show(); flow(library); } }, t)))];
    const show = () => fill1(box, part(T("排序", "Order"), "order", [["changed", T("修改時間", "Changed")], ["made", T("建立時間", "Made")], ["name", T("名稱", "Name")]]), part(T("大小", "Size"), "size", [["large", T("大", "Large")], ["small", T("小", "Small")], ["list", T("清單", "List")]]), part(T("顯示", "Show"), "kind", [["all", T("全部", "All")], ["note", T("手寫", "Handwritten")], ["paint", T("繪圖", "Paintings")]]));
    show(); menu(at2, h("div", { class: "head2" }, h("b", {}, T("檢視", "View"))), box);
  };

  let shelf = "all";
  let calm1 = false;
  const deskPic = async (n) => {
    if (n.lock && !n.cover) return null;
    const W2 = 240, c = h("canvas"), q = c.getContext("2d"), fitTo = (w, k) => { const f = Math.min(W2 / w, 320 / k); c.width = Math.round(w * f); c.height = Math.round(k * f); return f; };
    if (n.cover) { if (n.cover.pic) await face(n.cover.pic).decode().catch(() => {}); const o = coverOf(n.cover, 120, 4 / 3, n.title); fitTo(o.width, o.height); q.drawImage(o, 0, 0, c.width, c.height); return c; }
    if (n.thumb) { const i = new Image(); i.src = n.thumb; await i.decode(); fitTo(i.width, i.height); q.drawImage(i, 0, 0, c.width, c.height); return c; }
    const p = await store.page(n.id, n.pages[0]); if (!p) return null; const f = fitTo(...p.size); q.scale(f, f); Ink.paper(q, p);
    if (p.bg) { const m = await Paper.render(p, f, store, n); if (m) { q.drawImage(m, 0, 0, ...p.size); let_go(m); } }
    for (const s of Ink.order(p)) { let m = null; if (s.t === "i") m = await store.file(n.id, s.f).then((b) => bitmap(s.f, b)).catch(() => null); Ink.item(q, s, m); if (m) let_go(m); }
    return c;
  };
  const desk2 = Desk({ app: window.BookApp, mem, when, draw: deskPic });
  // Asked for on the home screen or at the icon.
  window.appDo = async (what, id) => {
    try {
      shut(); welcome?.hide(); document.querySelectorAll(".veil").forEach((e) => e.remove());
      if (what === "open") {
        if (note?.id === id) return;
        const n = await store.note(id);
        if (!n || n.trash) return say(T("這份筆記已不在", "This note is no longer there"), true);
        if (easel.live) await easel.live.leave();
        if (note) await closeNote();
        await openNote(id);
        return;
      }
      folderId = null;
      if (what === "type" && words.live) return void (await createText());
      if (easel.live) await easel.live.leave();
      if (note) await closeNote();
      if (what === "type") await createText(); else if (what === "board") await createBoard(); else if (what === "paint") artMenu(); else if (what === "photo") photo(); else { await create(); if (what === "ink" && note) { await paperText?.end(); setTool("pen"); } if (what === "voice" && note) rec.start().catch(noMic); }
    } catch (e) { oops(e); }
  };
  const library = async () => {
    const calm = calm1; calm1 = false; free1 = null; window.BookApp?.secure?.(false);
    updateDevice();
    app.className = calm ? "shelf calm" : "shelf";
    try { notes = (await store.list()).sort(ORDER[shown.order] || ORDER.changed); } catch (e) { notes = []; oops(e); }
    await loadFolders();
    await migrateFoldersIfNeeded(notes);
    if (folderId && !Folders.byId(folders, folderId)) folderId = null;

    const kept = notes.filter((n) => !n.trash);
    if (window.BookApp?.desk) { const l = notes; setTimeout(() => { if (!note) desk2.tell(l); }, 900); }
    const list = h("div", { class: "grid " + shown.size });
    const put = async (n) => { try { n.updated = Date.now(); await store.saveNote(n); } catch (e) { oops(e); } library(); };

    const moveNoteToFolder = async (noteId, targetFid) => {
      const n = notes.find((x) => x.id === noteId);
      if (!n) return;
      Folders.moveNote(folders, n, targetFid);
      n.updated = Date.now();
      await store.saveNote(n).catch(oops);
      library();
    };

    const folderTile = (f) => {
      const cnt = Folders.countIn(folders, kept, f.id);
      const subCnt = Folders.childrenOf(folders, f.id).length;
      const card = h("div", {
        class: "note folder-card", "data-key": "f:" + f.id,
        style: `--fc:${f.color}`,
        ondragover: (e) => { e.preventDefault(); card.classList.add("drop-over"); },
        ondragleave: () => card.classList.remove("drop-over"),
        ondrop: async (e) => {
          e.preventDefault(); e.stopPropagation(); card.classList.remove("drop-over");
          const nid = e.dataTransfer?.getData("text/x-note-id");
          if (nid) await moveNoteToFolder(nid, f.id);
        },
      },
        h("button", { type: "button", class: "folder-hit cover", "aria-label": f.name, onclick: () => { shelf = "all"; folderId = f.id; library(); } },
          h("i", { class: "fold-back" }), h("i", { class: "fold-front" }), badge()),
        h("div", { class: "cap" },
          h("b", {}, f.name),
          h("small", {}, [T(`${cnt} 個項目`, `${cnt} items`), subCnt ? T(`${subCnt} 個資料夾`, `${subCnt} folders`) : ""].filter(Boolean).join(" · ")),
        !TOUCH && btn("more", T("資料夾選單", "Folder menu"), (ev) => {
          ev.stopPropagation();
          menu(ev.currentTarget,
            row("text", T("重新命名", "Rename"), () => ask(T("資料夾名稱", "Folder name"), f.name, async (t) => {
              if (!t) return;
              const touched = Folders.rename(folders, notes, f.id, t);
              await saveAllFolders(folders);
              if (Array.isArray(touched)) for (const n of touched) await store.saveNote(n).catch(() => {});
              library();
            })),
            row("spark", T("更換顏色", "Change colour"), () => recolorFolderDialog(f)),
            row("folder", T("移動資料夾", "Move folder"), () => pickFolderDialog(T(`移動「${f.name}」到…`, `Move “${f.name}” to…`), f.id, async (pid) => {
              const res = Folders.moveFolder(folders, notes, f.id, pid);
              if (!res.ok) return say(T("不能移到自己的子資料夾", "Cannot move into its own subfolder"), true);
              await saveAllFolders(folders);
              for (const n of res.touched) await store.saveNote(n).catch(() => {});
              library();
            })),
            row("bin", T("刪除資料夾", "Delete folder"), () => deleteFolderDialog(f)));
        }, { class: "on-pop folder-more" })));
      return card;
    };

    const tile = (n) => {
      const c = n.lock ? (n.cover ? far(n) : h("div", { class: "locked" }, icon("lock"))) : n.cover ? far(n) : n.thumb ? h("img", { src: n.thumb, alt: "", class: "art" }) : h("canvas");
      const bin = shelf === "bin";
      const e = h("div", {
        "data-id": n.id, "data-key": "n:" + n.id,
        class: "note" + (n.cover ? " bound" : ""),
        draggable: !bin && !TOUCH,
        ondragstart: (ev) => { ev.dataTransfer?.setData("text/x-note-id", n.id); e.classList.add("dragging"); },
        ondragend: () => e.classList.remove("dragging"),
      },
        h("button", { type: "button", class: "cover", onclick: (ev) => {
          if (bin) picks.begin("n:" + n.id); else openBook(n.id, ev.currentTarget).catch(oops);
        }, "aria-label": n.title }, c, badge()),
        h("div", { class: "cap" },
          h("b", {}, n.lock && icon("lock"), TOUCH && n.star && h("i", { class: "starred", role: "img", "aria-label": T("最愛", "Favourite") }, icon("star")), n.title),
          h("small", {}, bin ? T(`${when(n.trash)} 刪除`, `Deleted ${when(n.trash)}`) : [when(n.updated), n.kind === "paint" ? T("影像繪圖", "Painting") : n.kind === "doc" ? T("打字", "Typed") : T(`${n.pages.length} 頁`, `${n.pages.length} page${n.pages.length === 1 ? "" : "s"}`), n.recs.length && T("有錄音", "Recording")].filter(Boolean).join(" · ")),
          !TOUCH && !bin && btn("star", n.star ? T("移除最愛", "Remove from favourites") : T("加入最愛", "Add to favourites"), () => put({ ...n, star: !n.star }), { class: "fav" + (n.star ? " on" : "") }),
          !TOUCH && btn("more", T("筆記選單", "Note menu"), (ev) => menu(ev.currentTarget, ...(bin
            ? [row("undo", T("還原", "Restore"), () => put({ ...n, trash: 0 })), row("bin", T("永久刪除", "Delete for good"), () => removeNote(n))]
            : [
                row("text", T("重新命名", "Rename"), () => ask(T("筆記名稱", "Name of the note"), n.title, (t) => t && put({ ...n, title: t }))),
                row("folder", T("移到資料夾", "Move to a folder"), () => pickFolderDialog(T(`移動「${n.title}」到…`, `Move “${n.title}” to…`), null, (fid) => moveNoteToFolder(n.id, fid))),
                row("book", T("更換封面", "Change the cover"), () => coverDialog([n], library)),
                canLock() && row("lock", n.lock ? T("解除上鎖", "Remove the lock") : T("上鎖", "Lock"), async () => { if (await unlock(n.title)) { await put({ ...n, lock: !n.lock, ...(n.lock ? {} : { words: "" }) }); if (!n.lock) say(T("已上鎖。開啟時需要手機的指紋、臉部或密碼", "Locked. It opens with the finger, face or code of the phone")); } }),
                row("bin", T("移到垃圾桶", "Move to the bin"), async () => { if (!n.lock || !canLock() || (await unlock(n.title))) put({ ...n, trash: Date.now() }); }),
              ])), { class: "on-pop" })));
      if (!n.cover && !n.thumb && !n.lock) sight(c, () => { if (!c.isConnected || note) return; store.page(n.id, n.pages[0]).then((p) => { if (!p || !c.isConnected || note) return; const o = note; note = n; try { mini(c, p); } finally { note = o; } }).catch(() => {}); });
      return e;
    };

    const fill = () => {
      eye.disconnect();
      const q = seen.trim().toLowerCase();
      const subFolders = shelf === "all" && !q ? Folders.childrenOf(folders, folderId) : (shelf === "all" && q ? folders.filter((f) => f.name.toLowerCase().includes(q)) : []);
      const l = (shelf === "bin"
        ? notes.filter((n) => n.trash)
        : kept.filter((n) => {
            if (shelf === "star" && !n.star) return false;
            if (shelf === "all" && !q && (n.folderId || null) !== (folderId || null)) return false;
            if (shown.kind !== "all" && (n.kind === "paint") !== (shown.kind === "paint")) return false;
            return true;
          })
      ).filter((n) => !q || (n.title + " " + Object.values(n.marks || {}).join(" ") + " " + (n.lock ? "" : n.words || "")).toLowerCase().includes(q));
      const make = shelf === "all" && !q && h("div", { class: "note newtile" },
        h("button", { type: "button", class: "cover on-pop b makenew", "aria-label": T("新增", "New"), onclick: (e) => addMenu(e.currentTarget) }, icon("plus")),
        h("div", { class: "cap" }, h("b", {}, T("新增…", "New…"))));
      fill1(list, make, subFolders.map(folderTile), l.map(tile), !subFolders.length && !l.length && !make && (h("p", { class: "none" }, q ? T("找不到符合的筆記", "No note matches") : shelf === "bin" ? T("垃圾桶是空的", "The bin is empty") : shelf === "star" ? T("還沒有最愛的筆記", "No favourites yet") : T("這個資料夾還沒有內容。按「新增」開始書寫或建立資料夾。", "Nothing here yet. Press “New” to start."))));
    };

    const tip = h("div", { class: "offers" });
    const offer = () => {
      const l = ai.is("sort") && shelf === "all" && !folderId ? Sorter.suggest(notes, T("z", "e") === "z") : [];
      fill1(tip, l.length > 0 && h("button", { type: "button", class: "offer", onclick: () => sorting(l) }, icon("folder"), T(`${l.length} 則筆記可以分類`, `${l.length} notes can be sorted`)));
    };
    const place = (k, fid, n, w, count, depth = 0) => h("button", {
      type: "button",
      class: "place" + (shelf === k && folderId === fid ? " on" : ""),
      style: depth ? `padding-left:${12 + depth * 14}px` : null,
      "aria-current": shelf === k && folderId === fid ? "true" : null,
      onclick: () => { picks.end(); shelf = k; folderId = fid; library(); },
    }, icon(n), h("span", {}, w), count > 0 && h("small", {}, String(count)));

    const navFolders = [];
    const walkNav = (pid, depth) => {
      for (const f of Folders.childrenOf(folders, pid)) {
        navFolders.push(place("all", f.id, "folder", f.name, Folders.countIn(folders, kept, f.id), depth));
        walkNav(f.id, depth + 1);
      }
    };
    walkNav(null, 0);

    // Breadcrumb trail inside nested folders
    const crumbs = folderId ? Folders.pathOf(folders, folderId) : [];
    const breadcrumbBar = crumbs.length ? h("nav", { class: "crumbs", "aria-label": T("資料夾路徑", "Folder path") },
      h("button", { type: "button", class: "crumb", ondragover: (e) => e.preventDefault(), ondrop: async (e) => { e.preventDefault(); const nid = e.dataTransfer?.getData("text/x-note-id"); if (nid) await moveNoteToFolder(nid, null); }, onclick: () => { folderId = null; library(); } }, T("所有筆記", "All notes")),
      crumbs.map((c, idx) => [
        h("span", { class: "crumb-sep" }, "/"),
        h("button", { type: "button", class: "crumb" + (idx === crumbs.length - 1 ? " on" : ""), ondragover: (e) => e.preventDefault(), ondrop: async (e) => { e.preventDefault(); const nid = e.dataTransfer?.getData("text/x-note-id"); if (nid) await moveNoteToFolder(nid, c.id); }, onclick: () => { folderId = c.id; library(); } }, c.name),
      ])) : null;

    const currentFolderObj = folderId ? Folders.byId(folders, folderId) : null;
    fill1(app,
      h("div", { class: "shelfmain" },
        h("nav", { "aria-label": T("筆記分類", "Kinds of notes") },
          h("b", { class: "logo" }, NAME),
          place("all", null, "shelf", T("文件", "Documents"), 0),
          place("star", null, "star", T("最愛", "Favourites"), 0),
          h("div", { class: "nav-folders" }, navFolders),
          place("bin", null, "bin", T("垃圾桶", "Bin"), 0),
          h("i", { class: "nav-gap" }),
          h("button", { type: "button", class: "place", onclick: () => guide() }, icon("help"), h("span", {}, T("教學", "Guide"))),
          h("button", { type: "button", class: "place", id: "b-settings", onclick: () => openSettings() }, icon("settings"), h("span", {}, T("設定", "Settings")))),
        h("section", {},
          h("header", { class: "shelf-head" },
            currentFolderObj && btn("back", T("回到上一層", "Up one folder"), () => { folderId = currentFolderObj.parentId || null; library(); }),
            h("h1", {}, currentFolderObj ? currentFolderObj.name : (shelf === "star" ? T("最愛", "Favourites") : shelf === "bin" ? T("垃圾桶", "Bin") : T("文件", "Documents"))),
            h("label", { class: "find" }, icon("search"), h("input", { type: "search", placeholder: T("搜尋", "Search"), value: seen, oninput: (e) => { seen = e.target.value; fill(); picks.refresh(); } })),
            h("div", { class: "group last" },
              window.NotePc?.buttons?.({ h, btn, menu, row, say, oops, library, openNote, icon }),
              btn("spark", T("AI 功能", "AI functions"), (e) => ai.panel(e.currentTarget, () => { offer(); Index.run(() => { fill(); offer(); }); }), { class: "on-pop" }),
              btn("eye", T("檢視與排序", "View and order"), (e) => lookMenu(e.currentTarget), { class: "on-pop" }),
              btn("checkSquare", T("選取", "Select"), () => picks.begin()))),
          breadcrumbBar, tip, list)));
    fill(); picks.watch(list, $(".shelf-head")); offer(); Index.run(() => { fill(); offer(); }); window.appNew?.();
  };

  const artMenu = () => {
    let k = easel.SIZES[0], bg = "white", w = k[2], v = k[3];
    const name = h("input", { placeholder: T("名稱", "Name"), "aria-label": T("名稱", "Name"), maxlength: 80 }), d = h("div", { class: "veil", onclick: (e) => e.target === d && d.remove() }), f = h("form", { class: "card art-new", role: "dialog", "aria-label": T("新影像", "New picture"), onsubmit: (e) => { e.preventDefault(); d.remove(); newArt(name.value.trim(), { w: Ink.clamp(Math.round(w) || 2048, 64, 8192), h: Ink.clamp(Math.round(v) || 2048, 64, 8192), bg: bg === "none" ? null : [255, 255, 255] }); } }), num = (x, set) => h("input", { type: "number", min: 64, max: 8192, value: x, onchange: (e) => set(+e.target.value) });
    const show = () => { fill1(f, h("b", {}, T("新影像", "New picture")), name, h("div", { class: "sizes" }, easel.SIZES.map((q) => h("button", { type: "button", class: q[0] === k[0] ? "on" : "", "aria-pressed": String(q[0] === k[0]), onclick: () => { k = q; w = q[2]; v = q[3]; show(); } }, h("i", { style: `aspect-ratio:${q[2]}/${q[3]};${q[2] > q[3] ? "width:46px" : "height:46px"}` }), h("span", {}, q[1]), h("small", {}, `${q[2]} × ${q[3]}`)))), h("div", { class: "wh" }, num(w, (x) => { w = x; k = [""]; }), "×", num(v, (x) => { v = x; k = [""]; }), h("div", { class: "papers" }, [["white", T("白底", "White")], ["none", T("透明", "Clear")]].map(([q, t]) => h("button", { type: "button", class: bg === q ? "on" : "", "aria-pressed": String(bg === q), onclick: () => { bg = q; show(); } }, t)))), h("div", { class: "end" }, h("button", { type: "button", onclick: () => d.remove() }, T("取消", "Cancel")), h("button", { class: "main" }, T("建立", "Create")))); };
    show(); d.append(f); document.body.append(d);
  };

  // What can be made new, in the reader's own order: `on` is shown, the rest waits in the editing view.
  const NEW = () => [["book", "book", T("筆記本", "Notebook"), newBook], ["quick", "quick", T("快速筆記", "Quick note"), () => create()],
    ["voice", "mic", T("語音筆記", "Voice note"), async () => { const d = new Date(); await create(`${T("語音筆記", "Voice note")} ${d.getMonth() + 1}-${d.getDate()}`); if (note) await rec.start().catch(noMic); }],
    ["board", null, T("無邊際白板", "Endless board"), () => createBoard()], ["folder", "folderPlus", T("資料夾", "Folder"), newFolderDialog], ["import", "file", T("匯入", "Import"), () => bringIn()], digest && ["digest", "spark", T("整理文件", "Note of a file"), async () => { const l = await pick("application/pdf,image/*," + extras.DOCS); if (!l.length) return;
      if (DOCS1.test(l[0].name)) return readOnly(l).catch(oops);
      await create(l[0].name.replace(/\.[^.]+$/, "")); const first = note?.pages[0]; await putIn(l, { plain: true }); if (!note) return; if (note.pages.length > 1 && !Object.keys(pages.get(first)?.items || {}).length && !pages.get(first)?.bg) { note.pages = note.pages.filter((p) => p !== first); note.gonePages = [...(note.gonePages || []), first]; pages.delete(first); layout(); go(0, true); touch(); side(); } await flush(); digest.open(note); }], ["paint", "brush2", T("影像繪圖", "Painting"), artMenu],
    matchMedia("(pointer:coarse)").matches && ["photo", "camera", T("拍照", "Photo"), photo], ["scan", "scan", T("掃描文件", "Scan"), scanNew], SdocxImport.bookApp() && ["samsung", "samsung", T("三星筆記", "Samsung Notes"), fromSamsung]].filter(Boolean);
  const addMenu = (b) => arranger(b, NEW(), "npAdd");
  // Tiles in the reader's own order, dragged to their place and switched on and off by a tap. With `after` they only
  // arrange something else, which `after` draws again.
  const arranger = (b, all, slot, after) => {
    const was = safeJson(mem[slot], {}), known = (l) => (Array.isArray(l) ? l.filter((k) => all.some((x) => x[0] === k)) : []);
    let order = [...new Set([...known(was.order), ...all.map((x) => x[0])])], off = new Set(known(was.off)), editing = !!after, g = null;
    const grid = h("div", { class: "add-grid" }), foot = h("div", { class: "add-foot" }), keep1 = () => { mem[slot] = JSON.stringify({ order, off: [...off] }); after?.(); }, face1 = (x) => [h("i", {}, x[1] ? icon(x[1]) : Board.icon()), h("span", {}, x[2])];
    const move = (k, to) => { const i = order.indexOf(k); if (to < 0 || to >= order.length || i === to) return; const old = new Map([...grid.children].map((e) => [e.dataset.k, e.getBoundingClientRect()])); order.splice(i, 1); order.splice(to, 0, k); keep1();
      for (const q of order) grid.append(grid.querySelector(`[data-k="${q}"]`)); if (still2()) return;
      for (const e of grid.children) { if (e.dataset.k === g?.k) continue; const o = old.get(e.dataset.k), n = e.getBoundingClientRect(); if (o && (o.left !== n.left || o.top !== n.top)) e.animate([{ transform: `translate(${o.left - n.left}px,${o.top - n.top}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" }); } };
    const show = () => {
      grid.classList.toggle("editing", editing);
      grid.replaceChildren(...order.map((k) => all.find((x) => x[0] === k)).filter((x) => editing || !off.has(x[0])).map((x) => {
        const k = x[0], e = h("button", { type: "button", class: "add-tile" + (editing && off.has(k) ? " off" : ""), "data-k": k }, face1(x));
        if (!editing) { e.addEventListener("click", () => { shut(); x[3](); }); return e; }
        const flip = () => { off.has(k) ? off.delete(k) : off.size < all.length - 1 && off.add(k); keep1(); e.classList.toggle("off", off.has(k)); e.setAttribute("aria-pressed", String(!off.has(k))); };
        e.setAttribute("aria-pressed", String(!off.has(k))); e.addEventListener("click", (v) => { if (!v.detail) flip(); });
        e.addEventListener("keydown", (v) => { const c = getComputedStyle(grid).gridTemplateColumns.split(" ").length, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -c, ArrowDown: c }[v.key]; if (d) { v.preventDefault(); v.stopPropagation(); move(k, order.indexOf(k) + d); e.focus(); } });
        e.addEventListener("pointerdown", (v) => { if (g || v.button) return; const r = e.getBoundingClientRect(); g = { id: v.pointerId, k, x: v.clientX, y: v.clientY, ox: v.clientX - r.left, oy: v.clientY - r.top, on: false }; e.setPointerCapture(v.pointerId); });
        e.addEventListener("pointermove", (v) => {
          if (!g || v.pointerId !== g.id) return; if (!g.on && Math.hypot(v.clientX - g.x, v.clientY - g.y) < 6) return; g.on = true; e.classList.add("held");
          const place = () => { e.style.transform = ""; const r = e.getBoundingClientRect(); e.style.transform = `translate(${v.clientX - g.ox - r.left}px,${v.clientY - g.oy - r.top}px)`; }; place();
          const l = [...grid.children], n = l.findIndex((q) => { if (q === e) return false; const r = q.getBoundingClientRect(); return v.clientX > r.left && v.clientX < r.right && v.clientY > r.top && v.clientY < r.bottom; }); if (n >= 0 && performance.now() - (g.t || 0) > 170) { g.t = performance.now(); move(k, n); place(); }
        });
        const end = (v) => { if (!g || v.pointerId !== g.id) return; const moved = g.on; g = null; e.classList.remove("held"); e.style.transform = ""; if (!moved && v.type === "pointerup") flip(); };
        e.addEventListener("pointerup", end); e.addEventListener("pointercancel", end); return e;
      }));
      fill1(foot, after && h("small", {}, T("拖曳排序，點一下顯示或隱藏", "Drag to arrange, tap to show or hide")), editing && h("button", { type: "button", onclick: () => { order = all.map((x) => x[0]); off.clear(); keep1(); if (after) { delete mem[slot]; after(); } show(); } }, T("還原預設", "Reset")), !after && h("button", { type: "button", class: editing ? "main" : "", onclick: () => { editing = !editing; show(); } }, editing ? T("完成", "Done") : T("自訂", "Customise")));
    };
    show(); menu(b, grid, foot);
  };
  // The guide is opened by the reader: it shows the tools on a note of its own.
  const guide = async () => { await create(T("使用教學", "Guide")); setTimeout(() => note && tour.start(), 500); };

  const scanNew = async () => { const [f] = await pick("image/*", false, matchMedia("(pointer:coarse)").matches); if (f) Scan.open(f, { T, done: async (b) => { await create(`${T("掃描", "Scan")} ${today()}`); if (note) await putIn([new File([b], "scan.jpg", { type: "image/jpeg" })]); }, cancel: () => {} }); };
  const photo = () => { const i = h("input", { type: "file", accept: "image/*", capture: "environment" }); i.onchange = async () => { if (i.files.length) { await create(); await putIn([...i.files]); } }; i.click(); };
  const startTyping = () => { if (!pcPaper() || !note || read) return; setTool("text"); const p = pages.get(note.pages[nowPage()]); if (p && !p.bg && !isBoard()) paperText.open(p, { flow: true }).catch(oops); };
  const create = async (title) => {
    const fPath = folderId ? Folders.pathName(folders, folderId) : "";
    const [n, p] = Store.newNote(title || today(), fPath, { paper: pcPaper() && !title ? "blank" : habit.paper, tint: pcPaper() && !title ? "#ffffff" : habit.tint, size: measure(habit), cover: habit.covered ? { ...habit.cover } : null });
    n.folderId = folderId || null;
    try { await store.savePage(n.id, p); await store.saveNote(n);
      const at2 = $(".makenew"), made2 = at2 && h("span", {}, n.cover ? coverOf(n.cover, 170, 4 / 3, n.title) : sheetOf({ ...p, size: p.size }, 170));
      await (at2 ? openBook(n.id, at2, made2) : openNote(n.id)); if (!title) startTyping(); } catch (e) { oops(e); }
  };
  const createBoard = async (title) => {
    shut();
    const at2 = $(".makenew"), at = at2 && boxOf(at2);
    const fPath = folderId ? Folders.pathName(folders, folderId) : "";
    const pPaper = "dots";
    const [n, p] = Store.newNote(title || today(), fPath, { paper: pPaper, tint: habit.tint, size: Ink.A4, cover: null });
    n.kind = "board";
    n.folderId = folderId || null;
    p.board = true;
    p.ox = 0;
    p.oy = 0;
    p.z = 1;
    try {
      await store.savePage(n.id, p);
      await store.saveNote(n);
      // Wait for the "new" menu fade-out to finish before showing the board.
      await new Promise((r) => requestAnimationFrame(r));
      const menuAnims = (document.getAnimations?.() || []).filter((a) => {
        const el = a.effect?.target;
        return el && el !== stage && !stage.contains(el) && a.playState === "running";
      });
      if (menuAnims.length) {
        await Promise.race([Promise.allSettled(menuAnims.map((a) => a.finished)), new Promise((r) => setTimeout(r, 280))]);
        await new Promise((r) => requestAnimationFrame(r));
      }
      const grow = !still2() && !document.hidden && at && at.w > 0 && at.h > 0;
      if (grow) stage.style.opacity = "0";
      await openNote(n.id); if (pcPaper()) setTool("text");
      if (grow) {
        const o = stage.getBoundingClientRect();
        if (o.width > 0 && o.height > 0 && !document.hidden) {
          const tx = at.x + at.w / 2 - o.left - o.width / 2, ty = at.y + at.h / 2 - o.top - o.height / 2, sc = Math.min(at.w / o.width, at.h / o.height);
          const a = stage.animate([{ transform: `translate3d(${tx}px,${ty}px,0) scale(${sc})`, opacity: 0 }, { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }], { duration: 280, easing: "cubic-bezier(.22,.8,.28,1)", fill: "both" });
          stage.style.opacity = "";
          a.finished.finally(() => a.cancel()).catch(() => {});
        } else {
          stage.style.opacity = "";
        }
      }
    } catch (e) { stage.style.opacity = ""; oops(e); }
  };
  const bringIn = async () => {
    let l = await pick(".sdocx,.pdf,.noteplus,.xopp,.zip,image/*,application/pdf" + (extras && plan.has("officeDocs") ? "," + extras.DOCS : ""));
    if (extras) { const paged = (x) => DOCS1.test(x.name) && !/\.pptx$/i.test(x.name), q = l.filter(paged), how = q.length && digest ? await askHow(q) : "pages"; for (const f of q) if (how) { if (how !== "note") await extras.bring(f).catch(oops); if (how !== "pages") await readOnly([f], how === "both" ? note?.id : null).catch(oops); } l = l.filter((x) => !paged(x)); }
    if (!l.length) return;
    const sdocxFiles = l.filter((f) => /\.sdocx$/i.test(f.name));
    const packFiles = l.filter((f) => /\.(noteplus|xopp|zip)$/i.test(f.name));
    const rest = l.filter((f) => !/\.(sdocx|noteplus|xopp|zip)$/i.test(f.name));
    if (sdocxFiles.length) await importSdocxFiles(sdocxFiles, { targetFolderId: folderId, openSingle: !packFiles.length && !rest.length });
    for (const f of packFiles) try { await Paper.unpack(f, store, folderId ? Folders.pathName(folders, folderId) : ""); } catch (e) { oops(e); }
    if (rest.length) { await create(rest[0].name.replace(/\.[^.]+$/, "")); await putIn(rest); }
    else if (packFiles.length) library();
  };

  // ───────────────────────── Android Back (window.appBack) ─────────────────────────
  window.appBack = () => {
    if (quickRing.on) { shutRing(); return true; }
    if (welcome?.hide()) return true;
    const tourEl = $(".tour-veil, .tour, [data-tour]");
    if (tourEl) { tourEl.remove(); return true; }
    if (pdfMark && pdfRoot.childElementCount) { clearPdf(); return true; }
    if (pop) { shut(); return true; }
    const veils = document.querySelectorAll(".veil");
    if (veils.length) {
      const v = veils[veils.length - 1];
      v.dispatchEvent(new MouseEvent("click", { bubbles: false }));
      if (v.isConnected) v.querySelector(".end button:not(.main)")?.click();
      if (v.isConnected) v.remove();
      return true;
    }
    const searchBar = $("#in-search");
    if (searchBar) { searchBar.remove(); return true; }

    // 2. Exit fullscreen, clear selection, finish text editing, or exit shelf multi-select
    if (whole) { setWhole(false); return true; }
    if (sel) { drop(); return true; }
    if (typing || paperText?.on) { placeText(true); return true; }
    if (picks.on) { picks.end(); return true; }

    // 3. Save open note / easel and return to original folder / shelf
    if (easel.live) { if (!easel.live.esc()) easel.live.leave(); return true; }
    if (note) { closeNote(); return true; }

    // 4. On shelf: go up one folder level (or return from star/bin to root)
    if (folderId) {
      const f = Folders.byId(folders, folderId);
      folderId = f?.parentId || null;
      library();
      return true;
    }
    if (shelf !== "all") {
      shelf = "all";
      library();
      return true;
    }

    // Outermost shelf root: return false so Android exits cleanly
    return false;
  };

  // ───────────────────────── Android / host file intake (window.appGiven) ─────────────────────────
  window.appGiven = async (items) => {
    if (!Array.isArray(items) || !items.length) return { imported: 0, problems: [] };
    const fetched = [];
    const problems = [];
    const isAuto = items.some((x) => !!x?.auto);
    for (const item of items) {
      if (!item || !item.url) continue;
      const name = String(item.name || "import.bin");
      try {
        const res = await fetch(item.url);
        if (!res.ok) throw new Error(T("來源 App 未授權讀取此檔案，請重新分享一次", "The source app did not allow this file to be read; please share it again."));
        const blob = await res.blob();
        const type = blob.type || (/\.pdf$/i.test(name) ? "application/pdf" : /\.png$/i.test(name) ? "image/png" : /\.jpe?g$/i.test(name) ? "image/jpeg" : "application/octet-stream");
        fetched.push(new File([blob], name, { type }));
      } catch (e) {
        problems.push({ name, items: [[`無法讀取「${name}」：${e.message}`, `Could not read “${name}”: ${e.message}`]] });
      }
    }
    const sdocxFiles = fetched.filter((f) => /\.sdocx$/i.test(f.name));
    let importedCount = 0;
    const addons = fetched.filter((f) => /\.abpack$/i.test(f.name));
    if (addons.length && packs) { if (await packs.add(addons)) importedCount++; }
    const packFiles = fetched.filter((f) => /\.(noteplus|xopp|zip)$/i.test(f.name));
    const otherFiles = fetched.filter((f) => !/\.(sdocx|noteplus|xopp|zip|abpack)$/i.test(f.name));

    let sdocxProblems = 0;
    if (sdocxFiles.length) {
      const r = await importSdocxFiles(sdocxFiles, { auto: isAuto, targetFolderId: folderId, openSingle: !isAuto && !packFiles.length && !otherFiles.length });
      importedCount += r.imported.length;
      sdocxProblems = r.problemGroups.length;
      problems.push(...r.problemGroups);
    }
    let unpacked = 0;
    for (const f of packFiles) {
      try { await Paper.unpack(f, store, folderId ? Folders.pathName(folders, folderId) : ""); importedCount++; unpacked++; }
      catch (e) { problems.push({ name: f.name, items: [[e.message, e.message]] }); }
    }
    if (otherFiles.length) {
      if (easel.live) await easel.live.leave();
      if (!note) await create(otherFiles[0].name.replace(/\.[^.]+$/, ""));
      if (note) {
        try { await putIn(otherFiles); importedCount += otherFiles.length; }
        catch (e) { problems.push({ name: otherFiles[0].name, items: [[e.message, e.message]] }); }
      }
    } else if (unpacked && !note && !easel.live) {
      await library();
    }
    if (!isAuto && problems.length > sdocxProblems) showImportReport(importedCount, problems);
    return { imported: importedCount, problems };
  };

  addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (!desk || !note || pop || sel || typing || paperText?.on || whole || read || quickRing.on || $(".veil, #in-search, .tour, [data-tour]")) window.appBack(); return; }
    if (desk) return;
    if (!note || easel.live || $(".veil") || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
    const k = e.key.toLowerCase();
    if (read && !["pagedown", "pageup", "f11"].includes(k) && !((e.ctrlKey || e.metaKey) && k === "0")) return;
    if (k === "f11") { e.preventDefault(); setWhole(!whole); return; }
    if (e.ctrlKey || e.metaKey) {
      if (k === "z") { e.preventDefault(); e.shiftKey ? undo(ahead, past) : undo(past, ahead); }
      else if (k === "y") { e.preventDefault(); undo(ahead, past); }
      else if (k === "s") { e.preventDefault(); flush(); }
      else if (k === "f") { e.preventDefault(); toggleNoteSearch(); }
      else if ((k === "c" || k === "x") && sel) { e.preventDefault(); copySel(k === "x"); }
      else if (k === "v" && clip) paste();
      else if (k === "a" && pages.get(note.pages[nowPage()])) { e.preventDefault(); const p = pages.get(note.pages[nowPage()]); setTool("lasso"); pickItems(p, Object.values(p.items).filter((s) => !s.lock)); }
      else if (k === "0") { e.preventDefault(); wide(); draw(true); }
      return;
    }
    const t = { p: "pen", b: "pen", s: "shape", n: "note", k: "tape", r: "laser", h: "marker", e: "eraser", l: "lasso", t: "text", v: "hand" }[k];
    if (k === "q") { if (quickRing.on) shutRing(); else quick(...(mouse || [W / 2, H / 2])); }
    else if (t) setTool(t);
    else if ((k === "delete" || k === "backspace") && sel) { const s = sel; drop(); change(s.p, [], s.items); }
    else if (k === "pagedown" || k === "arrowright") go(nowPage() + 1);
    else if (k === "pageup" || k === "arrowleft") go(nowPage() - 1);
  });

  if (window.BookApp?.pc) desk = Pc({
    words, paperText, paperHost, digest: () => digest, extras: () => extras, aiPaper: () => { const l = paperText.live, t = l.page.selected(), whole = !t.trim(), ty = words.api(l.n.id); extras.ai($("#t-digest") || app, () => (whole ? ty.toMarkdown(l.page.doc) : t), (x, over) => { const d = ty.fromMarkdown(x); if (paperText.live !== l) return void makePages(note.title, d.blocks, [], note.folderId).catch(oops); if (over && whole) l.page.replace(d); else l.page.insert(d.blocks); }); }, mindIn: () => mindIn(), photoIn: () => photoIn(), tidyView: () => tidyView(), figures, figureIn, figureRows, T, h, icon, menu, row, say, mem, stage, app, store, oops, pen, pages, shut, setTool, change, pickItems, swapSel, order2, copySel, paste, twinSel, shareSel, cropSel, drop, anew, centre, lay, putIn, pick, attach, tableMenu, formulaIn, paperMenu, setRuler, setTimer, setRead, setPageDir, addPage, dup, delPages, mark, go, zoomAt, rename, flush, closeTab, switchTab, keepPen, hit, board, easel, isBoard, nowPage, pickActs, picks,
    tools: () => tools(), undo: (on) => (on ? undo(ahead, past) : undo(past, ahead)), search: toggleNoteSearch, whole: () => setWhole(!whole), fit: () => { fit(); draw(true); }, wide: () => { wide(); draw(true); }, newFolder: newFolderDialog, bringIn: () => bringIn(), openNote, closeTyped: async (id) => { openTabs = openTabs.filter((t) => t.id !== id); if (words.live?.note.id !== id) return words.live?.retab(); if (openTabs.length) await openNote(openTabs.at(-1).id); else await words.live.leave(); }, toolNow: tool,
    record: () => (rec.on ? rec.stop() : rec.start().catch(noMic)), playAt: (s) => Player.open(s.rec, Math.max(0, s.at - 1500)), ring: (x, y) => (quickRing.on ? shutRing() : quick(x, y)),
    // Moves over the page on view; false when its edge is reached already.
    nudgeView: (dx, dy) => { const r = pageRect(nowPage()), t = r.y * z - sy, l = r.x * z - sx, room = dy > 0 ? t + r.h * z - H : dy < 0 ? -t : dx > 0 ? l + r.w * z - W : -l; if (room < 4) return false; const k = Math.min(1, (room + 16) / Math.abs(dx || dy)); sx += dx * k; sy += dy * k; limit(); placeText(); draw(); return true; },
    wideNow: () => pageRect(nowPage()).w * z > W + 4,
    scroll: (dx, dy) => { sx += dx; sy += dy; limit(); placeText(); draw(); showWherePill(); },
    under: (q) => Object.values(q.p.items).reverse().find((s) => !s.lock && (s.t === "s" ? Ink.near(s, q.x, q.y, 6 / z) : s.t === "c" ? ((b) => q.x > b[0] - 6 && q.x < b[2] + 6 && q.y > b[1] - 6 && q.y < b[3] + 6)(Ink.box(s)) : q.x > s.x && q.x < s.x + s.w && q.y > s.y && q.y < s.y + s.h)),
    get sel() { return sel; }, get note() { return note; }, get clip() { return clip; }, get tabs() { return openTabs; }, get read() { return read; }, get zoom() { return z; }, get mode() { return layoutObj.mode; },
  });

  if (window.BookApp?.hear || window.BookApp?.hearRun) hearing = Hearing({ mode: () => mem.npQuiet || "auto", recording: () => !!rec.on, T, h, icon, btn, sure, say, oops, store, raw: Shelf(BookApp).raw, seconds: Paper.seconds, touch: (n) => { if (note === n) { touch(); flush(); } else store.saveNote(n).catch(oops); }, play: (r, at) => { if (note?.recs.some((x) => x.id === r.id)) Player.open(r.id, at); },
    insert: (l) => appendText(l.map((s) => ({ id: Ink.id(), t: "p", r: [{ s }] }))).catch(oops), digest: (n, texts, long) => digest.open({ title: n.title, folderId: n.folderId, folder: n.folder, texts, long }) });
  const withPictures = async (blocks, picture, id) => { const seen = new Set(), out = [];

      for (const b of blocks) { const m = b.t === "p" && /^\[\[page (\d+)\]\]$/.exec((b.r || []).map((r) => r.s || "").join("").trim()); if (!m) { out.push(b); continue; } if (seen.has(m[1])) continue; seen.add(m[1]); const f = await picture(+m[1]).catch(() => null); if (!f) continue; const name = Ink.id() + ".jpg"; await store.putFile(id, name, f); out.push({ id: b.id, t: "img", f: name, w: 70, alt: T(`第 ${m[1]} 頁`, `Page ${m[1]}`), caption: T(`原文第 ${m[1]} 頁`, `Page ${m[1]} of the original`) }); }
    return out; };
  if (window.BookApp?.touch) netAi = NetAi({ T, h, icon, btn, row, sure, say, changed: () => digest?.forget() });
  if (window.BookApp?.models) {
    let k = 0; const jobs = new Map(); window.appModelStep = (n, a, b) => jobs.get(n)?.told?.(a, b); window.appModel = (n, good, v) => { const j = jobs.get(n); jobs.delete(n); j?.end({ good, v }); };
    models = Models({ T, h, icon, say, sure: (t) => new Promise((ok) => sure(t, T("刪除", "Delete"), () => ok(true))), call: (what, id, told) => new Promise((end) => { jobs.set(++k, { told, end }); BookApp.models(k, what, id || ""); }) });
  }
  if (window.BookApp?.engine) digest = Digest({ getModel: models && (() => models.need()), aiFor: (use) => safeJson(mem.npAis, {})[use] || (use === "digest" ? safeJson(mem.npDigest, {}).ai : "") || "local", power: hearing && (() => hearing.power()), trad: hearing && ((t) => hearing.trad(t)), more: async (n) => { if (!hearing) return []; const o = []; for (const r of n.recs || []) { const l = await hearing.read(n, r); if (l) o.push(...hearing.parts(l, r, 1000 + o.length)); } return o; }, T, h, icon, btn, say, sure, oops, store, raw: Shelf(BookApp).raw, pageShot: (...a) => pageShot(...a), kept: () => safeJson(mem.npDigest, {}), keep: (o) => { mem.npDigest = JSON.stringify(o); }, open: (id) => window.appDo("open", id),
    // The pages a note was made of, put into the note as well.
    originals: async (from, ids, into) => { const l = [], names = new Map(); for (const x of ids) { const p = await store.page(from.id, x); if (!p) continue; const f = p.bg?.f; if (f && !names.has(f)) { const b = await store.file(from.id, f), k = Ink.id() + "." + f.split(".").pop(); if (b) await store.putFile(into, k, b); names.set(f, k); } l.push({ ...p, id: Ink.id(), bg: f ? { ...p.bg, f: names.get(f) } : p.bg }); }
      const first = (q) => { const i = q.indexOf(from.madeAt); return i < 0 ? q.length : i; }; if (note?.id === into) { const i = first(note.pages); putPages(l, i); await flush(); go(i, true); return; } const n = await store.note(into); if (!n) return; for (const p of l) await store.savePage(into, p); n.pages.splice(first(n.pages), 0, ...l.map((p) => p.id)); n.updated = Date.now(); await store.saveNote(n); },
    here: (id) => (note?.id === id ? { no: nowPage() + 1, of: note.pages.length, ids: [...note.pages] } : null),
    // The made pages stand where it was asked for, also when the note has been closed meanwhile.
    into: async (title, md, picture, from, at) => {
      await words.parts(); const id = at.note, out = await withPictures(words.api("").fromMarkdown(md).blocks, picture, id), l = []; if (note?.id === id && isBoard()) { await appendText(out); return id; } await pourer.pour(id, out, 0, (i) => (l[i] ||= Ink.page("blank", Ink.A4, "#ffffff")), (p, it) => { p.items[it.id] = it; }); from.madeAt = l[0].id;
      const spotOf = (pages1) => { const i = at.page ? pages1.indexOf(at.page) : -1; return at.side === "end" || i < 0 ? pages1.length : at.side === "before" ? i : i + 1; };
      if (note?.id === id) { await pourer.end(); const i = spotOf(note.pages); putPages(l, i); await flush(); go(i, true); return id; }
      const n = await store.note(id); if (!n || n.kind) throw new Error(T("原本的筆記已不在", "The note is no longer there")); for (const p of l) await store.savePage(id, p); n.pages.splice(spotOf(n.pages), 0, ...l.map((p) => p.id)); n.updated = Date.now(); await store.saveNote(n); if (!note && !easel.live) library(); return id;
    },
    make: async (title, md, picture, from) => {
      await words.parts(); const [n] = Store.newNote(title, from.folder || ""); n.folderId = from.folderId || null; words.make(n); const doc = words.api().fromMarkdown(md), out = await withPictures(doc.blocks, picture, n.id);
      if (pourer) { const l = [Ink.page("blank", Ink.A4, "#ffffff")]; await pourer.pour(n.id, out, 0, (i) => (l[i] ||= Ink.page("blank", Ink.A4, "#ffffff")), (p, it) => { p.items[it.id] = it; }); delete n.kind; delete n.first; n.pages = l.map((p) => p.id); n.words = words.api(n.id).plain({ v: 1, blocks: out }).slice(0, 60000); n.read = n.updated; for (const p of l) await store.savePage(n.id, p); from.madeAt = l[0].id; await store.saveNote(n); if (!note && !easel.live) library(); return n.id; }
      doc.blocks = out; n.first = doc; n.words = words.api().plain(doc).slice(0, 60000); n.thumb = words.picture(doc); await store.saveNote(n); if (!note && !easel.live) library(); return n.id;
    } });
  // The program saves a file without a word: here it is said, with the way to it.
  window.appSaved = (path, good) => { if (!good || !path) return say(T("檔案沒有存成功", "The file was not saved"), true); const e = h("div", { class: "say", role: "status" }, T(`已存到下載資料夾：${path.split(/[\\/]/).pop()}`, `Saved to Downloads: ${path.split(/[\\/]/).pop()}`), h("button", { type: "button", class: "open-saved", onclick: () => { BookApp.show?.(path); e.remove(); } }, T("開啟資料夾", "Show in folder"))); document.body.append(e); setTimeout(() => e.remove(), 7000); };

  // More text after what the note says already; it waits while somebody is writing there.
  const appendText = async (blocks) => {
    const n0 = note; if (!n0 || !pourer || !blocks.length) return; await pourer.end(); if (note !== n0) return; await words.parts(); const l = words.api(n0.id).clean({ v: 1, blocks }).blocks;
    if (isBoard()) { const q = centre(), s = await pourer.set(n0.id, l, 520, q.p); s.end(); await pourer.open(q.p, { x: q.x - 260, y: q.y, w: 520, blocks: l, changed: true }); return pourer.end(); }
    let i = note.pages.length - 1; while (i > 0 && !Object.keys(pages.get(note.pages[i]).items).length) i--; const p = pages.get(note.pages[i]), old = Object.values(p.items).find((s) => pourer.isText(s) && s.pk.flow), all = old ? [...old.pk.d.blocks, ...l] : l; if (!old && (p.bg || Object.keys(p.items).length)) i++; if (old) change(p, [], [old]);
    await pourer.pour(n0.id, all, i, (k) => { if (k >= note.pages.length) addPage(note.pages.length, { paper: "blank", size: Ink.A4, tint: p.tint }); return pages.get(note.pages[k]); }, (q, it, was) => { change(q, [it], was ? [was] : []); touch(q); }, () => note !== n0); draw(true);
  };
  const soundIn = async (l) => { const n0 = note, f = l?.length ? l : await pick("audio/*,video/*,.m4a,.mp3,.wav,.aac,.flac,.ogg,.mp4,.mov,.mkv,.webm"); for (const x of f) { const { r, film } = await hearing.bring(n0, x); if (note !== n0) return; if (film) { say(T("尋找畫面變化", "Looking for changes in the picture")); const s = await hearing.scenes(x, () => {}).catch(() => []); if (s.length && note === n0) await putIn(s); } if (note === n0) hearing.open(n0, r); } };
  // Along with the talk: what is said is shown, and points are written into the note when that is switched on.
  let along = null;
  const alongOn = async () => {
    if (along || !rec.on || !(await hearing.need()) || !rec.on) return; const n0 = note, mine = rec.on, list = h("div", { class: "said" }), sw = h("input", { type: "checkbox", class: "switch", role: "switch" }), box = h("aside", { class: "along" }, h("div", { class: "top" }, h("b", {}, T("即時逐字稿", "Live transcript")), btn("close", T("收起", "Put away"), () => { box.hidden = true; })), h("label", { class: "row flip" }, h("span", {}, T("邊錄邊寫重點", "Write points along")), sw), list); $(".sheet").append(box);
    let from = 0, busy = false; const later = async () => !(safeJson(mem.npAis, {}).along) && (await hearing.still("along")); if (await later()) sw.closest("label").querySelector("span").textContent = T("錄完後寫重點", "Write points when it ends");
    const points = async (all, last) => { if (!sw.checked || busy || note !== n0 || (!last && (await later()))) return; const l = all.slice(from); if (!l.length || (!last && l.at(-1).to - l[0].from < 120000)) return; busy = true; from = all.length; let m = null; try { m = await digest.model(undefined, "along"); const r = await m.ask(`These are the last minutes of a talk about "${n0.title}", recognised by a machine. Write 1 to 5 points for the note in Traditional Chinese as written in Taiwan (terms in the language of the talk), each one line beginning with "- ", formulas in $. Put right what was misheard by its sense. Always keep definitions, formulas, numbers, dates, homework, what the exam asks. Nothing worth noting: answer with nothing.

${l.map((q) => q.s).join(" ")}`, { n: 700, temp: 0.2 }); await words.parts(); const t = r.text.split("\n").filter((x) => /^\s*[-•]/.test(x)).join("\n"); if (t && note === n0) await appendText([{ id: Ink.id(), t: "p", r: [{ s: hearing.clock(l[0].from), b: true }] }, ...words.api(n0.id).fromMarkdown(await hearing.trad(t)).blocks]); } catch (e) { oops(e); } finally { m?.done(); busy = false; } };
    const a = hearing.along(rec.stream, n0, { paused: () => rec.paused, said: (q, all) => { list.append(h("p", {}, h("time", {}, hearing.clock(q.from)), q.s)); list.scrollTop = 1e9; points(all); } }); along = { box, end: async () => { along = null; const all = await a.stop(); await a.save(mine); await points(all, true); box.remove(); } };
  };
  // Text of any length becomes the pages of an ordinary note.
  const makePages = async (title, blocks, files, where) => {
    await words.parts(); const f0 = where && Folders.byId(folders, where), [n, p0] = Store.newNote(title, f0 ? Folders.pathName(folders, where) : "", { paper: "blank", size: Ink.A4, tint: "#ffffff", cover: null }); n.folderId = where || null;
    for (const [k, b] of files) await store.putFile(n.id, String(k), b); const l = [p0], d = words.api(n.id).clean({ v: 1, blocks }); await pourer.pour(n.id, d.blocks, 0, (i) => (l[i] ||= Ink.page("blank", Ink.A4, "#ffffff")), (p, it) => { p.items[it.id] = it; });
    n.pages = l.map((p) => p.id); n.words = words.api(n.id).plain(d).slice(0, 60000); n.read = n.updated = Date.now(); for (const p of l) await store.savePage(n.id, p); await store.saveNote(n); await openNote(n.id); return n.id;
  };
  // Everything that is loaded only when it is asked for.
  if (window.BookApp?.keep) extras = Extras({ T, h, icon, btn, menu: (...a) => menu(...a), row, shut: () => shut(), say, oops, store, pick, words, figures, raw: Shelf(BookApp).raw, folders: () => folders, open: (id) => window.appDo("open", id), model: (told) => { if (!digest) throw new Error(T("此功能需要電腦版", "This needs the PC version")); return digest.model(told); },
    makeDoc: async (title, blocks, files) => { if (pourer) return makePages(title, blocks, files, folderId); await words.parts(); const [n] = Store.newNote(title, folderId ? Folders.pathName(folders, folderId) : ""); n.folderId = folderId || null; words.make(n); for (const [k, b] of files) await store.putFile(n.id, String(k), b); const d = words.api().clean({ v: 1, blocks }); n.first = d; n.words = words.api().plain(d).slice(0, 60000); n.thumb = words.picture(d); await store.saveNote(n); await openNote(n.id); return n.id; } });

  // Crash-recovered recordings
  for (const k of await store.left().catch(() => [])) {
    try {
      const [n, f] = k.split("/"), m = await store.note(n);
      if (!m) continue;
      const b = await store.joinParts(n, f, f.endsWith("m4a") ? "audio/mp4" : "audio/webm");
      if (!b) continue;
      let r = m.recs.find((x) => x.file === f);
      if (!r) { r = { id: f.replace(/\.[^.]+$/, ""), file: f, ms: 0, at: Date.now() }; m.recs.push(r); }
      if (!r.ms) r.ms = await Paper.seconds(b).catch(() => 0);
      m.updated = Math.max(Date.now(), (m.updated || 0) + 1);
      await store.saveNote(m);
    } catch (e) { oops(e); }
  }

  const pageShot = async (n, p) => {
    let b = note?.id === n.id ? backs.get(p.id)?.m || null : null;
    const loaded = new Map(), prev = new Map(), c = document.createElement("canvas");
    let keep = false;
    try {
      if (p.bg && !b) {
        b = await Paper.render(p, 1.6, store, n);
        if (b && note?.id === n.id && !backs.get(p.id)?.m) backs.set(p.id, { m: b, s: 1.6 });
      }
      for (const s of Object.values(p.items)) if (s.t === "i" && !loaded.has(s.f) && !(note?.id === n.id && pics.get(s.f))) {
        const f = await store.file(n.id, s.f);
        if (f) loaded.set(s.f, await createImageBitmap(f));
      }
      const k = 1.6; c.width = p.size[0] * k; c.height = p.size[1] * k;
      const q = c.getContext("2d"); q.scale(k, k);
      Ink.paper(q, p);
      if (b) q.drawImage(b, 0, 0, ...p.size);
      const o = note; note = n;
      try {
        for (const [f, m] of loaded) {
          if (o?.id === n.id && pics.has(f)) continue;
          if (o?.id !== n.id && pics.has(f)) prev.set(f, pics.get(f));
          pics.set(f, m);
        }
        Ink.order(p).forEach((s) => one(q, s.k === "tape" ? { ...s, open: true } : s));
        if (o?.id === n.id) keep = true;
      } finally {
        note = o;
      }
      return await new Promise((ok) => c.toBlob(ok, "image/png"));
    } finally {
      c.width = 0;
      for (const [f, m] of loaded) {
        if (prev.has(f)) { pics.set(f, prev.get(f)); let_go(m); }
        else if (!keep || note?.id !== n.id || pics.get(f) !== m) { if (pics.get(f) === m) pics.delete(f); let_go(m); }
      }
      if (b && backs.get(p.id)?.m !== b) let_go(b);
    }
  };
  const typed = (p) => Object.values(p.items).filter((s) => s.t === "x").sort((a, b) => a.y - b.y).map((s) => s.text).join("\n");
  const answer = async (o) => {
    const all = (await store.list()).filter((n) => !n.trash);
    if (o.do === "list") return { text: all.map((n) => `- ${n.title}${n.folder ? ` [${n.folder}]` : ""}: ${n.pages.length} pages${n.recs.length ? `, ${n.recs.length} recordings` : ""}${note?.id === n.id ? " (open)" : ""}`).join("\n") || "No notes yet." };
    const n = o.note ? all.find((x) => x.title === o.note) || all.find((x) => x.title.toLowerCase().includes(String(o.note).toLowerCase())) : note;
    if (!n) return { failed: true, text: o.note ? "No note with this title. Use list." : "No note is open." };
    if (o.do === "write") {
      const words2 = String(o.text || "").trim(); if (!words2) return { failed: true, text: "text is empty" };
      if (n.kind === "paint" || n.kind === "doc") return { failed: true, text: "Cannot write pages to this kind of note." };
      if (!note || note.id !== n.id) {
        if (easel.live) await easel.live.leave();
        else if (note) await flush();
        await openNote(n.id);
      }
      if (!note || note.id !== n.id || easel.live) return { failed: true, text: "Could not open the note." };
      const lines = [], g2 = document.createElement("canvas").getContext("2d"), like = pages.get(note.pages[note.pages.length - 1]), W0 = Ink.A4[0] - 110;
      g2.font = '17px "Segoe UI","Noto Sans TC","PingFang TC",sans-serif';
      for (const l of words2.split("\n")) { let u = ""; for (const ch of l) { if (g2.measureText(u + ch).width > W0) { lines.push(u); u = ch; } else u += ch; } lines.push(u); }
      const per = 36; const first = note.pages.length;
      for (let i = 0; i < lines.length; i += per) {
        const p = Ink.page("blank", Ink.A4, like?.bg ? Ink.TINT.white : like?.tint), c = Ink.dark(p) ? night : "#1d2530", at0 = Date.now(), put2 = (s) => { p.items[s.id] = s; };
        if (!i && o.title) put2({ t: "x", id: Ink.id(), x: 56, y: 44, w: W0, h: 40, text: String(o.title), size: 26, c, at: at0 });
        put2({ t: "x", id: Ink.id(), x: 56, y: 100, w: W0 + 6, h: 40, text: lines.slice(i, i + per).join("\n"), size: 17, c, at: at0 + 1 });
        pages.set(p.id, p); note.pages.push(p.id); touch(p);
      }
      layout(); side(); go(first); await flush();
      return { text: `Written on ${note.pages.length - first} new page(s), from page ${first + 1}.` };
    }
    if (o.do !== "read") return { failed: true, text: "do must be list, read or write" };
    if (n.lock && note?.id !== n.id) return { failed: true, text: "This note is locked." };
    if (note?.id === n.id) await flush();
    const m = note?.id === n.id ? nowPage() : 0, w = String(o.pages || "current"), r2 = w === "all" ? [0, n.pages.length - 1] : /^\d+/.test(w) ? [+w.match(/^\d+/)[0] - 1, +(w.match(/-\s*(\d+)/)?.[1] || w.match(/^\d+/)[0]) - 1] : [m, m], ids = n.pages.slice(Math.max(0, r2[0]), r2[1] + 1), out = [], text = [];
    for (const [i, id] of ids.slice(0, 8).entries()) { const p = await store.page(n.id, id); if (!p) continue; const f = Ink.id() + ".png"; await store.putFile(n.id, f, await pageShot(n, p)); out.push(await store.where(n.id, f)); text.push(`Page ${Math.max(0, r2[0]) + i + 1}: ${typed(p) || "(handwriting, see the picture)"}`); }
    return { text: `Note “${n.title}”, ${n.pages.length} pages.\n${text.join("\n")}${ids.length > 8 ? `\nOnly 8 of ${ids.length} pages.` : ""}`, files: out };
  };

  if (PC) az.on("given", async (g2) => { try { const b = await (await fetch(az.url(g2.path))).blob(), f = new File([b], g2.name, { type: g2.ext === "pdf" ? "application/pdf" : `image/${g2.ext === "jpg" ? "jpeg" : g2.ext}` }); if (easel.live) await easel.live.leave(); if (!note) await create(g2.name.replace(/\.[^.]+$/, "")); await putIn([f]); say(T("已放入筆記", "Put into the note")); } catch (e) { oops(e); } });
  const takers = async () => (PC ? az.call("give.list", { ext: "png" }).catch(() => []) : []);
  const onward = async (to) => { try { const p = note.pages[nowPage()], f = `page-${nowPage() + 1}.png`; await store.putFile(note.id, f, await blobOf((await shots([p]))[0])); await az.call("give.send", { to: to.pack, page: to.page, path: await store.where(note.id, f), text: note.title }); } catch (e) { oops(e); } };
  if (PC) az.on("tool", async (v) => { let o = v?.params ?? v?.body ?? {}; try { if (typeof o === "string") o = JSON.parse(o); if (!ai.is("zet") && !(await ai.allow())) { az.call("tool.answer", { call: v.call, text: "The user does not allow the AI to use the notes.", failed: true }).catch(() => {}); return; } if (o.do === "write") { const t = await ai.incoming(o.title, String(o.text || "")); if (t == null) { az.call("tool.answer", { call: v.call, text: "The user declined.", failed: true }).catch(() => {}); return; } o.text = t; } const a = await answer(o); az.call("tool.answer", { call: v.call, ...a }).catch(() => {}); } catch (e) { az.call("tool.answer", { call: v.call, text: e?.text || e?.message || String(e), failed: true }).catch(() => {}); } });

  await replayPending();
  await library();
  if (window.BookApp?.keep) {
    const first = Welcome({
      T, h, icon, touch: !BookApp.pc, models, state: { get: () => mem.npWelcome, set: (k, v) => { mem.npWelcome = JSON.stringify(v); } },
      language: (v) => { if (v === undefined) return T("zh-TW", "en"); mem.npLang = v === "en" ? "en" : "zh"; location.reload(); },
      packs: packs && { list: packs.offers, load: (id, told) => packs.load(id, told).then(() => true, () => false) }, speech: hearing?.live && { ready: hearing.ready, get: hearing.get }, ais: () => (BookApp.pc && digest ? digest.others() : Promise.resolve([])),
      choose: ({ theme, ai: way, action }) => { if (theme !== undefined) { if (theme) mem.npTheme = theme; else delete mem.npTheme; colours(); } if (way) mem.npAis = JSON.stringify({ ...safeJson(mem.npAis, {}), digest: way, text: way }); if (action === "new") create().catch(oops); else if (action === "import") bringIn(); else if (action === "guide") guide().catch(oops); },
    });
    welcome = first; if (first.needed() && !notes.length) first.start();
  }
  window.NotePlus = {
    easel, newArt, tour, answer, setWhole, airOn, openSettings, setPageDir, setCoverSingle, getDir: pageDir,
    get air() { return air; }, get whole() { return whole; }, setRead, get read() { return read; },
    openNote, closeNote, library, create, putIn, get note() { return note; }, get folders() { return folders; },
    get folderId() { return folderId; }, set folderId(v) { folderId = v; }, pages, flush, nowPage,
    get device() { return deviceMode; }, get zoom() { return z; },
  };
})().catch((e) => { document.body.textContent = e?.text || e?.message || String(e); });
