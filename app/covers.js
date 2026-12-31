"use strict";

const Covers = (() => {
  const GROUPS = {
    classic: ["素雅", "Classic"],
    subject: ["學科", "Subject"],
    geometric: ["幾何", "Geometric"],
    craft: ["手作", "Craft"],
  };

  const list = [
    { id: "linen-slip", name: ["布紋題簽", "Linen Title Slip"], group: "classic" },
    { id: "leather-frame", name: ["皮革壓框", "Leather Frame"], group: "classic" },
    { id: "cloth-band", name: ["布面書腰", "Cloth Belly Band"], group: "classic" },
    { id: "board-minimal", name: ["紙板素面", "Minimal Board"], group: "classic" },

    { id: "subj-math", name: ["數學幾何", "Mathematics"], group: "subject" },
    { id: "subj-physics", name: ["物理力學", "Physics"], group: "subject" },
    { id: "subj-code", name: ["程式邏輯", "Programming"], group: "subject" },
    { id: "subj-lang", name: ["語言文學", "Language"], group: "subject" },

    { id: "geo-arch", name: ["拱門建築", "Architectural Arch"], group: "geometric" },
    { id: "geo-grid", name: ["方格結構", "Modular Grid"], group: "geometric" },
    { id: "geo-wave", name: ["等高遠山", "Contour Hills"], group: "geometric" },
    { id: "geo-diamond", name: ["菱格編織", "Diamond Lattice"], group: "geometric" },

    { id: "craft-stitch", name: ["線裝手工", "Thread Bound"], group: "craft" },
    { id: "craft-kraft", name: ["牛皮紙板", "Kraft Board"], group: "craft" },
    { id: "craft-terrazzo", name: ["水磨石紋", "Terrazzo Flecks"], group: "craft" },
    { id: "craft-patch", name: ["拼布縫線", "Stitched Patch"], group: "craft" },
  ];

  // Deterministic PRNG (Mulberry32) so textures never flicker between draws.
  const makeRng = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const hashStr = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const parseHex = (hex) => {
    const clean = String(hex || "#4C5E70").trim().replace(/^#/, "");
    let r = 76, g = 94, b = 112;
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      r = parseInt(clean[0] + clean[0], 16);
      g = parseInt(clean[1] + clean[1], 16);
      b = parseInt(clean[2] + clean[2], 16);
    } else if (/^[0-9a-f]{6}$/i.test(clean)) {
      r = parseInt(clean.slice(0, 2), 16);
      g = parseInt(clean.slice(2, 4), 16);
      b = parseInt(clean.slice(4, 6), 16);
    }
    return [r, g, b];
  };

  const rgbStr = (r, g, b, a = 1) =>
    a >= 1
      ? `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`
      : `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a.toFixed(3)})`;

  const mixRgb = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  const relLum = ([r, g, b]) => {
    const f = (c) => {
      const n = c / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };

  // Derive cohesive tonal palette so any chosen cover color remains balanced and legible.
  const makePalette = (hex) => {
    const base = parseHex(hex);
    const lum = relLum(base);
    const light = lum > 0.42;
    const veryDark = lum < 0.07;
    const darker = mixRgb(base, [14, 18, 24], light ? 0.24 : veryDark ? 0.15 : 0.34);
    const deeper = mixRgb(base, [10, 14, 18], light ? 0.42 : 0.52);
    const lighter = mixRgb(base, [250, 248, 244], light ? 0.36 : 0.24);
    const tintSoft = mixRgb(base, [246, 242, 234], light ? 0.65 : 0.48);
    const motif = light
      ? rgbStr(deeper[0], deeper[1], deeper[2], 0.24)
      : rgbStr(255, 252, 245, 0.24);
    const motifStrong = light
      ? rgbStr(deeper[0], deeper[1], deeper[2], 0.44)
      : rgbStr(255, 252, 245, 0.42);
    const motifFill = light
      ? rgbStr(deeper[0], deeper[1], deeper[2], 0.11)
      : rgbStr(255, 252, 245, 0.11);
    const paper = light ? "#fbf8f1" : "#f7f3e8";
    const paperBorder = light ? rgbStr(deeper[0], deeper[1], deeper[2], 0.34) : "rgba(43,38,32,0.34)";
    const ink = "#262a30";
    const mutedInk = "#5b626c";
    return {
      base,
      lum,
      light,
      baseStr: rgbStr(...base),
      darkerStr: rgbStr(...darker),
      deeperStr: rgbStr(...deeper),
      lighterStr: rgbStr(...lighter),
      tintSoftStr: rgbStr(...tintSoft),
      motif,
      motifStrong,
      motifFill,
      paper,
      paperBorder,
      ink,
      mutedInk,
    };
  };

  const SERIF = '"Noto Serif TC","Songti TC","PMingLiU","Georgia",serif';
  const SANS = '"Noto Sans TC","PingFang TC","Microsoft JhengHei","Segoe UI",sans-serif';
  const MONO = '"JetBrains Mono","Consolas","Noto Sans TC",monospace';
  const CJK_RE = /[\u2e80-\u9fff\uac00-\ud7a3\u3040-\u30ff\uff00-\uffef]/;

  // Rounded rectangle with independent left (spine) and right (fore-edge) radii.
  const bookPath = (ctx, x, y, w, h, rL, rR) => {
    ctx.beginPath();
    ctx.moveTo(x + rL, y);
    ctx.lineTo(x + w - rR, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rR);
    ctx.lineTo(x + w, y + h - rR);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rR, y + h);
    ctx.lineTo(x + rL, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rL);
    ctx.lineTo(x, y + rL);
    ctx.quadraticCurveTo(x, y, x + rL, y);
    ctx.closePath();
  };

  const roundRectPath = (ctx, x, y, w, h, r) => {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  };

  const computeBookMetrics = (w, h) => {
    const padL = Math.max(4, w * 0.032);
    const padT = Math.max(4, h * 0.022);
    const thickR = Math.max(4, w * 0.026);
    const thickB = Math.max(4, h * 0.018);
    const padR = Math.max(6, w * 0.038);
    const padB = Math.max(8, h * 0.036);
    const bx = padL;
    const by = padT;
    const bw = Math.max(20, w - padL - padR - thickR);
    const bh = Math.max(20, h - padT - padB - thickB);
    const rL = Math.max(2, bw * 0.014);
    const rR = Math.max(5, bw * 0.044);
    const spineX = bx + bw * 0.1;
    return { bx, by, bw, bh, thickR, thickB, rL, rR, spineX };
  };

  const drawBookBase = (ctx, m, pal) => {
    const { bx, by, bw, bh, thickR, thickB, rL, rR } = m;

    ctx.save();
    ctx.shadowColor = "rgba(15, 20, 28, 0.24)";
    ctx.shadowBlur = Math.max(8, bw * 0.055);
    ctx.shadowOffsetX = bw * 0.018;
    ctx.shadowOffsetY = bh * 0.022;
    bookPath(ctx, bx + thickR * 0.4, by + thickB * 0.4, bw + thickR * 0.55, bh + thickB * 0.55, rL, rR);
    ctx.fillStyle = pal.deeperStr;
    ctx.fill();
    ctx.restore();

    bookPath(ctx, bx + thickR, by + thickB, bw, bh, rL, rR);
    ctx.fillStyle = pal.deeperStr;
    ctx.fill();

    const pbX = bx + thickR * 0.72;
    const pbY = by + thickB * 0.72;
    bookPath(ctx, pbX, pbY, bw - thickR * 0.15, bh - thickB * 0.15, rL, rR * 0.9);
    ctx.fillStyle = "#efe9dc";
    ctx.fill();
    ctx.strokeStyle = "rgba(60, 52, 42, 0.22)";
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    const linesR = Math.max(2, Math.min(4, Math.floor(thickR / 2.2)));
    for (let i = 1; i <= linesR; i++) {
      const lx = bx + bw + (thickR * 0.65 * i) / (linesR + 1);
      ctx.moveTo(lx, by + rR * 0.6);
      ctx.lineTo(lx, by + bh - rR * 0.4);
    }
    const linesB = Math.max(2, Math.min(4, Math.floor(thickB / 2.2)));
    for (let i = 1; i <= linesB; i++) {
      const ly = by + bh + (thickB * 0.65 * i) / (linesB + 1);
      ctx.moveTo(bx + rL * 2, ly);
      ctx.lineTo(bx + bw - rR * 0.4, ly);
    }
    ctx.strokeStyle = "rgba(110, 98, 82, 0.26)";
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.restore();

    bookPath(ctx, bx, by, bw, bh, rL, rR);
    ctx.fillStyle = pal.baseStr;
    ctx.fill();
  };

  const drawSpineAndEdges = (ctx, m, pal, opts = {}) => {
    const { bx, by, bw, bh, rL, rR } = m;
    ctx.save();
    bookPath(ctx, bx, by, bw, bh, rL, rR);
    ctx.clip();

    const spineW = bw * (opts.wideSpine ? 0.14 : 0.105);
    const spGrad = ctx.createLinearGradient(bx, 0, bx + spineW, 0);
    spGrad.addColorStop(0, "rgba(0,0,0,0.24)");
    spGrad.addColorStop(0.28, "rgba(255,255,255,0.14)");
    spGrad.addColorStop(0.68, "rgba(0,0,0,0.03)");
    spGrad.addColorStop(0.92, "rgba(0,0,0,0.15)");
    spGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spGrad;
    ctx.fillRect(bx, by, spineW, bh);

    if (!opts.noCrease) {
      const cx = bx + spineW * 0.96;
      ctx.lineWidth = Math.max(0.8, bw * 0.004);
      ctx.beginPath();
      ctx.moveTo(cx, by);
      ctx.lineTo(cx, by + bh);
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + ctx.lineWidth * 1.15, by);
      ctx.lineTo(cx + ctx.lineWidth * 1.15, by + bh);
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.stroke();
    }

    const sheen = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    sheen.addColorStop(0, "rgba(255,255,255,0.08)");
    sheen.addColorStop(0.45, "rgba(255,255,255,0)");
    sheen.addColorStop(1, "rgba(0,0,0,0.11)");
    ctx.fillStyle = sheen;
    ctx.fillRect(bx, by, bw, bh);

    ctx.restore();

    bookPath(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, rL, rR);
    ctx.strokeStyle = pal.light ? "rgba(30,26,22,0.24)" : "rgba(255,255,255,0.14)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
  };

  // Batched deterministic textures to keep single-cover draw well under 8 ms.
  const texLinen = (ctx, m, pal, seed) => {
    const { bx, by, bw, bh } = m;
    const rng = makeRng(seed);
    const step = Math.max(4, Math.round(bw / 68));
    ctx.save();
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    for (let y = by; y < by + bh; y += step) {
      ctx.moveTo(bx, y + (rng() - 0.5) * 0.6);
      ctx.lineTo(bx + bw, y + (rng() - 0.5) * 0.6);
    }
    ctx.strokeStyle = pal.light ? "rgba(0,0,0,0.045)" : "rgba(255,255,255,0.055)";
    ctx.stroke();

    ctx.beginPath();
    for (let x = bx; x < bx + bw; x += step) {
      ctx.moveTo(x + (rng() - 0.5) * 0.6, by);
      ctx.lineTo(x + (rng() - 0.5) * 0.6, by + bh);
    }
    ctx.strokeStyle = pal.light ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 75; i++) {
      const sx = bx + rng() * bw;
      const sy = by + rng() * bh;
      const len = 5 + rng() * 14;
      if (i % 2 === 0) {
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + len, sy);
      } else {
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + len);
      }
    }
    ctx.strokeStyle = pal.light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.075)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  };

  const texLeather = (ctx, m, pal, seed) => {
    const { bx, by, bw, bh } = m;
    const rng = makeRng(seed);
    const count = 240;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.07)";
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = bx + rng() * bw;
      const y = by + rng() * bh;
      const r = 0.7 + rng() * 1.4;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    for (let i = 0; i < count * 0.7; i++) {
      const x = bx + rng() * bw;
      const y = by + rng() * bh;
      const r = 0.6 + rng() * 1.1;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  };

  const texCardboard = (ctx, m, pal, seed) => {
    const { bx, by, bw, bh } = m;
    const rng = makeRng(seed);
    ctx.save();
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = bx + rng() * bw;
      const y = by + rng() * bh;
      const a = rng() * Math.PI * 2;
      const len = 2.5 + rng() * 7;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    }
    ctx.strokeStyle = pal.light ? "rgba(50,40,30,0.08)" : "rgba(255,248,236,0.07)";
    ctx.stroke();

    ctx.fillStyle = pal.light ? "rgba(45,35,24,0.09)" : "rgba(0,0,0,0.12)";
    for (let i = 0; i < 110; i++) {
      const x = bx + rng() * bw;
      const y = by + rng() * bh;
      const s = 0.8 + rng() * 1.3;
      ctx.fillRect(x, y, s, s * 0.8);
    }
    ctx.restore();
  };

  const texWashi = (ctx, m, pal, seed) => {
    const { bx, by, bw, bh } = m;
    const rng = makeRng(seed);
    ctx.save();
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let i = 0; i < 95; i++) {
      const x = bx + rng() * bw;
      const y = by + rng() * bh;
      const a = rng() * Math.PI * 2;
      const len = 7 + rng() * 16;
      const cx = x + Math.cos(a + 0.35) * len * 0.5;
      const cy = y + Math.sin(a + 0.35) * len * 0.5;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, x + Math.cos(a) * len, y + Math.sin(a) * len);
    }
    ctx.strokeStyle = pal.light ? "rgba(255,255,255,0.32)" : "rgba(255,250,240,0.13)";
    ctx.stroke();
    ctx.restore();
  };

  const wrapText = (ctx, text, maxW, maxLines) => {
    const tokens = text.match(/[A-Za-z0-9'’-]+|\s+|[\s\S]/g) || [];
    const lines = [];
    let cur = "";
    for (const tok of tokens) {
      if (tok === "\n") {
        lines.push(cur.trim());
        cur = "";
        continue;
      }
      const next = cur + tok;
      if (cur.trim() && ctx.measureText(next.trim()).width > maxW) {
        lines.push(cur.trim());
        cur = tok.trimStart();
      } else {
        cur = next;
      }
    }
    if (cur.trim()) lines.push(cur.trim());
    if (lines.length <= maxLines) return { lines, fits: true };
    const clipped = lines.slice(0, maxLines);
    let last = clipped[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last + "…").width > maxW) {
      last = last.slice(0, -1);
    }
    clipped[maxLines - 1] = last + "…";
    return { lines: clipped, fits: false };
  };

  const drawHorizontalTitle = (ctx, title, box, opts = {}) => {
    const text = String(title || "").trim();
    if (!text) return;
    const { x, y, w, h } = box;
    const align = opts.align || "center";
    const font = opts.font || SERIF;
    const weight = opts.weight || 600;
    const maxLines = opts.maxLines || 2;
    const padX = opts.padX ?? w * 0.08;
    const padY = opts.padY ?? h * 0.14;
    const availW = Math.max(12, w - padX * 2);
    const availH = Math.max(12, h - padY * 2);

    let fs = opts.maxSize || Math.min(availH * 0.52, availW * 0.16);
    const minFs = Math.max(8, fs * 0.48);
    let best = { lines: [text], fits: true };

    while (fs >= minFs) {
      ctx.font = `${weight} ${fs.toFixed(1)}px ${font}`;
      const res = wrapText(ctx, text, availW, maxLines);
      const lineH = fs * 1.32;
      const totalH = res.lines.length * lineH;
      const widest = Math.max(...res.lines.map((l) => ctx.measureText(l).width));
      if (res.fits && totalH <= availH + 1 && widest <= availW + 1) {
        best = res;
        break;
      }
      best = res;
      fs -= 0.8;
    }

    ctx.save();
    ctx.fillStyle = opts.color || "#262a30";
    ctx.font = `${weight} ${Math.max(minFs, fs).toFixed(1)}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    const lineH = Math.max(minFs, fs) * 1.32;
    const startY = y + h / 2 - ((best.lines.length - 1) * lineH) / 2;
    const tx = align === "left" ? x + padX : align === "right" ? x + w - padX : x + w / 2;
    for (let i = 0; i < best.lines.length; i++) {
      ctx.fillText(best.lines[i], tx, startY + i * lineH, availW);
    }
    ctx.restore();
  };

  const drawVerticalTitle = (ctx, title, box, opts = {}) => {
    const text = String(title || "").trim();
    if (!text) return;
    const { x, y, w, h } = box;
    const font = opts.font || SERIF;
    const weight = opts.weight || 600;
    const padX = w * 0.14;
    const padY = h * 0.065;
    const availW = Math.max(10, w - padX * 2);
    const availH = Math.max(20, h - padY * 2);
    const hasCJK = CJK_RE.test(text);

    ctx.save();
    ctx.fillStyle = opts.color || "#262a30";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (hasCJK) {
      const chars = [...text];
      const maxSingleCol = 10;
      let cols = 1;
      if (chars.length > maxSingleCol && availW >= 17) cols = 2;
      const maxPerCol = cols === 1 ? 10 : 11;
      const used = chars.slice(0, maxPerCol * cols);
      if (chars.length > used.length) used[used.length - 1] = "…";
      const perCol = Math.ceil(used.length / cols);

      const colW = availW / cols;
      const maxStepY = availH / Math.max(perCol, 1);
      const fs = clamp(
        Math.min(colW * 0.84, maxStepY * 0.88),
        7.5,
        Math.min(w * 0.56, 22)
      );
      const stepY = Math.min(fs * 1.12, maxStepY);
      ctx.font = `${weight} ${fs.toFixed(1)}px ${font}`;

      for (let c = 0; c < cols; c++) {
        const slice = used.slice(c * perCol, (c + 1) * perCol);
        // Right-to-left traditional column ordering
        const cx = cols === 1 ? x + w / 2 : x + padX + colW * (cols - 1 - c + 0.5);
        const totalH = slice.length * stepY;
        const startY = y + padY + Math.max(0, (availH - totalH) * 0.35) + stepY * 0.5;
        for (let i = 0; i < slice.length; i++) {
          const ch = slice[i];
          if (/[A-Za-z0-9—–\-…]/.test(ch)) {
            ctx.save();
            ctx.translate(cx, startY + i * stepY);
            ctx.rotate(Math.PI / 2);
            ctx.fillText(ch, 0, 0);
            ctx.restore();
          } else {
            ctx.fillText(ch, cx, startY + i * stepY);
          }
        }
      }
    } else {
      let fs = Math.min(availW * 0.62, 18);
      const minFs = 8.5;
      while (fs > minFs) {
        ctx.font = `${weight} ${fs.toFixed(1)}px ${font}`;
        if (ctx.measureText(text).width <= availH) break;
        fs -= 0.7;
      }
      ctx.font = `${weight} ${fs.toFixed(1)}px ${font}`;
      let out = text;
      if (ctx.measureText(out).width > availH) {
        while (out.length > 1 && ctx.measureText(out + "…").width > availH) {
          out = out.slice(0, -1);
        }
        out += "…";
      }
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(out, 0, 0, availH);
    }
    ctx.restore();
  };

  const drawLabelCard = (ctx, x, y, w, h, pal, opts = {}) => {
    const r = opts.radius ?? 2.5;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.16)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0.8;
    ctx.shadowOffsetY = 1.6;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = opts.bg || pal.paper;
    ctx.fill();
    ctx.restore();

    if (opts.border !== false) {
      roundRectPath(ctx, x, y, w, h, r);
      ctx.strokeStyle = opts.borderColor || pal.paperBorder;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
    if (opts.doubleFrame) {
      const ins = Math.max(2.5, Math.min(w, h) * 0.075);
      roundRectPath(ctx, x + ins, y + ins, w - ins * 2, h - ins * 2, Math.max(1, r - 1));
      ctx.strokeStyle = opts.borderColor || pal.paperBorder;
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }
  };

  const renderers = {
    "linen-slip"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const lw = bw * 0.215;
      const lh = bh * 0.56;
      const lx = bx + bw * 0.2;
      const ly = by + bh * 0.085;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 1.5 });
      drawVerticalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });
    },

    "leather-frame"(ctx, m, pal, title, seed) {
      texLeather(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const padL = bw * 0.16;
      const padR = bw * 0.075;
      const padY = bh * 0.065;
      const fx = bx + padL;
      const fy = by + padY;
      const fw = bw - padL - padR;
      const fh = bh - padY * 2;

      ctx.save();
      roundRectPath(ctx, fx, fy, fw, fh, 5);
      ctx.strokeStyle = "rgba(0,0,0,0.24)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      roundRectPath(ctx, fx + 1, fy + 1, fw - 2, fh - 2, 4.5);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      roundRectPath(ctx, fx + 6, fy + 6, fw - 12, fh - 12, 3);
      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 0.75;
      ctx.stroke();

      const cs = Math.min(fw, fh) * 0.045;
      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.1;
      const corners = [
        [fx + 10, fy + 10, 1, 1],
        [fx + fw - 10, fy + 10, -1, 1],
        [fx + 10, fy + fh - 10, 1, -1],
        [fx + fw - 10, fy + fh - 10, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * cs, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * cs);
        ctx.stroke();
      }
      ctx.restore();

      const lw = fw * 0.78;
      const lh = bh * 0.19;
      const lx = fx + (fw - lw) / 2;
      const ly = by + bh * 0.25;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 3 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });
    },

    "cloth-band"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const ly = by + bh * 0.62;
      const lh = bh * 0.215;

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(bx, ly + 2.5, bw, lh);
      ctx.fillStyle = pal.paper;
      ctx.fillRect(bx, ly, bw, lh);

      ctx.fillStyle = pal.baseStr;
      ctx.fillRect(bx, ly + 4, bw, 1.1);
      ctx.fillRect(bx, ly + lh - 5.1, bw, 1.1);

      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(bx, ly, bw * 0.1, lh);
      ctx.restore();

      drawHorizontalTitle(
        ctx,
        title,
        { x: bx + bw * 0.14, y: ly + 6, w: bw * 0.78, h: lh - 12 },
        { align: "left", color: pal.ink, font: SERIF }
      );
    },

    "board-minimal"(ctx, m, pal, title, seed) {
      texCardboard(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const lx = bx + bw * 0.18;
      const ly = by + bh * 0.12;
      const lw = bw * 0.68;
      const lh = bh * 0.175;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { radius: 2 });
      drawHorizontalTitle(
        ctx,
        title,
        { x: lx, y: ly, w: lw, h: lh },
        { align: "left", color: pal.ink, font: SANS, weight: 600 }
      );

      ctx.save();
      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(lx, by + bh * 0.87);
      ctx.lineTo(lx + lw * 0.35, by + bh * 0.87);
      ctx.stroke();
      ctx.restore();
    },

    "subj-math"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const ox = bx + bw * 0.54;
      const oy = by + bh * 0.64;
      const sc = bw * 0.34;

      ctx.save();
      ctx.strokeStyle = pal.motifFill;
      ctx.lineWidth = 0.7;
      const step = sc * 0.35;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) {
        ctx.moveTo(ox - sc * 1.05, oy + i * step);
        ctx.lineTo(ox + sc * 1.05, oy + i * step);
        ctx.moveTo(ox + i * step, oy - sc * 0.95);
        ctx.lineTo(ox + i * step, oy + sc * 0.95);
      }
      ctx.stroke();

      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(ox - sc * 1.05, oy);
      ctx.lineTo(ox + sc * 1.05, oy);
      ctx.moveTo(ox, oy + sc * 0.95);
      ctx.lineTo(ox, oy - sc * 0.95);
      ctx.stroke();

      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(ox, oy, sc * 0.66, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let t = -1; t <= 1.01; t += 0.05) {
        const px = ox + t * sc * 0.98;
        const py = oy - Math.sin(t * Math.PI * 1.35) * sc * 0.56;
        if (t === -1) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const ang = -Math.PI / 5;
      const tx = ox + Math.cos(ang) * sc * 0.66;
      const ty = oy + Math.sin(ang) * sc * 0.66;
      ctx.fillStyle = pal.motifFill;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(tx, oy);
      ctx.lineTo(tx, ty);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ox, oy, sc * 0.2, ang, 0);
      ctx.stroke();
      ctx.restore();

      const lx = bx + bw * 0.17;
      const ly = by + bh * 0.1;
      const lw = bw * 0.72;
      const lh = bh * 0.18;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 2.5 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });
    },

    "subj-physics"(ctx, m, pal, title, seed) {
      texCardboard(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const cx = bx + bw * 0.55;
      const cy = by + bh * 0.63;
      const rx = bw * 0.34;
      const ry = bw * 0.135;

      ctx.save();
      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.15;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = pal.motifStrong;
      ctx.beginPath();
      ctx.arc(cx, cy, bw * 0.028, 0, Math.PI * 2);
      ctx.fill();

      const pts = [
        [cx + rx * 0.82, cy - ry * 0.5],
        [cx - rx * 0.58, cy + ry * 1.1],
        [cx - rx * 0.2, cy - ry * 1.75],
      ];
      for (const [px, py] of pts) {
        ctx.beginPath();
        ctx.arc(px, py, bw * 0.016, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 1;
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        const baseY = by + bh * (0.87 + k * 0.035);
        for (let x = bx + bw * 0.18; x <= bx + bw * 0.9; x += 4) {
          const u = (x - (bx + bw * 0.18)) / (bw * 0.72);
          const y = baseY + Math.sin(u * Math.PI * 4 + k * 1.2) * bh * 0.018;
          if (x === bx + bw * 0.18) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      const lx = bx + bw * 0.18;
      const ly = by + bh * 0.1;
      const lw = bw * 0.7;
      const lh = bh * 0.18;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 2.5 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SANS });
    },

    "subj-code"(ctx, m, pal, title, seed) {
      texCardboard(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;

      ctx.save();
      ctx.fillStyle = pal.motifFill;
      const dx = bw * 0.065;
      for (let x = bx + bw * 0.18; x < bx + bw * 0.92; x += dx) {
        for (let y = by + bh * 0.36; y < by + bh * 0.92; y += dx) {
          ctx.fillRect(x, y, 1.4, 1.4);
        }
      }

      const nx = bx + bw * 0.54;
      const ny = by + bh * 0.48;
      const dx1 = bw * 0.18;
      const dy1 = bh * 0.12;
      const nodes = [
        [nx, ny],
        [nx - dx1, ny + dy1],
        [nx + dx1, ny + dy1],
        [nx - dx1 * 1.4, ny + dy1 * 2.05],
        [nx - dx1 * 0.5, ny + dy1 * 2.05],
        [nx + dx1 * 0.55, ny + dy1 * 2.05],
        [nx + dx1 * 1.4, ny + dy1 * 2.05],
      ];
      const edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]];

      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [a, b] of edges) {
        ctx.moveTo(nodes[a][0], nodes[a][1]);
        ctx.lineTo(nodes[b][0], nodes[b][1]);
      }
      ctx.stroke();

      const nr = bw * 0.028;
      for (let i = 0; i < nodes.length; i++) {
        ctx.beginPath();
        ctx.arc(nodes[i][0], nodes[i][1], nr, 0, Math.PI * 2);
        ctx.fillStyle = pal.baseStr;
        ctx.fill();
        ctx.strokeStyle = pal.motifStrong;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      const cy = by + bh * 0.855;
      const s = bw * 0.048;
      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(nx - s * 1.4, cy - s * 0.65);
      ctx.lineTo(nx - s * 2.1, cy);
      ctx.lineTo(nx - s * 1.4, cy + s * 0.65);
      ctx.moveTo(nx + s * 0.35, cy - s * 0.8);
      ctx.lineTo(nx - s * 0.35, cy + s * 0.8);
      ctx.moveTo(nx + s * 1.4, cy - s * 0.65);
      ctx.lineTo(nx + s * 2.1, cy);
      ctx.lineTo(nx + s * 1.4, cy + s * 0.65);
      ctx.stroke();
      ctx.restore();

      const lx = bx + bw * 0.17;
      const ly = by + bh * 0.1;
      const lw = bw * 0.73;
      const lh = bh * 0.18;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { radius: 2 });
      ctx.fillStyle = pal.baseStr;
      ctx.fillRect(lx, ly, 4, lh);
      drawHorizontalTitle(
        ctx,
        title,
        { x: lx + 4, y: ly, w: lw - 4, h: lh },
        { align: "left", color: pal.ink, font: MONO, weight: 600 }
      );
    },

    "subj-lang"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const cx = bx + bw * 0.55;
      const cy = by + bh * 0.66;
      const ow = bw * 0.56;
      const oh = bh * 0.2;

      ctx.save();
      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - oh * 0.42);
      ctx.quadraticCurveTo(cx - ow * 0.25, cy - oh * 0.58, cx - ow * 0.5, cy - oh * 0.42);
      ctx.lineTo(cx - ow * 0.5, cy + oh * 0.45);
      ctx.quadraticCurveTo(cx - ow * 0.25, cy + oh * 0.32, cx, cy + oh * 0.48);
      ctx.quadraticCurveTo(cx + ow * 0.25, cy + oh * 0.32, cx + ow * 0.5, cy + oh * 0.45);
      ctx.lineTo(cx + ow * 0.5, cy - oh * 0.42);
      ctx.quadraticCurveTo(cx + ow * 0.25, cy - oh * 0.58, cx, cy - oh * 0.42);
      ctx.lineTo(cx, cy + oh * 0.48);
      ctx.stroke();

      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 4; i++) {
        const ly = cy - oh * 0.22 + i * (oh * 0.16);
        ctx.beginPath();
        ctx.moveTo(cx - ow * 0.41, ly);
        ctx.lineTo(cx - ow * 0.09, ly);
        ctx.moveTo(cx + ow * 0.09, ly);
        ctx.lineTo(cx + ow * 0.41, ly);
        ctx.stroke();
      }

      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 1.4;
      const qy = cy - oh * 0.85;
      for (const side of [-1, 1]) {
        const qx = cx + side * ow * 0.32;
        ctx.beginPath();
        ctx.arc(qx, qy, bw * 0.016, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      const lx = bx + bw * 0.18;
      const ly = by + bh * 0.105;
      const lw = bw * 0.7;
      const lh = bh * 0.185;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 2.5 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });
    },

    "geo-arch"(ctx, m, pal, title, seed) {
      texCardboard(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;

      ctx.save();
      const ax = bx + bw * 0.24;
      const aw = bw * 0.6;
      const ay = by + bh * 0.14;
      const ah = bh * 0.48;
      const r = aw / 2;

      ctx.fillStyle = pal.motifFill;
      ctx.beginPath();
      ctx.moveTo(ax, ay + ah);
      ctx.lineTo(ax, ay + r);
      ctx.arc(ax + r, ay + r, r, Math.PI, 0, false);
      ctx.lineTo(ax + aw, ay + ah);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      const ins = bw * 0.065;
      const r2 = r - ins;
      ctx.beginPath();
      ctx.moveTo(ax + ins, ay + ah);
      ctx.lineTo(ax + ins, ay + r);
      ctx.arc(ax + r, ay + r, r2, Math.PI, 0, false);
      ctx.lineTo(ax + aw - ins, ay + ah);
      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ax + r, ay + r, r2 * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = pal.motifFill;
      ctx.fill();
      ctx.restore();

      const lx = bx + bw * 0.18;
      const ly = by + bh * 0.69;
      const lw = bw * 0.72;
      const lh = bh * 0.185;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { radius: 2.5 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SANS });
    },

    "geo-grid"(ctx, m, pal, title, seed) {
      texCardboard(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const gx = bx + bw * 0.15;
      const gw = bw * 0.85;

      ctx.save();
      ctx.fillStyle = pal.motifFill;
      ctx.fillRect(gx, by + bh * 0.42, gw * 0.46, bh * 0.28);
      ctx.fillRect(gx + gw * 0.46, by + bh * 0.7, gw * 0.54, bh * 0.3);

      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.46, by + bh * 0.7);
      ctx.arc(gx + gw * 0.46, by + bh * 0.7, gw * 0.42, -Math.PI / 2, 0);
      ctx.closePath();
      ctx.fillStyle = pal.motif;
      ctx.fill();

      ctx.strokeStyle = pal.motifStrong;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(gx, by + bh * 0.42);
      ctx.lineTo(bx + bw, by + bh * 0.42);
      ctx.moveTo(gx, by + bh * 0.7);
      ctx.lineTo(bx + bw, by + bh * 0.7);
      ctx.moveTo(gx + gw * 0.46, by);
      ctx.lineTo(gx + gw * 0.46, by + bh);
      ctx.stroke();
      ctx.restore();

      const lx = bx + bw * 0.18;
      const ly = by + bh * 0.1;
      const lw = bw * 0.71;
      const lh = bh * 0.21;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { radius: 1.5 });
      drawHorizontalTitle(
        ctx,
        title,
        { x: lx, y: ly, w: lw, h: lh },
        { align: "left", color: pal.ink, font: SANS, weight: 700 }
      );
    },

    "geo-wave"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;

      ctx.save();
      for (let layer = 0; layer < 4; layer++) {
        ctx.beginPath();
        const baseY = by + bh * (0.56 + layer * 0.1);
        const amp = bh * (0.095 - layer * 0.015);
        ctx.moveTo(bx, by + bh);
        for (let x = bx; x <= bx + bw + 4; x += 4) {
          const u = (x - bx) / bw;
          const y =
            baseY -
            Math.sin(u * Math.PI * (1.7 + layer * 0.45) + layer * 1.4) * amp -
            Math.cos(u * Math.PI * 0.9 + layer) * amp * 0.35;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(bx + bw, by + bh);
        ctx.closePath();
        ctx.fillStyle = pal.light
          ? `rgba(20, 26, 34, ${(0.06 + layer * 0.035).toFixed(3)})`
          : `rgba(255, 252, 245, ${(0.07 + layer * 0.04).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = pal.motif;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();

      const lx = bx + bw * 0.2;
      const ly = by + bh * 0.12;
      const lw = bw * 0.66;
      const lh = bh * 0.18;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 2.5 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });
    },

    "geo-diamond"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const cell = Math.max(18, bw * 0.11);

      ctx.save();
      ctx.strokeStyle = pal.motif;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let x = bx - bh; x < bx + bw + bh; x += cell) {
        ctx.moveTo(x, by);
        ctx.lineTo(x + bh * 0.72, by + bh);
        ctx.moveTo(x + bh * 0.72, by);
        ctx.lineTo(x, by + bh);
      }
      ctx.stroke();

      ctx.fillStyle = pal.motifFill;
      const cols = Math.ceil(bw / cell) + 1;
      const rows = Math.ceil(bh / cell) + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((r + c) % 2 !== 0) continue;
          const cx = bx + c * cell;
          const cy = by + r * cell;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 3);
          ctx.lineTo(cx + 3, cy);
          ctx.lineTo(cx, cy + 3);
          ctx.lineTo(cx - 3, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      const lx = bx + bw * 0.2;
      const ly = by + bh * 0.36;
      const lw = bw * 0.68;
      const lh = bh * 0.21;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 6 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });
    },

    "craft-stitch"(ctx, m, pal, title, seed) {
      texWashi(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;

      const lw = bw * 0.215;
      const lh = bh * 0.56;
      const lx = bx + bw * 0.24;
      const ly = by + bh * 0.09;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 1 });
      drawVerticalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SERIF });

      const sx = bx + bw * 0.085;
      const topY = by + bh * 0.12;
      const botY = by + bh * 0.88;
      const holes = [0, 1 / 3, 2 / 3, 1].map((t) => topY + (botY - topY) * t);

      ctx.save();
      ctx.strokeStyle = pal.light ? "rgba(42,36,30,0.78)" : "rgba(247,242,232,0.85)";
      ctx.lineWidth = Math.max(1.3, bw * 0.008);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, by);
      ctx.lineTo(sx, by + bh);
      for (const hy of holes) {
        ctx.moveTo(bx, hy);
        ctx.lineTo(sx, hy);
      }
      ctx.stroke();

      ctx.fillStyle = "rgba(0,0,0,0.38)";
      for (const hy of holes) {
        ctx.beginPath();
        ctx.arc(sx, hy, Math.max(1.6, bw * 0.009), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    "craft-kraft"(ctx, m, pal, title, seed) {
      texCardboard(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;

      const tapeW = bw * 0.165;
      ctx.save();
      ctx.fillStyle = pal.deeperStr;
      ctx.fillRect(bx, by, tapeW, bh);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let y = by; y < by + bh; y += 4) {
        ctx.moveTo(bx, y);
        ctx.lineTo(bx + tapeW, y);
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(bx + tapeW, by, 1.2, bh);

      const cs = bw * 0.1;
      ctx.fillStyle = pal.deeperStr;
      ctx.beginPath();
      ctx.moveTo(bx + bw - cs, by);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + cs);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(bx + bw - cs, by + bh);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx + bw, by + bh - cs);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const lx = bx + bw * 0.23;
      const ly = by + bh * 0.22;
      const lw = bw * 0.66;
      const lh = bh * 0.22;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { doubleFrame: true, radius: 2 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SANS });
    },

    "craft-terrazzo"(ctx, m, pal, title, seed) {
      texWashi(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const rng = makeRng(seed ^ 0x9e3779b9);

      const chipColors = [
        pal.lighterStr,
        pal.darkerStr,
        pal.paper,
        pal.light ? "rgba(60,55,48,0.28)" : "rgba(255,250,240,0.34)",
        pal.tintSoftStr,
      ];

      ctx.save();
      for (let i = 0; i < 68; i++) {
        const cx = bx + bw * 0.12 + rng() * bw * 0.84;
        const cy = by + bh * 0.04 + rng() * bh * 0.92;
        const r = bw * (0.012 + rng() * 0.024);
        const sides = 3 + Math.floor(rng() * 3);
        const rot = rng() * Math.PI * 2;
        ctx.fillStyle = chipColors[i % chipColors.length];
        ctx.globalAlpha = 0.42 + rng() * 0.38;
        ctx.beginPath();
        for (let s = 0; s < sides; s++) {
          const a = rot + (s * Math.PI * 2) / sides + (rng() - 0.5) * 0.4;
          const rr = r * (0.65 + rng() * 0.45);
          const px = cx + Math.cos(a) * rr;
          const py = cy + Math.sin(a) * rr;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const lx = bx + bw * 0.18;
      const ly = by + bh * 0.39;
      const lw = bw * 0.7;
      const lh = bh * 0.19;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { radius: 3 });
      drawHorizontalTitle(ctx, title, { x: lx, y: ly, w: lw, h: lh }, { color: pal.ink, font: SANS });
    },

    "craft-patch"(ctx, m, pal, title, seed) {
      texLinen(ctx, m, pal, seed);
      const { bx, by, bw, bh } = m;
      const splitY = by + bh * 0.62;

      ctx.save();
      ctx.fillStyle = pal.darkerStr;
      ctx.fillRect(bx, splitY, bw, by + bh - splitY);
      texLinen(ctx, { bx, by: splitY, bw, bh: by + bh - splitY }, pal, seed + 7);

      ctx.strokeStyle = pal.light ? "rgba(255,255,255,0.72)" : "rgba(246,240,228,0.65)";
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.1, splitY + 3.5);
      ctx.lineTo(bx + bw, splitY + 3.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const lx = bx + bw * 0.2;
      const ly = by + bh * 0.18;
      const lw = bw * 0.66;
      const lh = bh * 0.22;
      drawLabelCard(ctx, lx, ly, lw, lh, pal, { border: false, radius: 4 });

      ctx.save();
      roundRectPath(ctx, lx + 4, ly + 4, lw - 8, lh - 8, 2.5);
      ctx.strokeStyle = pal.paperBorder;
      ctx.lineWidth = 0.9;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      drawHorizontalTitle(ctx, title, { x: lx + 4, y: ly + 4, w: lw - 8, h: lh - 8 }, { color: pal.ink, font: SERIF });
    },
  };

  const draw = (ctx, id, opts = {}) => {
    const w = Math.max(40, Number(opts.w) || 340);
    const h = Math.max(40, Number(opts.h) || 450);
    const color = opts.color || "#4C5E70";
    const title = opts.title ?? "";
    const fn = renderers[id] || renderers["linen-slip"];
    const pal = makePalette(color);
    const m = computeBookMetrics(w, h);
    const seed = hashStr(`${id}|${color}`);

    ctx.save();
    drawBookBase(ctx, m, pal);

    ctx.save();
    bookPath(ctx, m.bx, m.by, m.bw, m.bh, m.rL, m.rR);
    ctx.clip();
    fn(ctx, m, pal, title, seed);
    ctx.restore();

    drawSpineAndEdges(ctx, m, pal, {
      noCrease: id === "craft-stitch",
      wideSpine: id === "craft-kraft",
    });
    ctx.restore();
  };

  return { list, groups: GROUPS, draw };
})();

if (typeof module !== "undefined") module.exports = Covers;
