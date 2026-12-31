// Choosing and marking text on PDF pages of a note.
"use strict";
const PdfMark = (opts) => {
  const cfg = opts && typeof opts === "object" ? opts : {};
  const T = typeof cfg.T === "function" ? cfg.T : (zh, en) => (en != null ? String(en) : String(zh || ""));
  const hFn = typeof cfg.h === "function" ? cfg.h : null;
  const iconFn = typeof cfg.icon === "function" ? cfg.icon : null;
  const menuFn = typeof cfg.menu === "function" ? cfg.menu : null;
  const shutFn = typeof cfg.shut === "function" ? cfg.shut : null;
  const sayFn = typeof cfg.say === "function" ? cfg.say : null;
  const wordsFn = typeof cfg.words === "function" ? cfg.words : null;
  const view = cfg.view && typeof cfg.view === "object" ? cfg.view : null;
  const changeFn = typeof cfg.change === "function" ? cfg.change : null;
  const insertFn = typeof cfg.insert === "function" ? cfg.insert : null;
  const copyFn = typeof cfg.copy === "function" ? cfg.copy : null;
  const searchFn = typeof cfg.search === "function" ? cfg.search : view && typeof view.search === "function" ? view.search : null;
  const aiFn = typeof cfg.ai === "function" ? cfg.ai : typeof cfg.ask === "function" ? cfg.ask : view && typeof view.ai === "function" ? view.ai : view && typeof view.ask === "function" ? view.ask : null;
  const goFn = typeof cfg.go === "function" ? cfg.go : view && typeof view.go === "function" ? view.go : view && typeof view.jump === "function" ? view.jump : null;
  const redrawFn = typeof cfg.redraw === "function" ? cfg.redraw : view && typeof view.redraw === "function" ? view.redraw : view && typeof view.render === "function" ? view.render : null;
  const onRefFn = typeof cfg.onRef === "function" ? cfg.onRef : view && typeof view.onRef === "function" ? view.onRef : null;

  const COLOURS = ["yellow", "green", "blue", "pink", "purple"];
  const HEX = Object.assign(Object.create(null), {
    yellow: "#f2d04e",
    green: "#59c48a",
    blue: "#5da9e9",
    pink: "#ee7ea6",
    purple: "#a688e8"
  });
  const KINDS = ["highlight", "underline", "strike"];
  const RE_CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  const RE_WORD = /[\p{L}\p{N}_]/u;
  const RE_SPACE = /^\s$/;
  const RE_BIB_HEAD = /^(?:\d+\.?\s*)?(?:references|bibliography|works\s+cited|參考文獻|引用文獻)\s*$/i;
  const RE_FIG_DEF = /^(?:Figure|Fig\.?|附?圖)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?)\s*([:.：—–\-])\s*(.*)$/i;
  const RE_TAB_DEF = /^(?:Table|Tab\.?|附?表)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?)\s*([:.：—–\-])\s*(.*)$/i;
  const RE_EQ_DEF_HEAD = /^(?:Equation|Eq\.?|公式|方程|式)\s*(?:\(|（)?\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?)\s*(?:\)|）)?\s*[:.：]\s*(.+)$/i;
  const RE_EQ_DEF_TAIL = /^(.+?)\s*(?:\(|（)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?)\s*(?:\)|）)\s*$/;
  const RE_MATH = /[=+×÷∑∫≈≠≤≥∈→←^_/α-ωΑ-Ω\\]|(?:\s{2,})/;
  const RE_BIB_BRACKET = /^\[(\d{1,4})\]\s+(.+)$/;
  const RE_BIB_NUM = /^(\d{1,4})\.\s+(.+)$/;
  const RE_FIG_REF = /(?:\b(?:Figures?|Figs?\.?)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?(?:\s*(?:,|and|&|-|–)\s*[A-Z]?\d+(?:[.-]\d+)?[a-z]?)*))|(?:(附?圖)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?))/gi;
  const RE_TAB_REF = /(?:\b(?:Tables?|Tabs?\.?)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?(?:\s*(?:,|and|&|-|–)\s*[A-Z]?\d+(?:[.-]\d+)?[a-z]?)*))|(?:(附?表)\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?))/gi;
  const RE_EQ_REF = /(?:\b(?:Equations?|Eqs?\.?)\s*(?:\(|（)?\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?(?:\s*(?:,|and|&|-|–)\s*(?:\(|（)?[A-Z]?\d+(?:[.-]\d+)?[a-z]?(?:\)|）)?)*)\s*(?:\)|）)?)|(?:(?:公式|方程|式)\s*(?:\(|（)?\s*([A-Z]?\d+(?:[.-]\d+)?[a-z]?)\s*(?:\)|）)?)/gi;
  const RE_CIT_BRACKET = /\[(\d+(?:\s*(?:,|–|-)\s*\d+)*)\]/g;
  const RE_CIT_WORD = /\b(?:Refs?\.?|References?)\s*\[?(\d{1,4})\]?/gi;

  let closed = false;
  let seq = 1;
  let lastColour = "yellow";
  let drag = null;
  let selection = null;
  let lastClick = { pid: null, x: 0, y: 0, t: 0, count: 0 };
  let activePopover = null;
  let activeRefPreview = null;
  let activeMenu = null;
  let queue = Promise.resolve();

  const layouts = new Map();
  const pending = new Map();
  const pageRefs = new Map();
  const refDefs = new Map();
  const seenPages = [];
  const seenSet = new Set();
  const mounted = new Set();
  const listeners = [];

  const uid = () => "h" + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
  const round2 = (v) => Math.round(v * 100) / 100;
  const safeStr = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const colourLabel = (c) => {
    if (c === "yellow") return T("黃色", "Yellow");
    if (c === "green") return T("綠色", "Green");
    if (c === "blue") return T("藍色", "Blue");
    if (c === "pink") return T("粉紅", "Pink");
    if (c === "purple") return T("紫色", "Purple");
    return T("其他顏色", "Other colour");
  };
  const typeLabel = (t) => {
    if (t === "figure") return T("圖", "Figure");
    if (t === "table") return T("表", "Table");
    if (t === "formula") return T("公式", "Formula");
    return T("參考文獻", "Reference");
  };
  const pageCite = (a, b) => {
    if (b != null && b !== a) return T("第 " + a + "–" + b + " 頁", "pp. " + a + "–" + b);
    return T("第 " + a + " 頁", "p. " + a);
  };
  const pageHeading = (n) => T("第 " + n + " 頁", "Page " + n);
  const pageKey = (p) => (p && typeof p.id === "string" && p.id ? p.id : p);
  const trackPage = (p) => {
    if (!p || typeof p !== "object") return;
    const k = pageKey(p);
    if (!seenSet.has(k)) {
      seenSet.add(k);
      seenPages.push(p);
    }
  };
  const getPageList = () => {
    if (view) {
      const vp = typeof view.pages === "function" ? view.pages() : view.pages;
      if (Array.isArray(vp)) return vp.filter((p) => p && typeof p === "object");
      if (vp instanceof Map) {
        if (view.note && Array.isArray(view.note.pages)) {
          const out = [];
          for (const id of view.note.pages) {
            const pg = vp.get(id);
            if (pg) out.push(pg);
          }
          if (out.length) return out;
        }
        return Array.from(vp.values()).filter((p) => p && typeof p === "object");
      }
      if (vp && typeof vp === "object") {
        if (view.note && Array.isArray(view.note.pages)) {
          const out = [];
          for (const id of view.note.pages) if (vp[id]) out.push(vp[id]);
          if (out.length) return out;
        }
        return Object.values(vp).filter((p) => p && typeof p === "object");
      }
    }
    return seenPages.slice();
  };
  const pageOrder = (p) => {
    const list = getPageList();
    const k = pageKey(p);
    for (let i = 0; i < list.length; i++) if (list[i] === p || pageKey(list[i]) === k) return i;
    if (p && p.bg && Number.isFinite(p.bg.n) && p.bg.n > 0) return Math.floor(p.bg.n) - 1;
    return seenPages.indexOf(p);
  };
  const pageNumber = (p, fallbackIdx) => {
    if (p && p.bg && Number.isFinite(p.bg.n) && p.bg.n > 0) return Math.floor(p.bg.n);
    const ord = pageOrder(p);
    if (ord >= 0) return ord + 1;
    return Number.isFinite(fallbackIdx) ? fallbackIdx + 1 : 1;
  };
  const resolveColour = (c) => {
    if (typeof c === "string") {
      if (HEX[c]) return HEX[c];
      if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
    }
    return HEX.yellow;
  };
  const accentColour = () => {
    try {
      if (typeof document !== "undefined" && typeof getComputedStyle === "function" && document.documentElement) {
        const v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
        if (v) return v;
      }
    } catch {}
    return HEX.blue;
  };
  const normQuad = (q) => {
    if (!q) return null;
    let x, y, w, h;
    if (Array.isArray(q) && q.length >= 4) {
      x = Number(q[0]); y = Number(q[1]); w = Number(q[2]); h = Number(q[3]);
    } else if (typeof q === "object") {
      x = Number(q.x); y = Number(q.y); w = Number(q.w); h = Number(q.h);
    } else return null;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
    if (w < 0 || h <= 0) return null;
    return [round2(x), round2(y), round2(w), round2(h)];
  };
  const normQuads = (qs) => {
    if (!Array.isArray(qs)) return [];
    const out = [];
    for (let i = 0; i < qs.length; i++) {
      const q = normQuad(qs[i]);
      if (q) out.push(q);
    }
    return out;
  };
  const pageMarks = (page) => {
    if (!page || !page.items || typeof page.items !== "object") return [];
    const out = [];
    const entries = Array.isArray(page.items) ? page.items.map((v, i) => [String(i), v]) : Object.entries(page.items);
    for (let i = 0; i < entries.length; i++) {
      const [k, it] = entries[i];
      if (!it || typeof it !== "object" || it.t !== "h") continue;
      out.push({ raw: it, id: typeof it.id === "string" && it.id ? it.id : k, kind: KINDS.includes(it.kind) ? it.kind : "highlight", colour: typeof it.colour === "string" && it.colour ? it.colour : "yellow", quads: normQuads(it.quads), quote: typeof it.quote === "string" ? it.quote : "", note: typeof it.note === "string" ? it.note : "", at: Number.isFinite(it.at) ? it.at : 0 });
    }
    return out;
  };
  const noteBadgeRect = (quads) => {
    if (!quads.length) return null;
    const q = quads[0];
    const sz = Math.max(8, Math.min(14, q[3]));
    return [round2(q[0] + q[2] + 3), round2(q[1] + (q[3] - sz) / 2), round2(sz), round2(sz)];
  };
  const hitRect = (r, x, y, pad) => x >= r[0] - pad && x <= r[0] + r[2] + pad && y >= r[1] - pad && y <= r[1] + r[3] + pad;
  const hitMark = (page, x, y) => {
    const ms = pageMarks(page);
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      if (m.note) {
        const b = noteBadgeRect(m.quads);
        if (b && hitRect(b, x, y, 4)) return { mark: m.raw, meta: m, badge: true };
      }
      for (let j = 0; j < m.quads.length; j++) {
        if (hitRect(m.quads[j], x, y, 2)) return { mark: m.raw, meta: m, badge: false };
      }
    }
    return null;
  };
  const toScreen = (page, x, y) => {
    try {
      if (view && typeof view.screen === "function") {
        const pt = view.screen(page, x, y);
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) return { x: pt.x, y: pt.y };
      }
      if (view && typeof view.toScreen === "function") {
        const pt = view.toScreen(page, x, y);
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) return { x: pt.x, y: pt.y };
      }
    } catch {}
    return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
  };
  const redraw = () => {
    if (closed || !redrawFn) return;
    try { redrawFn(); } catch {}
  };
  const say = (msg) => {
    if (closed || !sayFn) return;
    try { sayFn(msg); } catch {}
  };
  const shut = () => {
    clearMountedPopovers();
    if (shutFn) {
      try { shutFn(); } catch {}
    }
  };
  const makeEl = (tag, styleText, text) => {
    let el = null;
    if (hFn) {
      try { el = hFn(tag, null); } catch {}
    }
    if (!el && typeof document !== "undefined" && typeof document.createElement === "function") {
      el = document.createElement(tag);
    }
    if (!el) return null;
    if (styleText && el.style) {
      if (typeof el.style.cssText === "string") el.style.cssText = styleText;
      else el.style.cssText = styleText;
    }
    if (text != null) el.textContent = String(text);
    return el;
  };
  const appendChild = (parent, child) => {
    if (!parent || !child) return;
    if (typeof parent.appendChild === "function") parent.appendChild(child);
    else if (Array.isArray(parent.children)) parent.children.push(child);
  };
  const mountRoot = () => {
    if (view && view.root) return view.root;
    if (view && view.el) return view.el;
    if (typeof document !== "undefined" && document.body) return document.body;
    return null;
  };
  const on = (el, ev, fn) => {
    if (!el || typeof el.addEventListener !== "function") return;
    el.addEventListener(ev, fn);
    listeners.push([el, ev, fn]);
  };
  const removeNode = (el) => {
    if (!el) return;
    mounted.delete(el);
    try {
      if (typeof el.remove === "function") el.remove();
      else if (el.parentNode && typeof el.parentNode.removeChild === "function") el.parentNode.removeChild(el);
    } catch {}
  };
  const clearMountedPopovers = () => {
    if (activePopover) { removeNode(activePopover); activePopover = null; }
    if (activeMenu && activeMenu.el) { removeNode(activeMenu.el); }
    activeMenu = null;
    activeRefPreview = null;
  };

  const groupRows = (boxes, medH) => {
    const sorted = boxes.slice().sort((a, b) => (a.ym - b.ym) || (a.x - b.x));
    const rows = [];
    for (let i = 0; i < sorted.length; i++) {
      const b = sorted[i];
      let best = null;
      let bestD = Infinity;
      for (let j = rows.length - 1; j >= 0 && j >= rows.length - 6; j--) {
        const r = rows[j];
        const minH = Math.min(b.h, r.h);
        const ov = Math.min(b.y1, r.y1) - Math.max(b.y, r.y0);
        const dy = Math.abs(b.ym - r.ym);
        if ((ov > minH * 0.35 || dy <= Math.max(minH, medH) * 0.45) && dy < bestD) {
          best = r;
          bestD = dy;
        }
      }
      if (best) {
        best.boxes.push(b);
        best.y0 = Math.min(best.y0, b.y);
        best.y1 = Math.max(best.y1, b.y1);
        best.h = best.y1 - best.y0;
        best.ym = (best.ym * (best.boxes.length - 1) + b.ym) / best.boxes.length;
      } else {
        rows.push({ boxes: [b], y0: b.y, y1: b.y1, h: b.h, ym: b.ym });
      }
    }
    rows.sort((a, b) => a.ym - b.ym);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      r.boxes.sort((a, b) => a.x - b.x);
      r.x0 = r.boxes[0].x;
      r.x1 = r.boxes[r.boxes.length - 1].x1;
    }
    return rows;
  };

  const findGutter = (rows, boxes, medH) => {
    if (rows.length < 2) return null;
    let minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].x < minX) minX = boxes[i].x;
      if (boxes[i].x1 > maxX) maxX = boxes[i].x1;
    }
    const spanX = maxX - minX;
    if (spanX < medH * 6) return null;
    const minGap = Math.max(8, medH * 0.9);
    const lo = minX + spanX * 0.25;
    const hi = minX + spanX * 0.75;
    const step = Math.max(2, spanX / 120);
    const candidates = [];
    for (let gx = lo; gx <= hi; gx += step) {
      let bothSplit = 0, leftOnly = 0, rightOnly = 0;
      let lMinY = Infinity, lMaxY = -Infinity, lMaxX = -Infinity;
      let rMinY = Infinity, rMaxY = -Infinity, rMinX = Infinity;
      let splitMinY = Infinity, splitMaxY = -Infinity;
      const crossedYs = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        let crosses = false;
        let maxLX = -Infinity, minRX = Infinity;
        let hasL = false, hasR = false;
        for (let j = 0; j < r.boxes.length; j++) {
          const b = r.boxes[j];
          if (b.x < gx && b.x1 > gx) { crosses = true; break; }
          if (b.x1 <= gx) { hasL = true; if (b.x1 > maxLX) maxLX = b.x1; }
          else { hasR = true; if (b.x < minRX) minRX = b.x; }
        }
        if (crosses) { crossedYs.push(r.ym); continue; }
        if (hasL && hasR) {
          if (minRX - maxLX >= minGap) {
            bothSplit++;
            if (r.y0 < splitMinY) splitMinY = r.y0;
            if (r.y1 > splitMaxY) splitMaxY = r.y1;
            if (r.y0 < lMinY) lMinY = r.y0;
            if (r.y1 > lMaxY) lMaxY = r.y1;
            if (maxLX > lMaxX) lMaxX = maxLX;
            if (r.y0 < rMinY) rMinY = r.y0;
            if (r.y1 > rMaxY) rMaxY = r.y1;
            if (minRX < rMinX) rMinX = minRX;
          } else {
            crossedYs.push(r.ym);
          }
        } else if (hasL) {
          leftOnly++;
          if (r.y0 < lMinY) lMinY = r.y0;
          if (r.y1 > lMaxY) lMaxY = r.y1;
          if (maxLX > lMaxX) lMaxX = maxLX;
        } else if (hasR) {
          rightOnly++;
          if (r.y0 < rMinY) rMinY = r.y0;
          if (r.y1 > rMaxY) rMaxY = r.y1;
          if (minRX < rMinX) rMinX = minRX;
        }
      }
      const overlap = Math.min(lMaxY, rMaxY) - Math.max(lMinY, rMinY);
      const staggered = bothSplit === 0 && leftOnly >= 2 && rightOnly >= 2 && overlap > medH * 0.5 && (rMinX - lMaxX) >= minGap;
      const valid = bothSplit >= 2 || (bothSplit >= 1 && (leftOnly + rightOnly) >= 1 && overlap > medH * 0.5) || staggered;
      if (!valid) continue;
      const bandY0 = staggered ? Math.max(lMinY, rMinY) : splitMinY;
      const bandY1 = staggered ? Math.min(lMaxY, rMaxY) : splitMaxY;
      let internalCrossed = 0;
      let inBandRows = 0;
      for (let i = 0; i < rows.length; i++) {
        if (rows[i].ym >= bandY0 && rows[i].ym <= bandY1) inBandRows++;
      }
      for (let i = 0; i < crossedYs.length; i++) {
        if (crossedYs[i] >= bandY0 && crossedYs[i] <= bandY1) internalCrossed++;
      }
      if (inBandRows > 0 && internalCrossed > Math.floor(inBandRows * 0.2)) continue;
      const score = bothSplit * 4 + (staggered ? (leftOnly + rightOnly) * 2 : 0) + Math.min(leftOnly, rightOnly) - internalCrossed * 6;
      candidates.push({ gx, score });
    }
    if (!candidates.length) return null;
    let bestScore = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].score > bestScore) bestScore = candidates[i].score;
    }
    const top = candidates.filter((c) => c.score === bestScore);
    let runStart = top[0].gx, runEnd = top[0].gx, bestStart = runStart, bestEnd = runEnd;
    for (let i = 1; i < top.length; i++) {
      if (top[i].gx - runEnd <= step * 1.6) {
        runEnd = top[i].gx;
      } else {
        if (runEnd - runStart > bestEnd - bestStart) { bestStart = runStart; bestEnd = runEnd; }
        runStart = top[i].gx; runEnd = top[i].gx;
      }
    }
    if (runEnd - runStart > bestEnd - bestStart) { bestStart = runStart; bestEnd = runEnd; }
    return (bestStart + bestEnd) / 2;
  };

  const buildLayout = (rawWords) => {
    const boxes = [];
    if (Array.isArray(rawWords)) {
      const lim = Math.min(rawWords.length, 100000);
      for (let i = 0; i < lim; i++) {
        const b = rawWords[i];
        if (!b || typeof b !== "object") continue;
        const s = typeof b.s === "string" ? b.s : "";
        if (!s) continue;
        const x = Number(b.x), y = Number(b.y), w = Number(b.w), h = Number(b.h);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) continue;
        if (w < 0 || h <= 0) continue;
        boxes.push({ s, x, y, w, h, x1: x + w, y1: y + h, ym: y + h / 2, id: i });
      }
    }
    if (!boxes.length) return { boxes: [], lines: [], chars: [], words: [], bands: [], gutter: null };
    const hs = boxes.map((b) => b.h).sort((a, b) => a - b);
    const medH = hs[hs.length >> 1] || 12;
    const rawRows = groupRows(boxes, medH);
    const gutter = findGutter(rawRows, boxes, medH);
    const minGap = Math.max(8, medH * 0.9);
    const bands = [];
    const lines = [];

    const emitLines = (bList, bandIdx, col) => {
      if (!bList.length) return;
      const rs = groupRows(bList, medH);
      for (let i = 0; i < rs.length; i++) {
        const r = rs[i];
        lines.push({
          index: lines.length,
          band: bandIdx,
          col,
          x: r.x0,
          y: r.y0,
          w: r.x1 - r.x0,
          h: r.y1 - r.y0,
          ym: r.ym,
          boxes: r.boxes,
          text: "",
          charStart: 0,
          charEnd: -1,
          offsets: []
        });
      }
    };

    if (gutter === null) {
      const band = { index: 0, isTwoCol: false, gutter: null, y0: rawRows[0].y0, y1: rawRows[rawRows.length - 1].y1 };
      bands.push(band);
      emitLines(boxes, 0, 0);
    } else {
      const kindOf = rawRows.map((r) => {
        let maxLX = -Infinity, minRX = Infinity, hasL = false, hasR = false;
        for (let j = 0; j < r.boxes.length; j++) {
          const b = r.boxes[j];
          if (b.x < gutter && b.x1 > gutter) return "span";
          if (b.x1 <= gutter) { hasL = true; if (b.x1 > maxLX) maxLX = b.x1; }
          else { hasR = true; if (b.x < minRX) minRX = b.x; }
        }
        if (hasL && hasR && minRX - maxLX < minGap) return "span";
        return "split";
      });
      let i = 0;
      while (i < rawRows.length) {
        const k = kindOf[i];
        let j = i + 1;
        while (j < rawRows.length && kindOf[j] === k) j++;
        const slice = rawRows.slice(i, j);
        const flat = [];
        for (let m = 0; m < slice.length; m++) {
          for (let q = 0; q < slice[m].boxes.length; q++) flat.push(slice[m].boxes[q]);
        }
        const y0 = slice[0].y0;
        const y1 = slice[slice.length - 1].y1;
        if (k === "split") {
          const left = [], right = [];
          for (let m = 0; m < flat.length; m++) {
            const b = flat[m];
            if (b.x + b.w / 2 < gutter) left.push(b);
            else right.push(b);
          }
          if (left.length && right.length) {
            const bi = bands.length;
            bands.push({ index: bi, isTwoCol: true, gutter, y0, y1 });
            emitLines(left, bi, 0);
            emitLines(right, bi, 1);
          } else {
            const bi = bands.length;
            bands.push({ index: bi, isTwoCol: false, gutter: null, y0, y1 });
            emitLines(flat, bi, 0);
          }
        } else {
          const bi = bands.length;
          bands.push({ index: bi, isTwoCol: false, gutter: null, y0, y1 });
          emitLines(flat, bi, 0);
        }
        i = j;
      }
    }

    const chars = [];
    const words = [];
    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      ln.charStart = chars.length;
      let text = "";
      let prev = null;
      let prevLast = "";
      for (let bi = 0; bi < ln.boxes.length; bi++) {
        const b = ln.boxes[bi];
        const arr = Array.from(b.s);
        if (!arr.length) continue;
        if (prev) {
          const gap = b.x - prev.x1;
          const minH = Math.min(prev.h, b.h);
          const bothCJK = RE_CJK.test(prevLast) && RE_CJK.test(arr[0]);
          const needSpace = gap > minH * 0.14 && !RE_SPACE.test(prevLast) && !RE_SPACE.test(arr[0]) && !(bothCJK && gap < minH * 0.45);
          if (needSpace) {
            const ci = chars.length;
            chars.push({ index: ci, ch: " ", x: prev.x1, y: Math.min(prev.y, b.y), w: Math.max(0, gap), h: Math.max(prev.h, b.h), line: li, col: ln.col, band: ln.band, boxId: -1, virtual: true, word: -1 });
            ln.offsets.push([text.length, text.length + 1, ci]);
            text += " ";
          }
        }
        const cw = arr.length ? b.w / arr.length : 0;
        for (let k = 0; k < arr.length; k++) {
          const ci = chars.length;
          const ch = arr[k];
          chars.push({ index: ci, ch, x: b.x + k * cw, y: b.y, w: cw, h: b.h, line: li, col: ln.col, band: ln.band, boxId: b.id, virtual: false, word: -1 });
          ln.offsets.push([text.length, text.length + ch.length, ci]);
          text += ch;
        }
        prev = b;
        prevLast = arr[arr.length - 1];
      }
      ln.text = text;
      ln.charEnd = chars.length - 1;
      const cls = (c) => (RE_SPACE.test(c.ch) ? "sp" : RE_CJK.test(c.ch) ? "cjk" : RE_WORD.test(c.ch) ? "wd" : "pu");
      let cur = null;
      for (let ci = ln.charStart; ci <= ln.charEnd; ci++) {
        const c = chars[ci];
        const cl = cls(c);
        const same = cur && cur.cl === cl && cl !== "pu" && (cl !== "cjk" || cur.boxId === c.boxId);
        if (same) {
          cur.end = ci;
          c.word = cur.id;
        } else {
          const id = words.length;
          cur = { id, start: ci, end: ci, line: li, cl, boxId: c.boxId };
          words.push(cur);
          c.word = id;
        }
      }
    }
    return { boxes, lines, chars, words, bands, gutter };
  };

  const hitChar = (layout, x, y, strict) => {
    if (!layout || !layout.chars.length) return null;
    if (strict) {
      let best = null, bestD = Infinity;
      for (let i = 0; i < layout.chars.length; i++) {
        const c = layout.chars[i];
        if (c.virtual) continue;
        if (x >= c.x - 4 && x <= c.x + c.w + 4 && y >= c.y - 4 && y <= c.y + c.h + 4) {
          const d = Math.hypot(x - (c.x + c.w / 2), y - (c.y + c.h / 2));
          if (d < bestD) { bestD = d; best = c; }
        }
      }
      return best ? { char: best, index: best.index } : null;
    }
    let band = layout.bands[0];
    let bestBandD = Infinity;
    for (let i = 0; i < layout.bands.length; i++) {
      const b = layout.bands[i];
      const d = y < b.y0 ? b.y0 - y : y > b.y1 ? y - b.y1 : 0;
      if (d < bestBandD) { bestBandD = d; band = b; }
    }
    let targetCol = null;
    if (band && band.isTwoCol && band.gutter != null) targetCol = x < band.gutter ? 0 : 1;
    let cand = [];
    for (let i = 0; i < layout.lines.length; i++) {
      const ln = layout.lines[i];
      if (ln.charEnd < ln.charStart) continue;
      if (band && ln.band === band.index && (targetCol === null || ln.col === targetCol)) cand.push(ln);
    }
    if (!cand.length) {
      for (let i = 0; i < layout.lines.length; i++) {
        const ln = layout.lines[i];
        if (ln.charEnd < ln.charStart) continue;
        if (targetCol === null || ln.col === targetCol) cand.push(ln);
      }
    }
    if (!cand.length) cand = layout.lines.filter((ln) => ln.charEnd >= ln.charStart);
    if (!cand.length) return null;
    let bestLn = cand[0], bestLnD = Infinity;
    for (let i = 0; i < cand.length; i++) {
      const ln = cand[i];
      const d = y < ln.y ? ln.y - y : y > ln.y + ln.h ? y - (ln.y + ln.h) : 0;
      if (d < bestLnD || (d === bestLnD && Math.abs(y - ln.ym) < Math.abs(y - bestLn.ym))) {
        bestLnD = d; bestLn = ln;
      }
    }
    const first = layout.chars[bestLn.charStart];
    const last = layout.chars[bestLn.charEnd];
    if (x <= first.x) return { char: first, index: first.index };
    if (x >= last.x + last.w) return { char: last, index: last.index };
    let bestC = first, bestD = Infinity, bestCD = Infinity;
    for (let i = bestLn.charStart; i <= bestLn.charEnd; i++) {
      const c = layout.chars[i];
      if (c.virtual) continue;
      const d = x < c.x ? c.x - x : x > c.x + c.w ? x - (c.x + c.w) : 0;
      const cd = Math.abs(x - (c.x + c.w / 2));
      if (d < bestD || (d === 0 && bestD === 0 && cd < bestCD)) { bestD = d; bestCD = cd; bestC = c; }
    }
    return { char: bestC, index: bestC.index };
  };

  const rangeQuadsAndText = (layout, sIdx, eIdx) => {
    if (!layout || !layout.chars.length) return { quads: [], text: "" };
    const a = Math.max(0, Math.min(sIdx, eIdx));
    const b = Math.min(layout.chars.length - 1, Math.max(sIdx, eIdx));
    if (b < a) return { quads: [], text: "" };
    const quads = [];
    let text = "";
    let curLine = -1;
    let minX = 0, minY = 0, maxX = 0, maxY = 0;
    const flush = () => {
      if (curLine >= 0 && maxY > minY) quads.push([round2(minX), round2(minY), round2(Math.max(0, maxX - minX)), round2(maxY - minY)]);
      curLine = -1;
    };
    for (let i = a; i <= b; i++) {
      const c = layout.chars[i];
      if (curLine !== c.line) {
        if (curLine >= 0) { flush(); text += "\n"; }
        curLine = c.line;
        minX = c.x; minY = c.y; maxX = c.x + c.w; maxY = c.y + c.h;
      } else {
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.x + c.w > maxX) maxX = c.x + c.w;
        if (c.y + c.h > maxY) maxY = c.y + c.h;
      }
      text += c.ch;
    }
    flush();
    return { quads, text };
  };

  const expandRangeSpec = (raw) => {
    const out = [];
    const seen = new Set();
    const parts = String(raw || "").split(/\s*(?:,|and|&)\s*/i);
    for (let i = 0; i < parts.length && out.length < 50; i++) {
      const p = parts[i].replace(/[()（）\[\]]/g, "").trim();
      if (!p) continue;
      const rm = /^(\d+)\s*[-–]\s*(\d+)$/.exec(p);
      if (rm) {
        const a = parseInt(rm[1], 10);
        const b = parseInt(rm[2], 10);
        if (Number.isSafeInteger(a) && Number.isFinite(b) && b >= a) {
          const lim = Number.isSafeInteger(b) ? Math.min(b, a + 19) : a + 19;
          for (let n = a; n <= lim && out.length < 50; n++) {
            const k = String(n);
            if (!seen.has(k)) { seen.add(k); out.push(k); }
          }
          continue;
        }
      }
      if (!seen.has(p)) { seen.add(p); out.push(p); }
    }
    return out;
  };

  const lineSubQuads = (layout, ln, startOff, endOff) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < ln.offsets.length; i++) {
      const [o0, o1, ci] = ln.offsets[i];
      if (o1 > startOff && o0 < endOff) {
        const c = layout.chars[ci];
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.x + c.w > maxX) maxX = c.x + c.w;
        if (c.y + c.h > maxY) maxY = c.y + c.h;
      }
    }
    if (!Number.isFinite(minX) || maxY <= minY) return [[round2(ln.x), round2(ln.y), round2(ln.w), round2(ln.h)]];
    return [[round2(minX), round2(minY), round2(Math.max(1, maxX - minX)), round2(maxY - minY)]];
  };

  const extractPageRefs = (layout, pageNum, pageId) => {
    const defs = [];
    const mentions = [];
    if (!layout || !layout.lines.length) return { defs, mentions };
    const lines = layout.lines;
    let inBib = false;
    const defSkipPrefix = new Map();

    const collectCont = (startIdx, maxExtra, stopRe) => {
      const base = lines[startIdx];
      let text = base.text.trim();
      const quads = [[round2(base.x), round2(base.y), round2(base.w), round2(base.h)]];
      let prev = base;
      for (let j = startIdx + 1; j < lines.length && j <= startIdx + maxExtra; j++) {
        const nxt = lines[j];
        if (nxt.band !== base.band || nxt.col !== base.col) break;
        const vGap = nxt.y - (prev.y + prev.h);
        if (vGap > Math.max(prev.h, nxt.h) * 1.35) break;
        const nt = nxt.text.trim();
        if (!nt || RE_BIB_HEAD.test(nt) || RE_FIG_DEF.test(nt) || RE_TAB_DEF.test(nt) || RE_BIB_BRACKET.test(nt)) break;
        if (stopRe && stopRe.test(nt)) break;
        text += (RE_CJK.test(text[text.length - 1] || "") && RE_CJK.test(nt[0] || "") ? "" : " ") + nt;
        quads.push([round2(nxt.x), round2(nxt.y), round2(nxt.w), round2(nxt.h)]);
        prev = nxt;
      }
      return { text, quads };
    };

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const txt = ln.text.trim();
      if (!txt) continue;
      if (RE_BIB_HEAD.test(txt)) { inBib = true; continue; }
      let m;
      if ((m = RE_FIG_DEF.exec(txt))) {
        const num = m[1];
        const cont = collectCont(i, 4, null);
        defs.push({ type: "figure", number: num, key: "figure:" + num.toLowerCase(), text: cont.text, page: pageNum, pageId, quads: cont.quads });
        defSkipPrefix.set(i, m[0].length - (m[3] || "").length);
        continue;
      }
      if ((m = RE_TAB_DEF.exec(txt))) {
        const num = m[1];
        const cont = collectCont(i, 4, null);
        defs.push({ type: "table", number: num, key: "table:" + num.toLowerCase(), text: cont.text, page: pageNum, pageId, quads: cont.quads });
        defSkipPrefix.set(i, m[0].length - (m[3] || "").length);
        continue;
      }
      if ((m = RE_EQ_DEF_HEAD.exec(txt))) {
        const num = m[1];
        defs.push({ type: "formula", number: num, key: "formula:" + num.toLowerCase(), text: txt, page: pageNum, pageId, quads: [[round2(ln.x), round2(ln.y), round2(ln.w), round2(ln.h)]] });
        defSkipPrefix.set(i, txt.length);
        continue;
      }
      if ((m = RE_BIB_BRACKET.exec(txt))) {
        const num = m[1];
        const cont = collectCont(i, 5, RE_BIB_NUM);
        defs.push({ type: "reference", number: num, key: "reference:" + num.toLowerCase(), text: cont.text, page: pageNum, pageId, quads: cont.quads });
        defSkipPrefix.set(i, m[1].length + 2);
        continue;
      }
      if (inBib && (m = RE_BIB_NUM.exec(txt))) {
        const num = m[1];
        const cont = collectCont(i, 5, RE_BIB_NUM);
        defs.push({ type: "reference", number: num, key: "reference:" + num.toLowerCase(), text: cont.text, page: pageNum, pageId, quads: cont.quads });
        defSkipPrefix.set(i, m[1].length + 1);
        continue;
      }
      if ((m = RE_EQ_DEF_TAIL.exec(txt))) {
        const expr = m[1].trim();
        const num = m[2];
        const isYear = /^\d{4}$/.test(num) && Number(num) >= 1900 && Number(num) <= 2100;
        if (!isYear && expr.length >= 2 && RE_MATH.test(expr)) {
          defs.push({ type: "formula", number: num, key: "formula:" + num.toLowerCase(), text: txt, page: pageNum, pageId, quads: [[round2(ln.x), round2(ln.y), round2(ln.w), round2(ln.h)]] });
          defSkipPrefix.set(i, txt.length);
        }
      }
    }

    const scan = (ln, li, re, type, groupPicker) => {
      const skip = defSkipPrefix.get(li) || 0;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(ln.text)) !== null) {
        if (m.index < skip) continue;
        const spec = groupPicker(m);
        if (!spec) continue;
        const nums = expandRangeSpec(spec);
        if (!nums.length) continue;
        const quads = lineSubQuads(layout, ln, m.index, m.index + m[0].length);
        mentions.push({
          type,
          number: nums[0],
          numbers: nums,
          key: type + ":" + nums[0].toLowerCase(),
          text: m[0],
          page: pageNum,
          pageId,
          quads,
          meaning: "",
          target: null,
          entries: []
        });
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!ln.text) continue;
      scan(ln, i, RE_FIG_REF, "figure", (m) => m[1] || m[3]);
      scan(ln, i, RE_TAB_REF, "table", (m) => m[1] || m[3]);
      scan(ln, i, RE_EQ_REF, "formula", (m) => m[1] || m[2]);
      scan(ln, i, RE_CIT_BRACKET, "reference", (m) => m[1]);
      scan(ln, i, RE_CIT_WORD, "reference", (m) => m[1]);
    }
    return { defs, mentions };
  };

  const linkMention = (it, localDefs) => {
    const entries = [];
    for (let i = 0; i < it.numbers.length; i++) {
      const num = it.numbers[i];
      const key = it.type + ":" + num.toLowerCase();
      const target = (localDefs && localDefs.get(key)) || refDefs.get(key) || null;
      entries.push({ type: it.type, number: num, key, meaning: target ? target.text : "", target });
    }
    it.entries = entries;
    it.target = entries[0] ? entries[0].target : null;
    it.meaning = entries.map((e) => e.meaning).filter(Boolean).join("\n");
    return it;
  };

  const registerPageLayout = (page, layout) => {
    const k = pageKey(page);
    layouts.set(k, layout);
    const pNum = pageNumber(page);
    const pid = page && typeof page.id === "string" ? page.id : null;
    const ext = extractPageRefs(layout, pNum, pid);
    for (let i = 0; i < ext.defs.length; i++) {
      refDefs.set(ext.defs[i].key, ext.defs[i]);
    }
    pageRefs.set(k, ext.mentions);
    for (const ms of pageRefs.values()) {
      for (let i = 0; i < ms.length; i++) linkMention(ms[i], null);
    }
    return layout;
  };

  const loadLayout = (page) => {
    if (!page || !page.bg) return { sync: true, layout: buildLayout([]) };
    trackPage(page);
    const k = pageKey(page);
    if (layouts.has(k)) return { sync: true, layout: layouts.get(k) };
    if (pending.has(k)) return { sync: false, promise: pending.get(k) };
    if (!wordsFn) {
      const empty = buildLayout([]);
      registerPageLayout(page, empty);
      return { sync: true, layout: empty };
    }
    let res;
    try {
      res = wordsFn(page);
    } catch {
      const empty = buildLayout([]);
      registerPageLayout(page, empty);
      return { sync: true, layout: empty };
    }
    if (Array.isArray(res)) {
      const lay = buildLayout(res);
      registerPageLayout(page, lay);
      return { sync: true, layout: lay };
    }
    if (res && typeof res.then === "function") {
      const p = Promise.resolve(res)
        .then((arr) => {
          pending.delete(k);
          if (closed) return buildLayout([]);
          const lay = buildLayout(arr);
          registerPageLayout(page, lay);
          return lay;
        })
        .catch(() => {
          pending.delete(k);
          if (closed) return buildLayout([]);
          const empty = buildLayout([]);
          registerPageLayout(page, empty);
          return empty;
        });
      pending.set(k, p);
      return { sync: false, promise: p };
    }
    const empty = buildLayout([]);
    registerPageLayout(page, empty);
    return { sync: true, layout: empty };
  };

  const refAtPage = (page, x, y) => {
    const ms = pageRefs.get(pageKey(page));
    if (!ms || !ms.length) return null;
    for (let i = 0; i < ms.length; i++) {
      const it = ms[i];
      for (let j = 0; j < it.quads.length; j++) {
        if (hitRect(it.quads[j], x, y, 3)) return linkMention(it, null);
      }
    }
    return null;
  };

  const expandUnit = (layout, idx, clicks) => {
    if (!layout || !layout.chars.length) return [0, -1];
    const c = layout.chars[Math.max(0, Math.min(layout.chars.length - 1, idx))];
    if (!c) return [0, -1];
    if (clicks === 2) {
      const w = layout.words[c.word];
      return w ? [w.start, w.end] : [c.index, c.index];
    }
    if (clicks >= 3) {
      const ln = layout.lines[c.line];
      return ln ? [ln.charStart, ln.charEnd] : [c.index, c.index];
    }
    return [c.index, c.index];
  };

  const computeSelection = (aPage, aIdx, fPage, fIdx, clicks) => {
    const aOrd = pageOrder(aPage);
    const fOrd = pageOrder(fPage);
    const forward = aOrd < fOrd || (aOrd === fOrd && aIdx <= fIdx);
    const sPage = forward ? aPage : fPage;
    const ePage = forward ? fPage : aPage;
    const sRaw = forward ? aIdx : fIdx;
    const eRaw = forward ? fIdx : aIdx;
    const sLay = layouts.get(pageKey(sPage));
    const eLay = layouts.get(pageKey(ePage));
    if (!sLay || !eLay || !sLay.chars.length || !eLay.chars.length) return null;
    const [s0] = expandUnit(sLay, sRaw, clicks);
    const [, e1] = expandUnit(eLay, eRaw, clicks);
    const sStart = clicks >= 2 ? s0 : sRaw;
    const eEnd = clicks >= 2 ? e1 : eRaw;
    const selPages = [];
    if (sPage === ePage || pageKey(sPage) === pageKey(ePage)) {
      const { quads, text } = rangeQuadsAndText(sLay, sStart, eEnd);
      if (!quads.length) return null;
      selPages.push({ page: sPage, quads, text, start: Math.min(sStart, eEnd), end: Math.max(sStart, eEnd) });
    } else {
      const list = getPageList();
      const sPos = pageOrder(sPage);
      const ePos = pageOrder(ePage);
      const between = [];
      if (sPos >= 0 && ePos > sPos + 1) {
        for (let i = sPos + 1; i < ePos; i++) if (list[i] && list[i].bg) between.push(list[i]);
      }
      const first = rangeQuadsAndText(sLay, sStart, sLay.chars.length - 1);
      if (first.quads.length) selPages.push({ page: sPage, quads: first.quads, text: first.text, start: sStart, end: sLay.chars.length - 1 });
      for (let i = 0; i < between.length; i++) {
        const ml = layouts.get(pageKey(between[i]));
        if (ml && ml.chars.length) {
          const mid = rangeQuadsAndText(ml, 0, ml.chars.length - 1);
          if (mid.quads.length) selPages.push({ page: between[i], quads: mid.quads, text: mid.text, start: 0, end: ml.chars.length - 1 });
        }
      }
      const last = rangeQuadsAndText(eLay, 0, eEnd);
      if (last.quads.length) selPages.push({ page: ePage, quads: last.quads, text: last.text, start: 0, end: eEnd });
    }
    if (!selPages.length) return null;
    return {
      pages: selPages,
      text: selPages.map((p) => p.text).join("\n"),
      anchor: { page: aPage, index: aIdx },
      focus: { page: fPage, index: fIdx }
    };
  };

  const openNotePopover = (page, anchorX, anchorY, existingMark, selSnap) => {
    shut();
    const initial = existingMark && typeof existingMark.note === "string" ? existingMark.note : "";
    const commitNote = (text) => {
      const clean = safeStr(text);
      if (existingMark) {
        const next = { ...existingMark, note: clean };
        if (changeFn) changeFn(page, [next], [existingMark]);
        shut();
        redraw();
        return next;
      }
      if (selSnap && selSnap.pages.length) {
        const created = [];
        for (let i = 0; i < selSnap.pages.length; i++) {
          const sp = selSnap.pages[i];
          const item = { t: "h", id: uid(), kind: "highlight", colour: lastColour, quads: sp.quads, quote: sp.text, note: i === 0 ? clean : "", at: Date.now() + i };
          created.push(item);
          if (changeFn) changeFn(sp.page, [item], []);
        }
        selection = null;
        shut();
        redraw();
        return created[0] || null;
      }
      return null;
    };
    const root = mountRoot();
    const pt = toScreen(page, anchorX, anchorY);
    const box = makeEl("div", "position:fixed;left:" + Math.round(pt.x) + "px;top:" + Math.round(pt.y) + "px;z-index:1000;background:var(--float);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px;min-width:220px;display:flex;flex-direction:column;gap:6px;");
    if (box) {
      const title = makeEl("div", "font-size:12px;color:var(--dim);", existingMark ? T("編輯旁註", "Edit note") : T("旁註", "Note beside"));
      const area = makeEl("textarea", "background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:6px;min-height:64px;resize:vertical;font:inherit;");
      if (area) {
        area.value = initial;
        if (typeof area.setAttribute === "function") area.setAttribute("aria-label", T("旁註", "Note beside"));
      }
      const row = makeEl("div", "display:flex;justify-content:flex-end;gap:6px;");
      const cancelBtn = makeEl("button", "background:var(--bg);color:var(--dim);border:1px solid var(--line);border-radius:4px;padding:4px 10px;cursor:pointer;", T("取消", "Cancel"));
      const saveBtn = makeEl("button", "background:var(--accent);color:var(--bg);border:1px solid var(--accent);border-radius:4px;padding:4px 10px;cursor:pointer;", T("儲存", "Save"));
      if (cancelBtn) cancelBtn.type = "button";
      if (saveBtn) saveBtn.type = "button";
      on(cancelBtn, "click", () => shut());
      on(saveBtn, "click", () => commitNote(area ? area.value : ""));
      on(area, "keydown", (ev) => {
        if (!ev) return;
        if (ev.key === "Escape") shut();
        else if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) commitNote(area.value);
      });
      appendChild(row, cancelBtn);
      appendChild(row, saveBtn);
      appendChild(box, title);
      appendChild(box, area);
      appendChild(box, row);
      if (root) {
        appendChild(root, box);
        mounted.add(box);
        activePopover = box;
      }
    }
    return { el: box, save: commitNote, cancel: () => shut() };
  };

  const openRefPopover = (page, x, y, ref) => {
    shut();
    const linked = linkMention(ref, null);
    const entries = linked.entries && linked.entries.length ? linked.entries : [{ type: linked.type, number: linked.number, meaning: linked.meaning, target: linked.target }];
    const preview = { ref: linked, entries, page, x, y, el: null, close: () => shut() };
    activeRefPreview = preview;
    const root = mountRoot();
    const pt = toScreen(page, x, y);
    const box = makeEl("div", "position:fixed;left:" + Math.round(pt.x) + "px;top:" + Math.round(pt.y) + "px;z-index:1000;background:var(--float);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:10px;max-width:340px;display:flex;flex-direction:column;gap:6px;");
    if (box) {
      const head = makeEl("div", "display:flex;align-items:center;justify-content:space-between;gap:8px;");
      const label = makeEl("div", "font-size:12px;font-weight:600;color:var(--accent);", typeLabel(linked.type) + " " + linked.text);
      const closeBtn = makeEl("button", "background:transparent;color:var(--dim);border:none;cursor:pointer;padding:2px 4px;", T("關閉", "Close"));
      if (closeBtn) closeBtn.type = "button";
      on(closeBtn, "click", () => shut());
      appendChild(head, label);
      appendChild(head, closeBtn);
      appendChild(box, head);
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const body = makeEl("div", "font-size:13px;color:var(--ink);line-height:1.45;", e.meaning || T("尚未找到對應內容", "Definition not found"));
        appendChild(box, body);
        if (e.target && e.target.page != null) {
          const foot = makeEl("div", "display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--dim);");
          const pgLbl = makeEl("span", "color:var(--dim);", pageCite(e.target.page));
          appendChild(foot, pgLbl);
          if (goFn) {
            const goBtn = makeEl("button", "background:var(--bg);color:var(--accent);border:1px solid var(--line);border-radius:4px;padding:2px 8px;cursor:pointer;", T("前往該頁", "Go to page"));
            if (goBtn) goBtn.type = "button";
            on(goBtn, "click", () => {
              shut();
              try { goFn(e.target.page, e.target.quads && e.target.quads[0] ? e.target.quads[0][1] : 0, e.target); } catch {}
            });
            appendChild(foot, goBtn);
          }
          appendChild(box, foot);
        }
      }
      if (root) {
        appendChild(root, box);
        mounted.add(box);
        activePopover = box;
      }
      preview.el = box;
    }
    if (onRefFn) {
      try { onRefFn(preview); } catch {}
    }
    return preview;
  };

  const commitMark = (selSnap, kind, colour) => {
    if (!selSnap || !selSnap.pages.length) return [];
    const created = [];
    for (let i = 0; i < selSnap.pages.length; i++) {
      const sp = selSnap.pages[i];
      const item = { t: "h", id: uid(), kind, colour, quads: sp.quads, quote: sp.text, note: "", at: Date.now() + i };
      created.push(item);
      if (changeFn) changeFn(sp.page, [item], []);
    }
    lastColour = colour;
    selection = null;
    shut();
    redraw();
    return created;
  };

  const doCopy = (text) => {
    const s = safeStr(text);
    if (copyFn) {
      try { copyFn(s); } catch {}
    } else if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try { navigator.clipboard.writeText(s); } catch {}
    }
    say(T("已複製", "Copied"));
  };

  const quoteBlocksOf = (pagesArr, text) => {
    const first = pagesArr[0];
    const last = pagesArr[pagesArr.length - 1];
    const p1 = pageNumber(first.page);
    const p2 = pageNumber(last.page);
    return [{
      t: "quote",
      text: safeStr(text),
      page: p1,
      endPage: p2,
      pageId: first.page && first.page.id ? first.page.id : "",
      cite: pageCite(p1, p2)
    }];
  };

  const buildMenuItemsForSelection = (selSnap, page, x, y) => {
    const items = [];
    items.push({
      id: "copy",
      label: T("複製", "Copy"),
      icon: "copy",
      run: () => { doCopy(selSnap.text); shut(); }
    });
    for (let i = 0; i < COLOURS.length; i++) {
      const c = COLOURS[i];
      items.push({
        id: "highlight-" + c,
        label: colourLabel(c),
        icon: "highlight",
        kind: "highlight",
        colour: c,
        run: () => commitMark(selSnap, "highlight", c)
      });
    }
    items.push({
      id: "underline",
      label: T("底線", "Underline"),
      icon: "underline",
      kind: "underline",
      colour: lastColour,
      run: () => commitMark(selSnap, "underline", lastColour)
    });
    items.push({
      id: "strike",
      label: T("刪除線", "Strikethrough"),
      icon: "strike",
      kind: "strike",
      colour: lastColour,
      run: () => commitMark(selSnap, "strike", lastColour)
    });
    items.push({
      id: "note",
      label: T("旁註", "Note beside"),
      icon: "note",
      run: (text) => {
        const ctl = openNotePopover(page, x, y, null, selSnap);
        if (typeof text === "string") return ctl.save(text);
        return ctl;
      }
    });
    items.push({
      id: "search",
      label: T("在筆記中搜尋", "Search in note"),
      icon: "search",
      run: () => {
        shut();
        if (searchFn) { try { searchFn(selSnap.text); } catch {} }
      }
    });
    items.push({
      id: "ai",
      label: T("送交 AI", "Ask AI"),
      icon: "ai",
      run: () => {
        shut();
        const fp = selSnap.pages[0];
        if (aiFn) {
          try { aiFn({ text: selSnap.text, page: pageNumber(fp.page), pageId: fp.page && fp.page.id ? fp.page.id : "", quads: fp.quads }); } catch {}
        }
      }
    });
    items.push({
      id: "quote",
      label: T("引用至筆記", "Quote into note"),
      icon: "quote",
      run: () => {
        const blocks = quoteBlocksOf(selSnap.pages, selSnap.text);
        if (insertFn) { try { insertFn(blocks); } catch {} }
        say(T("已引用至筆記", "Quoted into note"));
        selection = null;
        shut();
        redraw();
        return blocks;
      }
    });
    return items;
  };

  const buildMenuItemsForMark = (page, x, y, mark) => {
    const quote = typeof mark.quote === "string" ? mark.quote : "";
    const note = typeof mark.note === "string" ? mark.note : "";
    const items = [];
    items.push({
      id: "copy",
      label: T("複製", "Copy"),
      icon: "copy",
      run: () => { doCopy(quote || note); shut(); }
    });
    for (let i = 0; i < COLOURS.length; i++) {
      const c = COLOURS[i];
      items.push({
        id: "colour-" + c,
        label: colourLabel(c),
        icon: "highlight",
        colour: c,
        run: () => {
          const next = { ...mark, colour: c };
          lastColour = c;
          if (changeFn) changeFn(page, [next], [mark]);
          shut();
          redraw();
          return next;
        }
      });
    }
    for (let i = 0; i < KINDS.length; i++) {
      const k = KINDS[i];
      const lbl = k === "highlight" ? T("螢光筆", "Highlight") : k === "underline" ? T("底線", "Underline") : T("刪除線", "Strikethrough");
      items.push({
        id: "kind-" + k,
        label: lbl,
        icon: k,
        kind: k,
        run: () => {
          const next = { ...mark, kind: k };
          if (changeFn) changeFn(page, [next], [mark]);
          shut();
          redraw();
          return next;
        }
      });
    }
    items.push({
      id: "note",
      label: T("旁註", "Note beside"),
      icon: "note",
      run: (text) => {
        const ctl = openNotePopover(page, x, y, mark, null);
        if (typeof text === "string") return ctl.save(text);
        return ctl;
      }
    });
    items.push({
      id: "search",
      label: T("在筆記中搜尋", "Search in note"),
      icon: "search",
      run: () => {
        shut();
        if (searchFn) { try { searchFn(quote || note); } catch {} }
      }
    });
    items.push({
      id: "ai",
      label: T("送交 AI", "Ask AI"),
      icon: "ai",
      run: () => {
        shut();
        if (aiFn) {
          try { aiFn({ text: quote, note, page: pageNumber(page), pageId: page && page.id ? page.id : "", quads: normQuads(mark.quads) }); } catch {}
        }
      }
    });
    items.push({
      id: "quote",
      label: T("引用至筆記", "Quote into note"),
      icon: "quote",
      run: () => {
        const blocks = quoteBlocksOf([{ page }], quote);
        if (insertFn) { try { insertFn(blocks); } catch {} }
        say(T("已引用至筆記", "Quoted into note"));
        shut();
        return blocks;
      }
    });
    items.push({
      id: "remove",
      label: T("移除標記", "Remove mark"),
      icon: "trash",
      run: () => {
        if (changeFn) changeFn(page, [], [mark]);
        shut();
        redraw();
      }
    });
    return items;
  };

  const renderFallbackMenu = (sx, sy, items) => {
    const root = mountRoot();
    if (!root) return null;
    const bar = makeEl("div", "position:fixed;left:" + Math.round(sx) + "px;top:" + Math.round(sy) + "px;z-index:1000;background:var(--barbg);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:4px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;");
    if (!bar) return null;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const isSwatch = it.colour && (it.id.startsWith("highlight-") || it.id.startsWith("colour-"));
      const btn = makeEl("button", isSwatch ? "width:22px;height:22px;border-radius:50%;border:1px solid var(--line);cursor:pointer;padding:0;background:var(--bg);display:inline-flex;align-items:center;justify-content:center;" : "background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:3px 7px;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;");
      if (!btn) continue;
      btn.type = "button";
      if (typeof btn.setAttribute === "function") btn.setAttribute("aria-label", it.label);
      if (isSwatch) {
        const dot = makeEl("span", "width:12px;height:12px;border-radius:50%;display:block;");
        if (dot && dot.style) dot.style.background = resolveColour(it.colour);
        appendChild(btn, dot);
      } else {
        if (iconFn && it.icon) {
          try {
            const ic = iconFn(it.icon);
            if (ic && typeof ic === "object") appendChild(btn, ic);
          } catch {}
        }
        const lbl = makeEl("span", "color:var(--ink);", it.label);
        appendChild(btn, lbl);
      }
      on(btn, "click", () => it.run());
      appendChild(bar, btn);
    }
    appendChild(root, bar);
    mounted.add(bar);
    return bar;
  };

  const openMenu = (page, x, y) => {
    if (closed || !page) return null;
    const pt = toScreen(page, x, y);
    let items = null;
    let mark = null;
    let selSnap = null;
    if (selection && selection.pages.length && selection.text) {
      selSnap = selection;
      items = buildMenuItemsForSelection(selSnap, page, x, y);
    } else if (Number.isFinite(x) && Number.isFinite(y)) {
      const hm = hitMark(page, x, y);
      if (hm) {
        mark = hm.mark;
        items = buildMenuItemsForMark(page, x, y, mark);
      }
    }
    if (!items) return null;
    shut();
    let el = null;
    if (menuFn) {
      try { menuFn(pt.x, pt.y, items); } catch {}
    } else {
      el = renderFallbackMenu(pt.x, pt.y, items);
    }
    activeMenu = { x: pt.x, y: pt.y, items, mark, selection: selSnap, el };
    return activeMenu;
  };

  const doDown = (page, x, y, e, layout) => {
    if (closed) return false;
    const hm = hitMark(page, x, y);
    if (hm && hm.badge) {
      drag = { mode: "noteBadge", page, x, y, mark: hm.mark };
      return true;
    }
    const hit = hitChar(layout, x, y, true);
    if (hit) {
      const now = e && typeof e.timeStamp === "number" && e.timeStamp > 0 ? e.timeStamp : Date.now();
      const pid = pageKey(page);
      let clicks = 1;
      if (e && typeof e.detail === "number" && e.detail >= 2) {
        clicks = Math.min(3, Math.floor(e.detail));
      } else if (lastClick.pid === pid && Math.hypot(x - lastClick.x, y - lastClick.y) <= 10 && now >= lastClick.t && now - lastClick.t <= 450) {
        clicks = lastClick.count >= 3 ? 1 : lastClick.count + 1;
      }
      lastClick = { pid, x, y, t: now, count: clicks };
      const hitRef = refAtPage(page, x, y);
      shut();
      drag = { mode: "select", page, clicks, anchorPage: page, anchorIdx: hit.index, focusPage: page, focusIdx: hit.index, startX: x, startY: y, moved: false, ref: hitRef, mark: hm ? hm.mark : null };
      if (clicks >= 2) {
        selection = computeSelection(page, hit.index, page, hit.index, clicks);
      } else {
        selection = null;
      }
      redraw();
      return true;
    }
    if (hm) {
      shut();
      drag = { mode: "mark", page, x, y, mark: hm.mark };
      return true;
    }
    const hadSel = !!selection || !!activePopover || !!activeMenu;
    selection = null;
    drag = null;
    if (hadSel) {
      shut();
      redraw();
    }
    return false;
  };

  const doMove = (page, x, y, layout) => {
    if (closed || !drag) return false;
    if (drag.mode !== "select") return true;
    if (!drag.moved && pageKey(page) === pageKey(drag.anchorPage) && Math.hypot(x - drag.startX, y - drag.startY) < 3) {
      return true;
    }
    drag.moved = true;
    const hit = hitChar(layout, x, y, false);
    if (!hit) return true;
    drag.focusPage = page;
    drag.focusIdx = hit.index;
    const aOrd = pageOrder(drag.anchorPage);
    const fOrd = pageOrder(page);
    const lo = Math.min(aOrd, fOrd);
    const hi = Math.max(aOrd, fOrd);
    const list = getPageList();
    const missing = [];
    if (lo >= 0 && hi > lo + 1) {
      for (let i = lo + 1; i < hi; i++) {
        const mp = list[i];
        if (mp && mp.bg && !layouts.has(pageKey(mp))) {
          const ld = loadLayout(mp);
          if (!ld.sync) missing.push(ld.promise);
        }
      }
    }
    if (missing.length) {
      return Promise.all(missing).then(() => {
        if (closed || !drag) return false;
        selection = computeSelection(drag.anchorPage, drag.anchorIdx, drag.focusPage, drag.focusIdx, drag.clicks);
        redraw();
        return true;
      });
    }
    selection = computeSelection(drag.anchorPage, drag.anchorIdx, drag.focusPage, drag.focusIdx, drag.clicks);
    redraw();
    return true;
  };

  const doUp = (page, x, y) => {
    if (closed || !drag) return false;
    const d = drag;
    drag = null;
    if (d.mode === "noteBadge") {
      openNotePopover(d.page, d.x, d.y, d.mark, null);
      return true;
    }
    if (d.mode === "mark") {
      openMenu(d.page, d.x, d.y);
      return true;
    }
    if (d.mode === "select") {
      if (d.moved || d.clicks >= 2) {
        if (selection && selection.text) {
          openMenu(page || d.focusPage, Number.isFinite(x) ? x : d.startX, Number.isFinite(y) ? y : d.startY);
        }
        return true;
      }
      selection = null;
      if (d.ref) {
        openRefPopover(d.page, d.startX, d.startY, d.ref);
        redraw();
        return true;
      }
      if (d.mark) {
        openMenu(d.page, d.startX, d.startY);
        redraw();
        return true;
      }
      redraw();
      return true;
    }
    return false;
  };

  const down = (page, x, y, e) => {
    if (closed || !page || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (e && typeof e.button === "number" && e.button !== 0) return false;
    if (!page.bg && !hitMark(page, x, y)) {
      if (selection || activePopover || activeMenu) { selection = null; shut(); redraw(); }
      return false;
    }
    const ld = loadLayout(page);
    if (ld.sync) return doDown(page, x, y, e, ld.layout);
    const p = ld.promise.then((lay) => doDown(page, x, y, e, lay));
    queue = p.catch(() => {});
    return p;
  };

  const move = (page, x, y) => {
    if (closed || !page || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (drag) {
      const ld = loadLayout(page);
      if (ld.sync) return doMove(page, x, y, ld.layout);
      const p = ld.promise.then((lay) => doMove(page, x, y, lay));
      queue = p.catch(() => {});
      return p;
    }
    if (pending.size) {
      const p = queue.then(() => {
        if (closed || !drag) return false;
        const ld = loadLayout(page);
        return ld.sync ? doMove(page, x, y, ld.layout) : ld.promise.then((lay) => doMove(page, x, y, lay));
      });
      queue = p.catch(() => {});
      return p;
    }
    return false;
  };

  const up = (page, x, y) => {
    if (closed) return false;
    if (drag) return doUp(page, x, y);
    if (pending.size) {
      const p = queue.then(() => (closed ? false : doUp(page, x, y)));
      queue = p.catch(() => {});
      return p;
    }
    return false;
  };

  const draw = (ctx, page) => {
    if (closed || !ctx || !page) return;
    if (page.bg && !layouts.has(pageKey(page)) && !pending.has(pageKey(page))) {
      loadLayout(page);
    }
    const marks = pageMarks(page);
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (!m.quads.length) continue;
      const col = resolveColour(m.colour);
      ctx.save();
      if (m.kind === "highlight") {
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.32;
        for (let j = 0; j < m.quads.length; j++) {
          const q = m.quads[j];
          ctx.fillRect(q[0], q[1], q[2], q[3]);
        }
      } else {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.9;
        for (let j = 0; j < m.quads.length; j++) {
          const q = m.quads[j];
          const yy = m.kind === "underline" ? q[1] + q[3] : q[1] + q[3] * 0.52;
          ctx.lineWidth = Math.max(1.5, Math.min(3, q[3] * 0.12));
          ctx.beginPath();
          ctx.moveTo(q[0], yy);
          ctx.lineTo(q[0] + q[2], yy);
          ctx.stroke();
        }
      }
      if (m.note) {
        const b = noteBadgeRect(m.quads);
        if (b) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = col;
          ctx.fillRect(b[0], b[1], b[2], b[3]);
        }
      }
      ctx.restore();
    }
    if (selection && selection.pages.length) {
      const k = pageKey(page);
      for (let i = 0; i < selection.pages.length; i++) {
        const sp = selection.pages[i];
        if (sp.page !== page && pageKey(sp.page) !== k) continue;
        ctx.save();
        ctx.fillStyle = accentColour();
        ctx.globalAlpha = 0.25;
        for (let j = 0; j < sp.quads.length; j++) {
          const q = sp.quads[j];
          ctx.fillRect(q[0], q[1], q[2], q[3]);
        }
        ctx.restore();
      }
    }
  };

  const digest = (note, pages, mode) => {
    const by = typeof mode === "string" ? mode : mode && typeof mode === "object" ? mode.by || "page" : "page";
    const filterColour = mode && typeof mode === "object" && typeof mode.colour === "string" ? mode.colour : null;
    const isColour = by === "colour" || by === "color";
    const orderedPages = [];
    const seen = new Set();
    const getById = (id) => {
      if (!pages) return null;
      if (pages instanceof Map) return pages.get(id) || null;
      if (Array.isArray(pages)) return pages.find((p) => p && p.id === id) || null;
      if (typeof pages === "object") return Object.prototype.hasOwnProperty.call(pages, id) ? pages[id] : null;
      return null;
    };
    if (note && Array.isArray(note.pages)) {
      for (let i = 0; i < note.pages.length; i++) {
        const id = note.pages[i];
        if (typeof id !== "string" || seen.has(id)) continue;
        const pg = getById(id);
        if (pg && typeof pg === "object") { seen.add(id); orderedPages.push(pg); }
      }
    }
    if (!orderedPages.length && pages) {
      const all = pages instanceof Map ? Array.from(pages.values()) : Array.isArray(pages) ? pages : typeof pages === "object" ? Object.values(pages) : [];
      for (let i = 0; i < all.length; i++) {
        const pg = all[i];
        if (!pg || typeof pg !== "object") continue;
        const k = pageKey(pg);
        if (!seen.has(k)) { seen.add(k); orderedPages.push(pg); }
      }
    }
    const entries = [];
    for (let i = 0; i < orderedPages.length; i++) {
      const pg = orderedPages[i];
      const pNum = pg.bg && Number.isFinite(pg.bg.n) && pg.bg.n > 0 ? Math.floor(pg.bg.n) : i + 1;
      const ms = pageMarks(pg);
      ms.sort((a, b) => {
        const aq = a.quads[0] || [0, Infinity, 0, 0];
        const bq = b.quads[0] || [0, Infinity, 0, 0];
        const dy = Math.abs(aq[1] - bq[1]);
        if (dy > 6) return aq[1] - bq[1];
        if (aq[0] !== bq[0]) return aq[0] - bq[0];
        return a.at - b.at;
      });
      for (let j = 0; j < ms.length; j++) {
        const m = ms[j];
        if (filterColour && m.colour !== filterColour) continue;
        entries.push({
          t: "quote",
          text: m.quote,
          note: m.note,
          colour: m.colour,
          kind: m.kind,
          page: pNum,
          pageId: typeof pg.id === "string" ? pg.id : "",
          markId: m.id,
          quads: m.quads,
          cite: pageCite(pNum)
        });
      }
    }
    if (!entries.length) return [];
    const blocks = [];
    if (isColour) {
      const groups = new Map();
      for (let i = 0; i < COLOURS.length; i++) groups.set(COLOURS[i], []);
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (!groups.has(e.colour)) groups.set(e.colour, []);
        groups.get(e.colour).push(e);
      }
      for (const [c, list] of groups.entries()) {
        if (!list.length) continue;
        blocks.push({ t: "heading", level: 2, text: colourLabel(c), colour: c });
        for (let i = 0; i < list.length; i++) blocks.push(list[i]);
      }
    } else {
      let curKey = null;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const k = e.page + ":" + e.pageId;
        if (k !== curKey) {
          curKey = k;
          blocks.push({ t: "heading", level: 2, text: pageHeading(e.page), page: e.page, pageId: e.pageId });
        }
        blocks.push(e);
      }
    }
    return blocks;
  };

  const contents = (outline) => {
    const visited = new WeakSet();
    const flat = [];
    const normList = (arr, level) => {
      if (!Array.isArray(arr) || level > 16) return [];
      const out = [];
      for (let i = 0; i < arr.length; i++) {
        const raw = arr[i];
        if (!raw || typeof raw !== "object" || visited.has(raw)) continue;
        visited.add(raw);
        const titleRaw = typeof raw.title === "string" ? raw.title : typeof raw.label === "string" ? raw.label : typeof raw.text === "string" ? raw.text : "";
        const title = titleRaw.trim() || T("未命名章節", "Untitled section");
        let pg = null;
        if (Number.isFinite(raw.page) && raw.page > 0) pg = Math.floor(raw.page);
        else if (Number.isFinite(raw.pageNumber) && raw.pageNumber > 0) pg = Math.floor(raw.pageNumber);
        else if (Number.isFinite(raw.pageIndex) && raw.pageIndex >= 0) pg = Math.floor(raw.pageIndex) + 1;
        else if (Number.isFinite(raw.n) && raw.n > 0) pg = Math.floor(raw.n);
        else if (typeof raw.dest === "number" && Number.isFinite(raw.dest) && raw.dest > 0) pg = Math.floor(raw.dest);
        const entry = { title, page: pg, dest: raw.dest != null ? raw.dest : null, level, items: [] };
        flat.push(entry);
        const kids = Array.isArray(raw.items) ? raw.items : Array.isArray(raw.children) ? raw.children : [];
        entry.items = normList(kids, level + 1);
        out.push(entry);
      }
      return out;
    };
    const items = normList(outline, 0);
    const go = (target) => {
      const entry = typeof target === "number" ? flat[target] : target;
      if (!entry || !goFn) return false;
      try { goFn(entry.page, entry.dest, entry); return true; } catch { return false; }
    };
    let el = null;
    const panel = makeEl("div", "background:var(--float);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px;display:flex;flex-direction:column;gap:4px;");
    if (panel) {
      const hdr = makeEl("div", "font-size:12px;font-weight:600;color:var(--dim);padding:2px 4px;", T("目錄", "Contents"));
      appendChild(panel, hdr);
      if (!flat.length) {
        const empty = makeEl("div", "font-size:12px;color:var(--dim);padding:4px;", T("此文件無目錄", "No contents in this document"));
        appendChild(panel, empty);
      } else {
        for (let i = 0; i < flat.length; i++) {
          const entry = flat[i];
          const row = makeEl("button", "background:transparent;color:var(--ink);border:none;border-radius:4px;padding:4px 6px 4px " + (6 + entry.level * 14) + "px;display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;cursor:pointer;font:inherit;");
          if (!row) continue;
          row.type = "button";
          const tSpan = makeEl("span", "color:var(--ink);", entry.title);
          appendChild(row, tSpan);
          if (entry.page != null) {
            const pSpan = makeEl("span", "color:var(--dim);font-size:12px;", String(entry.page));
            appendChild(row, pSpan);
          }
          on(row, "click", () => go(entry));
          appendChild(panel, row);
        }
      }
      mounted.add(panel);
      el = panel;
    }
    return { items, flat, el, go };
  };

  const references = (input) => {
    const pagesInput = [];
    if (input instanceof Map) {
      let idx = 0;
      for (const [k, v] of input.entries()) {
        const pid = typeof k === "string" ? k : k && typeof k.id === "string" ? k.id : "p" + (idx + 1);
        const pNum = k && typeof k === "object" ? pageNumber(k, idx) : idx + 1;
        pagesInput.push({ page: pNum, pageId: pid, words: v });
        idx++;
      }
    } else if (Array.isArray(input) && input.length) {
      if (Array.isArray(input[0])) {
        for (let i = 0; i < input.length; i++) pagesInput.push({ page: i + 1, pageId: "p" + (i + 1), words: input[i] });
      } else if (input[0] && typeof input[0] === "object" && Array.isArray(input[0].words)) {
        for (let i = 0; i < input.length; i++) {
          const it = input[i];
          if (!it || typeof it !== "object") continue;
          const pNum = Number.isFinite(it.page) && it.page > 0 ? Math.floor(it.page) : i + 1;
          const pid = typeof it.pageId === "string" && it.pageId ? it.pageId : "p" + pNum;
          pagesInput.push({ page: pNum, pageId: pid, words: it.words });
        }
      } else {
        pagesInput.push({ page: 1, pageId: "p1", words: input });
      }
    }
    const localDefs = new Map();
    const allMentions = [];
    for (let i = 0; i < pagesInput.length; i++) {
      const pi = pagesInput[i];
      const lay = buildLayout(pi.words);
      const ext = extractPageRefs(lay, pi.page, pi.pageId);
      for (let j = 0; j < ext.defs.length; j++) {
        localDefs.set(ext.defs[j].key, ext.defs[j]);
        refDefs.set(ext.defs[j].key, ext.defs[j]);
      }
      for (let j = 0; j < ext.mentions.length; j++) allMentions.push(ext.mentions[j]);
    }
    const byType = { figure: [], table: [], formula: [], reference: [] };
    for (let i = 0; i < allMentions.length; i++) {
      const it = linkMention(allMentions[i], localDefs);
      if (byType[it.type]) byType[it.type].push(it);
    }
    const defsObj = Object.create(null);
    for (const [k, v] of localDefs.entries()) defsObj[k] = v;
    const at = (x, y, pageId) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      for (let i = 0; i < allMentions.length; i++) {
        const it = allMentions[i];
        if (pageId != null && it.pageId !== pageId) continue;
        for (let j = 0; j < it.quads.length; j++) {
          if (hitRect(it.quads[j], x, y, 3)) return it;
        }
      }
      return null;
    };
    const resolve = (type, number) => {
      const key = String(type || "").toLowerCase() + ":" + String(number || "").toLowerCase();
      return localDefs.get(key) || refDefs.get(key) || null;
    };
    return { items: allMentions, defs: defsObj, byType, at, resolve };
  };

  const close = () => {
    if (closed) return;
    closed = true;
    for (let i = 0; i < listeners.length; i++) {
      const [el, ev, fn] = listeners[i];
      try {
        if (el && typeof el.removeEventListener === "function") el.removeEventListener(ev, fn);
      } catch {}
    }
    listeners.length = 0;
    for (const el of Array.from(mounted)) removeNode(el);
    mounted.clear();
    activePopover = null;
    activeMenu = null;
    activeRefPreview = null;
    drag = null;
    selection = null;
    layouts.clear();
    pending.clear();
    pageRefs.clear();
    refDefs.clear();
    seenPages.length = 0;
    seenSet.clear();
    if (shutFn) {
      try { shutFn(); } catch {}
    }
  };

  return { down, move, up, draw, menu: openMenu, digest, contents, references, close };
};
if (typeof globalThis !== "undefined") globalThis.PdfMark = PdfMark;
if (typeof module !== "undefined" && module.exports) module.exports = PdfMark;
