const Book = (() => {
  "use strict";

  const EPS = 1e-9;
  const PI = Math.PI;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function easeOutSpring(t) {
    return 1 - Math.pow(1 - t, 2.75);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) * 0.5;
  }

  function easeInQuad(t) {
    return t * t;
  }

  function easeBookPlay(t) {
    return t < 0.5
      ? 2.6 * t * t * t * (2 - 1.2 * t)
      : 1 - Math.pow(1 - t, 2.7) * 0.65 * (2 * (1 - t) + 0.5384615385);
  }

  function playCurve(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    // Slight front-loaded S-curve so automated turns accelerate gently then settle softly.
    const s = t * t * (3 - 2 * t);
    return lerp(s, easeOutCubic(t), 0.35);
  }

  function createPointPool(size) {
    const arr = new Array(size);
    for (let i = 0; i < size; i++) arr[i] = { x: 0, y: 0 };
    return arr;
  }

  function createGeoScratch() {
    return {
      cornerName: "bottom",
      spineX: 0,
      progress: 0,
      lift: 0,
      corner: { x: 0, y: 0 },
      finger: { x: 0, y: 0 },
      fold: { valid: false, mx: 0, my: 0, nx: 1, ny: 0, tx: 0, ty: 1, c: 0, dist: 0 },
      matrix: [1, 0, 0, 1, 0, 0],
      flat: createPointPool(8),
      peel: createPointPool(8),
      back: createPointPool(8),
      flatLen: 0,
      peelLen: 0,
      backLen: 0
    };
  }

  // Exact Euclidean projection onto the lens of two disks keeping both spine ends unstretched.
  function clampFinger(rect, dir, corner, fx, fy, out) {
    const res = out || { x: 0, y: 0 };
    const x = rect ? rect.x : 0;
    const y = rect ? rect.y : 0;
    const w = rect ? rect.w : 0;
    const h = rect ? rect.h : 0;

    if (!(w > 0 && h > 0) || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
      res.x = Number.isFinite(x) ? x : 0;
      res.y = Number.isFinite(y) ? y : 0;
      return res;
    }

    const d = dir === -1 ? -1 : 1;
    const spineX = d === 1 ? x : x + w;
    const freeX = d === 1 ? x + w : x;
    const oppX = d === 1 ? x - w : x + 2 * w;
    const useTop = corner === "top" ? true : corner === "bottom" ? false : (Number.isFinite(fy) ? fy < y + h * 0.5 : false);
    const cy = useTop ? y : y + h;
    const farY = useTop ? y + h : y;

    if (!Number.isFinite(fx) || !Number.isFinite(fy)) {
      res.x = freeX;
      res.y = cy;
      return res;
    }

    const rNear = w;
    const rFar = Math.hypot(w, h);

    const dx1 = fx - spineX;
    const dy1 = fy - cy;
    const d1 = Math.hypot(dx1, dy1);

    const dx2 = fx - spineX;
    const dy2 = fy - farY;
    const d2 = Math.hypot(dx2, dy2);

    if (d1 <= rNear && d2 <= rFar) {
      res.x = fx;
      res.y = fy;
      return res;
    }

    if (d1 > rNear) {
      const s1 = rNear / d1;
      const q1x = spineX + dx1 * s1;
      const q1y = cy + dy1 * s1;
      if (Math.hypot(q1x - spineX, q1y - farY) <= rFar) {
        res.x = q1x;
        res.y = q1y;
        return res;
      }
    }

    if (d2 > rFar) {
      const s2 = rFar / d2;
      const q2x = spineX + dx2 * s2;
      const q2y = farY + dy2 * s2;
      if (Math.hypot(q2x - spineX, q2y - cy) <= rNear) {
        res.x = q2x;
        res.y = q2y;
        return res;
      }
    }

    const distC = Math.hypot(fx - freeX, fy - cy);
    const distOpp = Math.hypot(fx - oppX, fy - cy);
    if (distOpp < distC) {
      res.x = oppX;
      res.y = cy;
    } else {
      res.x = freeX;
      res.y = cy;
    }
    return res;
  }

  function foldLine(cx, cy, fx, fy, out) {
    const res = out || { valid: false, mx: 0, my: 0, nx: 1, ny: 0, tx: 0, ty: 1, c: 0, dist: 0 };
    const dx = cx - fx;
    const dy = cy - fy;
    const dist = Math.hypot(dx, dy);
    if (!Number.isFinite(dist) || dist < 1e-6) {
      res.valid = false;
      res.mx = Number.isFinite(cx) ? cx : 0;
      res.my = Number.isFinite(cy) ? cy : 0;
      res.nx = 1;
      res.ny = 0;
      res.tx = 0;
      res.ty = 1;
      res.c = res.mx;
      res.dist = 0;
      return res;
    }
    const mx = (cx + fx) * 0.5;
    const my = (cy + fy) * 0.5;
    const nx = dx / dist;
    const ny = dy / dist;
    res.valid = true;
    res.mx = mx;
    res.my = my;
    res.nx = nx;
    res.ny = ny;
    res.tx = -ny;
    res.ty = nx;
    res.c = nx * mx + ny * my;
    res.dist = dist;
    return res;
  }

  function reflectMatrix(mx, my, nx, ny, out) {
    const m = out || [1, 0, 0, 1, 0, 0];
    const k = nx * mx + ny * my;
    const nxy2 = -2 * nx * ny;
    m[0] = 1 - 2 * nx * nx;
    m[1] = nxy2;
    m[2] = nxy2;
    m[3] = 1 - 2 * ny * ny;
    m[4] = 2 * nx * k;
    m[5] = 2 * ny * k;
    return m;
  }

  function reflectPoint(m, x, y, out) {
    const res = out || { x: 0, y: 0 };
    res.x = m[0] * x + m[2] * y + m[4];
    res.y = m[1] * x + m[3] * y + m[5];
    return res;
  }

  function pushUnique(pool, count, x, y) {
    if (count > 0) {
      const prev = pool[count - 1];
      if (Math.abs(prev.x - x) < EPS && Math.abs(prev.y - y) < EPS) return count;
    }
    if (count < pool.length) {
      pool[count].x = x;
      pool[count].y = y;
    } else {
      pool.push({ x, y });
    }
    return count + 1;
  }

  function clipRectToPool(rect, nx, ny, c, keepPositive, pool) {
    const x0 = rect.x;
    const y0 = rect.y;
    const x1 = x0 + rect.w;
    const y1 = y0 + rect.h;
    const sign = keepPositive ? 1 : -1;

    const vx0 = x0, vy0 = y0;
    const vx1 = x1, vy1 = y0;
    const vx2 = x1, vy2 = y1;
    const vx3 = x0, vy3 = y1;

    const s0 = (nx * vx0 + ny * vy0 - c) * sign;
    const s1 = (nx * vx1 + ny * vy1 - c) * sign;
    const s2 = (nx * vx2 + ny * vy2 - c) * sign;
    const s3 = (nx * vx3 + ny * vy3 - c) * sign;

    let n = 0;

    // Unrolled Sutherland-Hodgman over the 4 rectangle edges avoids per-frame allocations.
    if (s0 >= 0) n = pushUnique(pool, n, vx0, vy0);
    if ((s0 > 0 && s1 < 0) || (s0 < 0 && s1 > 0)) {
      const t = s0 / (s0 - s1);
      n = pushUnique(pool, n, vx0 + (vx1 - vx0) * t, vy0 + (vy1 - vy0) * t);
    }

    if (s1 >= 0) n = pushUnique(pool, n, vx1, vy1);
    if ((s1 > 0 && s2 < 0) || (s1 < 0 && s2 > 0)) {
      const t = s1 / (s1 - s2);
      n = pushUnique(pool, n, vx1 + (vx2 - vx1) * t, vy1 + (vy2 - vy1) * t);
    }

    if (s2 >= 0) n = pushUnique(pool, n, vx2, vy2);
    if ((s2 > 0 && s3 < 0) || (s2 < 0 && s3 > 0)) {
      const t = s2 / (s2 - s3);
      n = pushUnique(pool, n, vx2 + (vx3 - vx2) * t, vy2 + (vy3 - vy2) * t);
    }

    if (s3 >= 0) n = pushUnique(pool, n, vx3, vy3);
    if ((s3 > 0 && s0 < 0) || (s3 < 0 && s0 > 0)) {
      const t = s3 / (s3 - s0);
      n = pushUnique(pool, n, vx3 + (vx0 - vx3) * t, vy3 + (vy0 - vy3) * t);
    }

    if (n > 1) {
      const first = pool[0];
      const last = pool[n - 1];
      if (Math.abs(first.x - last.x) < EPS && Math.abs(first.y - last.y) < EPS) n--;
    }

    return n < 3 ? 0 : n;
  }

  function clipRect(rect, nx, ny, c, keepPositive) {
    if (!rect || !(rect.w > 0 && rect.h > 0)) return [];
    const pool = createPointPool(8);
    const n = clipRectToPool(rect, nx, ny, c, keepPositive, pool);
    return pool.slice(0, n);
  }

  function polygonArea(pts, len) {
    const n = len === undefined ? pts.length : len;
    if (n < 3) return 0;
    let sum = 0;
    let px = pts[n - 1].x;
    let py = pts[n - 1].y;
    for (let i = 0; i < n; i++) {
      const qx = pts[i].x;
      const qy = pts[i].y;
      sum += px * qy - qx * py;
      px = qx;
      py = qy;
    }
    return Math.abs(sum) * 0.5;
  }

  function calcProgress(rect, dir, fx) {
    if (!rect || !(rect.w > 0) || !Number.isFinite(fx)) return 0;
    const d = dir === -1 ? -1 : 1;
    const raw = d === 1
      ? (rect.x + rect.w - fx) / (2 * rect.w)
      : (fx - rect.x) / (2 * rect.w);
    return clamp(raw, 0, 1);
  }

  function fillRectPool(rect, pool) {
    pool[0].x = rect.x;
    pool[0].y = rect.y;
    pool[1].x = rect.x + rect.w;
    pool[1].y = rect.y;
    pool[2].x = rect.x + rect.w;
    pool[2].y = rect.y + rect.h;
    pool[3].x = rect.x;
    pool[3].y = rect.y + rect.h;
    return 4;
  }

  function solve(rect, dir, fx, fy, corner, out) {
    const allocated = !out;
    const res = out || createGeoScratch();
    const d = dir === -1 ? -1 : 1;

    if (!rect || !(rect.w > 0 && rect.h > 0) || !Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.w) || !Number.isFinite(rect.h)) {
      const rx = rect && Number.isFinite(rect.x) ? rect.x : 0;
      const ry = rect && Number.isFinite(rect.y) ? rect.y : 0;
      res.cornerName = corner === "top" ? "top" : "bottom";
      res.spineX = rx;
      res.progress = 0;
      res.lift = 0;
      res.corner.x = rx;
      res.corner.y = ry;
      res.finger.x = rx;
      res.finger.y = ry;
      res.fold.valid = false;
      res.fold.mx = rx;
      res.fold.my = ry;
      res.fold.nx = d;
      res.fold.ny = 0;
      res.fold.tx = 0;
      res.fold.ty = d;
      res.fold.c = d * rx;
      res.fold.dist = 0;
      res.matrix[0] = 1; res.matrix[1] = 0; res.matrix[2] = 0;
      res.matrix[3] = 1; res.matrix[4] = 0; res.matrix[5] = 0;
      res.flatLen = 0;
      res.peelLen = 0;
      res.backLen = 0;
      if (allocated) {
        res.flat = [];
        res.peel = [];
        res.back = [];
      }
      return res;
    }

    const useTop = corner === "top" ? true : corner === "bottom" ? false : (Number.isFinite(fy) ? fy < rect.y + rect.h * 0.5 : false);
    const cornerName = useTop ? "top" : "bottom";
    const spineX = d === 1 ? rect.x : rect.x + rect.w;
    const freeX = d === 1 ? rect.x + rect.w : rect.x;
    const oppX = d === 1 ? rect.x - rect.w : rect.x + 2 * rect.w;
    const cy = useTop ? rect.y : rect.y + rect.h;

    res.cornerName = cornerName;
    res.spineX = spineX;
    res.corner.x = freeX;
    res.corner.y = cy;

    clampFinger(rect, d, cornerName, fx, fy, res.finger);

    if (Math.hypot(res.finger.x - freeX, res.finger.y - cy) < 1e-6) {
      res.finger.x = freeX;
      res.finger.y = cy;
      res.progress = 0;
      res.lift = 0;
      foldLine(freeX, cy, freeX, cy, res.fold);
      res.matrix[0] = 1; res.matrix[1] = 0; res.matrix[2] = 0;
      res.matrix[3] = 1; res.matrix[4] = 0; res.matrix[5] = 0;
      res.flatLen = fillRectPool(rect, res.flat);
      res.peelLen = 0;
      res.backLen = 0;
    } else if (Math.hypot(res.finger.x - oppX, res.finger.y - cy) < 1e-6) {
      res.finger.x = oppX;
      res.finger.y = cy;
      res.progress = 1;
      res.lift = 0;
      foldLine(freeX, cy, oppX, cy, res.fold);
      reflectMatrix(res.fold.mx, res.fold.my, res.fold.nx, res.fold.ny, res.matrix);
      res.flatLen = 0;
      res.peelLen = fillRectPool(rect, res.peel);
      res.backLen = res.peelLen;
      for (let i = 0; i < res.peelLen; i++) {
        reflectPoint(res.matrix, res.peel[i].x, res.peel[i].y, res.back[i]);
      }
    } else {
      const f = foldLine(freeX, cy, res.finger.x, res.finger.y, res.fold);
      reflectMatrix(f.mx, f.my, f.nx, f.ny, res.matrix);
      res.progress = calcProgress(rect, d, res.finger.x);
      res.lift = Math.pow(Math.sin(PI * res.progress), 0.78);
      res.flatLen = clipRectToPool(rect, f.nx, f.ny, f.c, false, res.flat);
      res.peelLen = clipRectToPool(rect, f.nx, f.ny, f.c, true, res.peel);
      res.backLen = res.peelLen;
      for (let i = 0; i < res.peelLen; i++) {
        reflectPoint(res.matrix, res.peel[i].x, res.peel[i].y, res.back[i]);
      }
    }

    if (allocated) {
      res.flat = res.flat.slice(0, res.flatLen);
      res.peel = res.peel.slice(0, res.peelLen);
      res.back = res.back.slice(0, res.backLen);
    }
    return res;
  }

  const geo = {
    clampFinger,
    foldLine,
    clipRect,
    reflectMatrix,
    reflectPoint,
    polygonArea,
    progress: calcProgress,
    solve
  };

  function isDarkCssColor(css) {
    if (typeof css !== "string") return false;
    const s = css.trim().toLowerCase();
    if (!s) return false;
    if (s === "black") return true;
    if (s === "white") return false;
    let r = 255, g = 255, b = 255;
    if (s[0] === "#") {
      if (s.length === 4 || s.length === 5) {
        r = parseInt(s[1] + s[1], 16);
        g = parseInt(s[2] + s[2], 16);
        b = parseInt(s[3] + s[3], 16);
      } else if (s.length === 7 || s.length === 9) {
        r = parseInt(s.slice(1, 3), 16);
        g = parseInt(s.slice(3, 5), 16);
        b = parseInt(s.slice(5, 7), 16);
      } else {
        return false;
      }
    } else if (s.startsWith("rgb")) {
      const m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
      if (!m) return false;
      r = parseFloat(m[1]);
      g = parseFloat(m[2]);
      b = parseFloat(m[3]);
    } else {
      return false;
    }
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.38;
  }

  function imgOf(item) {
    if (!item) return null;
    return item.img !== undefined ? item.img : item;
  }

  function tracePoly(ctx, pts, len) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < len; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function clipHalfPlane(ctx, mx, my, nx, ny, keepNeg, extent) {
    const tx = -ny;
    const ty = nx;
    const s = keepNeg ? -1 : 1;
    const ex = tx * extent;
    const ey = ty * extent;
    const dx = nx * s * extent;
    const dy = ny * s * extent;
    ctx.beginPath();
    ctx.moveTo(mx - ex, my - ey);
    ctx.lineTo(mx + ex, my + ey);
    ctx.lineTo(mx + ex + dx, my + ey + dy);
    ctx.lineTo(mx - ex + dx, my - ey + dy);
    ctx.closePath();
    ctx.clip();
  }

  function drawSlot(ctx, slot) {
    if (!slot || !slot.img || !slot.rect) return;
    const r = slot.rect;
    if (r.w > 0 && r.h > 0) ctx.drawImage(slot.img, r.x, r.y, r.w, r.h);
  }

  function drawClippedSlot(ctx, slot, pts, len) {
    if (!slot || !slot.img || !slot.rect || len < 3) return;
    const r = slot.rect;
    if (!(r.w > 0 && r.h > 0)) return;
    ctx.save();
    tracePoly(ctx, pts, len);
    ctx.clip();
    ctx.drawImage(slot.img, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  function drawBackShadows(ctx, g, leafRect, stageW, stageH, shadeCfg, clipMinX) {
    const lift = g.lift;
    const len = g.backLen;
    if (lift <= 0.002 || len < 3 || !g.fold.valid) return;

    const pts = g.back;
    const f = g.fold;
    const strength = shadeCfg.strength;
    const dropW = clamp(leafRect.w * 0.095, 10, 34) * lift;
    const frontShadeW = clamp(leafRect.w * 0.08, 8, 28) * lift;

    let cx = 0, cy = 0;
    for (let i = 0; i < len; i++) {
      cx += pts[i].x;
      cy += pts[i].y;
    }
    cx /= len;
    cy /= len;

    ctx.save();
    if (clipMinX !== null) {
      ctx.beginPath();
      ctx.rect(clipMinX, 0, Math.max(0, stageW - clipMinX), stageH);
      ctx.clip();
    }
    clipHalfPlane(ctx, f.mx, f.my, f.nx, f.ny, true, Math.max(stageW, stageH) * 2.5);

    // Subtle darkening on the flat front approaching the fold.
    if (g.flatLen >= 3) {
      ctx.save();
      tracePoly(ctx, g.flat, g.flatLen);
      ctx.clip();
      const gFront = ctx.createLinearGradient(
        f.mx, f.my,
        f.mx - f.nx * frontShadeW, f.my - f.ny * frontShadeW
      );
      gFront.addColorStop(0, "rgba(0,0,0," + Math.min(0.45, 0.2 * lift * strength).toFixed(3) + ")");
      gFront.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gFront;
      ctx.fillRect(leafRect.x - 2, leafRect.y - 2, leafRect.w + 4, leafRect.h + 4);
      ctx.restore();
    }

    const a0 = Math.min(0.42, 0.23 * lift * strength);
    const a1 = Math.min(0.18, 0.08 * lift * strength);
    const s0 = "rgba(0,0,0," + a0.toFixed(3) + ")";
    const s1 = "rgba(0,0,0," + a1.toFixed(3) + ")";

    // Edge-extruded quads + vertex puffs give a soft drop shadow without expensive shadowBlur.
    for (let i = 0; i < len; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % len];
      const d0 = Math.abs(f.nx * p0.x + f.ny * p0.y - f.c);
      const d1 = Math.abs(f.nx * p1.x + f.ny * p1.y - f.c);
      if (d0 < 0.75 && d1 < 0.75) continue;

      const ex = p1.x - p0.x;
      const ey = p1.y - p0.y;
      const elen = Math.hypot(ex, ey);
      if (elen < 0.5) continue;

      let ox = -ey / elen;
      let oy = ex / elen;
      const emx = (p0.x + p1.x) * 0.5;
      const emy = (p0.y + p1.y) * 0.5;
      if (ox * (emx - cx) + oy * (emy - cy) < 0) {
        ox = -ox;
        oy = -oy;
      }

      const grad = ctx.createLinearGradient(p0.x, p0.y, p0.x + ox * dropW, p0.y + oy * dropW);
      grad.addColorStop(0, s0);
      grad.addColorStop(0.45, s1);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p1.x + ox * dropW, p1.y + oy * dropW);
      ctx.lineTo(p0.x + ox * dropW, p0.y + oy * dropW);
      ctx.closePath();
      ctx.fill();

      if (d0 >= 1) {
        const rg = ctx.createRadialGradient(p0.x, p0.y, 0, p0.x, p0.y, dropW);
        rg.addColorStop(0, s0);
        rg.addColorStop(0.45, s1);
        rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, dropW, 0, PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawUnderShadow(ctx, g, leafRect, shadeCfg) {
    const lift = g.lift;
    if (lift <= 0.002 || g.peelLen < 3 || !g.fold.valid) return;
    const f = g.fold;
    const strength = shadeCfg.strength;
    const shadowW = clamp(leafRect.w * 0.22, 16, 68) * (0.25 + 0.75 * lift);

    ctx.save();
    tracePoly(ctx, g.peel, g.peelLen);
    ctx.clip();
    const grad = ctx.createLinearGradient(
      f.mx, f.my,
      f.mx + f.nx * shadowW, f.my + f.ny * shadowW
    );
    grad.addColorStop(0, "rgba(0,0,0," + Math.min(0.58, 0.36 * lift * strength).toFixed(3) + ")");
    grad.addColorStop(0.32, "rgba(0,0,0," + Math.min(0.3, 0.16 * lift * strength).toFixed(3) + ")");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(leafRect.x - 2, leafRect.y - 2, leafRect.w + 4, leafRect.h + 4);
    ctx.restore();
  }

  function drawCurledBackContent(ctx, g, leafRect, frontSlot, backSlot, shadeCfg) {
    const f = g.fold;
    const m = g.matrix;
    const lift = g.lift;
    const strength = shadeCfg.strength;

    tracePoly(ctx, g.back, g.backLen);
    ctx.clip();

    ctx.save();
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (backSlot && backSlot.img) {
      // Horizontal flip before fold reflection makes the reverse side right-reading.
      ctx.translate(leafRect.x + leafRect.w, leafRect.y);
      ctx.scale(-1, 1);
      ctx.drawImage(backSlot.img, 0, 0, leafRect.w, leafRect.h);
    } else {
      ctx.fillStyle = shadeCfg.paper;
      ctx.fillRect(leafRect.x, leafRect.y, leafRect.w, leafRect.h);
      if (frontSlot && frontSlot.img) {
        ctx.save();
        ctx.globalAlpha = 0.1;
        ctx.drawImage(frontSlot.img, leafRect.x, leafRect.y, leafRect.w, leafRect.h);
        ctx.restore();
      }
    }
    ctx.restore();

    if (lift > 0.002) {
      const curlW = clamp(leafRect.w * 0.17, 20, 76) * (0.38 + 0.62 * lift);
      const grad = ctx.createLinearGradient(
        f.mx, f.my,
        f.mx - f.nx * curlW, f.my - f.ny * curlW
      );
      const creaseA = Math.min(0.42, 0.22 * lift * strength);
      const hiA = Math.min(0.72, (shadeCfg.dark ? 0.62 : 0.54) * lift);
      const slopeA = Math.min(0.32, 0.16 * lift * strength);
      grad.addColorStop(0, "rgba(0,0,0," + creaseA.toFixed(3) + ")");
      grad.addColorStop(0.08, "rgba(255,255,255," + hiA.toFixed(3) + ")");
      grad.addColorStop(0.24, "rgba(255,255,255," + (hiA * 0.18).toFixed(3) + ")");
      grad.addColorStop(0.5, "rgba(0,0,0," + slopeA.toFixed(3) + ")");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      tracePoly(ctx, g.back, g.backLen);
      ctx.fill();

      ctx.strokeStyle = shadeCfg.dark
        ? "rgba(255,255,255," + (0.14 * lift).toFixed(3) + ")"
        : "rgba(0,0,0," + (0.1 * lift).toFixed(3) + ")";
      ctx.lineWidth = 1;
      tracePoly(ctx, g.back, g.backLen);
      ctx.stroke();
    }
  }

  function drawCurledBack(ctx, g, leafRect, frontSlot, backSlot, stageW, stageH, shadeCfg, single, fadeLeft) {
    if (g.backLen < 3 || !g.fold.valid) return;

    if (!single) {
      ctx.save();
      drawCurledBackContent(ctx, g, leafRect, frontSlot, backSlot, shadeCfg);
      ctx.restore();
      return;
    }

    const spineX = leafRect.x;
    ctx.save();
    ctx.beginPath();
    ctx.rect(spineX, 0, Math.max(0, stageW - spineX), stageH);
    ctx.clip();
    drawCurledBackContent(ctx, g, leafRect, frontSlot, backSlot, shadeCfg);
    ctx.restore();
  }

  function drawDropShadowBox(ctx, w, h, offsetX, offsetY, spread, alpha) {
    if (alpha <= 0.002 || spread <= 0.5) return;
    const a0 = "rgba(0,0,0," + alpha.toFixed(3) + ")";
    const a1 = "rgba(0,0,0," + (alpha * 0.35).toFixed(3) + ")";

    ctx.save();
    ctx.translate(offsetX, offsetY);

    ctx.fillStyle = "rgba(0,0,0," + (alpha * 0.72).toFixed(3) + ")";
    ctx.fillRect(0, 0, w, h);

    let g = ctx.createLinearGradient(0, 0, 0, -spread);
    g.addColorStop(0, a0); g.addColorStop(0.45, a1); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, -spread, w, spread);

    g = ctx.createLinearGradient(0, h, 0, h + spread);
    g.addColorStop(0, a0); g.addColorStop(0.45, a1); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, h, w, spread);

    g = ctx.createLinearGradient(0, 0, -spread, 0);
    g.addColorStop(0, a0); g.addColorStop(0.45, a1); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-spread, 0, spread, h);

    g = ctx.createLinearGradient(w, 0, w + spread, 0);
    g.addColorStop(0, a0); g.addColorStop(0.45, a1); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(w, 0, spread, h);

    const corners = [
      [0, 0, -spread, -spread],
      [w, 0, w, -spread],
      [w, h, w, h],
      [0, h, -spread, h]
    ];
    for (let i = 0; i < 4; i++) {
      const c = corners[i];
      const rg = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], spread);
      rg.addColorStop(0, a0);
      rg.addColorStop(0.45, a1);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(c[2], c[3], spread, spread);
    }

    ctx.restore();
  }

  function create(config) {
    const cfg = config || {};
    const stage = cfg.stage;
    const dprFn = typeof cfg.dpr === "function"
      ? cfg.dpr
      : () => (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    const reducedFn = typeof cfg.reduced === "function" ? cfg.reduced : () => false;
    const shadeOpt = cfg.shade;

    let overlay = null;
    let ctx = null;
    let stageW = 0;
    let stageH = 0;
    let scale = 1;
    let active = null;
    let rafId = 0;
    let clock = 1;
    let lastNow = 0;
    let running = false;
    let visBound = false;

    const mainGeo = createGeoScratch();
    const riffleGeos = [
      createGeoScratch(),
      createGeoScratch(),
      createGeoScratch(),
      createGeoScratch(),
      createGeoScratch()
    ];

    function isHidden() {
      return typeof document !== "undefined" && document.hidden === true;
    }

    function isReduced() {
      return Boolean(reducedFn());
    }

    function readShade(desk) {
      const raw = typeof shadeOpt === "function" ? shadeOpt() : shadeOpt;
      let dark = isDarkCssColor(desk);
      let strength = 1;
      let paper = "#f8f6f0";
      if (typeof raw === "boolean") {
        dark = raw;
      } else if (typeof raw === "number" && Number.isFinite(raw)) {
        strength = clamp(raw, 0.25, 2.5);
      } else if (raw && typeof raw === "object") {
        if (typeof raw.dark === "boolean") dark = raw.dark;
        if (typeof raw.strength === "number" && Number.isFinite(raw.strength)) strength = clamp(raw.strength, 0.25, 2.5);
        if (typeof raw.paper === "string") paper = raw.paper;
      }
      if (dark) strength *= 1.38;
      return { dark, strength, paper };
    }

    function onVisibilityChange() {
      if (isHidden() && active) stop();
    }

    function attachVis() {
      if (!visBound && typeof document !== "undefined" && document.addEventListener) {
        document.addEventListener("visibilitychange", onVisibilityChange);
        visBound = true;
      }
    }

    function detachVis() {
      if (visBound && typeof document !== "undefined" && document.removeEventListener) {
        document.removeEventListener("visibilitychange", onVisibilityChange);
        visBound = false;
      }
    }

    function prepareOverlay(fallbackRect) {
      if (!stage || typeof document === "undefined") return false;
      if (!overlay) {
        overlay = document.createElement("canvas");
        overlay.style.position = "absolute";
        overlay.style.left = "0";
        overlay.style.top = "0";
        overlay.style.pointerEvents = "none";
        overlay.style.zIndex = "1000";
        overlay.style.display = "none";
        stage.appendChild(overlay);
        ctx = overlay.getContext("2d");
      }
      if (!ctx) return false;

      // Read layout once at animation start so the frame loop performs zero layout reads.
      stageW = stage.clientWidth || (fallbackRect ? Math.ceil(fallbackRect.x + fallbackRect.w) : 1);
      stageH = stage.clientHeight || (fallbackRect ? Math.ceil(fallbackRect.y + fallbackRect.h) : 1);
      scale = Math.max(1, Number(dprFn()) || 1);

      const pw = Math.max(1, Math.round(stageW * scale));
      const ph = Math.max(1, Math.round(stageH * scale));
      if (overlay.width !== pw) overlay.width = pw;
      if (overlay.height !== ph) overlay.height = ph;
      overlay.style.width = stageW + "px";
      overlay.style.height = stageH + "px";
      overlay.style.display = "block";
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      return true;
    }

    function hideOverlay() {
      if (overlay) {
        overlay.style.display = "none";
        overlay.width = 0;
        overlay.height = 0;
      }
    }

    function cancelRaf() {
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
    }

    function scheduleFrame() {
      if (rafId || !active) return;
      if (!running) lastNow = 0;
      running = true;
      rafId = requestAnimationFrame(onFrame);
    }

    function finishActive(overrideValue) {
      if (!active) return;
      const task = active;
      active = null;
      running = false;
      cancelRaf();
      detachVis();
      hideOverlay();
      const val = overrideValue !== undefined ? overrideValue : task.finalValue();
      task.resolve(val);
    }

    function stop() {
      finishActive();
    }

    function onFrame(now) {
      rafId = 0;
      if (!active) return;
      if (isHidden()) {
        stop();
        return;
      }
      clock += lastNow ? Math.min(now - lastNow, 34) : 0;
      lastNow = now;
      let keepGoing = false;
      try {
        keepGoing = active.tick(clock);
      } catch (e) {
        running = false;
        finishActive();
        return;
      }
      if (keepGoing && active) {
        scheduleFrame();
        return;
      }
      running = false;
      if (!keepGoing && active && active.autoFinish) finishActive();
    }

    function clearDesk(desk) {
      if (desk) {
        ctx.fillStyle = desk;
        ctx.fillRect(0, 0, stageW, stageH);
      } else {
        ctx.clearRect(0, 0, stageW, stageH);
      }
    }

    function renderSingleTurn(g, state) {
      clearDesk(state.desk);

      const single = state.single;
      const singleBack = state.singleBack;
      const leafRect = state.leafRect;
      const frontSlot = state.frontSlot;
      const underSlot = state.underSlot;
      const backSlot = state.backSlot;
      const staticSlot = state.staticSlot;
      const shadeCfg = state.shadeCfg;

      if (!single && staticSlot) drawSlot(ctx, staticSlot);

      if (underSlot) drawSlot(ctx, underSlot);
      if (g.flatLen >= 3) drawClippedSlot(ctx, frontSlot, g.flat, g.flatLen);

      drawUnderShadow(ctx, g, leafRect, shadeCfg);

      const fadeLeft = single ? clamp((1 - g.progress) / 0.2, 0, 1) : 1;
      const shadowMinX = single && fadeLeft <= 0.002 ? leafRect.x : null;

      if (single && fadeLeft < 0.999 && fadeLeft > 0.002) {
        drawBackShadows(ctx, g, leafRect, stageW, stageH, shadeCfg, leafRect.x);
        ctx.save();
        ctx.globalAlpha = fadeLeft;
        ctx.beginPath();
        ctx.rect(0, 0, leafRect.x, stageH);
        ctx.clip();
        drawBackShadows(ctx, g, leafRect, stageW, stageH, shadeCfg, null);
        ctx.restore();
      } else {
        drawBackShadows(ctx, g, leafRect, stageW, stageH, shadeCfg, shadowMinX);
      }

      drawCurledBack(ctx, g, leafRect, frontSlot, backSlot, stageW, stageH, shadeCfg, single, fadeLeft);

      if (singleBack && g.progress >= 1 - 1e-6 && underSlot) {
        // Already exact: flatLen is 0, fadeLeft is 0, underSlot fills leafRect.
      }
    }

    function setupTurnState(opts) {
      const dir = opts.dir === -1 ? -1 : 1;
      const single = Boolean(opts.single);
      const singleBack = single && dir === -1;
      const from = opts.from || {};
      const to = opts.to || {};
      const desk = opts.desk || "";
      const shadeCfg = readShade(desk);

      let leafRect, frontSlot, underSlot, backSlot, staticSlot, geoDir;
      if (single) {
        if (singleBack) {
          frontSlot = to.right || null;
          underSlot = from.right || null;
          backSlot = null;
          staticSlot = null;
          leafRect = (frontSlot && frontSlot.rect) || (underSlot && underSlot.rect) || { x: 0, y: 0, w: 0, h: 0 };
          geoDir = 1;
        } else {
          frontSlot = from.right || null;
          underSlot = to.right || null;
          backSlot = null;
          staticSlot = null;
          leafRect = (frontSlot && frontSlot.rect) || (underSlot && underSlot.rect) || { x: 0, y: 0, w: 0, h: 0 };
          geoDir = 1;
        }
      } else {
        if (dir === 1) {
          frontSlot = from.right || null;
          underSlot = to.right || null;
          backSlot = opts.back !== undefined ? opts.back : (to.left || null);
          staticSlot = from.left || null;
          leafRect = (frontSlot && frontSlot.rect) || (underSlot && underSlot.rect) || { x: 0, y: 0, w: 0, h: 0 };
          geoDir = 1;
        } else {
          frontSlot = from.left || null;
          underSlot = to.left || null;
          backSlot = opts.back !== undefined ? opts.back : (to.right || null);
          staticSlot = from.right || null;
          leafRect = (frontSlot && frontSlot.rect) || (underSlot && underSlot.rect) || { x: 0, y: 0, w: 0, h: 0 };
          geoDir = -1;
        }
      }

      const corner = (typeof opts.y === "number" && Number.isFinite(opts.y))
        ? (opts.y < leafRect.y + leafRect.h * 0.5 ? "top" : "bottom")
        : "bottom";

      const freeX = geoDir === 1 ? leafRect.x + leafRect.w : leafRect.x;
      const oppX = geoDir === 1 ? leafRect.x - leafRect.w : leafRect.x + 2 * leafRect.w;
      const cornerY = corner === "top" ? leafRect.y : leafRect.y + leafRect.h;

      return {
        dir,
        geoDir,
        single,
        singleBack,
        desk,
        shadeCfg,
        leafRect,
        frontSlot,
        underSlot,
        backSlot,
        staticSlot,
        corner,
        freeX,
        oppX,
        cornerY
      };
    }

    function turn(options) {
      stop();
      const opts = options || {};
      if (isReduced() || isHidden()) {
        const done = Promise.resolve(true);
        return {
          move() {},
          end() {},
          cancel() {},
          get progress() { return 1; },
          done
        };
      }

      const st = setupTurnState(opts);
      if (!(st.leafRect.w > 0 && st.leafRect.h > 0) || !prepareOverlay(st.leafRect)) {
        const done = Promise.resolve(true);
        return {
          move() {},
          end() {},
          cancel() {},
          get progress() { return 1; },
          done
        };
      }

      let rawFx = st.singleBack ? st.oppX : st.freeX;
      let rawFy = st.cornerY;
      let dirty = true;
      let phase = "drag";
      let targetTurned = false;
      let settleStart = 0;
      let settleDur = 300;
      let sx = rawFx;
      let sy = rawFy;
      let ex = rawFx;
      let ey = rawFy;
      let arcH = 0;
      let currentProgress = 0;

      geo.solve(st.leafRect, st.geoDir, rawFx, rawFy, st.corner, mainGeo);
      currentProgress = st.singleBack ? 1 - mainGeo.progress : mainGeo.progress;

      let resolveDone;
      const done = new Promise((r) => { resolveDone = r; });

      const task = {
        autoFinish: false,
        resolve: resolveDone,
        finalValue() {
          return phase === "settle" ? targetTurned : currentProgress > (opts.near || 0.32);
        },
        tick(now) {
          if (phase === "drag") {
            if (!dirty) return false;
            dirty = false;
            geo.solve(st.leafRect, st.geoDir, rawFx, rawFy, st.corner, mainGeo);
            currentProgress = st.singleBack ? 1 - mainGeo.progress : mainGeo.progress;
            renderSingleTurn(mainGeo, st);
            return false;
          }

          if (settleStart === 0) settleStart = now;
          const elapsed = now - settleStart;
          const t = clamp(elapsed / settleDur, 0, 1);
          const u = easeOutSpring(t);
          const liftSign = st.corner === "bottom" ? -1 : 1;
          const fx = lerp(sx, ex, u);
          const fy = lerp(sy, ey, u) + liftSign * arcH * Math.sin(PI * u);

          geo.solve(st.leafRect, st.geoDir, fx, fy, st.corner, mainGeo);
          currentProgress = st.singleBack ? 1 - mainGeo.progress : mainGeo.progress;
          renderSingleTurn(mainGeo, st);

          if (t >= 1) {
            finishActive(targetTurned);
            return false;
          }
          return true;
        }
      };

      active = task;
      attachVis();
      scheduleFrame();

      return {
        move(x, y) {
          if (active !== task || phase !== "drag") return;
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;
          rawFx = st.singleBack ? (2 * x - st.leafRect.x - st.leafRect.w) : x;
          rawFy = y;
          geo.solve(st.leafRect, st.geoDir, rawFx, rawFy, st.corner, mainGeo);
          currentProgress = st.singleBack ? 1 - mainGeo.progress : mainGeo.progress;
          dirty = true;
          scheduleFrame();
        },
        end(vx) {
          if (active !== task || phase !== "drag") return false;
          const v = Number.isFinite(vx) ? vx : 0;
          const flickInDir = (st.dir === 1 ? -v : v) > 0.35;
          targetTurned = currentProgress > (opts.near || 0.32) || flickInDir;

          geo.solve(st.leafRect, st.geoDir, rawFx, rawFy, st.corner, mainGeo);
          sx = mainGeo.finger.x;
          sy = mainGeo.finger.y;

          const toEnd = st.singleBack ? !targetTurned : targetTurned;
          ex = toEnd ? st.oppX : st.freeX;
          ey = st.cornerY;

          const remaining = targetTurned ? (1 - currentProgress) : currentProgress;
          if (remaining < 0.002) {
            finishActive(targetTurned);
            return targetTurned;
          }

          const boost = Math.min(0.25, Math.abs(v) * 0.08);
          settleDur = clamp((360 + 320 * remaining) * (1 - boost), 380, 660);
          arcH = Math.min(st.leafRect.h * 0.14, 92) * clamp(remaining * 1.15, 0.2, 1);
          arcH = Math.min(arcH, Math.abs(ex - sx) * (targetTurned ? 0.3 : 0.05));
          settleStart = 0;
          phase = "settle";
          scheduleFrame();
          return targetTurned;
        },
        cancel() {
          if (active !== task) return;
          finishActive(phase === "settle" ? targetTurned : false);
        },
        get progress() {
          return currentProgress;
        },
        done
      };
    }

    function play(options) {
      stop();
      const opts = options || {};
      if (isReduced() || isHidden()) return Promise.resolve(true);

      const st = setupTurnState(opts);
      if (!(st.leafRect.w > 0 && st.leafRect.h > 0) || !prepareOverlay(st.leafRect)) {
        return Promise.resolve(true);
      }

      const dur = 680;
      const sx = st.singleBack ? st.oppX : st.freeX;
      const ex = st.singleBack ? st.freeX : st.oppX;
      const cy = st.cornerY;
      const liftSign = st.corner === "bottom" ? -1 : 1;
      const arcH = Math.min(st.leafRect.h * 0.17, 108);
      let start = 0;

      return new Promise((resolve) => {
        active = {
          autoFinish: true,
          resolve,
          finalValue() { return true; },
          tick(now) {
            if (start === 0) start = now;
            const t = clamp((now - start) / dur, 0, 1);
            const u = playCurve(t);
            const fx = lerp(sx, ex, u);
            const fy = cy + liftSign * arcH * Math.sin(PI * u);
            geo.solve(st.leafRect, st.geoDir, fx, fy, st.corner, mainGeo);
            renderSingleTurn(mainGeo, st);
            return t < 1;
          }
        };
        attachVis();
        scheduleFrame();
      });
    }

    function normalizeRiffleSteps(list, opts) {
      if (!Array.isArray(list) || list.length === 0) return [];
      const dir = opts.dir === -1 ? -1 : 1;
      const single = Boolean(opts.single);
      const raw = [];

      if (list[0] && (list[0].from || list[0].to)) {
        for (let i = 0; i < list.length; i++) {
          raw.push(setupTurnState({
            dir,
            single,
            from: list[i].from,
            to: list[i].to,
            back: list[i].back,
            desk: opts.desk,
            y: opts.y
          }));
        }
      } else if (list[0] && list[0].img && list[0].rect) {
        for (let i = 0; i < list.length - 1; i++) {
          raw.push(setupTurnState({
            dir,
            single: true,
            from: { right: list[i] },
            to: { right: list[i + 1] },
            back: null,
            desk: opts.desk,
            y: opts.y
          }));
        }
      } else {
        for (let i = 0; i < list.length - 1; i++) {
          const from = list[i];
          const to = list[i + 1];
          const back = single ? null : (dir === 1 ? (to.left || null) : (to.right || null));
          raw.push(setupTurnState({
            dir,
            single,
            from,
            to,
            back,
            desk: opts.desk,
            y: opts.y
          }));
        }
      }

      if (raw.length <= 5) return raw;
      const picked = [];
      for (let i = 0; i < 5; i++) {
        const idx = Math.round((i * (raw.length - 1)) / 4);
        picked.push(raw[idx]);
      }
      return picked;
    }

    function riffle(list, options) {
      stop();
      const opts = options || {};
      if (isReduced() || isHidden()) return Promise.resolve();

      const steps = normalizeRiffleSteps(list, opts);
      if (steps.length === 0) return Promise.resolve();

      const first = steps[0];
      const last = steps[steps.length - 1];
      if (!(first.leafRect.w > 0 && first.leafRect.h > 0) || !prepareOverlay(first.leafRect)) {
        return Promise.resolve();
      }

      const count = steps.length;
      const totalDur = count <= 1 ? 360 : count === 2 ? 440 : count === 3 ? 520 : count === 4 ? 580 : 640;
      const leafDur = Math.min(320, Math.round(totalDur * 0.56));
      const stagger = count > 1 ? (totalDur - leafDur) / (count - 1) : 0;
      const desk = opts.desk || "";
      const shadeCfg = first.shadeCfg;
      const single = first.single;
      const singleBack = first.singleBack;
      let start = 0;

      const leafT = new Float64Array(count);

      return new Promise((resolve) => {
        active = {
          autoFinish: true,
          resolve,
          finalValue() { return undefined; },
          tick(now) {
            if (start === 0) start = now;
            const elapsed = now - start;
            const doneAll = elapsed >= totalDur;

            clearDesk(desk);

            for (let i = 0; i < count; i++) {
              const st = steps[i];
              const local = clamp((elapsed - i * stagger) / leafDur, 0, 1);
              leafT[i] = local;
              if (local > 0 && local < 1) {
                const u = playCurve(local);
                const sx = st.singleBack ? st.oppX : st.freeX;
                const ex = st.singleBack ? st.freeX : st.oppX;
                const liftSign = st.corner === "bottom" ? -1 : 1;
                const arcH = Math.min(st.leafRect.h * 0.13, 82);
                const fx = lerp(sx, ex, u);
                const fy = st.cornerY + liftSign * arcH * Math.sin(PI * u);
                geo.solve(st.leafRect, st.geoDir, fx, fy, st.corner, riffleGeos[i]);
              }
            }

            if (singleBack) {
              // In single-mode backward, each leaf lands on top of the previous one.
              let baseSlot = first.underSlot;
              for (let i = 0; i < count; i++) {
                if (leafT[i] >= 1) baseSlot = steps[i].frontSlot;
              }
              drawSlot(ctx, baseSlot);

              for (let i = 0; i < count; i++) {
                const t = leafT[i];
                if (t <= 0 || t >= 1) continue;
                const st = steps[i];
                const g = riffleGeos[i];
                const fadeLeft = clamp((1 - g.progress) / 0.2, 0, 1);
                if (g.flatLen >= 3) drawClippedSlot(ctx, st.frontSlot, g.flat, g.flatLen);
                drawUnderShadow(ctx, g, st.leafRect, shadeCfg);
                drawBackShadows(ctx, g, st.leafRect, stageW, stageH, shadeCfg, fadeLeft <= 0.002 ? st.leafRect.x : null);
                drawCurledBack(ctx, g, st.leafRect, st.frontSlot, null, stageW, stageH, shadeCfg, true, fadeLeft);
              }
            } else {
              // Destination side shows the latest finished leaf (or initial static side).
              if (!single) {
                let destSlot = first.staticSlot;
                for (let i = 0; i < count; i++) {
                  if (leafT[i] >= 1) destSlot = steps[i].backSlot;
                }
                drawSlot(ctx, destSlot);
              }

              // Origin side starts with the deepest revealed page, then earlier leaves on top.
              let unstarted = -1;
              for (let i = 0; i < count; i++) {
                if (leafT[i] <= 0) { unstarted = i; break; }
              }
              if (unstarted >= 0) {
                drawSlot(ctx, steps[unstarted].frontSlot);
              } else {
                drawSlot(ctx, last.underSlot);
              }

              // Draw unpeeled flat parts from deepest active leaf up to topmost.
              for (let i = count - 1; i >= 0; i--) {
                const t = leafT[i];
                if (t <= 0 || t >= 1) continue;
                const st = steps[i];
                const g = riffleGeos[i];
                if (g.flatLen >= 3) drawClippedSlot(ctx, st.frontSlot, g.flat, g.flatLen);
                drawUnderShadow(ctx, g, st.leafRect, shadeCfg);
              }

              // Draw folded backs from earliest active leaf up to latest (stacking on destination side).
              for (let i = 0; i < count; i++) {
                const t = leafT[i];
                if (t <= 0 || t >= 1) continue;
                const st = steps[i];
                const g = riffleGeos[i];
                const fadeLeft = single ? clamp((1 - g.progress) / 0.2, 0, 1) : 1;
                drawBackShadows(ctx, g, st.leafRect, stageW, stageH, shadeCfg, single && fadeLeft <= 0.002 ? st.leafRect.x : null);
                drawCurledBack(ctx, g, st.leafRect, st.frontSlot, st.backSlot, stageW, stageH, shadeCfg, single, fadeLeft);
              }
            }

            return !doneAll;
          }
        };
        attachVis();
        scheduleFrame();
      });
    }

    function remove(options) {
      stop();
      const opts = options || {};
      if (isReduced() || isHidden()) return Promise.resolve();

      const page = opts.page;
      const next = opts.next || null;
      const desk = opts.desk || "";
      if (!page || !page.img || !page.rect || !(page.rect.w > 0 && page.rect.h > 0)) {
        return Promise.resolve();
      }
      if (!prepareOverlay(page.rect)) return Promise.resolve();

      const r = page.rect;
      const shadeCfg = readShade(desk);
      const dur = 520;
      const segs = 28;
      const tearX = new Float32Array(segs + 1);

      // Deterministic seeded jagged tear along the spine edge.
      let seed = ((Math.round(r.w * 13) ^ Math.round(r.h * 29) ^ (page.img.width || 7) * 97) >>> 0) || 1337;
      for (let i = 0; i <= segs; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const n = (seed >>> 16) / 65535;
        const endFade = Math.sin((i / segs) * PI);
        tearX[i] = (0.5 + n * 5.2) * (0.35 + 0.65 * endFade);
      }

      let start = 0;

      return new Promise((resolve) => {
        active = {
          autoFinish: true,
          resolve,
          finalValue() { return undefined; },
          tick(now) {
            if (start === 0) start = now;
            const t = clamp((now - start) / dur, 0, 1);

            clearDesk(desk);
            if (next) drawSlot(ctx, next);

            const tearP = easeInOutCubic(clamp(t / 0.44, 0, 1));
            const fallP = clamp((t - 0.34) / 0.66, 0, 1);
            const fallEase = fallP * fallP;
            const liftP = Math.sin(PI * clamp(t / 0.62, 0, 1));
            const alpha = 1 - easeInQuad(clamp((t - 0.5) / 0.5, 0, 1));

            const dx = tearP * 14 + fallEase * (r.w * 0.24);
            const dy = -liftP * 10 + fallEase * (r.h * 0.36);
            const angle = tearP * 0.055 + fallEase * 0.22;
            const sc = 1 + liftP * 0.025 - fallEase * 0.03;

            const tearY = tearP * r.h;

            if (alpha > 0.002) {
              ctx.save();
              ctx.globalAlpha = alpha;
              // Pivot near the lower spine while tearing top-down, then drift outward as it falls.
              const px = r.x;
              const py = r.y + r.h;
              ctx.translate(px + dx, py + dy);
              ctx.rotate(angle);
              ctx.scale(sc, sc);
              ctx.translate(-px, -py);

              const shAlpha = Math.min(0.38, (0.08 + 0.22 * liftP + 0.1 * tearP) * shadeCfg.strength);
              const shSpread = 6 + 22 * liftP + 10 * fallEase;
              ctx.save();
              ctx.translate(r.x, r.y);
              drawDropShadowBox(ctx, r.w, r.h, 6 * liftP + 8 * fallEase, 8 * liftP + 14 * fallEase, shSpread, shAlpha);
              ctx.restore();

              ctx.beginPath();
              ctx.moveTo(r.x + (tearP > 0 ? tearX[0] : 0), r.y);
              ctx.lineTo(r.x + r.w, r.y);
              ctx.lineTo(r.x + r.w, r.y + r.h);
              ctx.lineTo(r.x + (tearP >= 1 ? tearX[segs] : 0), r.y + r.h);
              for (let i = segs; i >= 0; i--) {
                const sy = (i / segs) * r.h;
                const sx = sy <= tearY ? tearX[i] : 0;
                ctx.lineTo(r.x + sx, r.y + sy);
              }
              ctx.closePath();

              ctx.save();
              ctx.clip();
              ctx.drawImage(page.img, r.x, r.y, r.w, r.h);
              ctx.restore();

              if (tearP > 0.01) {
                ctx.beginPath();
                let started = false;
                for (let i = 0; i <= segs; i++) {
                  const sy = (i / segs) * r.h;
                  if (sy > tearY) break;
                  const sx = r.x + tearX[i];
                  if (!started) {
                    ctx.moveTo(sx, r.y + sy);
                    started = true;
                  } else {
                    ctx.lineTo(sx, r.y + sy);
                  }
                }
                ctx.strokeStyle = shadeCfg.dark ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.18)";
                ctx.lineWidth = 1.25;
                ctx.stroke();
              }

              ctx.restore();
            }

            return t < 1;
          }
        };
        attachVis();
        scheduleFrame();
      });
    }

    function insert(options) {
      stop();
      const opts = options || {};
      if (isReduced() || isHidden()) return Promise.resolve();

      const page = opts.page;
      const under = opts.under || null;
      const desk = opts.desk || "";
      if (!page || !page.img || !page.rect || !(page.rect.w > 0 && page.rect.h > 0)) {
        return Promise.resolve();
      }
      if (!prepareOverlay(page.rect)) return Promise.resolve();

      const r = page.rect;
      const shadeCfg = readShade(desk);
      const dur = 380;
      let start = 0;

      return new Promise((resolve) => {
        active = {
          autoFinish: true,
          resolve,
          finalValue() { return undefined; },
          tick(now) {
            if (start === 0) start = now;
            const t = clamp((now - start) / dur, 0, 1);
            const u = 1 - Math.pow(1 - t, 3.1);
            const rem = 1 - u;

            clearDesk(desk);
            if (under) {
              if (under.img && under.rect) {
                drawSlot(ctx, under);
              } else {
                if (under.left) drawSlot(ctx, under.left);
                if (under.right) drawSlot(ctx, under.right);
              }
            }

            const alpha = clamp(t / 0.16, 0, 1);
            const dx = rem * Math.max(r.w * 0.58, 180);
            const dy = -rem * Math.min(r.h * 0.05, 28);
            const angle = -rem * 0.105;
            const sc = 1 + rem * 0.032;

            ctx.save();
            ctx.globalAlpha = alpha;
            const cx = r.x + r.w * 0.5;
            const cy = r.y + r.h * 0.5;
            ctx.translate(cx + dx, cy + dy);
            ctx.rotate(angle);
            ctx.scale(sc, sc);
            ctx.translate(-r.w * 0.5, -r.h * 0.5);

            const shAlpha = Math.min(0.36, 0.24 * rem * shadeCfg.strength);
            const shSpread = 26 * rem;
            if (rem > 0.002) {
              drawDropShadowBox(ctx, r.w, r.h, 12 * rem, 14 * rem, shSpread, shAlpha);
            }

            ctx.drawImage(page.img, 0, 0, r.w, r.h);
            ctx.restore();

            return t < 1;
          }
        };
        attachVis();
        scheduleFrame();
      });
    }

    function runBookSwing(options, isClose) {
      stop();
      const opts = options || {};
      if (isReduced() || isHidden()) return Promise.resolve();

      const coverImg = imgOf(opts.cover);
      const pageImg = imgOf(opts.page);
      const at = opts.at;
      const rect = opts.rect;
      const desk = opts.desk || "";
      if (!at || !rect || !(rect.w > 0 && rect.h > 0) || !(at.w > 0 && at.h > 0)) {
        return Promise.resolve();
      }
      if (!prepareOverlay(rect)) return Promise.resolve();

      const shadeCfg = readShade(desk);
      const spineColor = typeof opts.spine === "string"
        ? opts.spine
        : (opts.spine && typeof opts.spine.color === "string" ? opts.spine.color : "#3a312b");
      const dur = 520, hold = isClose && opts.hold > 0 ? opts.hold : 0;
      const strips = 32;
      let start = 0;

      return new Promise((resolve) => {
        active = {
          autoFinish: true,
          resolve,
          finalValue() { return undefined; },
          tick(now) {
            if (start === 0) start = now;
            const rawT = clamp((now - start) / dur, 0, 1);
            const t = isClose ? 1 - rawT : rawT;

            clearDesk(desk);

            const moveP = easeInOutCubic(clamp(t / 0.86, 0, 1));
            const swingP = easeInOutCubic(clamp((t - 0.08) / 0.92, 0, 1));
            const theta = swingP * PI;

            const bx = lerp(at.x, rect.x, moveP);
            const by = lerp(at.y, rect.y, moveP);
            const bw = lerp(at.w, rect.w, moveP);
            const bh = lerp(at.h, rect.h, moveP);
            const cy = by + bh * 0.5;
            const camD = Math.max(bw, bh) * 2.65;

            const closedAmt = clamp(1 - swingP * 1.45, 0, 1);
            const edgeW = clamp(bw * 0.032, 3, 10) * closedAmt;

            const bookLift = Math.sin(PI * rawT);
            if (bookLift > 0.004) {
              ctx.save();
              ctx.translate(bx, by);
              drawDropShadowBox(
                ctx,
                bw + edgeW,
                bh,
                6 * bookLift,
                10 * bookLift,
                22 * bookLift,
                Math.min(0.38, 0.24 * bookLift * shadeCfg.strength)
              );
              ctx.restore();
            }

            if (edgeW > 0.35) {
              const inset = Math.min(3, bh * 0.01);
              ctx.fillStyle = shadeCfg.paper;
              ctx.fillRect(bx + bw - 0.5, by + inset, edgeW + 0.5, bh - inset * 2);
              const lineCount = Math.max(2, Math.min(5, Math.floor(edgeW / 1.7)));
              ctx.strokeStyle = "rgba(0,0,0,0.22)";
              ctx.lineWidth = 0.75;
              for (let i = 1; i <= lineCount; i++) {
                const lx = bx + bw + (edgeW * i) / (lineCount + 1);
                ctx.beginPath();
                ctx.moveTo(lx, by + inset + 0.5);
                ctx.lineTo(lx, by + bh - inset - 0.5);
                ctx.stroke();
              }
              ctx.strokeStyle = "rgba(0,0,0,0.28)";
              ctx.strokeRect(bx + bw - 0.5, by + inset, edgeW + 0.5, bh - inset * 2);
            }

            if (pageImg) {
              ctx.drawImage(pageImg, bx, by, bw, bh);
            } else {
              ctx.fillStyle = shadeCfg.paper;
              ctx.fillRect(bx, by, bw, bh);
            }

            const cosT = Math.cos(theta);
            const sinT = Math.sin(theta);

            if (theta < PI * 0.5) {
              // Shadow cast by the rising cover onto the first page underneath.
              const pageShadeA = Math.min(0.45, 0.34 * (1 - theta / (PI * 0.5)) * shadeCfg.strength);
              if (pageShadeA > 0.004 && theta > 0.01) {
                const sw = Math.max(12, bw * cosT + 24);
                const pg = ctx.createLinearGradient(bx, by, bx + sw, by);
                pg.addColorStop(0, "rgba(0,0,0," + pageShadeA.toFixed(3) + ")");
                pg.addColorStop(0.65, "rgba(0,0,0," + (pageShadeA * 0.35).toFixed(3) + ")");
                pg.addColorStop(1, "rgba(0,0,0,0)");
                ctx.fillStyle = pg;
                ctx.fillRect(bx, by, bw, bh);
              }

              const sFar = camD / (camD - bw * sinT);
              const farX = bx + bw * cosT * sFar;
              const projW = farX - bx;

              if (projW > 0.6 && coverImg) {
                const srcW = coverImg.width / strips;
                const srcH = coverImg.height;
                for (let i = 0; i < strips; i++) {
                  const u0 = i / strips;
                  const u1 = (i + 1) / strips;
                  const um = (u0 + u1) * 0.5;
                  const s0 = camD / (camD - u0 * bw * sinT);
                  const s1 = camD / (camD - u1 * bw * sinT);
                  const sm = camD / (camD - um * bw * sinT);
                  const x0 = bx + u0 * bw * cosT * s0;
                  const x1 = bx + u1 * bw * cosT * s1;
                  const dw = (x1 - x0) + (i < strips - 1 ? 0.65 : 0);
                  const sh = bh * sm;
                  const sy = cy - sh * 0.5;
                  ctx.drawImage(coverImg, u0 * coverImg.width, 0, srcW, srcH, x0, sy, dw, sh);
                }

                // Trapezoidal shading across the tilted cover.
                const topFarY = cy - bh * sFar * 0.5;
                const botFarY = cy + bh * sFar * 0.5;
                ctx.beginPath();
                ctx.moveTo(bx, by);
                ctx.lineTo(farX, topFarY);
                ctx.lineTo(farX, botFarY);
                ctx.lineTo(bx, by + bh);
                ctx.closePath();

                const coverShade = ctx.createLinearGradient(bx, by, farX, by);
                const tiltA = Math.min(0.42, 0.28 * sinT * shadeCfg.strength);
                coverShade.addColorStop(0, "rgba(0,0,0," + (tiltA * 0.45 + 0.08 * closedAmt).toFixed(3) + ")");
                coverShade.addColorStop(0.16, "rgba(255,255,255," + (0.12 * sinT).toFixed(3) + ")");
                coverShade.addColorStop(1, "rgba(0,0,0," + tiltA.toFixed(3) + ")");
                ctx.fillStyle = coverShade;
                ctx.fill();
              } else {
                // Edge-on thickness right at 90 degrees.
                const sh = bh * sFar;
                ctx.fillStyle = spineColor;
                ctx.fillRect(bx - 1, cy - sh * 0.5, 2.5, sh);
              }
            } else {
              // Past 90 degrees: inner paper lining swings to the left and fades out.
              const pastHalf = (theta - PI * 0.5) / (PI * 0.5);
              const innerAlpha = clamp(1 - easeInQuad(clamp((pastHalf - 0.15) / 0.85, 0, 1)), 0, 1);
              if (innerAlpha > 0.003) {
                const sFar = camD / (camD - bw * sinT);
                const farX = bx + bw * cosT * sFar;
                const topFarY = cy - bh * sFar * 0.5;
                const botFarY = cy + bh * sFar * 0.5;

                ctx.save();
                ctx.globalAlpha = innerAlpha;

                ctx.beginPath();
                ctx.moveTo(bx, by);
                ctx.lineTo(farX, topFarY);
                ctx.lineTo(farX, botFarY);
                ctx.lineTo(bx, by + bh);
                ctx.closePath();

                ctx.fillStyle = "#efeae0";
                ctx.fill();

                const innerShade = ctx.createLinearGradient(bx, by, farX, by);
                const creaseA = Math.min(0.38, (0.16 + 0.18 * sinT) * shadeCfg.strength);
                innerShade.addColorStop(0, "rgba(0,0,0," + creaseA.toFixed(3) + ")");
                innerShade.addColorStop(0.18, "rgba(0,0,0," + (creaseA * 0.35).toFixed(3) + ")");
                innerShade.addColorStop(1, "rgba(0,0,0," + (0.08 * sinT * shadeCfg.strength).toFixed(3) + ")");
                ctx.fillStyle = innerShade;
                ctx.fill();

                ctx.strokeStyle = shadeCfg.dark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.14)";
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.restore();
              }
            }

            const spineAlpha = clamp(1 - moveP * 1.15, 0, 1);
            if (spineAlpha > 0.01) {
              ctx.save();
              ctx.globalAlpha = spineAlpha * clamp(swingP * 5, 0, 1);
              ctx.fillStyle = spineColor;
              ctx.fillRect(bx - 1.5, by, 3, bh);
              ctx.restore();
            }

            return now - start < dur + hold;
          }
        };
        attachVis();
        scheduleFrame();
      });
    }

    function open(options) {
      return runBookSwing(options, false);
    }

    function close(options) {
      return runBookSwing(options, true);
    }

    return {
      turn,
      play,
      riffle,
      remove,
      insert,
      open,
      close,
      stop,
      get busy() { return active !== null; }
    };
  }

  return { create, geo };
})();
if (typeof module !== "undefined") module.exports = Book;
