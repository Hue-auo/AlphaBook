"use strict";

const PaintTools = (() => {
  const T = 256;
  const SLICE_MS = 35;
  const EDT_INF = 1e12;

  function nowMs() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  function yieldTick() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  // Yields to the event loop before the 100 ms frame-freeze limit while throttling progress callbacks.
  function makeSlicer(said) {
    let lastYield = nowMs();
    let lastReport = -1;
    const hasSaid = typeof said === "function";
    return {
      async step(progress) {
        const p = progress < 0 ? 0 : progress > 1 ? 1 : progress;
        if (hasSaid && (lastReport < 0 || p - lastReport >= 0.05 || p >= 1)) {
          lastReport = p;
          if (said(p) === false) return false;
        }
        const t = nowMs();
        if (t - lastYield >= SLICE_MS) {
          await yieldTick();
          lastYield = nowMs();
        }
        return true;
      },
      done() {
        if (hasSaid && lastReport < 1) said(1);
      },
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function clampU8(v) {
    return v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
  }

  function makeRng(seed) {
    let s = ((seed | 0) ^ 0x9e3779b9) >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ptX(p) {
    return Array.isArray(p) ? p[0] : p.x;
  }

  function ptY(p) {
    return Array.isArray(p) ? p[1] : p.y;
  }

  function parseColor(c) {
    if (Array.isArray(c) || ArrayBuffer.isView(c)) {
      return [c[0] | 0, c[1] | 0, c[2] | 0, c.length > 3 ? (c[3] | 0) : 255];
    }
    return [c.r | 0, c.g | 0, c.b | 0, c.a === undefined ? 255 : (c.a | 0)];
  }

  function isTiledSurface(src) {
    return !!(src && !src.data && (typeof src.read === "function" || src.tiles instanceof Map));
  }

  function getTileReader(src) {
    if (typeof src.read === "function") return src.read;
    if (src.tiles instanceof Map) return (tx, ty) => src.tiles.get(ty * 4096 + tx) || null;
    return () => null;
  }

  function getTileWriter(src) {
    if (src.edit && typeof src.edit.tile === "function") return (tx, ty) => src.edit.tile(tx, ty);
    if (typeof src.tile === "function") return (tx, ty) => src.tile(tx, ty);
    if (src.tiles instanceof Map) {
      return (tx, ty) => {
        const key = ty * 4096 + tx;
        let tile = src.tiles.get(key);
        if (!tile) {
          tile = new Uint8ClampedArray(T * T * 4);
          src.tiles.set(key, tile);
        }
        return tile;
      };
    }
    return null;
  }

  function cloneImage(img) {
    return {
      width: img.width,
      height: img.height,
      data: new Uint8ClampedArray(img.data),
    };
  }

  // Porter-Duff source-over on straight 8-bit RGBA at byte offset i.
  function blendOver(dst, i, sr, sg, sb, sa) {
    if (sa <= 0) return;
    if (sa >= 255) {
      dst[i] = sr;
      dst[i + 1] = sg;
      dst[i + 2] = sb;
      dst[i + 3] = 255;
      return;
    }
    const da = dst[i + 3];
    if (da <= 0) {
      dst[i] = sr;
      dst[i + 1] = sg;
      dst[i + 2] = sb;
      dst[i + 3] = sa;
      return;
    }
    const fa = sa / 255;
    const inv = 1 - fa;
    const dfa = (da / 255) * inv;
    const outA = fa + dfa;
    const invOut = 1 / outA;
    dst[i] = (sr * fa + dst[i] * dfa) * invOut;
    dst[i + 1] = (sg * fa + dst[i + 1] * dfa) * invOut;
    dst[i + 2] = (sb * fa + dst[i + 2] * dfa) * invOut;
    dst[i + 3] = outA * 255;
  }

  // Premultiplied bilinear sample with transparent border outside [0, w) x [0, h).
  function sampleBilinearZero(src, w, h, sx, sy, out, oi) {
    if (sx <= -1 || sy <= -1 || sx >= w || sy >= h) {
      out[oi] = 0;
      out[oi + 1] = 0;
      out[oi + 2] = 0;
      out[oi + 3] = 0;
      return;
    }
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const fx = sx - x0;
    const fy = sy - y0;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;

    let pmR = 0, pmG = 0, pmB = 0, a = 0;
    if (y0 >= 0 && y0 < h) {
      const row = y0 * w;
      if (x0 >= 0 && x0 < w) {
        const idx = (row + x0) << 2;
        const wa = w00 * src[idx + 3];
        pmR += src[idx] * wa;
        pmG += src[idx + 1] * wa;
        pmB += src[idx + 2] * wa;
        a += wa;
      }
      if (x1 >= 0 && x1 < w) {
        const idx = (row + x1) << 2;
        const wa = w10 * src[idx + 3];
        pmR += src[idx] * wa;
        pmG += src[idx + 1] * wa;
        pmB += src[idx + 2] * wa;
        a += wa;
      }
    }
    if (y1 >= 0 && y1 < h) {
      const row = y1 * w;
      if (x0 >= 0 && x0 < w) {
        const idx = (row + x0) << 2;
        const wa = w01 * src[idx + 3];
        pmR += src[idx] * wa;
        pmG += src[idx + 1] * wa;
        pmB += src[idx + 2] * wa;
        a += wa;
      }
      if (x1 >= 0 && x1 < w) {
        const idx = (row + x1) << 2;
        const wa = w11 * src[idx + 3];
        pmR += src[idx] * wa;
        pmG += src[idx + 1] * wa;
        pmB += src[idx + 2] * wa;
        a += wa;
      }
    }
    if (a > 0.5) {
      const invA = 1 / a;
      out[oi] = pmR * invA;
      out[oi + 1] = pmG * invA;
      out[oi + 2] = pmB * invA;
      out[oi + 3] = a;
    } else {
      out[oi] = 0;
      out[oi + 1] = 0;
      out[oi + 2] = 0;
      out[oi + 3] = 0;
    }
  }

  // Exact area integration over [u0, u1] x [v0, v1] for clean minification.
  function sampleArea(src, w, h, u0, v0, u1, v1, out, oi) {
    const totalArea = (u1 - u0) * (v1 - v0);
    if (totalArea <= 0 || u1 <= 0 || v1 <= 0 || u0 >= w || v0 >= h) {
      out[oi] = 0;
      out[oi + 1] = 0;
      out[oi + 2] = 0;
      out[oi + 3] = 0;
      return;
    }
    const spanU = u1 - u0;
    const spanV = v1 - v0;
    // Stratified subsampling caps per-pixel work under extreme perspective foreshortening.
    if (spanU > 16 || spanV > 16) {
      const nx = Math.min(8, Math.ceil(spanU));
      const ny = Math.min(8, Math.ceil(spanV));
      const stepU = spanU / nx;
      const stepV = spanV / ny;
      let pmR = 0, pmG = 0, pmB = 0, sumA = 0;
      const count = nx * ny;
      for (let j = 0; j < ny; j++) {
        const sy = Math.floor(v0 + (j + 0.5) * stepV);
        if (sy < 0 || sy >= h) continue;
        const row = sy * w;
        for (let i = 0; i < nx; i++) {
          const sx = Math.floor(u0 + (i + 0.5) * stepU);
          if (sx < 0 || sx >= w) continue;
          const idx = (row + sx) << 2;
          const a = src[idx + 3];
          pmR += src[idx] * a;
          pmG += src[idx + 1] * a;
          pmB += src[idx + 2] * a;
          sumA += a;
        }
      }
      const avgA = sumA / count;
      if (avgA > 0.5) {
        const inv = 1 / sumA;
        out[oi] = pmR * inv;
        out[oi + 1] = pmG * inv;
        out[oi + 2] = pmB * inv;
        out[oi + 3] = avgA;
      } else {
        out[oi] = 0;
        out[oi + 1] = 0;
        out[oi + 2] = 0;
        out[oi + 3] = 0;
      }
      return;
    }

    const x0 = Math.max(0, Math.floor(u0));
    const y0 = Math.max(0, Math.floor(v0));
    const x1 = Math.min(w - 1, Math.ceil(u1) - 1);
    const y1 = Math.min(h - 1, Math.ceil(v1) - 1);
    let pmR = 0, pmG = 0, pmB = 0, sumA = 0;
    for (let sy = y0; sy <= y1; sy++) {
      const wy = Math.min(sy + 1, v1) - Math.max(sy, v0);
      if (wy <= 0) continue;
      const row = sy * w;
      for (let sx = x0; sx <= x1; sx++) {
        const wx = Math.min(sx + 1, u1) - Math.max(sx, u0);
        if (wx <= 0) continue;
        const idx = (row + sx) << 2;
        const wa = wx * wy * src[idx + 3];
        pmR += src[idx] * wa;
        pmG += src[idx + 1] * wa;
        pmB += src[idx + 2] * wa;
        sumA += wa;
      }
    }
    const avgA = sumA / totalArea;
    if (avgA > 0.5) {
      const inv = 1 / sumA;
      out[oi] = pmR * inv;
      out[oi + 1] = pmG * inv;
      out[oi + 2] = pmB * inv;
      out[oi + 3] = avgA;
    } else {
      out[oi] = 0;
      out[oi + 1] = 0;
      out[oi + 2] = 0;
      out[oi + 3] = 0;
    }
  }

  // Exact O(n) 1D squared Euclidean distance transform (Felzenszwalb-Huttenlocher).
  function edt1d(f, d, v, z, n) {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let r = v[k];
      let s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * (q - r));
      while (s <= z[k]) {
        k--;
        r = v[k];
        s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * (q - r));
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      const diff = q - r;
      d[q] = diff * diff + f[r];
    }
  }

  function edt2d(grid, w, h) {
    const maxDim = Math.max(w, h);
    const f = new Float64Array(maxDim);
    const d = new Float64Array(maxDim);
    const v = new Int32Array(maxDim);
    const z = new Float64Array(maxDim + 1);

    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
      edt1d(f, d, v, z, h);
      for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
    }
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) f[x] = grid[row + x];
      edt1d(f, d, v, z, w);
      for (let x = 0; x < w; x++) grid[row + x] = d[x];
    }
  }

  // Kovesi box widths approximating Gaussian sigma with 3 box blurs.
  function gaussianBoxRadii(sigma) {
    const wIdeal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
    let wl = Math.floor(wIdeal);
    if ((wl & 1) === 0) wl--;
    if (wl < 1) wl = 1;
    const wu = wl + 2;
    const mIdeal = (12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4);
    const m = clamp(Math.round(mIdeal), 0, 3);
    return [
      ((0 < m ? wl : wu) - 1) >> 1,
      ((1 < m ? wl : wu) - 1) >> 1,
      ((2 < m ? wl : wu) - 1) >> 1,
    ];
  }

  // Exact clamp-to-edge 1D box blur; Float64 sum prevents drift across 8192 px rows.
  function boxBlur1dH(src, dst, w, h, rad) {
    if (rad <= 0) {
      dst.set(src);
      return;
    }
    const inv = 1 / (2 * rad + 1);
    const wm1 = w - 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const first = src[row];
      let sum = first * (rad + 1);
      for (let k = 1; k <= rad; k++) {
        sum += src[row + (k < w ? k : wm1)];
      }
      for (let x = 0; x < w; x++) {
        dst[row + x] = sum * inv;
        const addX = x + rad + 1;
        const remX = x - rad;
        sum += src[row + (addX < w ? addX : wm1)] - src[row + (remX > 0 ? remX : 0)];
      }
    }
  }

  function boxBlur1dV(src, dst, w, h, rad) {
    if (rad <= 0) {
      dst.set(src);
      return;
    }
    const inv = 1 / (2 * rad + 1);
    const hm1 = h - 1;
    for (let x = 0; x < w; x++) {
      const first = src[x];
      let sum = first * (rad + 1);
      for (let k = 1; k <= rad; k++) {
        sum += src[(k < h ? k : hm1) * w + x];
      }
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = sum * inv;
        const addY = y + rad + 1;
        const remY = y - rad;
        sum += src[(addY < h ? addY : hm1) * w + x] - src[(remY > 0 ? remY : 0) * w + x];
      }
    }
  }

  function smallGauss1dH(src, dst, w, h, k) {
    const c = 1 - 2 * k;
    const wm1 = w - 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const xl = x > 0 ? x - 1 : 0;
        const xr = x < wm1 ? x + 1 : wm1;
        dst[row + x] = src[row + xl] * k + src[row + x] * c + src[row + xr] * k;
      }
    }
  }

  function smallGauss1dV(src, dst, w, h, k) {
    const c = 1 - 2 * k;
    const hm1 = h - 1;
    for (let y = 0; y < h; y++) {
      const yt = (y > 0 ? y - 1 : 0) * w;
      const ym = y * w;
      const yb = (y < hm1 ? y + 1 : hm1) * w;
      for (let x = 0; x < w; x++) {
        dst[ym + x] = src[yt + x] * k + src[ym + x] * c + src[yb + x] * k;
      }
    }
  }

  function blurPlane(plane, tmp, w, h, r) {
    if (r <= 0) return;
    if (r < 0.8) {
      const k = Math.min(0.25, 0.5 * r * r);
      smallGauss1dH(plane, tmp, w, h, k);
      smallGauss1dV(tmp, plane, w, h, k);
      return;
    }
    const radii = gaussianBoxRadii(r);
    for (let p = 0; p < 3; p++) {
      boxBlur1dH(plane, tmp, w, h, radii[p]);
      boxBlur1dV(tmp, plane, w, h, radii[p]);
    }
  }

  // ==================== 1. LIQUIFY ====================

  function liquify(img) {
    const w = img.width;
    const h = img.height;
    const src = new Uint8ClampedArray(img.data);
    const wm1 = w - 1;
    const hm1 = h - 1;
    const STEP = 4;
    const gw = ((w + STEP - 1) >> 2) + 1;
    const gh = ((h + STEP - 1) >> 2) + 1;
    const maxGX = (gw - 1) * STEP;
    const maxGY = (gh - 1) * STEP;
    // Interleaved backward displacement (ox, oy) at 4 px grid vertices.
    const grid = new Float32Array(gw * gh * 2);

    function sampleGrid(px, py, out) {
      let sx = px;
      let sy = py;
      if (sx < 0) sx = 0; else if (sx > maxGX) sx = maxGX;
      if (sy < 0) sy = 0; else if (sy > maxGY) sy = maxGY;
      const gx0 = sx >> 2;
      const gy0 = sy >> 2;
      const gx1 = gx0 + 1 < gw ? gx0 + 1 : gx0;
      const gy1 = gy0 + 1 < gh ? gy0 + 1 : gy0;
      const fx = (sx - (gx0 << 2)) * 0.25;
      const fy = (sy - (gy0 << 2)) * 0.25;
      const i00 = (gy0 * gw + gx0) << 1;
      const i10 = (gy0 * gw + gx1) << 1;
      const i01 = (gy1 * gw + gx0) << 1;
      const i11 = (gy1 * gw + gx1) << 1;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      out[0] = grid[i00] * w00 + grid[i10] * w10 + grid[i01] * w01 + grid[i11] * w11;
      out[1] = grid[i00 + 1] * w00 + grid[i10 + 1] * w10 + grid[i01 + 1] * w01 + grid[i11 + 1] * w11;
    }

    // Backward composition D_new(p) = delta(p) + D_old(p + delta(p)) prevents folding/tearing.
    function advectCircle(cx, cy, r, deltaFn) {
      if (r <= 0) return;
      const gx0 = Math.max(0, Math.floor((cx - r) / STEP));
      const gy0 = Math.max(0, Math.floor((cy - r) / STEP));
      const gx1 = Math.min(gw - 1, Math.ceil((cx + r) / STEP));
      const gy1 = Math.min(gh - 1, Math.ceil((cy + r) / STEP));
      if (gx0 > gx1 || gy0 > gy1) return;
      const bw = gx1 - gx0 + 1;
      const bh = gy1 - gy0 + 1;
      const tmp = new Float32Array(bw * bh * 2);
      const r2 = r * r;
      const invR2 = 1 / r2;
      const d = [0, 0];
      const old = [0, 0];

      for (let gy = gy0; gy <= gy1; gy++) {
        const py = gy << 2;
        const ry = py - cy;
        const ry2 = ry * ry;
        const tRow = (gy - gy0) * bw;
        for (let gx = gx0; gx <= gx1; gx++) {
          const px = gx << 2;
          const rx = px - cx;
          const d2 = rx * rx + ry2;
          const ti = (tRow + (gx - gx0)) << 1;
          if (d2 >= r2) {
            const gi = (gy * gw + gx) << 1;
            tmp[ti] = grid[gi];
            tmp[ti + 1] = grid[gi + 1];
            continue;
          }
          const t = 1 - d2 * invR2;
          const falloff = t * t;
          deltaFn(rx, ry, falloff, d);
          sampleGrid(px + d[0], py + d[1], old);
          tmp[ti] = d[0] + old[0];
          tmp[ti + 1] = d[1] + old[1];
        }
      }

      for (let gy = gy0; gy <= gy1; gy++) {
        const tRow = (gy - gy0) * bw;
        const gRow = gy * gw + gx0;
        for (let gx = 0; gx < bw; gx++) {
          const ti = (tRow + gx) << 1;
          const gi = (gRow + gx) << 1;
          grid[gi] = tmp[ti];
          grid[gi + 1] = tmp[ti + 1];
        }
      }
    }

    function push(x, y, dx, dy, r, strength = 0.5) {
      if (r <= 0 || strength === 0) return;
      const s = clamp(strength, 0, 1);
      const dist = Math.hypot(dx, dy) * s;
      if (dist < 1e-6) return;
      // Substep large pushes so each incremental warp stays strictly invertible.
      const maxStep = Math.max(1, r * 0.35);
      const steps = Math.max(1, Math.ceil(dist / maxStep));
      const sx = (dx * s) / steps;
      const sy = (dy * s) / steps;
      const cxStep = dx / steps;
      const cyStep = dy / steps;
      for (let k = 0; k < steps; k++) {
        const cx = x + cxStep * (k + 0.5) * 0.5;
        const cy = y + cyStep * (k + 0.5) * 0.5;
        advectCircle(cx, cy, r, (rx, ry, f, out) => {
          out[0] = -sx * f;
          out[1] = -sy * f;
        });
      }
    }

    function twirl(x, y, r, angle) {
      if (r <= 0 || angle === 0) return;
      const steps = Math.max(1, Math.ceil(Math.abs(angle) / 0.4));
      const aStep = -angle / steps;
      for (let k = 0; k < steps; k++) {
        advectCircle(x, y, r, (rx, ry, f, out) => {
          const a = aStep * f;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          out[0] = rx * ca - ry * sa - rx;
          out[1] = rx * sa + ry * ca - ry;
        });
      }
    }

    function bloat(x, y, r, amount) {
      if (r <= 0 || amount === 0) return;
      const total = clamp(amount, -2, 2);
      const steps = Math.max(1, Math.ceil(Math.abs(total) / 0.25));
      const sStep = total / steps;
      for (let k = 0; k < steps; k++) {
        advectCircle(x, y, r, (rx, ry, f, out) => {
          const factor = -sStep * f;
          out[0] = rx * factor;
          out[1] = ry * factor;
        });
      }
    }

    function pinch(x, y, r, amount) {
      bloat(x, y, r, -amount);
    }

    function smoothen(x, y, r, amount = 0.5) {
      if (r <= 0 || amount <= 0) return;
      const s = clamp(amount, 0, 1);
      const gx0 = Math.max(0, Math.floor((x - r) / STEP));
      const gy0 = Math.max(0, Math.floor((y - r) / STEP));
      const gx1 = Math.min(gw - 1, Math.ceil((x + r) / STEP));
      const gy1 = Math.min(gh - 1, Math.ceil((y + r) / STEP));
      if (gx0 > gx1 || gy0 > gy1) return;
      const bw = gx1 - gx0 + 1;
      const bh = gy1 - gy0 + 1;
      const tmp = new Float32Array(bw * bh * 2);
      const r2 = r * r;
      const invR2 = 1 / r2;

      for (let gy = gy0; gy <= gy1; gy++) {
        const py = gy << 2;
        const ry2 = (py - y) * (py - y);
        const tRow = (gy - gy0) * bw;
        for (let gx = gx0; gx <= gx1; gx++) {
          const px = gx << 2;
          const d2 = (px - x) * (px - x) + ry2;
          const gi = (gy * gw + gx) << 1;
          const ti = (tRow + (gx - gx0)) << 1;
          if (d2 >= r2) {
            tmp[ti] = grid[gi];
            tmp[ti + 1] = grid[gi + 1];
            continue;
          }
          const t = 1 - d2 * invR2;
          const k = s * t * t;
          const iL = (gy * gw + (gx > 0 ? gx - 1 : 0)) << 1;
          const iR = (gy * gw + (gx + 1 < gw ? gx + 1 : gx)) << 1;
          const iU = ((gy > 0 ? gy - 1 : 0) * gw + gx) << 1;
          const iD = ((gy + 1 < gh ? gy + 1 : gy) * gw + gx) << 1;
          const avgX = 0.25 * (grid[iL] + grid[iR] + grid[iU] + grid[iD]);
          const avgY = 0.25 * (grid[iL + 1] + grid[iR + 1] + grid[iU + 1] + grid[iD + 1]);
          tmp[ti] = grid[gi] + (avgX - grid[gi]) * k;
          tmp[ti + 1] = grid[gi + 1] + (avgY - grid[gi + 1]) * k;
        }
      }

      for (let gy = gy0; gy <= gy1; gy++) {
        const tRow = (gy - gy0) * bw;
        const gRow = gy * gw + gx0;
        for (let gx = 0; gx < bw; gx++) {
          const ti = (tRow + gx) << 1;
          const gi = (gRow + gx) << 1;
          grid[gi] = tmp[ti];
          grid[gi + 1] = tmp[ti + 1];
        }
      }
    }

    function restore(x, y, r, amount = 0.5) {
      if (r <= 0 || amount <= 0) return;
      const s = clamp(amount, 0, 1);
      const gx0 = Math.max(0, Math.floor((x - r) / STEP));
      const gy0 = Math.max(0, Math.floor((y - r) / STEP));
      const gx1 = Math.min(gw - 1, Math.ceil((x + r) / STEP));
      const gy1 = Math.min(gh - 1, Math.ceil((y + r) / STEP));
      const r2 = r * r;
      const invR2 = 1 / r2;
      for (let gy = gy0; gy <= gy1; gy++) {
        const ry2 = ((gy << 2) - y) * ((gy << 2) - y);
        for (let gx = gx0; gx <= gx1; gx++) {
          const rx = (gx << 2) - x;
          const d2 = rx * rx + ry2;
          if (d2 >= r2) continue;
          const t = 1 - d2 * invR2;
          const keep = 1 - s * t * t;
          const gi = (gy * gw + gx) << 1;
          grid[gi] *= keep;
          grid[gi + 1] *= keep;
        }
      }
    }

    function renderRegion(region) {
      const rx0 = clamp(Math.floor(region ? region.x : 0), 0, w);
      const ry0 = clamp(Math.floor(region ? region.y : 0), 0, h);
      const reqW = region ? (region.w !== undefined ? region.w : region.width) : w;
      const reqH = region ? (region.h !== undefined ? region.h : region.height) : h;
      const rx1 = clamp(rx0 + Math.ceil(reqW), rx0, w);
      const ry1 = clamp(ry0 + Math.ceil(reqH), ry0, h);
      const rw = rx1 - rx0;
      const rh = ry1 - ry0;
      const out = new Uint8ClampedArray(rw * rh * 4);
      if (rw === 0 || rh === 0) return { width: rw, height: rh, data: out };

      const cgx0 = rx0 >> 2;
      const cgy0 = ry0 >> 2;
      const cgx1 = (rx1 - 1) >> 2;
      const cgy1 = (ry1 - 1) >> 2;

      for (let gy = cgy0; gy <= cgy1; gy++) {
        const pyStart = Math.max(ry0, gy << 2);
        const pyEnd = Math.min(ry1, (gy + 1) << 2);
        const gRow0 = gy * gw;
        const gRow1 = (gy + 1) * gw;

        for (let gx = cgx0; gx <= cgx1; gx++) {
          const pxStart = Math.max(rx0, gx << 2);
          const pxEnd = Math.min(rx1, (gx + 1) << 2);
          const i00 = (gRow0 + gx) << 1;
          const i10 = (gRow0 + gx + 1) << 1;
          const i01 = (gRow1 + gx) << 1;
          const i11 = (gRow1 + gx + 1) << 1;

          const ox00 = grid[i00], oy00 = grid[i00 + 1];
          const ox10 = grid[i10], oy10 = grid[i10 + 1];
          const ox01 = grid[i01], oy01 = grid[i01 + 1];
          const ox11 = grid[i11], oy11 = grid[i11 + 1];

          // Fast path for untouched 4x4 cells avoids resampling overhead.
          if (
            ox00 === 0 && oy00 === 0 &&
            ox10 === 0 && oy10 === 0 &&
            ox01 === 0 && oy01 === 0 &&
            ox11 === 0 && oy11 === 0
          ) {
            const spanBytes = (pxEnd - pxStart) << 2;
            for (let py = pyStart; py < pyEnd; py++) {
              const si = (py * w + pxStart) << 2;
              const oi = ((py - ry0) * rw + (pxStart - rx0)) << 2;
              out.set(src.subarray(si, si + spanBytes), oi);
            }
            continue;
          }

          const cellX = gx << 2;
          const cellY = gy << 2;
          const tx0 = pxStart - cellX;

          for (let py = pyStart; py < pyEnd; py++) {
            const ty = (py - cellY) * 0.25;
            const oxL = ox00 + (ox01 - ox00) * ty;
            const oyL = oy00 + (oy01 - oy00) * ty;
            const dox = (ox10 + (ox11 - ox10) * ty - oxL) * 0.25;
            const doy = (oy10 + (oy11 - oy10) * ty - oyL) * 0.25;
            let ox = oxL + dox * tx0;
            let oy = oyL + doy * tx0;
            let oi = ((py - ry0) * rw + (pxStart - rx0)) << 2;

            for (let px = pxStart; px < pxEnd; px++) {
              let sx = px + ox;
              let sy = py + oy;
              if (sx < 0) sx = 0; else if (sx > wm1) sx = wm1;
              if (sy < 0) sy = 0; else if (sy > hm1) sy = hm1;
              const x0 = sx | 0;
              const y0 = sy | 0;
              const x1 = x0 < wm1 ? x0 + 1 : wm1;
              const y1 = y0 < hm1 ? y0 + 1 : hm1;
              const fx = sx - x0;
              const fy = sy - y0;
              const w00 = (1 - fx) * (1 - fy);
              const w10 = fx * (1 - fy);
              const w01 = (1 - fx) * fy;
              const w11 = fx * fy;
              const s00 = (y0 * w + x0) << 2;
              const s10 = (y0 * w + x1) << 2;
              const s01 = (y1 * w + x0) << 2;
              const s11 = (y1 * w + x1) << 2;
              const wa00 = w00 * src[s00 + 3];
              const wa10 = w10 * src[s10 + 3];
              const wa01 = w01 * src[s01 + 3];
              const wa11 = w11 * src[s11 + 3];
              const a = wa00 + wa10 + wa01 + wa11;
              if (a > 0.5) {
                const invA = 1 / a;
                out[oi] = (src[s00] * wa00 + src[s10] * wa10 + src[s01] * wa01 + src[s11] * wa11) * invA;
                out[oi + 1] = (src[s00 + 1] * wa00 + src[s10 + 1] * wa10 + src[s01 + 1] * wa01 + src[s11 + 1] * wa11) * invA;
                out[oi + 2] = (src[s00 + 2] * wa00 + src[s10 + 2] * wa10 + src[s01 + 2] * wa01 + src[s11 + 2] * wa11) * invA;
                out[oi + 3] = a;
              }
              oi += 4;
              ox += dox;
              oy += doy;
            }
          }
        }
      }
      return { width: rw, height: rh, data: out };
    }

    return {
      push,
      twirl,
      bloat,
      pinch,
      smoothen,
      restore,
      preview: (region) => renderRegion(region),
      apply: () => renderRegion(null),
      reset: () => { grid.fill(0); },
    };
  }

  // ==================== 2. SELECTION ====================

  function trimSelection(x, y, w, h, a) {
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let py = 0; py < h; py++) {
      const row = py * w;
      for (let px = 0; px < w; px++) {
        if (a[row + px] !== 0) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }
    if (maxX < minX) return null;
    if (minX === 0 && minY === 0 && maxX === w - 1 && maxY === h - 1) {
      return { x, y, w, h, a };
    }
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const out = new Uint8Array(tw * th);
    for (let py = 0; py < th; py++) {
      const srcRow = (minY + py) * w + minX;
      out.set(a.subarray(srcRow, srcRow + tw), py * tw);
    }
    return { x: x + minX, y: y + minY, w: tw, h: th, a: out };
  }

  function cloneSelection(sel) {
    if (!sel) return null;
    return { x: sel.x, y: sel.y, w: sel.w, h: sel.h, a: new Uint8Array(sel.a) };
  }

  function rect(box) {
    const bw = box.w !== undefined ? box.w : box.width;
    const bh = box.h !== undefined ? box.h : box.height;
    const x0 = bw >= 0 ? box.x : box.x + bw;
    const y0 = bh >= 0 ? box.y : box.y + bh;
    const x1 = bw >= 0 ? box.x + bw : box.x;
    const y1 = bh >= 0 ? box.y + bh : box.y;
    if (x1 <= x0 || y1 <= y0) return null;
    const ix0 = Math.floor(x0);
    const iy0 = Math.floor(y0);
    const ix1 = Math.ceil(x1);
    const iy1 = Math.ceil(y1);
    const w = ix1 - ix0;
    const h = iy1 - iy0;
    const a = new Uint8Array(w * h);
    for (let py = 0; py < h; py++) {
      const gy = iy0 + py;
      const covY = Math.min(gy + 1, y1) - Math.max(gy, y0);
      const row = py * w;
      if (covY >= 1 && x0 === ix0 && x1 === ix1) {
        a.fill(255, row, row + w);
        continue;
      }
      for (let px = 0; px < w; px++) {
        const gx = ix0 + px;
        const covX = Math.min(gx + 1, x1) - Math.max(gx, x0);
        a[row + px] = clampU8(covX * covY * 255);
      }
    }
    return trimSelection(ix0, iy0, w, h, a);
  }

  function ellipse(box) {
    const bw = Math.abs(box.w !== undefined ? box.w : box.width);
    const bh = Math.abs(box.h !== undefined ? box.h : box.height);
    if (bw <= 0 || bh <= 0) return null;
    const x0 = (box.w !== undefined ? box.w : box.width) >= 0 ? box.x : box.x - bw;
    const y0 = (box.h !== undefined ? box.h : box.height) >= 0 ? box.y : box.y - bh;
    const cx = x0 + bw * 0.5;
    const cy = y0 + bh * 0.5;
    const invRx = 2 / bw;
    const invRy = 2 / bh;
    const ix0 = Math.floor(x0);
    const iy0 = Math.floor(y0);
    const ix1 = Math.ceil(x0 + bw);
    const iy1 = Math.ceil(y0 + bh);
    const w = ix1 - ix0;
    const h = iy1 - iy0;
    const a = new Uint8Array(w * h);

    for (let py = 0; py < h; py++) {
      const gy = iy0 + py;
      const row = py * w;
      const nyClosest = clamp(cy, gy, gy + 1);
      const dyClosest = (nyClosest - cy) * invRy;
      const dyClosest2 = dyClosest * dyClosest;
      const dy0 = (gy - cy) * invRy;
      const dy1 = (gy + 1 - cy) * invRy;
      const dyFar2 = Math.max(dy0 * dy0, dy1 * dy1);

      for (let px = 0; px < w; px++) {
        const gx = ix0 + px;
        const nxClosest = clamp(cx, gx, gx + 1);
        const dxClosest = (nxClosest - cx) * invRx;
        if (dxClosest * dxClosest + dyClosest2 >= 1) continue;

        const dx0 = (gx - cx) * invRx;
        const dx1 = (gx + 1 - cx) * invRx;
        const dxFar2 = Math.max(dx0 * dx0, dx1 * dx1);
        if (dxFar2 + dyFar2 <= 1) {
          a[row + px] = 255;
          continue;
        }
        // 4x4 supersampling on boundary pixels handles high eccentricity cleanly.
        let hits = 0;
        for (let sy = 0; sy < 4; sy++) {
          const uy = (gy + (sy + 0.5) * 0.25 - cy) * invRy;
          const uy2 = uy * uy;
          for (let sx = 0; sx < 4; sx++) {
            const ux = (gx + (sx + 0.5) * 0.25 - cx) * invRx;
            if (ux * ux + uy2 <= 1) hits++;
          }
        }
        a[row + px] = (hits * 255 + 8) >> 4;
      }
    }
    return trimSelection(ix0, iy0, w, h, a);
  }

  function polygon(points) {
    if (!points || points.length < 3) return null;
    const n = points.length;
    const px = new Float64Array(n);
    const py = new Float64Array(n);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = ptX(points[i]);
      const y = ptY(points[i]);
      px[i] = x;
      py[i] = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const ix0 = Math.floor(minX);
    const iy0 = Math.floor(minY);
    const ix1 = Math.ceil(maxX);
    const iy1 = Math.ceil(maxY);
    const w = ix1 - ix0;
    const h = iy1 - iy0;
    if (w <= 0 || h <= 0) return null;

    const a = new Uint8Array(w * h);
    const rowCov = new Float32Array(w);
    const xs = [];

    for (let r = 0; r < h; r++) {
      rowCov.fill(0);
      const gy = iy0 + r;
      for (let sub = 0; sub < 4; sub++) {
        const sy = gy + (sub + 0.5) * 0.25;
        xs.length = 0;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const y0 = py[j], y1 = py[i];
          if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) {
            xs.push(px[j] + ((sy - y0) * (px[i] - px[j])) / (y1 - y0));
          }
        }
        if (xs.length < 2) continue;
        xs.sort((u, v) => u - v);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const xL = xs[k];
          const xR = xs[k + 1];
          if (xR <= xL) continue;
          const c0 = Math.max(0, Math.floor(xL) - ix0);
          const c1 = Math.min(w - 1, Math.floor(xR) - ix0);
          for (let c = c0; c <= c1; c++) {
            const gx = ix0 + c;
            const cov = Math.min(gx + 1, xR) - Math.max(gx, xL);
            if (cov > 0) rowCov[c] += cov * 0.25;
          }
        }
      }
      const off = r * w;
      for (let c = 0; c < w; c++) {
        if (rowCov[c] > 0) a[off + c] = clampU8(rowCov[c] * 255);
      }
    }
    return trimSelection(ix0, iy0, w, h, a);
  }

  function combine(a, b, mode) {
    if (mode === "add") {
      if (!a) return cloneSelection(b);
      if (!b) return cloneSelection(a);
      const x0 = Math.min(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const x1 = Math.max(a.x + a.w, b.x + b.w);
      const y1 = Math.max(a.y + a.h, b.y + b.h);
      const w = x1 - x0;
      const h = y1 - y0;
      const out = new Uint8Array(w * h);
      for (let py = 0; py < a.h; py++) {
        out.set(a.a.subarray(py * a.w, (py + 1) * a.w), (a.y - y0 + py) * w + (a.x - x0));
      }
      for (let py = 0; py < b.h; py++) {
        const dRow = (b.y - y0 + py) * w + (b.x - x0);
        const sRow = py * b.w;
        for (let px = 0; px < b.w; px++) {
          const sum = out[dRow + px] + b.a[sRow + px];
          out[dRow + px] = sum > 255 ? 255 : sum;
        }
      }
      return trimSelection(x0, y0, w, h, out);
    }

    if (mode === "subtract") {
      if (!a) return null;
      if (!b) return cloneSelection(a);
      const out = new Uint8Array(a.a);
      const x0 = Math.max(a.x, b.x);
      const y0 = Math.max(a.y, b.y);
      const x1 = Math.min(a.x + a.w, b.x + b.w);
      const y1 = Math.min(a.y + a.h, b.y + b.h);
      for (let gy = y0; gy < y1; gy++) {
        const aRow = (gy - a.y) * a.w;
        const bRow = (gy - b.y) * b.w;
        for (let gx = x0; gx < x1; gx++) {
          const diff = out[aRow + (gx - a.x)] - b.a[bRow + (gx - b.x)];
          out[aRow + (gx - a.x)] = diff > 0 ? diff : 0;
        }
      }
      return trimSelection(a.x, a.y, a.w, a.h, out);
    }

    if (mode === "intersect") {
      if (!a || !b) return null;
      const x0 = Math.max(a.x, b.x);
      const y0 = Math.max(a.y, b.y);
      const x1 = Math.min(a.x + a.w, b.x + b.w);
      const y1 = Math.min(a.y + a.h, b.y + b.h);
      if (x1 <= x0 || y1 <= y0) return null;
      const w = x1 - x0;
      const h = y1 - y0;
      const out = new Uint8Array(w * h);
      for (let py = 0; py < h; py++) {
        const aRow = (y0 + py - a.y) * a.w + (x0 - a.x);
        const bRow = (y0 + py - b.y) * b.w + (x0 - b.x);
        const oRow = py * w;
        for (let px = 0; px < w; px++) {
          out[oRow + px] = ((a.a[aRow + px] * b.a[bRow + px] + 127) / 255) | 0;
        }
      }
      return trimSelection(x0, y0, w, h, out);
    }

    throw new Error("Unknown combine mode: " + mode);
  }

  function invertSelection(sel, w, h) {
    if (w <= 0 || h <= 0) return null;
    const out = new Uint8Array(w * h);
    out.fill(255);
    if (sel) {
      const x0 = Math.max(0, sel.x);
      const y0 = Math.max(0, sel.y);
      const x1 = Math.min(w, sel.x + sel.w);
      const y1 = Math.min(h, sel.y + sel.h);
      for (let gy = y0; gy < y1; gy++) {
        const sRow = (gy - sel.y) * sel.w;
        const oRow = gy * w;
        for (let gx = x0; gx < x1; gx++) {
          out[oRow + gx] = 255 - sel.a[sRow + (gx - sel.x)];
        }
      }
    }
    return trimSelection(0, 0, w, h, out);
  }

  function grow(sel, px) {
    if (!sel) return null;
    if (px === 0) return cloneSelection(sel);

    if (px > 0) {
      const pad = Math.ceil(px) + 1;
      const nw = sel.w + pad * 2;
      const nh = sel.h + pad * 2;
      const dist = new Float64Array(nw * nh);
      dist.fill(EDT_INF);
      let hasCore = false;
      for (let y = 0; y < sel.h; y++) {
        const sRow = y * sel.w;
        const dRow = (y + pad) * nw + pad;
        for (let x = 0; x < sel.w; x++) {
          if (sel.a[sRow + x] >= 128) {
            dist[dRow + x] = 0;
            hasCore = true;
          }
        }
      }
      if (!hasCore) {
        for (let y = 0; y < sel.h; y++) {
          const sRow = y * sel.w;
          const dRow = (y + pad) * nw + pad;
          for (let x = 0; x < sel.w; x++) {
            if (sel.a[sRow + x] > 0) dist[dRow + x] = 0;
          }
        }
      }
      edt2d(dist, nw, nh);
      const out = new Uint8Array(nw * nh);
      for (let y = 0; y < nh; y++) {
        const row = y * nw;
        const inY = y >= pad && y < pad + sel.h;
        const sRow = (y - pad) * sel.w;
        for (let x = 0; x < nw; x++) {
          const d = Math.sqrt(dist[row + x]);
          let v = d <= px ? 255 : d >= px + 1 ? 0 : clampU8((px + 1 - d) * 255);
          if (inY && x >= pad && x < pad + sel.w) {
            const orig = sel.a[sRow + (x - pad)];
            if (orig > v) v = orig;
          }
          out[row + x] = v;
        }
      }
      return trimSelection(sel.x - pad, sel.y - pad, nw, nh, out);
    }

    // Shrink (px < 0): distance from outside pixels into the selection.
    const r = -px;
    const nw = sel.w + 2;
    const nh = sel.h + 2;
    const dist = new Float64Array(nw * nh);
    for (let y = 0; y < nh; y++) {
      const row = y * nw;
      for (let x = 0; x < nw; x++) {
        const inside = y >= 1 && y <= sel.h && x >= 1 && x <= sel.w &&
          sel.a[(y - 1) * sel.w + (x - 1)] >= 128;
        dist[row + x] = inside ? EDT_INF : 0;
      }
    }
    edt2d(dist, nw, nh);
    const out = new Uint8Array(sel.w * sel.h);
    for (let y = 0; y < sel.h; y++) {
      const sRow = y * sel.w;
      const dRow = (y + 1) * nw + 1;
      for (let x = 0; x < sel.w; x++) {
        const d = Math.sqrt(dist[dRow + x]);
        const v = d <= r ? 0 : d >= r + 1 ? 255 : clampU8((d - r) * 255);
        out[sRow + x] = Math.min(sel.a[sRow + x], v);
      }
    }
    return trimSelection(sel.x, sel.y, sel.w, sel.h, out);
  }

  function feather(sel, px) {
    if (!sel) return null;
    if (px <= 0) return cloneSelection(sel);
    const radii = px < 0.8 ? [1, 0, 0] : gaussianBoxRadii(px);
    const pad = radii[0] + radii[1] + radii[2] + 1;
    const nw = sel.w + pad * 2;
    const nh = sel.h + pad * 2;
    const plane = new Float32Array(nw * nh);
    const tmp = new Float32Array(nw * nh);
    for (let y = 0; y < sel.h; y++) {
      const sRow = y * sel.w;
      const dRow = (y + pad) * nw + pad;
      for (let x = 0; x < sel.w; x++) {
        plane[dRow + x] = sel.a[sRow + x];
      }
    }
    blurPlane(plane, tmp, nw, nh, px);
    const out = new Uint8Array(nw * nh);
    for (let i = 0; i < out.length; i++) {
      out[i] = clampU8(plane[i]);
    }
    return trimSelection(sel.x - pad, sel.y - pad, nw, nh, out);
  }

  // Traces closed clockwise outer loops and counter-clockwise hole loops for marching ants.
  function outline(sel) {
    if (!sel || sel.w <= 0 || sel.h <= 0) return [];
    const { x: ox, y: oy, w, h, a } = sel;
    const stride = w + 1;
    // Directions: 0=right(+1,0), 1=down(0,+1), 2=left(-1,0), 3=up(0,-1).
    const dx = [1, 0, -1, 0];
    const dy = [0, 1, 0, -1];
    // Bitmask per grid vertex stores outgoing directions (bits 0..3).
    const edges = new Map();

    function addEdge(vx, vy, dir) {
      const key = vy * stride + vx;
      edges.set(key, (edges.get(key) || 0) | (1 << dir));
    }

    for (let py = 0; py < h; py++) {
      const row = py * w;
      for (let px = 0; px < w; px++) {
        if (a[row + px] < 128) continue;
        if (py === 0 || a[row - w + px] < 128) addEdge(px, py, 0);
        if (px === w - 1 || a[row + px + 1] < 128) addEdge(px + 1, py, 1);
        if (py === h - 1 || a[row + w + px] < 128) addEdge(px + 1, py + 1, 2);
        if (px === 0 || a[row + px - 1] < 128) addEdge(px, py + 1, 3);
      }
    }

    const paths = [];
    for (const startKey of edges.keys()) {
      while (true) {
        let mask = edges.get(startKey) || 0;
        if (mask === 0) break;
        let dir = 0;
        while ((mask & (1 << dir)) === 0) dir++;

        const startX = startKey % stride;
        const startY = (startKey - startX) / stride;
        const pts = [];
        let vx = startX;
        let vy = startY;
        let prevDir = -1;
        const firstDir = dir;

        while (true) {
          const key = vy * stride + vx;
          const m = edges.get(key) || 0;
          edges.set(key, m & ~(1 << dir));
          if (dir !== prevDir) {
            pts.push({ x: ox + vx, y: oy + vy });
          }
          vx += dx[dir];
          vy += dy[dir];
          prevDir = dir;
          if (vx === startX && vy === startY) break;

          const nextMask = edges.get(vy * stride + vx) || 0;
          // Right turn resolves checkerboard saddles without self-crossing loops.
          const right = (dir + 1) & 3;
          if (nextMask & (1 << right)) {
            dir = right;
          } else if (nextMask & (1 << dir)) {
            dir = dir;
          } else {
            const left = (dir + 3) & 3;
            dir = (nextMask & (1 << left)) ? left : ((dir + 2) & 3);
          }
        }
        // Drop start vertex if first and last edges are collinear.
        if (pts.length > 2 && prevDir === firstDir) {
          pts.shift();
        }
        paths.push(pts);
      }
    }
    return paths;
  }

  async function wand(img, x, y, tolerance = 32, contiguous = true, said) {
    const w = img.width;
    const h = img.height;
    const sx = Math.floor(x);
    const sy = Math.floor(y);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
    const tol = Math.max(0, tolerance);
    const slicer = makeSlicer(said);

    if (isTiledSurface(img)) {
      const read = getTileReader(img);
      let lastKey = -1;
      let lastTile = null;
      function getTile(tx, ty) {
        const key = ty * 4096 + tx;
        if (key === lastKey) return lastTile;
        lastKey = key;
        lastTile = read(tx, ty);
        return lastTile;
      }
      const sTile = getTile(sx >> 8, sy >> 8);
      const sOff = (((sy & 255) << 8) + (sx & 255)) << 2;
      const r0 = sTile ? sTile[sOff] : 0;
      const g0 = sTile ? sTile[sOff + 1] : 0;
      const b0 = sTile ? sTile[sOff + 2] : 0;
      const a0 = sTile ? sTile[sOff + 3] : 0;
      const loR = r0 - tol, hiR = r0 + tol;
      const loG = g0 - tol, hiG = g0 + tol;
      const loB = b0 - tol, hiB = b0 + tol;
      const loA = a0 - tol, hiA = a0 + tol;
      const seedTrans = a0 === 0;

      function matchTiled(px, py) {
        const tile = getTile(px >> 8, py >> 8);
        if (!tile) return seedTrans || a0 <= tol;
        const o = (((py & 255) << 8) + (px & 255)) << 2;
        if (seedTrans) return tile[o + 3] <= tol;
        return (
          tile[o] >= loR && tile[o] <= hiR &&
          tile[o + 1] >= loG && tile[o + 1] <= hiG &&
          tile[o + 2] >= loB && tile[o + 2] <= hiB &&
          tile[o + 3] >= loA && tile[o + 3] <= hiA
        );
      }

      const mask = new Uint8Array(w * h);
      let minX = w, minY = h, maxX = -1, maxY = -1;
      if (!contiguous) {
        for (let py = 0; py < h; py++) {
          const row = py * w;
          for (let px = 0; px < w; px++) {
            if (matchTiled(px, py)) {
              mask[row + px] = 255;
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
          if ((py & 63) === 63 && !(await slicer.step(py / h))) return null;
        }
      } else {
        let stack = new Int32Array(16384);
        let sp = 0;
        stack[sp++] = sx;
        stack[sp++] = sy;
        let spans = 0;
        while (sp > 0) {
          const py = stack[--sp];
          const px = stack[--sp];
          const row = py * w;
          if (mask[row + px]) continue;
          let xl = px;
          while (xl > 0 && !mask[row + xl - 1] && matchTiled(xl - 1, py)) xl--;
          let xr = px;
          while (xr < w - 1 && !mask[row + xr + 1] && matchTiled(xr + 1, py)) xr++;
          mask.fill(255, row + xl, row + xr + 1);
          if (xl < minX) minX = xl;
          if (xr > maxX) maxX = xr;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
          for (let dir = -1; dir <= 1; dir += 2) {
            const ny = py + dir;
            if (ny < 0 || ny >= h) continue;
            const nrow = ny * w;
            let inSpan = false;
            for (let cx = xl; cx <= xr; cx++) {
              if (!mask[nrow + cx] && matchTiled(cx, ny)) {
                if (!inSpan) {
                  if (sp + 2 > stack.length) {
                    const grown = new Int32Array(stack.length * 2);
                    grown.set(stack);
                    stack = grown;
                  }
                  stack[sp++] = cx;
                  stack[sp++] = ny;
                  inSpan = true;
                }
              } else {
                inSpan = false;
              }
            }
          }
          if ((++spans & 511) === 0 && !(await slicer.step(Math.min(0.95, spans / (h * 4))))) return null;
        }
      }
      slicer.done();
      if (maxX < minX) return null;
      return cropMask(mask, w, minX, minY, maxX, maxY);
    }

    // Fast path for plain images: inline bounds checks avoid per-pixel closure overhead.
    const d = img.data;
    const seedOff = (sy * w + sx) << 2;
    const r0 = d[seedOff];
    const g0 = d[seedOff + 1];
    const b0 = d[seedOff + 2];
    const a0 = d[seedOff + 3];
    const loR = r0 - tol, hiR = r0 + tol;
    const loG = g0 - tol, hiG = g0 + tol;
    const loB = b0 - tol, hiB = b0 + tol;
    const loA = a0 - tol, hiA = a0 + tol;
    const seedTrans = a0 === 0;
    const mask = new Uint8Array(w * h);
    let minX = w, minY = h, maxX = -1, maxY = -1;

    if (!contiguous) {
      for (let py = 0; py < h; py++) {
        const row = py * w;
        let o = row << 2;
        if (seedTrans) {
          for (let px = 0; px < w; px++, o += 4) {
            if (d[o + 3] <= tol) {
              mask[row + px] = 255;
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
        } else {
          for (let px = 0; px < w; px++, o += 4) {
            if (
              d[o] >= loR && d[o] <= hiR &&
              d[o + 1] >= loG && d[o + 1] <= hiG &&
              d[o + 2] >= loB && d[o + 2] <= hiB &&
              d[o + 3] >= loA && d[o + 3] <= hiA
            ) {
              mask[row + px] = 255;
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
        }
        if ((py & 127) === 127 && !(await slicer.step(py / h))) return null;
      }
      slicer.done();
      if (maxX < minX) return null;
      return cropMask(mask, w, minX, minY, maxX, maxY);
    }

    let stack = new Int32Array(Math.max(16384, (w + h) * 4));
    let sp = 0;
    stack[sp++] = sx;
    stack[sp++] = sy;
    const wm1 = w - 1;
    let spans = 0;

    while (sp > 0) {
      const py = stack[--sp];
      const px = stack[--sp];
      const row = py * w;
      if (mask[row + px]) continue;

      let xl = px;
      let xr = px;
      if (seedTrans) {
        let o = (row + xl - 1) << 2;
        while (xl > 0 && !mask[row + xl - 1] && d[o + 3] <= tol) {
          xl--;
          o -= 4;
        }
        o = (row + xr + 1) << 2;
        while (xr < wm1 && !mask[row + xr + 1] && d[o + 3] <= tol) {
          xr++;
          o += 4;
        }
      } else {
        let o = (row + xl - 1) << 2;
        while (
          xl > 0 && !mask[row + xl - 1] &&
          d[o] >= loR && d[o] <= hiR &&
          d[o + 1] >= loG && d[o + 1] <= hiG &&
          d[o + 2] >= loB && d[o + 2] <= hiB &&
          d[o + 3] >= loA && d[o + 3] <= hiA
        ) {
          xl--;
          o -= 4;
        }
        o = (row + xr + 1) << 2;
        while (
          xr < wm1 && !mask[row + xr + 1] &&
          d[o] >= loR && d[o] <= hiR &&
          d[o + 1] >= loG && d[o + 1] <= hiG &&
          d[o + 2] >= loB && d[o + 2] <= hiB &&
          d[o + 3] >= loA && d[o + 3] <= hiA
        ) {
          xr++;
          o += 4;
        }
      }

      mask.fill(255, row + xl, row + xr + 1);
      if (xl < minX) minX = xl;
      if (xr > maxX) maxX = xr;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;

      for (let dir = -1; dir <= 1; dir += 2) {
        const ny = py + dir;
        if (ny < 0 || ny >= h) continue;
        const nrow = ny * w;
        let inSpan = false;
        let o = (nrow + xl) << 2;
        if (seedTrans) {
          for (let cx = xl; cx <= xr; cx++, o += 4) {
            if (!mask[nrow + cx] && d[o + 3] <= tol) {
              if (!inSpan) {
                if (sp + 2 > stack.length) {
                  const grown = new Int32Array(stack.length * 2);
                  grown.set(stack);
                  stack = grown;
                }
                stack[sp++] = cx;
                stack[sp++] = ny;
                inSpan = true;
              }
            } else {
              inSpan = false;
            }
          }
        } else {
          for (let cx = xl; cx <= xr; cx++, o += 4) {
            if (
              !mask[nrow + cx] &&
              d[o] >= loR && d[o] <= hiR &&
              d[o + 1] >= loG && d[o + 1] <= hiG &&
              d[o + 2] >= loB && d[o + 2] <= hiB &&
              d[o + 3] >= loA && d[o + 3] <= hiA
            ) {
              if (!inSpan) {
                if (sp + 2 > stack.length) {
                  const grown = new Int32Array(stack.length * 2);
                  grown.set(stack);
                  stack = grown;
                }
                stack[sp++] = cx;
                stack[sp++] = ny;
                inSpan = true;
              }
            } else {
              inSpan = false;
            }
          }
        }
      }
      if ((++spans & 511) === 0 && !(await slicer.step(Math.min(0.95, spans / (h * 4))))) return null;
    }

    slicer.done();
    if (maxX < minX) return null;
    return cropMask(mask, w, minX, minY, maxX, maxY);
  }

  function cropMask(mask, w, minX, minY, maxX, maxY) {
    const h = mask.length / w;
    if (minX === 0 && minY === 0 && maxX === w - 1 && maxY === h - 1) {
      return { x: 0, y: 0, w, h, a: mask };
    }
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const out = new Uint8Array(tw * th);
    for (let py = 0; py < th; py++) {
      const off = (minY + py) * w + minX;
      out.set(mask.subarray(off, off + tw), py * tw);
    }
    return { x: minX, y: minY, w: tw, h: th, a: out };
  }

  // ==================== 3. FILL ====================

  async function bucket(img, x, y, color, tolerance = 32, opts = {}, said) {
    const w = img.width;
    const h = img.height;
    const sx = Math.floor(x);
    const sy = Math.floor(y);
    const cb = said || (opts && opts.said);
    const slicer = makeSlicer(cb);
    const [cr, cg, cbCol, ca] = parseColor(color);
    const growPx = opts && opts.grow ? Math.round(opts.grow) : 0;
    const gapPx = opts && opts.gap ? clamp(Math.round(opts.gap), 0, 10) : 0;
    const sel = opts && opts.sel ? opts.sel : null;

    if (sx < 0 || sy < 0 || sx >= w || sy >= h) {
      return isTiledSurface(img) ? img : cloneImage(img);
    }

    const tiled = isTiledSurface(img);
    let srcData;
    if (tiled) {
      const read = getTileReader(img);
      srcData = new Uint8ClampedArray(w * h * 4);
      const tCols = Math.ceil(w / T);
      const tRows = Math.ceil(h / T);
      for (let ty = 0; ty < tRows; ty++) {
        for (let tx = 0; tx < tCols; tx++) {
          const tile = read(tx, ty);
          if (!tile) continue;
          const x0 = tx * T;
          const y0 = ty * T;
          const cw = Math.min(T, w - x0);
          const ch = Math.min(T, h - y0);
          for (let row = 0; row < ch; row++) {
            const sOff = row * T * 4;
            const dOff = ((y0 + row) * w + x0) * 4;
            srcData.set(tile.subarray(sOff, sOff + cw * 4), dOff);
          }
        }
      }
    } else {
      srcData = img.data;
    }

    const tol = Math.max(0, tolerance);
    const seedOff = (sy * w + sx) << 2;
    const r0 = srcData[seedOff], g0 = srcData[seedOff + 1], b0 = srcData[seedOff + 2], a0 = srcData[seedOff + 3];
    const loR = r0 - tol, hiR = r0 + tol;
    const loG = g0 - tol, hiG = g0 + tol;
    const loB = b0 - tol, hiB = b0 + tol;
    const loA = a0 - tol, hiA = a0 + tol;
    const seedTrans = a0 === 0;
    const total = w * h;

    let fillMask;
    if (gapPx === 0) {
      const selFilled = await wand({ width: w, height: h, data: srcData }, sx, sy, tol, true, cb ? (p) => cb(p * 0.7) : null);
      if (!selFilled) return tiled ? img : cloneImage(img);
      fillMask = new Uint8Array(total);
      for (let py = 0; py < selFilled.h; py++) {
        const sRow = py * selFilled.w;
        const dRow = (selFilled.y + py) * w + selFilled.x;
        for (let px = 0; px < selFilled.w; px++) {
          if (selFilled.a[sRow + px]) fillMask[dRow + px] = 1;
        }
      }
    } else {
      // Build open map (1 = matches seed color, 0 = line-art barrier).
      const open = new Uint8Array(total);
      const barrierDist = new Float64Array(total);
      for (let i = 0, o = 0; i < total; i++, o += 4) {
        const isOpen = seedTrans
          ? srcData[o + 3] <= tol
          : (
              srcData[o] >= loR && srcData[o] <= hiR &&
              srcData[o + 1] >= loG && srcData[o + 1] <= hiG &&
              srcData[o + 2] >= loB && srcData[o + 2] <= hiB &&
              srcData[o + 3] >= loA && srcData[o + 3] <= hiA
            );
        if (isOpen) {
          open[i] = 1;
          barrierDist[i] = EDT_INF;
        } else {
          barrierDist[i] = 0;
        }
      }
      if (!(await slicer.step(0.2))) return null;

      // Dilate line-art barriers by (gap + 1) / 2 to seal gaps of up to gapPx pixels.
      edt2d(barrierDist, w, h);
      if (!(await slicer.step(0.45))) return null;

      const sealR = (gapPx + 1) * 0.5;
      const sealR2 = sealR * sealR;
      const sealed = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        if (barrierDist[i] <= sealR2) sealed[i] = 1;
      }

      // If click lands inside the dilated margin next to a line, locate nearest unsealed open pixel.
      let seedIdx = sy * w + sx;
      fillMask = new Uint8Array(total);
      if (sealed[seedIdx]) {
        const visited = new Uint8Array(total);
        const q = [seedIdx];
        visited[seedIdx] = 1;
        let found = -1;
        let qHead = 0;
        const maxSteps = Math.floor(sealR) + 1;
        const distMap = new Int16Array(total);
        while (qHead < q.length) {
          const cur = q[qHead++];
          if (!sealed[cur]) {
            found = cur;
            break;
          }
          const cd = distMap[cur];
          if (cd >= maxSteps) continue;
          const cx = cur % w;
          const cy = (cur - cx) / w;
          const nbrs = [];
          if (cx > 0) nbrs.push(cur - 1);
          if (cx + 1 < w) nbrs.push(cur + 1);
          if (cy > 0) nbrs.push(cur - w);
          if (cy + 1 < h) nbrs.push(cur + w);
          for (let k = 0; k < nbrs.length; k++) {
            const ni = nbrs[k];
            if (!visited[ni] && open[ni]) {
              visited[ni] = 1;
              distMap[ni] = cd + 1;
              q.push(ni);
            }
          }
        }
        if (found >= 0) {
          seedIdx = found;
        } else {
          // Tiny enclosed pocket narrower than gap: fill the reached pocket directly.
          for (let k = 0; k < q.length; k++) fillMask[q[k]] = 1;
          seedIdx = -1;
        }
      }

      if (seedIdx >= 0) {
        let stack = new Int32Array(Math.max(16384, (w + h) * 4));
        let sp = 0;
        stack[sp++] = seedIdx % w;
        stack[sp++] = (seedIdx - (seedIdx % w)) / w;
        while (sp > 0) {
          const py = stack[--sp];
          const px = stack[--sp];
          const row = py * w;
          if (fillMask[row + px] || sealed[row + px]) continue;
          let xl = px;
          while (xl > 0 && !fillMask[row + xl - 1] && !sealed[row + xl - 1]) xl--;
          let xr = px;
          while (xr < w - 1 && !fillMask[row + xr + 1] && !sealed[row + xr + 1]) xr++;
          fillMask.fill(1, row + xl, row + xr + 1);
          for (let dir = -1; dir <= 1; dir += 2) {
            const ny = py + dir;
            if (ny < 0 || ny >= h) continue;
            const nrow = ny * w;
            let inSpan = false;
            for (let cx = xl; cx <= xr; cx++) {
              if (!fillMask[nrow + cx] && !sealed[nrow + cx]) {
                if (!inSpan) {
                  if (sp + 2 > stack.length) {
                    const grown = new Int32Array(stack.length * 2);
                    grown.set(stack);
                    stack = grown;
                  }
                  stack[sp++] = cx;
                  stack[sp++] = ny;
                  inSpan = true;
                }
              } else {
                inSpan = false;
              }
            }
          }
        }
        if (!(await slicer.step(0.65))) return null;

        // Recover the sealed margin up to the real line art without leaving the sealed band.
        const recoverSteps = Math.floor(sealR);
        let frontier = [];
        for (let py = 0; py < h; py++) {
          const row = py * w;
          for (let px = 0; px < w; px++) {
            const idx = row + px;
            if (!fillMask[idx]) continue;
            if (
              (px > 0 && open[idx - 1] && sealed[idx - 1]) ||
              (px + 1 < w && open[idx + 1] && sealed[idx + 1]) ||
              (py > 0 && open[idx - w] && sealed[idx - w]) ||
              (py + 1 < h && open[idx + w] && sealed[idx + w])
            ) {
              frontier.push(idx);
            }
          }
        }
        for (let step = 0; step < recoverSteps && frontier.length > 0; step++) {
          const next = [];
          for (let k = 0; k < frontier.length; k++) {
            const cur = frontier[k];
            const cx = cur % w;
            const cy = (cur - cx) / w;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = cy + dy;
              if (ny < 0 || ny >= h) continue;
              const nrow = ny * w;
              for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                const nx = cx + dx;
                if (nx < 0 || nx >= w) continue;
                const ni = nrow + nx;
                if (!fillMask[ni] && open[ni] && sealed[ni]) {
                  fillMask[ni] = 1;
                  next.push(ni);
                }
              }
            }
          }
          frontier = next;
        }
      }
    }

    if (!(await slicer.step(0.8))) return null;

    if (growPx !== 0) {
      const dist = new Float64Array(total);
      if (growPx > 0) {
        for (let i = 0; i < total; i++) dist[i] = fillMask[i] ? 0 : EDT_INF;
        edt2d(dist, w, h);
        const r2 = growPx * growPx;
        for (let i = 0; i < total; i++) {
          if (dist[i] <= r2) fillMask[i] = 1;
        }
      } else {
        const r2 = growPx * growPx;
        for (let i = 0; i < total; i++) dist[i] = fillMask[i] ? EDT_INF : 0;
        edt2d(dist, w, h);
        for (let i = 0; i < total; i++) {
          if (dist[i] <= r2) fillMask[i] = 0;
        }
      }
    }

    if (tiled) {
      const getWritable = getTileWriter(img);
      const tCols = Math.ceil(w / T);
      const tRows = Math.ceil(h / T);
      for (let ty = 0; ty < tRows; ty++) {
        for (let tx = 0; tx < tCols; tx++) {
          const x0 = tx * T;
          const y0 = ty * T;
          const cw = Math.min(T, w - x0);
          const ch = Math.min(T, h - y0);
          let touched = false;
          for (let row = 0; row < ch && !touched; row++) {
            const mOff = (y0 + row) * w + x0;
            for (let col = 0; col < cw; col++) {
              if (fillMask[mOff + col]) { touched = true; break; }
            }
          }
          if (!touched) continue;
          const tile = getWritable(tx, ty);
          for (let row = 0; row < ch; row++) {
            const gy = y0 + row;
            const mRow = gy * w + x0;
            const tRow = row * T;
            for (let col = 0; col < cw; col++) {
              if (!fillMask[mRow + col]) continue;
              const gx = x0 + col;
              let sa = ca;
              if (sel) {
                if (gx < sel.x || gy < sel.y || gx >= sel.x + sel.w || gy >= sel.y + sel.h) continue;
                const sVal = sel.a[(gy - sel.y) * sel.w + (gx - sel.x)];
                if (sVal === 0) continue;
                sa = ((ca * sVal + 127) / 255) | 0;
              }
              const ti = (tRow + col) << 2;
              if (ca === 0 && !sel) {
                tile[ti] = 0; tile[ti + 1] = 0; tile[ti + 2] = 0; tile[ti + 3] = 0;
              } else {
                blendOver(tile, ti, cr, cg, cbCol, sa);
              }
            }
          }
        }
      }
      slicer.done();
      return img;
    }

    const out = new Uint8ClampedArray(img.data);
    for (let py = 0; py < h; py++) {
      const mRow = py * w;
      for (let px = 0; px < w; px++) {
        if (!fillMask[mRow + px]) continue;
        let sa = ca;
        if (sel) {
          if (px < sel.x || py < sel.y || px >= sel.x + sel.w || py >= sel.y + sel.h) continue;
          const sVal = sel.a[(py - sel.y) * sel.w + (px - sel.x)];
          if (sVal === 0) continue;
          sa = ((ca * sVal + 127) / 255) | 0;
        }
        const oi = (mRow + px) << 2;
        if (ca === 0 && !sel) {
          out[oi] = 0; out[oi + 1] = 0; out[oi + 2] = 0; out[oi + 3] = 0;
        } else {
          blendOver(out, oi, cr, cg, cbCol, sa);
        }
      }
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  function buildGradientLut(colors) {
    const stops = [];
    if (!colors || colors.length === 0) {
      stops.push({ t: 0, c: [0, 0, 0, 255] }, { t: 1, c: [255, 255, 255, 255] });
    } else if (colors.length === 1) {
      const c = parseColor(colors[0].color || colors[0]);
      stops.push({ t: 0, c }, { t: 1, c });
    } else {
      for (let i = 0; i < colors.length; i++) {
        const item = colors[i];
        if (Array.isArray(item) || ArrayBuffer.isView(item) || item.r !== undefined) {
          stops.push({ t: i / (colors.length - 1), c: parseColor(item) });
        } else {
          const t = item.offset !== undefined ? item.offset
            : item.t !== undefined ? item.t
            : item.pos !== undefined ? item.pos
            : i / (colors.length - 1);
          stops.push({ t: clamp(t, 0, 1), c: parseColor(item.color || item) });
        }
      }
      stops.sort((a, b) => a.t - b.t);
    }

    const N = 1024;
    const lut = new Uint8ClampedArray(N * 4);
    let si = 0;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      while (si < stops.length - 2 && t > stops[si + 1].t) si++;
      const s0 = stops[si];
      const s1 = stops[Math.min(stops.length - 1, si + 1)];
      const span = s1.t - s0.t;
      const u = span > 1e-6 ? clamp((t - s0.t) / span, 0, 1) : 0;
      const c0 = s0.c;
      const c1 = s1.c;
      // Premultiplied stop interpolation prevents muddy halos fading into transparency.
      const a0 = c0[3];
      const a1 = c1[3];
      const a = a0 + (a1 - a0) * u;
      const oi = i << 2;
      if (a > 0.5) {
        const inv = 1 / a;
        lut[oi] = (c0[0] * a0 + (c1[0] * a1 - c0[0] * a0) * u) * inv;
        lut[oi + 1] = (c0[1] * a0 + (c1[1] * a1 - c0[1] * a0) * u) * inv;
        lut[oi + 2] = (c0[2] * a0 + (c1[2] * a1 - c0[2] * a0) * u) * inv;
        lut[oi + 3] = a;
      }
    }
    return lut;
  }

  async function gradient(edit, w, h, from, to, colors, kind = "linear", sel = null, said) {
    const slicer = makeSlicer(said);
    const fx = ptX(from);
    const fy = ptY(from);
    const dx = ptX(to) - fx;
    const dy = ptY(to) - fy;
    const len2 = dx * dx + dy * dy;
    const len = Math.sqrt(len2);
    const radial = kind === "radial";
    const lut = buildGradientLut(colors);

    let x0 = 0, y0 = 0, x1 = w, y1 = h;
    if (sel) {
      x0 = Math.max(0, sel.x);
      y0 = Math.max(0, sel.y);
      x1 = Math.min(w, sel.x + sel.w);
      y1 = Math.min(h, sel.y + sel.h);
    }
    if (x1 <= x0 || y1 <= y0) {
      slicer.done();
      return edit;
    }

    function sampleT(gx, gy) {
      const rx = gx + 0.5 - fx;
      const ry = gy + 0.5 - fy;
      let t;
      if (radial) {
        t = len > 1e-6 ? Math.hypot(rx, ry) / len : 1;
      } else {
        t = len2 > 1e-6 ? (rx * dx + ry * dy) / len2 : 0;
      }
      return t <= 0 ? 0 : t >= 1 ? 1023 : (t * 1023 + 0.5) | 0;
    }

    if (edit && edit.data instanceof Uint8ClampedArray) {
      const dst = edit.data;
      const imgW = edit.width || w;
      for (let gy = y0; gy < y1; gy++) {
        const sRow = sel ? (gy - sel.y) * sel.w : 0;
        const dRow = gy * imgW;
        for (let gx = x0; gx < x1; gx++) {
          const saMask = sel ? sel.a[sRow + (gx - sel.x)] : 255;
          if (saMask === 0) continue;
          const li = sampleT(gx, gy) << 2;
          const ga = saMask === 255 ? lut[li + 3] : ((lut[li + 3] * saMask + 127) / 255) | 0;
          blendOver(dst, (dRow + gx) << 2, lut[li], lut[li + 1], lut[li + 2], ga);
        }
        if (((gy - y0) & 31) === 31 && !(await slicer.step((gy - y0) / (y1 - y0)))) return null;
      }
      slicer.done();
      return edit;
    }

    // Tile-by-tile writes keep peak memory O(1) tiles even on 8192 x 8192 documents.
    const tx0 = x0 >> 8;
    const ty0 = y0 >> 8;
    const tx1 = (x1 - 1) >> 8;
    const ty1 = (y1 - 1) >> 8;
    const totalTiles = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
    let doneTiles = 0;

    for (let ty = ty0; ty <= ty1; ty++) {
      const py0 = Math.max(y0, ty << 8);
      const py1 = Math.min(y1, (ty + 1) << 8);
      for (let tx = tx0; tx <= tx1; tx++) {
        const px0 = Math.max(x0, tx << 8);
        const px1 = Math.min(x1, (tx + 1) << 8);

        if (sel) {
          let any = false;
          for (let gy = py0; gy < py1 && !any; gy++) {
            const sRow = (gy - sel.y) * sel.w - sel.x;
            for (let gx = px0; gx < px1; gx++) {
              if (sel.a[sRow + gx] !== 0) { any = true; break; }
            }
          }
          if (!any) {
            doneTiles++;
            continue;
          }
        }

        const tile = edit.tile(tx, ty);
        const baseX = tx << 8;
        const baseY = ty << 8;
        for (let gy = py0; gy < py1; gy++) {
          const tRow = (gy - baseY) << 8;
          const sRow = sel ? (gy - sel.y) * sel.w - sel.x : 0;
          for (let gx = px0; gx < px1; gx++) {
            const saMask = sel ? sel.a[sRow + gx] : 255;
            if (saMask === 0) continue;
            const li = sampleT(gx, gy) << 2;
            const ga = saMask === 255 ? lut[li + 3] : ((lut[li + 3] * saMask + 127) / 255) | 0;
            blendOver(tile, (tRow + (gx - baseX)) << 2, lut[li], lut[li + 1], lut[li + 2], ga);
          }
        }

        doneTiles++;
        if (!(await slicer.step(doneTiles / totalTiles))) return null;
      }
    }
    slicer.done();
    return edit;
  }

  // ==================== 4. TRANSFORM & MESH ====================

  // Closed-form projective mapping from unit square to quad [TL, TR, BR, BL].
  function squareToQuad(q) {
    const x0 = ptX(q[0]), y0 = ptY(q[0]);
    const x1 = ptX(q[1]), y1 = ptY(q[1]);
    const x2 = ptX(q[2]), y2 = ptY(q[2]);
    const x3 = ptX(q[3]), y3 = ptY(q[3]);
    const dx1 = x1 - x2;
    const dx2 = x3 - x2;
    const sx = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2;
    const dy2 = y3 - y2;
    const sy = y0 - y1 + y2 - y3;

    let a, b, c, d, e, f, g, h;
    if (Math.abs(sx) < 1e-10 && Math.abs(sy) < 1e-10) {
      a = x1 - x0; b = x2 - x1; c = x0;
      d = y1 - y0; e = y2 - y1; f = y0;
      g = 0; h = 0;
    } else {
      const det = dx1 * dy2 - dx2 * dy1;
      if (Math.abs(det) < 1e-12) return null;
      g = (sx * dy2 - sy * dx2) / det;
      h = (dx1 * sy - dy1 * sx) / det;
      a = x1 - x0 + g * x1;
      b = x3 - x0 + h * x3;
      c = x0;
      d = y1 - y0 + g * y1;
      e = y3 - y0 + h * y3;
      f = y0;
    }
    return [a, b, c, d, e, f, g, h, 1];
  }

  function invertMat3(m) {
    const [a, b, c, d, e, f, g, h, i] = m;
    const A = e * i - f * h;
    const B = c * h - b * i;
    const C = b * f - c * e;
    const D = f * g - d * i;
    const E = a * i - c * g;
    const F = c * d - a * f;
    const G = d * h - e * g;
    const H = b * g - a * h;
    const I = a * e - b * d;
    const det = a * A + b * D + c * G;
    if (Math.abs(det) < 1e-14) return null;
    const inv = 1 / det;
    return [A * inv, B * inv, C * inv, D * inv, E * inv, F * inv, G * inv, H * inv, I * inv];
  }

  async function transform(img, quad, said) {
    const slicer = makeSlicer(said);
    const sw = img.width;
    const sh = img.height;
    const src = img.data;
    const xs = [ptX(quad[0]), ptX(quad[1]), ptX(quad[2]), ptX(quad[3])];
    const ys = [ptY(quad[0]), ptY(quad[1]), ptY(quad[2]), ptY(quad[3])];
    const minX = Math.floor(Math.min(xs[0], xs[1], xs[2], xs[3]));
    const minY = Math.floor(Math.min(ys[0], ys[1], ys[2], ys[3]));
    const maxX = Math.ceil(Math.max(xs[0], xs[1], xs[2], xs[3]));
    const maxY = Math.ceil(Math.max(ys[0], ys[1], ys[2], ys[3]));
    const ow = Math.max(1, maxX - minX);
    const oh = Math.max(1, maxY - minY);
    const out = new Uint8ClampedArray(ow * oh * 4);

    const fwd = squareToQuad(quad);
    const inv = fwd ? invertMat3(fwd) : null;
    if (!inv) {
      slicer.done();
      return { x: minX, y: minY, width: ow, height: oh, data: out };
    }

    const [A, B, C, D, E, F, G, H, I] = inv;
    // Reference W sign at quad center guards against sampling behind the projection horizon.
    const cx = (xs[0] + xs[1] + xs[2] + xs[3]) * 0.25;
    const cy = (ys[0] + ys[1] + ys[2] + ys[3]) * 0.25;
    const wSign = G * cx + H * cy + I >= 0 ? 1 : -1;

    for (let py = 0; py < oh; py++) {
      const Y = minY + py + 0.5;
      const byC = B * Y + C;
      const eyF = E * Y + F;
      const hyI = H * Y + I;
      const rowOff = py * ow;

      for (let px = 0; px < ow; px++) {
        const X = minX + px + 0.5;
        const W = G * X + hyI;
        if (W * wSign <= 1e-7) continue;
        const invW = 1 / W;
        const u = (A * X + byC) * invW * sw;
        const v = (D * X + eyF) * invW * sh;
        if (u < -2 || v < -2 || u > sw + 2 || v > sh + 2) continue;

        // Local Jacobian measures footprint size to switch cleanly to area sampling on minification.
        const duX = (A * sw - u * G) * invW;
        const duY = (B * sw - u * H) * invW;
        const dvX = (D * sh - v * G) * invW;
        const dvY = (E * sh - v * H) * invW;
        const ru = 0.5 * (Math.abs(duX) + Math.abs(duY));
        const rv = 0.5 * (Math.abs(dvX) + Math.abs(dvY));
        const oi = (rowOff + px) << 2;

        if (ru > 0.625 || rv > 0.625) {
          const halfU = ru < 0.5 ? 0.5 : ru;
          const halfV = rv < 0.5 ? 0.5 : rv;
          sampleArea(src, sw, sh, u - halfU, v - halfV, u + halfU, v + halfV, out, oi);
        } else {
          sampleBilinearZero(src, sw, sh, u - 0.5, v - 0.5, out, oi);
        }
      }
      if ((py & 15) === 15 && !(await slicer.step(py / oh))) return null;
    }

    slicer.done();
    return { x: minX, y: minY, width: ow, height: oh, data: out };
  }

  function catmullToBezier1d(p0, p1, p2, p3) {
    return [
      p1,
      { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2,
    ];
  }

  function extractBezierPatches(grid) {
    const rows = grid.length;
    const cols = grid[0].length;
    const pts = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push({ x: ptX(grid[r][c]), y: ptY(grid[r][c]) });
      }
      pts.push(row);
    }

    const patches = [];
    if (rows >= 4 && cols >= 4 && (rows - 1) % 3 === 0 && (cols - 1) % 3 === 0) {
      const prCount = (rows - 1) / 3;
      const pcCount = (cols - 1) / 3;
      for (let pr = 0; pr < prCount; pr++) {
        for (let pc = 0; pc < pcCount; pc++) {
          const cp = [];
          for (let j = 0; j < 4; j++) {
            cp.push([
              pts[pr * 3 + j][pc * 3],
              pts[pr * 3 + j][pc * 3 + 1],
              pts[pr * 3 + j][pc * 3 + 2],
              pts[pr * 3 + j][pc * 3 + 3],
            ]);
          }
          patches.push({
            cp,
            u0: pc / pcCount,
            u1: (pc + 1) / pcCount,
            v0: pr / prCount,
            v1: (pr + 1) / prCount,
          });
        }
      }
      return patches;
    }

    // Fallback for non-(3k+1) grids: tensor-product Catmull-Rom converted to bicubic Bezier patches.
    const prCount = rows - 1;
    const pcCount = cols - 1;
    for (let pr = 0; pr < prCount; pr++) {
      for (let pc = 0; pc < pcCount; pc++) {
        const horiz = [];
        for (let j = -1; j <= 2; j++) {
          const rIdx = clamp(pr + j, 0, rows - 1);
          const p0 = pts[rIdx][clamp(pc - 1, 0, cols - 1)];
          const p1 = pts[rIdx][pc];
          const p2 = pts[rIdx][pc + 1];
          const p3 = pts[rIdx][clamp(pc + 2, 0, cols - 1)];
          horiz.push(catmullToBezier1d(p0, p1, p2, p3));
        }
        const cp = [[], [], [], []];
        for (let i = 0; i < 4; i++) {
          const colB = catmullToBezier1d(horiz[0][i], horiz[1][i], horiz[2][i], horiz[3][i]);
          for (let j = 0; j < 4; j++) cp[j][i] = colB[j];
        }
        patches.push({
          cp,
          u0: pc / pcCount,
          u1: (pc + 1) / pcCount,
          v0: pr / prCount,
          v1: (pr + 1) / prCount,
        });
      }
    }
    return patches;
  }

  function evalBicubic(cp, u, v, out) {
    const u1 = 1 - u, v1 = 1 - v;
    const bu0 = u1 * u1 * u1, bu1 = 3 * u1 * u1 * u, bu2 = 3 * u1 * u * u, bu3 = u * u * u;
    const bv0 = v1 * v1 * v1, bv1 = 3 * v1 * v1 * v, bv2 = 3 * v1 * v * v, bv3 = v * v * v;
    const du0 = -3 * u1 * u1, du1 = 3 * u1 * (1 - 3 * u), du2 = 3 * u * (2 - 3 * u), du3 = 3 * u * u;
    const dv0 = -3 * v1 * v1, dv1 = 3 * v1 * (1 - 3 * v), dv2 = 3 * v * (2 - 3 * v), dv3 = 3 * v * v;

    let x = 0, y = 0, dux = 0, duy = 0, dvx = 0, dvy = 0;
    const bv = [bv0, bv1, bv2, bv3];
    const dv = [dv0, dv1, dv2, dv3];
    for (let j = 0; j < 4; j++) {
      const row = cp[j];
      const rx = row[0].x * bu0 + row[1].x * bu1 + row[2].x * bu2 + row[3].x * bu3;
      const ry = row[0].y * bu0 + row[1].y * bu1 + row[2].y * bu2 + row[3].y * bu3;
      const rdux = row[0].x * du0 + row[1].x * du1 + row[2].x * du2 + row[3].x * du3;
      const rduy = row[0].y * du0 + row[1].y * du1 + row[2].y * du2 + row[3].y * du3;
      const wv = bv[j];
      const dwv = dv[j];
      x += rx * wv;
      y += ry * wv;
      dux += rdux * wv;
      duy += rduy * wv;
      dvx += rx * dwv;
      dvy += ry * dwv;
    }
    out[0] = x; out[1] = y;
    out[2] = dux; out[3] = duy;
    out[4] = dvx; out[5] = dvy;
  }

  async function mesh(img, grid, said) {
    const slicer = makeSlicer(said);
    const sw = img.width;
    const sh = img.height;
    const src = img.data;
    const patches = extractBezierPatches(grid);
    const ev = new Float64Array(6);

    // Pre-tessellate all patches to compute tight output bounds first.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const meshes = [];

    for (let p = 0; p < patches.length; p++) {
      const patch = patches[p];
      let pMinX = Infinity, pMinY = Infinity, pMaxX = -Infinity, pMaxY = -Infinity;
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 4; i++) {
          const pt = patch.cp[j][i];
          if (pt.x < pMinX) pMinX = pt.x;
          if (pt.x > pMaxX) pMaxX = pt.x;
          if (pt.y < pMinY) pMinY = pt.y;
          if (pt.y > pMaxY) pMaxY = pt.y;
        }
      }
      const span = Math.max(pMaxX - pMinX, pMaxY - pMinY);
      const segs = clamp(Math.ceil(span / 8), 8, 64);
      const vertsX = new Float64Array((segs + 1) * (segs + 1));
      const vertsY = new Float64Array((segs + 1) * (segs + 1));
      for (let j = 0; j <= segs; j++) {
        const v = j / segs;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          evalBicubic(patch.cp, u, v, ev);
          const idx = j * (segs + 1) + i;
          vertsX[idx] = ev[0];
          vertsY[idx] = ev[1];
          if (ev[0] < minX) minX = ev[0];
          if (ev[0] > maxX) maxX = ev[0];
          if (ev[1] < minY) minY = ev[1];
          if (ev[1] > maxY) maxY = ev[1];
        }
      }
      meshes.push({ patch, segs, vertsX, vertsY });
    }

    const ox = Math.floor(minX);
    const oy = Math.floor(minY);
    const ow = Math.max(1, Math.ceil(maxX) - ox);
    const oh = Math.max(1, Math.ceil(maxY) - oy);
    const out = new Uint8ClampedArray(ow * oh * 4);

    function isTopLeft(xa, ya, xb, yb) {
      return yb < ya || (yb === ya && xb < xa);
    }

    function rasterTri(patch, x0, y0, u0, v0, x1, y1, u1, v1, x2, y2, u2, v2) {
      let area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
      if (Math.abs(area) < 1e-8) return;
      if (area < 0) {
        let t;
        t = x1; x1 = x2; x2 = t;
        t = y1; y1 = y2; y2 = t;
        t = u1; u1 = u2; u2 = t;
        t = v1; v1 = v2; v2 = t;
        area = -area;
      }
      const invArea = 1 / area;
      const bMinX = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - ox);
      const bMaxX = Math.min(ow - 1, Math.ceil(Math.max(x0, x1, x2)) - ox);
      const bMinY = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - oy);
      const bMaxY = Math.min(oh - 1, Math.ceil(Math.max(y0, y1, y2)) - oy);
      const tl0 = isTopLeft(x1, y1, x2, y2);
      const tl1 = isTopLeft(x2, y2, x0, y0);
      const tl2 = isTopLeft(x0, y0, x1, y1);
      const uSpan = patch.u1 - patch.u0;
      const vSpan = patch.v1 - patch.v0;

      for (let py = bMinY; py <= bMaxY; py++) {
        const Y = oy + py + 0.5;
        const rowOff = py * ow;
        for (let px = bMinX; px <= bMaxX; px++) {
          const X = ox + px + 0.5;
          const e0 = (x2 - x1) * (Y - y1) - (y2 - y1) * (X - x1);
          const e1 = (x0 - x2) * (Y - y2) - (y0 - y2) * (X - x2);
          const e2 = (x1 - x0) * (Y - y0) - (y1 - y0) * (X - x0);
          if ((tl0 ? e0 < 0 : e0 <= 0) || (tl1 ? e1 < 0 : e1 <= 0) || (tl2 ? e2 < 0 : e2 <= 0)) {
            continue;
          }
          const w0 = e0 * invArea;
          const w1 = e1 * invArea;
          const w2 = e2 * invArea;
          let lu = w0 * u0 + w1 * u1 + w2 * u2;
          let lv = w0 * v0 + w1 * v1 + w2 * v2;

          // One Newton-Raphson step refines tessellated UVs onto the exact bicubic surface.
          evalBicubic(patch.cp, lu, lv, ev);
          const det = ev[2] * ev[5] - ev[3] * ev[4];
          if (Math.abs(det) > 1e-6) {
            const ex = ev[0] - X;
            const ey = ev[1] - Y;
            const du = (ex * ev[5] - ey * ev[4]) / det;
            const dv = (ev[2] * ey - ev[3] * ex) / det;
            if (Math.abs(du) < 0.25 && Math.abs(dv) < 0.25) {
              lu -= du;
              lv -= dv;
            }
          }

          const gu = patch.u0 + lu * uSpan;
          const gv = patch.v0 + lv * vSpan;
          const oi = (rowOff + px) << 2;
          sampleBilinearZero(src, sw, sh, gu * sw - 0.5, gv * sh - 0.5, out, oi);
        }
      }
    }

    for (let m = 0; m < meshes.length; m++) {
      const { patch, segs, vertsX, vertsY } = meshes[m];
      const stride = segs + 1;
      for (let j = 0; j < segs; j++) {
        const v0 = j / segs;
        const v1 = (j + 1) / segs;
        for (let i = 0; i < segs; i++) {
          const u0 = i / segs;
          const u1 = (i + 1) / segs;
          const i00 = j * stride + i;
          const i10 = i00 + 1;
          const i01 = i00 + stride;
          const i11 = i01 + 1;
          rasterTri(
            patch,
            vertsX[i00], vertsY[i00], u0, v0,
            vertsX[i10], vertsY[i10], u1, v0,
            vertsX[i11], vertsY[i11], u1, v1
          );
          rasterTri(
            patch,
            vertsX[i00], vertsY[i00], u0, v0,
            vertsX[i11], vertsY[i11], u1, v1,
            vertsX[i01], vertsY[i01], u0, v1
          );
        }
        if (!(await slicer.step((m + (j + 1) / segs) / meshes.length))) return null;
      }
    }

    slicer.done();
    return { x: ox, y: oy, width: ow, height: oh, data: out };
  }

  // ==================== 5. FILTERS ====================

  // Runs a point-wise RGBA transform on either a plain image or a sparse tiled surface.
  async function runPointFilter(img, pixelFn, said) {
    const slicer = makeSlicer(said);
    const w = img.width;
    const h = img.height;

    if (isTiledSurface(img)) {
      const read = getTileReader(img);
      const write = getTileWriter(img);
      const tCols = Math.ceil(w / T);
      const tRows = Math.ceil(h / T);
      const total = tCols * tRows;
      let done = 0;
      for (let ty = 0; ty < tRows; ty++) {
        const ch = Math.min(T, h - ty * T);
        for (let tx = 0; tx < tCols; tx++) {
          done++;
          const srcTile = read(tx, ty);
          if (!srcTile) continue;
          const dstTile = write(tx, ty);
          const cw = Math.min(T, w - tx * T);
          for (let row = 0; row < ch; row++) {
            const base = (row * T) << 2;
            for (let col = 0; col < cw; col++) {
              pixelFn(srcTile, dstTile, base + (col << 2));
            }
          }
          if (!(await slicer.step(done / total))) return null;
        }
      }
      slicer.done();
      return img;
    }

    const src = img.data;
    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < h; y++) {
      const rowOff = (y * w) << 2;
      const rowEnd = rowOff + (w << 2);
      for (let i = rowOff; i < rowEnd; i += 4) {
        pixelFn(src, out, i);
      }
      if ((y & 31) === 31 && !(await slicer.step(y / h))) return null;
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  async function blur(img, r, said) {
    const slicer = makeSlicer(said);
    if (r <= 0) {
      slicer.done();
      return cloneImage(img);
    }
    const w = img.width;
    const h = img.height;
    const src = img.data;
    const n = w * h;
    const pR = new Float32Array(n);
    const pG = new Float32Array(n);
    const pB = new Float32Array(n);
    const pA = new Float32Array(n);
    const tmp = new Float32Array(n);

    // Premultiply before blurring so transparent regions never bleed black fringes.
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const a = src[o + 3];
      if (a === 0) continue;
      const fa = a / 255;
      pR[i] = src[o] * fa;
      pG[i] = src[o + 1] * fa;
      pB[i] = src[o + 2] * fa;
      pA[i] = a;
    }
    if (!(await slicer.step(0.1))) return null;

    const planes = [pR, pG, pB, pA];
    const small = r < 0.8;
    const smallK = small ? Math.min(0.25, 0.5 * r * r) : 0;
    const radii = small ? null : gaussianBoxRadii(r);

    for (let c = 0; c < 4; c++) {
      const plane = planes[c];
      if (small) {
        smallGauss1dH(plane, tmp, w, h, smallK);
        smallGauss1dV(tmp, plane, w, h, smallK);
      } else {
        for (let p = 0; p < 3; p++) {
          boxBlur1dH(plane, tmp, w, h, radii[p]);
          if (!(await slicer.step(0.1 + (c * 3 + p + 0.5) * (0.8 / 12)))) return null;
          boxBlur1dV(tmp, plane, w, h, radii[p]);
        }
      }
      if (!(await slicer.step(0.1 + (c + 1) * 0.2))) return null;
    }

    const out = new Uint8ClampedArray(n * 4);
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const a = pA[i];
      if (a > 0.5) {
        const inv = 255 / a;
        out[o] = pR[i] * inv;
        out[o + 1] = pG[i] * inv;
        out[o + 2] = pB[i] * inv;
        out[o + 3] = a;
      }
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  async function sharpen(img, amount = 1, r = 1, said) {
    const slicer = makeSlicer(said);
    if (amount === 0 || r <= 0) {
      slicer.done();
      return cloneImage(img);
    }
    const blurred = await blur(img, r, said ? (p) => said(p * 0.75) : null);
    if (!blurred) return null;
    const src = img.data;
    const bd = blurred.data;
    const w = img.width;
    const h = img.height;
    const out = new Uint8ClampedArray(src.length);

    for (let y = 0; y < h; y++) {
      const rowOff = (y * w) << 2;
      const rowEnd = rowOff + (w << 2);
      for (let i = rowOff; i < rowEnd; i += 4) {
        const a = src[i + 3];
        if (a === 0) continue;
        out[i] = src[i] + amount * (src[i] - bd[i]);
        out[i + 1] = src[i + 1] + amount * (src[i + 1] - bd[i + 1]);
        out[i + 2] = src[i + 2] + amount * (src[i + 2] - bd[i + 2]);
        out[i + 3] = a;
      }
      if ((y & 31) === 31 && !(await slicer.step(0.75 + 0.25 * (y / h)))) return null;
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  async function noise(img, amount = 0.1, seed = 1, said) {
    const rng = makeRng(seed);
    const amp = amount * 255;
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      // Triangular noise approximates film grain without Box-Muller trig cost.
      dst[i] = src[i] + (rng() + rng() - 1) * amp;
      dst[i + 1] = src[i + 1] + (rng() + rng() - 1) * amp;
      dst[i + 2] = src[i + 2] + (rng() + rng() - 1) * amp;
      dst[i + 3] = a;
    }, said);
  }

  async function levels(img, black = 0, gamma = 1, white = 255, said) {
    let b = black;
    let wh = white;
    if (b >= 0 && wh > b && wh <= 1) {
      b *= 255;
      wh *= 255;
    }
    const span = Math.max(1e-6, wh - b);
    const invGamma = 1 / Math.max(1e-4, gamma);
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const t = clamp((v - b) / span, 0, 1);
      lut[v] = clampU8(Math.pow(t, invGamma) * 255);
    }
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      dst[i] = lut[src[i]];
      dst[i + 1] = lut[src[i + 1]];
      dst[i + 2] = lut[src[i + 2]];
      dst[i + 3] = a;
    }, said);
  }

  // Fritsch-Carlson monotone cubic spline avoids ringing/overshoot on S-curves.
  function buildCurveLut(points) {
    const lut = new Uint8Array(256);
    if (!points || points.length === 0) {
      for (let i = 0; i < 256; i++) lut[i] = i;
      return lut;
    }
    let maxCoord = 0;
    const raw = [];
    for (let i = 0; i < points.length; i++) {
      const x = ptX(points[i]);
      const y = ptY(points[i]);
      if (x > maxCoord) maxCoord = x;
      if (y > maxCoord) maxCoord = y;
      raw.push({ x, y });
    }
    const scale = maxCoord <= 1 ? 255 : 1;
    raw.sort((a, b) => a.x - b.x);
    const xs = [];
    const ys = [];
    for (let i = 0; i < raw.length; i++) {
      const x = raw[i].x * scale;
      const y = raw[i].y * scale;
      if (xs.length > 0 && Math.abs(x - xs[xs.length - 1]) < 1e-6) {
        ys[ys.length - 1] = y;
      } else {
        xs.push(x);
        ys.push(y);
      }
    }
    const n = xs.length;
    if (n === 1) {
      lut.fill(clampU8(ys[0]));
      return lut;
    }

    const d = new Float64Array(n - 1);
    const m = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) {
      d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
    }
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) * 0.5;
    }
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const a = m[i] / d[i];
        const b = m[i + 1] / d[i];
        const h = Math.hypot(a, b);
        if (h > 3) {
          const tau = 3 / h;
          m[i] = tau * a * d[i];
          m[i + 1] = tau * b * d[i];
        }
      }
    }

    let seg = 0;
    for (let v = 0; v < 256; v++) {
      if (v <= xs[0]) {
        lut[v] = clampU8(ys[0]);
        continue;
      }
      if (v >= xs[n - 1]) {
        lut[v] = clampU8(ys[n - 1]);
        continue;
      }
      while (seg < n - 2 && v > xs[seg + 1]) seg++;
      const dx = xs[seg + 1] - xs[seg];
      const t = (v - xs[seg]) / dx;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const val = h00 * ys[seg] + h10 * dx * m[seg] + h01 * ys[seg + 1] + h11 * dx * m[seg + 1];
      lut[v] = clampU8(val);
    }
    return lut;
  }

  async function curves(img, points, said) {
    let lutR, lutG, lutB;
    if (Array.isArray(points)) {
      lutR = lutG = lutB = buildCurveLut(points);
    } else {
      const master = points && points.rgb ? buildCurveLut(points.rgb) : null;
      const rBase = points && points.r ? buildCurveLut(points.r) : null;
      const gBase = points && points.g ? buildCurveLut(points.g) : null;
      const bBase = points && points.b ? buildCurveLut(points.b) : null;
      const id = buildCurveLut(null);
      lutR = new Uint8Array(256);
      lutG = new Uint8Array(256);
      lutB = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        const base = master ? master[i] : id[i];
        lutR[i] = rBase ? rBase[base] : base;
        lutG[i] = gBase ? gBase[base] : base;
        lutB[i] = bBase ? bBase[base] : base;
      }
    }
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      dst[i] = lutR[src[i]];
      dst[i + 1] = lutG[src[i + 1]];
      dst[i + 2] = lutB[src[i + 2]];
      dst[i + 3] = a;
    }, said);
  }

  function hueToRgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 0.5) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  async function hsl(img, hShift = 0, sShift = 0, lShift = 0, said) {
    const hDelta = (((hShift % 360) + 360) % 360) / 360;
    const sAdj = clamp(sShift, -1, 1);
    const lAdj = clamp(lShift, -1, 1);

    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      const r = src[i] / 255;
      const g = src[i + 1] / 255;
      const b = src[i + 2] / 255;
      const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
      let h = 0;
      let s = 0;
      let l = (max + min) * 0.5;
      const d = max - min;

      if (d > 1e-6) {
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        else if (max === g) h = ((b - r) / d + 2) / 6;
        else h = ((r - g) / d + 4) / 6;
      }

      h = (h + hDelta) % 1;
      if (s > 0) {
        s = sAdj >= 0 ? s + sAdj * (1 - s) : s * (1 + sAdj);
      }
      l = lAdj >= 0 ? l + lAdj * (1 - l) : l * (1 + lAdj);

      if (s <= 1e-6) {
        const v = l * 255;
        dst[i] = v; dst[i + 1] = v; dst[i + 2] = v; dst[i + 3] = a;
      } else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        dst[i] = hueToRgb(p, q, h + 1 / 3) * 255;
        dst[i + 1] = hueToRgb(p, q, h) * 255;
        dst[i + 2] = hueToRgb(p, q, h - 1 / 3) * 255;
        dst[i + 3] = a;
      }
    }, said);
  }

  function parseTriple(v) {
    if (!v) return [0, 0, 0];
    if (Array.isArray(v) || ArrayBuffer.isView(v)) return [v[0] || 0, v[1] || 0, v[2] || 0];
    return [v.r || 0, v.g || 0, v.b || 0];
  }

  async function balance(img, shadows, mids, highlights, said) {
    const sh = parseTriple(shadows);
    const md = parseTriple(mids);
    const hi = parseTriple(highlights);
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      const r = src[i], g = src[i + 1], b = src[i + 2];
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const inv = 1 - lum;
      // Quadratic Bernstein weights form a smooth partition of unity over luminance.
      const wS = inv * inv;
      const wM = 2 * lum * inv;
      const wH = lum * lum;
      dst[i] = r + (sh[0] * wS + md[0] * wM + hi[0] * wH) * 255;
      dst[i + 1] = g + (sh[1] * wS + md[1] * wM + hi[1] * wH) * 255;
      dst[i + 2] = b + (sh[2] * wS + md[2] * wM + hi[2] * wH) * 255;
      dst[i + 3] = a;
    }, said);
  }

  async function invertImage(img, said) {
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      dst[i] = 255 - src[i];
      dst[i + 1] = 255 - src[i + 1];
      dst[i + 2] = 255 - src[i + 2];
      dst[i + 3] = a;
    }, said);
  }

  // Dispatches between selection invert(sel, w, h) and image filter invert(img, said).
  function invert(first, second, third) {
    if (first && (first.data instanceof Uint8ClampedArray || isTiledSurface(first))) {
      return invertImage(first, second);
    }
    return invertSelection(first, second, third);
  }

  async function threshold(img, t = 128, said) {
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      const lum = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
      const v = lum >= t ? 255 : 0;
      dst[i] = v; dst[i + 1] = v; dst[i + 2] = v; dst[i + 3] = a;
    }, said);
  }

  async function posterize(img, n = 4, said) {
    const levelsCount = Math.max(2, Math.round(n));
    const step = 255 / (levelsCount - 1);
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      lut[v] = clampU8(Math.floor((v * levelsCount) / 256) * step);
    }
    return runPointFilter(img, (src, dst, i) => {
      const a = src[i + 3];
      if (a === 0) {
        dst[i] = 0; dst[i + 1] = 0; dst[i + 2] = 0; dst[i + 3] = 0;
        return;
      }
      dst[i] = lut[src[i]];
      dst[i + 1] = lut[src[i + 1]];
      dst[i + 2] = lut[src[i + 2]];
      dst[i + 3] = a;
    }, said);
  }

  async function mosaic(img, n = 8, said) {
    const slicer = makeSlicer(said);
    const cell = Math.max(1, Math.round(n));
    const w = img.width;
    const h = img.height;
    const src = img.data;
    const out = new Uint8ClampedArray(src.length);

    for (let by = 0; by < h; by += cell) {
      const y1 = Math.min(h, by + cell);
      for (let bx = 0; bx < w; bx += cell) {
        const x1 = Math.min(w, bx + cell);
        let pmR = 0, pmG = 0, pmB = 0, sumA = 0, count = 0;
        for (let y = by; y < y1; y++) {
          let o = (y * w + bx) << 2;
          for (let x = bx; x < x1; x++, o += 4) {
            const a = src[o + 3];
            pmR += src[o] * a;
            pmG += src[o + 1] * a;
            pmB += src[o + 2] * a;
            sumA += a;
            count++;
          }
        }
        const avgA = sumA / count;
        let r = 0, g = 0, b = 0, a = 0;
        if (avgA > 0.5) {
          const inv = 1 / sumA;
          r = pmR * inv;
          g = pmG * inv;
          b = pmB * inv;
          a = avgA;
        }
        for (let y = by; y < y1; y++) {
          let o = (y * w + bx) << 2;
          for (let x = bx; x < x1; x++, o += 4) {
            out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
          }
        }
      }
      if (!(await slicer.step(y1 / h))) return null;
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  async function motion(img, angle = 0, len = 10, said) {
    const slicer = makeSlicer(said);
    if (len <= 0.5) {
      slicer.done();
      return cloneImage(img);
    }
    const w = img.width;
    const h = img.height;
    const wm1 = w - 1;
    const hm1 = h - 1;
    const src = img.data;
    const out = new Uint8ClampedArray(src.length);
    const samples = Math.max(3, Math.ceil(len) | 1);
    const half = (samples - 1) * 0.5;
    const step = len / (samples - 1);
    const dx = Math.cos(angle) * step;
    const dy = Math.sin(angle) * step;
    const oxs = new Float32Array(samples);
    const oys = new Float32Array(samples);
    for (let k = 0; k < samples; k++) {
      oxs[k] = (k - half) * dx;
      oys[k] = (k - half) * dy;
    }
    const invSamples = 1 / samples;

    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        let pmR = 0, pmG = 0, pmB = 0, sumA = 0;
        for (let k = 0; k < samples; k++) {
          let sx = x + oxs[k];
          let sy = y + oys[k];
          if (sx < 0) sx = 0; else if (sx > wm1) sx = wm1;
          if (sy < 0) sy = 0; else if (sy > hm1) sy = hm1;
          const x0 = sx | 0;
          const y0 = sy | 0;
          const x1 = x0 < wm1 ? x0 + 1 : wm1;
          const y1 = y0 < hm1 ? y0 + 1 : hm1;
          const fx = sx - x0;
          const fy = sy - y0;
          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;
          const i00 = (y0 * w + x0) << 2;
          const i10 = (y0 * w + x1) << 2;
          const i01 = (y1 * w + x0) << 2;
          const i11 = (y1 * w + x1) << 2;
          const wa00 = w00 * src[i00 + 3];
          const wa10 = w10 * src[i10 + 3];
          const wa01 = w01 * src[i01 + 3];
          const wa11 = w11 * src[i11 + 3];
          pmR += src[i00] * wa00 + src[i10] * wa10 + src[i01] * wa01 + src[i11] * wa11;
          pmG += src[i00 + 1] * wa00 + src[i10 + 1] * wa10 + src[i01 + 1] * wa01 + src[i11 + 1] * wa11;
          pmB += src[i00 + 2] * wa00 + src[i10 + 2] * wa10 + src[i01 + 2] * wa01 + src[i11 + 2] * wa11;
          sumA += wa00 + wa10 + wa01 + wa11;
        }
        const avgA = sumA * invSamples;
        const oi = (rowOff + x) << 2;
        if (avgA > 0.5) {
          const inv = 1 / sumA;
          out[oi] = pmR * inv;
          out[oi + 1] = pmG * inv;
          out[oi + 2] = pmB * inv;
          out[oi + 3] = avgA;
        }
      }
      if ((y & 15) === 15 && !(await slicer.step(y / h))) return null;
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  async function glow(img, r = 10, amount = 0.5, said) {
    const slicer = makeSlicer(said);
    if (amount <= 0 || r <= 0) {
      slicer.done();
      return cloneImage(img);
    }
    const blurred = await blur(img, r, said ? (p) => said(p * 0.75) : null);
    if (!blurred) return null;
    const src = img.data;
    const bd = blurred.data;
    const w = img.width;
    const h = img.height;
    const out = new Uint8ClampedArray(src.length);

    for (let y = 0; y < h; y++) {
      const rowOff = (y * w) << 2;
      const rowEnd = rowOff + (w << 2);
      for (let i = rowOff; i < rowEnd; i += 4) {
        const sa = src[i + 3] / 255;
        const ba = bd[i + 3] / 255;
        const outA = Math.min(1, sa + ba * amount * (1 - sa));
        if (outA <= 1e-4) continue;
        const sr = (src[i] / 255) * sa;
        const sg = (src[i + 1] / 255) * sa;
        const sb = (src[i + 2] / 255) * sa;
        const br = (bd[i] / 255) * ba * amount;
        const bg = (bd[i + 1] / 255) * ba * amount;
        const bb = (bd[i + 2] / 255) * ba * amount;
        // Premultiplied screen blend adds bloom without blowing out highlights or losing outer alpha glow.
        const pr = Math.min(outA, sr + br * (1 - sr));
        const pg = Math.min(outA, sg + bg * (1 - sg));
        const pb = Math.min(outA, sb + bb * (1 - sb));
        const inv = 255 / outA;
        out[i] = pr * inv;
        out[i + 1] = pg * inv;
        out[i + 2] = pb * inv;
        out[i + 3] = outA * 255;
      }
      if ((y & 31) === 31 && !(await slicer.step(0.75 + 0.25 * (y / h)))) return null;
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  async function lineart(img, said) {
    const slicer = makeSlicer(said);
    const w = img.width;
    const h = img.height;
    const src = img.data;
    const n = w * h;
    const hist = new Uint32Array(256);

    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const a = src[o + 3] / 255;
      const lum = (0.2126 * src[o] + 0.7152 * src[o + 1] + 0.0722 * src[o + 2]) * a + 255 * (1 - a);
      hist[clampU8(lum)]++;
    }
    if (!(await slicer.step(0.3))) return null;

    // 92nd luminance percentile estimates scanned paper tone even under uneven lighting.
    const target = Math.floor(n * 0.92);
    let acc = 0;
    let p92 = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= target) {
        p92 = v;
        break;
      }
    }
    const paperWhite = Math.max(180, p92);
    const invPaper = 1 / paperWhite;

    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < h; y++) {
      const rowOff = (y * w) << 2;
      const rowEnd = rowOff + (w << 2);
      for (let i = rowOff; i < rowEnd; i += 4) {
        const srcA = src[i + 3];
        if (srcA === 0) continue;
        const lum = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
        const darkness = lum >= paperWhite ? 0 : (paperWhite - lum) * invPaper;
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
        out[i + 3] = darkness * srcA;
      }
      if ((y & 31) === 31 && !(await slicer.step(0.3 + 0.7 * (y / h)))) return null;
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  // Coarse-to-fine PatchMatch exemplar inpainting for healing marks up to 150 px.
  async function heal(img, mask, said) {
    const slicer = makeSlicer(said);
    const w = img.width;
    const h = img.height;
    const out = new Uint8ClampedArray(img.data);
    if (!mask) {
      slicer.done();
      return { width: w, height: h, data: out };
    }

    // Normalize mask into document-space bounding box + Uint8Array alpha.
    let mx0 = 0, my0 = 0, mw = w, mh = h, mAlpha;
    if (mask instanceof Uint8Array || mask instanceof Uint8ClampedArray) {
      mAlpha = mask;
    } else if (mask.a instanceof Uint8Array) {
      mx0 = mask.x | 0;
      my0 = mask.y | 0;
      mw = mask.w | 0;
      mh = mask.h | 0;
      mAlpha = mask.a;
    } else if (mask.data) {
      mw = mask.width || w;
      mh = mask.height || h;
      mAlpha = new Uint8Array(mw * mh);
      for (let i = 0; i < mAlpha.length; i++) mAlpha[i] = mask.data[i * 4 + 3];
    } else {
      slicer.done();
      return { width: w, height: h, data: out };
    }

    let hMinX = w, hMinY = h, hMaxX = -1, hMaxY = -1;
    const cx0 = Math.max(0, mx0);
    const cy0 = Math.max(0, my0);
    const cx1 = Math.min(w, mx0 + mw);
    const cy1 = Math.min(h, my0 + mh);
    for (let gy = cy0; gy < cy1; gy++) {
      const mRow = (gy - my0) * mw - mx0;
      for (let gx = cx0; gx < cx1; gx++) {
        if (mAlpha[mRow + gx] > 0) {
          if (gx < hMinX) hMinX = gx;
          if (gx > hMaxX) hMaxX = gx;
          if (gy < hMinY) hMinY = gy;
          if (gy > hMaxY) hMaxY = gy;
        }
      }
    }
    if (hMaxX < hMinX) {
      slicer.done();
      return { width: w, height: h, data: out };
    }

    const holeW = hMaxX - hMinX + 1;
    const holeH = hMaxY - hMinY + 1;
    const margin = clamp(Math.max(32, Math.max(holeW, holeH)), 32, 160);
    const rx0 = Math.max(0, hMinX - margin);
    const ry0 = Math.max(0, hMinY - margin);
    const rx1 = Math.min(w, hMaxX + 1 + margin);
    const ry1 = Math.min(h, hMaxY + 1 + margin);
    const rw = rx1 - rx0;
    const rh = ry1 - ry0;

    const roiImg = new Float32Array(rw * rh * 4);
    const roiMask = new Uint8Array(rw * rh);
    const roiSoft = new Uint8Array(rw * rh);
    for (let y = 0; y < rh; y++) {
      const gy = ry0 + y;
      const srcRow = (gy * w + rx0) << 2;
      const dstRow = (y * rw) << 2;
      for (let x = 0; x < rw; x++) {
        const s = srcRow + (x << 2);
        const d = dstRow + (x << 2);
        roiImg[d] = img.data[s];
        roiImg[d + 1] = img.data[s + 1];
        roiImg[d + 2] = img.data[s + 2];
        roiImg[d + 3] = img.data[s + 3];
        const gx = rx0 + x;
        if (gx >= mx0 && gy >= my0 && gx < mx0 + mw && gy < my0 + mh) {
          const mv = mAlpha[(gy - my0) * mw + (gx - mx0)];
          roiSoft[y * rw + x] = mv;
          if (mv > 0) roiMask[y * rw + x] = 1;
        }
      }
    }

    // Build coarse-to-fine pyramid so structure propagates across holes up to 150 px.
    const pyr = [{ w: rw, h: rh, img: roiImg, mask: roiMask }];
    let curW = rw, curH = rh, curHole = Math.max(holeW, holeH);
    while (curHole > 12 && curW >= 24 && curH >= 24 && pyr.length < 5) {
      const prev = pyr[pyr.length - 1];
      const nw = curW >> 1;
      const nh = curH >> 1;
      const nImg = new Float32Array(nw * nh * 4);
      const nMask = new Uint8Array(nw * nh);
      for (let y = 0; y < nh; y++) {
        for (let x = 0; x < nw; x++) {
          let r = 0, g = 0, b = 0, a = 0, valid = 0;
          let anyMasked = 0;
          for (let dy = 0; dy < 2; dy++) {
            const sy = Math.min(prev.h - 1, y * 2 + dy);
            for (let dx = 0; dx < 2; dx++) {
              const sx = Math.min(prev.w - 1, x * 2 + dx);
              const si = sy * prev.w + sx;
              if (prev.mask[si]) {
                anyMasked = 1;
              } else {
                const so = si << 2;
                r += prev.img[so];
                g += prev.img[so + 1];
                b += prev.img[so + 2];
                a += prev.img[so + 3];
                valid++;
              }
            }
          }
          const di = y * nw + x;
          nMask[di] = anyMasked;
          if (valid > 0) {
            const inv = 1 / valid;
            const doff = di << 2;
            nImg[doff] = r * inv;
            nImg[doff + 1] = g * inv;
            nImg[doff + 2] = b * inv;
            nImg[doff + 3] = a * inv;
          }
        }
      }
      pyr.push({ w: nw, h: nh, img: nImg, mask: nMask });
      curW = nw;
      curH = nh;
      curHole >>= 1;
    }

    function diffuseInit(level, iters) {
      const { w: lw, h: lh, img: lImg, mask: lMask } = level;
      // Seed unknown pixels with boundary average before Gauss-Seidel harmonic relaxation.
      let br = 0, bg = 0, bb = 0, ba = 0, bc = 0;
      for (let i = 0; i < lw * lh; i++) {
        if (!lMask[i]) {
          const o = i << 2;
          br += lImg[o]; bg += lImg[o + 1]; bb += lImg[o + 2]; ba += lImg[o + 3];
          bc++;
        }
      }
      if (bc > 0) {
        br /= bc; bg /= bc; bb /= bc; ba /= bc;
      }
      for (let i = 0; i < lw * lh; i++) {
        if (lMask[i]) {
          const o = i << 2;
          lImg[o] = br; lImg[o + 1] = bg; lImg[o + 2] = bb; lImg[o + 3] = ba;
        }
      }
      for (let it = 0; it < iters; it++) {
        for (let y = 0; y < lh; y++) {
          const row = y * lw;
          for (let x = 0; x < lw; x++) {
            const i = row + x;
            if (!lMask[i]) continue;
            let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
            if (x > 0) { const o = (i - 1) << 2; sr += lImg[o]; sg += lImg[o + 1]; sb += lImg[o + 2]; sa += lImg[o + 3]; cnt++; }
            if (x + 1 < lw) { const o = (i + 1) << 2; sr += lImg[o]; sg += lImg[o + 1]; sb += lImg[o + 2]; sa += lImg[o + 3]; cnt++; }
            if (y > 0) { const o = (i - lw) << 2; sr += lImg[o]; sg += lImg[o + 1]; sb += lImg[o + 2]; sa += lImg[o + 3]; cnt++; }
            if (y + 1 < lh) { const o = (i + lw) << 2; sr += lImg[o]; sg += lImg[o + 1]; sb += lImg[o + 2]; sa += lImg[o + 3]; cnt++; }
            if (cnt > 0) {
              const o = i << 2;
              const inv = 1 / cnt;
              lImg[o] = sr * inv;
              lImg[o + 1] = sg * inv;
              lImg[o + 2] = sb * inv;
              lImg[o + 3] = sa * inv;
            }
          }
        }
      }
    }

    const rng = makeRng(0x517cc1b7 ^ (holeW * 977 + holeH * 31));
    const P = 3;
    const PATCH_AREA = (2 * P + 1) * (2 * P + 1);

    // Solve from coarsest pyramid level down to full resolution.
    for (let li = pyr.length - 1; li >= 0; li--) {
      const lv = pyr[li];
      const { w: lw, h: lh, img: lImg, mask: lMask } = lv;

      if (li === pyr.length - 1) {
        diffuseInit(lv, 36);
      } else {
        const coarse = pyr[li + 1];
        const cw = coarse.w;
        const ch = coarse.h;
        const cImg = coarse.img;
        for (let y = 0; y < lh; y++) {
          const sy = clamp((y + 0.5) * 0.5 - 0.5, 0, ch - 1);
          const y0 = Math.floor(sy);
          const y1 = Math.min(ch - 1, y0 + 1);
          const fy = sy - y0;
          const row = y * lw;
          for (let x = 0; x < lw; x++) {
            if (!lMask[row + x]) continue;
            const sx = clamp((x + 0.5) * 0.5 - 0.5, 0, cw - 1);
            const x0 = Math.floor(sx);
            const x1 = Math.min(cw - 1, x0 + 1);
            const fx = sx - x0;
            const w00 = (1 - fx) * (1 - fy);
            const w10 = fx * (1 - fy);
            const w01 = (1 - fx) * fy;
            const w11 = fx * fy;
            const i00 = (y0 * cw + x0) << 2;
            const i10 = (y0 * cw + x1) << 2;
            const i01 = (y1 * cw + x0) << 2;
            const i11 = (y1 * cw + x1) << 2;
            const o = (row + x) << 2;
            lImg[o] = cImg[i00] * w00 + cImg[i10] * w10 + cImg[i01] * w01 + cImg[i11] * w11;
            lImg[o + 1] = cImg[i00 + 1] * w00 + cImg[i10 + 1] * w10 + cImg[i01 + 1] * w01 + cImg[i11 + 1] * w11;
            lImg[o + 2] = cImg[i00 + 2] * w00 + cImg[i10 + 2] * w10 + cImg[i01 + 2] * w01 + cImg[i11 + 2] * w11;
            lImg[o + 3] = cImg[i00 + 3] * w00 + cImg[i10 + 3] * w10 + cImg[i01 + 3] * w01 + cImg[i11 + 3] * w11;
          }
        }
      }

      if (lw < 2 * P + 1 || lh < 2 * P + 1) continue;

      // 2D prefix sum tests patch validity and hole overlap in O(1).
      const psW = lw + 1;
      const ps = new Int32Array(psW * (lh + 1));
      for (let y = 0; y < lh; y++) {
        let rowSum = 0;
        const mRow = y * lw;
        const pRow = (y + 1) * psW;
        const prevRow = y * psW;
        for (let x = 0; x < lw; x++) {
          rowSum += lMask[mRow + x];
          ps[pRow + x + 1] = ps[prevRow + x + 1] + rowSum;
        }
      }

      function maskCountInPatch(cx, cy) {
        const x0 = cx - P;
        const y0 = cy - P;
        const x1 = cx + P + 1;
        const y1 = cy + P + 1;
        return ps[y1 * psW + x1] - ps[y0 * psW + x1] - ps[y1 * psW + x0] + ps[y0 * psW + x0];
      }

      const validSrc = new Uint8Array(lw * lh);
      const validList = [];
      const isTarget = new Uint8Array(lw * lh);
      const targets = [];
      for (let y = P; y < lh - P; y++) {
        const row = y * lw;
        for (let x = P; x < lw - P; x++) {
          const cnt = maskCountInPatch(x, y);
          if (cnt === 0) {
            validSrc[row + x] = 1;
            validList.push(row + x);
          } else {
            isTarget[row + x] = 1;
            targets.push(row + x);
          }
        }
      }
      if (validList.length === 0 || targets.length === 0) {
        diffuseInit(lv, 24);
        continue;
      }

      const nnX = new Int32Array(lw * lh);
      const nnY = new Int32Array(lw * lh);
      const nnCost = new Float32Array(lw * lh);
      nnCost.fill(1e30);

      function patchDist(tx, ty, sx, sy, limit) {
        let sum = 0;
        for (let dy = -P; dy <= P; dy++) {
          const tRow = (ty + dy) * lw;
          const sRow = (sy + dy) * lw;
          for (let dx = -P; dx <= P; dx++) {
            const ti = tRow + tx + dx;
            const si = sRow + sx + dx;
            const to = ti << 2;
            const so = si << 2;
            const dr = lImg[to] - lImg[so];
            const dg = lImg[to + 1] - lImg[so + 1];
            const db = lImg[to + 2] - lImg[so + 2];
            const da = lImg[to + 3] - lImg[so + 3];
            // Known boundary pixels weigh 2x so seams lock tightly to surroundings.
            const wgt = lMask[ti] ? 1 : 2;
            sum += wgt * (dr * dr + dg * dg + db * db + da * da);
          }
          if (sum >= limit) return sum;
        }
        return sum;
      }

      for (let k = 0; k < targets.length; k++) {
        const ti = targets[k];
        const tx = ti % lw;
        const ty = (ti - tx) / lw;
        const pick = validList[(rng() * validList.length) | 0];
        const sx = pick % lw;
        const sy = (pick - sx) / lw;
        nnX[ti] = sx;
        nnY[ti] = sy;
        nnCost[ti] = patchDist(tx, ty, sx, sy, 1e30);
      }

      const emIters = li === 0 ? 3 : 4;
      const pmSweeps = li === 0 ? 3 : 4;
      const maxDim = Math.max(lw, lh);
      const accR = new Float32Array(lw * lh);
      const accG = new Float32Array(lw * lh);
      const accB = new Float32Array(lw * lh);
      const accA = new Float32Array(lw * lh);
      const accW = new Float32Array(lw * lh);

      for (let em = 0; em < emIters; em++) {
        if (em > 0) {
          for (let k = 0; k < targets.length; k++) {
            const ti = targets[k];
            const tx = ti % lw;
            const ty = (ti - tx) / lw;
            nnCost[ti] = patchDist(tx, ty, nnX[ti], nnY[ti], 1e30);
          }
        }

        for (let sw = 0; sw < pmSweeps; sw++) {
          const rev = (sw & 1) === 1;
          const step = rev ? -1 : 1;
          const kStart = rev ? targets.length - 1 : 0;
          const kEnd = rev ? -1 : targets.length;

          for (let k = kStart; k !== kEnd; k += step) {
            const ti = targets[k];
            const tx = ti % lw;
            const ty = (ti - tx) / lw;
            let bestX = nnX[ti];
            let bestY = nnY[ti];
            let bestC = nnCost[ti];

            // Propagate shifted neighbor matches.
            const nx1 = tx - step;
            if (nx1 >= P && nx1 < lw - P && isTarget[ty * lw + nx1]) {
              const ni = ty * lw + nx1;
              const cx = nnX[ni] + step;
              const cy = nnY[ni];
              if (cx >= P && cx < lw - P && validSrc[cy * lw + cx]) {
                const c = patchDist(tx, ty, cx, cy, bestC);
                if (c < bestC) { bestC = c; bestX = cx; bestY = cy; }
              }
            }
            const ny1 = ty - step;
            if (ny1 >= P && ny1 < lh - P && isTarget[ny1 * lw + tx]) {
              const ni = ny1 * lw + tx;
              const cx = nnX[ni];
              const cy = nnY[ni] + step;
              if (cy >= P && cy < lh - P && validSrc[cy * lw + cx]) {
                const c = patchDist(tx, ty, cx, cy, bestC);
                if (c < bestC) { bestC = c; bestX = cx; bestY = cy; }
              }
            }

            // Exponentially shrinking random search avoids local minima.
            for (let rad = maxDim; rad >= 1; rad >>= 1) {
              const minX = Math.max(P, bestX - rad);
              const maxX = Math.min(lw - 1 - P, bestX + rad);
              const minY = Math.max(P, bestY - rad);
              const maxY = Math.min(lh - 1 - P, bestY + rad);
              const cx = minX + ((rng() * (maxX - minX + 1)) | 0);
              const cy = minY + ((rng() * (maxY - minY + 1)) | 0);
              if (validSrc[cy * lw + cx]) {
                const c = patchDist(tx, ty, cx, cy, bestC);
                if (c < bestC) { bestC = c; bestX = cx; bestY = cy; }
              }
            }

            nnX[ti] = bestX;
            nnY[ti] = bestY;
            nnCost[ti] = bestC;
          }
          const prog = ((pyr.length - 1 - li) + (em + (sw + 1) / pmSweeps) / emIters) / pyr.length;
          if (!(await slicer.step(prog * 0.95))) return null;
        }

        // Overlapping patch voting reconstructs smooth, seamless textures.
        accR.fill(0); accG.fill(0); accB.fill(0); accA.fill(0); accW.fill(0);
        const normScale = PATCH_AREA * 500;
        for (let k = 0; k < targets.length; k++) {
          const ti = targets[k];
          const tx = ti % lw;
          const ty = (ti - tx) / lw;
          const sx = nnX[ti];
          const sy = nnY[ti];
          const wgt = 1 / (1 + nnCost[ti] / normScale);
          for (let dy = -P; dy <= P; dy++) {
            const tRow = (ty + dy) * lw;
            const sRow = (sy + dy) * lw;
            for (let dx = -P; dx <= P; dx++) {
              const di = tRow + tx + dx;
              if (!lMask[di]) continue;
              const so = (sRow + sx + dx) << 2;
              accR[di] += lImg[so] * wgt;
              accG[di] += lImg[so + 1] * wgt;
              accB[di] += lImg[so + 2] * wgt;
              accA[di] += lImg[so + 3] * wgt;
              accW[di] += wgt;
            }
          }
        }
        for (let i = 0; i < lw * lh; i++) {
          if (lMask[i] && accW[i] > 0) {
            const inv = 1 / accW[i];
            const o = i << 2;
            lImg[o] = accR[i] * inv;
            lImg[o + 1] = accG[i] * inv;
            lImg[o + 2] = accB[i] * inv;
            lImg[o + 3] = accA[i] * inv;
          }
        }
      }
    }

    // Write healed ROI back into output with soft mask feathering.
    for (let y = 0; y < rh; y++) {
      const gy = ry0 + y;
      const oRow = (gy * w + rx0) << 2;
      const rRow = y * rw;
      for (let x = 0; x < rw; x++) {
        const mv = roiSoft[rRow + x];
        if (mv === 0) continue;
        const oi = oRow + (x << 2);
        const ri = (rRow + x) << 2;
        if (mv === 255) {
          out[oi] = roiImg[ri];
          out[oi + 1] = roiImg[ri + 1];
          out[oi + 2] = roiImg[ri + 2];
          out[oi + 3] = roiImg[ri + 3];
        } else {
          const t = mv / 255;
          const inv = 1 - t;
          out[oi] = out[oi] * inv + roiImg[ri] * t;
          out[oi + 1] = out[oi + 1] * inv + roiImg[ri + 1] * t;
          out[oi + 2] = out[oi + 2] * inv + roiImg[ri + 2] * t;
          out[oi + 3] = out[oi + 3] * inv + roiImg[ri + 3] * t;
        }
      }
    }
    slicer.done();
    return { width: w, height: h, data: out };
  }

  // ==================== 6. GUIDES ====================

  function symmetry(kind, center, n = 4) {
    const cx = ptX(center);
    const cy = ptY(center);

    function unpack(a, b) {
      if (typeof a === "number") return [a, b];
      return [ptX(a), ptY(a)];
    }

    if (kind === "vertical") {
      return (p, yArg) => {
        const [x, y] = unpack(p, yArg);
        return [{ x, y }, { x: 2 * cx - x, y }];
      };
    }
    if (kind === "horizontal") {
      return (p, yArg) => {
        const [x, y] = unpack(p, yArg);
        return [{ x, y }, { x, y: 2 * cy - y }];
      };
    }
    if (kind === "quad") {
      return (p, yArg) => {
        const [x, y] = unpack(p, yArg);
        const mx = 2 * cx - x;
        const my = 2 * cy - y;
        return [{ x, y }, { x: mx, y }, { x, y: my }, { x: mx, y: my }];
      };
    }
    if (kind === "radial") {
      const count = Math.max(1, Math.round(n));
      const cosT = new Float64Array(count);
      const sinT = new Float64Array(count);
      for (let k = 0; k < count; k++) {
        const theta = (2 * Math.PI * k) / count;
        cosT[k] = Math.cos(theta);
        sinT[k] = Math.sin(theta);
      }
      return (p, yArg) => {
        const [x, y] = unpack(p, yArg);
        const dx = x - cx;
        const dy = y - cy;
        const out = new Array(count);
        out[0] = { x, y };
        for (let k = 1; k < count; k++) {
          out[k] = {
            x: cx + dx * cosT[k] - dy * sinT[k],
            y: cy + dx * sinT[k] + dy * cosT[k],
          };
        }
        return out;
      };
    }
    throw new Error("Unknown symmetry kind: " + kind);
  }

  function perspective(points) {
    const vps = (points || []).slice(0, 3).map((p) => ({ x: ptX(p), y: ptY(p) }));

    function snap(from, to) {
      const fx = ptX(from);
      const fy = ptY(from);
      const dx = ptX(to) - fx;
      const dy = ptY(to) - fy;
      if (dx * dx + dy * dy < 1e-12) return { x: fx, y: fy };

      const axes = [];
      for (let i = 0; i < vps.length; i++) {
        const vx = vps[i].x - fx;
        const vy = vps[i].y - fy;
        const vl = Math.hypot(vx, vy);
        if (vl > 1e-9) axes.push([vx / vl, vy / vl]);
      }
      // 1-point adds horizontal/vertical; 2-point adds axis perpendicular to the horizon.
      if (vps.length === 1) {
        axes.push([1, 0], [0, 1]);
      } else if (vps.length === 2) {
        const hx = vps[1].x - vps[0].x;
        const hy = vps[1].y - vps[0].y;
        const hl = Math.hypot(hx, hy);
        axes.push(hl > 1e-9 ? [-hy / hl, hx / hl] : [0, 1]);
      }
      if (axes.length === 0) return { x: ptX(to), y: ptY(to) };

      let bestDot = -1;
      let bestSigned = 0;
      let bestU = axes[0];
      for (let i = 0; i < axes.length; i++) {
        const u = axes[i];
        const dot = dx * u[0] + dy * u[1];
        const absDot = Math.abs(dot);
        if (absDot > bestDot) {
          bestDot = absDot;
          bestSigned = dot;
          bestU = u;
        }
      }
      return {
        x: fx + bestSigned * bestU[0],
        y: fy + bestSigned * bestU[1],
      };
    }

    // Callable directly or via .snap(from, to).
    snap.snap = snap;
    return snap;
  }

  return {
    liquify,
    wand,
    polygon,
    ellipse,
    rect,
    combine,
    invert,
    invertSelection,
    grow,
    feather,
    outline,
    bucket,
    gradient,
    transform,
    mesh,
    blur,
    sharpen,
    noise,
    levels,
    curves,
    hsl,
    balance,
    invertImage,
    threshold,
    posterize,
    mosaic,
    motion,
    glow,
    lineart,
    heal,
    symmetry,
    perspective,
    selection: { wand, polygon, ellipse, rect, combine, invert: invertSelection, grow, feather, outline },
    fill: { bucket, gradient },
    filters: {
      blur, sharpen, noise, levels, curves, hsl, balance,
      invert: invertImage, threshold, posterize, mosaic, motion, glow, lineart, heal,
    },
    guides: { symmetry, perspective },
  };
})();
if (typeof module !== "undefined") module.exports = PaintTools;
