"use strict";
const Scan = (() => {
  function createCore() {
    const A4_RATIO = 297 / 210;
    const LETTER_RATIO = 11 / 8.5;
    const MAX_ANGLE_COS = Math.cos((55 * Math.PI) / 180);

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function sampleBilinear(arr, w, h, fx, fy) {
      const x = clamp(fx, 0, w - 1);
      const y = clamp(fy, 0, h - 1);
      const x0 = x | 0;
      const y0 = y | 0;
      const x1 = x0 + 1 < w ? x0 + 1 : x0;
      const y1 = y0 + 1 < h ? y0 + 1 : y0;
      const tx = x - x0;
      const ty = y - y0;
      const r0 = y0 * w;
      const r1 = y1 * w;
      const top = arr[r0 + x0] * (1 - tx) + arr[r0 + x1] * tx;
      const bot = arr[r1 + x0] * (1 - tx) + arr[r1 + x1] * tx;
      return top * (1 - ty) + bot * ty;
    }

    function sampleImageLuma(img, fx, fy) {
      const w = img.width;
      const h = img.height;
      const d = img.data;
      const x = clamp(fx, 0, w - 1);
      const y = clamp(fy, 0, h - 1);
      const x0 = x | 0;
      const y0 = y | 0;
      const x1 = x0 + 1 < w ? x0 + 1 : x0;
      const y1 = y0 + 1 < h ? y0 + 1 : y0;
      const tx = x - x0;
      const ty = y - y0;
      const i00 = (y0 * w + x0) * 4;
      const i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4;
      const i11 = (y1 * w + x1) * 4;
      const v00 = 0.25 * d[i00] + 0.40 * d[i00 + 1] + 0.35 * d[i00 + 2];
      const v10 = 0.25 * d[i10] + 0.40 * d[i10 + 1] + 0.35 * d[i10 + 2];
      const v01 = 0.25 * d[i01] + 0.40 * d[i01 + 1] + 0.35 * d[i01 + 2];
      const v11 = 0.25 * d[i11] + 0.40 * d[i11 + 1] + 0.35 * d[i11 + 2];
      return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
    }

    function morph1D(src, dst, w, h, radius, isMax, horiz) {
      if (horiz) {
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const a = x - radius < 0 ? 0 : x - radius;
            const b = x + radius >= w ? w - 1 : x + radius;
            let v = src[row + a];
            if (isMax) {
              for (let i = a + 1; i <= b; i++) if (src[row + i] > v) v = src[row + i];
            } else {
              for (let i = a + 1; i <= b; i++) if (src[row + i] < v) v = src[row + i];
            }
            dst[row + x] = v;
          }
        }
      } else {
        for (let y = 0; y < h; y++) {
          const a = y - radius < 0 ? 0 : y - radius;
          const b = y + radius >= h ? h - 1 : y + radius;
          const row = y * w;
          for (let x = 0; x < w; x++) {
            let v = src[a * w + x];
            if (isMax) {
              for (let i = a + 1; i <= b; i++) {
                const t = src[i * w + x];
                if (t > v) v = t;
              }
            } else {
              for (let i = a + 1; i <= b; i++) {
                const t = src[i * w + x];
                if (t < v) v = t;
              }
            }
            dst[row + x] = v;
          }
        }
      }
    }

    function blur5(src, dst, tmp, w, h) {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const x0 = x < 2 ? 0 : x - 2;
          const x1 = x < 1 ? 0 : x - 1;
          const x3 = x + 1 >= w ? w - 1 : x + 1;
          const x4 = x + 2 >= w ? w - 1 : x + 2;
          tmp[row + x] = (
            src[row + x0] + 4 * src[row + x1] + 6 * src[row + x] +
            4 * src[row + x3] + src[row + x4]
          ) * 0.0625;
        }
      }
      for (let y = 0; y < h; y++) {
        const y0 = (y < 2 ? 0 : y - 2) * w;
        const y1 = (y < 1 ? 0 : y - 1) * w;
        const y2 = y * w;
        const y3 = (y + 1 >= h ? h - 1 : y + 1) * w;
        const y4 = (y + 2 >= h ? h - 1 : y + 2) * w;
        for (let x = 0; x < w; x++) {
          dst[y2 + x] = (
            tmp[y0 + x] + 4 * tmp[y1 + x] + 6 * tmp[y2 + x] +
            4 * tmp[y3 + x] + tmp[y4 + x]
          ) * 0.0625;
        }
      }
    }

    function angDiff(a, b) {
      let d = Math.abs(a - b);
      if (d > Math.PI * 0.5) d = Math.PI - d;
      return d;
    }

    function intersectLines(a, b, cx, cy) {
      const det = a.cos * b.sin - a.sin * b.cos;
      if (Math.abs(det) < 1e-4) return null;
      const dx = (a.rho * b.sin - a.sin * b.rho) / det;
      const dy = (a.cos * b.rho - a.rho * b.cos) / det;
      return [cx + dx, cy + dy];
    }

    function intersectNormalLines(l1, l2) {
      const det = l1.nx * l2.ny - l1.ny * l2.nx;
      if (Math.abs(det) < 1e-4) return null;
      const x = (l1.d * l2.ny - l1.ny * l2.d) / det;
      const y = (l1.nx * l2.d - l1.d * l2.nx) / det;
      return [x, y];
    }

    function orderCorners(pts) {
      let cx = 0, cy = 0;
      for (let i = 0; i < 4; i++) {
        cx += pts[i][0];
        cy += pts[i][1];
      }
      cx *= 0.25;
      cy *= 0.25;
      const cw = pts.slice().sort((a, b) =>
        Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx)
      );
      let rx = 1e-6, ry = 1e-6;
      for (let i = 0; i < 4; i++) {
        rx = Math.max(rx, Math.abs(cw[i][0] - cx));
        ry = Math.max(ry, Math.abs(cw[i][1] - cy));
      }
      let tlIdx = 0;
      let best = Infinity;
      for (let i = 0; i < 4; i++) {
        const s = (cw[i][0] - cx) / rx + (cw[i][1] - cy) / ry;
        if (s < best) {
          best = s;
          tlIdx = i;
        }
      }
      return [cw[tlIdx], cw[(tlIdx + 1) & 3], cw[(tlIdx + 2) & 3], cw[(tlIdx + 3) & 3]];
    }

    function checkQuadGeometry(pts, w, h, margin) {
      for (let i = 0; i < 4; i++) {
        const x = pts[i][0], y = pts[i][1];
        if (x < -margin || x > w + margin || y < -margin || y > h + margin) return null;
      }
      let area2 = 0;
      const lens = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) & 3];
        const c = pts[(i + 2) & 3];
        const dx1 = b[0] - a[0], dy1 = b[1] - a[1];
        const dx2 = c[0] - b[0], dy2 = c[1] - b[1];
        if (dx1 * dy2 - dy1 * dx2 <= 0) return null;
        const len = Math.hypot(dx1, dy1);
        if (len < 1e-3) return null;
        lens[i] = len;
        area2 += a[0] * b[1] - b[0] * a[1];
      }
      const area = Math.abs(area2) * 0.5;
      const imgArea = w * h;
      if (area < 0.15 * imgArea || area > 0.985 * imgArea) return null;

      for (let i = 0; i < 4; i++) {
        const prev = pts[(i + 3) & 3];
        const curr = pts[i];
        const next = pts[(i + 1) & 3];
        const ux = prev[0] - curr[0], uy = prev[1] - curr[1];
        const vx = next[0] - curr[0], vy = next[1] - curr[1];
        const cosA = (ux * vx + uy * vy) / (lens[(i + 3) & 3] * lens[i]);
        if (Math.abs(cosA) > MAX_ANGLE_COS) return null;
      }

      const minL = Math.min(lens[0], lens[1], lens[2], lens[3]);
      const maxL = Math.max(lens[0], lens[1], lens[2], lens[3]);
      if (minL < 0.18 * Math.min(w, h) || maxL / minL > 3.5) return null;
      if (Math.max(lens[0] / lens[2], lens[2] / lens[0]) > 2.3) return null;
      if (Math.max(lens[1] / lens[3], lens[3] / lens[1]) > 2.3) return null;
      return { area, lens };
    }

    function fitLineIRLS(xs, ys, count, initNx, initNy, minThresh) {
      const wts = new Float32Array(count);
      const res = new Float32Array(count);
      const absRes = new Float32Array(count);
      wts.fill(1);
      let nx = initNx, ny = initNy, d = 0;

      for (let iter = 0; iter < 4; iter++) {
        let sw = 0, mx = 0, my = 0;
        for (let i = 0; i < count; i++) {
          const wt = wts[i];
          sw += wt;
          mx += wt * xs[i];
          my += wt * ys[i];
        }
        if (sw < 1e-6) return null;
        mx /= sw;
        my /= sw;
        let sxx = 0, sxy = 0, syy = 0;
        for (let i = 0; i < count; i++) {
          const wt = wts[i];
          const dx = xs[i] - mx;
          const dy = ys[i] - my;
          sxx += wt * dx * dx;
          sxy += wt * dx * dy;
          syy += wt * dy * dy;
        }
        const phi = 0.5 * Math.atan2(2 * sxy, sxx - syy);
        nx = -Math.sin(phi);
        ny = Math.cos(phi);
        if (nx * initNx + ny * initNy < 0) {
          nx = -nx;
          ny = -ny;
        }
        d = nx * mx + ny * my;

        for (let i = 0; i < count; i++) {
          const r = nx * xs[i] + ny * ys[i] - d;
          res[i] = r;
          absRes[i] = Math.abs(r);
        }
        absRes.sort();
        const mad = absRes[count >> 1];
        const thresh = Math.max(minThresh, 1.8 * mad);
        for (let i = 0; i < count; i++) {
          const ar = Math.abs(res[i]);
          wts[i] = ar <= thresh ? 1 : (thresh / ar) * (thresh / ar);
        }
      }
      let inliers = 0;
      for (let i = 0; i < count; i++) {
        if (Math.abs(nx * xs[i] + ny * ys[i] - d) <= minThresh * 2.5) inliers++;
      }
      return { nx, ny, d, inliers };
    }

    function corners(img) {
      if (!img || !img.data || img.width < 32 || img.height < 32) return null;
      const W = img.width;
      const H = img.height;
      const data = img.data;
      const longSide = Math.max(W, H);
      const scale = longSide > 320 ? 320 / longSide : 1;
      const w = Math.max(16, Math.round(W * scale));
      const h = Math.max(16, Math.round(H * scale));
      const sx = W / w;
      const sy = H / h;

      // Exact area-weighted box downsample
      const luma = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        const fy0 = y * sy;
        const fy1 = (y + 1) * sy;
        const y0 = Math.floor(fy0);
        const y1 = Math.min(H, Math.ceil(fy1));
        for (let x = 0; x < w; x++) {
          const fx0 = x * sx;
          const fx1 = (x + 1) * sx;
          const x0 = Math.floor(fx0);
          const x1 = Math.min(W, Math.ceil(fx1));
          let sum = 0;
          let wSum = 0;
          for (let yy = y0; yy < y1; yy++) {
            const wy = Math.min(yy + 1, fy1) - Math.max(yy, fy0);
            let idx = (yy * W + x0) * 4;
            for (let xx = x0; xx < x1; xx++, idx += 4) {
              const wx = Math.min(xx + 1, fx1) - Math.max(xx, fx0);
              const ww = wx * wy;
              sum += ww * (0.25 * data[idx] + 0.40 * data[idx + 1] + 0.35 * data[idx + 2]);
              wSum += ww;
            }
          }
          luma[y * w + x] = wSum > 0 ? sum / wSum : 0;
        }
      }

      // 5-tap closing suppresses thin writing and wood grain without shifting straight edges
      const tmp = new Float32Array(w * h);
      const closed = new Float32Array(w * h);
      morph1D(luma, tmp, w, h, 2, true, true);
      morph1D(tmp, closed, w, h, 2, true, false);
      morph1D(closed, tmp, w, h, 2, false, true);
      morph1D(tmp, closed, w, h, 2, false, false);

      // Log-luminance normalizes multiplicative shadow gradients
      const logImg = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) logImg[i] = Math.log(closed[i] + 24);
      const blur = new Float32Array(w * h);
      blur5(logImg, blur, tmp, w, h);

      // Sobel gradients
      const gx = new Float32Array(w * h);
      const gy = new Float32Array(w * h);
      const mag = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++) {
        const r0 = (y - 1) * w;
        const r1 = y * w;
        const r2 = (y + 1) * w;
        for (let x = 1; x < w - 1; x++) {
          const dx = (
            (blur[r0 + x + 1] + 2 * blur[r1 + x + 1] + blur[r2 + x + 1]) -
            (blur[r0 + x - 1] + 2 * blur[r1 + x - 1] + blur[r2 + x - 1])
          ) * 0.125;
          const dy = (
            (blur[r2 + x - 1] + 2 * blur[r2 + x] + blur[r2 + x + 1]) -
            (blur[r0 + x - 1] + 2 * blur[r0 + x] + blur[r0 + x + 1])
          ) * 0.125;
          const idx = r1 + x;
          gx[idx] = dx;
          gy[idx] = dy;
          mag[idx] = Math.hypot(dx, dy);
        }
      }

      // Interpolated non-maximum suppression
      const nms = new Float32Array(w * h);
      const nmsVals = new Float32Array(w * h);
      let nmsCount = 0;
      for (let y = 2; y < h - 2; y++) {
        const row = y * w;
        for (let x = 2; x < w - 2; x++) {
          const idx = row + x;
          const m = mag[idx];
          if (m < 0.012) continue;
          const inv = 1 / m;
          const ux = gx[idx] * inv;
          const uy = gy[idx] * inv;
          const m1 = sampleBilinear(mag, w, h, x + ux, y + uy);
          const m2 = sampleBilinear(mag, w, h, x - ux, y - uy);
          if (m >= m1 && m >= m2) {
            nms[idx] = m;
            if (m > 0.014) nmsVals[nmsCount++] = m;
          }
        }
      }
      if (nmsCount < 40) return null;

      const sortedVals = nmsVals.subarray(0, nmsCount);
      sortedVals.sort();
      const p85 = sortedVals[Math.floor(nmsCount * 0.85)];
      const highT = clamp(p85 * 0.62, 0.030, 0.085);
      const lowT = Math.max(0.015, highT * 0.45);

      // Hysteresis edge tracking
      const edges = new Uint8Array(w * h);
      const stack = new Int32Array(w * h);
      let sp = 0;
      for (let y = 2; y < h - 2; y++) {
        const row = y * w;
        for (let x = 2; x < w - 2; x++) {
          const idx = row + x;
          if (nms[idx] >= highT && !edges[idx]) {
            edges[idx] = 1;
            stack[sp++] = idx;
          }
        }
      }
      while (sp > 0) {
        const idx = stack[--sp];
        const cx0 = idx % w;
        const cy0 = (idx - cx0) / w;
        for (let dy = -1; dy <= 1; dy++) {
          const ny0 = cy0 + dy;
          if (ny0 < 2 || ny0 >= h - 2) continue;
          const nRow = ny0 * w;
          for (let dx = -1; dx <= 1; dx++) {
            const nx0 = cx0 + dx;
            if (nx0 < 2 || nx0 >= w - 2) continue;
            const ni = nRow + nx0;
            if (!edges[ni] && nms[ni] >= lowT) {
              edges[ni] = 1;
              stack[sp++] = ni;
            }
          }
        }
      }

      // Centered gradient-guided Hough transform
      const nT = 180;
      const hCx = w * 0.5;
      const hCy = h * 0.5;
      const maxR = Math.ceil(Math.hypot(w, h) * 0.5) + 2;
      const nR = 2 * maxR + 1;
      const cosT = new Float32Array(nT);
      const sinT = new Float32Array(nT);
      for (let t = 0; t < nT; t++) {
        const rad = (t * Math.PI) / 180;
        cosT[t] = Math.cos(rad);
        sinT[t] = Math.sin(rad);
      }
      const acc = new Float32Array(nT * nR);
      const kW = [0.45, 0.85, 1.0, 0.85, 0.45];

      for (let y = 2; y < h - 2; y++) {
        const row = y * w;
        const py = y + 0.5 - hCy;
        for (let x = 2; x < w - 2; x++) {
          const idx = row + x;
          if (!edges[idx]) continue;
          const px = x + 0.5 - hCx;
          let ang = Math.atan2(gy[idx], gx[idx]);
          if (ang < 0) ang += Math.PI;
          if (ang >= Math.PI) ang -= Math.PI;
          const t0 = Math.round((ang * 180) / Math.PI) % 180;
          const wEdge = 0.5 + 0.5 * Math.min(1, mag[idx] / highT);
          for (let dt = -2; dt <= 2; dt++) {
            const wt = (t0 + dt + 180) % 180;
            const rhoF = px * cosT[wt] + py * sinT[wt] + maxR;
            const r0 = Math.floor(rhoF);
            const frac = rhoF - r0;
            const vw = wEdge * kW[dt + 2];
            const base = wt * nR;
            if (r0 >= 0 && r0 < nR) acc[base + r0] += vw * (1 - frac);
            if (r0 + 1 >= 0 && r0 + 1 < nR) acc[base + r0 + 1] += vw * frac;
          }
        }
      }

      // Wrap-aware NMS in Hough space
      const minVotes = Math.max(10, 0.08 * Math.min(w, h));
      const sectors = [[], [], [], [], [], []];
      for (let t = 0; t < nT; t++) {
        const base = t * nR;
        for (let r = 0; r < nR; r++) {
          const v = acc[base + r];
          if (v < minVotes) continue;
          let isMax = true;
          for (let dt = -6; dt <= 6 && isMax; dt++) {
            let wt = t + dt;
            let flip = false;
            if (wt < 0) { wt += 180; flip = true; }
            else if (wt >= 180) { wt -= 180; flip = true; }
            const wBase = wt * nR;
            const cr = flip ? 2 * maxR - r : r;
            const rLo = Math.max(0, cr - 8);
            const rHi = Math.min(nR - 1, cr + 8);
            for (let wr = rLo; wr <= rHi; wr++) {
              if (wt === t && wr === r) continue;
              const nv = acc[wBase + wr];
              if (nv > v || (nv === v && (wt < t || (wt === t && wr < r)))) {
                isMax = false;
                break;
              }
            }
          }
          if (isMax) {
            sectors[Math.floor(t / 30)].push({
              theta: (t * Math.PI) / 180,
              cos: cosT[t],
              sin: sinT[t],
              rho: r - maxR,
              votes: v
            });
          }
        }
      }

      // Sector-balanced top lines (up to 20)
      const lines = [];
      const extra = [];
      for (let s = 0; s < 6; s++) {
        sectors[s].sort((a, b) => b.votes - a.votes);
        for (let i = 0; i < Math.min(2, sectors[s].length); i++) lines.push(sectors[s][i]);
        for (let i = 2; i < Math.min(6, sectors[s].length); i++) extra.push(sectors[s][i]);
      }
      extra.sort((a, b) => b.votes - a.votes);
      for (let i = 0; i < extra.length && lines.length < 20; i++) lines.push(extra[i]);
      if (lines.length < 4) return null;

      // Build candidate opposite-side pairs
      const pairs = [];
      const maxOppAng = (52 * Math.PI) / 180;
      const minSep = 0.14 * Math.min(w, h);
      for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
          if (angDiff(lines[i].theta, lines[j].theta) > maxOppAng) continue;
          const dotN = lines[i].cos * lines[j].cos + lines[i].sin * lines[j].sin;
          const sep = Math.abs(lines[i].rho - (dotN >= 0 ? lines[j].rho : -lines[j].rho));
          if (sep < minSep && angDiff(lines[i].theta, lines[j].theta) < 0.12) continue;
          pairs.push([i, j]);
        }
      }

      const minCrossAng = (35 * Math.PI) / 180;
      const edgeDotMin = Math.max(0.025, lowT * 0.9);
      const normalOffs = [-1.6, -0.8, 0, 0.8, 1.6];
      let bestQuad = null;
      let bestScore = -1;

      function scoreQuad(pts, geom) {
        let sumEdgeCov = 0;
        let minEdgeCov = 1;
        let sumStepCov = 0;
        let sumDot = 0;
        const outVals = [];
        const M = 36;

        for (let s = 0; s < 4; s++) {
          const A = pts[s];
          const B = pts[(s + 1) & 3];
          const len = geom.lens[s];
          const tx = (B[0] - A[0]) / len;
          const ty = (B[1] - A[1]) / len;
          const nx = -ty;
          const ny = tx;

          let hits = 0;
          let hits0 = 0;
          let hits2 = 0;
          let stepHits = 0;
          let stepDen = 0;
          let sideDot = 0;

          for (let k = 0; k < M; k++) {
            const t = 0.06 + (0.88 * k) / (M - 1);
            const px = A[0] + t * (B[0] - A[0]);
            const py = A[1] + t * (B[1] - A[1]);
            const fx = px - 0.5;
            const fy = py - 0.5;

            let bestDot = -1;
            let bestAlign = 0;
            for (let oi = 0; oi < 5; oi++) {
              const d = normalOffs[oi];
              const sx0 = fx + d * nx;
              const sy0 = fy + d * ny;
              const gxs = sampleBilinear(gx, w, h, sx0, sy0);
              const gys = sampleBilinear(gy, w, h, sx0, sy0);
              const dot = gxs * nx + gys * ny;
              if (dot > bestDot) {
                bestDot = dot;
                const ms = Math.hypot(gxs, gys);
                bestAlign = ms > 1e-6 ? dot / ms : 0;
              }
            }
            if (bestDot >= edgeDotMin && bestAlign >= 0.72) {
              hits++;
              sideDot += bestDot;
              if (k < 12) hits0++;
              else if (k >= 24) hits2++;
            }

            const inVal = Math.max(
              sampleBilinear(closed, w, h, fx + 3 * nx, fy + 3 * ny),
              sampleBilinear(closed, w, h, fx + 5 * nx, fy + 5 * ny)
            );
            const ox = px - 3.5 * nx;
            const oy = py - 3.5 * ny;
            if (ox >= 0.5 && ox <= w - 0.5 && oy >= 0.5 && oy <= h - 0.5) {
              const outVal = 0.5 * (
                sampleBilinear(closed, w, h, fx - 3 * nx, fy - 3 * ny) +
                sampleBilinear(closed, w, h, fx - 5 * nx, fy - 5 * ny)
              );
              outVals.push(outVal);
              stepDen++;
              if (inVal - outVal >= 10 && inVal >= outVal * 1.07) stepHits++;
            }
          }

          const edgeCov = hits / M;
          const outerCov = (hits0 + hits2) / 24;
          const stepCov = stepDen > 0 ? stepHits / stepDen : 0;
          if (edgeCov < 0.50 || outerCov < 0.35 || stepCov < 0.55) return -1;
          sumEdgeCov += edgeCov;
          if (edgeCov < minEdgeCov) minEdgeCov = edgeCov;
          sumStepCov += stepCov;
          sumDot += hits > 0 ? sideDot / hits : 0;
        }

        const meanEdgeCov = sumEdgeCov * 0.25;
        const meanStepCov = sumStepCov * 0.25;
        if (meanEdgeCov < 0.68 || meanStepCov < 0.70 || outVals.length < 16) return -1;

        // Interior must be brighter than immediate exterior
        const inSamples = new Float32Array(25);
        let idxIn = 0;
        for (let iy = 0; iy < 5; iy++) {
          const v = 0.18 + 0.16 * iy;
          for (let ix = 0; ix < 5; ix++) {
            const u = 0.18 + 0.16 * ix;
            const qx = (1 - v) * ((1 - u) * pts[0][0] + u * pts[1][0]) +
                       v * ((1 - u) * pts[3][0] + u * pts[2][0]);
            const qy = (1 - v) * ((1 - u) * pts[0][1] + u * pts[1][1]) +
                       v * ((1 - u) * pts[3][1] + u * pts[2][1]);
            inSamples[idxIn++] = sampleBilinear(closed, w, h, qx - 0.5, qy - 0.5);
          }
        }
        inSamples.sort();
        const inBright = inSamples[16];
        outVals.sort((a, b) => a - b);
        const outBright = outVals[outVals.length >> 1];
        if (inBright < 75 || inBright - outBright < 12) return -1;

        const meanDot = sumDot * 0.25;
        const areaFrac = geom.area / (w * h);
        return (
          meanEdgeCov * 0.42 +
          minEdgeCov * 0.25 +
          meanStepCov * 0.20 +
          Math.min(1, meanDot / 0.12) * 0.13
        ) * (0.85 + 0.15 * Math.sqrt(areaFrac));
      }

      for (let pi = 0; pi < pairs.length; pi++) {
        const a1 = lines[pairs[pi][0]];
        const a2 = lines[pairs[pi][1]];
        for (let pj = pi + 1; pj < pairs.length; pj++) {
          const b1Idx = pairs[pj][0];
          const b2Idx = pairs[pj][1];
          if (b1Idx === pairs[pi][0] || b1Idx === pairs[pi][1] ||
              b2Idx === pairs[pi][0] || b2Idx === pairs[pi][1]) continue;
          const b1 = lines[b1Idx];
          const b2 = lines[b2Idx];
          if (angDiff(a1.theta, b1.theta) < minCrossAng) continue;

          const p0 = intersectLines(a1, b1, hCx, hCy);
          if (!p0 || p0[0] < -2 || p0[0] > w + 2 || p0[1] < -2 || p0[1] > h + 2) continue;
          const p1 = intersectLines(a1, b2, hCx, hCy);
          if (!p1 || p1[0] < -2 || p1[0] > w + 2 || p1[1] < -2 || p1[1] > h + 2) continue;
          const p2 = intersectLines(a2, b2, hCx, hCy);
          if (!p2 || p2[0] < -2 || p2[0] > w + 2 || p2[1] < -2 || p2[1] > h + 2) continue;
          const p3 = intersectLines(a2, b1, hCx, hCy);
          if (!p3 || p3[0] < -2 || p3[0] > w + 2 || p3[1] < -2 || p3[1] > h + 2) continue;

          const ordered = orderCorners([p0, p1, p2, p3]);
          const geom = checkQuadGeometry(ordered, w, h, 2);
          if (!geom) continue;
          const sc = scoreQuad(ordered, geom);
          if (sc > bestScore) {
            bestScore = sc;
            bestQuad = ordered;
          }
        }
      }
      if (!bestQuad) return null;

      // Stage A: subpixel line refinement on 320px smoothed gradient
      const stageALines = [];
      for (let s = 0; s < 4; s++) {
        const A = bestQuad[s];
        const B = bestQuad[(s + 1) & 3];
        const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const tx = (B[0] - A[0]) / len;
        const ty = (B[1] - A[1]) / len;
        const nx = -ty;
        const ny = tx;
        const initLine = { nx, ny, d: nx * A[0] + ny * A[1] };

        const M = 60;
        const candX = new Float32Array(M);
        const candY = new Float32Array(M);
        const candV = new Float32Array(M);
        const dots = new Float32Array(19);
        let cnt = 0;

        for (let k = 0; k < M; k++) {
          const t = 0.07 + (0.86 * k) / (M - 1);
          const px = A[0] + t * (B[0] - A[0]);
          const py = A[1] + t * (B[1] - A[1]);
          let bi = 0;
          let bv = -1e9;
          for (let j = 0; j < 19; j++) {
            const d = (j - 9) * 0.5;
            const gxs = sampleBilinear(gx, w, h, px - 0.5 + d * nx, py - 0.5 + d * ny);
            const gys = sampleBilinear(gy, w, h, px - 0.5 + d * nx, py - 0.5 + d * ny);
            const v = gxs * nx + gys * ny;
            dots[j] = v;
            if (v > bv) { bv = v; bi = j; }
          }
          let dOff = (bi - 9) * 0.5;
          if (bi > 0 && bi < 18 && dots[bi] > dots[bi - 1] && dots[bi] > dots[bi + 1]) {
            const denom = dots[bi - 1] - 2 * dots[bi] + dots[bi + 1];
            if (Math.abs(denom) > 1e-9) {
              dOff += clamp(0.25 * (dots[bi - 1] - dots[bi + 1]) / denom, -0.25, 0.25);
            }
          }
          candX[cnt] = px + dOff * nx;
          candY[cnt] = py + dOff * ny;
          candV[cnt] = bv;
          cnt++;
        }

        const vCopy = candV.slice(0, cnt);
        vCopy.sort();
        const vMin = Math.max(0.022, 0.35 * vCopy[cnt >> 1]);
        const fxArr = new Float32Array(cnt);
        const fyArr = new Float32Array(cnt);
        let fCnt = 0;
        for (let i = 0; i < cnt; i++) {
          if (candV[i] >= vMin) {
            fxArr[fCnt] = candX[i];
            fyArr[fCnt] = candY[i];
            fCnt++;
          }
        }
        let chosen = initLine;
        if (fCnt >= 12) {
          const fit = fitLineIRLS(fxArr, fyArr, fCnt, nx, ny, 0.35);
          if (fit) {
            const cosDiff = fit.nx * nx + fit.ny * ny;
            const midX = 0.5 * (A[0] + B[0]);
            const midY = 0.5 * (A[1] + B[1]);
            const shift = Math.abs(fit.nx * midX + fit.ny * midY - fit.d);
            if (cosDiff > Math.cos((8 * Math.PI) / 180) && shift <= 4.5) chosen = fit;
          }
        }
        stageALines.push(chosen);
      }

      let refinedScaled = bestQuad;
      const sp0 = intersectNormalLines(stageALines[3], stageALines[0]);
      const sp1 = intersectNormalLines(stageALines[0], stageALines[1]);
      const sp2 = intersectNormalLines(stageALines[1], stageALines[2]);
      const sp3 = intersectNormalLines(stageALines[2], stageALines[3]);
      if (sp0 && sp1 && sp2 && sp3) {
        const candA = orderCorners([sp0, sp1, sp2, sp3]);
        if (checkQuadGeometry(candA, w, h, 2.5)) refinedScaled = candA;
      }

      let fullPts = refinedScaled.map((p) => [p[0] * sx, p[1] * sy]);

      // Stage B: fine refinement on original image resolution
      if (scale < 0.9) {
        const step = Math.max(1, longSide / 800);
        const stageBLines = [];
        for (let s = 0; s < 4; s++) {
          const A = fullPts[s];
          const B = fullPts[(s + 1) & 3];
          const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const tx = (B[0] - A[0]) / len;
          const ty = (B[1] - A[1]) / len;
          const nx = -ty;
          const ny = tx;
          const initLine = { nx, ny, d: nx * A[0] + ny * A[1] };

          const M = 56;
          const candX = new Float32Array(M);
          const candY = new Float32Array(M);
          const candV = new Float32Array(M);
          const prof = new Float32Array(19);
          const deriv = new Float32Array(15);
          let cnt = 0;

          for (let k = 0; k < M; k++) {
            const t = 0.08 + (0.84 * k) / (M - 1);
            const px = A[0] + t * (B[0] - A[0]);
            const py = A[1] + t * (B[1] - A[1]);
            for (let j = 0; j < 19; j++) {
              const d = (j - 9) * 0.5 * step;
              const bx = px + d * nx - 0.5;
              const by = py + d * ny - 0.5;
              const avg = (
                sampleImageLuma(img, bx - step * tx, by - step * ty) +
                sampleImageLuma(img, bx, by) +
                sampleImageLuma(img, bx + step * tx, by + step * ty)
              ) / 3;
              prof[j] = Math.log(avg + 24);
            }
            let bi = 0;
            let bv = -1e9;
            for (let j = 0; j < 15; j++) {
              const c = j + 2;
              const dv = (prof[c + 2] + 2 * prof[c + 1] - 2 * prof[c - 1] - prof[c - 2]) / 6;
              deriv[j] = dv;
              if (dv > bv) { bv = dv; bi = j; }
            }
            let dOff = (bi - 7) * 0.5 * step;
            if (bi > 0 && bi < 14 && deriv[bi] > deriv[bi - 1] && deriv[bi] > deriv[bi + 1]) {
              const denom = deriv[bi - 1] - 2 * deriv[bi] + deriv[bi + 1];
              if (Math.abs(denom) > 1e-9) {
                dOff += clamp(
                  0.25 * step * (deriv[bi - 1] - deriv[bi + 1]) / denom,
                  -0.25 * step,
                  0.25 * step
                );
              }
            }
            candX[cnt] = px + dOff * nx;
            candY[cnt] = py + dOff * ny;
            candV[cnt] = bv;
            cnt++;
          }

          const vCopy = candV.slice(0, cnt);
          vCopy.sort();
          const vMin = Math.max(0.03, 0.35 * vCopy[cnt >> 1]);
          const fxArr = new Float32Array(cnt);
          const fyArr = new Float32Array(cnt);
          let fCnt = 0;
          for (let i = 0; i < cnt; i++) {
            if (candV[i] >= vMin) {
              fxArr[fCnt] = candX[i];
              fyArr[fCnt] = candY[i];
              fCnt++;
            }
          }
          let chosen = initLine;
          if (fCnt >= 20) {
            const fit = fitLineIRLS(fxArr, fyArr, fCnt, nx, ny, 0.6 * step);
            if (fit && fit.inliers / fCnt >= 0.55) {
              const cosDiff = fit.nx * nx + fit.ny * ny;
              const midX = 0.5 * (A[0] + B[0]);
              const midY = 0.5 * (A[1] + B[1]);
              const shift = Math.abs(fit.nx * midX + fit.ny * midY - fit.d);
              if (cosDiff > Math.cos((4 * Math.PI) / 180) && shift <= 2.5 * sx) chosen = fit;
            }
          }
          stageBLines.push(chosen);
        }

        const fp0 = intersectNormalLines(stageBLines[3], stageBLines[0]);
        const fp1 = intersectNormalLines(stageBLines[0], stageBLines[1]);
        const fp2 = intersectNormalLines(stageBLines[1], stageBLines[2]);
        const fp3 = intersectNormalLines(stageBLines[2], stageBLines[3]);
        if (fp0 && fp1 && fp2 && fp3) {
          const candB = orderCorners([fp0, fp1, fp2, fp3]);
          if (checkQuadGeometry(candB, W, H, 2.5 * sx)) fullPts = candB;
        }
      }

      const finalPts = orderCorners(fullPts).map((p) => [
        clamp(p[0], 0, W),
        clamp(p[1], 0, H)
      ]);
      if (!checkQuadGeometry(finalPts, W, H, 1)) return null;
      return finalPts;
    }

    function computeOutputSize(pts, outW, outH) {
      if (outW > 0 && outH > 0) {
        return { w: Math.max(1, Math.round(outW)), h: Math.max(1, Math.round(outH)) };
      }
      const topW = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const botW = Math.hypot(pts[2][0] - pts[3][0], pts[2][1] - pts[3][1]);
      const leftH = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
      const rightH = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
      const avgW = Math.max(1, (topW + botW) * 0.5);
      const avgH = Math.max(1, (leftH + rightH) * 0.5);
      const longDim = Math.min(2400, Math.max(1, Math.round(Math.max(topW, botW, leftH, rightH))));
      const landscape = avgW >= avgH;
      const aspect = landscape ? avgW / avgH : avgH / avgW;

      const dA4 = Math.abs(aspect - A4_RATIO) / A4_RATIO;
      const dLet = Math.abs(aspect - LETTER_RATIO) / LETTER_RATIO;
      let targetRatio = aspect;
      if (Math.min(dA4, dLet) <= 0.06) {
        targetRatio = dA4 <= dLet ? A4_RATIO : LETTER_RATIO;
      }

      if (outW > 0) {
        const w = Math.max(1, Math.round(outW));
        const h = Math.max(1, Math.round(landscape ? w / targetRatio : w * targetRatio));
        return { w, h };
      }
      if (outH > 0) {
        const h = Math.max(1, Math.round(outH));
        const w = Math.max(1, Math.round(landscape ? h * targetRatio : h / targetRatio));
        return { w, h };
      }
      const shortDim = Math.max(1, Math.round(longDim / targetRatio));
      return landscape ? { w: longDim, h: shortDim } : { w: shortDim, h: longDim };
    }

    // Inverse homography mapping destination [0,outW]x[0,outH] to source corners
    function computeHomography(pts, outW, outH) {
      const x0 = pts[0][0], y0 = pts[0][1];
      const x1 = pts[1][0], y1 = pts[1][1];
      const x2 = pts[2][0], y2 = pts[2][1];
      const x3 = pts[3][0], y3 = pts[3][1];
      const dx1 = x1 - x2;
      const dx2 = x3 - x2;
      const sx = x0 - x1 + x2 - x3;
      const dy1 = y1 - y2;
      const dy2 = y3 - y2;
      const sy = y0 - y1 + y2 - y3;
      const det = dx1 * dy2 - dx2 * dy1;
      let g = 0, h = 0;
      if (Math.abs(det) > 1e-12 && (Math.abs(sx) > 1e-12 || Math.abs(sy) > 1e-12)) {
        g = (sx * dy2 - sy * dx2) / det;
        h = (dx1 * sy - dy1 * sx) / det;
      }
      const a = x1 - x0 + g * x1;
      const b = x3 - x0 + h * x3;
      const c = x0;
      const d = y1 - y0 + g * y1;
      const e = y3 - y0 + h * y3;
      const f = y0;
      return [a / outW, b / outH, c, d / outW, e / outH, f, g / outW, h / outH];
    }

    function warpRows(img, H, outW, outData, yStart, yEnd) {
      const srcW = img.width;
      const srcH = img.height;
      const src = img.data;
      const maxX = srcW - 1;
      const maxY = srcH - 1;
      const h0 = H[0], h1 = H[1], h2 = H[2];
      const h3 = H[3], h4 = H[4], h5 = H[5];
      const h6 = H[6], h7 = H[7];

      for (let y = yStart; y < yEnd; y++) {
        const py = y + 0.5;
        let numX = h0 * 0.5 + h1 * py + h2;
        let numY = h3 * 0.5 + h4 * py + h5;
        let den = h6 * 0.5 + h7 * py + 1;
        let outIdx = y * outW * 4;

        for (let x = 0; x < outW; x++) {
          const invD = 1 / den;
          let fx = numX * invD - 0.5;
          let fy = numY * invD - 0.5;
          if (fx < 0) fx = 0;
          else if (fx > maxX) fx = maxX;
          if (fy < 0) fy = 0;
          else if (fy > maxY) fy = maxY;

          const x0 = fx | 0;
          const y0 = fy | 0;
          const x1 = x0 < maxX ? x0 + 1 : x0;
          const y1 = y0 < maxY ? y0 + 1 : y0;
          const tx = fx - x0;
          const ty = fy - y0;
          const w00 = (1 - tx) * (1 - ty);
          const w10 = tx * (1 - ty);
          const w01 = (1 - tx) * ty;
          const w11 = tx * ty;

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = (y0 * srcW + x1) * 4;
          const i01 = (y1 * srcW + x0) * 4;
          const i11 = (y1 * srcW + x1) * 4;

          outData[outIdx] = (src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11 + 0.5) | 0;
          outData[outIdx + 1] = (src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11 + 0.5) | 0;
          outData[outIdx + 2] = (src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11 + 0.5) | 0;
          outData[outIdx + 3] = (src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11 + 0.5) | 0;

          outIdx += 4;
          numX += h0;
          numY += h3;
          den += h6;
        }
      }
    }

    function warp(img, pts, outW, outH) {
      const size = computeOutputSize(pts, outW, outH);
      const H = computeHomography(pts, size.w, size.h);
      const outData = new Uint8ClampedArray(size.w * size.h * 4);
      warpRows(img, H, size.w, outData, 0, size.h);
      return { width: size.w, height: size.h, data: outData };
    }

    function histPercentile(hist, total, pct) {
      const target = Math.floor(total * pct);
      let acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc > target) return i;
      }
      return 255;
    }

    function smoothGrid(grid, cols, rows) {
      const tmp = new Float32Array(cols * rows);
      for (let pass = 0; pass < 2; pass++) {
        for (let r = 0; r < rows; r++) {
          const row = r * cols;
          if (cols >= 3) {
            tmp[row] = clamp((3 * grid[row] + 2 * grid[row + 1] - grid[row + 2]) * 0.25, 24, 255);
            for (let c = 1; c < cols - 1; c++) {
              tmp[row + c] = (grid[row + c - 1] + 2 * grid[row + c] + grid[row + c + 1]) * 0.25;
            }
            tmp[row + cols - 1] = clamp(
              (3 * grid[row + cols - 1] + 2 * grid[row + cols - 2] - grid[row + cols - 3]) * 0.25,
              24,
              255
            );
          } else {
            for (let c = 0; c < cols; c++) tmp[row + c] = grid[row + c];
          }
        }
        for (let c = 0; c < cols; c++) {
          if (rows >= 3) {
            grid[c] = clamp((3 * tmp[c] + 2 * tmp[cols + c] - tmp[2 * cols + c]) * 0.25, 24, 255);
            for (let r = 1; r < rows - 1; r++) {
              grid[r * cols + c] = (tmp[(r - 1) * cols + c] + 2 * tmp[r * cols + c] + tmp[(r + 1) * cols + c]) * 0.25;
            }
            const last = (rows - 1) * cols + c;
            grid[last] = clamp((3 * tmp[last] + 2 * tmp[last - cols] - tmp[last - 2 * cols]) * 0.25, 24, 255);
          } else {
            for (let r = 0; r < rows; r++) grid[r * cols + c] = tmp[r * cols + c];
          }
        }
      }
    }

    function estimateBg(img) {
      const W = img.width;
      const H = img.height;
      const data = img.data;
      const cell = Math.max(12, Math.round(Math.min(W, H) / 16));
      const cols = Math.max(2, Math.min(32, Math.min(W, Math.round(W / cell))));
      const rows = Math.max(2, Math.min(32, Math.min(H, Math.round(H / cell))));
      const n = cols * rows;
      const bgR = new Float32Array(n);
      const bgG = new Float32Array(n);
      const bgB = new Float32Array(n);
      const histR = new Int32Array(256);
      const histG = new Int32Array(256);
      const histB = new Int32Array(256);

      for (let gy = 0; gy < rows; gy++) {
        const y0 = Math.floor((gy * H) / rows);
        const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * H) / rows));
        for (let gx = 0; gx < cols; gx++) {
          const x0 = Math.floor((gx * W) / cols);
          const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * W) / cols));
          histR.fill(0);
          histG.fill(0);
          histB.fill(0);
          let cnt = 0;

          if (x1 - x0 >= 2 && y1 - y0 >= 2) {
            for (let y = y0; y + 1 < y1; y += 2) {
              const r0 = y * W;
              const r1 = (y + 1) * W;
              for (let x = x0; x + 1 < x1; x += 2) {
                const i0 = (r0 + x) * 4;
                const i1 = i0 + 4;
                const i2 = (r1 + x) * 4;
                const i3 = i2 + 4;
                histR[(data[i0] + data[i1] + data[i2] + data[i3] + 2) >> 2]++;
                histG[(data[i0 + 1] + data[i1 + 1] + data[i2 + 1] + data[i3 + 1] + 2) >> 2]++;
                histB[(data[i0 + 2] + data[i1 + 2] + data[i2 + 2] + data[i3 + 2] + 2) >> 2]++;
                cnt++;
              }
            }
          } else {
            for (let y = y0; y < y1; y++) {
              for (let x = x0; x < x1; x++) {
                const i = (y * W + x) * 4;
                histR[data[i]]++;
                histG[data[i + 1]]++;
                histB[data[i + 2]]++;
                cnt++;
              }
            }
          }

          const ci = gy * cols + gx;
          bgR[ci] = Math.max(24, histPercentile(histR, cnt, 0.80));
          bgG[ci] = Math.max(24, histPercentile(histG, cnt, 0.80));
          bgB[ci] = Math.max(24, histPercentile(histB, cnt, 0.80));
        }
      }

      const medR = bgR.slice().sort()[n >> 1];
      const medG = bgG.slice().sort()[n >> 1];
      const medB = bgB.slice().sort()[n >> 1];
      const floorR = Math.max(24, medR * 0.35);
      const floorG = Math.max(24, medG * 0.35);
      const floorB = Math.max(24, medB * 0.35);
      for (let i = 0; i < n; i++) {
        if (bgR[i] < floorR) bgR[i] = floorR;
        if (bgG[i] < floorG) bgG[i] = floorG;
        if (bgB[i] < floorB) bgB[i] = floorB;
      }

      smoothGrid(bgR, cols, rows);
      smoothGrid(bgG, cols, rows);
      smoothGrid(bgB, cols, rows);
      return { cols, rows, bgR, bgG, bgB };
    }

    function cleanRows(img, bg, mode, outData, yStart, yEnd) {
      const W = img.width;
      const H = img.height;
      const src = img.data;
      const { cols, rows, bgR, bgG, bgB } = bg;

      const x0Arr = new Int32Array(W);
      const x1Arr = new Int32Array(W);
      const txArr = new Float32Array(W);
      for (let x = 0; x < W; x++) {
        const fx = ((x + 0.5) * cols) / W - 0.5;
        const x0 = cols <= 2 ? 0 : (fx < 0 ? 0 : (fx >= cols - 1 ? cols - 2 : Math.floor(fx)));
        x0Arr[x] = x0;
        x1Arr[x] = Math.min(cols - 1, x0 + 1);
        txArr[x] = fx - x0;
      }

      const bp = 0.03;
      const invRange = 1 / (0.965 - bp);
      const inkLo = 0.52;
      const inkInvRange = 1 / (0.91 - inkLo);

      for (let y = yStart; y < yEnd; y++) {
        const fy = ((y + 0.5) * rows) / H - 0.5;
        const y0 = rows <= 2 ? 0 : (fy < 0 ? 0 : (fy >= rows - 1 ? rows - 2 : Math.floor(fy)));
        const y1 = Math.min(rows - 1, y0 + 1);
        const ty = fy - y0;
        const ity = 1 - ty;
        const r0 = y0 * cols;
        const r1 = y1 * cols;
        let idx = y * W * 4;

        for (let x = 0; x < W; x++, idx += 4) {
          const x0 = x0Arr[x];
          const x1 = x1Arr[x];
          const tx = txArr[x];
          const itx = 1 - tx;

          const bR = clamp(ity * (itx * bgR[r0 + x0] + tx * bgR[r0 + x1]) + ty * (itx * bgR[r1 + x0] + tx * bgR[r1 + x1]), 24, 255);
          const bG = clamp(ity * (itx * bgG[r0 + x0] + tx * bgG[r0 + x1]) + ty * (itx * bgG[r1 + x0] + tx * bgG[r1 + x1]), 24, 255);
          const bB = clamp(ity * (itx * bgB[r0 + x0] + tx * bgB[r0 + x1]) + ty * (itx * bgB[r1 + x0] + tx * bgB[r1 + x1]), 24, 255);

          const vr = src[idx] / bR;
          const vg = src[idx + 1] / bG;
          const vb = src[idx + 2] / bB;

          if (mode === "ink") {
            const luma = 0.299 * vr + 0.587 * vg + 0.114 * vb;
            const minC = vr < vg ? (vr < vb ? vr : vb) : (vg < vb ? vg : vb);
            const eff = 0.65 * luma + 0.35 * minC;
            const t = clamp((eff - inkLo) * inkInvRange, 0, 1);
            const v = Math.round(t * t * (3 - 2 * t) * 255);
            outData[idx] = v;
            outData[idx + 1] = v;
            outData[idx + 2] = v;
          } else {
            const fr = clamp((vr - bp) * invRange, 0, 1);
            const fg = clamp((vg - bp) * invRange, 0, 1);
            const fb = clamp((vb - bp) * invRange, 0, 1);
            if (mode === "grey") {
              const v = Math.round((0.299 * fr + 0.587 * fg + 0.114 * fb) * 255);
              outData[idx] = v;
              outData[idx + 1] = v;
              outData[idx + 2] = v;
            } else {
              outData[idx] = Math.round(fr * 255);
              outData[idx + 1] = Math.round(fg * 255);
              outData[idx + 2] = Math.round(fb * 255);
            }
          }
          outData[idx + 3] = src[idx + 3];
        }
      }
    }

    function clean(img, mode) {
      const W = img.width;
      const H = img.height;
      if (mode === "photo") {
        return { width: W, height: H, data: new Uint8ClampedArray(img.data) };
      }
      const m = mode === "grey" || mode === "ink" ? mode : "color";
      const bg = estimateBg(img);
      const outData = new Uint8ClampedArray(W * H * 4);
      cleanRows(img, bg, m, outData, 0, H);
      return { width: W, height: H, data: outData };
    }

    return {
      corners,
      warp,
      clean,
      computeOutputSize,
      computeHomography,
      warpRows,
      estimateBg,
      cleanRows
    };
  }

  const core = createCore();
  const { corners, warp, clean } = core;

  function tick() {
    return new Promise((r) => setTimeout(r, 0));
  }

  function createRunner() {
    let worker = null;
    let readyPromise = null;
    let nextId = 1;
    let dead = false;
    const pending = new Map();

    function ensureWorker() {
      if (readyPromise) return readyPromise;
      readyPromise = new Promise((resolve) => {
        if (
          dead ||
          typeof Worker !== "function" ||
          typeof Blob !== "function" ||
          typeof URL === "undefined" ||
          typeof URL.createObjectURL !== "function"
        ) {
          resolve(false);
          return;
        }
        let url = null;
        try {
          const src = `"use strict";
const core = (${createCore.toString()})();
self.onmessage = function(e) {
  const m = e.data;
  try {
    if (m.type === "ping") {
      self.postMessage({ id: m.id, ok: true });
      return;
    }
    if (m.type === "corners") {
      const res = core.corners({ width: m.width, height: m.height, data: new Uint8ClampedArray(m.buf) });
      self.postMessage({ id: m.id, ok: true, result: res });
      return;
    }
    if (m.type === "process") {
      const srcImg = { width: m.width, height: m.height, data: new Uint8ClampedArray(m.buf) };
      let out = core.warp(srcImg, m.corners, m.outW, m.outH);
      if (m.mode !== "photo") out = core.clean(out, m.mode);
      self.postMessage({ id: m.id, ok: true, width: out.width, height: out.height, buf: out.data.buffer }, [out.data.buffer]);
      return;
    }
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, err: String(err) });
  }
};`;
          const blob = new Blob([src], { type: "application/javascript" });
          url = URL.createObjectURL(blob);
          const w = new Worker(url);
          URL.revokeObjectURL(url);
          url = null;
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              try { w.terminate(); } catch (_) {}
              resolve(false);
            }
          }, 500);
          w.onerror = () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              try { w.terminate(); } catch (_) {}
              resolve(false);
            } else {
              for (const p of pending.values()) p.reject(new Error("worker failed"));
              pending.clear();
              worker = null;
            }
          };
          w.onmessage = (e) => {
            const m = e.data;
            if (!settled && m && m.id === 0) {
              settled = true;
              clearTimeout(timer);
              if (dead) {
                try { w.terminate(); } catch (_) {}
                resolve(false);
              } else {
                worker = w;
                resolve(true);
              }
              return;
            }
            const p = pending.get(m.id);
            if (!p) return;
            pending.delete(m.id);
            if (m.ok) p.resolve(m);
            else p.reject(new Error(m.err || "worker error"));
          };
          w.postMessage({ id: 0, type: "ping" });
        } catch (_) {
          if (url) URL.revokeObjectURL(url);
          resolve(false);
        }
      });
      return readyPromise;
    }

    function send(msg, transfers) {
      return new Promise((resolve, reject) => {
        if (!worker || dead) {
          reject(new Error("no worker"));
          return;
        }
        const id = nextId++;
        msg.id = id;
        pending.set(id, { resolve, reject });
        worker.postMessage(msg, transfers);
      });
    }

    async function runCorners(img) {
      const ok = await ensureWorker();
      if (ok && worker && !dead) {
        try {
          const copy = img.data.slice().buffer;
          const res = await send({ type: "corners", width: img.width, height: img.height, buf: copy }, [copy]);
          return res.result;
        } catch (_) {}
      }
      await tick();
      return corners(img);
    }

    async function runProcess(img, pts, mode, outW, outH, isAborted) {
      const ok = await ensureWorker();
      if (ok && worker && !dead) {
        try {
          const copy = img.data.slice().buffer;
          const res = await send(
            { type: "process", width: img.width, height: img.height, buf: copy, corners: pts, mode, outW, outH },
            [copy]
          );
          if (isAborted && isAborted()) return null;
          return { width: res.width, height: res.height, data: new Uint8ClampedArray(res.buf) };
        } catch (_) {}
      }

      // Sliced main-thread fallback keeping frames responsive (< ~50 ms per slice)
      const size = core.computeOutputSize(pts, outW, outH);
      const H = core.computeHomography(pts, size.w, size.h);
      const warpedData = new Uint8ClampedArray(size.w * size.h * 4);
      const stepY = Math.max(8, Math.floor(240000 / Math.max(1, size.w)));
      let t0 = performance.now();
      for (let y = 0; y < size.h; y += stepY) {
        if (isAborted && isAborted()) return null;
        core.warpRows(img, H, size.w, warpedData, y, Math.min(size.h, y + stepY));
        if (performance.now() - t0 > 45) {
          await tick();
          t0 = performance.now();
        }
      }
      const warped = { width: size.w, height: size.h, data: warpedData };
      if (mode === "photo") return warped;
      if (isAborted && isAborted()) return null;

      await tick();
      const bg = core.estimateBg(warped);
      if (isAborted && isAborted()) return null;
      await tick();

      const outData = new Uint8ClampedArray(size.w * size.h * 4);
      t0 = performance.now();
      for (let y = 0; y < size.h; y += stepY) {
        if (isAborted && isAborted()) return null;
        core.cleanRows(warped, bg, mode, outData, y, Math.min(size.h, y + stepY));
        if (performance.now() - t0 > 45) {
          await tick();
          t0 = performance.now();
        }
      }
      return { width: size.w, height: size.h, data: outData };
    }

    function destroy() {
      dead = true;
      for (const p of pending.values()) p.reject(new Error("cancelled"));
      pending.clear();
      if (worker) {
        try { worker.terminate(); } catch (_) {}
        worker = null;
      }
    }

    return { runCorners, runProcess, destroy };
  }

  function injectStyles() {
    if (document.getElementById("scan-styles")) return;
    const style = document.createElement("style");
    style.id = "scan-styles";
    style.textContent = `
.scan-backdrop {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.48);
  opacity: 0;
  transition: opacity 180ms ease;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.scan-backdrop.scan-open {
  opacity: 1;
}
.scan-dialog {
  width: 100%;
  height: 100%;
  background: var(--pop, #fff);
  color: var(--text, #1d2530);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  transform: scale(0.98);
  transition: transform 180ms ease;
}
.scan-backdrop.scan-open .scan-dialog {
  transform: scale(1);
}
@media (prefers-reduced-motion: reduce) {
  .scan-backdrop,
  .scan-dialog {
    transition: none;
  }
  .scan-dialog {
    transform: none;
  }
}
.scan-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line, #d9dee5);
  flex: 0 0 auto;
}
.scan-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.scan-actions {
  display: flex;
  gap: 8px;
}
.scan-btn {
  appearance: none;
  background: var(--pop, #fff);
  color: var(--text, #1d2530);
  border: 1px solid var(--line, #d9dee5);
  border-radius: 6px;
  padding: 8px 12px;
  min-height: 38px;
  font: inherit;
  font-size: 14px;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
}
.scan-btn:focus-visible {
  outline: 2px solid var(--accent, #2b63ab);
  outline-offset: 2px;
}
.scan-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.scan-btn-primary,
.scan-btn[aria-pressed="true"] {
  background: var(--accent, #2b63ab);
  color: var(--on-accent, #fff);
  border-color: var(--accent, #2b63ab);
}
.scan-main {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: row;
  overflow: hidden;
}
.scan-stage {
  position: relative;
  flex: 1.35 1 0;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 16px;
  box-sizing: border-box;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.scan-photo {
  display: block;
  pointer-events: none;
}
.scan-overlay {
  position: absolute;
  pointer-events: none;
  overflow: visible;
}
.scan-mask {
  fill: rgba(0, 0, 0, 0.48);
  fill-rule: evenodd;
}
.scan-quad {
  fill: none;
  stroke: var(--accent, #2b63ab);
  stroke-width: 2;
}
.scan-handle {
  position: absolute;
  width: 44px;
  height: 44px;
  margin-left: -22px;
  margin-top: -22px;
  padding: 0;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  touch-action: none;
}
.scan-handle:active {
  cursor: grabbing;
}
.scan-handle:focus-visible .scan-handle-dot {
  outline: 2px solid var(--accent, #2b63ab);
  outline-offset: 3px;
}
.scan-handle-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--pop, #fff);
  border: 3px solid var(--accent, #2b63ab);
  box-sizing: border-box;
  pointer-events: none;
}
.scan-loupe {
  position: absolute;
  width: 112px;
  height: 112px;
  border-radius: 50%;
  border: 2px solid var(--accent, #2b63ab);
  background: var(--pop, #fff);
  pointer-events: none;
  display: none;
  z-index: 5;
}
.scan-preview-pane {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  border-left: 1px solid var(--line, #d9dee5);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 12px;
  gap: 8px;
  box-sizing: border-box;
}
.scan-preview-label {
  font-size: 12px;
  color: var(--text, #1d2530);
  opacity: 0.72;
}
.scan-preview-canvas {
  max-width: 100%;
  max-height: calc(100% - 24px);
  border: 1px solid var(--line, #d9dee5);
  background: var(--pop, #fff);
  object-fit: contain;
}
.scan-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--line, #d9dee5);
  flex: 0 0 auto;
}
.scan-modes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.scan-status {
  font-size: 13px;
  color: var(--text, #1d2530);
  opacity: 0.78;
}
@media (max-width: 759px) {
  .scan-main {
    flex-direction: column;
  }
  .scan-stage {
    flex: 1.5 1 0;
    padding: 12px;
  }
  .scan-preview-pane {
    flex: 0.85 1 0;
    border-left: none;
    border-top: 1px solid var(--line, #d9dee5);
    padding: 8px 12px;
  }
}
`;
    document.head.appendChild(style);
  }

  async function decodeFile(file) {
    let bmp = null;
    if (typeof createImageBitmap === "function") {
      try {
        bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch (_) {
        try {
          bmp = await createImageBitmap(file);
        } catch (_) {
          bmp = null;
        }
      }
    }
    if (bmp) {
      try {
        const sw = bmp.width;
        const sh = bmp.height;
        const longSide = Math.max(sw, sh);
        const scale = longSide > 3000 ? 3000 / longSide : 1;
        const w = Math.max(1, Math.round(sw * scale));
        const h = Math.max(1, Math.round(sh * scale));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        cv.width = 0;
        cv.height = 0;
        return { width: w, height: h, data: imgData.data };
      } finally {
        if (typeof bmp.close === "function") bmp.close();
      }
    }

    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("decode failed"));
        el.src = url;
      });
      const sw = im.naturalWidth;
      const sh = im.naturalHeight;
      const longSide = Math.max(sw, sh);
      const scale = longSide > 3000 ? 3000 / longSide : 1;
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(im, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      cv.width = 0;
      cv.height = 0;
      return { width: w, height: h, data: imgData.data };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function downscaleImage(img, maxSide) {
    const longSide = Math.max(img.width, img.height);
    if (longSide <= maxSide) return img;
    const scale = maxSide / longSide;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const srcCv = document.createElement("canvas");
    srcCv.width = img.width;
    srcCv.height = img.height;
    srcCv.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    const dstCv = document.createElement("canvas");
    dstCv.width = w;
    dstCv.height = h;
    const dCtx = dstCv.getContext("2d", { willReadFrequently: true });
    dCtx.drawImage(srcCv, 0, 0, w, h);
    const out = dCtx.getImageData(0, 0, w, h);
    srcCv.width = 0;
    srcCv.height = 0;
    dstCv.width = 0;
    dstCv.height = 0;
    return { width: w, height: h, data: out.data };
  }

  function rotateImageCW(img, steps) {
    const k = ((steps % 4) + 4) % 4;
    if (k === 0) return img;
    const W = img.width;
    const H = img.height;
    const src = img.data;
    const outW = k === 2 ? W : H;
    const outH = k === 2 ? H : W;
    const dst = new Uint8ClampedArray(outW * outH * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let nx, ny;
        if (k === 1) { nx = H - 1 - y; ny = x; }
        else if (k === 2) { nx = W - 1 - x; ny = H - 1 - y; }
        else { nx = y; ny = W - 1 - x; }
        const si = (y * W + x) * 4;
        const di = (ny * outW + nx) * 4;
        dst[di] = src[si];
        dst[di + 1] = src[si + 1];
        dst[di + 2] = src[si + 2];
        dst[di + 3] = src[si + 3];
      }
    }
    return { width: outW, height: outH, data: dst };
  }

  function isConvexQuad(pts, minArea) {
    let area2 = 0;
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) & 3];
      const c = pts[(i + 2) & 3];
      if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 0) return false;
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(area2) * 0.5 >= minArea;
  }

  function open(file, opts) {
    const { T = (_zh, en) => en, done, cancel, root = document.body } = opts || {};
    injectStyles();

    const prevFocus = document.activeElement;
    const runner = createRunner();
    let closed = false;
    let busy = false;
    let baseImg = null;
    let previewImg = null;
    let rotation = 0;
    let mode = "color";
    let pts = [[0, 0], [1, 0], [1, 1], [0, 1]];
    let dispRect = { x: 0, y: 0, w: 1, h: 1 };
    let previewGen = 0;
    let previewTimer = null;

    const backdrop = document.createElement("div");
    backdrop.className = "scan-backdrop";

    const dialog = document.createElement("div");
    dialog.className = "scan-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", T("文件掃描", "Document scanner"));

    const header = document.createElement("div");
    header.className = "scan-header";

    const tools = document.createElement("div");
    tools.className = "scan-tools";

    const btnDetect = document.createElement("button");
    btnDetect.type = "button";
    btnDetect.className = "scan-btn";
    btnDetect.textContent = T("自動偵測", "Detect");

    const btnWhole = document.createElement("button");
    btnWhole.type = "button";
    btnWhole.className = "scan-btn";
    btnWhole.textContent = T("整張", "Whole picture");

    const btnRotate = document.createElement("button");
    btnRotate.type = "button";
    btnRotate.className = "scan-btn";
    btnRotate.textContent = T("旋轉", "Rotate");

    tools.append(btnDetect, btnWhole, btnRotate);

    const actions = document.createElement("div");
    actions.className = "scan-actions";

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.className = "scan-btn";
    btnCancel.textContent = T("取消", "Cancel");

    const btnDone = document.createElement("button");
    btnDone.type = "button";
    btnDone.className = "scan-btn scan-btn-primary";
    btnDone.textContent = T("完成", "Done");

    actions.append(btnCancel, btnDone);
    header.append(tools, actions);

    const main = document.createElement("div");
    main.className = "scan-main";

    const stage = document.createElement("div");
    stage.className = "scan-stage";

    const photoCanvas = document.createElement("canvas");
    photoCanvas.className = "scan-photo";

    const svgNS = "http://www.w3.org/2000/svg";
    const overlay = document.createElementNS(svgNS, "svg");
    overlay.setAttribute("class", "scan-overlay");
    overlay.setAttribute("aria-hidden", "true");
    const maskPath = document.createElementNS(svgNS, "path");
    maskPath.setAttribute("class", "scan-mask");
    const quadPoly = document.createElementNS(svgNS, "polygon");
    quadPoly.setAttribute("class", "scan-quad");
    overlay.append(maskPath, quadPoly);

    const loupe = document.createElement("canvas");
    loupe.className = "scan-loupe";
    loupe.width = 112;
    loupe.height = 112;

    const handleLabels = [
      T("左上角", "Top-left corner"),
      T("右上角", "Top-right corner"),
      T("右下角", "Bottom-right corner"),
      T("左下角", "Bottom-left corner")
    ];
    const handles = [];
    for (let i = 0; i < 4; i++) {
      const h = document.createElement("button");
      h.type = "button";
      h.className = "scan-handle";
      h.setAttribute("aria-label", handleLabels[i]);
      const dot = document.createElement("span");
      dot.className = "scan-handle-dot";
      h.appendChild(dot);
      handles.push(h);
    }

    stage.append(photoCanvas, overlay, ...handles, loupe);

    const previewPane = document.createElement("div");
    previewPane.className = "scan-preview-pane";
    const previewLabel = document.createElement("div");
    previewLabel.className = "scan-preview-label";
    previewLabel.textContent = T("預覽", "Preview");
    const previewCanvas = document.createElement("canvas");
    previewCanvas.className = "scan-preview-canvas";
    previewCanvas.setAttribute("aria-label", T("預覽", "Preview"));
    previewPane.append(previewLabel, previewCanvas);

    main.append(stage, previewPane);

    const footer = document.createElement("div");
    footer.className = "scan-footer";

    const modeDefs = [
      ["color", T("彩色", "Colour")],
      ["grey", T("灰階", "Greyscale")],
      ["ink", T("黑白", "Black and white")],
      ["photo", T("原圖", "Original")]
    ];
    const modesWrap = document.createElement("div");
    modesWrap.className = "scan-modes";
    const modeButtons = new Map();
    for (const [mKey, label] of modeDefs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "scan-btn";
      b.textContent = label;
      b.setAttribute("aria-pressed", mKey === mode ? "true" : "false");
      b.addEventListener("click", () => {
        if (busy || mode === mKey) return;
        mode = mKey;
        for (const [k, btn] of modeButtons) {
          btn.setAttribute("aria-pressed", k === mode ? "true" : "false");
        }
        schedulePreview(0);
      });
      modeButtons.set(mKey, b);
      modesWrap.appendChild(b);
    }

    const statusEl = document.createElement("div");
    statusEl.className = "scan-status";
    statusEl.setAttribute("aria-live", "polite");
    statusEl.textContent = T("載入中…", "Loading…");

    footer.append(modesWrap, statusEl);
    dialog.append(header, main, footer);
    backdrop.appendChild(dialog);
    root.appendChild(backdrop);

    function setControlsDisabled(flag) {
      busy = flag;
      btnDetect.disabled = flag;
      btnWhole.disabled = flag;
      btnRotate.disabled = flag;
      btnDone.disabled = flag;
      for (const b of modeButtons.values()) b.disabled = flag;
    }

    function curSize() {
      if (!previewImg) return { w: 1, h: 1 };
      return { w: previewImg.width, h: previewImg.height };
    }

    function layoutPhoto() {
      if (!previewImg) return;
      const cw = stage.clientWidth - 32;
      const ch = stage.clientHeight - 32;
      if (cw <= 0 || ch <= 0) return;
      const s = Math.min(cw / previewImg.width, ch / previewImg.height);
      const dw = Math.max(1, Math.round(previewImg.width * s));
      const dh = Math.max(1, Math.round(previewImg.height * s));
      const dx = Math.round((stage.clientWidth - dw) * 0.5);
      const dy = Math.round((stage.clientHeight - dh) * 0.5);
      dispRect = { x: dx, y: dy, w: dw, h: dh };

      photoCanvas.style.width = `${dw}px`;
      photoCanvas.style.height = `${dh}px`;
      overlay.style.left = `${dx}px`;
      overlay.style.top = `${dy}px`;
      overlay.setAttribute("width", String(dw));
      overlay.setAttribute("height", String(dh));
      overlay.setAttribute("viewBox", `0 0 ${dw} ${dh}`);
      updateOverlay();
    }

    function imgToStage(p) {
      const { w, h } = curSize();
      return [
        dispRect.x + (p[0] / w) * dispRect.w,
        dispRect.y + (p[1] / h) * dispRect.h
      ];
    }

    function updateOverlay() {
      const { w, h } = curSize();
      const sx = dispRect.w / w;
      const sy = dispRect.h / h;
      const q = pts.map((p) => [p[0] * sx, p[1] * sy]);
      const polyStr = q.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      quadPoly.setAttribute("points", polyStr);
      maskPath.setAttribute(
        "d",
        `M0,0 H${dispRect.w} V${dispRect.h} H0 Z ` +
        `M${q[0][0].toFixed(1)},${q[0][1].toFixed(1)} ` +
        `L${q[1][0].toFixed(1)},${q[1][1].toFixed(1)} ` +
        `L${q[2][0].toFixed(1)},${q[2][1].toFixed(1)} ` +
        `L${q[3][0].toFixed(1)},${q[3][1].toFixed(1)} Z`
      );
      for (let i = 0; i < 4; i++) {
        const sp = imgToStage(pts[i]);
        handles[i].style.left = `${sp[0]}px`;
        handles[i].style.top = `${sp[1]}px`;
      }
    }

    function drawLoupe(idx) {
      if (!previewImg) return;
      const p = pts[idx];
      const sp = imgToStage(p);
      const size = 112;
      let lx = sp[0] - size * 0.5;
      let ly = sp[1] - size - 32;
      if (ly < 8) ly = sp[1] + 32;
      lx = Math.max(8, Math.min(stage.clientWidth - size - 8, lx));
      ly = Math.max(8, Math.min(stage.clientHeight - size - 8, ly));
      loupe.style.left = `${lx}px`;
      loupe.style.top = `${ly}px`;
      loupe.style.display = "block";

      const ctx = loupe.getContext("2d");
      const accent = getComputedStyle(dialog).getPropertyValue("--accent").trim() || "#2b63ab";
      const pop = getComputedStyle(dialog).getPropertyValue("--pop").trim() || "#fff";
      ctx.fillStyle = pop;
      ctx.fillRect(0, 0, size, size);

      const zoom = 2.5;
      const srcSpan = (size / zoom) * (previewImg.width / Math.max(1, dispRect.w));
      const half = srcSpan * 0.5;
      ctx.drawImage(
        photoCanvas,
        p[0] - half,
        p[1] - half,
        srcSpan,
        srcSpan,
        0,
        0,
        size,
        size
      );
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(size * 0.5 - 12, size * 0.5);
      ctx.lineTo(size * 0.5 + 12, size * 0.5);
      ctx.moveTo(size * 0.5, size * 0.5 - 12);
      ctx.lineTo(size * 0.5, size * 0.5 + 12);
      ctx.stroke();
    }

    function renderPhotoCanvas() {
      if (!previewImg) return;
      photoCanvas.width = previewImg.width;
      photoCanvas.height = previewImg.height;
      const ctx = photoCanvas.getContext("2d");
      ctx.putImageData(new ImageData(previewImg.data, previewImg.width, previewImg.height), 0, 0);
      layoutPhoto();
    }

    function schedulePreview(delayMs) {
      if (previewTimer) clearTimeout(previewTimer);
      previewTimer = setTimeout(updatePreview, delayMs);
    }

    async function updatePreview() {
      if (closed || !previewImg) return;
      const gen = ++previewGen;
      const snapPts = pts.map((p) => [p[0], p[1]]);
      const size = core.computeOutputSize(snapPts, 0, 0);
      const longSide = Math.max(size.w, size.h);
      const maxPrev = 640;
      const outW = longSide > maxPrev ? Math.max(1, Math.round((size.w * maxPrev) / longSide)) : size.w;
      const outH = longSide > maxPrev ? Math.max(1, Math.round((size.h * maxPrev) / longSide)) : size.h;
      const out = await runner.runProcess(previewImg, snapPts, mode, outW, outH, () => closed || gen !== previewGen);
      if (!out || closed || gen !== previewGen) return;
      previewCanvas.width = out.width;
      previewCanvas.height = out.height;
      previewCanvas.getContext("2d").putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
    }

    function moveCorner(idx, nx, ny) {
      const { w, h } = curSize();
      const cand = pts.map((p, i) => (i === idx ? [Math.max(0, Math.min(w, nx)), Math.max(0, Math.min(h, ny))] : p));
      if (!isConvexQuad(cand, w * h * 0.002)) return false;
      pts = cand;
      updateOverlay();
      return true;
    }

    // Pointer drag & keyboard nudging for handles
    for (let i = 0; i < 4; i++) {
      const handle = handles[i];
      let dragging = false;
      let activePtr = null;

      handle.addEventListener("pointerdown", (e) => {
        if (busy || !previewImg) return;
        e.preventDefault();
        dragging = true;
        activePtr = e.pointerId;
        handle.focus();
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
        drawLoupe(i);
      });

      handle.addEventListener("pointermove", (e) => {
        if (!dragging || e.pointerId !== activePtr || !previewImg) return;
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const nx = ((sx - dispRect.x) / Math.max(1, dispRect.w)) * previewImg.width;
        const ny = ((sy - dispRect.y) / Math.max(1, dispRect.h)) * previewImg.height;
        moveCorner(i, nx, ny);
        drawLoupe(i);
      });

      const endDrag = (e) => {
        if (!dragging || e.pointerId !== activePtr) return;
        dragging = false;
        activePtr = null;
        loupe.style.display = "none";
        try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
        schedulePreview(30);
      };
      handle.addEventListener("pointerup", endDrag);
      handle.addEventListener("pointercancel", endDrag);

      handle.addEventListener("keydown", (e) => {
        if (busy || !previewImg) return;
        const longSide = Math.max(previewImg.width, previewImg.height);
        const step = e.shiftKey ? Math.max(10, Math.round(longSide * 0.025)) : Math.max(2, Math.round(longSide * 0.005));
        let dx = 0, dy = 0;
        if (e.key === "ArrowLeft") dx = -step;
        else if (e.key === "ArrowRight") dx = step;
        else if (e.key === "ArrowUp") dy = -step;
        else if (e.key === "ArrowDown") dy = step;
        else return;
        e.preventDefault();
        if (moveCorner(i, pts[i][0] + dx, pts[i][1] + dy)) {
          schedulePreview(120);
        }
      });
    }

    async function runAutoDetect() {
      if (!previewImg) return;
      setControlsDisabled(true);
      statusEl.textContent = T("處理中…", "Processing…");
      const found = await runner.runCorners(previewImg);
      if (closed) return;
      if (found) {
        pts = found;
        statusEl.textContent = "";
      } else {
        pts = [[0, 0], [previewImg.width, 0], [previewImg.width, previewImg.height], [0, previewImg.height]];
        statusEl.textContent = T("未偵測到紙張，請手動調整", "No sheet detected, adjust manually");
      }
      updateOverlay();
      setControlsDisabled(false);
      schedulePreview(0);
    }

    btnDetect.addEventListener("click", () => {
      if (!busy && previewImg) runAutoDetect();
    });

    btnWhole.addEventListener("click", () => {
      if (busy || !previewImg) return;
      pts = [[0, 0], [previewImg.width, 0], [previewImg.width, previewImg.height], [0, previewImg.height]];
      statusEl.textContent = "";
      updateOverlay();
      schedulePreview(0);
    });

    btnRotate.addEventListener("click", () => {
      if (busy || !previewImg) return;
      const oldH = previewImg.height;
      rotation = (rotation + 1) % 4;
      previewImg = rotateImageCW(previewImg, 1);
      const rotPt = (p) => [oldH - p[1], p[0]];
      pts = [rotPt(pts[3]), rotPt(pts[0]), rotPt(pts[1]), rotPt(pts[2])];
      renderPhotoCanvas();
      schedulePreview(0);
    });

    function getFocusable() {
      return Array.from(
        dialog.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])')
      );
    }

    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDialog(false);
        return;
      }
      if (e.key === "Tab") {
        const list = getFocusable();
        if (!list.length) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown, true);

    const onResize = () => layoutPhoto();
    window.addEventListener("resize", onResize);
    let ro = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(onResize);
      ro.observe(stage);
    }

    function releaseResources() {
      if (previewTimer) clearTimeout(previewTimer);
      runner.destroy();
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
      if (ro) ro.disconnect();
      photoCanvas.width = 0;
      photoCanvas.height = 0;
      previewCanvas.width = 0;
      previewCanvas.height = 0;
      loupe.width = 0;
      loupe.height = 0;
      baseImg = null;
      previewImg = null;
    }

    function closeDialog(isDone, blob) {
      if (closed) return;
      closed = true;
      backdrop.classList.remove("scan-open");
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const finish = () => {
        releaseResources();
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        if (prevFocus && typeof prevFocus.focus === "function") {
          try { prevFocus.focus(); } catch (_) {}
        }
        if (isDone) {
          if (typeof done === "function") done(blob);
        } else {
          if (typeof cancel === "function") cancel();
        }
      };
      if (reduced) finish();
      else setTimeout(finish, 180);
    }

    btnCancel.addEventListener("click", () => closeDialog(false));

    btnDone.addEventListener("click", async () => {
      if (busy || !baseImg || !previewImg) return;
      setControlsDisabled(true);
      statusEl.textContent = T("處理中…", "Processing…");
      const fullRot = rotateImageCW(baseImg, rotation);
      const scaleX = fullRot.width / previewImg.width;
      const scaleY = fullRot.height / previewImg.height;
      const fullPts = pts.map((p) => [p[0] * scaleX, p[1] * scaleY]);

      const result = await runner.runProcess(fullRot, fullPts, mode, 0, 0, () => closed);
      if (!result || closed) return;

      const outCv = document.createElement("canvas");
      outCv.width = result.width;
      outCv.height = result.height;
      outCv.getContext("2d").putImageData(new ImageData(result.data, result.width, result.height), 0, 0);
      const blob = await new Promise((resolve) => outCv.toBlob(resolve, "image/jpeg", 0.9));
      outCv.width = 0;
      outCv.height = 0;
      closeDialog(true, blob);
    });

    // Open animation & initial focus
    setControlsDisabled(true);
    void backdrop.offsetWidth;
    requestAnimationFrame(() => {
      if (!closed) {
        backdrop.classList.add("scan-open");
        btnCancel.focus();
      }
    });

    (async () => {
      try {
        baseImg = await decodeFile(file);
        if (closed) return;
        previewImg = downscaleImage(baseImg, 960);
        pts = [[0, 0], [previewImg.width, 0], [previewImg.width, previewImg.height], [0, previewImg.height]];
        renderPhotoCanvas();
        await runAutoDetect();
      } catch (_) {
        if (!closed) {
          statusEl.textContent = T("無法讀取圖片", "Could not load image");
          btnCancel.disabled = false;
        }
      }
    })();
  }

  return { corners, warp, clean, open };
})();
if (typeof module !== "undefined") module.exports = Scan;
