// Endless board: tiled LOD renderer, spatial grid index, minimap, and PDF export.
"use strict";

const Board = (() => {
  const TILE_SIZE = 512;
  const TILE_BYTES = TILE_SIZE * TILE_SIZE * 4;
  const MAX_BYTES = 48 * 1024 * 1024;
  const MIN_ZOOM = 0.05;
  const MAX_ZOOM = 8;
  const MIN_LOD = -5;
  const MAX_LOD = 5;
  const FRAME_BUDGET_MS = 6;
  const DEFAULT_MARGIN = 48;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const normBox = (b) => [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];
  const boxesOverlap = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  const layerOf = (s) => (s.t === "i" ? 0 : s.bg || s.t === "b" || s.t === "f" ? 1 : s.k === "marker" ? 2 : s.k === "tape" ? 4 : 3);
  const darkTint = (tint) => /^#[0-4]/.test(tint || "");

  const itemBox = (s) => {
    if (!s) return null;
    if (s.t === "s") {
      if ((typeof Ink === "object" ? Ink : globalThis.Ink)?.box) {
        const b = (typeof Ink === "object" ? Ink : globalThis.Ink).box(s);
        return b && Number.isFinite(b[0]) && b[0] <= b[2] ? b : null;
      }
      if (s._b) return s._b;
      const pts = s._p || (Array.isArray(s.p) ? s.p : null);
      if (!pts || !pts.length) return null;
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (const q of pts) {
        if (q[0] < a) a = q[0];
        if (q[1] < b) b = q[1];
        if (q[0] > c) c = q[0];
        if (q[1] > d) d = q[1];
      }
      const m = (s.w || 2) * 1.3;
      return (s._b = [a - m, b - m, c + m, d + m]);
    }
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.w) || !Number.isFinite(s.h)) return null;
    if (s.a) {
      const c = Math.abs(Math.cos(s.a)), n = Math.abs(Math.sin(s.a));
      const bw = (Math.abs(s.w) * c + Math.abs(s.h) * n) / 2;
      const bh = (Math.abs(s.w) * n + Math.abs(s.h) * c) / 2;
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
      return [cx - bw - 2, cy - bh - 2, cx + bw + 2, cy + bh + 2];
    }
    const x0 = Math.min(s.x, s.x + s.w), x1 = Math.max(s.x, s.x + s.w);
    const y0 = Math.min(s.y, s.y + s.h), y1 = Math.max(s.y, s.y + s.h);
    return [x0 - 2, y0 - 2, x1 + 2, y1 + 2];
  };

  // Numeric key avoids string allocation per cell lookup across +/-536M world units.
  const cellKey = (cx, cy) => (cx > -1048576 && cx < 1048576 && cy > -1048576 && cy < 1048576)
    ? (cx + 1048576) * 2097152 + (cy + 1048576)
    : `${cx},${cy}`;

  // ── Pure spatial index, tile arithmetic, LRU cache, camera, background & PDF math ──
  const createIndex = (tierSizes = [512, 2048, 16384]) => {
    const tiers = tierSizes.map((cs) => ({ cs, cells: new Map(), entries: new Set() }));
    const huge = new Set();
    const byId = new Map();
    let stamp = 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let boundsDirty = false;

    const pickTier = (span) => {
      for (let i = 0; i < tiers.length; i++) if (span <= tiers[i].cs * 2) return i;
      return -1;
    };

    const removeEntry = (e) => {
      if (e.tier < 0) {
        huge.delete(e);
      } else {
        const t = tiers[e.tier];
        t.entries.delete(e);
        for (let cy = e.cy0; cy <= e.cy1; cy++) {
          for (let cx = e.cx0; cx <= e.cx1; cx++) {
            const k = cellKey(cx, cy), set = t.cells.get(k);
            if (set) {
              set.delete(e);
              if (!set.size) t.cells.delete(k);
            }
          }
        }
      }
      const b = e.box;
      if (!boundsDirty && (b[0] <= minX || b[2] >= maxX || b[1] <= minY || b[3] >= maxY)) boundsDirty = true;
    };

    const put = (id, rawBox, item) => {
      const box = normBox(rawBox);
      const prev = byId.get(id);
      let prevBox = null;
      if (prev) {
        prevBox = prev.box;
        removeEntry(prev);
      }
      const span = Math.max(box[2] - box[0], box[3] - box[1]);
      const tier = pickTier(span);
      const entry = { id, box, item, tier, cx0: 0, cy0: 0, cx1: 0, cy1: 0, stamp: 0 };
      if (tier < 0) {
        huge.add(entry);
      } else {
        const t = tiers[tier], cs = t.cs;
        entry.cx0 = Math.floor(box[0] / cs);
        entry.cy0 = Math.floor(box[1] / cs);
        entry.cx1 = Math.floor(box[2] / cs);
        entry.cy1 = Math.floor(box[3] / cs);
        t.entries.add(entry);
        for (let cy = entry.cy0; cy <= entry.cy1; cy++) {
          for (let cx = entry.cx0; cx <= entry.cx1; cx++) {
            const k = cellKey(cx, cy);
            let set = t.cells.get(k);
            if (!set) { set = new Set(); t.cells.set(k, set); }
            set.add(entry);
          }
        }
      }
      byId.set(id, entry);
      if (!boundsDirty) {
        if (box[0] < minX) minX = box[0];
        if (box[1] < minY) minY = box[1];
        if (box[2] > maxX) maxX = box[2];
        if (box[3] > maxY) maxY = box[3];
      }
      return prevBox;
    };

    const remove = (id) => {
      const e = byId.get(id);
      if (!e) return null;
      byId.delete(id);
      removeEntry(e);
      if (!byId.size) {
        minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
        boundsDirty = false;
      }
      return e.box;
    };

    const visit = (qx0, qy0, qx1, qy1, fn) => {
      const a0 = Math.min(qx0, qx1), b0 = Math.min(qy0, qy1);
      const a1 = Math.max(qx0, qx1), b1 = Math.max(qy0, qy1);
      const st = ++stamp;
      for (const e of huge) {
        const eb = e.box;
        if (eb[0] <= a1 && eb[2] >= a0 && eb[1] <= b1 && eb[3] >= b0) {
          if (fn(e) === false) return;
        }
      }
      for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        if (!t.entries.size) continue;
        const cx0 = Math.floor(a0 / t.cs), cy0 = Math.floor(b0 / t.cs);
        const cx1 = Math.floor(a1 / t.cs), cy1 = Math.floor(b1 / t.cs);
        const cellCount = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
        if (cellCount > t.cells.size && t.entries.size < cellCount) {
          for (const e of t.entries) {
            const eb = e.box;
            if (eb[0] <= a1 && eb[2] >= a0 && eb[1] <= b1 && eb[3] >= b0) {
              if (fn(e) === false) return;
            }
          }
        } else {
          for (let cy = cy0; cy <= cy1; cy++) {
            for (let cx = cx0; cx <= cx1; cx++) {
              const set = t.cells.get(cellKey(cx, cy));
              if (!set) continue;
              for (const e of set) {
                if (e.stamp === st) continue;
                e.stamp = st;
                const eb = e.box;
                if (eb[0] <= a1 && eb[2] >= a0 && eb[1] <= b1 && eb[3] >= b0) {
                  if (fn(e) === false) return;
                }
              }
            }
          }
        }
      }
    };

    const query = (x0, y0, x1, y1) => {
      const out = [];
      visit(x0, y0, x1, y1, (e) => { out.push({ id: e.id, box: e.box, item: e.item }); });
      return out;
    };

    const queryItems = (x0, y0, x1, y1) => {
      const out = [];
      visit(x0, y0, x1, y1, (e) => { out.push(e.item); });
      return out;
    };

    const hasAny = (x0, y0, x1, y1) => {
      let found = false;
      visit(x0, y0, x1, y1, () => { found = true; return false; });
      return found;
    };

    const bounds = () => {
      if (!byId.size) return null;
      if (boundsDirty) {
        minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
        for (const e of byId.values()) {
          const b = e.box;
          if (b[0] < minX) minX = b[0];
          if (b[1] < minY) minY = b[1];
          if (b[2] > maxX) maxX = b[2];
          if (b[3] > maxY) maxY = b[3];
        }
        boundsDirty = false;
      }
      return [minX, minY, maxX, maxY];
    };

    const clear = () => {
      byId.clear();
      huge.clear();
      for (const t of tiers) { t.cells.clear(); t.entries.clear(); }
      minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
      boundsDirty = false;
    };

    const get = (id) => {
      const e = byId.get(id);
      return e ? { id: e.id, box: e.box, item: e.item } : undefined;
    };

    return { put, remove, get, query, queryItems, hasAny, bounds, clear, get size() { return byId.size; } };
  };

  // Slight sharpness bias (-0.25) switches to the next power-of-two LOD around 1.19x.
  const lodForScale = (scale) => clamp(Math.ceil(Math.log2(Math.max(1e-6, scale)) - 0.25), MIN_LOD, MAX_LOD);
  const tileScale = (lod) => Math.pow(2, lod);
  const tileSpan = (lod) => TILE_SIZE / Math.pow(2, lod);
  const tileKey = (lod, tx, ty) => `${lod}:${tx}:${ty}`;
  const tileBox = (lod, tx, ty) => {
    const span = tileSpan(lod);
    return [tx * span, ty * span, (tx + 1) * span, (ty + 1) * span];
  };

  const tilesForBox = (rawBox, lod) => {
    const b = normBox(rawBox), span = tileSpan(lod);
    return {
      lod, span,
      tx0: Math.floor(b[0] / span),
      ty0: Math.floor(b[1] / span),
      tx1: Math.floor(b[2] / span),
      ty1: Math.floor(b[3] / span)
    };
  };

  const tilesInView = (x0, y0, x1, y1, lod) => {
    const a0 = Math.min(x0, x1), b0 = Math.min(y0, y1);
    const a1 = Math.max(x0, x1), b1 = Math.max(y0, y1);
    const span = tileSpan(lod);
    return {
      lod, span,
      tx0: Math.floor(a0 / span),
      ty0: Math.floor(b0 / span),
      tx1: Math.floor(Math.max(a0, a1 - 1e-9) / span),
      ty1: Math.floor(Math.max(b0, b1 - 1e-9) / span)
    };
  };

  const parentTile = (lod, tx, ty, levels = 1) => {
    const factor = Math.pow(2, levels);
    const ptx = Math.floor(tx / factor), pty = Math.floor(ty / factor);
    const size = TILE_SIZE / factor;
    return {
      lod: lod - levels,
      tx: ptx,
      ty: pty,
      sx: (tx - ptx * factor) * size,
      sy: (ty - pty * factor) * size,
      size
    };
  };

  const childTiles = (lod, tx, ty, levels = 1) => {
    const factor = Math.pow(2, levels), out = [];
    for (let dy = 0; dy < factor; dy++) {
      for (let dx = 0; dx < factor; dx++) {
        out.push({ lod: lod + levels, tx: tx * factor + dx, ty: ty * factor + dy, dx, dy, factor });
      }
    }
    return out;
  };

  const createTileCache = (maxBytes = MAX_BYTES, onEvict = null) => {
    const map = new Map();
    const byLod = new Map();
    let totalBytes = 0;

    const dropKey = (key, notify = true) => {
      const entry = map.get(key);
      if (!entry) return false;
      map.delete(key);
      totalBytes -= entry.bytes || 0;
      const lm = byLod.get(entry.lod);
      if (lm) {
        lm.delete(key);
        if (!lm.size) byLod.delete(entry.lod);
      }
      if (notify && onEvict) onEvict(entry, key);
      return true;
    };

    const get = (key) => {
      const entry = map.get(key);
      if (!entry) return undefined;
      map.delete(key);
      map.set(key, entry);
      return entry;
    };

    const peek = (key) => map.get(key);

    const set = (key, entry) => {
      const bytes = entry.bytes || 0;
      if (bytes > maxBytes) return false;
      if (map.has(key)) dropKey(key, true);
      while (totalBytes + bytes > maxBytes && map.size > 0) {
        const oldest = map.keys().next().value;
        dropKey(oldest, true);
      }
      map.set(key, entry);
      let lm = byLod.get(entry.lod);
      if (!lm) { lm = new Map(); byLod.set(entry.lod, lm); }
      lm.set(key, entry);
      totalBytes += bytes;
      return true;
    };

    const invalidateBox = (rawBox) => {
      if (!rawBox || !map.size) return [];
      const b = normBox(rawBox), removed = [];
      for (const [lod, lm] of [...byLod.entries()]) {
        const r = tilesForBox(b, lod);
        const count = (r.tx1 - r.tx0 + 1) * (r.ty1 - r.ty0 + 1);
        if (count <= lm.size) {
          for (let ty = r.ty0; ty <= r.ty1; ty++) {
            for (let tx = r.tx0; tx <= r.tx1; tx++) {
              const k = tileKey(lod, tx, ty);
              if (lm.has(k)) { dropKey(k, true); removed.push(k); }
            }
          }
        } else {
          for (const [k, e] of [...lm.entries()]) {
            if (e.tx >= r.tx0 && e.tx <= r.tx1 && e.ty >= r.ty0 && e.ty <= r.ty1) {
              dropKey(k, true);
              removed.push(k);
            }
          }
        }
      }
      return removed;
    };

    const clear = () => {
      for (const k of [...map.keys()]) dropKey(k, true);
      totalBytes = 0;
    };

    return {
      get, peek, set, delete: (k) => dropKey(k, true), invalidateBox, clear,
      get bytes() { return totalBytes; },
      get size() { return map.size; },
      get maxBytes() { return maxBytes; }
    };
  };

  const createCamera = (opts = {}) => {
    const minZoom = opts.minZoom ?? MIN_ZOOM;
    const maxZoom = opts.maxZoom ?? MAX_ZOOM;
    let ox = Number.isFinite(opts.ox) ? opts.ox : 0;
    let oy = Number.isFinite(opts.oy) ? opts.oy : 0;
    let z = clamp(Number.isFinite(opts.z) ? opts.z : 1, minZoom, maxZoom);

    const toPage = (x, y) => [ox + x / z, oy + y / z];
    const toScreen = (px, py) => [(px - ox) * z, (py - oy) * z];

    const pan = (dx, dy) => {
      ox -= dx / z;
      oy -= dy / z;
    };

    // Recompute origin directly from the fixed page anchor to avoid drift across repeated zooms.
    const zoomAt = (x, y, k) => {
      if (!Number.isFinite(k) || k <= 0) return z;
      const nz = clamp(z * k, minZoom, maxZoom);
      if (nz === z) return z;
      const px = ox + x / z;
      const py = oy + y / z;
      z = nz;
      ox = px - x / z;
      oy = py - y / z;
      return z;
    };

    const set = (nx, ny, nz) => {
      if (Number.isFinite(nx)) ox = nx;
      if (Number.isFinite(ny)) oy = ny;
      if (Number.isFinite(nz)) z = clamp(nz, minZoom, maxZoom);
    };

    const home = () => ({ ox: 0, oy: 0, z: 1 });

    const fitBox = (b, w, h, margin = DEFAULT_MARGIN, maxFitZoom = 2) => {
      if (!b || !w || !h) return home();
      const nb = normBox(b);
      const bw = Math.max(1, nb[2] - nb[0]), bh = Math.max(1, nb[3] - nb[1]);
      const aw = Math.max(32, w - margin * 2), ah = Math.max(32, h - margin * 2);
      const nz = clamp(Math.min(aw / bw, ah / bh), minZoom, Math.min(maxZoom, maxFitZoom));
      const cx = (nb[0] + nb[2]) / 2, cy = (nb[1] + nb[3]) / 2;
      return { ox: cx - w / (2 * nz), oy: cy - h / (2 * nz), z: nz };
    };

    return {
      toPage, toScreen, pan, zoomAt, set, home, fitBox,
      get ox() { return ox; },
      get oy() { return oy; },
      get z() { return z; },
      get minZoom() { return minZoom; },
      get maxZoom() { return maxZoom; }
    };
  };

  // Continuous multi-step spacing for endless paper backgrounds.
  const gridSteps = (paper, z) => {
    const k = paper === "squares" ? "grid" : paper;
    if (!k || k === "blank") return [];
    const spec = k === "dots"
      ? { kind: "dots", base: 24, mult: 2, fadeMin: 10, fadeFull: 20 }
      : k === "grid"
        ? { kind: "grid", base: 20, mult: 5, fadeMin: 8, fadeFull: 24 }
        : k === "narrow"
          ? { kind: "lines", base: 24, mult: 2, fadeMin: 10, fadeFull: 20 }
          : { kind: "lines", base: 32, mult: 2, fadeMin: 10, fadeFull: 20 };
    let step = spec.base;
    while (step * z < spec.fadeMin) step *= spec.mult;
    const fineAlpha = clamp((step * z - spec.fadeMin) / (spec.fadeFull - spec.fadeMin), 0, 1);
    const levels = [];
    if (fineAlpha > 0.01) levels.push({ kind: spec.kind, step, alpha: fineAlpha, major: false });
    levels.push({ kind: spec.kind, step: step * spec.mult, alpha: 1, major: true });
    return levels;
  };

  const minimapTransform = (contentBox, viewBox, mapW, mapH, pad = 8) => {
    const vb = normBox(viewBox);
    let x0 = vb[0], y0 = vb[1], x1 = vb[2], y1 = vb[3];
    if (contentBox) {
      const cb = normBox(contentBox);
      x0 = Math.min(x0, cb[0]); y0 = Math.min(y0, cb[1]);
      x1 = Math.max(x1, cb[2]); y1 = Math.max(y1, cb[3]);
    } else {
      x0 = Math.min(x0, -200); y0 = Math.min(y0, -200);
      x1 = Math.max(x1, 200); y1 = Math.max(y1, 200);
    }
    const px = Math.max(120, (x1 - x0) * 0.12);
    const py = Math.max(120, (y1 - y0) * 0.12);
    x0 -= px; y0 -= py; x1 += px; y1 += py;
    const ww = Math.max(1, x1 - x0), wh = Math.max(1, y1 - y0);
    const scale = Math.min((mapW - pad * 2) / ww, (mapH - pad * 2) / wh);
    const offX = (mapW - ww * scale) / 2 - x0 * scale;
    const offY = (mapH - wh * scale) / 2 - y0 * scale;
    return {
      worldBox: [x0, y0, x1, y1],
      scale, offX, offY,
      toMini: (x, y) => [x * scale + offX, y * scale + offY],
      fromMini: (mx, my) => [(mx - offX) / scale, (my - offY) / scale]
    };
  };

  const pdfSheets = (rawBox, pageSize = [794, 1123]) => {
    const b = rawBox ? normBox(rawBox) : [0, 0, pageSize[0], pageSize[1]];
    const pw = pageSize[0], ph = pageSize[1];
    const cols = Math.max(1, Math.ceil((b[2] - b[0]) / pw));
    const rows = Math.max(1, Math.ceil((b[3] - b[1]) / ph));
    const sheets = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x0 = b[0] + col * pw, y0 = b[1] + row * ph;
        sheets.push({ col, row, box: [x0, y0, x0 + pw, y0 + ph] });
      }
    }
    return sheets;
  };

  const singlePdfSize = (rawBox, maxPt = 14400) => {
    const b = rawBox ? normBox(rawBox) : [0, 0, 794, 1123];
    const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
    let ptW = bw * 72 / 96, ptH = bh * 72 / 96;
    const peak = Math.max(ptW, ptH);
    const fit = peak > maxPt ? maxPt / peak : 1;
    ptW *= fit; ptH *= fit;
    return { box: b, ptW, ptH, fit };
  };

  // Minimal PDF 1.4 writer embedding DCTDecode JPEG pages.
  const buildPdf = (pages) => {
    const chunks = [];
    let length = 0;
    const pushStr = (s) => {
      const u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
      chunks.push(u);
      length += u.length;
    };
    const pushBytes = (u) => { chunks.push(u); length += u.length; };

    pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const offsets = [0];
    const kids = [];
    for (let i = 0; i < pages.length; i++) kids.push(`${5 + i * 3} 0 R`);

    offsets.push(length);
    pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    offsets.push(length);
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>\nendobj\n`);

    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i];
      const imgId = 3 + i * 3, cntId = 4 + i * 3, pgId = 5 + i * 3;
      const pw = pg.ptW.toFixed(2), ph = pg.ptH.toFixed(2);

      offsets.push(length);
      pushStr(`${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.imgW} /Height ${pg.imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.length} >>\nstream\n`);
      pushBytes(pg.jpegBytes);
      pushStr("\nendstream\nendobj\n");

      const content = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
      offsets.push(length);
      pushStr(`${cntId} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

      offsets.push(length);
      pushStr(`${pgId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>\nendobj\n`);
    }

    const xrefAt = length;
    pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (let i = 1; i < offsets.length; i++) {
      pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

    const out = new Uint8Array(length);
    let pos = 0;
    for (const c of chunks) { out.set(c, pos); pos += c.length; }
    return out;
  };

  const geo = {
    TILE_SIZE, TILE_BYTES, MAX_BYTES, MIN_ZOOM, MAX_ZOOM, MIN_LOD, MAX_LOD,
    clamp, normBox, boxesOverlap, layerOf, itemBox,
    createIndex, lodForScale, tileScale, tileSpan, tileKey, tileBox,
    tilesForBox, tilesInView, parentTile, childTiles,
    createTileCache, createCamera, gridSteps, minimapTransform,
    pdfSheets, singlePdfSize, buildPdf
  };

  // ── Background rendering (endless, O(rows + cols) per frame) ──
  const drawBackground = (g, paper, tint, ox, oy, z, W, H, D) => {
    const pw = Math.max(1, Math.round(W * D)), ph = Math.max(1, Math.round(H * D));
    const night = darkTint(tint);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = tint || "#fbf6e9";
    g.fillRect(0, 0, pw, ph);

    const levels = gridSteps(paper, z);
    if (!levels.length) { g.restore(); return; }

    const rule = night ? "#454b54" : "#c6d2e2";
    const soft = night ? "#383d45" : "#e4eaf2";
    const dotCol = night ? "#59606a" : "#b3c0d1";
    const xEnd = ox + W / z, yEnd = oy + H / z;

    for (const lv of levels) {
      const spacing = lv.step * z * D;
      if (spacing < 4) continue;
      g.globalAlpha = lv.alpha;

      if (lv.kind === "dots") {
        // One dashed line per row draws an entire dot grid in a single stroke call.
        const d = Math.max(1.2, Math.min(2.6, 1.8 * Math.min(D, 2)));
        const firstX = Math.floor(ox / lv.step) * lv.step;
        const firstY = Math.floor(oy / lv.step) * lv.step;
        const sx0 = (firstX - ox) * z * D - d / 2;
        g.strokeStyle = dotCol;
        g.lineWidth = d;
        g.lineCap = "butt";
        g.setLineDash([d, Math.max(0.5, spacing - d)]);
        g.beginPath();
        for (let wy = firstY; wy <= yEnd + lv.step; wy += lv.step) {
          const sy = (wy - oy) * z * D;
          if (sy < -d || sy > ph + d) continue;
          g.moveTo(sx0, sy);
          g.lineTo(pw + spacing, sy);
        }
        g.stroke();
        g.setLineDash([]);
      } else if (lv.kind === "lines") {
        const firstY = Math.floor(oy / lv.step) * lv.step;
        g.strokeStyle = lv.major ? rule : soft;
        g.lineWidth = Math.max(0.75, 0.85 * D);
        g.beginPath();
        for (let wy = firstY; wy <= yEnd + lv.step; wy += lv.step) {
          const sy = Math.round((wy - oy) * z * D) + 0.5;
          if (sy < -2 || sy > ph + 2) continue;
          g.moveTo(0, sy);
          g.lineTo(pw, sy);
        }
        g.stroke();
      } else if (lv.kind === "grid") {
        const firstX = Math.floor(ox / lv.step) * lv.step;
        const firstY = Math.floor(oy / lv.step) * lv.step;
        g.strokeStyle = lv.major ? rule : soft;
        g.lineWidth = Math.max(0.75, (lv.major ? 0.95 : 0.75) * D);
        g.beginPath();
        for (let wx = firstX; wx <= xEnd + lv.step; wx += lv.step) {
          const sx = Math.round((wx - ox) * z * D) + 0.5;
          if (sx < -2 || sx > pw + 2) continue;
          g.moveTo(sx, 0);
          g.lineTo(sx, ph);
        }
        for (let wy = firstY; wy <= yEnd + lv.step; wy += lv.step) {
          const sy = Math.round((wy - oy) * z * D) + 0.5;
          if (sy < -2 || sy > ph + 2) continue;
          g.moveTo(0, sy);
          g.lineTo(pw, sy);
        }
        g.stroke();
      }
    }
    g.restore();
  };

  const makeSvg = (paths, size = 20) => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const d of paths) {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    }
    return svg;
  };

  const boardIcon = () => makeSvg([
    "M3 7V5a2 2 0 0 1 2-2h2",
    "M17 3h2a2 2 0 0 1 2 2v2",
    "M21 17v2a2 2 0 0 1-2 2h-2",
    "M7 21H5a2 2 0 0 1-2-2v-2",
    "M8 12h8",
    "M12 8v8"
  ], 22);

  const dataUrlToBytes = (url) => {
    const b64 = url.split(",")[1] || "";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  // ── Board controller ──
  const createBoard = (hooks = {}) => {
    const T = hooks.T || globalThis.Store?.T || ((zh) => zh);
    const makeCanvas = hooks.createCanvas || ((w, h) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      return c;
    });
    const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    const raf = (fn) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : 0);
    const caf = (id) => { if (id && typeof cancelAnimationFrame === "function") cancelAnimationFrame(id); };
    const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

    const index = createIndex();
    const cam = createCamera();
    const tilePool = [];
    const cache = createTileCache(hooks.maxBytes ?? MAX_BYTES, (entry) => {
      if (entry.canvas) {
        if (tilePool.length < 8) {
          const q = entry.canvas.getContext("2d");
          if (q) { q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, TILE_SIZE, TILE_SIZE); }
          tilePool.push(entry.canvas);
        } else {
          entry.canvas.width = 0;
          entry.canvas.height = 0;
        }
      }
    });

    let page = null;
    let frameId = 0;
    let animId = 0;
    let saveTimer = 0;
    let mapTimer = 0;
    let mapVisible = false;
    let mapHover = false;
    let mapDrag = false;
    let lastMapXform = null;

    let overlayDrop = new Set();
    let overlayAdd = [];
    let overlayKey = "";

    // Cached miniature bitmap of all items so minimap redraws are O(1) while panning/zooming.
    let miniCache = null;
    let miniBox = null;
    let miniDirty = true;

    let ui = null;
    let wheelTarget = null;

    const getViewport = () => {
      if (hooks.getSize) return hooks.getSize();
      const cv = hooks.canvas;
      const d = Math.min((typeof devicePixelRatio === "number" ? devicePixelRatio : 1) || 1, 2.5);
      return { w: cv ? cv.width / d : 800, h: cv ? cv.height / d : 600, d };
    };

    const drawItem = (q, it) => {
      if (hooks.drawItem) hooks.drawItem(q, it);
      else if ((typeof Ink === "object" ? Ink : globalThis.Ink)?.item) (typeof Ink === "object" ? Ink : globalThis.Ink).item(q, it, hooks.image?.(it));
    };

    const syncPageCamera = () => {
      if (!page) return;
      page.ox = cam.ox;
      page.oy = cam.oy;
      page.z = cam.z;
      hooks.onView?.({ ox: cam.ox, oy: cam.oy, z: cam.z, sx: cam.ox * cam.z, sy: cam.oy * cam.z });
      if (ui?.zoomBtn) ui.zoomBtn.textContent = `${Math.round(cam.z * 100)}%`;
      clearTimeout(saveTimer);
      if (hooks.onMove) saveTimer = setTimeout(() => { saveTimer = 0; if (page) hooks.onMove(page); }, 400);
    };

    const scheduleDraw = () => {
      if (!page || frameId) return;
      if (typeof requestAnimationFrame === "function") {
        frameId = raf(() => { frameId = 0; draw(); });
      }
    };

    const stop = () => {
      if (animId) { caf(animId); animId = 0; }
    };

    const hideMapSoon = () => {
      clearTimeout(mapTimer);
      if (mapHover || mapDrag) return;
      mapTimer = setTimeout(() => {
        mapTimer = 0;
        if (!mapHover && !mapDrag) {
          mapVisible = false;
          ui?.mapWrap?.classList.remove("show");
        }
      }, 1600);
    };

    const wakeMap = () => {
      if (!ui?.mapWrap) return;
      mapVisible = true;
      ui.mapWrap.classList.add("show");
      hideMapSoon();
    };

    const syncOverlay = () => {
      const ov = hooks.overlay?.();
      const dropList = ov?.drop ? [...ov.drop] : [];
      const addList = ov?.add ? [...ov.add] : [];
      const key = `${dropList.map((s) => s.id).join(",")}|${addList.map((s) => s.id).join(",")}`;
      if (key === overlayKey) return;
      const toInvalidate = [...overlayAdd, ...addList, ...dropList];
      for (const id of overlayDrop) {
        const e = index.get(id);
        if (e) cache.invalidateBox(e.box);
      }
      for (const s of toInvalidate) {
        const b = itemBox(s);
        if (b) cache.invalidateBox(b);
      }
      overlayDrop = new Set(dropList.map((s) => s.id));
      overlayAdd = addList;
      overlayKey = key;
    };

    const allocTileCanvas = () => {
      const c = tilePool.pop();
      if (c) return c;
      return makeCanvas(TILE_SIZE, TILE_SIZE);
    };

    const tileHasContent = (bx0, by0, bx1, by1) => {
      if (!overlayDrop.size) {
        if (index.hasAny(bx0, by0, bx1, by1)) return true;
      } else {
        for (const s of index.queryItems(bx0, by0, bx1, by1)) {
          if (!overlayDrop.has(s.id)) return true;
        }
      }
      for (const s of overlayAdd) {
        const b = itemBox(s);
        if (b && boxesOverlap(b, [bx0, by0, bx1, by1])) return true;
      }
      return false;
    };

    const paintTile = (lod, tx, ty) => {
      const tb = tileBox(lod, tx, ty);
      const list = index.queryItems(tb[0], tb[1], tb[2], tb[3]);
      let items = overlayDrop.size ? list.filter((s) => !overlayDrop.has(s.id)) : list;
      if (overlayAdd.length) {
        for (const s of overlayAdd) {
          const b = itemBox(s);
          if (b && boxesOverlap(b, tb)) items.push(s);
        }
      }
      if (!items.length) return null;
      items.sort((a, b) => layerOf(a) - layerOf(b) || (a.at || 0) - (b.at || 0));

      const cv = allocTileCanvas();
      const q = cv.getContext("2d");
      const s = tileScale(lod);
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
      q.setTransform(s, 0, 0, s, -tx * TILE_SIZE, -ty * TILE_SIZE);
      for (const it of items) drawItem(q, it);
      const entry = { lod, tx, ty, canvas: cv, bytes: TILE_BYTES };
      cache.set(tileKey(lod, tx, ty), entry);
      return entry;
    };

    const drawFallback = (g, lod, tx, ty, rx0, ry0, rw, rh) => {
      for (let d = 1; d <= 4; d++) {
        if (lod - d < MIN_LOD) break;
        const p = parentTile(lod, tx, ty, d);
        const e = cache.peek(tileKey(p.lod, p.tx, p.ty));
        if (e?.canvas) {
          g.drawImage(e.canvas, p.sx, p.sy, p.size, p.size, rx0, ry0, rw, rh);
          return true;
        }
      }
      for (let d = 1; d <= 2; d++) {
        if (lod + d > MAX_LOD) break;
        const kids = childTiles(lod, tx, ty, d);
        let hit = false;
        for (const c of kids) {
          const e = cache.peek(tileKey(c.lod, c.tx, c.ty));
          if (!e?.canvas) continue;
          const cw = rw / c.factor, ch = rh / c.factor;
          g.drawImage(e.canvas, 0, 0, TILE_SIZE, TILE_SIZE, rx0 + c.dx * cw, ry0 + c.dy * ch, cw, ch);
          hit = true;
        }
        if (hit) return true;
      }
      return false;
    };

    const rebuildMiniCache = () => {
      miniDirty = false;
      const b = index.bounds();
      if (!b || !page) { miniCache = null; miniBox = null; return; }
      miniBox = b;
      const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
      const maxDim = 320;
      const sc = Math.min(maxDim / Math.max(bw, bh), 1);
      const cw = Math.max(1, Math.round(bw * sc)), ch = Math.max(1, Math.round(bh * sc));
      miniCache = miniCache || makeCanvas(cw, ch);
      miniCache.width = cw;
      miniCache.height = ch;
      const q = miniCache.getContext("2d");
      q.setTransform(sc, 0, 0, sc, -b[0] * sc, -b[1] * sc);
      const items = Object.values(page.items || {});
      for (const s of items) {
        const sb = itemBox(s);
        if (!sb) continue;
        q.fillStyle = s.c || (s.bg || "#4b6a8e");
        q.globalAlpha = s.k === "marker" ? 0.35 : 0.85;
        const w = Math.max(2 / sc, sb[2] - sb[0]), h = Math.max(2 / sc, sb[3] - sb[1]);
        q.fillRect(sb[0], sb[1], w, h);
      }
      q.globalAlpha = 1;
    };

    const drawMinimap = () => {
      if (!ui?.mapCanvas || !mapVisible || !page) return;
      if (miniDirty) rebuildMiniCache();
      const cv = ui.mapCanvas;
      const cssW = 168, cssH = 118;
      const d = Math.min((typeof devicePixelRatio === "number" ? devicePixelRatio : 1) || 1, 2);
      const pw = Math.round(cssW * d), ph = Math.round(cssH * d);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }

      const vp = getViewport();
      const viewBox = [cam.ox, cam.oy, cam.ox + vp.w / cam.z, cam.oy + vp.h / cam.z];
      const xf = minimapTransform(index.bounds(), viewBox, cssW, cssH, 8);
      lastMapXform = xf;

      const q = cv.getContext("2d");
      const night = darkTint(page.tint);
      q.setTransform(d, 0, 0, d, 0, 0);
      q.fillStyle = page.tint || "#fbf6e9";
      q.fillRect(0, 0, cssW, cssH);

      if (miniCache && miniBox) {
        const [x0, y0] = xf.toMini(miniBox[0], miniBox[1]);
        const [x1, y1] = xf.toMini(miniBox[2], miniBox[3]);
        q.drawImage(miniCache, x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      }

      // Origin crosshair marks the start (0, 0).
      const [ox0, oy0] = xf.toMini(0, 0);
      if (ox0 >= 0 && ox0 <= cssW && oy0 >= 0 && oy0 <= cssH) {
        q.strokeStyle = night ? "rgba(255,255,255,0.35)" : "rgba(30,50,80,0.28)";
        q.lineWidth = 1;
        q.beginPath();
        q.moveTo(ox0 - 4, oy0); q.lineTo(ox0 + 4, oy0);
        q.moveTo(ox0, oy0 - 4); q.lineTo(ox0, oy0 + 4);
        q.stroke();
      }

      const [vx0, vy0] = xf.toMini(viewBox[0], viewBox[1]);
      const [vx1, vy1] = xf.toMini(viewBox[2], viewBox[3]);
      const rw = Math.max(6, vx1 - vx0), rh = Math.max(6, vy1 - vy0);
      q.fillStyle = night ? "rgba(116,174,255,0.18)" : "rgba(37,99,235,0.14)";
      q.strokeStyle = night ? "#74aeff" : "#2563eb";
      q.lineWidth = 1.5;
      q.fillRect(vx0, vy0, rw, rh);
      q.strokeRect(vx0, vy0, rw, rh);
    };

    const draw = () => {
      if (!page) return;
      if (frameId) { caf(frameId); frameId = 0; }
      const g = hooks.ctx || hooks.canvas?.getContext("2d");
      if (!g) return;

      syncOverlay();
      const vp = getViewport();
      const W = Math.max(1, vp.w), H = Math.max(1, vp.h), D = vp.d || 1;
      const maxTiles = Math.max(1, Math.floor(cache.maxBytes / TILE_BYTES));
      let lod = lodForScale(cam.z * D);
      let vis = tilesInView(cam.ox, cam.oy, cam.ox + W / cam.z, cam.oy + H / cam.z, lod);
      while (lod > MIN_LOD && (vis.tx1 - vis.tx0 + 1) * (vis.ty1 - vis.ty0 + 1) > maxTiles) {
        lod--;
        vis = tilesInView(cam.ox, cam.oy, cam.ox + W / cam.z, cam.oy + H / cam.z, lod);
      }

      const hasContent = index.size > 0 || overlayAdd.length > 0;
      const missing = [];
      let painted = 0;
      let unpainted = null;

      if (hasContent) {
        const cx = cam.ox + W / (2 * cam.z), cy = cam.oy + H / (2 * cam.z);
        for (let ty = vis.ty0; ty <= vis.ty1; ty++) {
          for (let tx = vis.tx0; tx <= vis.tx1; tx++) {
            const key = tileKey(lod, tx, ty);
            if (cache.get(key)) continue;
            const bx0 = tx * vis.span, by0 = ty * vis.span;
            if (!tileHasContent(bx0, by0, bx0 + vis.span, by0 + vis.span)) continue;
            const mx = bx0 + vis.span * 0.5 - cx, my = by0 + vis.span * 0.5 - cy;
            missing.push({ tx, ty, key, d2: mx * mx + my * my });
          }
        }

        if (missing.length > 1) missing.sort((a, b) => a.d2 - b.d2);
        const t0 = nowMs();
        for (const m of missing) {
          if (painted > 0 && nowMs() - t0 >= FRAME_BUDGET_MS) break;
          paintTile(lod, m.tx, m.ty);
          painted++;
        }
        if (painted < missing.length) {
          unpainted = new Set();
          for (let i = painted; i < missing.length; i++) unpainted.add(missing[i].key);
        }
      }

      drawBackground(g, page.paper, page.tint, cam.ox, cam.oy, cam.z, W, H, D);

      if (hasContent) {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        const tilePx = vis.span * cam.z * D;
        for (let ty = vis.ty0; ty <= vis.ty1; ty++) {
          const sy0 = (ty * vis.span - cam.oy) * cam.z * D;
          const ry0 = Math.round(sy0), ry1 = Math.round(sy0 + tilePx);
          const rh = ry1 - ry0;
          if (rh <= 0) continue;
          for (let tx = vis.tx0; tx <= vis.tx1; tx++) {
            const sx0 = (tx * vis.span - cam.ox) * cam.z * D;
            const rx0 = Math.round(sx0), rx1 = Math.round(sx0 + tilePx);
            const rw = rx1 - rx0;
            if (rw <= 0) continue;
            const key = tileKey(lod, tx, ty);
            const entry = cache.peek(key);
            if (entry?.canvas) {
              g.drawImage(entry.canvas, 0, 0, TILE_SIZE, TILE_SIZE, rx0, ry0, rw, rh);
            } else if (unpainted?.has(key) || (painted > 0 && lod === MIN_LOD && tileHasContent(tx * vis.span, ty * vis.span, (tx + 1) * vis.span, (ty + 1) * vis.span))) {
              drawFallback(g, lod, tx, ty, rx0, ry0, rw, rh);
            }
          }
        }
        g.restore();
      }

      drawMinimap();
      if (painted < missing.length) scheduleDraw();
    };

    const animateTo = (target, ms = 200, instant = false) => {
      stop();
      if (!page) return;
      if (instant || reducedMotion() || typeof requestAnimationFrame !== "function") {
        cam.set(target.ox, target.oy, target.z);
        syncPageCamera();
        wakeMap();
        draw();
        return;
      }
      const vp = getViewport();
      const c0x = cam.ox + vp.w / (2 * cam.z), c0y = cam.oy + vp.h / (2 * cam.z);
      const c1x = target.ox + vp.w / (2 * target.z), c1y = target.oy + vp.h / (2 * target.z);
      const lz0 = Math.log(cam.z), lz1 = Math.log(target.z);
      const t0 = nowMs();
      wakeMap();
      const step = (now) => {
        if (!page) { animId = 0; return; }
        const p = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - p, 3);
        const nz = Math.exp(lz0 + (lz1 - lz0) * e);
        const cx = c0x + (c1x - c0x) * e;
        const cy = c0y + (c1y - c0y) * e;
        cam.set(cx - vp.w / (2 * nz), cy - vp.h / (2 * nz), nz);
        syncPageCamera();
        draw();
        if (p < 1) { if (frameId) { caf(frameId); frameId = 0; } animId = raf(step); }
        else animId = 0;
      };
      animId = raf(step);
    };

    const pan = (dx, dy) => {
      if (!page) return;
      stop();
      cam.pan(dx, dy);
      syncPageCamera();
      wakeMap();
      scheduleDraw();
    };

    const zoomAt = (x, y, k) => {
      if (!page) return cam.z;
      stop();
      const nz = cam.zoomAt(x, y, k);
      syncPageCamera();
      wakeMap();
      scheduleDraw();
      return nz;
    };

    const glide = (vx, vy) => {
      if (!page) return;
      stop();
      const maxV = 120;
      let gx = clamp(vx, -maxV, maxV), gy = clamp(vy, -maxV, maxV);
      if (Math.hypot(gx, gy) < 0.5) return;
      if (reducedMotion() || typeof requestAnimationFrame !== "function") return;
      let last = nowMs();
      wakeMap();
      const step = (now) => {
        if (!page) { animId = 0; return; }
        const dt = Math.min(40, Math.max(1, now - last));
        last = now;
        const k = Math.exp(-dt / 220);
        gx *= k; gy *= k;
        cam.pan((gx * dt) / 16, (gy * dt) / 16);
        syncPageCamera();
        draw();
        if (Math.hypot(gx, gy) > 0.35) { if (frameId) { caf(frameId); frameId = 0; } animId = raf(step); }
        else { animId = 0; hideMapSoon(); }
      };
      animId = raf(step);
    };

    const toPage = (x, y) => cam.toPage(x, y);
    const toScreen = (x, y) => cam.toScreen(x, y);

    const box = (margin = DEFAULT_MARGIN) => {
      const b = index.bounds();
      if (!b) return null;
      return [b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin];
    };

    const fitAll = (instant = false) => {
      if (!page) return;
      const vp = getViewport();
      const b = index.bounds();
      animateTo(b ? cam.fitBox(b, vp.w, vp.h, DEFAULT_MARGIN) : cam.home(), 220, instant);
    };

    const home = (instant = false) => {
      if (!page) return;
      animateTo(cam.home(), 220, instant);
    };

    const changed = (items) => {
      if (!page) return;
      if (!items) {
        index.clear();
        cache.clear();
        for (const it of Object.values(page.items || {})) {
          const b = itemBox(it);
          if (b) index.put(it.id, b, it);
        }
        miniDirty = true;
        scheduleDraw();
        return;
      }
      const list = Array.isArray(items) ? items : [items];
      for (const raw of list) {
        if (!raw) continue;
        const id = typeof raw === "string" ? raw : raw.id;
        if (!id) continue;
        const cur = page.items?.[id];
        if (cur) {
          const existing = index.get(id);
          if (existing) {
            cache.invalidateBox(existing.box);
            delete cur._b;
          }
          const b = itemBox(cur);
          if (b) {
            index.put(id, b, cur);
            cache.invalidateBox(b);
            if (!miniDirty && miniCache && miniBox && b[0] >= miniBox[0] && b[1] >= miniBox[1] && b[2] <= miniBox[2] && b[3] <= miniBox[3]) {
              const q = miniCache.getContext("2d");
              const bw = Math.max(1, miniBox[2] - miniBox[0]);
              const sc = miniCache.width / bw;
              q.setTransform(sc, 0, 0, sc, -miniBox[0] * sc, -miniBox[1] * sc);
              q.fillStyle = cur.c || (cur.bg || "#4b6a8e");
              q.globalAlpha = cur.k === "marker" ? 0.35 : 0.85;
              q.fillRect(b[0], b[1], Math.max(2 / sc, b[2] - b[0]), Math.max(2 / sc, b[3] - b[1]));
              q.globalAlpha = 1;
            } else {
              miniDirty = true;
            }
          }
        } else {
          const old = index.remove(id) || (typeof raw === "object" ? itemBox(raw) : null);
          if (old) cache.invalidateBox(old);
          miniDirty = true;
        }
      }
      scheduleDraw();
    };

    const renderRegion = (regionBox, width, height) => {
      const b = normBox(regionBox);
      const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
      const sc = Math.min(width / bw, height / bh);
      const cv = makeCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
      const q = cv.getContext("2d");
      drawBackground(q, page?.paper || "blank", page?.tint || "#fbf6e9", b[0], b[1], sc, cv.width, cv.height, 1);
      if (page) {
        const items = index.queryItems(b[0], b[1], b[2], b[3]);
        items.sort((a, b2) => layerOf(a) - layerOf(b2) || (a.at || 0) - (b2.at || 0));
        q.save();
        q.setTransform(sc, 0, 0, sc, -b[0] * sc, -b[1] * sc);
        for (const it of items) drawItem(q, it);
        q.restore();
      }
      return cv;
    };

    const snapshot = (maxPx = 512) => {
      const b = box(DEFAULT_MARGIN);
      if (!b) {
        const size = page?.size || [794, 1123];
        const sc = maxPx / Math.max(size[0], size[1]);
        return renderRegion([0, 0, size[0], size[1]], size[0] * sc, size[1] * sc);
      }
      const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
      const sc = Math.min(maxPx / Math.max(bw, bh), 2);
      return renderRegion(b, bw * sc, bh * sc);
    };

    const exportPdf = (mode = "a4") => {
      const b = box(DEFAULT_MARGIN);
      const pdfPages = [];
      if (mode === "single") {
        const spec = singlePdfSize(b);
        const bw = Math.max(1, spec.box[2] - spec.box[0]);
        const bh = Math.max(1, spec.box[3] - spec.box[1]);
        const maxSide = 4096;
        const sc = Math.min(2, maxSide / Math.max(bw, bh), Math.sqrt(12e6 / (bw * bh)));
        const cv = renderRegion(spec.box, Math.max(1, Math.round(bw * sc)), Math.max(1, Math.round(bh * sc)));
        const imgW = cv.width, imgH = cv.height;
        const jpegBytes = dataUrlToBytes(cv.toDataURL("image/jpeg", 0.92));
        cv.width = 0;
        cv.height = 0;
        pdfPages.push({
          jpegBytes,
          imgW,
          imgH,
          ptW: spec.ptW,
          ptH: spec.ptH
        });
      } else {
        const a4 = (typeof Ink === "object" ? Ink : globalThis.Ink)?.A4 || [794, 1123];
        const pw = a4[0], ph = a4[1];
        let chosen;
        if (!b) {
          chosen = pdfSheets(b, a4);
        } else {
          const cols = Math.max(1, Math.ceil((b[2] - b[0]) / pw));
          const rows = Math.max(1, Math.ceil((b[3] - b[1]) / ph));
          const used = new Map();
          for (const it of Object.values(page?.items || {})) {
            const raw = itemBox(it);
            if (!raw) continue;
            const ib = normBox(raw);
            const c0 = clamp(Math.floor((ib[0] - b[0]) / pw), 0, cols - 1);
            const c1 = clamp(Math.floor((ib[2] - b[0]) / pw), 0, cols - 1);
            const r0 = clamp(Math.floor((ib[1] - b[1]) / ph), 0, rows - 1);
            const r1 = clamp(Math.floor((ib[3] - b[1]) / ph), 0, rows - 1);
            for (let row = r0; row <= r1; row++) {
              for (let col = c0; col <= c1; col++) {
                const k = `${row}:${col}`;
                if (!used.has(k)) {
                  const x0 = b[0] + col * pw, y0 = b[1] + row * ph;
                  used.set(k, { col, row, box: [x0, y0, x0 + pw, y0 + ph] });
                }
              }
            }
          }
          chosen = [...used.values()].sort((u, v) => u.row - v.row || u.col - v.col);
          if (!chosen.length) chosen = [{ col: 0, row: 0, box: [b[0], b[1], b[0] + pw, b[1] + ph] }];
        }
        const ptW = pw * 72 / 96, ptH = ph * 72 / 96;
        for (const s of chosen) {
          const cv = renderRegion(s.box, pw * 2, ph * 2);
          const imgW = cv.width, imgH = cv.height;
          const jpegBytes = dataUrlToBytes(cv.toDataURL("image/jpeg", 0.92));
          cv.width = 0;
          cv.height = 0;
          pdfPages.push({
            jpegBytes,
            imgW,
            imgH,
            ptW, ptH
          });
        }
      }
      const bytes = buildPdf(pdfPages);
      return typeof Blob === "function" ? new Blob([bytes], { type: "application/pdf" }) : bytes;
    };

    const downloadPdf = (mode) => {
      const blob = exportPdf(mode);
      if (hooks.onExport) { hooks.onExport(blob, mode); return; }
      if (typeof URL === "undefined" || typeof document === "undefined") return;
      const a = document.createElement("a");
      const name = (hooks.title?.() || T("無邊際白板", "Endless board")).replace(/[\\/:*?"<>|]+/g, "_");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };

    const onWheel = (e) => {
      if (!page) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const vp = getViewport();
      const mult = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vp.h : 1;
      let dx = e.deltaX * mult, dy = e.deltaY * mult;
      if (e.ctrlKey || e.metaKey) {
        const rect = (hooks.stage || hooks.canvas).getBoundingClientRect();
        const x = e.clientX - rect.left, y = e.clientY - rect.top;
        const k = clamp(Math.exp(-dy * 0.0025), 0.5, 2);
        zoomAt(x, y, k);
      } else {
        if (e.shiftKey && Math.abs(dx) < 0.01) { dx = dy; dy = 0; }
        pan(-dx, -dy);
      }
    };

    const mountUi = () => {
      const stage = hooks.stage;
      if (!stage || typeof document === "undefined" || ui) return;

      const root = document.createElement("div");
      root.className = "board-ui";

      const mapWrap = document.createElement("div");
      mapWrap.className = "board-map";
      const mapCanvas = document.createElement("canvas");
      mapCanvas.className = "board-map-cv";
      mapCanvas.setAttribute("aria-label", T("縮圖導覽", "Minimap"));
      mapWrap.appendChild(mapCanvas);

      const moveToMapPoint = (e) => {
        if (!lastMapXform || !page) return;
        const r = mapCanvas.getBoundingClientRect();
        const [px, py] = lastMapXform.fromMini(e.clientX - r.left, e.clientY - r.top);
        const vp = getViewport();
        stop();
        cam.set(px - vp.w / (2 * cam.z), py - vp.h / (2 * cam.z), cam.z);
        syncPageCamera();
        draw();
      };

      mapCanvas.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        mapDrag = true;
        mapCanvas.setPointerCapture(e.pointerId);
        wakeMap();
        moveToMapPoint(e);
      });
      mapCanvas.addEventListener("pointermove", (e) => {
        if (!mapDrag) return;
        e.stopPropagation();
        moveToMapPoint(e);
      });
      const endMapDrag = (e) => {
        if (!mapDrag) return;
        e.stopPropagation();
        mapDrag = false;
        hideMapSoon();
      };
      mapCanvas.addEventListener("pointerup", endMapDrag);
      mapCanvas.addEventListener("pointercancel", endMapDrag);
      mapWrap.addEventListener("pointerenter", () => { mapHover = true; clearTimeout(mapTimer); });
      mapWrap.addEventListener("pointerleave", () => { mapHover = false; hideMapSoon(); });

      const bar = document.createElement("div");
      bar.className = "board-bar";

      const mkBtn = (label, svgPaths, fn) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "board-btn";
        b.title = label;
        b.setAttribute("aria-label", label);
        if (svgPaths) b.appendChild(makeSvg(svgPaths, 16));
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
        return b;
      };

      const fitBtn = mkBtn(T("顯示全部", "Fit all"), [
        "M4 9V4h5", "M20 9V4h-5", "M4 15v5h5", "M20 15v5h-5"
      ], () => fitAll());

      const homeBtn = mkBtn(T("回到起點", "Home"), [
        "M3 10.5L12 3l9 7.5", "M5 9.5V20h14V9.5"
      ], () => home());

      const zoomBtn = mkBtn(T("重設縮放", "Reset zoom"), null, () => {
        const vp = getViewport();
        zoomAt(vp.w / 2, vp.h / 2, 1 / cam.z);
      });
      zoomBtn.className = "board-btn board-zoom";
      zoomBtn.textContent = `${Math.round(cam.z * 100)}%`;

      const expMenu = document.createElement("div");
      expMenu.className = "board-exp-menu";
      expMenu.hidden = true;
      const addExpItem = (label, mode) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "board-exp-item";
        b.textContent = label;
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          expMenu.hidden = true;
          downloadPdf(mode);
        });
        expMenu.appendChild(b);
      };
      addExpItem(T("匯出 PDF（A4 分頁）", "Export PDF (A4 sheets)"), "a4");
      addExpItem(T("匯出 PDF（單一大頁）", "Export PDF (single page)"), "single");

      const expBtn = mkBtn(T("匯出 PDF", "Export PDF"), [
        "M12 3v12", "M7 10l5 5 5-5", "M5 20h14"
      ], () => { expMenu.hidden = !expMenu.hidden; });

      const onStageDown = () => { if (!expMenu.hidden) expMenu.hidden = true; };
      stage.addEventListener("pointerdown", onStageDown);

      if (hooks.ground) { const g1 = mkBtn(T("背景", "Background"), ["M4 5.5h16v13H4z", "M9 5.500v13", "M4 12h16"], () => hooks.ground(g1)); g1.classList.add("b", "on-pop"); bar.appendChild(g1); }
      bar.appendChild(fitBtn);
      bar.appendChild(homeBtn);
      bar.appendChild(zoomBtn);
      bar.appendChild(expBtn);

      root.appendChild(mapWrap);
      root.appendChild(expMenu);
      root.appendChild(bar);
      stage.appendChild(root);

      wheelTarget = stage;
      wheelTarget.addEventListener("wheel", onWheel, { passive: false, capture: true });

      ui = { root, mapWrap, mapCanvas, bar, zoomBtn, expMenu, onStageDown };
    };

    const unmountUi = () => {
      if (wheelTarget) {
        wheelTarget.removeEventListener("wheel", onWheel, { capture: true });
        wheelTarget = null;
      }
      if (ui) {
        hooks.stage?.removeEventListener("pointerdown", ui.onStageDown);
        ui.mapCanvas.width = 0;
        ui.mapCanvas.height = 0;
        ui.root.remove();
        ui = null;
      }
      clearTimeout(mapTimer);
      mapTimer = 0;
      mapVisible = false;
      mapHover = false;
      mapDrag = false;
    };

    const open = (p) => {
      if (!p) return;
      if (page === p) { mountUi(); return; }
      stop();
      if (frameId) { caf(frameId); frameId = 0; }
      clearTimeout(saveTimer);
      saveTimer = 0;
      page = p;
      index.clear();
      cache.clear();
      overlayDrop = new Set();
      overlayAdd = [];
      overlayKey = "";
      if (miniCache) { miniCache.width = 0; miniCache.height = 0; miniCache = null; }
      miniBox = null;
      miniDirty = true;

      for (const it of Object.values(p.items || {})) {
        const b = itemBox(it);
        if (b) index.put(it.id, b, it);
      }

      cam.set(
        Number.isFinite(p.ox) ? p.ox : 0,
        Number.isFinite(p.oy) ? p.oy : 0,
        Number.isFinite(p.z) ? p.z : 1
      );
      mountUi();
      syncPageCamera();
      draw();
    };

    const close = () => {
      if (!page && !ui) return;
      stop();
      if (frameId) { caf(frameId); frameId = 0; }
      clearTimeout(saveTimer);
      saveTimer = 0;
      page = null;
      index.clear();
      cache.clear();
      for (const c of tilePool) { c.width = 0; c.height = 0; }
      tilePool.length = 0;
      if (miniCache) { miniCache.width = 0; miniCache.height = 0; miniCache = null; }
      miniBox = null;
      miniDirty = true;
      overlayDrop = new Set();
      overlayAdd = [];
      overlayKey = "";
      unmountUi();
    };

    return {
      open, close, draw, pan, zoomAt, toPage, toScreen,
      changed, fitAll, home, box, snapshot,
      // What lies in this part of the board, without looking at everything.
      around: (x0, y0, x1, y1) => index.queryItems(x0, y0, x1, y1),
      glide, stop, exportPdf
    };
  };

  createBoard.geo = geo;
  createBoard.icon = boardIcon;
  return createBoard;
})();

if (typeof module !== "undefined") module.exports = Board;
