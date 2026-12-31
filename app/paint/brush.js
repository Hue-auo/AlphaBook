"use strict";

const Brush = (() => {
  const TILE_SIZE = 256;
  const TILE_STRIDE = 4096;
  const MAX_IMPORT_BYTES = 64 * 1024 * 1024;
  const MAX_CACHE_BYTES = 16 * 1024 * 1024;
  const GRAIN_SIZE = 128;
  const GRAIN_MASK = GRAIN_SIZE - 1;

  const tileKey = (tx, ty) => ty * TILE_STRIDE + tx;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // Exact Math.round(x / 255) for integer x in [0, 65025].
  function div255(x) {
    return ((x + 128) * 257) >> 16;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Deterministic PRNG so strokes, tips, and grains reproduce identically.
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = rn > gn ? (rn > bn ? rn : bn) : (gn > bn ? gn : bn);
    const min = rn < gn ? (rn < bn ? rn : bn) : (gn < bn ? gn : bn);
    const l = (max + min) * 0.5;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    return [h / 6, s, l];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 0.5) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hslToRgb(h, s, l) {
    if (s <= 0) {
      const v = Math.round(clamp(l, 0, 1) * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
      Math.round(clamp(hue2rgb(p, q, h + 1 / 3), 0, 1) * 255),
      Math.round(clamp(hue2rgb(p, q, h), 0, 1) * 255),
      Math.round(clamp(hue2rgb(p, q, h - 1 / 3), 0, 1) * 255),
    ];
  }

  // --- Procedural tileable grains (128x128) ---
  const grainCache = new Map();

  function hash2D(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = (h ^ (h >>> 13)) | 0;
    h = Math.imul(h, 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  // Periodic value noise guarantees seamless grain tiling with zero seams.
  function periodicFbm(x, y, freq0, octaves, seed) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let freq = freq0;
    for (let o = 0; o < octaves; o++) {
      const gx = (x * freq) / GRAIN_SIZE;
      const gy = (y * freq) / GRAIN_SIZE;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const mask = freq - 1;
      const ix0 = x0 & mask;
      const iy0 = y0 & mask;
      const ix1 = (x0 + 1) & mask;
      const iy1 = (y0 + 1) & mask;
      const n00 = hash2D(ix0, iy0, seed + o * 97);
      const n10 = hash2D(ix1, iy0, seed + o * 97);
      const n01 = hash2D(ix0, iy1, seed + o * 97);
      const n11 = hash2D(ix1, iy1, seed + o * 97);
      const nx0 = n00 + (n10 - n00) * ux;
      const nx1 = n01 + (n11 - n01) * ux;
      sum += (nx0 + (nx1 - nx0) * uy) * amp;
      norm += amp;
      amp *= 0.5;
      freq <<= 1;
    }
    return sum / norm;
  }

  function getGrain(id) {
    let data = grainCache.get(id);
    if (data) return data;
    data = new Uint8Array(GRAIN_SIZE * GRAIN_SIZE);
    const seed = hashString("grain:" + id);
    for (let y = 0; y < GRAIN_SIZE; y++) {
      const row = y * GRAIN_SIZE;
      for (let x = 0; x < GRAIN_SIZE; x++) {
        let v;
        if (id === "canvas") {
          const wx = 0.5 + 0.5 * Math.sin((x / 8) * Math.PI * 2);
          const wy = 0.5 + 0.5 * Math.sin((y / 8) * Math.PI * 2);
          const weave = (((x >> 3) + (y >> 3)) & 1) ? wx * 0.7 + wy * 0.3 : wy * 0.7 + wx * 0.3;
          const n = periodicFbm(x, y, 8, 3, seed);
          v = clamp(weave * 0.65 + n * 0.35, 0, 1);
        } else if (id === "rough_paper") {
          const n = periodicFbm(x, y, 8, 4, seed);
          v = clamp((n - 0.15) * 1.4, 0, 1);
        } else if (id === "pastel") {
          const n = periodicFbm(x, y, 16, 3, seed);
          const fine = hash2D(x, y, seed + 511);
          v = clamp(n * 0.55 + fine * 0.45, 0, 1);
          v = v * v;
        } else if (id === "halftone") {
          const cell = 8;
          const cx = (x % cell) - cell * 0.5 + 0.5;
          const cy = (y % cell) - cell * 0.5 + 0.5;
          const d = Math.hypot(cx, cy) / (cell * 0.48);
          v = clamp(1 - Math.max(0, (d - 0.55) / 0.35), 0, 1);
        } else if (id === "noise") {
          v = hash2D(x, y, seed);
        } else {
          // Default fine drawing paper tooth.
          const n = periodicFbm(x, y, 16, 3, seed);
          const fine = hash2D(x, y, seed + 333);
          v = clamp(n * 0.7 + fine * 0.3, 0, 1);
        }
        data[row + x] = Math.round(v * 255);
      }
    }
    grainCache.set(id, data);
    return data;
  }

  // --- Procedural texture tips (128x128) ---
  const builtinTipCache = new Map();
  const customTipIds = new WeakMap();
  let nextCustomTipId = 1;

  function getTipKey(tipData, tipId) {
    if (tipData && tipData.a) {
      let id = customTipIds.get(tipData.a);
      if (!id) {
        id = nextCustomTipId++;
        customTipIds.set(tipData.a, id);
      }
      return "c" + id;
    }
    return "b" + (tipId || "pencil");
  }

  function getBuiltinTip(tipId) {
    let tip = builtinTipCache.get(tipId);
    if (tip) return tip;
    const S = 128;
    const a = new Uint8Array(S * S);
    const rng = makeRng(hashString("tip:" + tipId));
    const half = S * 0.5;

    if (tipId === "bristle") {
      // Cluster of individual bristle fibers for oil/acrylic strokes.
      const bristles = 68;
      for (let i = 0; i < bristles; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng()) * (half * 0.76);
        const bx = half + Math.cos(ang) * rad;
        const by = half + Math.sin(ang) * rad;
        const br = 3.5 + rng() * 6.5;
        const strength = 0.55 + rng() * 0.45;
        const x0 = Math.max(0, Math.floor(bx - br));
        const x1 = Math.min(S - 1, Math.ceil(bx + br));
        const y0 = Math.max(0, Math.floor(by - br));
        const y1 = Math.min(S - 1, Math.ceil(by + br));
        for (let y = y0; y <= y1; y++) {
          const dy = y - by;
          const row = y * S;
          for (let x = x0; x <= x1; x++) {
            const dx = x - bx;
            const d = Math.hypot(dx, dy) / br;
            if (d < 1) {
              const v = Math.round((1 - d * d) * strength * 255);
              if (v > a[row + x]) a[row + x] = v;
            }
          }
        }
      }
    } else if (tipId === "dry") {
      // Split bristle streaks mimicking dry sumi ink.
      const strands = 38;
      for (let i = 0; i < strands; i++) {
        const yPos = half + (rng() - 0.5) * S * 0.8;
        const xSpread = S * (0.25 + rng() * 0.55);
        const xCenter = half + (rng() - 0.5) * S * 0.2;
        const thick = 1.2 + rng() * 2.8;
        const alpha = 0.45 + rng() * 0.55;
        const y0 = Math.max(0, Math.floor(yPos - thick));
        const y1 = Math.min(S - 1, Math.ceil(yPos + thick));
        const x0 = Math.max(0, Math.floor(xCenter - xSpread * 0.5));
        const x1 = Math.min(S - 1, Math.ceil(xCenter + xSpread * 0.5));
        for (let y = y0; y <= y1; y++) {
          const wy = 1 - Math.abs(y - yPos) / thick;
          if (wy <= 0) continue;
          const row = y * S;
          for (let x = x0; x <= x1; x++) {
            const tx = Math.abs(x - xCenter) / (xSpread * 0.5);
            if (tx >= 1) continue;
            const gap = hash2D(x >> 1, y >> 1, 77 + i) > 0.25 ? 1 : 0.2;
            const v = Math.round(wy * (1 - tx * tx) * alpha * gap * 255);
            if (v > a[row + x]) a[row + x] = v;
          }
        }
      }
    } else if (tipId === "chalk" || tipId === "pencil") {
      const seed = hashString("chalk:" + tipId);
      const rough = tipId === "chalk" ? 0.35 : 0.18;
      for (let y = 0; y < S; y++) {
        const dy = (y + 0.5 - half) / (half * 0.88);
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const dx = (x + 0.5 - half) / (half * 0.88);
          const ang = Math.atan2(dy, dx);
          const wobble = 1 + rough * 0.35 * Math.sin(ang * 3 + 0.7) + rough * 0.2 * Math.cos(ang * 5 - 1.1);
          const d = Math.hypot(dx, dy) / wobble;
          if (d >= 1) continue;
          const edge = d < 0.75 ? 1 : (1 - d) / 0.25;
          const pore = periodicFbm(x, y, 16, 3, seed);
          const grain = tipId === "chalk" ? clamp((pore - 0.18) * 1.6, 0, 1) : clamp(0.45 + pore * 0.7, 0, 1);
          a[row + x] = Math.round(edge * grain * 255);
        }
      }
    } else if (tipId === "splatter") {
      const drops = 34;
      for (let i = 0; i < drops; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = Math.pow(rng(), 0.75) * (half * 0.86);
        const bx = half + Math.cos(ang) * dist;
        const by = half + Math.sin(ang) * dist;
        const br = i < 5 ? (5 + rng() * 9) : (1.5 + rng() * 4.5);
        const x0 = Math.max(0, Math.floor(bx - br - 1));
        const x1 = Math.min(S - 1, Math.ceil(bx + br + 1));
        const y0 = Math.max(0, Math.floor(by - br - 1));
        const y1 = Math.min(S - 1, Math.ceil(by + br + 1));
        for (let y = y0; y <= y1; y++) {
          const dy = y - by;
          const row = y * S;
          for (let x = x0; x <= x1; x++) {
            const dx = x - bx;
            const d = Math.hypot(dx, dy);
            if (d < br + 0.8) {
              const v = Math.round(clamp((br + 0.8 - d) / 1.2, 0, 1) * 255);
              if (v > a[row + x]) a[row + x] = v;
            }
          }
        }
      }
    } else if (tipId === "leaf") {
      for (let y = 0; y < S; y++) {
        const ny = (y + 0.5 - half) / (half * 0.88);
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const nx = (x + 0.5 - half) / (half * 0.88);
          if (Math.abs(nx) >= 1) continue;
          // Pointed oval silhouette wider near base, tapering to tip.
          const widthAtX = 0.56 * Math.sin((nx + 1) * Math.PI * 0.5) * (1 - nx * 0.25);
          const ay = Math.abs(ny);
          if (ay < widthAtX) {
            const edge = clamp((widthAtX - ay) * 14, 0, 1);
            const vein = 0.86 + 0.14 * Math.sin(nx * 14 - ay * 10);
            a[row + x] = Math.round(edge * vein * 255);
          }
        }
      }
    } else if (tipId === "cloud") {
      const puffs = [
        [0, 0, 0.42], [-0.32, 0.08, 0.34], [0.34, 0.06, 0.32],
        [-0.14, -0.22, 0.32], [0.18, -0.18, 0.30], [0.02, 0.22, 0.30],
      ];
      const seed = hashString("cloud");
      for (let y = 0; y < S; y++) {
        const ny = (y + 0.5 - half) / half;
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const nx = (x + 0.5 - half) / half;
          let maxV = 0;
          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            const d = Math.hypot(nx - p[0], ny - p[1]) / p[2];
            if (d < 1) {
              const t = 1 - d;
              const s = t * t * (3 - 2 * t);
              if (s > maxV) maxV = s;
            }
          }
          if (maxV > 0) {
            const n = periodicFbm(x, y, 8, 3, seed);
            a[row + x] = Math.round(clamp(maxV * (0.65 + n * 0.55), 0, 1) * 255);
          }
        }
      }
    } else if (tipId === "noise") {
      for (let y = 0; y < S; y++) {
        const ny = (y + 0.5 - half) / half;
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const nx = (x + 0.5 - half) / half;
          const d = Math.hypot(nx, ny);
          if (d >= 1) continue;
          const env = (1 - d) * (1 - d);
          const n = rng();
          if (n < env * 0.72) {
            a[row + x] = Math.round(clamp(env * (0.5 + rng() * 0.8), 0, 1) * 255);
          }
        }
      }
    } else if (tipId === "star") {
      for (let y = 0; y < S; y++) {
        const ny = (y + 0.5 - half) / (half * 0.92);
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const nx = (x + 0.5 - half) / (half * 0.92);
          const ax = Math.abs(nx);
          const ay = Math.abs(ny);
          const d = Math.hypot(ax, ay);
          if (d >= 1) continue;
          // Four-point star rays plus glowing core.
          const rayH = Math.max(0, 1 - ax) * Math.exp(-ay * 14);
          const rayV = Math.max(0, 1 - ay) * Math.exp(-ax * 14);
          const core = Math.exp(-d * d * 18);
          const v = clamp(Math.max(rayH, rayV) + core * 0.9, 0, 1);
          a[row + x] = Math.round(v * 255);
        }
      }
    } else if (tipId === "halftone") {
      const step = 12;
      for (let y = 0; y < S; y++) {
        const ny = (y + 0.5 - half) / half;
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const nx = (x + 0.5 - half) / half;
          const d = Math.hypot(nx, ny);
          if (d >= 1) continue;
          const gx = ((x % step) - step * 0.5 + 0.5) / (step * 0.5);
          const gy = ((y % step) - step * 0.5 + 0.5) / (step * 0.5);
          const dotR = (1 - d * 0.85) * 0.88;
          const gd = Math.hypot(gx, gy);
          if (gd < dotR) {
            a[row + x] = Math.round(clamp((dotR - gd) * 6, 0, 1) * 255);
          }
        }
      }
    } else {
      // Fallback soft circle.
      for (let y = 0; y < S; y++) {
        const dy = (y + 0.5 - half) / half;
        const row = y * S;
        for (let x = 0; x < S; x++) {
          const dx = (x + 0.5 - half) / half;
          const d = Math.hypot(dx, dy);
          if (d < 1) a[row + x] = Math.round((1 - d) * 255);
        }
      }
    }

    tip = { w: S, h: S, a };
    builtinTipCache.set(tipId, tip);
    return tip;
  }

  // --- Dab mask cache (LRU by byte budget) ---
  const dabCache = new Map();
  let dabCacheBytes = 0;
  const radialLutCache = new Map();

  // Radial falloff indexed by squared normalized distance so mask build avoids per-pixel sqrt.
  function getRadialLut(hardness, radius) {
    const qH = Math.round(clamp(hardness, 0, 1) * 20);
    const qR = radius < 32 ? Math.max(1, Math.round(radius * 2)) : Math.min(200, Math.round(radius / 2) * 2);
    const key = qH * 1024 + qR;
    let lut = radialLutCache.get(key);
    if (lut) return lut;
    lut = new Uint8Array(1024);
    const h = qH / 20;
    const aaWidth = Math.max(1 - h, Math.min(1, 1.0 / Math.max(radius, 0.5)));
    const inner = 1 - aaWidth;
    for (let i = 0; i < 1024; i++) {
      const r = Math.sqrt((i + 0.5) / 1024);
      if (r <= inner) {
        lut[i] = 255;
      } else if (r < 1) {
        const t = (1 - r) / aaWidth;
        const s = t * t * (3 - 2 * t);
        lut[i] = Math.round(s * 255);
      }
    }
    radialLutCache.set(key, lut);
    return lut;
  }

  function cachePutMask(key, mask) {
    const cost = mask.data.length + mask.rowMin.byteLength + mask.rowMax.byteLength;
    while (dabCacheBytes + cost > MAX_CACHE_BYTES && dabCache.size > 0) {
      const firstKey = dabCache.keys().next().value;
      const old = dabCache.get(firstKey);
      dabCacheBytes -= old.data.length + old.rowMin.byteLength + old.rowMax.byteLength;
      dabCache.delete(firstKey);
    }
    if (cost <= MAX_CACHE_BYTES) {
      dabCache.set(key, mask);
      dabCacheBytes += cost;
    }
  }

  function buildRoundMask(size, hardness, roundness, angleDeg, qx, qy) {
    const rx = Math.max(0.55, size * 0.5);
    const ry = Math.max(0.55, rx * roundness);
    const pad = 2;
    const cx = Math.ceil(rx) + pad;
    const cy = Math.ceil(rx) + pad;
    const w = cx * 2 + 2;
    const h = cy * 2 + 2;
    const data = new Uint8Array(w * h);
    const rowMin = new Int16Array(h);
    const rowMax = new Int16Array(h);
    const centerX = cx + qx * 0.25;
    const centerY = cy + qy * 0.25;
    const lut = getRadialLut(hardness, ry);

    if (roundness >= 0.99) {
      const invR = 1 / rx;
      for (let my = 0; my < h; my++) {
        const dy = (my + 0.5 - centerY) * invR;
        const dy2 = dy * dy;
        if (dy2 >= 1) {
          rowMin[my] = w;
          rowMax[my] = 0;
          continue;
        }
        const span = Math.sqrt(1 - dy2) * rx;
        const x0 = Math.max(0, Math.floor(centerX - span - 0.5));
        const x1 = Math.min(w, Math.ceil(centerX + span + 0.5));
        const rowOff = my * w;
        let first = w;
        let last = 0;
        let dx = (x0 + 0.5 - centerX) * invR;
        for (let mx = x0; mx < x1; mx++) {
          const d2 = dx * dx + dy2;
          if (d2 < 1) {
            const v = lut[(d2 * 1024) | 0];
            if (v > 0) {
              data[rowOff + mx] = v;
              if (mx < first) first = mx;
              last = mx + 1;
            }
          }
          dx += invR;
        }
        rowMin[my] = first;
        rowMax[my] = last;
      }
    } else {
      const rad = (angleDeg * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);
      const invRx = 1 / rx;
      const invRy = 1 / ry;
      const dux = cosA * invRx;
      const duy = -sinA * invRy;
      for (let my = 0; my < h; my++) {
        const py = my + 0.5 - centerY;
        const px0 = 0.5 - centerX;
        let ux = (px0 * cosA + py * sinA) * invRx;
        let uy = (-px0 * sinA + py * cosA) * invRy;
        const rowOff = my * w;
        let first = w;
        let last = 0;
        for (let mx = 0; mx < w; mx++) {
          const d2 = ux * ux + uy * uy;
          if (d2 < 1) {
            const v = lut[(d2 * 1024) | 0];
            if (v > 0) {
              data[rowOff + mx] = v;
              if (mx < first) first = mx;
              last = mx + 1;
            }
          }
          ux += dux;
          uy += duy;
        }
        rowMin[my] = first;
        rowMax[my] = last;
      }
    }
    return { w, h, cx, cy, data, rowMin, rowMax };
  }

  function buildFlatMask(size, hardness, roundness, angleDeg, qx, qy) {
    const rx = Math.max(0.6, size * 0.5);
    const ry = Math.max(0.6, rx * roundness);
    const maxR = Math.hypot(rx, ry);
    const pad = 2;
    const cx = Math.ceil(maxR) + pad;
    const cy = cx;
    const w = cx * 2 + 2;
    const h = cy * 2 + 2;
    const data = new Uint8Array(w * h);
    const rowMin = new Int16Array(h);
    const rowMax = new Int16Array(h);
    const centerX = cx + qx * 0.25;
    const centerY = cy + qy * 0.25;
    const lut = getRadialLut(hardness, ry);
    const rad = (angleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const invRx = 1 / rx;
    const invRy = 1 / ry;
    const dux = cosA * invRx;
    const duy = -sinA * invRy;
    const corner = 0.82;
    const invC = 1 / (1 - corner);

    for (let my = 0; my < h; my++) {
      const py = my + 0.5 - centerY;
      const px0 = 0.5 - centerX;
      let ux = (px0 * cosA + py * sinA) * invRx;
      let uy = (-px0 * sinA + py * cosA) * invRy;
      const rowOff = my * w;
      let first = w;
      let last = 0;
      for (let mx = 0; mx < w; mx++) {
        const ax = ux < 0 ? -ux : ux;
        const ay = uy < 0 ? -uy : uy;
        if (ax < 1 && ay < 1) {
          let d2;
          if (ax > corner && ay > corner) {
            const cxv = (ax - corner) * invC;
            const cyv = (ay - corner) * invC;
            const r = corner + (1 - corner) * Math.hypot(cxv, cyv);
            d2 = r * r;
          } else {
            const m = ax > ay ? ax : ay;
            d2 = m * m;
          }
          if (d2 < 1) {
            const v = lut[(d2 * 1024) | 0];
            if (v > 0) {
              data[rowOff + mx] = v;
              if (mx < first) first = mx;
              last = mx + 1;
            }
          }
        }
        ux += dux;
        uy += duy;
      }
      rowMin[my] = first;
      rowMax[my] = last;
    }
    return { w, h, cx, cy, data, rowMin, rowMax };
  }

  function buildTextureMask(srcTip, size, roundness, angleDeg, qx, qy) {
    const sw = srcTip.w;
    const sh = srcTip.h;
    const sa = srcTip.a;
    const aspect = sh / sw;
    const rx = Math.max(0.75, size * 0.5);
    const ry = Math.max(0.75, rx * roundness * aspect);
    const maxR = Math.hypot(rx, ry);
    const pad = 2;
    const cx = Math.ceil(maxR) + pad;
    const cy = cx;
    const w = cx * 2 + 2;
    const h = cy * 2 + 2;
    const data = new Uint8Array(w * h);
    const rowMin = new Int16Array(h);
    const rowMax = new Int16Array(h);
    const centerX = cx + qx * 0.25;
    const centerY = cy + qy * 0.25;
    const rad = (angleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const scaleX = sw / (2 * rx);
    const scaleY = sh / (2 * ry);
    const halfW = sw * 0.5;
    const halfH = sh * 0.5;
    const du = cosA * scaleX;
    const dv = -sinA * scaleY;
    const maxU = sw - 1;
    const maxV = sh - 1;

    for (let my = 0; my < h; my++) {
      const py = my + 0.5 - centerY;
      const px0 = 0.5 - centerX;
      let u = (px0 * cosA + py * sinA) * scaleX + halfW - 0.5;
      let v = (-px0 * sinA + py * cosA) * scaleY + halfH - 0.5;
      const rowOff = my * w;
      let first = w;
      let last = 0;
      for (let mx = 0; mx < w; mx++) {
        if (u >= -0.5 && u <= maxU + 0.5 && v >= -0.5 && v <= maxV + 0.5) {
          const uc = u < 0 ? 0 : u > maxU ? maxU : u;
          const vc = v < 0 ? 0 : v > maxV ? maxV : v;
          const x0 = uc | 0;
          const y0 = vc | 0;
          const x1 = x0 < maxU ? x0 + 1 : maxU;
          const y1 = y0 < maxV ? y0 + 1 : maxV;
          const fx = uc - x0;
          const fy = vc - y0;
          const r0 = y0 * sw;
          const r1 = y1 * sw;
          const top = sa[r0 + x0] + (sa[r0 + x1] - sa[r0 + x0]) * fx;
          const bot = sa[r1 + x0] + (sa[r1 + x1] - sa[r1 + x0]) * fx;
          const val = (top + (bot - top) * fy + 0.5) | 0;
          if (val > 0) {
            data[rowOff + mx] = val;
            if (mx < first) first = mx;
            last = mx + 1;
          }
        }
        u += du;
        v += dv;
      }
      rowMin[my] = first;
      rowMax[my] = last;
    }
    return { w, h, cx, cy, data, rowMin, rowMax };
  }

  function getDabMask(tipType, tipData, tipId, size, hardness, roundness, angleDeg, qx, qy) {
    const qSize = size <= 32 ? Math.max(0.5, Math.round(size * 2) / 2)
      : size <= 128 ? Math.round(size)
      : Math.round(size / 2) * 2;
    const qHard = Math.round(clamp(hardness, 0, 1) * 20);
    const qRound = Math.round(clamp(roundness, 0.05, 1) * 20);
    const normAng = ((angleDeg % 360) + 360) % 360;
    const isCircle = tipType === "round" && qRound >= 20;
    const qAngle = isCircle ? 0 : (Math.round(normAng / 5) % 72);

    let key;
    if (tipType === "texture") {
      key = "t|" + getTipKey(tipData, tipId) + "|" + qSize + "|" + qRound + "|" + qAngle + "|" + qx + "|" + qy;
    } else if (tipType === "flat") {
      key = "f|" + qSize + "|" + qHard + "|" + qRound + "|" + qAngle + "|" + qx + "|" + qy;
    } else if (isCircle) {
      key = "r|" + qSize + "|" + qHard + "|" + qx + "|" + qy;
    } else {
      key = "e|" + qSize + "|" + qHard + "|" + qRound + "|" + qAngle + "|" + qx + "|" + qy;
    }

    const cached = dabCache.get(key);
    if (cached) return cached;

    let mask;
    if (tipType === "texture") {
      const srcTip = (tipData && tipData.a) ? tipData : getBuiltinTip(tipId || "pencil");
      mask = buildTextureMask(srcTip, qSize, qRound / 20, qAngle * 5, qx, qy);
    } else if (tipType === "flat") {
      mask = buildFlatMask(qSize, qHard / 20, qRound / 20, qAngle * 5, qx, qy);
    } else {
      mask = buildRoundMask(qSize, qHard / 20, qRound / 20, qAngle * 5, qx, qy);
    }
    cachePutMask(key, mask);
    return mask;
  }

  // --- Blend mode channel functions (d, s in 0..1) ---
  function blendChannel(mode, d, s) {
    switch (mode) {
      case "multiply": return d * s;
      case "screen": return d + s - d * s;
      case "overlay": return d < 0.5 ? 2 * d * s : 1 - 2 * (1 - d) * (1 - s);
      case "darken": return d < s ? d : s;
      case "lighten": return d > s ? d : s;
      case "add":
      case "linearDodge": return d + s > 1 ? 1 : d + s;
      case "colorDodge": return d <= 0 ? 0 : s >= 1 ? 1 : Math.min(1, d / (1 - s));
      case "colorBurn": return d >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.min(1, (1 - d) / s);
      case "hardLight": return s < 0.5 ? 2 * d * s : 1 - 2 * (1 - d) * (1 - s);
      case "softLight":
        return s <= 0.5
          ? d - (1 - 2 * s) * d * (1 - d)
          : d + (2 * s - 1) * ((d <= 0.25 ? ((16 * d - 12) * d + 4) * d : Math.sqrt(d)) - d);
      case "difference": return d > s ? d - s : s - d;
      case "exclusion": return d + s - 2 * d * s;
      default: return s;
    }
  }

  // Exact W3C straight-alpha compositing for any blend mode.
  function compositePixel(tile, dIdx, dr, dg, db, da, sr, sg, sb, sa, blendMode, isErase, isAlphaLock) {
    if (isErase) {
      if (isAlphaLock || da === 0) return;
      const newA = div255(da * (255 - sa));
      if (newA === 0) {
        tile[dIdx] = 0;
        tile[dIdx + 1] = 0;
        tile[dIdx + 2] = 0;
        tile[dIdx + 3] = 0;
      } else {
        tile[dIdx] = dr;
        tile[dIdx + 1] = dg;
        tile[dIdx + 2] = db;
        tile[dIdx + 3] = newA;
      }
      return;
    }

    if (isAlphaLock) {
      if (da === 0) return;
      let br = sr, bg = sg, bb = sb;
      if (blendMode !== "normal") {
        br = Math.round(blendChannel(blendMode, dr / 255, sr / 255) * 255);
        bg = Math.round(blendChannel(blendMode, dg / 255, sg / 255) * 255);
        bb = Math.round(blendChannel(blendMode, db / 255, sb / 255) * 255);
      }
      const invSa = 255 - sa;
      tile[dIdx] = div255(dr * invSa + br * sa);
      tile[dIdx + 1] = div255(dg * invSa + bg * sa);
      tile[dIdx + 2] = div255(db * invSa + bb * sa);
      tile[dIdx + 3] = da;
      return;
    }

    if (da === 0) {
      tile[dIdx] = sr;
      tile[dIdx + 1] = sg;
      tile[dIdx + 2] = sb;
      tile[dIdx + 3] = sa;
      return;
    }

    if (blendMode === "normal") {
      if (sa === 255) {
        tile[dIdx] = sr;
        tile[dIdx + 1] = sg;
        tile[dIdx + 2] = sb;
        tile[dIdx + 3] = 255;
      } else if (da === 255) {
        const invSa = 255 - sa;
        tile[dIdx] = div255(dr * invSa + sr * sa);
        tile[dIdx + 1] = div255(dg * invSa + sg * sa);
        tile[dIdx + 2] = div255(db * invSa + sb * sa);
        tile[dIdx + 3] = 255;
      } else {
        const invSa = 255 - sa;
        const sa255 = sa * 255;
        const outA255 = sa255 + da * invSa;
        const w = sa255 / outA255;
        tile[dIdx] = (dr + (sr - dr) * w + 0.5) | 0;
        tile[dIdx + 1] = (dg + (sg - dg) * w + 0.5) | 0;
        tile[dIdx + 2] = (db + (sb - db) * w + 0.5) | 0;
        tile[dIdx + 3] = div255(outA255);
      }
      return;
    }

    const saF = sa / 255;
    const daF = da / 255;
    const outA = saF + daF * (1 - saF);
    const invOutA = 1 / outA;
    const cSrc = (1 - daF) * saF;
    const cDst = (1 - saF) * daF;
    const cBld = saF * daF;
    const drF = dr / 255, dgF = dg / 255, dbF = db / 255;
    const srF = sr / 255, sgF = sg / 255, sbF = sb / 255;
    const br = blendChannel(blendMode, drF, srF);
    const bg = blendChannel(blendMode, dgF, sgF);
    const bb = blendChannel(blendMode, dbF, sbF);
    tile[dIdx] = ((cSrc * srF + cDst * drF + cBld * br) * invOutA * 255 + 0.5) | 0;
    tile[dIdx + 1] = ((cSrc * sgF + cDst * dgF + cBld * bg) * invOutA * 255 + 0.5) | 0;
    tile[dIdx + 2] = ((cSrc * sbF + cDst * dbF + cBld * bb) * invOutA * 255 + 0.5) | 0;
    tile[dIdx + 3] = (outA * 255 + 0.5) | 0;
  }

  // --- Preset factory & 26 built-in presets in 8 groups ---
  function makePreset(overrides) {
    const jitter = Object.assign({ size: 0, opacity: 0, angle: 0, hue: 0, light: 0 }, overrides.jitter);
    const press = Object.assign({ size: 0, opacity: 0, flow: 0, gamma: 1 }, overrides.press);
    const p = Object.assign({
      id: "preset",
      name: ["筆刷", "Brush"],
      tip: "round",
      tipId: null,
      tipData: null,
      hardness: 0.8,
      size: 20,
      spacing: 0.1,
      opacity: 1,
      flow: 1,
      angle: 0,
      roundness: 1,
      scatter: 0,
      count: 1,
      tilt: 0,
      taper: [0, 0],
      smooth: 0.2,
      grain: null,
      mix: 0,
      erase: false,
      blend: "normal",
      build: true,
      wetEdge: 0,
    }, overrides);
    p.jitter = jitter;
    p.press = press;
    return p;
  }

  const PRESETS = [
    ["pencils", "鉛筆", "Pencils", [
      makePreset({
        id: "pencil_hb", name: ["HB", "HB"], tip: "texture", tipId: "pencil",
        size: 6, hardness: 0.75, spacing: 0.08, opacity: 0.85, flow: 0.65, tilt: 0.7,
        press: { size: 0.25, opacity: 0.7, flow: 0.4, gamma: 1.2 }, taper: [0.15, 0.25],
        smooth: 0.15, grain: { id: "paper", scale: 1.0, depth: 0.55 }, build: true,
      }),
      makePreset({
        id: "pencil_2b", name: ["2B", "2B"], tip: "texture", tipId: "pencil",
        size: 10, hardness: 0.65, spacing: 0.08, opacity: 0.95, flow: 0.8, tilt: 0.8,
        press: { size: 0.35, opacity: 0.65, flow: 0.5, gamma: 1.0 }, taper: [0.15, 0.25],
        smooth: 0.15, grain: { id: "paper", scale: 1.2, depth: 0.6 }, build: true,
      }),
      makePreset({
        id: "pencil_broad", name: ["粗芯", "Broad Lead"], tip: "texture", tipId: "chalk",
        size: 24, hardness: 0.55, spacing: 0.1, opacity: 0.8, flow: 0.55, roundness: 0.7, tilt: 0.9,
        press: { size: 0.5, opacity: 0.6, flow: 0.4, gamma: 1.1 }, taper: [0.1, 0.2],
        smooth: 0.2, grain: { id: "rough_paper", scale: 1.3, depth: 0.7 }, build: true,
      }),
    ]],
    ["ink", "沾水筆與墨水", "Ink", [
      makePreset({
        id: "ink_gpen", name: ["G筆", "G-Pen"], tip: "round",
        size: 10, hardness: 0.98, spacing: 0.05, opacity: 1, flow: 1,
        press: { size: 0.9, opacity: 0, flow: 0, gamma: 1.15 }, taper: [0.35, 0.5],
        smooth: 0.35, build: true,
      }),
      makePreset({
        id: "ink_round", name: ["圓筆", "Round Pen"], tip: "round",
        size: 6, hardness: 0.95, spacing: 0.06, opacity: 1, flow: 1,
        press: { size: 0.6, opacity: 0, flow: 0, gamma: 1.0 }, taper: [0.2, 0.3],
        smooth: 0.25, build: true,
      }),
      makePreset({
        id: "ink_calligraphy", name: ["書法", "Calligraphy"], tip: "flat",
        size: 22, hardness: 0.95, spacing: 0.04, opacity: 1, flow: 1, angle: 35, roundness: 0.25, tilt: 0.4,
        press: { size: 0.7, opacity: 0, flow: 0, gamma: 1.0 }, taper: [0.25, 0.4],
        smooth: 0.3, build: true,
      }),
      makePreset({
        id: "ink_dry", name: ["乾墨", "Dry Ink"], tip: "texture", tipId: "dry",
        size: 26, hardness: 0.85, spacing: 0.08, opacity: 0.95, flow: 0.85, roundness: 0.75,
        press: { size: 0.65, opacity: 0.3, flow: 0.5, gamma: 1.0 }, taper: [0.15, 0.45],
        smooth: 0.2, grain: { id: "rough_paper", scale: 1.5, depth: 0.65 }, build: true,
      }),
    ]],
    ["watercolour", "水彩", "Watercolour", [
      makePreset({
        id: "wc_flat", name: ["平塗", "Flat Wash"], tip: "flat",
        size: 55, hardness: 0.35, spacing: 0.1, opacity: 0.45, flow: 0.85, roundness: 0.5,
        press: { size: 0.3, opacity: 0.4, flow: 0.3, gamma: 1.0 }, smooth: 0.25,
        grain: { id: "rough_paper", scale: 1.6, depth: 0.4 }, blend: "multiply", build: false,
      }),
      makePreset({
        id: "wc_bleed", name: ["暈染", "Wet Bleed"], tip: "round",
        size: 48, hardness: 0.15, spacing: 0.12, opacity: 0.5, flow: 0.5, mix: 0.4,
        press: { size: 0.5, opacity: 0.5, flow: 0.4, gamma: 1.0 }, smooth: 0.3,
        grain: { id: "rough_paper", scale: 1.8, depth: 0.45 }, build: false,
      }),
      makePreset({
        id: "wc_edge", name: ["邊緣", "Wet Edge"], tip: "round",
        size: 42, hardness: 0.45, spacing: 0.1, opacity: 0.55, flow: 0.9, wetEdge: 0.7,
        press: { size: 0.4, opacity: 0.35, flow: 0.2, gamma: 1.0 }, smooth: 0.25,
        grain: { id: "rough_paper", scale: 1.4, depth: 0.35 }, blend: "multiply", build: false,
      }),
    ]],
    ["paint", "厚塗", "Paint", [
      makePreset({
        id: "paint_oil", name: ["油畫", "Oil"], tip: "texture", tipId: "bristle",
        size: 36, hardness: 0.7, spacing: 0.08, opacity: 0.95, flow: 0.8, roundness: 0.7, mix: 0.45,
        press: { size: 0.4, opacity: 0.2, flow: 0.5, gamma: 1.0 }, smooth: 0.2,
        grain: { id: "canvas", scale: 1.4, depth: 0.35 }, build: true,
      }),
      makePreset({
        id: "paint_acrylic", name: ["壓克力", "Acrylic"], tip: "texture", tipId: "bristle",
        size: 32, hardness: 0.85, spacing: 0.08, opacity: 1, flow: 0.92, roundness: 0.8, mix: 0.2,
        press: { size: 0.45, opacity: 0.15, flow: 0.35, gamma: 1.0 }, smooth: 0.2,
        grain: { id: "canvas", scale: 1.2, depth: 0.2 }, build: true,
      }),
      makePreset({
        id: "paint_pastel", name: ["粉彩", "Pastel"], tip: "texture", tipId: "chalk",
        size: 34, hardness: 0.6, spacing: 0.1, opacity: 0.9, flow: 0.7, roundness: 0.65, tilt: 0.6,
        press: { size: 0.35, opacity: 0.5, flow: 0.5, gamma: 1.1 }, smooth: 0.15,
        grain: { id: "pastel", scale: 1.2, depth: 0.75 }, build: true,
      }),
      makePreset({
        id: "paint_knife", name: ["調色刀", "Palette Knife"], tip: "flat",
        size: 44, hardness: 0.95, spacing: 0.05, opacity: 0.95, flow: 0.9, angle: 25, roundness: 0.18, mix: 0.75,
        press: { size: 0.3, opacity: 0.2, flow: 0.4, gamma: 1.0 }, smooth: 0.25,
        grain: { id: "canvas", scale: 1.3, depth: 0.2 }, build: true,
      }),
    ]],
    ["airbrush", "噴槍", "Airbrush", [
      makePreset({
        id: "air_soft", name: ["柔", "Soft"], tip: "round",
        size: 80, hardness: 0.0, spacing: 0.1, opacity: 0.6, flow: 0.2,
        press: { size: 0.2, opacity: 0.5, flow: 0.7, gamma: 1.2 }, smooth: 0.2, build: true,
      }),
      makePreset({
        id: "air_hard", name: ["硬", "Hard"], tip: "round",
        size: 50, hardness: 0.65, spacing: 0.1, opacity: 0.85, flow: 0.45,
        press: { size: 0.25, opacity: 0.4, flow: 0.6, gamma: 1.0 }, smooth: 0.2, build: true,
      }),
      makePreset({
        id: "air_splatter", name: ["噴濺", "Splatter"], tip: "texture", tipId: "splatter",
        size: 64, hardness: 0.9, spacing: 0.45, opacity: 0.9, flow: 0.85, scatter: 0.65, count: 2,
        jitter: { size: 0.55, opacity: 0.35, angle: 1.0, hue: 0, light: 0.1 },
        press: { size: 0.4, opacity: 0.5, flow: 0.4, gamma: 1.0 }, smooth: 0.1, build: true,
      }),
    ]],
    ["effects", "特效", "Effects", [
      makePreset({
        id: "fx_leaves", name: ["樹葉", "Leaves"], tip: "texture", tipId: "leaf",
        size: 40, hardness: 0.9, spacing: 0.45, opacity: 0.95, flow: 1, scatter: 0.6, count: 2,
        jitter: { size: 0.45, opacity: 0.25, angle: 1.0, hue: 0.08, light: 0.18 },
        press: { size: 0.5, opacity: 0.2, flow: 0, gamma: 1.0 }, smooth: 0.15, build: true,
      }),
      makePreset({
        id: "fx_cloud", name: ["雲", "Cloud"], tip: "texture", tipId: "cloud",
        size: 90, hardness: 0.1, spacing: 0.22, opacity: 0.55, flow: 0.35, scatter: 0.25,
        jitter: { size: 0.35, opacity: 0.25, angle: 0.5, hue: 0, light: 0.08 },
        press: { size: 0.4, opacity: 0.6, flow: 0.4, gamma: 1.1 }, smooth: 0.2, build: false,
      }),
      makePreset({
        id: "fx_noise", name: ["雜點", "Noise"], tip: "texture", tipId: "noise",
        size: 48, hardness: 0.8, spacing: 0.25, opacity: 0.8, flow: 0.6, scatter: 0.35,
        jitter: { size: 0.3, opacity: 0.4, angle: 1.0, hue: 0, light: 0.15 },
        press: { size: 0.3, opacity: 0.6, flow: 0.5, gamma: 1.0 }, smooth: 0.1, build: true,
      }),
      makePreset({
        id: "fx_star", name: ["星光", "Starlight"], tip: "texture", tipId: "star",
        size: 36, hardness: 0.9, spacing: 0.8, opacity: 1, flow: 1, scatter: 0.9, count: 2,
        jitter: { size: 0.65, opacity: 0.4, angle: 0.25, hue: 0.06, light: 0.15 },
        press: { size: 0.5, opacity: 0.4, flow: 0, gamma: 1.0 }, blend: "add", smooth: 0.1, build: true,
      }),
      makePreset({
        id: "fx_halftone", name: ["網點", "Halftone"], tip: "texture", tipId: "halftone",
        size: 52, hardness: 0.9, spacing: 0.15, opacity: 0.9, flow: 0.8,
        grain: { id: "halftone", scale: 1.0, depth: 0.85 },
        press: { size: 0.3, opacity: 0.6, flow: 0.4, gamma: 1.0 }, smooth: 0.15, build: false,
      }),
    ]],
    ["blend", "塗抹", "Blend", [
      makePreset({
        id: "blend_smudge", name: ["塗抹", "Smudge"], tip: "round",
        size: 42, hardness: 0.3, spacing: 0.08, opacity: 0.85, flow: 0.65, mix: 1.0,
        press: { size: 0.3, opacity: 0.5, flow: 0.4, gamma: 1.0 }, smooth: 0.2, build: true,
      }),
      makePreset({
        id: "blend_blur", name: ["模糊", "Blur"], tip: "round",
        size: 46, hardness: 0.25, spacing: 0.15, opacity: 0.8, flow: 0.6, blend: "blur",
        press: { size: 0.3, opacity: 0.5, flow: 0.4, gamma: 1.0 }, smooth: 0.2, build: true,
      }),
    ]],
    ["eraser", "橡皮擦", "Eraser", [
      makePreset({
        id: "eraser_hard", name: ["硬", "Hard"], tip: "round",
        size: 32, hardness: 0.95, spacing: 0.08, opacity: 1, flow: 1, erase: true,
        press: { size: 0.4, opacity: 0, flow: 0, gamma: 1.0 }, smooth: 0.2, build: true,
      }),
      makePreset({
        id: "eraser_soft", name: ["軟", "Soft"], tip: "round",
        size: 56, hardness: 0.1, spacing: 0.1, opacity: 0.85, flow: 0.45, erase: true,
        press: { size: 0.3, opacity: 0.5, flow: 0.5, gamma: 1.1 }, smooth: 0.2, build: true,
      }),
    ]],
  ];

  function label(item, T) {
    if (!T) return Array.isArray(item) ? item[2] : (item && item.name ? item.name[1] : "");
    if (Array.isArray(item)) return T(item[1], item[2]);
    if (item && Array.isArray(item.name)) return T(item.name[0], item.name[1]);
    return "";
  }

  // --- Stroke engine ---
  function stroke(preset, color, opts) {
    opts = opts || {};
    if (opts.layer && opts.layer.lock) {
      return { to() {}, end() {}, dirty() { return []; } };
    }

    const edit = opts.edit;
    const layerTiles = opts.layer && opts.layer.tiles ? opts.layer.tiles : null;
    const sel = opts.sel || null;
    const isAlphaLock = Boolean(opts.alphaLock || (opts.layer && opts.layer.alphaLock));
    const sampleFn = typeof opts.sample === "function" ? opts.sample : null;

    const baseR = clamp(Math.round(color ? color[0] : 0), 0, 255);
    const baseG = clamp(Math.round(color ? color[1] : 0), 0, 255);
    const baseB = clamp(Math.round(color ? color[2] : 0), 0, 255);
    const baseHsl = (preset.jitter && (preset.jitter.hue > 0 || preset.jitter.light > 0))
      ? rgbToHsl(baseR, baseG, baseB) : null;

    const tipType = preset.tip || "round";
    const tipId = preset.tipId || null;
    const tipData = preset.tipData || null;
    const baseSize = Math.max(0.5, preset.size || 10);
    const hardness = clamp(preset.hardness == null ? 0.8 : preset.hardness, 0, 1);
    const spacing = clamp(preset.spacing == null ? 0.1 : preset.spacing, 0.02, 2);
    const baseOpacity = clamp(preset.opacity == null ? 1 : preset.opacity, 0, 1);
    const baseFlow = clamp(preset.flow == null ? 1 : preset.flow, 0, 1);
    const baseAngle = preset.angle || 0;
    // A chain, a lace or stitches turn with the line.
    const follow = Boolean(preset.follow);
    let heading = 0;
    const baseRoundness = clamp(preset.roundness == null ? 1 : preset.roundness, 0.05, 1);
    const scatter = Math.max(0, preset.scatter || 0);
    const count = Math.max(1, Math.round(preset.count || 1));
    const jitter = preset.jitter || { size: 0, opacity: 0, angle: 0, hue: 0, light: 0 };
    const press = preset.press || { size: 0, opacity: 0, flow: 0, gamma: 1 };
    const pressGamma = press.gamma > 0 ? press.gamma : 1;
    const tiltStrength = clamp(preset.tilt || 0, 0, 1);
    const taperStart = preset.taper ? clamp(preset.taper[0] || 0, 0, 1) : 0;
    const taperEnd = preset.taper ? clamp(preset.taper[1] || 0, 0, 1) : 0;
    const smoothAmt = clamp(preset.smooth || 0, 0, 1);
    const mixAmt = clamp(preset.mix || 0, 0, 1);
    const isErase = Boolean(preset.erase);
    const blendMode = preset.blend || "normal";
    const isBlur = blendMode === "blur" && !isErase;
    const isBuild = preset.build !== false;
    const wetEdge = clamp(preset.wetEdge || 0, 0, 1);

    const grainCfg = preset.grain && preset.grain.depth > 0 ? preset.grain : null;
    const grainData = grainCfg ? getGrain(grainCfg.id || "paper") : null;
    const grainInvScale = grainCfg ? 1 / Math.max(0.1, grainCfg.scale || 1) : 1;
    const grainLUT = grainCfg ? new Uint8Array(256) : null;
    if (grainLUT) {
      const depth = clamp(grainCfg.depth, 0, 1);
      for (let i = 0; i < 256; i++) {
        grainLUT[i] = Math.round(255 * (1 - depth + depth * (i / 255)));
      }
    }

    const seed = opts.seed != null ? opts.seed : (preset.seed != null ? preset.seed : hashString(preset.id || "brush"));
    const rng = makeRng(seed);

    const dirtySet = new Set();
    const tileRefs = new Map();
    const strokeBuf = isBuild && !sel ? null : new Map();
    const alphaLUT = new Uint8Array(256);

    // Wet brush / smudge color pickup state.
    let loadR = baseR, loadG = baseG, loadB = baseB, loadA = 255;
    let hasSmudgeLoad = mixAmt < 0.99;

    // Reusable scratch buffers for blur brush so we avoid per-dab allocations.
    let blurScratchA = null;
    let blurScratchB = null;

    function getWriteTile(tx, ty) {
      if (tx < 0 || ty < 0) return null;
      const key = tileKey(tx, ty);
      let tile = tileRefs.get(key);
      if (tile !== undefined) return tile;
      tile = edit.tile(tx, ty) || null;
      tileRefs.set(key, tile);
      return tile;
    }

    function readPixel(px, py, out) {
      if (px < 0 || py < 0) {
        out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
        return;
      }
      if (sampleFn) {
        const s = sampleFn(px, py);
        if (s) {
          out[0] = s[0]; out[1] = s[1]; out[2] = s[2]; out[3] = s[3];
          return;
        }
      }
      const tx = px >> 8;
      const ty = py >> 8;
      const key = tileKey(tx, ty);
      const tile = tileRefs.get(key) || (layerTiles ? layerTiles.get(key) : null);
      if (!tile) {
        out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
        return;
      }
      const idx = (((py & 255) << 8) + (px & 255)) * 4;
      out[0] = tile[idx];
      out[1] = tile[idx + 1];
      out[2] = tile[idx + 2];
      out[3] = tile[idx + 3];
    }

    const tmpSample = [0, 0, 0, 0];

    function sampleCanvasArea(cx, cy, radius) {
      const r = Math.max(1, Math.round(radius * 0.35));
      const pts = [
        [Math.round(cx), Math.round(cy), 2],
        [Math.round(cx - r), Math.round(cy), 1],
        [Math.round(cx + r), Math.round(cy), 1],
        [Math.round(cx), Math.round(cy - r), 1],
        [Math.round(cx), Math.round(cy + r), 1],
      ];
      let sumR = 0, sumG = 0, sumB = 0, sumA = 0, sumW = 0, sumAW = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        readPixel(p[0], p[1], tmpSample);
        const w = p[2];
        const a = tmpSample[3];
        sumA += a * w;
        sumW += w;
        if (a > 0) {
          const aw = a * w;
          sumR += tmpSample[0] * aw;
          sumG += tmpSample[1] * aw;
          sumB += tmpSample[2] * aw;
          sumAW += aw;
        }
      }
      const avgA = sumA / sumW;
      if (sumAW <= 0) return [0, 0, 0, 0];
      return [sumR / sumAW, sumG / sumAW, sumB / sumAW, avgA];
    }

    function applyBlurDab(mask, dx0, dy0, dabAlpha) {
      const mw = mask.w, mh = mask.h;
      let bx0 = Math.max(0, dx0);
      let by0 = Math.max(0, dy0);
      let bx1 = dx0 + mw;
      let by1 = dy0 + mh;
      if (sel) {
        if (bx0 < sel.x) bx0 = sel.x;
        if (by0 < sel.y) by0 = sel.y;
        if (bx1 > sel.x + sel.w) bx1 = sel.x + sel.w;
        if (by1 > sel.y + sel.h) by1 = sel.y + sel.h;
      }
      if (bx0 >= bx1 || by0 >= by1) return;

      const rad = Math.max(1, Math.min(6, Math.round(mw * 0.06)));
      const rx0 = Math.max(0, bx0 - rad);
      const ry0 = Math.max(0, by0 - rad);
      const rx1 = bx1 + rad;
      const ry1 = by1 + rad;
      const rw = rx1 - rx0;
      const rh = ry1 - ry0;
      const needed = rw * rh * 4;
      if (!blurScratchA || blurScratchA.length < needed) {
        blurScratchA = new Float32Array(needed);
        blurScratchB = new Float32Array(needed);
      }

      // Premultiply before box blur so transparent neighbors never bleed dark edges.
      for (let y = 0; y < rh; y++) {
        const py = ry0 + y;
        const rowOff = y * rw * 4;
        for (let x = 0; x < rw; x++) {
          readPixel(rx0 + x, py, tmpSample);
          const a = tmpSample[3] / 255;
          const idx = rowOff + x * 4;
          blurScratchA[idx] = tmpSample[0] * a;
          blurScratchA[idx + 1] = tmpSample[1] * a;
          blurScratchA[idx + 2] = tmpSample[2] * a;
          blurScratchA[idx + 3] = tmpSample[3];
        }
      }

      const diam = rad * 2 + 1;
      const invD = 1 / diam;
      // Horizontal separable box pass.
      for (let y = 0; y < rh; y++) {
        const rowOff = y * rw * 4;
        for (let x = 0; x < rw; x++) {
          let sr = 0, sg = 0, sb = 0, sa = 0;
          for (let k = -rad; k <= rad; k++) {
            const cx = clamp(x + k, 0, rw - 1);
            const idx = rowOff + cx * 4;
            sr += blurScratchA[idx];
            sg += blurScratchA[idx + 1];
            sb += blurScratchA[idx + 2];
            sa += blurScratchA[idx + 3];
          }
          const out = rowOff + x * 4;
          blurScratchB[out] = sr * invD;
          blurScratchB[out + 1] = sg * invD;
          blurScratchB[out + 2] = sb * invD;
          blurScratchB[out + 3] = sa * invD;
        }
      }

      // Vertical separable box pass into blurred region and blend through mask.
      const mData = mask.data;
      const rowMin = mask.rowMin;
      const rowMax = mask.rowMax;
      const tx0 = bx0 >> 8;
      const ty0 = by0 >> 8;
      const tx1 = (bx1 - 1) >> 8;
      const ty1 = (by1 - 1) >> 8;

      for (let ty = ty0; ty <= ty1; ty++) {
        const tyPx = ty << 8;
        const py0 = Math.max(by0, tyPx);
        const py1 = Math.min(by1, tyPx + TILE_SIZE);
        for (let tx = tx0; tx <= tx1; tx++) {
          const tile = getWriteTile(tx, ty);
          if (!tile) continue;
          const txPx = tx << 8;
          const px0 = Math.max(bx0, txPx);
          const px1 = Math.min(bx1, txPx + TILE_SIZE);
          let touched = false;

          for (let py = py0; py < py1; py++) {
            const my = py - dy0;
            let mx0 = Math.max(px0 - dx0, rowMin[my]);
            let mx1 = Math.min(px1 - dx0, rowMax[my]);
            if (mx0 >= mx1) continue;
            const by = py - ry0;
            const tileRow = (py - tyPx) << 8;
            const selRow = sel ? (py - sel.y) * sel.w : 0;

            for (let mx = mx0; mx < mx1; mx++) {
              let m = mData[my * mw + mx];
              if (m === 0) continue;
              const px = dx0 + mx;
              if (sel) {
                const sA = sel.a[selRow + (px - sel.x)];
                if (sA === 0) continue;
                m = div255(m * sA);
              }
              const w = (m / 255) * dabAlpha;
              if (w <= 0) continue;

              const bx = px - rx0;
              let sr = 0, sg = 0, sb = 0, sa = 0;
              for (let k = -rad; k <= rad; k++) {
                const cy = clamp(by + k, 0, rh - 1);
                const idx = (cy * rw + bx) * 4;
                sr += blurScratchB[idx];
                sg += blurScratchB[idx + 1];
                sb += blurScratchB[idx + 2];
                sa += blurScratchB[idx + 3];
              }
              const bA = sa * invD;
              let bR = 0, bG = 0, bB = 0;
              if (bA > 0.5) {
                const invBA = 255 / bA;
                bR = clamp(sr * invD * invBA, 0, 255);
                bG = clamp(sg * invD * invBA, 0, 255);
                bB = clamp(sb * invD * invBA, 0, 255);
              }

              const dIdx = (tileRow + (px - txPx)) * 4;
              const da = tile[dIdx + 3];
              if (isAlphaLock) {
                if (da === 0) continue;
                tile[dIdx] = (tile[dIdx] + (bR - tile[dIdx]) * w + 0.5) | 0;
                tile[dIdx + 1] = (tile[dIdx + 1] + (bG - tile[dIdx + 1]) * w + 0.5) | 0;
                tile[dIdx + 2] = (tile[dIdx + 2] + (bB - tile[dIdx + 2]) * w + 0.5) | 0;
              } else {
                const outA = da + (bA - da) * w;
                if (outA < 0.5) {
                  tile[dIdx] = 0; tile[dIdx + 1] = 0; tile[dIdx + 2] = 0; tile[dIdx + 3] = 0;
                } else {
                  const invOut = 1 / outA;
                  const daW = da * (1 - w);
                  const baW = bA * w;
                  tile[dIdx] = ((tile[dIdx] * daW + bR * baW) * invOut + 0.5) | 0;
                  tile[dIdx + 1] = ((tile[dIdx + 1] * daW + bG * baW) * invOut + 0.5) | 0;
                  tile[dIdx + 2] = ((tile[dIdx + 2] * daW + bB * baW) * invOut + 0.5) | 0;
                  tile[dIdx + 3] = (outA + 0.5) | 0;
                }
              }
              touched = true;
            }
          }
          if (touched) dirtySet.add(tileKey(tx, ty));
        }
      }
    }

    const useFastNormal = isBuild && !isErase && blendMode === "normal" && !isAlphaLock && !sel && !grainData;

    function stampSingleDab(x, y, size, dabOpacity, dabFlow, angleDeg, roundness) {
      let sr = baseR, sg = baseG, sb = baseB;
      let effOpacity = dabOpacity;

      if (mixAmt > 0 && !isErase && !isBlur) {
        const sampled = sampleCanvasArea(x, y, size * 0.5);
        if (!hasSmudgeLoad) {
          loadR = sampled[0];
          loadG = sampled[1];
          loadB = sampled[2];
          loadA = sampled[3];
          hasSmudgeLoad = true;
        }
        sr = Math.round(loadR);
        sg = Math.round(loadG);
        sb = Math.round(loadB);
        if (mixAmt >= 0.99) {
          effOpacity *= loadA / 255;
        }
        // Update loaded brush pigment after deciding dab color so it drags color forward.
        const saF = sampled[3] / 255;
        if (mixAmt >= 0.99) {
          const blendLoad = 0.35;
          if (saF > 0.01) {
            const w = blendLoad * saF;
            loadR += (sampled[0] - loadR) * w;
            loadG += (sampled[1] - loadG) * w;
            loadB += (sampled[2] - loadB) * w;
          }
          loadA += (sampled[3] - loadA) * (blendLoad * 0.5);
        } else {
          if (saF > 0.01) {
            const pick = mixAmt * saF * 0.45;
            loadR += (sampled[0] - loadR) * pick;
            loadG += (sampled[1] - loadG) * pick;
            loadB += (sampled[2] - loadB) * pick;
          }
          const reload = (1 - mixAmt) * 0.08;
          loadR += (baseR - loadR) * reload;
          loadG += (baseG - loadG) * reload;
          loadB += (baseB - loadB) * reload;
        }
      } else if (baseHsl && !isErase && !isBlur) {
        const h = (baseHsl[0] + (rng() - 0.5) * jitter.hue + 1) % 1;
        const l = clamp(baseHsl[2] + (rng() - 0.5) * jitter.light, 0, 1);
        const rgb = hslToRgb(h, baseHsl[1], l);
        sr = rgb[0]; sg = rgb[1]; sb = rgb[2];
      }

      const dabAlpha = clamp(effOpacity * dabFlow, 0, 1);
      if (dabAlpha <= 0.0005) return;

      let ix = Math.floor(x);
      let iy = Math.floor(y);
      let qx = Math.round((x - ix) * 4);
      let qy = Math.round((y - iy) * 4);
      if (qx === 4) { ix++; qx = 0; }
      if (qy === 4) { iy++; qy = 0; }

      const mask = getDabMask(tipType, tipData, tipId, size, hardness, roundness, angleDeg, qx, qy);
      const dx0 = ix - mask.cx;
      const dy0 = iy - mask.cy;
      const mw = mask.w;
      const mh = mask.h;

      if (isBlur) {
        applyBlurDab(mask, dx0, dy0, dabAlpha);
        return;
      }

      let bx0 = dx0 < 0 ? 0 : dx0;
      let by0 = dy0 < 0 ? 0 : dy0;
      let bx1 = dx0 + mw;
      let by1 = dy0 + mh;
      if (sel) {
        if (bx0 < sel.x) bx0 = sel.x;
        if (by0 < sel.y) by0 = sel.y;
        if (bx1 > sel.x + sel.w) bx1 = sel.x + sel.w;
        if (by1 > sel.y + sel.h) by1 = sel.y + sel.h;
      }
      if (bx0 >= bx1 || by0 >= by1) return;

      if (isBuild) {
        for (let i = 0; i < 256; i++) {
          alphaLUT[i] = Math.round(i * dabAlpha);
        }
      }

      const mData = mask.data;
      const rowMin = mask.rowMin;
      const rowMax = mask.rowMax;
      const tx0 = bx0 >> 8;
      const ty0 = by0 >> 8;
      const tx1 = (bx1 - 1) >> 8;
      const ty1 = (by1 - 1) >> 8;

      if (useFastNormal) {
        for (let ty = ty0; ty <= ty1; ty++) {
          const tyPx = ty << 8;
          const my0 = Math.max(by0, tyPx) - dy0;
          const my1 = Math.min(by1, tyPx + TILE_SIZE) - dy0;
          for (let tx = tx0; tx <= tx1; tx++) {
            const tile = getWriteTile(tx, ty);
            if (!tile) continue;
            const txPx = tx << 8;
            const clipMx0 = Math.max(bx0, txPx) - dx0;
            const clipMx1 = Math.min(bx1, txPx + TILE_SIZE) - dx0;
            let touched = false;

            for (let my = my0; my < my1; my++) {
              let mx0 = rowMin[my];
              let mx1 = rowMax[my];
              if (mx0 < clipMx0) mx0 = clipMx0;
              if (mx1 > clipMx1) mx1 = clipMx1;
              if (mx0 >= mx1) continue;
              let mIdx = my * mw + mx0;
              const mEnd = my * mw + mx1;
              let dIdx = (((dy0 + my - tyPx) << 8) + (dx0 + mx0 - txPx)) * 4;
              while (mIdx < mEnd) {
                const sa = alphaLUT[mData[mIdx++]];
                if (sa === 0) { dIdx += 4; continue; }
                touched = true;
                const da = tile[dIdx + 3];
                if (da === 0 || sa === 255) {
                  tile[dIdx] = sr;
                  tile[dIdx + 1] = sg;
                  tile[dIdx + 2] = sb;
                  tile[dIdx + 3] = sa;
                } else if (da === 255) {
                  const invSa = 255 - sa;
                  tile[dIdx] = ((tile[dIdx] * invSa + sr * sa + 128) * 257) >> 16;
                  tile[dIdx + 1] = ((tile[dIdx + 1] * invSa + sg * sa + 128) * 257) >> 16;
                  tile[dIdx + 2] = ((tile[dIdx + 2] * invSa + sb * sa + 128) * 257) >> 16;
                } else {
                  const invSa = 255 - sa;
                  const sa255 = sa * 255;
                  const outA255 = sa255 + da * invSa;
                  const w = sa255 / outA255;
                  const dr = tile[dIdx];
                  const dg = tile[dIdx + 1];
                  const db = tile[dIdx + 2];
                  tile[dIdx] = (dr + (sr - dr) * w + 0.5) | 0;
                  tile[dIdx + 1] = (dg + (sg - dg) * w + 0.5) | 0;
                  tile[dIdx + 2] = (db + (sb - db) * w + 0.5) | 0;
                  tile[dIdx + 3] = ((outA255 + 128) * 257) >> 16;
                }
                dIdx += 4;
              }
            }
            if (touched) dirtySet.add(tileKey(tx, ty));
          }
        }
        return;
      }

      // General path: build:false, selection, alphaLock, grain, erase, or blend modes.
      const gDU = grainData ? Math.round(grainInvScale * 65536) : 0;
      const capScale = effOpacity * 257;
      const maxOp65535 = Math.round(effOpacity * 65535);

      for (let ty = ty0; ty <= ty1; ty++) {
        const tyPx = ty << 8;
        const my0 = Math.max(by0, tyPx) - dy0;
        const my1 = Math.min(by1, tyPx + TILE_SIZE) - dy0;
        for (let tx = tx0; tx <= tx1; tx++) {
          const tile = getWriteTile(tx, ty);
          if (!tile) continue;
          const key = tileKey(tx, ty);
          let buf = null;
          if (!isBuild) {
            buf = strokeBuf.get(key);
            if (!buf) {
              buf = { orig: new Uint8ClampedArray(tile), cov: new Uint16Array(TILE_SIZE * TILE_SIZE) };
              strokeBuf.set(key, buf);
            }
          }
          // Dabs that add up are painted beside the page: the soft edge of a selection then limits
          // the whole stroke and not each dab, which would fill it up again.
          if (isBuild && sel) {
            buf = strokeBuf.get(key);
            if (!buf) {
              buf = { orig: new Uint8ClampedArray(tile), work: new Uint8ClampedArray(tile), cov: null };
              strokeBuf.set(key, buf);
            }
          }
          const orig = buf ? buf.orig : null;
          const work = buf && buf.work ? buf.work : null;
          const cov = buf ? buf.cov : null;

          const txPx = tx << 8;
          const clipMx0 = Math.max(bx0, txPx) - dx0;
          const clipMx1 = Math.min(bx1, txPx + TILE_SIZE) - dx0;
          let touched = false;

          for (let my = my0; my < my1; my++) {
            let mx0 = rowMin[my];
            let mx1 = rowMax[my];
            if (mx0 < clipMx0) mx0 = clipMx0;
            if (mx1 > clipMx1) mx1 = clipMx1;
            if (mx0 >= mx1) continue;

            const py = dy0 + my;
            const tileRow = (py - tyPx) << 8;
            const selRow = sel ? (py - sel.y) * sel.w : 0;
            const gRow = grainData ? ((Math.floor(py * grainInvScale) & GRAIN_MASK) * GRAIN_SIZE) : 0;
            let gU = grainData ? Math.floor((dx0 + mx0) * grainInvScale * 65536) : 0;

            for (let mx = mx0; mx < mx1; mx++) {
              let m = mData[my * mw + mx];
              if (m === 0) { gU += gDU; continue; }
              const px = dx0 + mx;

              let sA = 255;
              if (sel) {
                sA = sel.a[selRow + (px - sel.x)];
                if (sA === 0) { gU += gDU; continue; }
                if (!isBuild) {
                  m = div255(m * sA);
                  if (m === 0) { gU += gDU; continue; }
                }
              }

              if (grainData) {
                const gFactor = grainLUT[grainData[gRow + ((gU >> 16) & GRAIN_MASK)]];
                gU += gDU;
                m = div255(m * gFactor);
                if (m === 0) continue;
              }

              const pIdx = tileRow + (px - txPx);
              const dIdx = pIdx * 4;

              if (!isBuild) {
                const cap = (m * capScale + 0.5) | 0;
                const oldCov = cov[pIdx];
                if (cap <= oldCov) continue;
                const newCov = dabFlow >= 0.999 ? cap : Math.min(cap, Math.round(oldCov + (cap - oldCov) * dabFlow));
                if (newCov <= oldCov) continue;
                cov[pIdx] = newCov;

                let effCov = newCov;
                if (wetEdge > 0 && maxOp65535 > 0) {
                  const c = newCov / maxOp65535;
                  const rim = 4 * c * (1 - c);
                  const cEdge = Math.min(1, c * (1 - wetEdge * 0.35) + wetEdge * 0.45 * rim);
                  effCov = Math.round(cEdge * maxOp65535);
                }
                const sa = ((effCov * 255 + 32768) / 65535) | 0;
                if (sa === 0) continue;
                compositePixel(
                  tile, dIdx,
                  orig[dIdx], orig[dIdx + 1], orig[dIdx + 2], orig[dIdx + 3],
                  sr, sg, sb, sa, blendMode, isErase, isAlphaLock
                );
                touched = true;
              } else {
                const sa = alphaLUT[m];
                if (sa === 0) continue;
                const on = work || tile;
                compositePixel(
                  on, dIdx,
                  on[dIdx], on[dIdx + 1], on[dIdx + 2], on[dIdx + 3],
                  sr, sg, sb, sa, blendMode, isErase, isAlphaLock
                );
                if (work) {
                  const wO = orig[dIdx + 3] * (255 - sA), wW = work[dIdx + 3] * sA, wA = wO + wW;
                  if (wA > 0) for (let c = 0; c < 3; c++) tile[dIdx + c] = Math.round((orig[dIdx + c] * wO + work[dIdx + c] * wW) / wA);
                  tile[dIdx + 3] = Math.round(wA / 255);
                }
                touched = true;
              }
            }
          }
          if (touched) dirtySet.add(key);
        }
      }
    }

    function evalDabParams(p, tx, ty, taperMul, opacityMul) {
      const ep = pressGamma === 1 ? p : Math.pow(p, pressGamma);
      const pSize = (1 - (press.size || 0)) + (press.size || 0) * ep;
      const pOp = (1 - (press.opacity || 0)) + (press.opacity || 0) * ep;
      const pFlow = (1 - (press.flow || 0)) + (press.flow || 0) * ep;

      let curSize = Math.max(0.5, baseSize * pSize * taperMul);
      let curRound = baseRoundness;
      let curAngle = baseAngle + (follow ? heading : 0);

      if (tiltStrength > 0 && (tx !== 0 || ty !== 0)) {
        const scale = Math.max(Math.abs(tx), Math.abs(ty)) > 1.001 ? 1 / 90 : 1;
        const nx = clamp(tx * scale, -1, 1);
        const ny = clamp(ty * scale, -1, 1);
        const mag = Math.min(1, Math.hypot(nx, ny));
        if (mag > 0.01) {
          const tWeight = tiltStrength * mag;
          curSize *= 1 + tWeight * 1.4;
          curRound = Math.max(0.18, curRound * (1 - tWeight * 0.55));
          const tiltAng = (Math.atan2(ny, nx) * 180) / Math.PI;
          curAngle = curAngle + (tiltAng - curAngle) * tWeight;
        }
      }

      const curOp = clamp(baseOpacity * pOp * opacityMul, 0, 1);
      const curFlow = clamp(baseFlow * pFlow, 0, 1);
      return { curSize, curOp, curFlow, curAngle, curRound };
    }

    function placeStamp(x, y, p, tx, ty, taperMul, opacityMul) {
      const params = evalDabParams(p, tx, ty, taperMul, opacityMul);
      for (let i = 0; i < count; i++) {
        let dx = x, dy = y;
        if (scatter > 0) {
          const r = Math.sqrt(rng()) * scatter * params.curSize;
          const th = rng() * Math.PI * 2;
          dx += Math.cos(th) * r;
          dy += Math.sin(th) * r;
        }
        const sJ = jitter.size > 0 ? Math.max(0.08, 1 - jitter.size * rng()) : 1;
        const oJ = jitter.opacity > 0 ? Math.max(0.05, 1 - jitter.opacity * rng()) : 1;
        const aJ = jitter.angle > 0 ? (rng() - 0.5) * 360 * jitter.angle : 0;
        stampSingleDab(
          dx, dy,
          Math.max(0.5, params.curSize * sJ),
          params.curOp * oJ,
          params.curFlow,
          params.curAngle + aJ,
          params.curRound
        );
      }
      return params.curSize;
    }

    // --- Streaming Catmull-Rom curve & input smoother ---
    const pts = [];
    let smoothX = 0, smoothY = 0, smoothP = 1, smoothTx = 0, smoothTy = 0, lastRawT = 0;
    let rawX = 0, rawY = 0, rawP = 1, rawTx = 0, rawTy = 0;
    let hasPoint = false;
    let stampedAny = false;
    let carry = 0;
    let totalDist = 0;
    const startTaperLen = taperStart > 0 ? Math.max(4, taperStart * baseSize * 4) : 0;

    function startTaperScale(dist) {
      if (startTaperLen <= 0 || dist >= startTaperLen) return 1;
      return 0.1 + 0.9 * (dist / startTaperLen);
    }

    // Centripetal Catmull-Rom cubic Hermite avoids loops and cusps on uneven speeds.
    function emitCurveSegment(p0, p1, p2, p3, endTaperInfo) {
      const dx12 = p2.x - p1.x;
      const dy12 = p2.y - p1.y;
      const chord = Math.hypot(dx12, dy12);
      if (chord < 1e-5) return;

      const d0 = Math.sqrt(Math.hypot(p1.x - p0.x, p1.y - p0.y)) || 1e-3;
      const d1 = Math.sqrt(chord) || 1e-3;
      const d2 = Math.sqrt(Math.hypot(p3.x - p2.x, p3.y - p2.y)) || 1e-3;

      const m1x = d1 * ((p1.x - p0.x) / d0 - (p2.x - p0.x) / (d0 + d1) + dx12 / d1);
      const m1y = d1 * ((p1.y - p0.y) / d0 - (p2.y - p0.y) / (d0 + d1) + dy12 / d1);
      const m2x = d1 * (dx12 / d1 - (p3.x - p1.x) / (d1 + d2) + (p3.x - p2.x) / d2);
      const m2y = d1 * (dy12 / d1 - (p3.y - p1.y) / (d1 + d2) + (p3.y - p2.y) / d2);

      const ax = 2 * (p1.x - p2.x) + m1x + m2x;
      const bx = 3 * (p2.x - p1.x) - 2 * m1x - m2x;
      const cx = m1x;
      const dx = p1.x;

      const ay = 2 * (p1.y - p2.y) + m1y + m2y;
      const by = 3 * (p2.y - p1.y) - 2 * m1y - m2y;
      const cy = m1y;
      const dy = p1.y;

      const minStep = Math.max(0.5, baseSize * spacing * 0.25);
      const steps = clamp(Math.ceil(chord / Math.max(1, minStep)), 2, 64);

      let prevX = p1.x, prevY = p1.y, prevP = p1.p, prevTx = p1.tx, prevTy = p1.ty;
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const curX = ((ax * u + bx) * u + cx) * u + dx;
        const curY = ((ay * u + by) * u + cy) * u + dy;
        const curP = p1.p + (p2.p - p1.p) * u;
        const curTx = p1.tx + (p2.tx - p1.tx) * u;
        const curTy = p1.ty + (p2.ty - p1.ty) * u;

        let sx = prevX, sy = prevY, sp = prevP, stx = prevTx, sty = prevTy;
        let segLen = Math.hypot(curX - prevX, curY - prevY);
        while (segLen > 1e-6) {
          let endMul = 1;
          let endOp = 1;
          if (endTaperInfo && endTaperInfo.len > 0) {
            const rem = endTaperInfo.endDist - totalDist;
            if (rem < endTaperInfo.len) {
              const frac = clamp(rem / endTaperInfo.len, 0, 1);
              endMul = 0.08 + 0.92 * frac;
              endOp = frac < 0.3 ? (0.25 + 0.75 * (frac / 0.3)) : 1;
            }
          }
          const tMul = Math.min(startTaperScale(totalDist), endMul);
          const est = evalDabParams(sp, stx, sty, tMul, endOp);
          const stepDist = Math.max(0.5, est.curSize * spacing);

          if (carry + segLen < stepDist - 1e-6) {
            carry += segLen;
            totalDist += segLen;
            break;
          }
          const need = stepDist - carry;
          const f = need / segLen;
          const nx = sx + (curX - sx) * f;
          const ny = sy + (curY - sy) * f;
          const np = sp + (curP - sp) * f;
          const ntx = stx + (curTx - stx) * f;
          const nty = sty + (curTy - sty) * f;
          totalDist += need;

          let dabEndMul = 1;
          let dabEndOp = 1;
          if (endTaperInfo && endTaperInfo.len > 0) {
            const rem = endTaperInfo.endDist - totalDist;
            if (rem < endTaperInfo.len) {
              const frac = clamp(rem / endTaperInfo.len, 0, 1);
              dabEndMul = 0.08 + 0.92 * frac;
              dabEndOp = frac < 0.3 ? (0.25 + 0.75 * (frac / 0.3)) : 1;
            }
          }
          if (follow) heading = (Math.atan2(curY - sy, curX - sx) * 180) / Math.PI;
          placeStamp(nx, ny, np, ntx, nty, Math.min(startTaperScale(totalDist), dabEndMul), dabEndOp);
          stampedAny = true;

          sx = nx; sy = ny; sp = np; stx = ntx; sty = nty;
          segLen -= need;
          carry = 0;
        }
        prevX = curX; prevY = curY; prevP = curP; prevTx = curTx; prevTy = curTy;
      }
    }

    function pushPoint(pt) {
      const n = pts.length;
      if (n > 0 && Math.hypot(pt.x - pts[n - 1].x, pt.y - pts[n - 1].y) < 1e-4) {
        pts[n - 1].p = pt.p;
        pts[n - 1].tx = pt.tx;
        pts[n - 1].ty = pt.ty;
        return;
      }
      pts.push(pt);
      if (pts.length === 1) {
        // Which way it goes is not known yet: the first piece then comes with the line.
        if (!follow) placeStamp(pt.x, pt.y, pt.p, pt.tx, pt.ty, startTaperScale(0), 1);
        stampedAny = true;
      } else if (pts.length >= 3) {
        const k = pts.length;
        const p0 = k === 3 ? pts[0] : pts[k - 4];
        const p1 = pts[k - 3];
        const p2 = pts[k - 2];
        const p3 = pts[k - 1];
        emitCurveSegment(p0, p1, p2, p3, null);
      }
    }

    function to(x, y, pressure, tiltX, tiltY, t) {
      const p = pressure == null ? 1 : clamp(pressure, 0, 1);
      const tx = tiltX || 0;
      const ty = tiltY || 0;
      rawX = x; rawY = y; rawP = p; rawTx = tx; rawTy = ty;

      if (!hasPoint) {
        hasPoint = true;
        smoothX = x; smoothY = y; smoothP = p; smoothTx = tx; smoothTy = ty;
        lastRawT = t == null ? 0 : t;
        pushPoint({ x, y, p, tx, ty });
        return;
      }

      const nowT = t == null ? lastRawT + 8 : t;
      let dt = nowT - lastRawT;
      if (dt <= 0) dt = 8;
      if (dt > 200) dt = 200;
      lastRawT = nowT;

      if (smoothAmt > 0) {
        // Time-constant tau <= 50 ms keeps steady-state hand smoothing lag under 60 ms.
        const tau = smoothAmt * 50;
        const alpha = 1 - Math.exp(-dt / tau);
        smoothX += (x - smoothX) * alpha;
        smoothY += (y - smoothY) * alpha;
        smoothP += (p - smoothP) * alpha;
        smoothTx += (tx - smoothTx) * alpha;
        smoothTy += (ty - smoothTy) * alpha;
      } else {
        smoothX = x; smoothY = y; smoothP = p; smoothTx = tx; smoothTy = ty;
      }
      pushPoint({ x: smoothX, y: smoothY, p: smoothP, tx: smoothTx, ty: smoothTy });
    }

    function end() {
      if (!hasPoint) return;

      if (smoothAmt > 0 && Math.hypot(rawX - smoothX, rawY - smoothY) > 0.5) {
        pushPoint({ x: rawX, y: rawY, p: rawP, tx: rawTx, ty: rawTy });
      }

      const n = pts.length;
      if (n === 1) {
        if (!stampedAny) {
          placeStamp(pts[0].x, pts[0].y, pts[0].p, pts[0].tx, pts[0].ty, 1, 1);
        }
      } else if (n >= 2) {
        const p0 = n === 2 ? pts[0] : pts[n - 3];
        const p1 = pts[n - 2];
        const p2 = pts[n - 1];
        const lastChord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const totalEstimate = totalDist + lastChord;

        if (taperEnd > 0 && totalEstimate > 1) {
          const desiredEndLen = Math.max(4, Math.min(totalEstimate * 0.5, taperEnd * baseSize * 3.5));
          const extraTail = lastChord < desiredEndLen
            ? Math.min(desiredEndLen - lastChord, taperEnd * baseSize * 2)
            : 0;
          const endDist = totalDist + lastChord + extraTail;
          const endInfo = { len: desiredEndLen, endDist };

          if (extraTail > 0.5 && lastChord > 1e-4) {
            const ux = (p2.x - p1.x) / lastChord;
            const uy = (p2.y - p1.y) / lastChord;
            const pTail = {
              x: p2.x + ux * extraTail,
              y: p2.y + uy * extraTail,
              p: p2.p,
              tx: p2.tx,
              ty: p2.ty,
            };
            emitCurveSegment(p0, p1, p2, pTail, endInfo);
            emitCurveSegment(p1, p2, pTail, pTail, endInfo);
          } else {
            emitCurveSegment(p0, p1, p2, p2, endInfo);
          }
        } else {
          emitCurveSegment(p0, p1, p2, p2, null);
        }
      }

      if (strokeBuf) strokeBuf.clear();
    }

    function dirty() {
      if (dirtySet.size === 0) return [];
      const out = Array.from(dirtySet);
      dirtySet.clear();
      return out;
    }

    return { to, end, dirty };
  }

  // --- S-curve brush preview ---
  function preview(preset, w, h, color) {
    const width = Math.max(1, Math.round(w || 160));
    const height = Math.max(1, Math.round(h || 48));
    const col = color || [20, 20, 20];
    const tiles = new Map();
    const edit = {
      tile(tx, ty) {
        if (tx < 0 || ty < 0 || tx * TILE_SIZE >= width || ty * TILE_SIZE >= height) return null;
        const k = tileKey(tx, ty);
        let t = tiles.get(k);
        if (!t) {
          t = new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4);
          tiles.set(k, t);
        }
        return t;
      },
    };

    const previewPreset = Object.assign({}, preset, {
      size: Math.max(2, Math.min(preset.size || 16, height * 0.44)),
      erase: false,
      smooth: Math.min(preset.smooth || 0, 0.25),
    });

    // Give smudge/blur a soft starting swatch so the S-curve preview is visibly rendered.
    if (previewPreset.blend === "blur") {
      const seedPreset = makePreset({
        id: "preview_seed", tip: "round", hardness: 0.9, size: previewPreset.size,
        spacing: 0.1, opacity: 0.9, flow: 1, smooth: 0, build: true,
      });
      const s0 = stroke(seedPreset, col, { edit, seed: 1 });
      const mx = Math.max(previewPreset.size * 0.7, width * 0.1);
      const my = Math.max(previewPreset.size * 0.6, height * 0.24);
      for (let i = 0; i <= 32; i++) {
        const u = i / 32;
        s0.to(mx + u * (width - 2 * mx), height * 0.5 - Math.sin(u * Math.PI * 2) * (height * 0.5 - my), 0.2 + 0.8 * Math.sin(u * Math.PI), 0, 0, i * 10);
      }
      s0.end();
    } else if (previewPreset.mix >= 0.99) {
      previewPreset.mix = 0.5;
    }

    const s = stroke(previewPreset, col, { edit, layer: { tiles }, seed: hashString("preview:" + (preset.id || "p")) });
    const mx = Math.max(previewPreset.size * 0.7, width * 0.1);
    const my = Math.max(previewPreset.size * 0.6, height * 0.24);
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = mx + u * (width - 2 * mx);
      const y = height * 0.5 - Math.sin(u * Math.PI * 2) * (height * 0.5 - my);
      const p = 0.18 + 0.82 * Math.sin(u * Math.PI);
      s.to(x, y, p, 0, 0, i * 10);
    }
    s.end();

    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      const ty = y >> 8;
      const ly = y & 255;
      for (let x = 0; x < width; x++) {
        const tx = x >> 8;
        const tile = tiles.get(tileKey(tx, ty));
        if (!tile) continue;
        const srcIdx = ((ly << 8) + (x & 255)) * 4;
        const dstIdx = (y * width + x) * 4;
        data[dstIdx] = tile[srcIdx];
        data[dstIdx + 1] = tile[srcIdx + 1];
        data[dstIdx + 2] = tile[srcIdx + 2];
        data[dstIdx + 3] = tile[srcIdx + 3];
      }
    }
    return { width, height, data };
  }

  // --- Brush file import (.gbr, .gih, .png/.jpg) & JSON serialization ---
  function readU32BE(bytes, off) {
    return (
      ((bytes[off] << 24) >>> 0) +
      (bytes[off + 1] << 16) +
      (bytes[off + 2] << 8) +
      bytes[off + 3]
    );
  }

  function decodeUtf8(bytes, start, end) {
    let stop = end;
    for (let i = start; i < end; i++) {
      if (bytes[i] === 0) { stop = i; break; }
    }
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(start, stop));
    }
    let out = "";
    for (let i = start; i < stop; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }

  function rgbaToTipAlpha(rgba, pixels) {
    let hasAlpha = false;
    for (let i = 3; i < pixels * 4; i += 4) {
      if (rgba[i] < 255) { hasAlpha = true; break; }
    }
    const a = new Uint8Array(pixels);
    if (hasAlpha) {
      for (let i = 0; i < pixels; i++) a[i] = rgba[i * 4 + 3];
    } else {
      for (let i = 0; i < pixels; i++) {
        const idx = i * 4;
        const luma = Math.round(0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]);
        a[i] = 255 - luma;
      }
    }
    return a;
  }

  function parseGbrAt(bytes, offset, allocBudget) {
    if (offset + 20 > bytes.length) {
      throw new Error("Damaged GBR brush: header is truncated");
    }
    const headerSize = readU32BE(bytes, offset);
    const version = readU32BE(bytes, offset + 4);
    const width = readU32BE(bytes, offset + 8);
    const height = readU32BE(bytes, offset + 12);
    const bpp = readU32BE(bytes, offset + 16);

    if (version !== 1 && version !== 2) {
      throw new Error("Unsupported GBR version: " + version);
    }
    const minHeader = version === 1 ? 20 : 28;
    if (headerSize < minHeader || offset + headerSize > bytes.length) {
      throw new Error("Damaged GBR brush: invalid header size");
    }
    if (width === 0 || height === 0 || width > 16384 || height > 16384) {
      throw new Error("Damaged GBR brush: invalid dimensions " + width + "x" + height);
    }
    if (bpp !== 1 && bpp !== 4) {
      throw new Error("Unsupported GBR bytes per pixel: " + bpp);
    }

    let spacingPct = 25;
    let nameStart = 20;
    if (version === 2) {
      if (
        bytes[offset + 20] !== 0x47 || bytes[offset + 21] !== 0x49 ||
        bytes[offset + 22] !== 0x4d || bytes[offset + 23] !== 0x50
      ) {
        throw new Error("Damaged GBR v2 brush: missing GIMP magic signature");
      }
      spacingPct = readU32BE(bytes, offset + 24);
      nameStart = 28;
    }

    const pixels = width * height;
    const pixelBytes = pixels * bpp;
    if (pixelBytes > MAX_IMPORT_BYTES || pixels > MAX_IMPORT_BYTES || allocBudget.used + pixels > MAX_IMPORT_BYTES) {
      throw new Error("Brush exceeds 64 MB memory limit");
    }
    const dataStart = offset + headerSize;
    const dataEnd = dataStart + pixelBytes;
    if (dataEnd > bytes.length) {
      throw new Error("Damaged GBR brush: pixel data is truncated");
    }

    const name = decodeUtf8(bytes, offset + nameStart, dataStart).trim();
    let a;
    if (bpp === 1) {
      a = new Uint8Array(pixels);
      a.set(bytes.subarray(dataStart, dataEnd));
    } else {
      a = rgbaToTipAlpha(bytes.subarray(dataStart, dataEnd), pixels);
    }
    allocBudget.used += pixels;

    const spacing = clamp((spacingPct || 25) / 100, 0.02, 2);
    return {
      entry: { name: name || "Brush", tip: { w: width, h: height, a }, spacing },
      nextOffset: dataEnd,
    };
  }

  function parseGih(bytes) {
    const maxHeaderScan = Math.min(bytes.length, 65536);
    let nl1 = -1;
    for (let i = 0; i < maxHeaderScan; i++) {
      if (bytes[i] === 0x0a) { nl1 = i; break; }
    }
    if (nl1 < 0) throw new Error("Damaged GIH brush: missing first header line");

    let nl2 = -1;
    for (let i = nl1 + 1; i < maxHeaderScan; i++) {
      if (bytes[i] === 0x0a) { nl2 = i; break; }
    }
    if (nl2 < 0) throw new Error("Damaged GIH brush: missing second header line");

    const pipeName = decodeUtf8(bytes, 0, nl1).replace(/\r$/, "").trim() || "GIMP Hose";
    const metaLine = decodeUtf8(bytes, nl1 + 1, nl2).replace(/\r$/, "").trim();
    const tokens = metaLine.split(/\s+/);
    const ncells = parseInt(tokens[0], 10);
    if (!Number.isFinite(ncells) || ncells <= 0 || ncells > 4096) {
      throw new Error("Damaged GIH brush: invalid cell count");
    }

    let stepSpacing = null;
    for (let i = 1; i < tokens.length; i++) {
      if (tokens[i].startsWith("step:")) {
        const v = parseFloat(tokens[i].slice(5));
        if (Number.isFinite(v) && v > 0) stepSpacing = clamp(v / 100, 0.02, 2);
      }
    }

    const out = [];
    const allocBudget = { used: 0 };
    let offset = nl2 + 1;
    for (let i = 0; i < ncells; i++) {
      if (offset >= bytes.length) {
        throw new Error("Damaged GIH brush: fewer cells than declared");
      }
      const parsed = parseGbrAt(bytes, offset, allocBudget);
      const entry = parsed.entry;
      if (!entry.name || entry.name === "Brush") {
        entry.name = pipeName + " #" + (i + 1);
      }
      if (stepSpacing != null) {
        entry.spacing = stepSpacing;
      }
      out.push(entry);
      offset = parsed.nextOffset;
    }
    return out;
  }

  function normalizeBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    throw new Error("Brush input must be a Uint8Array or ArrayBuffer");
  }

  function read(name, rawBytes, decodeOrOpts) {
    const bytes = normalizeBytes(rawBytes);
    if (bytes.length === 0) {
      throw new Error("Brush file is empty");
    }
    if (bytes.length > MAX_IMPORT_BYTES) {
      throw new Error("Brush file exceeds 64 MB limit");
    }
    const decode = typeof decodeOrOpts === "function"
      ? decodeOrOpts
      : (decodeOrOpts && typeof decodeOrOpts.decode === "function" ? decodeOrOpts.decode : null);

    const fileName = typeof name === "string" ? name : "";
    const lower = fileName.toLowerCase();
    const dot = lower.lastIndexOf(".");
    const ext = dot >= 0 ? lower.slice(dot) : "";
    const baseName = (dot >= 0 ? fileName.slice(0, dot) : fileName).replace(/^.*[/\\]/, "") || "Brush";

    if (ext === ".gbr") {
      const parsed = parseGbrAt(bytes, 0, { used: 0 });
      if (!parsed.entry.name || parsed.entry.name === "Brush") parsed.entry.name = baseName;
      return [parsed.entry];
    }

    if (ext === ".gih") {
      return parseGih(bytes);
    }

    if (ext === ".png" || ext === ".jpg" || ext === ".jpeg") {
      if (!decode) {
        throw new Error("A decode function is required to import PNG/JPEG brush files");
      }
      const img = decode(bytes, fileName);
      if (!img || typeof img !== "object") {
        throw new Error("Failed to decode image brush file");
      }
      const w = img.width != null ? img.width : img.w;
      const h = img.height != null ? img.height : img.h;
      const rgba = img.data;
      if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 || w > 16384 || h > 16384) {
        throw new Error("Decoded brush image has invalid dimensions");
      }
      const pixels = w * h;
      if (pixels * 4 > MAX_IMPORT_BYTES) {
        throw new Error("Decoded brush image exceeds 64 MB memory limit");
      }
      if (!rgba || rgba.length < pixels * 4) {
        throw new Error("Decoded brush image has truncated pixel data");
      }
      return [{ name: baseName, tip: { w, h, a: rgbaToTipAlpha(rgba, pixels) }, spacing: 0.15 }];
    }

    throw new Error("Unsupported brush file format: " + (fileName || "unknown"));
  }

  function fromTip(input) {
    if (!input || typeof input !== "object") {
      throw new Error("Invalid tip object");
    }
    const tipObj = input.tip && input.tip.a ? input.tip : input;
    if (!tipObj || !Number.isInteger(tipObj.w) || !Number.isInteger(tipObj.h) || !tipObj.a) {
      throw new Error("Tip must have integer w, h and Uint8Array a");
    }
    const pixels = tipObj.w * tipObj.h;
    if (tipObj.w <= 0 || tipObj.h <= 0 || pixels > MAX_IMPORT_BYTES || tipObj.a.length !== pixels) {
      throw new Error("Tip dimensions do not match mask byte length");
    }
    const copy = new Uint8Array(pixels);
    copy.set(tipObj.a);
    const title = typeof input.name === "string" && input.name ? input.name : "Custom Tip";
    const sp = typeof input.spacing === "number" ? clamp(input.spacing, 0.02, 2) : 0.15;
    let sig = hashString(title + ":" + tipObj.w + "x" + tipObj.h);
    for (let i = 0; i < Math.min(256, copy.length); i++) {
      sig = Math.imul(sig ^ copy[i], 16777619) >>> 0;
    }
    return makePreset({
      id: "custom_" + sig.toString(16),
      name: [title, title],
      tip: "texture",
      tipData: { w: tipObj.w, h: tipObj.h, a: copy },
      size: clamp(Math.max(tipObj.w, tipObj.h), 4, 200),
      spacing: sp,
      hardness: 1,
      press: { size: 0.7, opacity: 0, flow: 0, gamma: 1 },
      smooth: 0.2,
    });
  }

  // Pure JS Base64 so serialization works across WebView2, Safari, Chrome, and Node.
  const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const B64_LUT = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64_CHARS.length; i++) B64_LUT[B64_CHARS.charCodeAt(i)] = i;

  function bytesToBase64(bytes) {
    const len = bytes.length;
    const chunks = [];
    for (let i = 0; i < len; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < len ? bytes[i + 1] : 0;
      const b2 = i + 2 < len ? bytes[i + 2] : 0;
      const tri = (b0 << 16) | (b1 << 8) | b2;
      chunks.push(
        B64_CHARS[(tri >> 18) & 63] +
        B64_CHARS[(tri >> 12) & 63] +
        (i + 1 < len ? B64_CHARS[(tri >> 6) & 63] : "=") +
        (i + 2 < len ? B64_CHARS[tri & 63] : "=")
      );
    }
    return chunks.join("");
  }

  function base64ToBytes(str) {
    if (typeof str !== "string") throw new Error("Base64 tip data must be a string");
    const clean = str.replace(/\s+/g, "");
    if (clean.length % 4 !== 0) throw new Error("Invalid base64 length");
    let pad = 0;
    if (clean.endsWith("==")) pad = 2;
    else if (clean.endsWith("=")) pad = 1;
    const outLen = (clean.length / 4) * 3 - pad;
    if (outLen > MAX_IMPORT_BYTES) throw new Error("Base64 tip exceeds 64 MB limit");
    const out = new Uint8Array(outLen);
    let o = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const c0 = clean.charCodeAt(i);
      const c1 = clean.charCodeAt(i + 1);
      const c2 = clean.charCodeAt(i + 2);
      const c3 = clean.charCodeAt(i + 3);
      const v0 = c0 < 128 ? B64_LUT[c0] : -1;
      const v1 = c1 < 128 ? B64_LUT[c1] : -1;
      const v2 = c2 === 61 ? 0 : (c2 < 128 ? B64_LUT[c2] : -1);
      const v3 = c3 === 61 ? 0 : (c3 < 128 ? B64_LUT[c3] : -1);
      if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) throw new Error("Invalid base64 character");
      const tri = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
      if (o < outLen) out[o++] = (tri >> 16) & 255;
      if (o < outLen) out[o++] = (tri >> 8) & 255;
      if (o < outLen) out[o++] = tri & 255;
    }
    return out;
  }

  function toJSON(preset) {
    const out = {
      id: preset.id,
      follow: Boolean(preset.follow),
      name: Array.isArray(preset.name) ? [preset.name[0], preset.name[1]] : ["筆刷", "Brush"],
      tip: preset.tip || "round",
      tipId: preset.tipId || null,
      hardness: preset.hardness,
      size: preset.size,
      spacing: preset.spacing,
      opacity: preset.opacity,
      flow: preset.flow,
      angle: preset.angle,
      roundness: preset.roundness,
      scatter: preset.scatter,
      count: preset.count,
      jitter: Object.assign({ size: 0, opacity: 0, angle: 0, hue: 0, light: 0 }, preset.jitter),
      press: Object.assign({ size: 0, opacity: 0, flow: 0, gamma: 1 }, preset.press),
      tilt: preset.tilt,
      taper: Array.isArray(preset.taper) ? [preset.taper[0], preset.taper[1]] : [0, 0],
      smooth: preset.smooth,
      grain: preset.grain ? { id: preset.grain.id, scale: preset.grain.scale, depth: preset.grain.depth } : null,
      mix: preset.mix,
      erase: Boolean(preset.erase),
      blend: preset.blend || "normal",
      build: preset.build !== false,
      wetEdge: preset.wetEdge || 0,
    };
    if (preset.tipData && preset.tipData.a) {
      out.tipData = {
        w: preset.tipData.w,
        h: preset.tipData.h,
        a: bytesToBase64(preset.tipData.a),
      };
    } else {
      out.tipData = null;
    }
    return JSON.stringify(out);
  }

  function fromJSON(input) {
    const obj = typeof input === "string" ? JSON.parse(input) : input;
    if (!obj || typeof obj !== "object") {
      throw new Error("Invalid preset JSON");
    }
    let tipData = null;
    if (obj.tipData) {
      const w = obj.tipData.w;
      const h = obj.tipData.h;
      if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 || w * h > MAX_IMPORT_BYTES) {
        throw new Error("Invalid tipData dimensions in preset JSON");
      }
      const a = typeof obj.tipData.a === "string"
        ? base64ToBytes(obj.tipData.a)
        : normalizeBytes(obj.tipData.a);
      if (a.length !== w * h) {
        throw new Error("Tip mask length mismatch in preset JSON");
      }
      tipData = { w, h, a };
    }
    return makePreset(Object.assign({}, obj, { tipData }));
  }

  return {
    PRESETS,
    label,
    stroke,
    preview,
    read,
    fromTip,
    toJSON,
    fromJSON,
  };
})();

if (typeof module !== "undefined") module.exports = Brush;
