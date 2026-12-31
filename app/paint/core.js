"use strict";

const Paint = (() => {
  const TILE = 256;
  const TILE_PIXELS = TILE * TILE;
  const TILE_BYTES = TILE_PIXELS * 4;
  const TILE_STRIDE = 4096;

  const BLEND_MODES = [
    "normal", "multiply", "screen", "overlay", "darken", "lighten",
    "color-dodge", "color-burn", "hard-light", "soft-light",
    "difference", "exclusion", "hue", "saturation", "color", "luminosity",
    "add"
  ];
  const BLEND_SET = new Set(BLEND_MODES);

  const ORA_BLEND = {
    "normal": "svg:src-over",
    "multiply": "svg:multiply",
    "screen": "svg:screen",
    "overlay": "svg:overlay",
    "darken": "svg:darken",
    "lighten": "svg:lighten",
    "color-dodge": "svg:color-dodge",
    "color-burn": "svg:color-burn",
    "hard-light": "svg:hard-light",
    "soft-light": "svg:soft-light",
    "difference": "svg:difference",
    "exclusion": "svg:exclusion",
    "hue": "svg:hue",
    "saturation": "svg:saturation",
    "color": "svg:color",
    "luminosity": "svg:luminosity",
    "add": "svg:plus"
  };

  let nextId = 1;
  const genId = () => "l" + (nextId++);

  const defaultT = (_zh, en) => en;
  const docT = new WeakMap();
  const docStructV = new WeakMap();
  const changeDoc = new WeakMap();

  const tr = (doc, zh, en) => (docT.get(doc) || defaultT)(zh, en);
  const bumpStruct = (doc) => {
    docStructV.set(doc, (docStructV.get(doc) || 0) + 1);
  };
  const getStructV = (doc) => docStructV.get(doc) || 0;

  const tileKey = (tx, ty) => ty * TILE_STRIDE + tx;
  const keyTx = (k) => k & 4095;
  const keyTy = (k) => (k - (k & 4095)) / TILE_STRIDE;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  function isTileEmpty(tile) {
    for (let i = 3; i < TILE_BYTES; i += 4) {
      if (tile[i] !== 0) return false;
    }
    return true;
  }

  function isTileOpaque(tile) {
    for (let i = 3; i < TILE_BYTES; i += 4) {
      if (tile[i] !== 255) return false;
    }
    return true;
  }

  function tilesEqual(a, b) {
    for (let i = 0; i < TILE_BYTES; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function makeLayer(kind, name) {
    const layer = {
      id: genId(),
      name,
      kind,
      visible: true,
      opacity: 1,
      blend: "normal",
      lock: false,
      alphaLock: false,
      clip: false,
      tiles: new Map()
    };
    if (kind === "group") layer.children = [];
    return layer;
  }

  function countLayers(list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      n++;
      if (list[i].kind === "group") n += countLayers(list[i].children);
    }
    return n;
  }

  function findLoc(doc, id) {
    function walk(list, parent) {
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        if (l.id === id) return { layer: l, parent, list, index: i };
        if (l.kind === "group") {
          const hit = walk(l.children, l);
          if (hit) return hit;
        }
      }
      return null;
    }
    return walk(doc.layers, null);
  }

  function find(doc, id) {
    const loc = findLoc(doc, id);
    return loc ? loc.layer : null;
  }

  function isDescendant(ancestor, targetId) {
    if (ancestor.id === targetId) return true;
    if (ancestor.kind !== "group") return false;
    for (let i = 0; i < ancestor.children.length; i++) {
      if (isDescendant(ancestor.children[i], targetId)) return true;
    }
    return false;
  }

  function collectPaintLayers(list, out) {
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      if (l.kind === "group") collectPaintLayers(l.children, out);
      else out.push(l);
    }
  }

  function collectVisibleKeys(list, out) {
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      if (!l.visible) continue;
      if (l.kind === "group") collectVisibleKeys(l.children, out);
      else {
        for (const k of l.tiles.keys()) out.add(k);
      }
    }
  }

  function collectLayerKeys(layer, out) {
    if (layer.kind === "group") {
      for (let i = 0; i < layer.children.length; i++) {
        collectLayerKeys(layer.children[i], out);
      }
    } else {
      for (const k of layer.tiles.keys()) out.add(k);
    }
  }

  function snapshotTree(doc) {
    function snap(list) {
      const arr = new Array(list.length);
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        arr[i] = l.kind === "group"
          ? { layer: l, children: snap(l.children) }
          : { layer: l, children: null };
      }
      return arr;
    }
    return { active: doc.active, nodes: snap(doc.layers) };
  }

  function restoreTree(doc, snap) {
    function rebuild(nodes) {
      const list = new Array(nodes.length);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.children) n.layer.children = rebuild(n.children);
        list[i] = n.layer;
      }
      return list;
    }
    doc.layers = rebuild(snap.nodes);
    doc.active = snap.active;
  }

  function firstLayerId(list) {
    if (!list.length) return null;
    return list[list.length - 1].id;
  }

  function cloneLayer(src, doc, isRoot) {
    const name = isRoot ? src.name + tr(doc, " 拷貝", " Copy") : src.name;
    const dst = makeLayer(src.kind, name);
    dst.visible = src.visible;
    dst.opacity = src.opacity;
    dst.blend = src.blend;
    dst.lock = src.lock;
    dst.alphaLock = src.alphaLock;
    dst.clip = src.clip;
    if (src.kind === "group") {
      for (let i = 0; i < src.children.length; i++) {
        dst.children.push(cloneLayer(src.children[i], doc, false));
      }
    } else {
      for (const [k, t] of src.tiles) {
        dst.tiles.set(k, new Uint8ClampedArray(t));
      }
    }
    return dst;
  }

  function create(w, h, bg, T) {
    const dw = Math.max(1, w | 0);
    const dh = Math.max(1, h | 0);
    const bgVal = bg ? [bg[0] & 255, bg[1] & 255, bg[2] & 255] : null;
    const doc = { w: dw, h: dh, bg: bgVal, layers: [], active: null, sel: null, v: 0 };
    if (typeof T === "function") docT.set(doc, T);
    docStructV.set(doc, 0);
    const base = makeLayer("paint", tr(doc, "圖層 1", "Layer 1"));
    doc.layers.push(base);
    doc.active = base.id;
    return doc;
  }

  function add(doc, name, above) {
    const before = snapshotTree(doc);
    const layerName = name != null && name !== ""
      ? String(name)
      : tr(doc, "圖層 ", "Layer ") + (countLayers(doc.layers) + 1);
    const layer = makeLayer("paint", layerName);
    let targetList = doc.layers;
    let targetIndex = doc.layers.length;
    const refId = above !== undefined ? above : doc.active;
    if (refId != null) {
      const loc = findLoc(doc, refId);
      if (loc) {
        targetList = loc.list;
        targetIndex = loc.index + 1;
      }
    }
    targetList.splice(targetIndex, 0, layer);
    doc.active = layer.id;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function group(doc, ids, name) {
    if (!ids || !ids.length) return null;
    const rawSet = new Set(ids);
    const chosen = [];
    // Collect top-most matching layers in bottom-to-top order to prevent cycles.
    function collect(list, parent) {
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        if (rawSet.has(l.id)) {
          chosen.push({ layer: l, parent, list, index: i });
        } else if (l.kind === "group") {
          collect(l.children, l);
        }
      }
    }
    collect(doc.layers, null);
    if (!chosen.length) return null;

    const before = snapshotTree(doc);
    const top = chosen[chosen.length - 1];
    const targetList = top.list;
    let insertIndex = top.index;
    const chosenSet = new Set(chosen.map((c) => c.layer));
    let removedBefore = 0;
    for (let i = 0; i < insertIndex; i++) {
      if (chosenSet.has(targetList[i])) removedBefore++;
    }

    for (let i = chosen.length - 1; i >= 0; i--) {
      const c = chosen[i];
      const idx = c.list.indexOf(c.layer);
      if (idx >= 0) c.list.splice(idx, 1);
    }

    const grpName = name != null && name !== ""
      ? String(name)
      : tr(doc, "群組", "Group");
    const grp = makeLayer("group", grpName);
    for (let i = 0; i < chosen.length; i++) grp.children.push(chosen[i].layer);
    const pos = clamp(insertIndex - removedBefore, 0, targetList.length);
    targetList.splice(pos, 0, grp);
    doc.active = grp.id;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function ungroup(doc, id) {
    const loc = findLoc(doc, id);
    if (!loc || loc.layer.kind !== "group") return null;
    const before = snapshotTree(doc);
    const children = loc.layer.children;
    loc.list.splice(loc.index, 1, ...children);
    if (doc.active === id) {
      doc.active = children.length
        ? children[children.length - 1].id
        : firstLayerId(doc.layers);
    }
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function move(doc, id, parentId, index) {
    const loc = findLoc(doc, id);
    if (!loc) return null;
    let targetList = doc.layers;
    if (parentId != null) {
      const parent = find(doc, parentId);
      if (!parent || parent.kind !== "group") return null;
      if (isDescendant(loc.layer, parentId)) return null;
      targetList = parent.children;
    }
    const before = snapshotTree(doc);
    loc.list.splice(loc.index, 1);
    const pos = clamp(index | 0, 0, targetList.length);
    targetList.splice(pos, 0, loc.layer);
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function duplicate(doc, id) {
    const loc = findLoc(doc, id);
    if (!loc) return null;
    const before = snapshotTree(doc);
    const copy = cloneLayer(loc.layer, doc, true);
    loc.list.splice(loc.index + 1, 0, copy);
    doc.active = copy.id;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function remove(doc, id) {
    const loc = findLoc(doc, id);
    if (!loc) return null;
    const before = snapshotTree(doc);
    loc.list.splice(loc.index, 1);
    if (doc.active === id || (loc.layer.kind === "group" && doc.active && isDescendant(loc.layer, doc.active))) {
      if (loc.list.length) {
        doc.active = loc.list[Math.min(loc.index, loc.list.length - 1)].id;
      } else if (loc.parent) {
        doc.active = loc.parent.id;
      } else {
        doc.active = firstLayerId(doc.layers);
      }
    }
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function set(doc, id, props) {
    const layer = find(doc, id);
    if (!layer || !props) return null;
    const before = {};
    const after = {};
    let changed = false;
    const apply = (k, val) => {
      if (layer[k] !== val) {
        before[k] = layer[k];
        after[k] = val;
        layer[k] = val;
        changed = true;
      }
    };
    if ("visible" in props) apply("visible", Boolean(props.visible));
    if ("opacity" in props) apply("opacity", clamp(Number(props.opacity) || 0, 0, 1));
    if ("blend" in props && BLEND_SET.has(props.blend)) apply("blend", props.blend);
    if ("lock" in props) apply("lock", Boolean(props.lock));
    if ("alphaLock" in props) apply("alphaLock", Boolean(props.alphaLock));
    if ("clip" in props) apply("clip", Boolean(props.clip));
    if ("name" in props) apply("name", String(props.name));
    if (!changed) return null;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "set", layer: id, before, after };
    changeDoc.set(ch, doc);
    return ch;
  }

  function clear(doc, id) {
    const layer = find(doc, id);
    if (!layer || layer.kind !== "paint") return null;
    if (doc.sel) {
      const sel = doc.sel;
      const sx0 = Math.max(0, sel.x);
      const sy0 = Math.max(0, sel.y);
      const sx1 = Math.min(doc.w, sel.x + sel.w);
      const sy1 = Math.min(doc.h, sel.y + sel.h);
      if (sx0 >= sx1 || sy0 >= sy1) {
        const empty = { layer: id, before: new Map(), after: new Map() };
        changeDoc.set(empty, doc);
        return empty;
      }
      const sess = edit(doc, id);
      const tx0 = sx0 >> 8;
      const tx1 = (sx1 - 1) >> 8;
      const ty0 = sy0 >> 8;
      const ty1 = (sy1 - 1) >> 8;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (!layer.tiles.has(tileKey(tx, ty))) continue;
          const tile = sess.tile(tx, ty);
          const bx = tx * TILE;
          const by = ty * TILE;
          const x0 = Math.max(sx0, bx);
          const x1 = Math.min(sx1, bx + TILE);
          const y0 = Math.max(sy0, by);
          const y1 = Math.min(sy1, by + TILE);
          for (let y = y0; y < y1; y++) {
            const sRow = (y - sel.y) * sel.w;
            const tRow = (y - by) * TILE;
            for (let x = x0; x < x1; x++) {
              const sa = sel.a[sRow + (x - sel.x)];
              if (sa === 0) continue;
              const p = (tRow + (x - bx)) * 4;
              if (sa === 255) {
                tile[p] = 0; tile[p + 1] = 0; tile[p + 2] = 0; tile[p + 3] = 0;
              } else {
                const na = Math.round(tile[p + 3] * (255 - sa) / 255);
                tile[p + 3] = na;
                if (na === 0) { tile[p] = 0; tile[p + 1] = 0; tile[p + 2] = 0; }
              }
            }
          }
        }
      }
      return sess.commit();
    }
    const before = new Map();
    const after = new Map();
    for (const [k, t] of layer.tiles) {
      before.set(k, t);
      after.set(k, null);
    }
    if (before.size > 0) {
      layer.tiles = new Map();
      doc.v++;
    }
    const ch = { layer: id, before, after };
    changeDoc.set(ch, doc);
    return ch;
  }

  // --- Scratch buffer pool for premultiplied Float32Array tiles ---
  const bufPool = [];
  function rentBuf() {
    return bufPool.length > 0 ? bufPool.pop() : new Float32Array(TILE_BYTES);
  }
  function releaseBuf(b) {
    if (bufPool.length < 24) bufPool.push(b);
  }

  // --- W3C Compositing & Blending Level 1 ---
  const hslTmp = new Float64Array(3);
  const rgbTmp = new Float64Array(3);

  function clipColor(r, g, b, out) {
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    const n = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const x = r > g ? (r > b ? r : b) : (g > b ? g : b);
    if (n < 0) {
      const k = l / (l - n);
      r = l + (r - l) * k;
      g = l + (g - l) * k;
      b = l + (b - l) * k;
    }
    if (x > 1) {
      const k = (1 - l) / (x - l);
      r = l + (r - l) * k;
      g = l + (g - l) * k;
      b = l + (b - l) * k;
    }
    out[0] = r; out[1] = g; out[2] = b;
  }

  function setLum(r, g, b, l, out) {
    const d = l - (0.3 * r + 0.59 * g + 0.11 * b);
    clipColor(r + d, g + d, b + d, out);
  }

  function setSat(r, g, b, s, out) {
    out[0] = r; out[1] = g; out[2] = b;
    let iMin = 0, iMid = 1, iMax = 2;
    if (out[iMin] > out[iMid]) { const t = iMin; iMin = iMid; iMid = t; }
    if (out[iMid] > out[iMax]) { const t = iMid; iMid = iMax; iMax = t; }
    if (out[iMin] > out[iMid]) { const t = iMin; iMin = iMid; iMid = t; }
    const cMin = out[iMin];
    const cMax = out[iMax];
    if (cMax > cMin) {
      out[iMid] = ((out[iMid] - cMin) * s) / (cMax - cMin);
      out[iMax] = s;
    } else {
      out[iMid] = 0;
      out[iMax] = 0;
    }
    out[iMin] = 0;
  }

  function blendSeparable(mode, cb, cs) {
    switch (mode) {
      case "multiply": return cb * cs;
      case "screen": return cb + cs - cb * cs;
      case "overlay": return cb <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs);
      case "darken": return cb < cs ? cb : cs;
      case "lighten": return cb > cs ? cb : cs;
      case "color-dodge":
        if (cb === 0) return 0;
        if (cs === 1) return 1;
        return Math.min(1, cb / (1 - cs));
      case "color-burn":
        if (cb === 1) return 1;
        if (cs === 0) return 0;
        return 1 - Math.min(1, (1 - cb) / cs);
      case "hard-light": return cs <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs);
      case "soft-light": {
        if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
        const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
        return cb + (2 * cs - 1) * (d - cb);
      }
      case "difference": return cb > cs ? cb - cs : cs - cb;
      case "exclusion": return cb + cs - 2 * cb * cs;
      case "add": return cb + cs > 1 ? 1 : cb + cs;
      default: return cs;
    }
  }

  function blendNonSeparable(mode, br, bg, bb, sr, sg, sb, out) {
    const lumB = 0.3 * br + 0.59 * bg + 0.11 * bb;
    switch (mode) {
      case "hue": {
        const satB = Math.max(br, bg, bb) - Math.min(br, bg, bb);
        setSat(sr, sg, sb, satB, hslTmp);
        setLum(hslTmp[0], hslTmp[1], hslTmp[2], lumB, out);
        return;
      }
      case "saturation": {
        const satS = Math.max(sr, sg, sb) - Math.min(sr, sg, sb);
        setSat(br, bg, bb, satS, hslTmp);
        setLum(hslTmp[0], hslTmp[1], hslTmp[2], lumB, out);
        return;
      }
      case "color":
        setLum(sr, sg, sb, lumB, out);
        return;
      case "luminosity": {
        const lumS = 0.3 * sr + 0.59 * sg + 0.11 * sb;
        setLum(br, bg, bb, lumS, out);
        return;
      }
    }
  }

  function isNonSeparable(mode) {
    return mode === "hue" || mode === "saturation" || mode === "color" || mode === "luminosity";
  }

  // Blend straight 8-bit tile onto premultiplied Float32Array (RGB in 0..255*a, A in 0..1).
  function blendTileU8(dst, src, op, blend, atop, dstEmpty) {
    if (op <= 0) return dstEmpty;
    const inv255 = 1 / 255;

    if (blend === "normal") {
      if (atop) {
        if (dstEmpty) return true;
        const op255 = op * inv255;
        for (let i = 0; i < TILE_BYTES; i += 4) {
          const da = dst[i + 3];
          if (da <= 0) continue;
          const sa8 = src[i + 3];
          if (sa8 === 0) continue;
          const sa = sa8 * op255;
          const inv = 1 - sa;
          const k = sa * da;
          dst[i] = src[i] * k + dst[i] * inv;
          dst[i + 1] = src[i + 1] * k + dst[i + 1] * inv;
          dst[i + 2] = src[i + 2] * k + dst[i + 2] * inv;
        }
        return false;
      }
      if (dstEmpty) {
        if (op === 1) {
          for (let i = 0; i < TILE_BYTES; i += 4) {
            const sa8 = src[i + 3];
            if (sa8 === 0) continue;
            if (sa8 === 255) {
              dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = 1;
            } else {
              const sa = sa8 * inv255;
              dst[i] = src[i] * sa; dst[i + 1] = src[i + 1] * sa; dst[i + 2] = src[i + 2] * sa; dst[i + 3] = sa;
            }
          }
        } else {
          const op255 = op * inv255;
          for (let i = 0; i < TILE_BYTES; i += 4) {
            const sa8 = src[i + 3];
            if (sa8 === 0) continue;
            const sa = sa8 * op255;
            dst[i] = src[i] * sa; dst[i + 1] = src[i + 1] * sa; dst[i + 2] = src[i + 2] * sa; dst[i + 3] = sa;
          }
        }
        return false;
      }
      if (op === 1) {
        for (let i = 0; i < TILE_BYTES; i += 4) {
          const sa8 = src[i + 3];
          if (sa8 === 0) continue;
          if (sa8 === 255) {
            dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = 1;
          } else {
            const sa = sa8 * inv255;
            const inv = 1 - sa;
            dst[i] = src[i] * sa + dst[i] * inv;
            dst[i + 1] = src[i + 1] * sa + dst[i + 1] * inv;
            dst[i + 2] = src[i + 2] * sa + dst[i + 2] * inv;
            dst[i + 3] = sa + dst[i + 3] * inv;
          }
        }
      } else {
        const op255 = op * inv255;
        for (let i = 0; i < TILE_BYTES; i += 4) {
          const sa8 = src[i + 3];
          if (sa8 === 0) continue;
          const sa = sa8 * op255;
          const inv = 1 - sa;
          dst[i] = src[i] * sa + dst[i] * inv;
          dst[i + 1] = src[i + 1] * sa + dst[i + 1] * inv;
          dst[i + 2] = src[i + 2] * sa + dst[i + 2] * inv;
          dst[i + 3] = sa + dst[i + 3] * inv;
        }
      }
      return false;
    }

    if (atop && dstEmpty) return true;
    const op255 = op * inv255;
    const nonSep = isNonSeparable(blend);

    for (let i = 0; i < TILE_BYTES; i += 4) {
      const sa8 = src[i + 3];
      if (sa8 === 0) continue;
      const da = dst[i + 3];
      const sa = sa8 * op255;
      if (da <= 0) {
        if (atop) continue;
        dst[i] = src[i] * sa;
        dst[i + 1] = src[i + 1] * sa;
        dst[i + 2] = src[i + 2] * sa;
        dst[i + 3] = sa;
        continue;
      }
      const invDa255 = 1 / (da * 255);
      const br = clamp(dst[i] * invDa255, 0, 1);
      const bg = clamp(dst[i + 1] * invDa255, 0, 1);
      const bb = clamp(dst[i + 2] * invDa255, 0, 1);
      const sr = src[i] * inv255;
      const sg = src[i + 1] * inv255;
      const sb = src[i + 2] * inv255;
      let rr, rg, rb;
      if (nonSep) {
        blendNonSeparable(blend, br, bg, bb, sr, sg, sb, rgbTmp);
        rr = rgbTmp[0]; rg = rgbTmp[1]; rb = rgbTmp[2];
      } else {
        rr = blendSeparable(blend, br, sr);
        rg = blendSeparable(blend, bg, sg);
        rb = blendSeparable(blend, bb, sb);
      }
      const invSa = 1 - sa;
      const sad255 = sa * da * 255;
      if (atop) {
        dst[i] = sad255 * rr + invSa * dst[i];
        dst[i + 1] = sad255 * rg + invSa * dst[i + 1];
        dst[i + 2] = sad255 * rb + invSa * dst[i + 2];
      } else {
        const sa1da = sa * (1 - da);
        dst[i] = sa1da * src[i] + sad255 * rr + invSa * dst[i];
        dst[i + 1] = sa1da * src[i + 1] + sad255 * rg + invSa * dst[i + 1];
        dst[i + 2] = sa1da * src[i + 2] + sad255 * rb + invSa * dst[i + 2];
        dst[i + 3] = sa + da * invSa;
      }
    }
    return false;
  }

  // Blend premultiplied Float32Array onto premultiplied Float32Array.
  function blendBufF32(dst, src, op, blend, atop, dstEmpty) {
    if (op <= 0) return dstEmpty;
    if (blend === "normal") {
      if (atop) {
        if (dstEmpty) return true;
        for (let i = 0; i < TILE_BYTES; i += 4) {
          const da = dst[i + 3];
          if (da <= 0) continue;
          const sa0 = src[i + 3];
          if (sa0 <= 0) continue;
          const sa = sa0 * op;
          const inv = 1 - sa;
          const k = op * da;
          dst[i] = src[i] * k + dst[i] * inv;
          dst[i + 1] = src[i + 1] * k + dst[i + 1] * inv;
          dst[i + 2] = src[i + 2] * k + dst[i + 2] * inv;
        }
        return false;
      }
      if (dstEmpty) {
        if (op === 1) {
          dst.set(src);
        } else {
          for (let i = 0; i < TILE_BYTES; i += 4) {
            const sa0 = src[i + 3];
            if (sa0 <= 0) continue;
            dst[i] = src[i] * op;
            dst[i + 1] = src[i + 1] * op;
            dst[i + 2] = src[i + 2] * op;
            dst[i + 3] = sa0 * op;
          }
        }
        return false;
      }
      for (let i = 0; i < TILE_BYTES; i += 4) {
        const sa0 = src[i + 3];
        if (sa0 <= 0) continue;
        const sa = sa0 * op;
        const inv = 1 - sa;
        dst[i] = src[i] * op + dst[i] * inv;
        dst[i + 1] = src[i + 1] * op + dst[i + 1] * inv;
        dst[i + 2] = src[i + 2] * op + dst[i + 2] * inv;
        dst[i + 3] = sa + dst[i + 3] * inv;
      }
      return false;
    }

    if (atop && dstEmpty) return true;
    const nonSep = isNonSeparable(blend);

    for (let i = 0; i < TILE_BYTES; i += 4) {
      const sa0 = src[i + 3];
      if (sa0 <= 0) continue;
      const da = dst[i + 3];
      const sa = sa0 * op;
      if (da <= 0) {
        if (atop) continue;
        dst[i] = src[i] * op;
        dst[i + 1] = src[i + 1] * op;
        dst[i + 2] = src[i + 2] * op;
        dst[i + 3] = sa;
        continue;
      }
      const invDa255 = 1 / (da * 255);
      const invSa255 = 1 / (sa0 * 255);
      const br = clamp(dst[i] * invDa255, 0, 1);
      const bg = clamp(dst[i + 1] * invDa255, 0, 1);
      const bb = clamp(dst[i + 2] * invDa255, 0, 1);
      const sr = clamp(src[i] * invSa255, 0, 1);
      const sg = clamp(src[i + 1] * invSa255, 0, 1);
      const sb = clamp(src[i + 2] * invSa255, 0, 1);
      let rr, rg, rb;
      if (nonSep) {
        blendNonSeparable(blend, br, bg, bb, sr, sg, sb, rgbTmp);
        rr = rgbTmp[0]; rg = rgbTmp[1]; rb = rgbTmp[2];
      } else {
        rr = blendSeparable(blend, br, sr);
        rg = blendSeparable(blend, bg, sg);
        rb = blendSeparable(blend, bb, sb);
      }
      const invSa = 1 - sa;
      const sad255 = sa * da * 255;
      if (atop) {
        dst[i] = sad255 * rr + invSa * dst[i];
        dst[i + 1] = sad255 * rg + invSa * dst[i + 1];
        dst[i + 2] = sad255 * rb + invSa * dst[i + 2];
      } else {
        const k1 = op * (1 - da);
        dst[i] = k1 * src[i] + sad255 * rr + invSa * dst[i];
        dst[i + 1] = k1 * src[i + 1] + sad255 * rg + invSa * dst[i + 1];
        dst[i + 2] = k1 * src[i + 2] + sad255 * rb + invSa * dst[i + 2];
        dst[i + 3] = sa + da * invSa;
      }
    }
    return false;
  }

  function compositeLayerInto(dst, layer, key, atop, dstEmpty) {
    if (!layer.visible || layer.opacity <= 0) return dstEmpty;
    if (layer.kind === "paint") {
      const tile = layer.tiles.get(key);
      if (!tile) return dstEmpty;
      return blendTileU8(dst, tile, layer.opacity, layer.blend, atop, dstEmpty);
    }
    // Groups always composite in isolation before blending into parent.
    const gbuf = rentBuf();
    gbuf.fill(0);
    const empty = compositeRange(gbuf, layer.children, 0, layer.children.length, key, true);
    let res = dstEmpty;
    if (!empty) {
      res = blendBufF32(dst, gbuf, layer.opacity, layer.blend, atop, dstEmpty);
    }
    releaseBuf(gbuf);
    return res;
  }

  // Composite list[start..end) onto premultiplied dst; returns whether dst is still empty.
  function compositeRange(dst, list, start, end, key, dstEmpty) {
    let i = start;
    while (i < end) {
      const layer = list[i];
      // Check for a clipping chain anchored on this non-clip layer.
      let j = i + 1;
      if (!layer.clip) {
        while (j < end && list[j].clip) j++;
      }
      if (j > i + 1) {
        if (!layer.visible || layer.opacity <= 0) {
          i = j;
          continue;
        }
        if (layer.kind === "paint" && !layer.tiles.has(key)) {
          i = j;
          continue;
        }
        // Only allocate a clip buffer if at least one clipped child is visible.
        let anyClipVisible = false;
        for (let c = i + 1; c < j; c++) {
          if (list[c].visible && list[c].opacity > 0) {
            anyClipVisible = true;
            break;
          }
        }
        if (!anyClipVisible) {
          dstEmpty = compositeLayerInto(dst, layer, key, false, dstEmpty);
          i = j;
          continue;
        }
        const cbuf = rentBuf();
        cbuf.fill(0);
        let cEmpty = true;
        if (layer.kind === "paint") {
          const tile = layer.tiles.get(key);
          cEmpty = blendTileU8(cbuf, tile, layer.opacity, "normal", false, true);
        } else {
          const gbuf = rentBuf();
          gbuf.fill(0);
          const gEmpty = compositeRange(gbuf, layer.children, 0, layer.children.length, key, true);
          if (!gEmpty) {
            cEmpty = blendBufF32(cbuf, gbuf, layer.opacity, "normal", false, true);
          }
          releaseBuf(gbuf);
        }
        if (!cEmpty) {
          for (let c = i + 1; c < j; c++) {
            compositeLayerInto(cbuf, list[c], key, true, false);
          }
          dstEmpty = blendBufF32(dst, cbuf, 1, layer.blend, false, dstEmpty);
        }
        releaseBuf(cbuf);
        i = j;
        continue;
      }

      dstEmpty = compositeLayerInto(dst, layer, key, false, dstEmpty);
      i++;
    }
    return dstEmpty;
  }

  function unpremulToU8(dst, out) {
    for (let i = 0; i < TILE_BYTES; i += 4) {
      const a = dst[i + 3];
      if (a <= 0) {
        out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; out[i + 3] = 0;
      } else if (a >= 1) {
        out[i] = Math.round(dst[i]);
        out[i + 1] = Math.round(dst[i + 1]);
        out[i + 2] = Math.round(dst[i + 2]);
        out[i + 3] = 255;
      } else {
        const invA = 1 / a;
        out[i] = Math.round(dst[i] * invA);
        out[i + 1] = Math.round(dst[i + 1] * invA);
        out[i + 2] = Math.round(dst[i + 2] * invA);
        out[i + 3] = Math.round(a * 255);
      }
    }
  }

  function fillBgF32(dst, bg) {
    const r = bg[0], g = bg[1], b = bg[2];
    for (let i = 0; i < TILE_BYTES; i += 4) {
      dst[i] = r; dst[i + 1] = g; dst[i + 2] = b; dst[i + 3] = 1;
    }
  }

  function fillBgU8(out, bg) {
    const r = bg[0], g = bg[1], b = bg[2];
    for (let i = 0; i < TILE_BYTES; i += 4) {
      out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = 255;
    }
  }

  function layerHasContent(layer, key) {
    if (!layer.visible || layer.opacity <= 0) return false;
    if (layer.kind === "paint") return layer.tiles.has(key);
    for (let i = 0; i < layer.children.length; i++) {
      if (layerHasContent(layer.children[i], key)) return true;
    }
    return false;
  }

  function composite(doc, tx, ty, out) {
    if (!out) out = new Uint8ClampedArray(TILE_BYTES);
    const key = tileKey(tx, ty);
    const list = doc.layers;
    const n = list.length;

    // Skip layers occluded by an opaque unclipped normal paint layer above them.
    let startIdx = 0;
    let opaqueFastIdx = -1;
    for (let i = n - 1; i >= 0; i--) {
      const l = list[i];
      if (!l.visible || l.opacity < 1 || l.blend !== "normal" || l.clip || l.kind !== "paint") continue;
      const t = l.tiles.get(key);
      if (t && isTileOpaque(t)) {
        opaqueFastIdx = i;
        startIdx = i;
        break;
      }
    }

    // Fast path: opaque normal paint layer with nothing visible above it.
    if (opaqueFastIdx >= 0) {
      let anythingAbove = false;
      for (let i = opaqueFastIdx + 1; i < n; i++) {
        if (layerHasContent(list[i], key)) { anythingAbove = true; break; }
      }
      if (!anythingAbove) {
        out.set(list[opaqueFastIdx].tiles.get(key));
        return out;
      }
    }

    // Fast path: check if zero or one paint layer contributes when bg is null.
    if (opaqueFastIdx < 0) {
      let activeCount = 0;
      let singleLayer = null;
      for (let i = 0; i < n; i++) {
        if (layerHasContent(list[i], key)) {
          activeCount++;
          singleLayer = list[i];
          if (activeCount > 1) break;
        }
      }
      if (activeCount === 0) {
        if (doc.bg) fillBgU8(out, doc.bg);
        else out.fill(0);
        return out;
      }
      if (activeCount === 1 && !doc.bg && singleLayer.kind === "paint" && singleLayer.opacity === 1) {
        out.set(singleLayer.tiles.get(key));
        return out;
      }
    }

    const dst = rentBuf();
    let dstEmpty;
    if (opaqueFastIdx >= 0) {
      // Base opaque layer overwrites everything below it.
      dst.fill(0);
      dstEmpty = true;
    } else if (doc.bg) {
      fillBgF32(dst, doc.bg);
      dstEmpty = false;
    } else {
      dst.fill(0);
      dstEmpty = true;
    }

    compositeRange(dst, list, startIdx, n, key, dstEmpty);
    unpremulToU8(dst, out);
    releaseBuf(dst);
    return out;
  }

  // --- Single-pixel compositor matching composite() exactly ---
  function blendPixelOne(dst, sr, sg, sb, sa0, op, blend, atop, srcPremul) {
    if (sa0 <= 0 || op <= 0) return;
    const da = dst[3];
    const sa = sa0 * op;
    if (atop && da <= 0) return;

    if (blend === "normal") {
      if (atop) {
        const inv = 1 - sa;
        const k = (srcPremul ? op : sa) * da;
        dst[0] = sr * k + dst[0] * inv;
        dst[1] = sg * k + dst[1] * inv;
        dst[2] = sb * k + dst[2] * inv;
      } else {
        const inv = 1 - sa;
        const k = srcPremul ? op : sa;
        dst[0] = sr * k + dst[0] * inv;
        dst[1] = sg * k + dst[1] * inv;
        dst[2] = sb * k + dst[2] * inv;
        dst[3] = sa + da * inv;
      }
      return;
    }

    if (da <= 0) {
      const k = srcPremul ? op : sa;
      dst[0] = sr * k;
      dst[1] = sg * k;
      dst[2] = sb * k;
      dst[3] = sa;
      return;
    }

    const invDa255 = 1 / (da * 255);
    const br = clamp(dst[0] * invDa255, 0, 1);
    const bg = clamp(dst[1] * invDa255, 0, 1);
    const bb = clamp(dst[2] * invDa255, 0, 1);
    const invSrc = srcPremul ? 1 / (sa0 * 255) : 1 / 255;
    const srf = clamp(sr * invSrc, 0, 1);
    const sgf = clamp(sg * invSrc, 0, 1);
    const sbf = clamp(sb * invSrc, 0, 1);

    let rr, rg, rb;
    if (isNonSeparable(blend)) {
      blendNonSeparable(blend, br, bg, bb, srf, sgf, sbf, rgbTmp);
      rr = rgbTmp[0]; rg = rgbTmp[1]; rb = rgbTmp[2];
    } else {
      rr = blendSeparable(blend, br, srf);
      rg = blendSeparable(blend, bg, sgf);
      rb = blendSeparable(blend, bb, sbf);
    }
    const invSa = 1 - sa;
    const sad255 = sa * da * 255;
    if (atop) {
      dst[0] = sad255 * rr + invSa * dst[0];
      dst[1] = sad255 * rg + invSa * dst[1];
      dst[2] = sad255 * rb + invSa * dst[2];
    } else {
      const k1 = (srcPremul ? op : sa) * (1 - da);
      dst[0] = k1 * sr + sad255 * rr + invSa * dst[0];
      dst[1] = k1 * sg + sad255 * rg + invSa * dst[1];
      dst[2] = k1 * sb + sad255 * rb + invSa * dst[2];
      dst[3] = sa + da * invSa;
    }
  }

  function evalLayerPixel(dst, layer, key, off, atop) {
    if (!layer.visible || layer.opacity <= 0) return;
    if (layer.kind === "paint") {
      const tile = layer.tiles.get(key);
      if (!tile) return;
      const sa8 = tile[off + 3];
      if (sa8 === 0) return;
      blendPixelOne(dst, tile[off], tile[off + 1], tile[off + 2], sa8 / 255, layer.opacity, layer.blend, atop, false);
      return;
    }
    const g = [0, 0, 0, 0];
    evalStackPixel(g, layer.children, key, off);
    if (g[3] > 0) {
      blendPixelOne(dst, g[0], g[1], g[2], g[3], layer.opacity, layer.blend, atop, true);
    }
  }

  function evalStackPixel(dst, list, key, off) {
    let i = 0;
    const n = list.length;
    while (i < n) {
      const layer = list[i];
      let j = i + 1;
      if (!layer.clip) {
        while (j < n && list[j].clip) j++;
      }
      if (j > i + 1) {
        if (!layer.visible || layer.opacity <= 0) { i = j; continue; }
        const c = [0, 0, 0, 0];
        if (layer.kind === "paint") {
          const tile = layer.tiles.get(key);
          if (tile && tile[off + 3] > 0) {
            blendPixelOne(c, tile[off], tile[off + 1], tile[off + 2], tile[off + 3] / 255, layer.opacity, "normal", false, false);
          }
        } else {
          const g = [0, 0, 0, 0];
          evalStackPixel(g, layer.children, key, off);
          if (g[3] > 0) blendPixelOne(c, g[0], g[1], g[2], g[3], layer.opacity, "normal", false, true);
        }
        if (c[3] > 0) {
          for (let k = i + 1; k < j; k++) evalLayerPixel(c, list[k], key, off, true);
          blendPixelOne(dst, c[0], c[1], c[2], c[3], 1, layer.blend, false, true);
        }
        i = j;
        continue;
      }
      evalLayerPixel(dst, layer, key, off, false);
      i++;
    }
  }

  function pixel(doc, x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const out = new Uint8ClampedArray(4);
    if (ix < 0 || iy < 0 || ix >= doc.w || iy >= doc.h) return out;
    const tx = ix >> 8;
    const ty = iy >> 8;
    const key = tileKey(tx, ty);
    const off = ((iy & 255) * TILE + (ix & 255)) * 4;
    const dst = doc.bg ? [doc.bg[0], doc.bg[1], doc.bg[2], 1] : [0, 0, 0, 0];
    evalStackPixel(dst, doc.layers, key, off);
    const a = dst[3];
    if (a <= 0) return out;
    if (a >= 1) {
      out[0] = Math.round(dst[0]);
      out[1] = Math.round(dst[1]);
      out[2] = Math.round(dst[2]);
      out[3] = 255;
    } else {
      const invA = 1 / a;
      out[0] = Math.round(dst[0] * invA);
      out[1] = Math.round(dst[1] * invA);
      out[2] = Math.round(dst[2] * invA);
      out[3] = Math.round(a * 255);
    }
    return out;
  }

  // --- Merge & Flatten (depend on compositeRange) ---
  function mergeDown(doc, id) {
    const loc = findLoc(doc, id);
    if (!loc || loc.index === 0) return null;
    const upper = loc.layer;
    const lower = loc.list[loc.index - 1];

    const keys = new Set();
    collectLayerKeys(lower, keys);
    if (upper.visible && upper.opacity > 0) collectLayerKeys(upper, keys);

    // Clip upper to lower only when upper clips and lower is its non-clip base.
    const upperClipped = upper.clip && !lower.clip;
    const lowerAsNormal = {
      id: lower.id,
      name: lower.name,
      kind: lower.kind,
      visible: true,
      opacity: lower.opacity,
      blend: "normal",
      lock: false,
      alphaLock: false,
      clip: false,
      tiles: lower.tiles,
      children: lower.children
    };
    const upperCopy = {
      id: upper.id,
      name: upper.name,
      kind: upper.kind,
      visible: upper.visible,
      opacity: upper.opacity,
      blend: upper.blend,
      lock: false,
      alphaLock: false,
      clip: upperClipped,
      tiles: upper.tiles,
      children: upper.children
    };
    const pair = [lowerAsNormal, upperCopy];
    const mergedTiles = new Map();
    const dst = rentBuf();
    for (const k of keys) {
      dst.fill(0);
      const empty = compositeRange(dst, pair, 0, 2, k, true);
      if (!empty) {
        const out = new Uint8ClampedArray(TILE_BYTES);
        unpremulToU8(dst, out);
        if (!isTileEmpty(out)) mergedTiles.set(k, out);
      }
    }
    releaseBuf(dst);

    const prevActive = doc.active;
    const beforeLower = {
      kind: lower.kind,
      opacity: lower.opacity,
      tiles: lower.tiles,
      children: lower.children
    };
    const parentId = loc.parent ? loc.parent.id : null;
    const upperIndex = loc.index;

    lower.kind = "paint";
    lower.opacity = 1;
    lower.tiles = mergedTiles;
    delete lower.children;
    loc.list.splice(upperIndex, 1);
    doc.active = lower.id;
    doc.v++;
    bumpStruct(doc);

    const ch = {
      kind: "mergeDown",
      lower,
      beforeLower,
      afterTiles: mergedTiles,
      parentId,
      upperIndex,
      upper,
      prevActive
    };
    changeDoc.set(ch, doc);
    return ch;
  }

  function flatten(doc) {
    const before = snapshotTree(doc);
    const keys = new Set();
    collectVisibleKeys(doc.layers, keys);

    const flat = makeLayer("paint", tr(doc, "合併圖層", "Flattened"));
    const dst = rentBuf();
    for (const k of keys) {
      dst.fill(0);
      const empty = compositeRange(dst, doc.layers, 0, doc.layers.length, k, true);
      if (!empty) {
        const out = new Uint8ClampedArray(TILE_BYTES);
        unpremulToU8(dst, out);
        if (!isTileEmpty(out)) flat.tiles.set(k, out);
      }
    }
    releaseBuf(dst);

    doc.layers = [flat];
    doc.active = flat.id;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "tree", before, after: snapshotTree(doc) };
    changeDoc.set(ch, doc);
    return ch;
  }

  // --- Pixels: getTile, edit, bounds ---
  function getTile(layer, tx, ty, make) {
    const key = tileKey(tx, ty);
    let t = layer.tiles.get(key);
    if (!t && make) {
      t = new Uint8ClampedArray(TILE_BYTES);
      layer.tiles.set(key, t);
    }
    return t || null;
  }

  function edit(doc, layerId) {
    const layer = find(doc, layerId);
    if (!layer || layer.kind !== "paint") {
      throw new Error("Invalid paint layer: " + layerId);
    }
    const before = new Map();
    const touched = new Map();
    let closed = false;

    return {
      tile(tx, ty) {
        if (closed) throw new Error("Edit session already closed");
        const key = tileKey(tx, ty);
        const existing = touched.get(key);
        if (existing) return existing;
        const orig = layer.tiles.get(key) || null;
        before.set(key, orig);
        const copy = orig ? new Uint8ClampedArray(orig) : new Uint8ClampedArray(TILE_BYTES);
        layer.tiles.set(key, copy);
        touched.set(key, copy);
        return copy;
      },
      commit() {
        if (closed) return { layer: layer.id, before: new Map(), after: new Map() };
        closed = true;
        const cBefore = new Map();
        const cAfter = new Map();
        for (const [key, copy] of touched) {
          const orig = before.get(key);
          let finalTile = isTileEmpty(copy) ? null : copy;
          if (!finalTile) layer.tiles.delete(key);
          if (orig === null && finalTile === null) continue;
          if (orig && finalTile && tilesEqual(orig, finalTile)) {
            layer.tiles.set(key, orig);
            continue;
          }
          cBefore.set(key, orig);
          cAfter.set(key, finalTile);
        }
        if (cBefore.size > 0) doc.v++;
        const ch = { layer: layer.id, before: cBefore, after: cAfter };
        changeDoc.set(ch, doc);
        return ch;
      },
      cancel() {
        if (closed) return;
        closed = true;
        for (const [key, orig] of before) {
          if (orig) layer.tiles.set(key, orig);
          else layer.tiles.delete(key);
        }
        before.clear();
        touched.clear();
      }
    };
  }

  function bounds(layer) {
    let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
    function scan(l) {
      if (l.kind === "group") {
        for (let i = 0; i < l.children.length; i++) scan(l.children[i]);
        return;
      }
      for (const [key, tile] of l.tiles) {
        const bx = keyTx(key) * TILE;
        const by = keyTy(key) * TILE;
        // Skip interior tiles that cannot expand the known bounding box.
        if (bx >= minX && bx + 255 <= maxX && by >= minY && by + 255 <= maxY) continue;
        for (let y = 0; y < TILE; y++) {
          const row = y * TILE * 4;
          for (let x = 0; x < TILE; x++) {
            if (tile[row + x * 4 + 3] !== 0) {
              const gx = bx + x;
              const gy = by + y;
              if (gx < minX) minX = gx;
              if (gx > maxX) maxX = gx;
              if (gy < minY) minY = gy;
              if (gy > maxY) maxY = gy;
            }
          }
        }
      }
    }
    scan(layer);
    if (maxX < minX) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  // --- History / Undo ---
  function collectSnapTiles(nodes, out) {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.children) {
        collectSnapTiles(n.children, out);
      } else if (n.layer.tiles) {
        for (const t of n.layer.tiles.values()) out.add(t);
      }
    }
  }

  function collectLayerTiles(layer, out) {
    if (layer.kind === "group") {
      for (let i = 0; i < layer.children.length; i++) collectLayerTiles(layer.children[i], out);
    } else if (layer.tiles) {
      for (const t of layer.tiles.values()) out.add(t);
    }
  }

  function collectDocTiles(doc, out) {
    for (let i = 0; i < doc.layers.length; i++) collectLayerTiles(doc.layers[i], out);
    if (doc.sel && doc.sel.a) out.add(doc.sel.a);
  }

  function extractEntryBuffers(ch) {
    const bufs = new Set();
    if (!ch) return bufs;
    if (!ch.kind && ch.before instanceof Map && ch.after instanceof Map) {
      for (const t of ch.before.values()) if (t) bufs.add(t);
      for (const t of ch.after.values()) if (t) bufs.add(t);
    } else if (ch.kind === "tree") {
      collectSnapTiles(ch.before.nodes, bufs);
      collectSnapTiles(ch.after.nodes, bufs);
    } else if (ch.kind === "mergeDown") {
      if (ch.beforeLower.tiles) {
        for (const t of ch.beforeLower.tiles.values()) bufs.add(t);
      }
      if (ch.beforeLower.children) {
        for (let i = 0; i < ch.beforeLower.children.length; i++) {
          collectLayerTiles(ch.beforeLower.children[i], bufs);
        }
      }
      for (const t of ch.afterTiles.values()) bufs.add(t);
      collectLayerTiles(ch.upper, bufs);
    } else if (ch.kind === "doc") {
      for (const map of ch.before.tiles.values()) {
        for (const t of map.values()) bufs.add(t);
      }
      for (const map of ch.after.tiles.values()) {
        for (const t of map.values()) bufs.add(t);
      }
      if (ch.before.sel && ch.before.sel.a) bufs.add(ch.before.sel.a);
      if (ch.after.sel && ch.after.sel.a) bufs.add(ch.after.sel.a);
    }
    return bufs;
  }

  function isNoopChange(ch) {
    if (!ch) return true;
    if (!ch.kind && ch.before instanceof Map && ch.after instanceof Map) {
      return ch.before.size === 0 && ch.after.size === 0;
    }
    return false;
  }

  function applyChange(doc, ch, dir) {
    if (!ch.kind && ch.before instanceof Map && ch.after instanceof Map) {
      const layer = find(doc, ch.layer);
      if (layer && layer.kind === "paint") {
        const src = dir < 0 ? ch.before : ch.after;
        for (const [k, t] of src) {
          if (t) layer.tiles.set(k, t);
          else layer.tiles.delete(k);
        }
      }
      doc.v++;
      return;
    }
    if (ch.kind === "set") {
      const layer = find(doc, ch.layer);
      if (layer) {
        const props = dir < 0 ? ch.before : ch.after;
        for (const k in props) layer[k] = props[k];
      }
      doc.v++;
      bumpStruct(doc);
      return;
    }
    if (ch.kind === "tree") {
      restoreTree(doc, dir < 0 ? ch.before : ch.after);
      doc.v++;
      bumpStruct(doc);
      return;
    }
    if (ch.kind === "mergeDown") {
      const list = ch.parentId == null ? doc.layers : find(doc, ch.parentId).children;
      if (dir < 0) {
        ch.lower.kind = ch.beforeLower.kind;
        ch.lower.opacity = ch.beforeLower.opacity;
        ch.lower.tiles = ch.beforeLower.tiles;
        if (ch.beforeLower.children) ch.lower.children = ch.beforeLower.children;
        else delete ch.lower.children;
        list.splice(ch.upperIndex, 0, ch.upper);
        doc.active = ch.prevActive;
      } else {
        ch.lower.kind = "paint";
        ch.lower.opacity = 1;
        ch.lower.tiles = ch.afterTiles;
        delete ch.lower.children;
        list.splice(ch.upperIndex, 1);
        doc.active = ch.lower.id;
      }
      doc.v++;
      bumpStruct(doc);
      return;
    }
    if (ch.kind === "doc") {
      const state = dir < 0 ? ch.before : ch.after;
      doc.w = state.w;
      doc.h = state.h;
      doc.sel = state.sel;
      for (const [layer, map] of state.tiles) {
        layer.tiles = map;
      }
      doc.v++;
      bumpStruct(doc);
    }
  }

  function history(limitBytes = 300e6) {
    const undoStack = [];
    const redoStack = [];
    const refCounts = new Map();
    const entryCache = new WeakMap();
    const syntheticLive = new Map();
    let trackedDoc = null;
    let cachedBytes = 0;

    function getBufs(ch) {
      let b = entryCache.get(ch);
      if (!b) {
        b = extractEntryBuffers(ch);
        entryCache.set(ch, b);
      }
      return b;
    }

    function addRefs(ch) {
      for (const b of getBufs(ch)) {
        refCounts.set(b, (refCounts.get(b) || 0) + 1);
      }
    }

    function delRefs(ch) {
      for (const b of getBufs(ch)) {
        const c = (refCounts.get(b) || 0) - 1;
        if (c <= 0) refCounts.delete(b);
        else refCounts.set(b, c);
      }
    }

    function updateSynthetic(ch, dir) {
      if (!ch.kind && ch.before instanceof Map && ch.after instanceof Map) {
        const src = dir < 0 ? ch.before : ch.after;
        for (const [k, t] of src) {
          const slot = ch.layer + ":" + k;
          if (t) syntheticLive.set(slot, t);
          else syntheticLive.delete(slot);
        }
      }
    }

    function recomputeBytes() {
      const live = new Set();
      if (trackedDoc) {
        collectDocTiles(trackedDoc, live);
      } else {
        for (const t of syntheticLive.values()) live.add(t);
      }
      let total = 0;
      for (const b of refCounts.keys()) {
        if (!live.has(b)) total += b.byteLength;
      }
      cachedBytes = total;
    }

    return {
      push(change) {
        if (isNoopChange(change)) return;
        const d = changeDoc.get(change);
        if (d) trackedDoc = d;
        while (redoStack.length > 0) delRefs(redoStack.pop());
        undoStack.push(change);
        addRefs(change);
        updateSynthetic(change, 1);
        recomputeBytes();
        while (undoStack.length > 0 && cachedBytes > limitBytes) {
          delRefs(undoStack.shift());
          recomputeBytes();
        }
      },
      undo(doc) {
        if (!undoStack.length) return null;
        trackedDoc = doc;
        const ch = undoStack.pop();
        applyChange(doc, ch, -1);
        updateSynthetic(ch, -1);
        redoStack.push(ch);
        recomputeBytes();
        return ch;
      },
      redo(doc) {
        if (!redoStack.length) return null;
        trackedDoc = doc;
        const ch = redoStack.pop();
        applyChange(doc, ch, 1);
        updateSynthetic(ch, 1);
        undoStack.push(ch);
        recomputeBytes();
        return ch;
      },
      get canUndo() { return undoStack.length > 0; },
      get canRedo() { return redoStack.length > 0; },
      get bytes() { return cachedBytes; }
    };
  }

  // --- View Cache (below + active + above split) ---
  function view(doc) {
    const finalCache = new Map();
    const belowCache = new Map();
    const aboveCache = new Map();
    let splitLayerId = null;
    let splitIdx = -1;
    let splitOk = false;
    let seenStructV = getStructV(doc);

    function evaluateSplit(layerId) {
      splitLayerId = layerId;
      splitIdx = -1;
      splitOk = false;
      if (!layerId) return;
      const list = doc.layers;
      const n = list.length;
      let idx = -1;
      for (let i = 0; i < n; i++) {
        if (list[i].id === layerId) { idx = i; break; }
      }
      if (idx < 0) return;
      const active = list[idx];
      if (active.kind !== "paint" || active.clip) return;
      // Clip on active or any non-normal blend above breaks split associativity.
      if (idx + 1 < n && list[idx + 1].clip) return;
      for (let i = idx + 1; i < n; i++) {
        const l = list[i];
        if (!l.visible || l.opacity <= 0) continue;
        if (!l.clip && l.blend !== "normal") return;
      }
      splitIdx = idx;
      splitOk = true;
    }

    function clearSplitCaches() {
      belowCache.clear();
      aboveCache.clear();
    }

    function checkStruct() {
      const sv = getStructV(doc);
      if (sv !== seenStructV) {
        seenStructV = sv;
        finalCache.clear();
        clearSplitCaches();
        splitLayerId = null;
        splitIdx = -1;
        splitOk = false;
      }
    }

    return {
      tile(tx, ty) {
        checkStruct();
        const key = tileKey(tx, ty);
        const hit = finalCache.get(key);
        if (hit) return hit;

        if (splitLayerId === null && doc.active) {
          evaluateSplit(doc.active);
        }

        if (!splitOk) {
          const out = composite(doc, tx, ty);
          finalCache.set(key, out);
          return out;
        }

        const list = doc.layers;
        let below = belowCache.get(key);
        if (below === undefined) {
          below = new Float32Array(TILE_BYTES);
          let empty;
          if (doc.bg) {
            fillBgF32(below, doc.bg);
            empty = false;
          } else {
            empty = true;
          }
          compositeRange(below, list, 0, splitIdx, key, empty);
          belowCache.set(key, below);
        }

        let above = aboveCache.get(key);
        if (above === undefined) {
          const abuf = rentBuf();
          abuf.fill(0);
          const empty = compositeRange(abuf, list, splitIdx + 1, list.length, key, true);
          if (empty) {
            releaseBuf(abuf);
            above = null;
          } else {
            above = new Float32Array(abuf);
            releaseBuf(abuf);
          }
          aboveCache.set(key, above);
        }

        const dst = rentBuf();
        dst.set(below);
        const active = list[splitIdx];
        if (active.visible && active.opacity > 0) {
          const atile = active.tiles.get(key);
          if (atile) {
            blendTileU8(dst, atile, active.opacity, active.blend, false, false);
          }
        }
        if (above) {
          blendBufF32(dst, above, 1, "normal", false, false);
        }
        const out = new Uint8ClampedArray(TILE_BYTES);
        unpremulToU8(dst, out);
        releaseBuf(dst);
        finalCache.set(key, out);
        return out;
      },
      dirty(layerId, keys) {
        checkStruct();
        if (!layerId) {
          finalCache.clear();
          clearSplitCaches();
          splitLayerId = null;
          splitOk = false;
          return;
        }
        if (layerId !== splitLayerId) {
          clearSplitCaches();
          evaluateSplit(layerId);
        }
        if (keys == null) {
          finalCache.clear();
        } else if (typeof keys === "number") {
          finalCache.delete(keys);
        } else {
          for (const k of keys) finalCache.delete(k);
        }
      },
      all() {
        seenStructV = getStructV(doc);
        finalCache.clear();
        clearSplitCaches();
        splitLayerId = null;
        splitIdx = -1;
        splitOk = false;
      }
    };
  }

  // --- ImageData conversion ---
  function makeImageData(data, w, h) {
    if (typeof ImageData !== "undefined" && w > 0 && h > 0) {
      return new ImageData(data, w, h);
    }
    return { width: w, height: h, data };
  }

  function toImageData(doc, x, y, w, h) {
    if (x === undefined) { x = 0; y = 0; w = doc.w; h = doc.h; }
    const rx = x | 0;
    const ry = y | 0;
    const rw = Math.max(0, w | 0);
    const rh = Math.max(0, h | 0);
    const data = new Uint8ClampedArray(rw * rh * 4);
    const cx0 = Math.max(0, rx);
    const cy0 = Math.max(0, ry);
    const cx1 = Math.min(doc.w, rx + rw);
    const cy1 = Math.min(doc.h, ry + rh);
    if (cx0 >= cx1 || cy0 >= cy1) return makeImageData(data, rw, rh);

    const tileBuf = new Uint8ClampedArray(TILE_BYTES);
    const tx0 = cx0 >> 8;
    const tx1 = (cx1 - 1) >> 8;
    const ty0 = cy0 >> 8;
    const ty1 = (cy1 - 1) >> 8;

    for (let ty = ty0; ty <= ty1; ty++) {
      const by = ty * TILE;
      const y0 = Math.max(cy0, by);
      const y1 = Math.min(cy1, by + TILE);
      for (let tx = tx0; tx <= tx1; tx++) {
        composite(doc, tx, ty, tileBuf);
        const bx = tx * TILE;
        const x0 = Math.max(cx0, bx);
        const x1 = Math.min(cx1, bx + TILE);
        const spanBytes = (x1 - x0) * 4;
        for (let py = y0; py < y1; py++) {
          const srcOff = ((py - by) * TILE + (x0 - bx)) * 4;
          const dstOff = ((py - ry) * rw + (x0 - rx)) * 4;
          data.set(tileBuf.subarray(srcOff, srcOff + spanBytes), dstOff);
        }
      }
    }
    return makeImageData(data, rw, rh);
  }

  function copyImageIntoTiles(tiles, img, ox, oy, docW, docH, session) {
    const iw = img.width | 0;
    const ih = img.height | 0;
    const src = img.data;
    const cx0 = Math.max(0, ox);
    const cy0 = Math.max(0, oy);
    const cx1 = Math.min(docW, ox + iw);
    const cy1 = Math.min(docH, oy + ih);
    if (cx0 >= cx1 || cy0 >= cy1) return;

    const tx0 = cx0 >> 8;
    const tx1 = (cx1 - 1) >> 8;
    const ty0 = cy0 >> 8;
    const ty1 = (cy1 - 1) >> 8;

    for (let ty = ty0; ty <= ty1; ty++) {
      const by = ty * TILE;
      const y0 = Math.max(cy0, by);
      const y1 = Math.min(cy1, by + TILE);
      for (let tx = tx0; tx <= tx1; tx++) {
        const bx = tx * TILE;
        const x0 = Math.max(cx0, bx);
        const x1 = Math.min(cx1, bx + TILE);
        const spanBytes = (x1 - x0) * 4;
        if (session) {
          const tile = session.tile(tx, ty);
          for (let py = y0; py < y1; py++) {
            const srcOff = ((py - oy) * iw + (x0 - ox)) * 4;
            const dstOff = ((py - by) * TILE + (x0 - bx)) * 4;
            tile.set(src.subarray(srcOff, srcOff + spanBytes), dstOff);
          }
        } else {
          // Only allocate a tile on load when the slice contains non-transparent pixels.
          let any = false;
          outer: for (let py = y0; py < y1; py++) {
            const base = ((py - oy) * iw + (x0 - ox)) * 4;
            for (let off = 3; off < spanBytes; off += 4) {
              if (src[base + off] !== 0) { any = true; break outer; }
            }
          }
          if (!any) continue;
          const key = tileKey(tx, ty);
          let tile = tiles.get(key);
          if (!tile) {
            tile = new Uint8ClampedArray(TILE_BYTES);
            tiles.set(key, tile);
          }
          for (let py = y0; py < y1; py++) {
            const srcOff = ((py - oy) * iw + (x0 - ox)) * 4;
            const dstOff = ((py - by) * TILE + (x0 - bx)) * 4;
            tile.set(src.subarray(srcOff, srcOff + spanBytes), dstOff);
          }
        }
      }
    }
  }

  function fromImageData(doc, layerId, img, x = 0, y = 0) {
    const sess = edit(doc, layerId);
    copyImageIntoTiles(null, img, x | 0, y | 0, doc.w, doc.h, sess);
    return sess.commit();
  }

  // --- Document transforms: resize, scale, turn, flip ---
  function snapshotDocState(doc, layers) {
    const tiles = new Map();
    for (let i = 0; i < layers.length; i++) {
      tiles.set(layers[i], layers[i].tiles);
    }
    return { w: doc.w, h: doc.h, sel: doc.sel, tiles };
  }

  function resizeSelection(sel, dx, dy, newW, newH) {
    if (!sel) return null;
    const nx0 = Math.max(0, sel.x + dx);
    const ny0 = Math.max(0, sel.y + dy);
    const nx1 = Math.min(newW, sel.x + dx + sel.w);
    const ny1 = Math.min(newH, sel.y + dy + sel.h);
    if (nx0 >= nx1 || ny0 >= ny1) return null;
    const w = nx1 - nx0;
    const h = ny1 - ny0;
    const a = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = ny0 + y - dy - sel.y;
      const sx = nx0 - dx - sel.x;
      a.set(sel.a.subarray(sy * sel.w + sx, sy * sel.w + sx + w), y * w);
    }
    return { x: nx0, y: ny0, w, h, a };
  }

  function resize(doc, w, h, anchorX = 0, anchorY = 0) {
    const newW = Math.max(1, w | 0);
    const newH = Math.max(1, h | 0);
    const dx = Math.round((newW - doc.w) * anchorX);
    const dy = Math.round((newH - doc.h) * anchorY);

    const layers = [];
    collectPaintLayers(doc.layers, layers);
    const before = snapshotDocState(doc, layers);

    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const next = new Map();
      for (const [key, src] of layer.tiles) {
        const sx0 = keyTx(key) * TILE;
        const sy0 = keyTy(key) * TILE;
        const dx0 = Math.max(0, sx0 + dx);
        const dy0 = Math.max(0, sy0 + dy);
        const dx1 = Math.min(newW, sx0 + TILE + dx);
        const dy1 = Math.min(newH, sy0 + TILE + dy);
        if (dx0 >= dx1 || dy0 >= dy1) continue;

        const tx0 = dx0 >> 8;
        const tx1 = (dx1 - 1) >> 8;
        const ty0 = dy0 >> 8;
        const ty1 = (dy1 - 1) >> 8;
        for (let dty = ty0; dty <= ty1; dty++) {
          const tby = dty * TILE;
          const y0 = Math.max(dy0, tby);
          const y1 = Math.min(dy1, tby + TILE);
          for (let dtx = tx0; dtx <= tx1; dtx++) {
            const tbx = dtx * TILE;
            const x0 = Math.max(dx0, tbx);
            const x1 = Math.min(dx1, tbx + TILE);
            const span = (x1 - x0) * 4;
            const dkey = tileKey(dtx, dty);
            let dst = next.get(dkey);
            if (!dst) {
              dst = new Uint8ClampedArray(TILE_BYTES);
              next.set(dkey, dst);
            }
            for (let py = y0; py < y1; py++) {
              const sOff = ((py - dy - sy0) * TILE + (x0 - dx - sx0)) * 4;
              const dOff = ((py - tby) * TILE + (x0 - tbx)) * 4;
              dst.set(src.subarray(sOff, sOff + span), dOff);
            }
          }
        }
      }
      for (const [k, t] of next) {
        if (isTileEmpty(t)) next.delete(k);
      }
      layer.tiles = next;
    }

    doc.w = newW;
    doc.h = newH;
    doc.sel = resizeSelection(doc.sel, dx, dy, newW, newH);
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "doc", before, after: snapshotDocState(doc, layers) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function cubicWeight(t) {
    t = t < 0 ? -t : t;
    if (t < 1) return (1.5 * t - 2.5) * t * t + 1;
    if (t < 2) return ((-0.5 * t + 2.5) * t - 4) * t + 2;
    return 0;
  }

  function buildAxisTaps(d0, d1, oldLen, newLen) {
    const count = d1 - d0;
    const scale = oldLen / newLen;
    const taps = new Array(count);
    let srcMin = oldLen;
    let srcMax = -1;
    if (newLen === oldLen) {
      for (let i = 0; i < count; i++) {
        const s = d0 + i;
        taps[i] = [s, 1];
        if (s < srcMin) srcMin = s;
        if (s > srcMax) srcMax = s;
      }
    } else if (newLen < oldLen) {
      for (let i = 0; i < count; i++) {
        const dx = d0 + i;
        const u0 = dx * scale;
        const u1 = (dx + 1) * scale;
        const s0 = Math.floor(u0);
        const s1 = Math.min(oldLen - 1, Math.ceil(u1) - 1);
        const list = [];
        const inv = 1 / scale;
        for (let s = s0; s <= s1; s++) {
          const ov = Math.min(u1, s + 1) - Math.max(u0, s);
          if (ov > 0) list.push(s, ov * inv);
        }
        taps[i] = list;
        if (s0 < srcMin) srcMin = s0;
        if (s1 > srcMax) srcMax = s1;
      }
    } else {
      for (let i = 0; i < count; i++) {
        const dx = d0 + i;
        const center = (dx + 0.5) * scale - 0.5;
        const base = Math.floor(center);
        const list = [];
        for (let k = -1; k <= 2; k++) {
          const s = clamp(base + k, 0, oldLen - 1);
          const w = cubicWeight(center - (base + k));
          if (w !== 0) {
            list.push(s, w);
            if (s < srcMin) srcMin = s;
            if (s > srcMax) srcMax = s;
          }
        }
        taps[i] = list;
      }
    }
    return { taps, srcMin, srcMax };
  }

  function scaleLayerTiles(srcTiles, oldW, oldH, newW, newH) {
    const next = new Map();
    if (srcTiles.size === 0) return next;
    const sx = oldW / newW;
    const sy = oldH / newH;
    const downY = newH < oldH;
    const sameY = newH === oldH;
    const marginX = newW > oldW ? 2 : 0;
    const marginY = newH > oldH ? 2 : 0;

    // Collect only destination tiles touched by existing source tiles.
    const activeDest = new Set();
    for (const key of srcTiles.keys()) {
      const sbx = keyTx(key) * TILE;
      const sby = keyTy(key) * TILE;
      const dx0 = clamp(Math.floor((sbx - marginX) / sx), 0, newW - 1);
      const dx1 = clamp(Math.ceil((sbx + TILE + marginX) / sx), 0, newW - 1);
      const dy0 = clamp(Math.floor((sby - marginY) / sy), 0, newH - 1);
      const dy1 = clamp(Math.ceil((sby + TILE + marginY) / sy), 0, newH - 1);
      const tx0 = dx0 >> 8, tx1 = dx1 >> 8;
      const ty0 = dy0 >> 8, ty1 = dy1 >> 8;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) activeDest.add(tileKey(tx, ty));
      }
    }

    const inv255 = 1 / 255;
    const acc = new Float32Array(TILE_BYTES);

    for (const dkey of activeDest) {
      const dtx = keyTx(dkey);
      const dty = keyTy(dkey);
      const dx0 = dtx * TILE;
      const dx1 = Math.min(newW, dx0 + TILE);
      const dy0 = dty * TILE;
      const dy1 = Math.min(newH, dy0 + TILE);
      const tw = dx1 - dx0;
      const th = dy1 - dy0;

      const xInfo = buildAxisTaps(dx0, dx1, oldW, newW);
      const xTaps = xInfo.taps;
      const stx0 = xInfo.srcMin >> 8;
      const stx1 = xInfo.srcMax >> 8;
      const tileSpanX = stx1 - stx0 + 1;
      const rowTiles = new Array(tileSpanX);

      let syMin, syMax;
      if (sameY) {
        syMin = dy0; syMax = dy1 - 1;
      } else if (downY) {
        syMin = Math.floor(dy0 * sy);
        syMax = Math.min(oldH - 1, Math.ceil(dy1 * sy) - 1);
      } else {
        syMin = clamp(Math.floor((dy0 + 0.5) * sy - 0.5) - 1, 0, oldH - 1);
        syMax = clamp(Math.floor((dy1 - 0.5) * sy - 0.5) + 2, 0, oldH - 1);
      }

      let cachedSty = -1;
      let styHasTile = false;

      function filterRowH(srcY, outRow) {
        const sty = srcY >> 8;
        if (sty !== cachedSty) {
          cachedSty = sty;
          styHasTile = false;
          for (let i = 0; i < tileSpanX; i++) {
            const t = srcTiles.get(tileKey(stx0 + i, sty)) || null;
            rowTiles[i] = t;
            if (t) styHasTile = true;
          }
        }
        if (!styHasTile) return false;
        const localRow = (srcY & 255) * TILE;
        let any = false;
        for (let x = 0; x < tw; x++) {
          const list = xTaps[x];
          let r = 0, g = 0, b = 0, a = 0;
          for (let t = 0; t < list.length; t += 2) {
            const s = list[t];
            const w = list[t + 1];
            const tile = rowTiles[(s >> 8) - stx0];
            if (!tile) continue;
            const off = (localRow + (s & 255)) * 4;
            const sa8 = tile[off + 3];
            if (sa8 === 0) continue;
            const sa = sa8 * inv255;
            const wa = w * sa;
            r += tile[off] * wa;
            g += tile[off + 1] * wa;
            b += tile[off + 2] * wa;
            a += wa;
          }
          const o = x * 4;
          outRow[o] = r; outRow[o + 1] = g; outRow[o + 2] = b; outRow[o + 3] = a;
          if (a !== 0) any = true;
        }
        return any;
      }

      acc.fill(0, 0, tw * th * 4);

      if (sameY || downY) {
        const rowBuf = new Float32Array(tw * 4);
        const invSy = 1 / sy;
        for (let srcY = syMin; srcY <= syMax; srcY++) {
          if (!filterRowH(srcY, rowBuf)) continue;
          const dStart = sameY ? srcY : Math.max(dy0, Math.floor(srcY * invSy));
          const dEnd = sameY ? srcY : Math.min(dy1 - 1, Math.ceil((srcY + 1) * invSy) - 1);
          for (let dy = dStart; dy <= dEnd; dy++) {
            const wy = sameY ? 1 : (Math.min((dy + 1) * sy, srcY + 1) - Math.max(dy * sy, srcY)) * invSy;
            if (wy <= 0) continue;
            const dstBase = (dy - dy0) * tw * 4;
            const len = tw * 4;
            for (let k = 0; k < len; k++) acc[dstBase + k] += rowBuf[k] * wy;
          }
        }
      } else {
        const numSrc = syMax - syMin + 1;
        const rows = new Array(numSrc);
        for (let srcY = syMin; srcY <= syMax; srcY++) {
          const buf = new Float32Array(tw * 4);
          rows[srcY - syMin] = filterRowH(srcY, buf) ? buf : null;
        }
        for (let dy = dy0; dy < dy1; dy++) {
          const center = (dy + 0.5) * sy - 0.5;
          const base = Math.floor(center);
          const dstBase = (dy - dy0) * tw * 4;
          const len = tw * 4;
          for (let k = -1; k <= 2; k++) {
            const syIdx = clamp(base + k, 0, oldH - 1);
            const row = rows[syIdx - syMin];
            if (!row) continue;
            const wy = cubicWeight(center - (base + k));
            if (wy === 0) continue;
            for (let p = 0; p < len; p++) acc[dstBase + p] += row[p] * wy;
          }
        }
      }

      const outTile = new Uint8ClampedArray(TILE_BYTES);
      let hasPixel = false;
      for (let y = 0; y < th; y++) {
        const aRow = y * tw * 4;
        const tRow = y * TILE * 4;
        for (let x = 0; x < tw; x++) {
          const ap = aRow + x * 4;
          const a = clamp(acc[ap + 3], 0, 1);
          const a8 = Math.round(a * 255);
          if (a8 === 0) continue;
          const invA = 1 / a;
          const tp = tRow + x * 4;
          outTile[tp] = Math.round(acc[ap] * invA);
          outTile[tp + 1] = Math.round(acc[ap + 1] * invA);
          outTile[tp + 2] = Math.round(acc[ap + 2] * invA);
          outTile[tp + 3] = a8;
          hasPixel = true;
        }
      }
      if (hasPixel) next.set(dkey, outTile);
    }
    return next;
  }

  function scaleSelection(sel, oldW, oldH, newW, newH) {
    if (!sel) return null;
    const xInfo = buildAxisTaps(0, newW, oldW, newW);
    const yInfo = buildAxisTaps(0, newH, oldH, newH);
    const tmp = new Float32Array(newW * oldH);
    for (let sy = sel.y; sy < sel.y + sel.h; sy++) {
      const sRow = (sy - sel.y) * sel.w;
      const tRow = sy * newW;
      for (let dx = 0; dx < newW; dx++) {
        const list = xInfo.taps[dx];
        let v = 0;
        for (let t = 0; t < list.length; t += 2) {
          const sx = list[t];
          if (sx >= sel.x && sx < sel.x + sel.w) v += sel.a[sRow + (sx - sel.x)] * list[t + 1];
        }
        tmp[tRow + dx] = v;
      }
    }
    const full = new Uint8Array(newW * newH);
    let minX = newW, minY = newH, maxX = -1, maxY = -1;
    for (let dy = 0; dy < newH; dy++) {
      const list = yInfo.taps[dy];
      const dRow = dy * newW;
      for (let dx = 0; dx < newW; dx++) {
        let v = 0;
        for (let t = 0; t < list.length; t += 2) v += tmp[list[t] * newW + dx] * list[t + 1];
        const a8 = clamp(Math.round(v), 0, 255);
        full[dRow + dx] = a8;
        if (a8 > 0) {
          if (dx < minX) minX = dx;
          if (dx > maxX) maxX = dx;
          if (dy < minY) minY = dy;
          if (dy > maxY) maxY = dy;
        }
      }
    }
    if (maxX < minX) return null;
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const a = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      a.set(full.subarray((minY + y) * newW + minX, (minY + y) * newW + minX + w), y * w);
    }
    return { x: minX, y: minY, w, h, a };
  }

  function scale(doc, w, h) {
    const newW = Math.max(1, w | 0);
    const newH = Math.max(1, h | 0);
    const layers = [];
    collectPaintLayers(doc.layers, layers);
    const before = snapshotDocState(doc, layers);

    for (let i = 0; i < layers.length; i++) {
      layers[i].tiles = scaleLayerTiles(layers[i].tiles, doc.w, doc.h, newW, newH);
    }
    doc.sel = scaleSelection(doc.sel, doc.w, doc.h, newW, newH);
    doc.w = newW;
    doc.h = newH;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "doc", before, after: snapshotDocState(doc, layers) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function turnSelection(sel, oldW, oldH, q) {
    if (!sel) return null;
    let nx, ny, nw, nh;
    if (q === 1) {
      nx = oldH - (sel.y + sel.h); ny = sel.x; nw = sel.h; nh = sel.w;
    } else if (q === 2) {
      nx = oldW - (sel.x + sel.w); ny = oldH - (sel.y + sel.h); nw = sel.w; nh = sel.h;
    } else {
      nx = sel.y; ny = oldW - (sel.x + sel.w); nw = sel.h; nh = sel.w;
    }
    const a = new Uint8Array(nw * nh);
    for (let y = 0; y < sel.h; y++) {
      for (let x = 0; x < sel.w; x++) {
        const v = sel.a[y * sel.w + x];
        if (!v) continue;
        let dx, dy;
        if (q === 1) { dx = sel.h - 1 - y; dy = x; }
        else if (q === 2) { dx = sel.w - 1 - x; dy = sel.h - 1 - y; }
        else { dx = y; dy = sel.w - 1 - x; }
        a[dy * nw + dx] = v;
      }
    }
    return { x: nx, y: ny, w: nw, h: nh, a };
  }

  function turn(doc, quarter) {
    const q = ((quarter | 0) % 4 + 4) % 4;
    const layers = [];
    collectPaintLayers(doc.layers, layers);
    const before = snapshotDocState(doc, layers);
    if (q === 0) {
      const ch = { kind: "doc", before, after: snapshotDocState(doc, layers) };
      changeDoc.set(ch, doc);
      return ch;
    }

    const oldW = doc.w;
    const oldH = doc.h;
    const newW = q === 2 ? oldW : oldH;
    const newH = q === 2 ? oldH : oldW;

    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const next = new Map();
      for (const [key, src] of layer.tiles) {
        const bx = keyTx(key) * TILE;
        const by = keyTy(key) * TILE;
        const x1 = Math.min(TILE, oldW - bx);
        const y1 = Math.min(TILE, oldH - by);
        if (x1 <= 0 || y1 <= 0) continue;

        let lastDkey = -1;
        let dst = null;
        for (let ly = 0; ly < y1; ly++) {
          const gy = by + ly;
          const row = ly * TILE * 4;
          for (let lx = 0; lx < x1; lx++) {
            const sp = row + lx * 4;
            if (src[sp + 3] === 0) continue;
            const gx = bx + lx;
            let nx, ny;
            if (q === 1) { nx = oldH - 1 - gy; ny = gx; }
            else if (q === 2) { nx = oldW - 1 - gx; ny = oldH - 1 - gy; }
            else { nx = gy; ny = oldW - 1 - gx; }
            const dkey = tileKey(nx >> 8, ny >> 8);
            if (dkey !== lastDkey) {
              lastDkey = dkey;
              dst = next.get(dkey);
              if (!dst) {
                dst = new Uint8ClampedArray(TILE_BYTES);
                next.set(dkey, dst);
              }
            }
            const dp = ((ny & 255) * TILE + (nx & 255)) * 4;
            dst[dp] = src[sp];
            dst[dp + 1] = src[sp + 1];
            dst[dp + 2] = src[sp + 2];
            dst[dp + 3] = src[sp + 3];
          }
        }
      }
      layer.tiles = next;
    }

    doc.sel = turnSelection(doc.sel, oldW, oldH, q);
    doc.w = newW;
    doc.h = newH;
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "doc", before, after: snapshotDocState(doc, layers) };
    changeDoc.set(ch, doc);
    return ch;
  }

  function flipSelection(sel, w, h, horizontal) {
    if (!sel) return null;
    const a = new Uint8Array(sel.w * sel.h);
    if (horizontal) {
      for (let y = 0; y < sel.h; y++) {
        const row = y * sel.w;
        for (let x = 0; x < sel.w; x++) a[row + (sel.w - 1 - x)] = sel.a[row + x];
      }
      return { x: w - (sel.x + sel.w), y: sel.y, w: sel.w, h: sel.h, a };
    }
    for (let y = 0; y < sel.h; y++) {
      a.set(sel.a.subarray(y * sel.w, (y + 1) * sel.w), (sel.h - 1 - y) * sel.w);
    }
    return { x: sel.x, y: h - (sel.y + sel.h), w: sel.w, h: sel.h, a };
  }

  function flip(doc, horizontal) {
    const layers = [];
    collectPaintLayers(doc.layers, layers);
    const before = snapshotDocState(doc, layers);
    const w = doc.w;
    const h = doc.h;

    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const next = new Map();
      for (const [key, src] of layer.tiles) {
        const bx = keyTx(key) * TILE;
        const by = keyTy(key) * TILE;
        const x1 = Math.min(TILE, w - bx);
        const y1 = Math.min(TILE, h - by);
        if (x1 <= 0 || y1 <= 0) continue;

        let lastDkey = -1;
        let dst = null;
        for (let ly = 0; ly < y1; ly++) {
          const gy = by + ly;
          const ny = horizontal ? gy : h - 1 - gy;
          const dty = ny >> 8;
          const dly = ny & 255;
          const row = ly * TILE * 4;
          for (let lx = 0; lx < x1; lx++) {
            const sp = row + lx * 4;
            if (src[sp + 3] === 0) continue;
            const gx = bx + lx;
            const nx = horizontal ? w - 1 - gx : gx;
            const dkey = tileKey(nx >> 8, dty);
            if (dkey !== lastDkey) {
              lastDkey = dkey;
              dst = next.get(dkey);
              if (!dst) {
                dst = new Uint8ClampedArray(TILE_BYTES);
                next.set(dkey, dst);
              }
            }
            const dp = (dly * TILE + (nx & 255)) * 4;
            dst[dp] = src[sp];
            dst[dp + 1] = src[sp + 1];
            dst[dp + 2] = src[sp + 2];
            dst[dp + 3] = src[sp + 3];
          }
        }
      }
      layer.tiles = next;
    }

    doc.sel = flipSelection(doc.sel, w, h, horizontal);
    doc.v++;
    bumpStruct(doc);
    const ch = { kind: "doc", before, after: snapshotDocState(doc, layers) };
    changeDoc.set(ch, doc);
    return ch;
  }

  // --- CRC-32, PNG Writer, ZIP Writer & Reader, OpenRaster (.ora) ---
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }

  function crc32(bytes, start = 0, end = bytes.length) {
    let c = 0xFFFFFFFF;
    for (let i = start; i < end; i++) {
      c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function adler32(bytes) {
    let a = 1, b = 0;
    const n = bytes.length;
    for (let i = 0; i < n; i++) {
      a = (a + bytes[i]) % 65521;
      b = (b + a) % 65521;
    }
    return ((b << 16) | a) >>> 0;
  }

  function zlibStored(raw) {
    const n = raw.length;
    const blockCount = n === 0 ? 1 : Math.ceil(n / 65535);
    const out = new Uint8Array(2 + n + blockCount * 5 + 4);
    // CMF=0x78 (deflate, 32K window), FLG=0x01 (check bits valid).
    out[0] = 0x78;
    out[1] = 0x01;
    let p = 2;
    let off = 0;
    for (let b = 0; b < blockCount; b++) {
      const len = Math.min(65535, n - off);
      const isFinal = b === blockCount - 1 ? 1 : 0;
      const nlen = (~len) & 0xFFFF;
      out[p++] = isFinal;
      out[p++] = len & 0xFF;
      out[p++] = (len >>> 8) & 0xFF;
      out[p++] = nlen & 0xFF;
      out[p++] = (nlen >>> 8) & 0xFF;
      if (len > 0) {
        out.set(raw.subarray(off, off + len), p);
        p += len;
        off += len;
      }
    }
    const ad = adler32(raw);
    out[p++] = (ad >>> 24) & 0xFF;
    out[p++] = (ad >>> 16) & 0xFF;
    out[p++] = (ad >>> 8) & 0xFF;
    out[p++] = ad & 0xFF;
    return out;
  }

  async function runStream(stream, data) {
    const writer = stream.writable.getWriter();
    const reader = stream.readable.getReader();
    // Read concurrently to prevent backpressure deadlocks on large buffers.
    const reading = (async () => {
      const parts = [];
      let total = 0;
      while (true) {
        const res = await reader.read();
        if (res.done) break;
        parts.push(res.value);
        total += res.value.length;
      }
      const out = new Uint8Array(total);
      let off = 0;
      for (let i = 0; i < parts.length; i++) {
        out.set(parts[i], off);
        off += parts[i].length;
      }
      return out;
    })();
    writer.write(data);
    writer.close();
    return reading;
  }

  async function zlibCompress(raw) {
    if (typeof CompressionStream !== "undefined") {
      try {
        return await runStream(new CompressionStream("deflate"), raw);
      } catch (_e) {
        return zlibStored(raw);
      }
    }
    return zlibStored(raw);
  }

  async function inflateRaw(data) {
    if (typeof DecompressionStream !== "undefined") {
      return runStream(new DecompressionStream("deflate-raw"), data);
    }
    throw new Error("DecompressionStream unavailable for deflated ZIP entry");
  }

  function writeU32BE(buf, off, v) {
    buf[off] = (v >>> 24) & 0xFF;
    buf[off + 1] = (v >>> 16) & 0xFF;
    buf[off + 2] = (v >>> 8) & 0xFF;
    buf[off + 3] = v & 0xFF;
  }

  function writeU16LE(buf, off, v) {
    buf[off] = v & 0xFF;
    buf[off + 1] = (v >>> 8) & 0xFF;
  }

  function writeU32LE(buf, off, v) {
    buf[off] = v & 0xFF;
    buf[off + 1] = (v >>> 8) & 0xFF;
    buf[off + 2] = (v >>> 16) & 0xFF;
    buf[off + 3] = (v >>> 24) & 0xFF;
  }

  function readU16LE(buf, off) {
    return buf[off] | (buf[off + 1] << 8);
  }

  function readU32LE(buf, off) {
    return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0;
  }

  function pngChunk(type, data) {
    const len = data.length;
    const out = new Uint8Array(12 + len);
    writeU32BE(out, 0, len);
    out[4] = type.charCodeAt(0);
    out[5] = type.charCodeAt(1);
    out[6] = type.charCodeAt(2);
    out[7] = type.charCodeAt(3);
    if (len > 0) out.set(data, 8);
    writeU32BE(out, 8 + len, crc32(out, 4, 8 + len));
    return out;
  }

  async function encodePng(w, h, rgba) {
    const stride = w * 4;
    const raw = new Uint8Array(h * (stride + 1));
    for (let y = 0; y < h; y++) {
      const dOff = y * (stride + 1);
      raw[dOff] = 0; // None filter keeps encoding fast on tablets.
      raw.set(rgba.subarray(y * stride, (y + 1) * stride), dOff + 1);
    }
    const ihdr = new Uint8Array(13);
    writeU32BE(ihdr, 0, w);
    writeU32BE(ihdr, 4, h);
    ihdr[8] = 8; // 8-bit
    ihdr[9] = 6; // RGBA
    const compressed = await zlibCompress(raw);

    const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const cIhdr = pngChunk("IHDR", ihdr);
    const cIdat = pngChunk("IDAT", compressed);
    const cIend = pngChunk("IEND", new Uint8Array(0));
    const total = sig.length + cIhdr.length + cIdat.length + cIend.length;
    const out = new Uint8Array(total);
    let p = 0;
    out.set(sig, p); p += sig.length;
    out.set(cIhdr, p); p += cIhdr.length;
    out.set(cIdat, p); p += cIdat.length;
    out.set(cIend, p);
    return out;
  }

  const textEnc = new TextEncoder();
  const textDec = new TextDecoder("utf-8");

  function writeZipStored(entries) {
    let total = 22;
    const prepared = new Array(entries.length);
    for (let i = 0; i < entries.length; i++) {
      const nameBytes = textEnc.encode(entries[i].name);
      const data = entries[i].data;
      const crc = crc32(data);
      prepared[i] = { nameBytes, data, crc, offset: 0 };
      total += 30 + nameBytes.length + data.length + 46 + nameBytes.length;
    }
    const out = new Uint8Array(total);
    let p = 0;
    for (let i = 0; i < prepared.length; i++) {
      const e = prepared[i];
      e.offset = p;
      writeU32LE(out, p, 0x04034B50);
      writeU16LE(out, p + 4, 20);
      writeU16LE(out, p + 6, 0);
      writeU16LE(out, p + 8, 0);
      writeU16LE(out, p + 10, 0);
      writeU16LE(out, p + 12, 0x0021);
      writeU32LE(out, p + 14, e.crc);
      writeU32LE(out, p + 18, e.data.length);
      writeU32LE(out, p + 22, e.data.length);
      writeU16LE(out, p + 26, e.nameBytes.length);
      writeU16LE(out, p + 28, 0);
      p += 30;
      out.set(e.nameBytes, p); p += e.nameBytes.length;
      out.set(e.data, p); p += e.data.length;
    }
    const cdStart = p;
    for (let i = 0; i < prepared.length; i++) {
      const e = prepared[i];
      writeU32LE(out, p, 0x02014B50);
      writeU16LE(out, p + 4, 20);
      writeU16LE(out, p + 6, 20);
      writeU16LE(out, p + 8, 0);
      writeU16LE(out, p + 10, 0);
      writeU16LE(out, p + 12, 0);
      writeU16LE(out, p + 14, 0x0021);
      writeU32LE(out, p + 16, e.crc);
      writeU32LE(out, p + 20, e.data.length);
      writeU32LE(out, p + 24, e.data.length);
      writeU16LE(out, p + 28, e.nameBytes.length);
      writeU16LE(out, p + 30, 0);
      writeU16LE(out, p + 32, 0);
      writeU16LE(out, p + 34, 0);
      writeU16LE(out, p + 36, 0);
      writeU32LE(out, p + 38, 0);
      writeU32LE(out, p + 42, e.offset);
      p += 46;
      out.set(e.nameBytes, p); p += e.nameBytes.length;
    }
    const cdSize = p - cdStart;
    writeU32LE(out, p, 0x06054B50);
    writeU16LE(out, p + 4, 0);
    writeU16LE(out, p + 6, 0);
    writeU16LE(out, p + 8, prepared.length);
    writeU16LE(out, p + 10, prepared.length);
    writeU32LE(out, p + 12, cdSize);
    writeU32LE(out, p + 16, cdStart);
    writeU16LE(out, p + 20, 0);
    return out;
  }

  async function readZip(bytes) {
    const minOff = Math.max(0, bytes.length - 65557);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (readU32LE(bytes, i) === 0x06054B50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("Invalid ZIP: EOCD not found");
    const count = readU16LE(bytes, eocd + 10);
    const cdOffset = readU32LE(bytes, eocd + 16);

    const files = new Map();
    let p = cdOffset;
    for (let i = 0; i < count; i++) {
      if (readU32LE(bytes, p) !== 0x02014B50) throw new Error("Invalid ZIP central directory");
      const method = readU16LE(bytes, p + 10);
      const compSize = readU32LE(bytes, p + 20);
      const nameLen = readU16LE(bytes, p + 28);
      const extraLen = readU16LE(bytes, p + 30);
      const commentLen = readU16LE(bytes, p + 32);
      const localOff = readU32LE(bytes, p + 42);
      const rawName = textDec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      const normName = rawName.replace(/^\.?\//, "");
      p += 46 + nameLen + extraLen + commentLen;

      if (readU32LE(bytes, localOff) !== 0x04034B50) throw new Error("Invalid ZIP local header");
      const lNameLen = readU16LE(bytes, localOff + 26);
      const lExtraLen = readU16LE(bytes, localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const slice = bytes.subarray(dataStart, dataStart + compSize);
      files.set(normName, { method, slice });
    }

    return async function getEntry(name) {
      const norm = name.replace(/^\.?\//, "");
      const rec = files.get(norm);
      if (!rec) return null;
      if (rec.method === 0) return rec.slice;
      if (rec.method === 8) return inflateRaw(rec.slice);
      throw new Error("Unsupported ZIP compression method: " + rec.method);
    };
  }

  function xmlEscape(s) {
    return String(s).replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case "&": return "&amp;";
        case "<": return "&lt;";
        case ">": return "&gt;";
        case "\"": return "&quot;";
        default: return "&apos;";
      }
    });
  }

  function xmlUnescape(s) {
    return s.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(amp|lt|gt|quot|apos));/g, (_, hex, dec, name) => {
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      if (dec) return String.fromCodePoint(parseInt(dec, 10));
      switch (name) {
        case "amp": return "&";
        case "lt": return "<";
        case "gt": return ">";
        case "quot": return "\"";
        default: return "'";
      }
    });
  }

  function parseXml(xml) {
    const root = { tag: "#root", attrs: {}, children: [] };
    const stack = [root];
    const tagRe = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
    const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = tagRe.exec(xml)) !== null) {
      if (!m[2]) continue;
      const isClose = m[1] === "/";
      const tag = m[2];
      const selfClose = m[4] === "/";
      if (isClose) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const attrs = {};
      if (m[3]) {
        let am;
        attrRe.lastIndex = 0;
        while ((am = attrRe.exec(m[3])) !== null) {
          attrs[am[1]] = xmlUnescape(am[2] !== undefined ? am[2] : am[3]);
        }
      }
      const node = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!selfClose) stack.push(node);
    }
    return root;
  }

  function oraToBlend(op) {
    if (!op) return "normal";
    const s = op.trim().toLowerCase();
    if (s === "svg:src-over" || s === "svg:normal" || s === "normal") return "normal";
    if (s === "svg:plus" || s === "svg:add" || s === "krita:addition" || s === "add") return "add";
    if (s === "krita:dodge") return "color-dodge";
    if (s === "krita:burn") return "color-burn";
    const stripped = s.startsWith("svg:") ? s.slice(4) : s;
    return BLEND_SET.has(stripped) ? stripped : "normal";
  }

  function extractLayerRect(layer, x, y, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    const tx0 = x >> 8;
    const tx1 = (x + w - 1) >> 8;
    const ty0 = y >> 8;
    const ty1 = (y + h - 1) >> 8;
    for (let ty = ty0; ty <= ty1; ty++) {
      const by = ty * TILE;
      const y0 = Math.max(y, by);
      const y1 = Math.min(y + h, by + TILE);
      for (let tx = tx0; tx <= tx1; tx++) {
        const tile = layer.tiles.get(tileKey(tx, ty));
        if (!tile) continue;
        const bx = tx * TILE;
        const x0 = Math.max(x, bx);
        const x1 = Math.min(x + w, bx + TILE);
        const span = (x1 - x0) * 4;
        for (let py = y0; py < y1; py++) {
          const sOff = ((py - by) * TILE + (x0 - bx)) * 4;
          const dOff = ((py - y) * w + (x0 - x)) * 4;
          out.set(tile.subarray(sOff, sOff + span), dOff);
        }
      }
    }
    return out;
  }

  function downscaleRgba(src, sw, sh, dw, dh) {
    const out = new Uint8ClampedArray(dw * dh * 4);
    const sx = sw / dw;
    const sy = sh / dh;
    const inv255 = 1 / 255;
    for (let dy = 0; dy < dh; dy++) {
      const v0 = dy * sy;
      const v1 = (dy + 1) * sy;
      const y0 = Math.floor(v0);
      const y1 = Math.min(sh - 1, Math.ceil(v1) - 1);
      for (let dx = 0; dx < dw; dx++) {
        const u0 = dx * sx;
        const u1 = (dx + 1) * sx;
        const x0 = Math.floor(u0);
        const x1 = Math.min(sw - 1, Math.ceil(u1) - 1);
        let r = 0, g = 0, b = 0, a = 0, area = 0;
        for (let py = y0; py <= y1; py++) {
          const wy = Math.min(v1, py + 1) - Math.max(v0, py);
          const row = py * sw * 4;
          for (let px = x0; px <= x1; px++) {
            const w = wy * (Math.min(u1, px + 1) - Math.max(u0, px));
            area += w;
            const p = row + px * 4;
            const sa8 = src[p + 3];
            if (sa8 === 0) continue;
            const wa = w * sa8 * inv255;
            r += src[p] * wa;
            g += src[p + 1] * wa;
            b += src[p + 2] * wa;
            a += wa;
          }
        }
        const o = (dy * dw + dx) * 4;
        const fa = area > 0 ? a / area : 0;
        const a8 = Math.round(fa * 255);
        if (a8 > 0) {
          const invA = 1 / a;
          out[o] = Math.round(r * invA);
          out[o + 1] = Math.round(g * invA);
          out[o + 2] = Math.round(b * invA);
          out[o + 3] = a8;
        }
      }
    }
    return out;
  }

  async function save(doc) {
    const entries = [
      // OpenRaster requires mimetype stored uncompressed as the very first entry.
      { name: "mimetype", data: textEnc.encode("image/openraster") }
    ];
    let imgIdx = 0;
    const xmlLines = [];
    const bgAttr = doc.bg ? ` paint-bg="${doc.bg[0]},${doc.bg[1]},${doc.bg[2]}"` : "";
    xmlLines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
    xmlLines.push(`<image version="0.0.3" w="${doc.w}" h="${doc.h}"${bgAttr}>`);

    async function writeStack(list, indent) {
      // OpenRaster lists layers top-to-bottom (reverse of doc.layers).
      for (let i = list.length - 1; i >= 0; i--) {
        const l = list[i];
        const common =
          ` name="${xmlEscape(l.name)}"` +
          ` opacity="${l.opacity}"` +
          ` visibility="${l.visible ? "visible" : "hidden"}"` +
          ` composite-op="${ORA_BLEND[l.blend] || "svg:src-over"}"` +
          (l.lock ? ` edit-locked="true"` : "") +
          (l.clip ? ` paint-clip="true"` : "") +
          (l.alphaLock ? ` paint-alpha-lock="true"` : "");
        if (l.kind === "group") {
          xmlLines.push(`${indent}<stack${common} isolation="isolate">`);
          await writeStack(l.children, indent + "  ");
          xmlLines.push(`${indent}</stack>`);
        } else {
          const srcName = `data/${imgIdx++}.png`;
          const b = bounds(l);
          let bx = 0, by = 0, png;
          if (!b) {
            png = await encodePng(1, 1, new Uint8ClampedArray(4));
          } else {
            bx = b.x;
            by = b.y;
            const pixels = extractLayerRect(l, b.x, b.y, b.w, b.h);
            png = await encodePng(b.w, b.h, pixels);
          }
          entries.push({ name: srcName, data: png });
          xmlLines.push(`${indent}<layer${common} src="${srcName}" x="${bx}" y="${by}" />`);
        }
      }
    }

    xmlLines.push("  <stack>");
    await writeStack(doc.layers, "    ");
    xmlLines.push("  </stack>");
    xmlLines.push("</image>");

    entries.push({ name: "stack.xml", data: textEnc.encode(xmlLines.join("\n")) });

    const merged = toImageData(doc, 0, 0, doc.w, doc.h);
    const mergedPng = await encodePng(doc.w, doc.h, merged.data);
    entries.push({ name: "mergedimage.png", data: mergedPng });

    let thumbPng;
    if (doc.w <= 256 && doc.h <= 256) {
      thumbPng = mergedPng;
    } else {
      const ratio = Math.min(256 / doc.w, 256 / doc.h);
      const tw = Math.max(1, Math.round(doc.w * ratio));
      const th = Math.max(1, Math.round(doc.h * ratio));
      const thumbData = downscaleRgba(merged.data, doc.w, doc.h, tw, th);
      thumbPng = await encodePng(tw, th, thumbData);
    }
    entries.push({ name: "Thumbnails/thumbnail.png", data: thumbPng });

    return writeZipStored(entries);
  }

  async function load(bytes, decode, T) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const getEntry = await readZip(u8);
    const stackBytes = await getEntry("stack.xml");
    if (!stackBytes) throw new Error("Invalid ORA: stack.xml missing");
    const xml = textDec.decode(stackBytes);
    const parsed = parseXml(xml);
    const imgNode = parsed.children.find((n) => n.tag === "image");
    if (!imgNode) throw new Error("Invalid ORA: <image> element missing");

    const w = Math.max(1, parseInt(imgNode.attrs.w, 10) || 1);
    const h = Math.max(1, parseInt(imgNode.attrs.h, 10) || 1);
    let bg = null;
    if (imgNode.attrs["paint-bg"]) {
      const parts = imgNode.attrs["paint-bg"].split(",").map((s) => parseInt(s, 10));
      if (parts.length === 3 && parts.every((v) => !Number.isNaN(v))) {
        bg = [parts[0] & 255, parts[1] & 255, parts[2] & 255];
      }
    }

    const doc = { w, h, bg, layers: [], active: null, sel: null, v: 0 };
    if (typeof T === "function") docT.set(doc, T);
    docStructV.set(doc, 0);

    async function readStack(stackNode, offX, offY) {
      const result = [];
      // Reverse OpenRaster top-to-bottom order into bottom-to-top doc order.
      for (let i = stackNode.children.length - 1; i >= 0; i--) {
        const node = stackNode.children[i];
        if (node.tag !== "layer" && node.tag !== "stack") continue;
        const a = node.attrs;
        const lx = offX + (parseInt(a.x, 10) || 0);
        const ly = offY + (parseInt(a.y, 10) || 0);
        const opacity = a.opacity !== undefined ? clamp(parseFloat(a.opacity), 0, 1) : 1;
        const visible = a.visibility !== "hidden";
        const blend = oraToBlend(a["composite-op"]);
        const lock = a["edit-locked"] === "true" || a.locked === "true";
        const clip = a["paint-clip"] === "true";
        const alphaLock = a["paint-alpha-lock"] === "true";
        const name = a.name !== undefined ? a.name : "";

        if (node.tag === "stack") {
          const grp = makeLayer("group", name || tr(doc, "群組", "Group"));
          grp.visible = visible;
          grp.opacity = Number.isNaN(opacity) ? 1 : opacity;
          grp.blend = blend;
          grp.lock = lock;
          grp.clip = clip;
          grp.alphaLock = alphaLock;
          grp.children = await readStack(node, lx, ly);
          result.push(grp);
        } else {
          const layer = makeLayer("paint", name || tr(doc, "圖層", "Layer"));
          layer.visible = visible;
          layer.opacity = Number.isNaN(opacity) ? 1 : opacity;
          layer.blend = blend;
          layer.lock = lock;
          layer.clip = clip;
          layer.alphaLock = alphaLock;
          if (a.src) {
            const pngBytes = await getEntry(a.src);
            if (pngBytes) {
              const decoded = await decode(pngBytes);
              if (decoded && decoded.data) {
                copyImageIntoTiles(layer.tiles, decoded, lx, ly, w, h, null);
              }
            }
          }
          result.push(layer);
        }
      }
      return result;
    }

    const rootStack = imgNode.children.find((n) => n.tag === "stack");
    if (rootStack) {
      const rx = parseInt(rootStack.attrs.x, 10) || 0;
      const ry = parseInt(rootStack.attrs.y, 10) || 0;
      doc.layers = await readStack(rootStack, rx, ry);
    }
    doc.active = firstLayerId(doc.layers);
    return doc;
  }

  return {
    TILE,
    BLEND_MODES,
    create,
    add,
    group,
    ungroup,
    find,
    move,
    duplicate,
    remove,
    mergeDown,
    flatten,
    clear,
    set,
    history,
    getTile,
    edit,
    pixel,
    bounds,
    composite,
    view,
    toImageData,
    fromImageData,
    resize,
    scale,
    turn,
    flip,
    save,
    load
  };
})();

if (typeof module !== "undefined") module.exports = Paint;
