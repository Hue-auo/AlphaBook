// Zoom, pan, rubber-band damping, and 3-mode page layout engine (vertical, horizontal, spread).
// Pure math core so both browser and automated Node tests exercise the exact same code.
"use strict";
const ZoomEngine = (() => {
  const MAX_ZOOM = 8.0;
  const DOUBLE_TAP_ZOOM = 2.0;
  const SNAP_FIT_TOL = 0.06;
  const MAX_CANVAS_PIXELS = 4096 * 4096;
  const MAX_CANVAS_DIM = 4096;
  const PALM_SIZE_PX = 50;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const safeDim = (v, fallback) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback);
  const safeSize = (p) => (Array.isArray(p) ? [safeDim(p[0], 794), safeDim(p[1], 1123)] : [794, 1123]);

  // Rubber-band resistance when stretching past [min, max]
  const rubber = (val, min, max) => {
    if (val < min) {
      const d = min - val;
      return min - (d * 0.35) / (1 + d / Math.max(0.1, min));
    }
    if (val > max) {
      const d = val - max;
      return max + (d * 0.35) / (1 + d / Math.max(1, max));
    }
    return val;
  };

  // Compute page rectangles in content coordinates for all 3 layout modes:
  // - "vertical": continuous vertical scroll
  // - "horizontal": single page per horizontal slot
  // - "spread": 2-page side-by-side spreads (optional single cover page 0)
  const computeLayout = (pageSizes, mode = "vertical", opts = {}) => {
    const gap = opts.gap ?? 22;
    const spineGap = opts.spineGap ?? 8;
    const spreadGap = opts.spreadGap ?? 44;
    const coverSingle = opts.coverSingle !== false;
    const list = Array.isArray(pageSizes) ? pageSizes : [];
    const n = list.length;
    if (!n) return { rects: [], slots: [], width: 794, height: 1123, mode };

    const rects = new Array(n);
    const slots = []; // Each slot: { pages: [idx...], x, y, w, h }

    if (mode === "horizontal") {
      let x = gap;
      let maxH = 0;
      for (let i = 0; i < n; i++) {
        const [, ph] = safeSize(list[i]);
        maxH = Math.max(maxH, ph);
      }
      for (let i = 0; i < n; i++) {
        const [pw, ph] = safeSize(list[i]);
        const y = gap + (maxH - ph) / 2;
        rects[i] = { x, y, w: pw, h: ph, slot: i };
        slots.push({ pages: [i], x, y, w: pw, h: ph });
        x += pw + spreadGap;
      }
      return { rects, slots, width: x - spreadGap + gap, height: maxH + gap * 2, mode };
    }

    if (mode === "spread") {
      const groups = [];
      let idx = 0;
      if (coverSingle && n > 0) {
        groups.push([0]);
        idx = 1;
      }
      while (idx < n) {
        if (idx + 1 < n) {
          groups.push([idx, idx + 1]);
          idx += 2;
        } else {
          groups.push([idx]);
          idx += 1;
        }
      }
      let maxH = 0;
      for (let i = 0; i < n; i++) maxH = Math.max(maxH, safeSize(list[i])[1]);
      let x = gap;
      for (let s = 0; s < groups.length; s++) {
        const grp = groups[s];
        const sx = x;
        let sw = 0;
        let sh = 0;
        for (let k = 0; k < grp.length; k++) {
          const pi = grp[k];
          const [pw, ph] = safeSize(list[pi]);
          const py = gap + (maxH - ph) / 2;
          rects[pi] = { x: sx + sw, y: py, w: pw, h: ph, slot: s };
          sw += pw + (k + 1 < grp.length ? spineGap : 0);
          sh = Math.max(sh, ph);
        }
        // A page alone keeps its side of the open book: a cover at the right, a last page at the left.
        if (grp.length === 1) {
          const pw = rects[grp[0]].w;
          if (coverSingle && s === 0) rects[grp[0]].x = sx + pw + spineGap;
          sw = pw * 2 + spineGap;
        }
        slots.push({ pages: grp, x: sx, y: gap + (maxH - sh) / 2, w: sw, h: sh });
        x += sw + spreadGap;
      }
      return { rects, slots, width: x - spreadGap + gap, height: maxH + gap * 2, mode };
    }

    // Default: "vertical"
    let maxW = 0;
    for (let i = 0; i < n; i++) maxW = Math.max(maxW, safeSize(list[i])[0]);
    let y = gap;
    for (let i = 0; i < n; i++) {
      const [pw, ph] = safeSize(list[i]);
      const x = (maxW - pw) / 2;
      rects[i] = { x, y, w: pw, h: ph, slot: i };
      slots.push({ pages: [i], x, y, w: pw, h: ph });
      y += ph + gap;
    }
    return { rects, slots, width: maxW, height: y, mode: "vertical" };
  };

  // Compute zoom limits for current page/slot and viewport
  const zoomBounds = (layout, pageIndex, vw, vh, pad = 16) => {
    const idx = Number.isFinite(pageIndex) ? pageIndex : 0;
    const r = layout.rects[clamp(idx, 0, Math.max(0, layout.rects.length - 1))];
    const slot = r ? layout.slots[r.slot] : { w: 794, h: 1123 };
    const sw = safeDim(slot.w, 794);
    const sh = safeDim(slot.h, 1123);
    const svw = safeDim(vw, 120);
    const svh = safeDim(vh, 120);
    const sp = Number.isFinite(pad) ? pad : 16;
    const availW = Math.max(120, svw - sp * 2);
    const availH = Math.max(120, svh - sp * 2);
    const fitW = clamp(availW / sw, 0.15, MAX_ZOOM);
    const fitPage = clamp(Math.min(availW / sw, availH / sh), 0.12, MAX_ZOOM);
    const minZoom = Math.min(fitPage, fitW);
    // A page is seen whole, but on an upright screen that scrolls down it fills the width.
    return { min: minZoom, max: MAX_ZOOM, fitWidth: fitW, fitPage, home: layout.mode === "vertical" && svw <= svh * 1.15 ? fitW : fitPage };
  };

  // Clamp or center camera (sx, sy) for current layout and zoom
  const clampCamera = (sx, sy, z, layout, vw, vh, roof = 0) => {
    const sz = safeDim(z, 1);
    const svw = safeDim(vw, 120);
    const svh = safeDim(vh, 120);
    const sroof = Number.isFinite(roof) ? roof : 0;
    const inX = Number.isFinite(sx) ? sx : 0;
    const inY = Number.isFinite(sy) ? sy : 0;
    const cw = safeDim(layout.width, 794) * sz;
    const ch = safeDim(layout.height, 1123) * sz;
    const padX = layout.mode === "vertical" ? 40 : Math.max(40, svw * 0.5);
    const padY = layout.mode === "vertical" ? 60 : 40;

    let nx = inX;
    let ny = inY;
    if (cw <= svw) {
      nx = (cw - svw) / 2;
    } else {
      nx = clamp(inX, -padX, cw - svw + padX);
    }

    if (ch <= svh - sroof) {
      ny = (ch - (svh - sroof)) / 2 - sroof;
    } else {
      ny = clamp(inY, -10 - sroof, Math.max(-10 - sroof, ch - svh + padY));
    }
    return { sx: nx, sy: ny };
  };

  // Compute camera to focus a specific page index (preserving page across mode switches)
  const focusPage = (layout, pageIndex, z, vw, vh, roof = 0) => {
    const i = clamp(pageIndex, 0, Math.max(0, layout.rects.length - 1));
    const r = layout.rects[i];
    if (!r) return { sx: 0, sy: 0 };
    const slot = layout.slots[r.slot];
    if (layout.mode === "vertical") {
      const sx = layout.width * z <= vw ? (layout.width * z - vw) / 2 : (r.x + r.w / 2) * z - vw / 2;
      const sy = r.y * z - 14 - roof;
      return clampCamera(sx, sy, z, layout, vw, vh, roof);
    }
    const sx = (slot.x + slot.w / 2) * z - vw / 2;
    const sy = slot.h * z > vh - roof ? slot.y * z - 14 - roof : (slot.y + slot.h / 2) * z - (vh + roof) / 2;
    return { sx, sy };
  };

  // Determine which page is currently centered in the viewport
  const currentPage = (layout, sx, sy, z, vw, vh) => {
    if (!layout.rects.length) return 0;
    const cx = (sx + vw * 0.5) / z;
    const cy = (sy + vh * (layout.mode === "vertical" ? 0.4 : 0.5)) / z;
    if (layout.mode === "vertical") {
      let best = 0;
      for (let i = 0; i < layout.rects.length; i++) {
        if (layout.rects[i].y <= cy) best = i;
      }
      return best;
    }
    let bestSlot = 0;
    let bestDist = Infinity;
    for (let s = 0; s < layout.slots.length; s++) {
      const sl = layout.slots[s];
      const scx = sl.x + sl.w / 2;
      const d = Math.abs(scx - cx);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = s;
      }
    }
    return layout.slots[bestSlot].pages[0];
  };

  // Hit-test viewport coordinates (vx, vy) to page & page-local coordinates
  const hitTest = (layout, sx, sy, z, vx, vy) => {
    if (!layout.rects.length) return null;
    const X = (vx + sx) / z;
    const Y = (vy + sy) / z;
    for (let i = 0; i < layout.rects.length; i++) {
      const r = layout.rects[i];
      if (X >= r.x && X <= r.x + r.w && Y >= r.y && Y <= r.y + r.h) {
        return { index: i, x: X - r.x, y: Y - r.y, rect: r };
      }
    }
    // Nearest page fallback
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < layout.rects.length; i++) {
      const r = layout.rects[i];
      const dx = X < r.x ? r.x - X : X > r.x + r.w ? X - (r.x + r.w) : 0;
      const dy = Y < r.y ? r.y - Y : Y > r.y + r.h ? Y - (r.y + r.h) : 0;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    const r = layout.rects[best];
    return { index: best, x: X - r.x, y: Y - r.y, rect: r };
  };

  // Safe render scale for a page canvas respecting total pixel cap
  const safeCanvasScale = (pw, ph, desiredScale) => {
    const byDim = MAX_CANVAS_DIM / Math.max(1, pw, ph);
    const byPixels = Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, pw * ph));
    return Math.max(0.25, Math.min(desiredScale, byDim, byPixels));
  };

  // Stateful two-finger pinch controller with zero anchor drift
  const createPinchState = (p1, p2, cam) => {
    const mx = (p1[0] + p2[0]) * 0.5;
    const my = (p1[1] + p2[1]) * 0.5;
    const dist = Math.max(1, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    return {
      // Exact content coordinate under the initial midpoint
      anchorCx: (cam.sx + mx) / cam.z,
      anchorCy: (cam.sy + my) / cam.z,
      startDist: dist,
      startZoom: cam.z,
      lastMx: mx,
      lastMy: my,
    };
  };

  // Step pinch gesture: returns exact new { sx, sy, z, mx, my, overshot }
  const stepPinch = (pinch, p1, p2, bounds, locked = false) => {
    const mx = (p1[0] + p2[0]) * 0.5;
    const my = (p1[1] + p2[1]) * 0.5;
    const dist = Math.max(1, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    const rawZ = locked ? pinch.startZoom : pinch.startZoom * (dist / pinch.startDist);
    const overshot = rawZ < bounds.min || rawZ > bounds.max;
    const z = locked ? pinch.startZoom : rubber(rawZ, bounds.min, bounds.max);
    // Exact anchor invariant: (sx + mx) / z === pinch.anchorCx
    const sx = pinch.anchorCx * z - mx;
    const sy = pinch.anchorCy * z - my;
    pinch.lastMx = mx;
    pinch.lastMy = my;
    return { sx, sy, z, mx, my, overshot };
  };

  // Settle zoom on gesture end: clamp overshoot and gently snap near fitWidth
  const settleZoom = (z, bounds) => {
    let target = clamp(z, bounds.min, bounds.max);
    for (const f of [bounds.home ?? bounds.fitWidth, bounds.fitWidth]) if (Math.abs(target - f) / f < SNAP_FIT_TOL) return f;
    return target;
  };

  // Double tap: from the usual size to twice, and back.
  const doubleTapTarget = (z, bounds) => {
    const home = bounds.home ?? bounds.fitWidth;
    return z < home * 1.15 ? Math.min(bounds.max, Math.max(DOUBLE_TAP_ZOOM, home * 1.6)) : home;
  };

  // A thumb on a tablet covers more than 50 points: that little counts as a palm only while the pen is writing.
  const isPalm = (e, writing) => {
    if (!e || e.pointerType !== "touch") return false;
    return Math.max(e.width || 0, e.height || 0) > (writing ? PALM_SIZE_PX : PALM_SIZE_PX * 2.6);
  };

  return {
    MAX_ZOOM,
    DOUBLE_TAP_ZOOM,
    MAX_CANVAS_PIXELS,
    MAX_CANVAS_DIM,
    PALM_SIZE_PX,
    clamp,
    rubber,
    computeLayout,
    zoomBounds,
    clampCamera,
    focusPage,
    currentPage,
    hitTest,
    safeCanvasScale,
    createPinchState,
    stepPinch,
    settleZoom,
    doubleTapTarget,
    isPalm,
  };
})();

if (typeof window !== "undefined") window.ZoomEngine = ZoomEngine;
if (typeof module !== "undefined") module.exports = ZoomEngine;
