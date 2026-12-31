"use strict";

const Stickers = (() => {
  const GROUPS = {
    highlight: ["重點", "Highlight"],
    lookup: ["待查", "Lookup"],
    formula: ["公式", "Formula"],
    arrow: ["箭頭", "Arrows"],
    bracket: ["括號框", "Brackets & Frames"],
    check: ["對錯", "Marks"],
    progress: ["進度", "Progress"],
    weekday: ["星期", "Weekdays"],
    weather: ["天氣", "Weather"],
    tag: ["標籤", "Tags"],
    note: ["便條", "Sticky Notes"],
    tape: ["膠帶", "Washi Tape"],
  };

  const list = [
    { id: "hl-star", name: ["重點星號", "Key Star"], group: "highlight", w: 64, h: 64 },
    { id: "hl-exclaim", name: ["重要驚嘆", "Important"], group: "highlight", w: 64, h: 64 },
    { id: "hl-flag", name: ["重點旗標", "Key Flag"], group: "highlight", w: 64, h: 64 },
    { id: "hl-bulb", name: ["靈感提示", "Key Idea"], group: "highlight", w: 64, h: 64 },
    { id: "hl-bookmark", name: ["書籤標記", "Bookmark"], group: "highlight", w: 56, h: 68 },

    { id: "lk-question", name: ["疑問標記", "Question"], group: "lookup", w: 64, h: 64 },
    { id: "lk-search", name: ["放大鏡待查", "Search"], group: "lookup", w: 64, h: 64 },
    { id: "lk-book", name: ["查閱參考", "Reference"], group: "lookup", w: 68, h: 60 },
    { id: "lk-pin", name: ["釘選待查", "Pin"], group: "lookup", w: 64, h: 64 },
    { id: "lk-link", name: ["關聯參照", "Cross-Ref"], group: "lookup", w: 68, h: 60 },

    { id: "fm-sigma", name: ["加總符號", "Summation"], group: "formula", w: 64, h: 64 },
    { id: "fm-integral", name: ["積分符號", "Integral"], group: "formula", w: 56, h: 68 },
    { id: "fm-pi", name: ["圓周率", "Pi"], group: "formula", w: 64, h: 64 },
    { id: "fm-root", name: ["根號框", "Square Root"], group: "formula", w: 84, h: 56 },
    { id: "fm-box", name: ["公式外框", "Formula Box"], group: "formula", w: 120, h: 60 },

    { id: "ar-right", name: ["直線箭頭", "Straight Arrow"], group: "arrow", w: 96, h: 48 },
    { id: "ar-curve", name: ["弧形箭頭", "Curved Arrow"], group: "arrow", w: 92, h: 60 },
    { id: "ar-double", name: ["雙向箭頭", "Double Arrow"], group: "arrow", w: 100, h: 48 },
    { id: "ar-elbow", name: ["折線箭頭", "Elbow Arrow"], group: "arrow", w: 88, h: 64 },
    { id: "ar-cycle", name: ["循環箭頭", "Cycle Arrows"], group: "arrow", w: 68, h: 68 },

    { id: "br-brace-l", name: ["左大括號", "Left Brace"], group: "bracket", w: 40, h: 96 },
    { id: "br-brace-r", name: ["右大括號", "Right Brace"], group: "bracket", w: 40, h: 96 },
    { id: "br-square", name: ["方括號框", "Square Frame"], group: "bracket", w: 112, h: 64 },
    { id: "br-callout", name: ["對話提示框", "Callout Box"], group: "bracket", w: 112, h: 72 },
    { id: "br-dashed", name: ["虛線重點框", "Dashed Frame"], group: "bracket", w: 112, h: 64 },

    { id: "ck-pass", name: ["正確打勾", "Checkmark"], group: "check", w: 64, h: 64 },
    { id: "ck-fail", name: ["錯誤叉號", "Cross Mark"], group: "check", w: 64, h: 64 },
    { id: "ck-circle", name: ["圈選標記", "Circle Mark"], group: "check", w: 64, h: 64 },
    { id: "ck-triangle", name: ["部分正確", "Partial Mark"], group: "check", w: 64, h: 64 },

    { id: "pr-25", name: ["進度 25%", "Progress 25%"], group: "progress", w: 112, h: 40 },
    { id: "pr-50", name: ["進度 50%", "Progress 50%"], group: "progress", w: 112, h: 40 },
    { id: "pr-75", name: ["進度 75%", "Progress 75%"], group: "progress", w: 112, h: 40 },
    { id: "pr-100", name: ["進度 100%", "Progress 100%"], group: "progress", w: 112, h: 40 },

    { id: "wk-mon", name: ["星期一", "Monday"], group: "weekday", w: 80, h: 40 },
    { id: "wk-tue", name: ["星期二", "Tuesday"], group: "weekday", w: 80, h: 40 },
    { id: "wk-wed", name: ["星期三", "Wednesday"], group: "weekday", w: 80, h: 40 },
    { id: "wk-thu", name: ["星期四", "Thursday"], group: "weekday", w: 80, h: 40 },
    { id: "wk-fri", name: ["星期五", "Friday"], group: "weekday", w: 80, h: 40 },
    { id: "wk-sat", name: ["星期六", "Saturday"], group: "weekday", w: 80, h: 40 },
    { id: "wk-sun", name: ["星期日", "Sunday"], group: "weekday", w: 80, h: 40 },

    { id: "wt-sun", name: ["晴天", "Sunny"], group: "weather", w: 64, h: 64 },
    { id: "wt-partly", name: ["多雲時晴", "Partly Cloudy"], group: "weather", w: 72, h: 64 },
    { id: "wt-cloud", name: ["陰天", "Cloudy"], group: "weather", w: 72, h: 56 },
    { id: "wt-rain", name: ["雨天", "Rainy"], group: "weather", w: 72, h: 68 },
    { id: "wt-wind", name: ["微風", "Windy"], group: "weather", w: 72, h: 56 },

    { id: "tg-ribbon", name: ["緞帶標籤", "Ribbon Tag"], group: "tag", w: 120, h: 44 },
    { id: "tg-pill", name: ["膠囊標籤", "Pill Tag"], group: "tag", w: 108, h: 42 },
    { id: "tg-tab", name: ["索引頁籤", "Index Tab"], group: "tag", w: 104, h: 46 },
    { id: "tg-ticket", name: ["票券標籤", "Ticket Tag"], group: "tag", w: 116, h: 48 },
    { id: "tg-badge", name: ["圓形徽章", "Round Badge"], group: "tag", w: 68, h: 68 },

    { id: "nt-folded", name: ["折角便條", "Folded Note"], group: "note", w: 84, h: 84 },
    { id: "nt-lined", name: ["橫線便條", "Lined Note"], group: "note", w: 88, h: 84 },
    { id: "nt-grid", name: ["方格便條", "Grid Note"], group: "note", w: 88, h: 84 },
    { id: "nt-clipped", name: ["迴紋針便條", "Clipped Note"], group: "note", w: 88, h: 92 },
    { id: "nt-pinned", name: ["圖釘便條", "Pinned Note"], group: "note", w: 88, h: 92 },

    { id: "tp-plain", name: ["素色紙膠帶", "Plain Tape"], group: "tape", w: 132, h: 36 },
    { id: "tp-stripe", name: ["斜紋紙膠帶", "Striped Tape"], group: "tape", w: 132, h: 36 },
    { id: "tp-dots", name: ["點點紙膠帶", "Dotted Tape"], group: "tape", w: 132, h: 36 },
    { id: "tp-grid", name: ["格紋紙膠帶", "Grid Tape"], group: "tape", w: 132, h: 36 },
    { id: "tp-cross", name: ["交叉紙膠帶", "Crossed Tape"], group: "tape", w: 96, h: 96 },
  ];

  const byId = new Map(list.map((s) => [s.id, s]));
  const SANS = '"Noto Sans TC","PingFang TC","Microsoft JhengHei","Segoe UI",sans-serif';

  const parseHex = (hex) => {
    const clean = String(hex || "#4C5E70").trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16),
      ];
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ];
    }
    return [76, 94, 112];
  };

  const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  const drawArrowHead = (ctx, x, y, angle, size = 10) => {
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(angle - 0.48) * size, y - Math.sin(angle - 0.48) * size);
    ctx.lineTo(x, y);
    ctx.lineTo(x - Math.cos(angle + 0.48) * size, y - Math.sin(angle + 0.48) * size);
    ctx.stroke();
  };

  const drawCloudPath = (ctx, x, y, s) => {
    ctx.beginPath();
    ctx.moveTo(x + s * 0.22, y + s * 0.72);
    ctx.lineTo(x + s * 0.78, y + s * 0.72);
    ctx.arc(x + s * 0.76, y + s * 0.56, s * 0.16, Math.PI * 0.5, -Math.PI * 0.45, true);
    ctx.arc(x + s * 0.54, y + s * 0.4, s * 0.21, -Math.PI * 0.12, Math.PI * 1.08, true);
    ctx.arc(x + s * 0.26, y + s * 0.54, s * 0.18, -Math.PI * 0.55, Math.PI * 0.5, true);
    ctx.closePath();
  };

  const tapeStripPath = (ctx, x, y, w, h) => {
    const zig = 4.5;
    const steps = Math.max(4, Math.round(h / 7));
    const dy = h / steps;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    for (let i = 0; i < steps; i++) {
      ctx.lineTo(x + w - (i % 2 ? 0 : zig), y + (i + 0.5) * dy);
      ctx.lineTo(x + w, y + (i + 1) * dy);
    }
    ctx.lineTo(x, y + h);
    for (let i = steps; i > 0; i--) {
      ctx.lineTo(x + (i % 2 ? zig : 0), y + (i - 0.5) * dy);
      ctx.lineTo(x, y + (i - 1) * dy);
    }
    ctx.closePath();
  };

  const drawProgressBar = (ctx, w, h, rgb, pct) => {
    const x = 6;
    const y = 11;
    const bw = w - 12;
    const bh = h - 22;
    ctx.fillStyle = rgba(rgb, 0.14);
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, bh / 2);
    ctx.fill();
    ctx.stroke();

    const fw = Math.max(bh, (bw - 4) * pct);
    ctx.fillStyle = rgba(rgb, 0.78);
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, fw, bh - 4, (bh - 4) / 2);
    ctx.fill();

    ctx.strokeStyle = rgba(rgb, 0.35);
    ctx.lineWidth = 1.2;
    for (const t of [0.25, 0.5, 0.75]) {
      const tx = x + bw * t;
      ctx.beginPath();
      ctx.moveTo(tx, y + 1);
      ctx.lineTo(tx, y + bh - 1);
      ctx.stroke();
    }
  };

  const drawWeekdayPill = (ctx, w, h, rgb, code, weekend) => {
    ctx.fillStyle = rgba(rgb, weekend ? 0.24 : 0.13);
    ctx.beginPath();
    ctx.roundRect(4, 5, w - 8, h - 10, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(rgb, 0.95);
    ctx.font = `700 15px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(code, w / 2, h / 2 + 0.5);
  };

  const renderers = {
    "hl-star"(ctx, w, h, rgb) {
      const cx = w / 2, cy = h / 2, ro = 24, ri = 10.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? ro : ri;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.2);
      ctx.fill();
      ctx.stroke();
    },

    "hl-exclaim"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 23, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2, 18);
      ctx.lineTo(w / 2, 37);
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.fillStyle = rgba(rgb, 0.95);
      ctx.beginPath();
      ctx.arc(w / 2, 45, 2.3, 0, Math.PI * 2);
      ctx.fill();
    },

    "hl-flag"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(16, 12);
      ctx.lineTo(50, 12);
      ctx.lineTo(42, 24);
      ctx.lineTo(50, 36);
      ctx.lineTo(16, 36);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, 10);
      ctx.lineTo(16, 54);
      ctx.stroke();
    },

    "hl-bulb"(ctx, w, h, rgb) {
      const cx = w / 2;
      ctx.beginPath();
      ctx.arc(cx, 26, 14, Math.PI * 0.72, Math.PI * 2.28);
      ctx.lineTo(cx + 7, 42);
      ctx.lineTo(cx - 7, 42);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.18);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 6, 47);
      ctx.lineTo(cx + 6, 47);
      ctx.moveTo(cx - 4, 52);
      ctx.lineTo(cx + 4, 52);
      for (const a of [-2.4, -1.57, -0.74]) {
        ctx.moveTo(cx + Math.cos(a) * 18, 26 + Math.sin(a) * 18);
        ctx.lineTo(cx + Math.cos(a) * 23, 26 + Math.sin(a) * 23);
      }
      ctx.stroke();
    },

    "hl-bookmark"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(13, 10);
      ctx.lineTo(w - 13, 10);
      ctx.lineTo(w - 13, h - 10);
      ctx.lineTo(w / 2, h - 22);
      ctx.lineTo(13, h - 10);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(19, 19);
      ctx.lineTo(w - 19, 19);
      ctx.stroke();
    },

    "lk-question"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 23, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, 24, 7, Math.PI, Math.PI * 2.15);
      ctx.quadraticCurveTo(w / 2 + 6, 32, w / 2, 34);
      ctx.lineTo(w / 2, 38);
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.fillStyle = rgba(rgb, 0.95);
      ctx.beginPath();
      ctx.arc(w / 2, 45, 2.2, 0, Math.PI * 2);
      ctx.fill();
    },

    "lk-search"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(28, 28, 15, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(39, 39);
      ctx.lineTo(52, 52);
      ctx.lineWidth = 3.6;
      ctx.stroke();
    },

    "lk-book"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(w / 2, 16);
      ctx.quadraticCurveTo(w * 0.3, 10, 10, 16);
      ctx.lineTo(10, 48);
      ctx.quadraticCurveTo(w * 0.3, 42, w / 2, 48);
      ctx.quadraticCurveTo(w * 0.7, 42, w - 10, 48);
      ctx.lineTo(w - 10, 16);
      ctx.quadraticCurveTo(w * 0.7, 10, w / 2, 16);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2, 16);
      ctx.lineTo(w / 2, 48);
      ctx.stroke();
    },

    "lk-pin"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(22, 14);
      ctx.lineTo(42, 14);
      ctx.lineTo(39, 28);
      ctx.lineTo(46, 35);
      ctx.lineTo(18, 35);
      ctx.lineTo(25, 28);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(32, 35);
      ctx.lineTo(32, 54);
      ctx.stroke();
    },

    "lk-link"(ctx, w, h, rgb) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-22, -9, 24, 18, 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-2, -9, 24, 18, 9);
      ctx.stroke();
      ctx.restore();
    },

    "fm-sigma"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 8);
      ctx.fillStyle = rgba(rgb, 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(45, 20);
      ctx.lineTo(20, 20);
      ctx.lineTo(34, 32);
      ctx.lineTo(20, 44);
      ctx.lineTo(45, 44);
      ctx.lineWidth = 2.8;
      ctx.stroke();
    },

    "fm-integral"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(7, 6, w - 14, h - 12, 8);
      ctx.fillStyle = rgba(rgb, 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(36, 17);
      ctx.bezierCurveTo(28, 12, 26, 22, 28, 34);
      ctx.bezierCurveTo(30, 46, 28, 56, 20, 51);
      ctx.lineWidth = 2.8;
      ctx.stroke();
    },

    "fm-pi"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 8);
      ctx.fillStyle = rgba(rgb, 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, 24);
      ctx.lineTo(46, 24);
      ctx.moveTo(26, 24);
      ctx.lineTo(24, 44);
      ctx.moveTo(38, 24);
      ctx.lineTo(38, 41);
      ctx.quadraticCurveTo(38, 45, 43, 44);
      ctx.lineWidth = 2.8;
      ctx.stroke();
    },

    "fm-root"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(10, 32);
      ctx.lineTo(18, 32);
      ctx.lineTo(25, 46);
      ctx.lineTo(36, 14);
      ctx.lineTo(w - 10, 14);
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.4;
      ctx.strokeRect(40, 22, w - 52, 24);
      ctx.setLineDash([]);
    },

    "fm-box"(ctx, w, h, rgb) {
      ctx.fillStyle = rgba(rgb, 0.1);
      ctx.beginPath();
      ctx.roundRect(6, 8, w - 12, h - 16, 6);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(10, 12, w - 20, h - 24, 4);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = rgba(rgb, 0.85);
      ctx.fillRect(14, 4, 24, 14);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 10px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("fx", 26, 11);
    },

    "ar-right"(ctx, w, h, rgb) {
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(12, h / 2);
      ctx.lineTo(w - 14, h / 2);
      ctx.stroke();
      drawArrowHead(ctx, w - 12, h / 2, 0, 11);
    },

    "ar-curve"(ctx, w, h, rgb) {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(14, h - 14);
      ctx.quadraticCurveTo(w * 0.46, 8, w - 14, h * 0.42);
      ctx.stroke();
      drawArrowHead(ctx, w - 13, h * 0.42, 0.35, 10);
    },

    "ar-double"(ctx, w, h, rgb) {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(14, h / 2);
      ctx.lineTo(w - 14, h / 2);
      ctx.stroke();
      drawArrowHead(ctx, w - 12, h / 2, 0, 10);
      drawArrowHead(ctx, 12, h / 2, Math.PI, 10);
    },

    "ar-elbow"(ctx, w, h, rgb) {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(14, 14);
      ctx.lineTo(14, h - 18);
      ctx.lineTo(w - 14, h - 18);
      ctx.stroke();
      drawArrowHead(ctx, w - 12, h - 18, 0, 10);
    },

    "ar-cycle"(ctx, w, h, rgb) {
      const cx = w / 2, cy = h / 2, r = 20;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.78, Math.PI * 0.12);
      ctx.stroke();
      drawArrowHead(ctx, cx + Math.cos(Math.PI * 0.12) * r, cy + Math.sin(Math.PI * 0.12) * r, Math.PI * 0.62, 8);

      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.22, Math.PI * 1.12);
      ctx.stroke();
      drawArrowHead(ctx, cx + Math.cos(Math.PI * 1.12) * r, cy + Math.sin(Math.PI * 1.12) * r, Math.PI * 1.62, 8);
    },

    "br-brace-l"(ctx, w, h, rgb) {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(w - 10, 10);
      ctx.quadraticCurveTo(w * 0.42, 10, w * 0.42, h * 0.28);
      ctx.lineTo(w * 0.42, h * 0.42);
      ctx.quadraticCurveTo(w * 0.42, h * 0.5, 10, h * 0.5);
      ctx.quadraticCurveTo(w * 0.42, h * 0.5, w * 0.42, h * 0.58);
      ctx.lineTo(w * 0.42, h * 0.72);
      ctx.quadraticCurveTo(w * 0.42, h - 10, w - 10, h - 10);
      ctx.stroke();
    },

    "br-brace-r"(ctx, w, h, rgb) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      renderers["br-brace-l"](ctx, w, h, rgb);
      ctx.restore();
    },

    "br-square"(ctx, w, h, rgb) {
      ctx.fillStyle = rgba(rgb, 0.08);
      ctx.fillRect(10, 10, w - 20, h - 20);
      ctx.lineWidth = 2.6;
      const t = 14;
      ctx.beginPath();
      ctx.moveTo(10 + t, 10);
      ctx.lineTo(10, 10);
      ctx.lineTo(10, h - 10);
      ctx.lineTo(10 + t, h - 10);
      ctx.moveTo(w - 10 - t, 10);
      ctx.lineTo(w - 10, 10);
      ctx.lineTo(w - 10, h - 10);
      ctx.lineTo(w - 10 - t, h - 10);
      ctx.stroke();
    },

    "br-callout"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(16, 10);
      ctx.lineTo(w - 16, 10);
      ctx.quadraticCurveTo(w - 8, 10, w - 8, 18);
      ctx.lineTo(w - 8, h - 24);
      ctx.quadraticCurveTo(w - 8, h - 16, w - 16, h - 16);
      ctx.lineTo(36, h - 16);
      ctx.lineTo(20, h - 6);
      ctx.lineTo(24, h - 16);
      ctx.lineTo(16, h - 16);
      ctx.quadraticCurveTo(8, h - 16, 8, h - 24);
      ctx.lineTo(8, 18);
      ctx.quadraticCurveTo(8, 10, 16, 10);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.13);
      ctx.fill();
      ctx.stroke();
    },

    "br-dashed"(ctx, w, h, rgb) {
      ctx.fillStyle = rgba(rgb, 0.09);
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 8);
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    },

    "ck-pass"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 23, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20, 33);
      ctx.lineTo(29, 42);
      ctx.lineTo(45, 22);
      ctx.lineWidth = 3.2;
      ctx.stroke();
    },

    "ck-fail"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 23, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, 22);
      ctx.lineTo(42, 42);
      ctx.moveTo(42, 22);
      ctx.lineTo(22, 42);
      ctx.lineWidth = 3.2;
      ctx.stroke();
    },

    "ck-circle"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 22, 0, Math.PI * 2);
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 16, 0, Math.PI * 2);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = rgba(rgb, 0.45);
      ctx.stroke();
    },

    "ck-triangle"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(w / 2, 12);
      ctx.lineTo(w - 11, h - 13);
      ctx.lineTo(11, h - 13);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.stroke();
    },

    "pr-25"(ctx, w, h, rgb) { drawProgressBar(ctx, w, h, rgb, 0.25); },
    "pr-50"(ctx, w, h, rgb) { drawProgressBar(ctx, w, h, rgb, 0.5); },
    "pr-75"(ctx, w, h, rgb) { drawProgressBar(ctx, w, h, rgb, 0.75); },
    "pr-100"(ctx, w, h, rgb) { drawProgressBar(ctx, w, h, rgb, 1); },

    "wk-mon"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "MON", false); },
    "wk-tue"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "TUE", false); },
    "wk-wed"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "WED", false); },
    "wk-thu"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "THU", false); },
    "wk-fri"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "FRI", false); },
    "wk-sat"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "SAT", true); },
    "wk-sun"(ctx, w, h, rgb) { drawWeekdayPill(ctx, w, h, rgb, "SUN", true); },

    "wt-sun"(ctx, w, h, rgb) {
      const cx = w / 2, cy = h / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
        ctx.lineTo(cx + Math.cos(a) * 23, cy + Math.sin(a) * 23);
      }
      ctx.stroke();
    },

    "wt-partly"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.arc(46, 22, 9, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (const a of [-Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25, 0, Math.PI * 0.25]) {
        ctx.moveTo(46 + Math.cos(a) * 12, 22 + Math.sin(a) * 12);
        ctx.lineTo(46 + Math.cos(a) * 16, 22 + Math.sin(a) * 16);
      }
      ctx.stroke();
      drawCloudPath(ctx, 4, 14, 54);
      ctx.fillStyle = rgba(rgb, 0.18);
      ctx.fill();
      ctx.stroke();
    },

    "wt-cloud"(ctx, w, h, rgb) {
      drawCloudPath(ctx, 6, 4, 58);
      ctx.fillStyle = rgba(rgb, 0.18);
      ctx.fill();
      ctx.stroke();
    },

    "wt-rain"(ctx, w, h, rgb) {
      drawCloudPath(ctx, 6, 2, 56);
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (const rx of [22, 34, 46]) {
        ctx.moveTo(rx, 48);
        ctx.lineTo(rx - 4, 59);
      }
      ctx.stroke();
    },

    "wt-wind"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(10, 22);
      ctx.lineTo(44, 22);
      ctx.arc(44, 16, 6, Math.PI * 0.5, -Math.PI * 0.85, true);
      ctx.moveTo(14, 32);
      ctx.lineTo(54, 32);
      ctx.arc(54, 38, 6, -Math.PI * 0.5, Math.PI * 0.85, false);
      ctx.moveTo(10, 42);
      ctx.lineTo(36, 42);
      ctx.stroke();
    },

    "tg-ribbon"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(w - 8, 8);
      ctx.lineTo(w - 18, h / 2);
      ctx.lineTo(w - 8, h - 8);
      ctx.lineTo(8, h - 8);
      ctx.lineTo(18, h / 2);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.18);
      ctx.fill();
      ctx.stroke();
    },

    "tg-pill"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(6, 7, w - 12, h - 14, (h - 14) / 2);
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(20, h / 2, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.85);
      ctx.fill();
    },

    "tg-tab"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.moveTo(8, h - 8);
      ctx.lineTo(8, 14);
      ctx.quadraticCurveTo(8, 8, 15, 8);
      ctx.lineTo(w - 22, 8);
      ctx.lineTo(w - 8, h - 8);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.18);
      ctx.fill();
      ctx.stroke();
    },

    "tg-ticket"(ctx, w, h, rgb) {
      const r = 6;
      ctx.beginPath();
      ctx.moveTo(10, 8);
      ctx.lineTo(w - 10, 8);
      ctx.lineTo(w - 10, h / 2 - r);
      ctx.arc(w - 10, h / 2, r, -Math.PI / 2, Math.PI / 2, true);
      ctx.lineTo(w - 10, h - 8);
      ctx.lineTo(10, h - 8);
      ctx.lineTo(10, h / 2 + r);
      ctx.arc(10, h / 2, r, Math.PI / 2, -Math.PI / 2, true);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(28, 10);
      ctx.lineTo(28, h - 10);
      ctx.stroke();
      ctx.setLineDash([]);
    },

    "tg-badge"(ctx, w, h, rgb) {
      const cx = w / 2, cy = h / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 19, 0, Math.PI * 2);
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.setLineDash([]);
    },

    "nt-folded"(ctx, w, h, rgb) {
      const fold = 18;
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(w - 8, 8);
      ctx.lineTo(w - 8, h - 8 - fold);
      ctx.lineTo(w - 8 - fold, h - 8);
      ctx.lineTo(8, h - 8);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, 0.14);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w - 8 - fold, h - 8);
      ctx.lineTo(w - 8 - fold, h - 8 - fold);
      ctx.lineTo(w - 8, h - 8 - fold);
      ctx.fillStyle = rgba(rgb, 0.28);
      ctx.fill();
      ctx.stroke();
    },

    "nt-lined"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 4);
      ctx.fillStyle = rgba(rgb, 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(rgb, 0.24);
      ctx.fillRect(8, 8, w - 16, 13);
      ctx.strokeStyle = rgba(rgb, 0.45);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let y = 32; y <= h - 16; y += 11) {
        ctx.moveTo(15, y);
        ctx.lineTo(w - 15, y);
      }
      ctx.stroke();
    },

    "nt-grid"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 4);
      ctx.fillStyle = rgba(rgb, 0.11);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = rgba(rgb, 0.32);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let x = 20; x < w - 10; x += 12) {
        ctx.moveTo(x, 12);
        ctx.lineTo(x, h - 12);
      }
      for (let y = 20; y < h - 10; y += 12) {
        ctx.moveTo(12, y);
        ctx.lineTo(w - 12, y);
      }
      ctx.stroke();
    },

    "nt-clipped"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(8, 16, w - 16, h - 24, 4);
      ctx.fillStyle = rgba(rgb, 0.13);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, 26);
      ctx.lineTo(22, 10);
      ctx.arc(27, 10, 5, Math.PI, 0);
      ctx.lineTo(32, 30);
      ctx.arc(28, 30, 4, 0, Math.PI);
      ctx.lineTo(24, 14);
      ctx.lineWidth = 2;
      ctx.stroke();
    },

    "nt-pinned"(ctx, w, h, rgb) {
      ctx.beginPath();
      ctx.roundRect(8, 18, w - 16, h - 26, 4);
      ctx.fillStyle = rgba(rgb, 0.13);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, 16, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.45);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, 16, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(rgb, 0.95);
      ctx.fill();
    },

    "tp-plain"(ctx, w, h, rgb) {
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.fillStyle = rgba(rgb, 0.28);
      ctx.fill();
      ctx.strokeStyle = rgba(rgb, 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    },

    "tp-stripe"(ctx, w, h, rgb) {
      ctx.save();
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.fillStyle = rgba(rgb, 0.2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = rgba(rgb, 0.48);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let x = -20; x < w + 20; x += 12) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 18, h);
      }
      ctx.stroke();
      ctx.restore();
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.strokeStyle = rgba(rgb, 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    },

    "tp-dots"(ctx, w, h, rgb) {
      ctx.save();
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.fillStyle = rgba(rgb, 0.2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = rgba(rgb, 0.55);
      for (let x = 16; x < w - 10; x += 14) {
        ctx.beginPath();
        ctx.arc(x, h * 0.36, 2.2, 0, Math.PI * 2);
        ctx.arc(x + 7, h * 0.68, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.strokeStyle = rgba(rgb, 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    },

    "tp-grid"(ctx, w, h, rgb) {
      ctx.save();
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.fillStyle = rgba(rgb, 0.18);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = rgba(rgb, 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 14; x < w - 8; x += 10) {
        ctx.moveTo(x, 4);
        ctx.lineTo(x, h - 4);
      }
      for (let y = 11; y < h - 4; y += 9) {
        ctx.moveTo(4, y);
        ctx.lineTo(w - 4, y);
      }
      ctx.stroke();
      ctx.restore();
      tapeStripPath(ctx, 6, 5, w - 12, h - 10);
      ctx.strokeStyle = rgba(rgb, 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    },

    "tp-cross"(ctx, w, h, rgb) {
      for (const ang of [-Math.PI / 4, Math.PI / 4]) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(ang);
        tapeStripPath(ctx, -40, -10, 80, 20);
        ctx.fillStyle = rgba(rgb, 0.26);
        ctx.fill();
        ctx.strokeStyle = rgba(rgb, 0.55);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
    },
  };

  const draw = (ctx, id, opts = {}) => {
    const meta = byId.get(id) || list[0];
    const fn = renderers[meta.id] || renderers["hl-star"];
    const rgb = parseHex(opts.color || "#4C5E70");

    ctx.save();
    ctx.strokeStyle = rgba(rgb, 0.92);
    ctx.fillStyle = rgba(rgb, 0.18);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    fn(ctx, meta.w, meta.h, rgb);
    ctx.restore();
  };

  return { list, groups: GROUPS, draw };
})();

if (typeof module !== "undefined") module.exports = Stickers;
