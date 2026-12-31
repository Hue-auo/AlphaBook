// Colour of AlphaEdit: looks, light, colour, curves, eight hues, three zones. Everything that depends on the colour alone becomes one table.
"use strict";
const Grade = (() => {
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  function smoothstep(e0, e1, x) {
    const t = clamp01((x - e0) / Math.max(e1 - e0, 1e-6));
    return t * t * (3 - 2 * t);
  }
  function curve(points) {
    const lut = new Float32Array(256);
    const pts = points.slice().sort(function (a, b) { return a[0] - b[0]; });
    const n = pts.length;
    if (n === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 1 && pts[1][1] === 1) {
      for (let i = 0; i < 256; i++) lut[i] = i / 255;
      return lut;
    }
    const xs = pts.map(function (p) { return p[0]; });
    const ys = pts.map(function (p) { return p[1]; });
    const dx = [], m = [];
    for (let i = 0; i < n - 1; i++) {
      const d = Math.max(xs[i + 1] - xs[i], 1e-6);
      dx.push(d);
      m.push((ys[i + 1] - ys[i]) / d);
    }
    const tg = new Float64Array(n);
    tg[0] = m[0];
    tg[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
      tg[i] = (m[i - 1] * m[i] <= 0) ? 0 : 0.5 * (m[i - 1] + m[i]);
    }
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(m[i]) < 1e-9) { tg[i] = 0; tg[i + 1] = 0; }
      else {
        const a = tg[i] / m[i], b = tg[i + 1] / m[i], s = a * a + b * b;
        if (s > 9) {
          const tau = 3 / Math.sqrt(s);
          tg[i] = tau * a * m[i];
          tg[i + 1] = tau * b * m[i];
        }
      }
    }
    for (let k = 0; k < 256; k++) {
      const u = k / 255;
      if (u <= xs[0]) { lut[k] = clamp01(ys[0]); continue; }
      if (u >= xs[n - 1]) { lut[k] = clamp01(ys[n - 1]); continue; }
      let idx = 0;
      while (idx < n - 2 && xs[idx + 1] < u) idx++;
      const h = dx[idx];
      const s = (u - xs[idx]) / h;
      const s2 = s * s, s3 = s2 * s;
      const v = (2 * s3 - 3 * s2 + 1) * ys[idx] + (s3 - 2 * s2 + s) * h * tg[idx] +
                (-2 * s3 + 3 * s2) * ys[idx + 1] + (s3 - s2) * h * tg[idx + 1];
      lut[k] = clamp01(v);
    }
    return lut;
  }
  function rgbToHsl(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = 0.5 * (mx + mn);
    const d = mx - mn;
    if (d < 1e-6) return [0, 0, l];
    const s = clamp01(d / Math.max(1 - Math.abs(2 * l - 1), 1e-6));
    let h = 0;
    if (mx === r) h = (((g - b) / d) % 6 + 6) % 6 / 6;
    else if (mx === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    h = ((h % 1) + 1) % 1;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h * 6;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    const m = l - 0.5 * c;
    let r = 0, g = 0, b = 0;
    if (hp < 1) { r = c; g = x; }
    else if (hp < 2) { r = x; g = c; }
    else if (hp < 3) { g = c; b = x; }
    else if (hp < 4) { g = x; b = c; }
    else if (hp < 5) { r = x; b = c; }
    else { r = c; b = x; }
    return [clamp01(r + m), clamp01(g + m), clamp01(b + m)];
  }
  const HSL_CENTERS = [
    ["red", 0 / 360], ["orange", 30 / 360], ["yellow", 60 / 360], ["green", 120 / 360],
    ["aqua", 180 / 360], ["blue", 225 / 360], ["purple", 275 / 360], ["magenta", 320 / 360]
  ];
  function hashNoise(x, y) {
    let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (((n ^ (n >>> 16)) >>> 0) / 4294967295) * 2 - 1;
  }
  const at = (l, v) => { const u = v * 255, i = u | 0; return i >= 255 ? l[255] : l[i] + (l[i + 1] - l[i]) * (u - i); };
  const BANDS = HSL_CENTERS.map((x) => x[0]), none = () => ({ exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, temperature: 0, tint: 0, vibrance: 0, saturation: 0, clarity: 0, dehaze: 0, hsl: Object.fromEntries(BANDS.map((b) => [b, { h: 0, s: 0, l: 0 }])), color_grading: { shadows: { hue: 220, saturation: 0, luminance: 0 }, midtones: { hue: 30, saturation: 0, luminance: 0 }, highlights: { hue: 45, saturation: 0, luminance: 0 }, balance: 0 }, curves: { rgb: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }, vignette: { amount: 0, midpoint: 55, feather: 45 }, grain: { amount: 0, size: 20 } });
  const mix = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? mix(a[k] || {}, b[k]) : Array.isArray(b[k]) ? b[k].map((p) => (Array.isArray(p) ? [...p] : p)) : b[k]; return a; };
  const N = 33, table = (pr, strength) => {
    const temp = pr.temperature / 100, tint = pr.tint / 100;
    let wbR = 1, wbG = 1, wbB = 1;
    if (temp !== 0 || tint !== 0) {
      const gr = Math.max(0.05, 1 + 0.28 * temp + 0.12 * tint);
      const gg = Math.max(0.05, 1 - 0.18 * tint);
      const gb = Math.max(0.05, 1 - 0.28 * temp + 0.12 * tint);
      const norm = 1 / (0.2126 * gr + 0.7152 * gg + 0.0722 * gb);
      wbR = gr * norm; wbG = gg * norm; wbB = gb * norm;
    }
    const expMul = Math.pow(2, pr.exposure);
    const sh = pr.shadows / 100, hi = pr.highlights / 100, wh = pr.whites / 100, bl = pr.blacks / 100;
    const ct = pr.contrast / 100, dh = pr.dehaze / 100, cl = pr.clarity / 100;
    const kContrast = Math.max(0.2, 1 + 0.42 * ct + 0.18 * dh + 0.12 * cl);
    const lutRGB = curve(pr.curves.rgb), lutR = curve(pr.curves.r), lutG = curve(pr.curves.g), lutB = curve(pr.curves.b);
    const activeHsl = [];
    for (let i = 0; i < HSL_CENTERS.length; i++) {
      const band = pr.hsl[HSL_CENTERS[i][0]];
      if (band && (band.h !== 0 || band.s !== 0 || band.l !== 0)) {
        activeHsl.push([HSL_CENTERS[i][1], band.h / 100, band.s / 100, band.l / 100]);
      }
    }

    const satP = pr.saturation / 100, vibP = pr.vibrance / 100;
    const cg = pr.color_grading;
    const cgPivot = clamp01(0.5 - 0.2 * ((cg.balance || 0) / 100));
    const shTint = cg.shadows.saturation ? hslToRgb(cg.shadows.hue / 360, 1, 0.5) : null;
    const mdTint = cg.midtones.saturation ? hslToRgb(cg.midtones.hue / 360, 1, 0.5) : null;
    const hiTint = cg.highlights.saturation ? hslToRgb(cg.highlights.hue / 360, 1, 0.5) : null;

    const T3 = new Float32Array(N * N * N * 3); let o = 0;
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const sr = i / (N - 1), sg = j / (N - 1), sb = k / (N - 1);
    let r = sr * wbR * expMul, g = sg * wbG * expMul, b = sb * wbB * expMul;
    const mx = Math.max(r, g, b);
    if (mx > 0.85 && (expMul !== 1 || temp !== 0 || tint !== 0)) {
      const over = mx - 0.85;
      const comp = 0.85 + 0.15 * Math.tanh(over / 0.15);
      const sc = comp / mx;
      r *= sc; g *= sc; b *= sc;
    }
    r = clamp01(r); g = clamp01(g); b = clamp01(b);
    const l0 = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
    let l1 = l0;
    if (sh !== 0) l1 += sh * 0.14 * l0 * (1 - l0) * (1 - l0) * 2.5;
    if (hi !== 0) l1 += hi * 0.14 * l0 * l0 * (1 - l0) * 2.5;
    if (wh !== 0) l1 += wh * 0.08 * l0 * l0;
    if (bl !== 0) l1 += bl * 0.06 * (1 - l0) * (1 - l0);
    l1 = clamp01(l1);
    if (l0 > 1e-4 && l1 !== l0) {
      const ratio = l1 / l0;
      r *= ratio; g *= ratio; b *= ratio;
      const mx2 = Math.max(r, g, b);
      if (mx2 > 0.90) {
        const c2 = 0.90 + 0.10 * Math.tanh((mx2 - 0.90) / 0.10);
        const sc2 = c2 / mx2;
        r *= sc2; g *= sc2; b *= sc2;
      }
    } else {
      if (l1 !== l0) { r = l1; g = l1; b = l1; }
    }
    r = clamp01(r); g = clamp01(g); b = clamp01(b);
    if (ct !== 0 || dh !== 0 || cl !== 0) {
      r = clamp01((r - 0.5) * kContrast + 0.5 - 0.03 * dh * r * (1 - r) * 4);
      g = clamp01((g - 0.5) * kContrast + 0.5 - 0.03 * dh * g * (1 - g) * 4);
      b = clamp01((b - 0.5) * kContrast + 0.5 - 0.03 * dh * b * (1 - b) * 4);
    }
    r = at(lutR, at(lutRGB, r));
    g = at(lutG, at(lutRGB, g));
    b = at(lutB, at(lutRGB, b));
    if (activeHsl.length > 0) {
      const hsl = rgbToHsl(r, g, b);
      const sGate = smoothstep(0.05, 0.16, hsl[1]) * smoothstep(0.04, 0.14, hsl[2]);
      if (sGate > 0) {
        let dhA = 0, dsA = 0, dlA = 0;
        for (let i = 0; i < activeHsl.length; i++) {
          const band = activeHsl[i];
          let dist = Math.abs(hsl[0] - band[0]);
          if (dist > 0.5) dist = 1 - dist;
          const w = (1 - smoothstep(0.03, 0.11, dist)) * sGate;
          if (w > 0) {
            dhA += w * band[1] * (30 / 360);
            dsA += w * band[2] * 0.65;
            dlA += w * band[3] * 0.25;
          }
        }
        const rgb2 = hslToRgb(hsl[0] + dhA, clamp01(hsl[1] * (1 + dsA)), clamp01(hsl[2] + dlA));
        r = rgb2[0]; g = rgb2[1]; b = rgb2[2];
      }
    }
    if (satP !== 0 || vibP !== 0) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const mxc = Math.max(r, g, b), mnc = Math.min(r, g, b);
      const curSat = mxc > 1e-6 ? (mxc - mnc) / mxc : 0;
      const hslS = rgbToHsl(r, g, b);
      let dhSkin = Math.abs(hslS[0] - 0.068);
      if (dhSkin > 0.5) dhSkin = 1 - dhSkin;
      const skinW = (1 - smoothstep(0.055, 0.11, dhSkin)) *
                    smoothstep(0.08, 0.22, hslS[1]) * (1 - smoothstep(0.75, 0.95, hslS[1]));
      const vib = vibP * 0.6 * (1 - curSat) * (1 - 0.85 * skinW);
      const sm = Math.max(0, 1 + satP + vib);
      r = clamp01(lum + (r - lum) * sm);
      g = clamp01(lum + (g - lum) * sm);
      b = clamp01(lum + (b - lum) * sm);
    }
    if (shTint || mdTint || hiTint || cg.shadows.luminance || cg.midtones.luminance || cg.highlights.luminance) {
      const lum = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
      const wSh = 1 - smoothstep(0, cgPivot, lum);
      const wHi = smoothstep(cgPivot, 1, lum);
      const wMd = Math.max(0, 1 - wSh - wHi);
      if (shTint) {
        const st = (cg.shadows.saturation / 100) * 0.28 * wSh;
        r += (shTint[0] - 0.5) * st; g += (shTint[1] - 0.5) * st; b += (shTint[2] - 0.5) * st;
      }
      if (mdTint) {
        const st = (cg.midtones.saturation / 100) * 0.28 * wMd;
        r += (mdTint[0] - 0.5) * st; g += (mdTint[1] - 0.5) * st; b += (mdTint[2] - 0.5) * st;
      }
      if (hiTint) {
        const st = (cg.highlights.saturation / 100) * 0.28 * wHi;
        r += (hiTint[0] - 0.5) * st; g += (hiTint[1] - 0.5) * st; b += (hiTint[2] - 0.5) * st;
      }
      const dl = (cg.shadows.luminance * wSh + cg.midtones.luminance * wMd + cg.highlights.luminance * wHi) / 100 * 0.12;
      r = clamp01(r + dl); g = clamp01(g + dl); b = clamp01(b + dl);
    }

      T3[o++] = sr + (r - sr) * strength; T3[o++] = sg + (g - sg) * strength; T3[o++] = sb + (b - sb) * strength;
    }
    return T3;
  };
  // `step` > 1 is the quick look while a slider moves: one colour for each small square.
  const apply = (img, pr, strength = 1, step = 1, frame = null) => {
    const { width: W, height: H, data: s } = img, d = new Uint8ClampedArray(s.length), t = table(pr, strength), M = N - 1, f = frame || { x: 0, y: 0, w: W, h: H };
    const va = ((pr.vignette?.amount || 0) / 100) * strength, vm = (pr.vignette?.midpoint || 55) / 100, vf = Math.max(0.05, (pr.vignette?.feather || 45) / 100), ga = ((pr.grain?.amount || 0) / 100) * 0.12 * strength, gc = Math.max(1, Math.round((pr.grain?.size || 20) / 16));
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      const p = (y * W + x) * 4; let r = 0, g = 0, b = 0;
      if (s[p + 3]) {
        const R = (s[p] / 255) * M, G = (s[p + 1] / 255) * M, B = (s[p + 2] / 255) * M, i = Math.min(M - 1, R | 0), j = Math.min(M - 1, G | 0), k = Math.min(M - 1, B | 0), u = R - i, v = G - j, w = B - k, o = (k * N * N + j * N + i) * 3, X = 3, Y = N * 3, Z = N * N * 3;
        let a, c, e, l, m;
        if (u > v) { if (v > w) { a = 1 - u; c = u - v; e = v - w; l = X; m = X + Y; } else if (u > w) { a = 1 - u; c = u - w; e = w - v; l = X; m = X + Z; } else { a = 1 - w; c = w - u; e = u - v; l = Z; m = X + Z; } }
        else if (w > v) { a = 1 - w; c = w - v; e = v - u; l = Z; m = Y + Z; } else if (w > u) { a = 1 - v; c = v - w; e = w - u; l = Y; m = Y + Z; } else { a = 1 - v; c = v - u; e = u - w; l = Y; m = X + Y; }
        const z = 1 - a - c - e, q = X + Y + Z;
        r = t[o] * a + t[o + l] * c + t[o + m] * e + t[o + q] * z; g = t[o + 1] * a + t[o + l + 1] * c + t[o + m + 1] * e + t[o + q + 1] * z; b = t[o + 2] * a + t[o + l + 2] * c + t[o + m + 2] * e + t[o + q + 2] * z;
        if (va) { const dx = ((x + f.x) / f.w - 0.5) * 2, dy = ((y + f.y) / f.h - 0.5) * 2, n = Math.max(0, 1 - va * 0.65 * smoothstep(vm, vm + vf, Math.sqrt(dx * dx * 1.1 + dy * dy))); r *= n; g *= n; b *= n; }
        if (ga > 0) { const l0 = 0.2126 * r + 0.7152 * g + 0.0722 * b, n = hashNoise(((x + f.x) / gc) | 0, ((y + f.y) / gc) | 0) * ga * (0.25 + 3 * l0 * (1 - l0)); r += n; g += n; b += n; }
      }
      if (step === 1) { d[p] = r * 255 + 0.5; d[p + 1] = g * 255 + 0.5; d[p + 2] = b * 255 + 0.5; d[p + 3] = s[p + 3]; continue; }
      for (let q = y; q < Math.min(H, y + step); q++) for (let n = x; n < Math.min(W, x + step); n++) { const k = (q * W + n) * 4; d[k] = r * 255; d[k + 1] = g * 255; d[k + 2] = b * 255; d[k + 3] = s[k + 3]; }
    }
    return { width: W, height: H, data: d };
  };
  let w = null, id = 0, idle = 0; const wait = new Map();
  // In the background; the worker goes when it was not asked for half a minute.
  const run = (img, pr, strength, step, frame) => new Promise((ok, no) => {
    clearTimeout(idle); idle = setTimeout(rest, 30000);
    if (!w) { w = new Worker("grade.js"); w.onmessage = ({ data: m }) => { const q = wait.get(m.id); wait.delete(m.id); if (m.e) q?.no(new Error(m.e)); else q?.ok(m.r); }; w.onerror = () => { for (const q of wait.values()) q.no(new Error("grade")); wait.clear(); w = null; }; }
    wait.set(++id, { ok, no }); w.postMessage({ id, img, pr, strength, step, frame });
  });
  const rest = () => { if (wait.size) return; clearTimeout(idle); w?.terminate(); w = null; };
  return { none, mix, BANDS, apply, table, curve, run, rest };
})();
if (typeof document === "undefined" && typeof postMessage === "function" && typeof importScripts === "function") onmessage = ({ data: m }) => { try { const r = Grade.apply(m.img, m.pr, m.strength, m.step, m.frame); postMessage({ id: m.id, r }, [r.data.buffer]); } catch (e) { postMessage({ id: m.id, e: String(e) }); } };
if (typeof module === "object") module.exports = Grade;
