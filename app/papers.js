"use strict";

const Papers = (() => {
  const GROUPS = {
    study: ["學習筆記", "Study"],
    plan: ["計畫與清單", "Planning"],
    music: ["樂譜", "Music"],
    grid: ["數理格線", "Math & Grid"],
    creative: ["創作與帳務", "Design & Finance"],
  };

  const list = [
    { id: "cornell", name: ["康乃爾筆記", "Cornell Notes"], group: "study" },
    { id: "vocab", name: ["單字本", "Vocabulary"], group: "study" },
    { id: "mistakes", name: ["錯題本", "Error Log"], group: "study" },
    { id: "reading", name: ["閱讀筆記", "Reading Notes"], group: "study" },
    { id: "lab", name: ["實驗紀錄", "Lab Notebook"], group: "study" },

    { id: "meeting", name: ["會議紀錄", "Meeting Minutes"], group: "plan" },
    { id: "weekly", name: ["週計畫", "Weekly Planner"], group: "plan" },
    { id: "monthly", name: ["月計畫", "Monthly Calendar"], group: "plan" },
    { id: "daily", name: ["每日計畫", "Daily Schedule"], group: "plan" },
    { id: "countdown", name: ["考前倒數", "Exam Countdown"], group: "plan" },
    { id: "todo", name: ["待辦清單", "To-Do List"], group: "plan" },

    { id: "staff", name: ["五線譜", "Music Staff"], group: "music" },
    { id: "tab", name: ["六線譜", "Guitar Tab"], group: "music" },

    { id: "iso-dot", name: ["等角點陣", "Isometric Dots"], group: "grid" },
    { id: "iso-grid", name: ["等角網格", "Isometric Grid"], group: "grid" },
    { id: "log-grid", name: ["對數方格", "Logarithmic Grid"], group: "grid" },
    { id: "polar", name: ["極座標", "Polar Grid"], group: "grid" },

    { id: "flowchart", name: ["程式流程", "Program Flowchart"], group: "creative" },
    { id: "storyboard", name: ["故事板", "Storyboard"], group: "creative" },
    { id: "budget", name: ["收支紀錄", "Income & Expense"], group: "creative" },
  ];

  const SANS = '"Noto Sans TC","PingFang TC","Microsoft JhengHei","Segoe UI",sans-serif';

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const parseHex = (hex, fallback) => {
    const clean = String(hex || fallback).trim().replace(/^#/, "");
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
    return parseHex(fallback, "#fbf6e9");
  };

  const mix = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];

  const rgb = (c, a = 1) =>
    a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

  const relLum = ([r, g, b]) => {
    const f = (c) => {
      const n = c / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };

  // Blend line tones with paper tint so guides remain subtle and never overpower ink.
  const makeTone = (tint, darkFlag) => {
    const defaultTint = darkFlag ? "#24272c" : "#fbf6e9";
    const bg = parseHex(tint || defaultTint, defaultTint);
    const isDark = typeof darkFlag === "boolean" ? darkFlag : relLum(bg) < 0.34;
    const glacier = isDark ? [164, 179, 194] : [76, 94, 112];
    const inkTarget = isDark ? [210, 218, 226] : [48, 58, 70];

    return {
      isDark,
      bgStr: rgb(bg),
      rule: rgb(mix(bg, glacier, isDark ? 0.31 : 0.25)),
      soft: rgb(mix(bg, glacier, isDark ? 0.19 : 0.15)),
      major: rgb(mix(bg, glacier, isDark ? 0.48 : 0.43)),
      accent: rgb(mix(bg, glacier, isDark ? 0.64 : 0.6)),
      headerBg: rgb(mix(bg, glacier, isDark ? 0.15 : 0.095)),
      cardBg: rgb(mix(bg, glacier, isDark ? 0.1 : 0.055)),
      text: rgb(mix(bg, inkTarget, isDark ? 0.72 : 0.68)),
      muted: rgb(mix(bg, inkTarget, isDark ? 0.52 : 0.48)),
      dot: rgb(mix(bg, glacier, isDark ? 0.45 : 0.38)),
    };
  };

  const makeHelpers = (ctx, w, h, tone, lang) => {
    const minSide = Math.min(w, h);
    const m = clamp(minSide * 0.048, 20, 44);
    const fs = clamp(minSide * 0.0175, 10, 15);
    const rowStep = clamp(minSide * 0.036, 20, 32);
    const landscape = w > h * 1.05;
    const T = (zh, en) => (lang === "en" ? en : zh);

    const lines = (segs, color = tone.rule, lw = 0.8) => {
      if (!segs.length) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of segs) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
      ctx.restore();
    };

    const hRows = (x1, x2, yStart, yEnd, step = rowStep) => {
      const segs = [];
      for (let y = yStart; y <= yEnd + 0.5; y += step) {
        segs.push([x1, y, x2, y]);
      }
      return segs;
    };

    const label = (text, x, y, opts = {}) => {
      ctx.save();
      ctx.fillStyle = opts.color || tone.text;
      ctx.font = `${opts.weight || 600} ${(opts.size || fs).toFixed(1)}px ${SANS}`;
      ctx.textAlign = opts.align || "left";
      ctx.textBaseline = opts.baseline || "middle";
      ctx.fillText(text, x, y, opts.maxW);
      ctx.restore();
    };

    const rect = (x, y, rw, rh, opts = {}) => {
      ctx.save();
      if (opts.fill) {
        ctx.fillStyle = opts.fill;
        ctx.fillRect(x, y, rw, rh);
      }
      if (opts.stroke) {
        ctx.strokeStyle = opts.stroke;
        ctx.lineWidth = opts.lw || 0.9;
        ctx.strokeRect(x, y, rw, rh);
      }
      ctx.restore();
    };

    const headerBar = (titleZh, titleEn, metaZh, metaEn) => {
      const hh = Math.max(26, fs * 2.1);
      rect(m, m, w - m * 2, hh, { fill: tone.headerBg });
      lines([[m, m + hh, w - m, m + hh]], tone.accent, 1.2);
      label(T(titleZh, titleEn), m + 10, m + hh * 0.52, { size: fs * 1.15, weight: 700 });
      if (metaZh) {
        label(T(metaZh, metaEn), w - m - 10, m + hh * 0.52, {
          size: fs * 0.88,
          align: "right",
          color: tone.muted,
        });
      }
      return m + hh;
    };

    return { m, fs, rowStep, landscape, T, lines, hRows, label, rect, headerBar };
  };

  const renderers = {
    cornell(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, hRows, label, headerBar } = H;
      const topY = headerBar("康乃爾筆記", "Cornell Notes", "日期 / 主題  ____________", "Date / Topic  ____________");
      const sumH = Math.max(76, (h - topY - m) * (landscape ? 0.22 : 0.2));
      const splitY = h - m - sumH;
      const cueX = m + (w - m * 2) * (landscape ? 0.26 : 0.3);

      label(T("重點提示", "Cues"), m + 8, topY + fs * 1.1, { size: fs * 0.88, color: tone.muted });
      label(T("筆記內容", "Notes"), cueX + 10, topY + fs * 1.1, { size: fs * 0.88, color: tone.muted });
      label(T("總結摘要", "Summary"), m + 8, splitY + fs * 1.1, { size: fs * 0.88, color: tone.muted });

      const noteStart = topY + fs * 2.1;
      lines(hRows(cueX + 8, w - m, noteStart, splitY - 6, rowStep), tone.rule, 0.8);
      lines(hRows(m, cueX - 8, noteStart, splitY - 6, rowStep), tone.soft, 0.7);
      lines(hRows(m, w - m, splitY + fs * 2.1, h - m, rowStep), tone.rule, 0.8);
      lines(
        [
          [cueX, topY, cueX, splitY],
          [m, splitY, w - m, splitY],
        ],
        tone.accent,
        1.25
      );
    },

    vocab(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, label, rect, headerBar } = H;
      const topY = headerBar("單字本", "Vocabulary", "單元  __________", "Unit  __________");
      const cols = landscape ? 2 : 1;
      const gap = landscape ? 18 : 0;
      const blockW = (w - m * 2 - gap * (cols - 1)) / cols;
      const step = Math.max(24, rowStep * 1.05);
      const colHeadH = fs * 1.9;

      for (let c = 0; c < cols; c++) {
        const bx = m + c * (blockW + gap);
        const xWord = bx + blockW * 0.34;
        const xEx = bx + blockW * 0.66;
        rect(bx, topY + 6, blockW, colHeadH, { fill: tone.cardBg });
        label(T("單字", "Word"), bx + 8, topY + 6 + colHeadH / 2, { size: fs * 0.85, color: tone.muted });
        label(T("釋義", "Meaning"), xWord + 8, topY + 6 + colHeadH / 2, { size: fs * 0.85, color: tone.muted });
        label(T("例句 / 備註", "Example / Notes"), xEx + 8, topY + 6 + colHeadH / 2, { size: fs * 0.85, color: tone.muted });

        const y0 = topY + 6 + colHeadH;
        const segs = [];
        for (let y = y0; y <= h - m; y += step) {
          segs.push([bx, y, bx + blockW, y]);
        }
        lines(segs, tone.rule, 0.8);
        lines(
          [
            [xWord, topY + 6, xWord, h - m],
            [xEx, topY + 6, xEx, h - m],
            [bx, topY + 6, bx + blockW, topY + 6],
            [bx, y0, bx + blockW, y0],
          ],
          tone.major,
          1
        );
      }
    },

    mistakes(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("錯題本", "Error Log", "科目 / 章節  ____________", "Subject / Ch.  ____________");
      const availH = h - topY - m - 10;
      const blocks = landscape ? 1 : 2;
      const blockGap = 14;
      const blockH = (availH - blockGap * (blocks - 1)) / blocks;

      for (let i = 0; i < blocks; i++) {
        const by = topY + 10 + i * (blockH + blockGap);
        const bw = w - m * 2;
        const splitX = m + bw * 0.56;
        const subH = fs * 1.8;

        rect(m, by, bw, blockH, { stroke: tone.major, lw: 1.1 });
        rect(m, by, bw, subH, { fill: tone.cardBg });
        label(T(`題目 ${i + 1} 與原解`, `Problem ${i + 1} & Attempt`), m + 8, by + subH / 2, { size: fs * 0.86 });
        label(T("錯因與正解", "Cause & Solution"), splitX + 8, by + subH / 2, { size: fs * 0.86 });

        const midY = by + subH + (blockH - subH) * 0.42;
        lines(
          [
            [m, by + subH, m + bw, by + subH],
            [splitX, by, splitX, by + blockH],
            [splitX, midY, m + bw, midY],
          ],
          tone.major,
          0.95
        );
        label(T("正確解法 / 關鍵觀念", "Correct Solution / Key Concept"), splitX + 8, midY + fs * 0.9, {
          size: fs * 0.8,
          color: tone.muted,
        });

        const step = Math.max(20, rowStep * 0.88);
        lines(hRows(m + 8, splitX - 8, by + subH + step, by + blockH - 6, step), tone.soft, 0.7);
        lines(hRows(splitX + 8, m + bw - 8, by + subH + step, midY - 6, step), tone.rule, 0.75);
        lines(hRows(splitX + 8, m + bw - 8, midY + fs * 1.7 + step * 0.5, by + blockH - 6, step), tone.rule, 0.75);
      }
    },

    reading(ctx, w, h, tone, H) {
      const { m, fs, rowStep, T, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("閱讀筆記", "Reading Notes", "日期  ____ / ____", "Date  ____ / ____");
      const metaH = Math.max(54, fs * 4.2);
      const my = topY + 10;
      const bw = w - m * 2;
      rect(m, my, bw, metaH, { fill: tone.cardBg, stroke: tone.major, lw: 0.9 });

      const midX = m + bw * 0.58;
      const midY = my + metaH / 2;
      lines(
        [
          [m, midY, m + bw, midY],
          [midX, my, midX, my + metaH],
        ],
        tone.rule,
        0.8
      );
      label(T("書名 / 篇名", "Title"), m + 8, my + metaH * 0.25, { size: fs * 0.84, color: tone.muted });
      label(T("作者", "Author"), midX + 8, my + metaH * 0.25, { size: fs * 0.84, color: tone.muted });
      label(T("章節 / 頁碼", "Chapter / Pages"), m + 8, my + metaH * 0.75, { size: fs * 0.84, color: tone.muted });
      label(T("評分", "Rating"), midX + 8, my + metaH * 0.75, { size: fs * 0.84, color: tone.muted });

      ctx.save();
      ctx.strokeStyle = tone.major;
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(midX + fs * 4.4 + i * (fs * 1.35), my + metaH * 0.75, fs * 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      const bodyY = my + metaH + 14;
      const splitX = m + bw * 0.44;
      label(T("佳句摘錄", "Quotes & Excerpts"), m + 4, bodyY + fs * 0.6, { size: fs * 0.9 });
      label(T("心得與延伸思考", "Reflections & Insights"), splitX + 10, bodyY + fs * 0.6, { size: fs * 0.9 });
      lines(
        [
          [m, bodyY + fs * 1.4, w - m, bodyY + fs * 1.4],
          [splitX, bodyY, splitX, h - m],
        ],
        tone.accent,
        1.1
      );

      const startY = bodyY + fs * 1.4 + rowStep;
      lines(hRows(m, splitX - 10, startY, h - m, rowStep), tone.rule, 0.8);
      lines(hRows(splitX + 10, w - m, startY, h - m, rowStep), tone.rule, 0.8);
    },

    lab(ctx, w, h, tone, H) {
      const { m, fs, landscape, T, lines, label, rect, headerBar } = H;
      const topY = headerBar("實驗紀錄", "Lab Notebook", "編號 / 日期  ____________", "ID / Date  ____________");
      const metaH = Math.max(44, fs * 3.4);
      const my = topY + 8;
      const bw = w - m * 2;
      rect(m, my, bw, metaH, { fill: tone.cardBg, stroke: tone.major, lw: 0.9 });
      label(T("實驗目的與假設", "Objective & Hypothesis"), m + 8, my + fs * 0.95, { size: fs * 0.84, color: tone.muted });

      const gy = my + metaH + 10;
      const gh = h - m - gy;
      const gridStep = clamp(Math.min(w, h) * 0.022, 14, 22);

      const gx = m;
      const gw = landscape ? bw * 0.62 : bw;
      const gridH = landscape ? gh : gh * 0.66;
      const softSegs = [];
      const majSegs = [];
      for (let x = gx, i = 0; x <= gx + gw + 0.5; x += gridStep, i++) {
        (i % 5 === 0 ? majSegs : softSegs).push([x, gy, x, gy + gridH]);
      }
      for (let y = gy, i = 0; y <= gy + gridH + 0.5; y += gridStep, i++) {
        (i % 5 === 0 ? majSegs : softSegs).push([gx, y, gx + gw, y]);
      }
      lines(softSegs, tone.soft, 0.65);
      lines(majSegs, tone.rule, 0.95);
      rect(gx, gy, gw, gridH, { stroke: tone.major, lw: 1 });

      const cx = landscape ? gx + gw + 12 : m;
      const cy = landscape ? gy : gy + gridH + 12;
      const cw = landscape ? bw - gw - 12 : bw;
      const ch = landscape ? gh : gh - gridH - 12;
      rect(cx, cy, cw, ch, { stroke: tone.major, lw: 1 });
      rect(cx, cy, cw, fs * 1.8, { fill: tone.cardBg });
      label(T("數據觀察與結論", "Observations & Conclusion"), cx + 8, cy + fs * 0.9, { size: fs * 0.85 });
      lines([[cx, cy + fs * 1.8, cx + cw, cy + fs * 1.8]], tone.major, 0.9);
      const step = Math.max(20, fs * 1.9);
      lines(H.hRows(cx + 8, cx + cw - 8, cy + fs * 1.8 + step, cy + ch - 6, step), tone.rule, 0.75);
    },

    meeting(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("會議紀錄", "Meeting Minutes", "日期 / 地點  ____________", "Date / Venue  ____________");
      const metaH = Math.max(48, fs * 3.8);
      const my = topY + 8;
      const bw = w - m * 2;
      rect(m, my, bw, metaH, { fill: tone.cardBg, stroke: tone.major, lw: 0.9 });
      lines([[m, my + metaH / 2, m + bw, my + metaH / 2]], tone.rule, 0.8);
      label(T("主題", "Subject"), m + 8, my + metaH * 0.25, { size: fs * 0.85, color: tone.muted });
      label(T("與會人員", "Attendees"), m + 8, my + metaH * 0.75, { size: fs * 0.85, color: tone.muted });

      const by = my + metaH + 12;
      const bh = h - m - by;
      const actX = landscape ? m + bw * 0.62 : m;
      const actY = landscape ? by : by + bh * 0.68;
      const notesW = landscape ? bw * 0.6 - 8 : bw;
      const notesH = landscape ? bh : bh * 0.65;

      label(T("議程與討論要點", "Agenda & Discussion"), m + 4, by + fs * 0.7, { size: fs * 0.92 });
      lines([[m, by + fs * 1.5, m + notesW, by + fs * 1.5]], tone.accent, 1.1);
      lines(hRows(m, m + notesW, by + fs * 1.5 + rowStep, by + notesH, rowStep), tone.rule, 0.8);

      const aw = landscape ? bw * 0.38 : bw;
      const ah = landscape ? bh : h - m - actY;
      rect(actX, actY, aw, ah, { stroke: tone.major, lw: 1 });
      rect(actX, actY, aw, fs * 1.85, { fill: tone.headerBg });
      label(T("決議與待辦（負責人 / 期限）", "Action Items (Owner / Due)"), actX + 8, actY + fs * 0.95, {
        size: fs * 0.84,
      });
      const step = Math.max(24, rowStep);
      ctx.save();
      ctx.strokeStyle = tone.major;
      ctx.lineWidth = 1;
      for (let y = actY + fs * 1.85 + step * 0.55; y <= actY + ah - 10; y += step) {
        ctx.strokeRect(actX + 10, y - 6, 11, 11);
      }
      ctx.restore();
      lines(hRows(actX + 28, actX + aw - 10, actY + fs * 1.85 + step, actY + ah - 6, step), tone.rule, 0.75);
    },

    weekly(ctx, w, h, tone, H) {
      const { m, fs, landscape, T, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("週計畫", "Weekly Planner", "週次  ____ / ____", "Week of  ____ / ____");
      const cols = landscape ? 4 : 2;
      const rows = landscape ? 2 : 4;
      const gx = m;
      const gy = topY + 10;
      const gw = w - m * 2;
      const gh = h - m - gy;
      const cw = gw / cols;
      const ch = gh / rows;
      const names = [
        ["週一", "MON"],
        ["週二", "TUE"],
        ["週三", "WED"],
        ["週四", "THU"],
        ["週五", "FRI"],
        ["週六", "SAT"],
        ["週日", "SUN"],
        ["本週備註", "NOTES"],
      ];
      const step = clamp(ch / 7, 18, 28);

      for (let i = 0; i < 8; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const x = gx + c * cw;
        const y = gy + r * ch;
        const headH = fs * 1.75;
        rect(x, y, cw, headH, { fill: i === 7 ? tone.headerBg : tone.cardBg });
        label(T(names[i][0], names[i][1]), x + 8, y + headH / 2, { size: fs * 0.9 });
        lines(hRows(x + 8, x + cw - 8, y + headH + step, y + ch - 8, step), tone.soft, 0.75);
      }

      const gridSegs = [];
      for (let c = 0; c <= cols; c++) gridSegs.push([gx + c * cw, gy, gx + c * cw, gy + gh]);
      for (let r = 0; r <= rows; r++) gridSegs.push([gx, gy + r * ch, gx + gw, gy + r * ch]);
      lines(gridSegs, tone.major, 1);
    },

    monthly(ctx, w, h, tone, H) {
      const { m, fs, T, lines, label, rect, headerBar } = H;
      const topY = headerBar("月計畫", "Monthly Calendar", "年 / 月  ____ / ____", "Year / Month  ____ / ____");
      const gy = topY + 10;
      const gw = w - m * 2;
      const gh = h - m - gy;
      const headH = fs * 1.9;
      const rows = 5;
      const cols = 7;
      const cw = gw / cols;
      const ch = (gh - headH) / rows;
      const days = [
        ["日", "SUN"],
        ["一", "MON"],
        ["二", "TUE"],
        ["三", "WED"],
        ["四", "THU"],
        ["五", "FRI"],
        ["六", "SAT"],
      ];

      rect(m, gy, gw, headH, { fill: tone.headerBg });
      for (let c = 0; c < cols; c++) {
        label(T(days[c][0], days[c][1]), m + c * cw + cw / 2, gy + headH / 2, {
          align: "center",
          size: fs * 0.88,
        });
      }

      const corner = Math.min(cw, ch) * 0.24;
      const segs = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = m + c * cw;
          const y = gy + headH + r * ch;
          segs.push([x, y + corner, x + corner, y + corner]);
          segs.push([x + corner, y, x + corner, y + corner]);
        }
      }
      lines(segs, tone.soft, 0.7);

      const frame = [];
      for (let c = 0; c <= cols; c++) frame.push([m + c * cw, gy, m + c * cw, gy + gh]);
      for (let r = 0; r <= rows; r++) frame.push([m, gy + headH + r * ch, m + gw, gy + headH + r * ch]);
      frame.push([m, gy, m + gw, gy]);
      lines(frame, tone.major, 1);
    },

    daily(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("每日計畫", "Daily Schedule", "日期 / 星期  __________", "Date / Day  __________");
      const gy = topY + 10;
      const gw = w - m * 2;
      const gh = h - m - gy;
      const timeW = landscape ? gw * 0.48 : gw * 0.54;
      const rightX = m + timeW + 14;
      const rightW = gw - timeW - 14;

      const hours = 18;
      const headH = fs * 1.75;
      rect(m, gy, timeW, headH, { fill: tone.cardBg });
      label(T("時間軸", "Timeline"), m + 8, gy + headH / 2, { size: fs * 0.88 });
      const slotH = (gh - headH) / hours;
      const segs = [];
      for (let i = 0; i <= hours; i++) {
        const y = gy + headH + i * slotH;
        segs.push([m, y, m + timeW, y]);
        if (i < hours) {
          const hr = String(6 + i).padStart(2, "0") + ":00";
          label(hr, m + 6, y + slotH * 0.52, { size: Math.min(fs * 0.78, slotH * 0.56), color: tone.muted });
        }
      }
      lines(segs, tone.rule, 0.75);
      lines([[m + fs * 3.4, gy + headH, m + fs * 3.4, gy + gh]], tone.soft, 0.75);
      rect(m, gy, timeW, gh, { stroke: tone.major, lw: 1 });

      const pH = gh * 0.26;
      const tH = gh * 0.38;
      const nY = gy + pH + tH + 20;
      const nH = gy + gh - nY;

      const panels = [
        [gy, pH, "今日三大重點", "Top 3 Priorities", true],
        [gy + pH + 10, tH, "待辦事項", "Tasks", true],
        [nY, nH, "隨記與反思", "Notes & Review", false],
      ];
      for (const [py, ph, zh, en, check] of panels) {
        rect(rightX, py, rightW, ph, { stroke: tone.major, lw: 1 });
        rect(rightX, py, rightW, headH, { fill: tone.cardBg });
        label(T(zh, en), rightX + 8, py + headH / 2, { size: fs * 0.88 });
        lines([[rightX, py + headH, rightX + rightW, py + headH]], tone.major, 0.85);
        const step = Math.max(20, Math.min(rowStep, (ph - headH) / 4));
        if (check) {
          ctx.save();
          ctx.strokeStyle = tone.major;
          ctx.lineWidth = 0.9;
          for (let y = py + headH + step * 0.6; y <= py + ph - 8; y += step) {
            ctx.strokeRect(rightX + 9, y - 5, 10, 10);
          }
          ctx.restore();
          lines(hRows(rightX + 25, rightX + rightW - 8, py + headH + step, py + ph - 6, step), tone.rule, 0.75);
        } else {
          lines(hRows(rightX + 8, rightX + rightW - 8, py + headH + step, py + ph - 6, step), tone.rule, 0.75);
        }
      }
    },

    countdown(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("考前倒數", "Exam Countdown", "目標考試  ____________", "Target Exam  ____________");
      const gy = topY + 10;
      const gw = w - m * 2;
      const gh = h - m - gy;

      const cols = landscape ? 10 : 6;
      const rows = landscape ? 3 : 5;
      const gridH = gh * (landscape ? 0.44 : 0.42);
      const cw = gw / cols;
      const ch = gridH / rows;

      const segs = [];
      for (let c = 0; c <= cols; c++) segs.push([m + c * cw, gy, m + c * cw, gy + gridH]);
      for (let r = 0; r <= rows; r++) segs.push([m, gy + r * ch, m + gw, gy + r * ch]);
      lines(segs, tone.major, 0.95);

      for (let i = 0; i < 30; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const dayLeft = 30 - i;
        label(`D-${dayLeft}`, m + c * cw + 6, gy + r * ch + fs * 0.85, {
          size: Math.min(fs * 0.78, ch * 0.28),
          color: tone.muted,
        });
      }

      const ly = gy + gridH + 14;
      const lh = h - m - ly;
      const splitX = m + gw * 0.5;
      const headH = fs * 1.8;

      rect(m, ly, gw, lh, { stroke: tone.major, lw: 1 });
      rect(m, ly, gw, headH, { fill: tone.cardBg });
      label(T("科目複習進度", "Subject Progress"), m + 8, ly + headH / 2, { size: fs * 0.88 });
      label(T("考前重點清單", "Final Review Checklist"), splitX + 8, ly + headH / 2, { size: fs * 0.88 });
      lines(
        [
          [m, ly + headH, m + gw, ly + headH],
          [splitX, ly, splitX, ly + lh],
        ],
        tone.major,
        1
      );

      const step = Math.max(22, rowStep);
      lines(hRows(m + 8, splitX - 8, ly + headH + step, ly + lh - 6, step), tone.rule, 0.75);
      lines(hRows(splitX + 26, m + gw - 8, ly + headH + step, ly + lh - 6, step), tone.rule, 0.75);
      ctx.save();
      ctx.strokeStyle = tone.major;
      ctx.lineWidth = 0.9;
      for (let y = ly + headH + step * 0.6; y <= ly + lh - 10; y += step) {
        ctx.strokeRect(splitX + 9, y - 5, 10, 10);
      }
      ctx.restore();
    },

    todo(ctx, w, h, tone, H) {
      const { m, fs, rowStep, landscape, T, lines, headerBar } = H;
      const topY = headerBar("待辦清單", "To-Do List", "日期  ____ / ____", "Date  ____ / ____");
      const cols = landscape ? 2 : 1;
      const gap = landscape ? 24 : 0;
      const cw = (w - m * 2 - gap * (cols - 1)) / cols;
      const step = Math.max(26, rowStep * 1.1);
      const y0 = topY + 18;

      for (let c = 0; c < cols; c++) {
        const bx = m + c * (cw + gap);
        const segs = [];
        ctx.save();
        ctx.strokeStyle = tone.major;
        ctx.lineWidth = 1.05;
        for (let y = y0; y <= h - m - 8; y += step) {
          ctx.strokeRect(bx + 2, y + step * 0.25, 13, 13);
          segs.push([bx + 22, y + step * 0.82, bx + cw, y + step * 0.82]);
        }
        ctx.restore();
        lines(segs, tone.rule, 0.8);
        lines([[bx + cw - 52, y0, bx + cw - 52, h - m]], tone.soft, 0.75);
      }
    },

    staff(ctx, w, h, tone, H) {
      const { m, fs, landscape, T, lines, label } = H;
      label(T("曲名  ________________________", "Title  ________________________"), m, m + fs * 0.7, {
        size: fs * 0.95,
        color: tone.muted,
      });
      const yStart = m + fs * 2.8;
      const lineGap = clamp(Math.min(w, h) * 0.0115, 6.5, 10.5);
      const staffH = lineGap * 4;
      const groupGap = staffH * (landscape ? 1.55 : 1.7);
      const segs = [];
      const barSegs = [];

      for (let y = yStart; y + staffH <= h - m; y += staffH + groupGap) {
        for (let i = 0; i < 5; i++) {
          segs.push([m, y + i * lineGap, w - m, y + i * lineGap]);
        }
        barSegs.push([m, y, m, y + staffH]);
        barSegs.push([w - m, y, w - m, y + staffH]);
      }
      lines(segs, tone.major, 0.85);
      lines(barSegs, tone.accent, 1.3);
    },

    tab(ctx, w, h, tone, H) {
      const { m, fs, landscape, T, lines, label } = H;
      label(T("曲名 / 調弦  ____________________", "Title / Tuning  ____________________"), m, m + fs * 0.7, {
        size: fs * 0.95,
        color: tone.muted,
      });
      const yStart = m + fs * 2.8;
      const lineGap = clamp(Math.min(w, h) * 0.012, 7, 11);
      const staffH = lineGap * 5;
      const groupGap = staffH * (landscape ? 1.2 : 1.3);
      const segs = [];
      const barSegs = [];

      for (let y = yStart; y + staffH <= h - m; y += staffH + groupGap) {
        for (let i = 0; i < 6; i++) {
          segs.push([m, y + i * lineGap, w - m, y + i * lineGap]);
        }
        barSegs.push([m, y, m, y + staffH]);
        barSegs.push([w - m, y, w - m, y + staffH]);
        const midX = (m + (w - m)) / 2;
        barSegs.push([midX, y, midX, y + staffH]);

        const tabFs = Math.max(7, lineGap * 1.15);
        label("T", m + 6, y + staffH * 0.2, { size: tabFs, color: tone.muted, weight: 700 });
        label("A", m + 6, y + staffH * 0.5, { size: tabFs, color: tone.muted, weight: 700 });
        label("B", m + 6, y + staffH * 0.8, { size: tabFs, color: tone.muted, weight: 700 });
      }
      lines(segs, tone.major, 0.85);
      lines(barSegs, tone.accent, 1.15);
    },

    "iso-dot"(ctx, w, h, tone, H) {
      const { m } = H;
      const step = clamp(Math.min(w, h) * 0.032, 18, 28);
      const dx = step * Math.cos(Math.PI / 6);
      const dy = step * 0.5;
      const r = clamp(step * 0.055, 1, 1.6);

      ctx.save();
      ctx.fillStyle = tone.dot;
      ctx.beginPath();
      let col = 0;
      for (let x = m; x <= w - m; x += dx, col++) {
        const yOff = col % 2 ? dy : 0;
        for (let y = m + yOff; y <= h - m; y += step) {
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      ctx.restore();
    },

    "iso-grid"(ctx, w, h, tone, H) {
      const { m, lines, rect } = H;
      const step = clamp(Math.min(w, h) * 0.032, 18, 28);
      const dx = step * Math.cos(Math.PI / 6);
      const tan30 = Math.tan(Math.PI / 6);
      const iw = w - m * 2;
      const ih = h - m * 2;

      ctx.save();
      ctx.beginPath();
      ctx.rect(m, m, iw, ih);
      ctx.clip();

      const segs = [];
      for (let x = m; x <= w - m + 1; x += dx) {
        segs.push([x, m, x, h - m]);
      }
      const span = ih + iw * tan30;
      for (let y = m - iw * tan30; y <= m + span; y += step) {
        segs.push([m, y, w - m, y + iw * tan30]);
        segs.push([m, y + iw * tan30, w - m, y]);
      }
      lines(segs, tone.rule, 0.72);
      ctx.restore();
      rect(m, m, iw, ih, { stroke: tone.major, lw: 0.9 });
    },

    "log-grid"(ctx, w, h, tone, H) {
      const { m, fs, landscape, lines, label, rect } = H;
      const padL = m + 14;
      const padB = m + 14;
      const gx = padL;
      const gy = m;
      const gw = w - padL - m;
      const gh = h - m - padB;
      const xDecades = landscape ? 4 : 3;
      const yDecades = landscape ? 3 : 4;
      const dw = gw / xDecades;
      const dh = gh / yDecades;

      const minor = [];
      const major = [];

      for (let d = 0; d < xDecades; d++) {
        const x0 = gx + d * dw;
        major.push([x0, gy, x0, gy + gh]);
        for (let k = 2; k <= 9; k++) {
          const x = x0 + Math.log10(k) * dw;
          minor.push([x, gy, x, gy + gh]);
        }
        label(`10^${d}`, x0, gy + gh + fs * 0.9, { size: fs * 0.72, align: "center", color: tone.muted });
      }
      major.push([gx + gw, gy, gx + gw, gy + gh]);
      label(`10^${xDecades}`, gx + gw, gy + gh + fs * 0.9, { size: fs * 0.72, align: "center", color: tone.muted });

      for (let d = 0; d < yDecades; d++) {
        const y0 = gy + gh - d * dh;
        major.push([gx, y0, gx + gw, y0]);
        for (let k = 2; k <= 9; k++) {
          const y = y0 - Math.log10(k) * dh;
          minor.push([gx, y, gx + gw, y]);
        }
        label(`10^${d}`, gx - 6, y0, { size: fs * 0.72, align: "right", color: tone.muted });
      }
      major.push([gx, gy, gx + gw, gy]);
      label(`10^${yDecades}`, gx - 6, gy, { size: fs * 0.72, align: "right", color: tone.muted });

      lines(minor, tone.soft, 0.65);
      lines(major, tone.major, 1.15);
      rect(gx, gy, gw, gh, { stroke: tone.accent, lw: 1.2 });
    },

    polar(ctx, w, h, tone, H) {
      const { m, fs, label } = H;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w - m * 2, h - m * 2) * 0.455;
      const rings = 10;

      ctx.save();
      for (let i = 1; i <= rings; i++) {
        const r = (maxR * i) / rings;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = i % 2 === 0 ? tone.major : tone.soft;
        ctx.lineWidth = i === rings ? 1.15 : i % 2 === 0 ? 0.9 : 0.65;
        ctx.stroke();
      }

      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (-deg * Math.PI) / 180;
        const isMain = deg % 90 === 0;
        const isMid = deg % 30 === 0;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * (isMid ? 0 : maxR / rings), cy + Math.sin(rad) * (isMid ? 0 : maxR / rings));
        ctx.lineTo(cx + Math.cos(rad) * maxR, cy + Math.sin(rad) * maxR);
        ctx.strokeStyle = isMain ? tone.accent : isMid ? tone.rule : tone.soft;
        ctx.lineWidth = isMain ? 1.15 : 0.75;
        ctx.stroke();

        if (isMid) {
          const lx = cx + Math.cos(rad) * (maxR + fs * 1.1);
          const ly = cy + Math.sin(rad) * (maxR + fs * 1.1);
          label(`${deg}°`, lx, ly, { size: fs * 0.74, align: "center", color: tone.muted });
        }
      }
      ctx.restore();
    },

    flowchart(ctx, w, h, tone, H) {
      const { m, fs, landscape, T, lines, label, rect, headerBar } = H;
      const topY = headerBar("程式流程", "Program Flowchart", "模組 / 版本  ____________", "Module / Ver.  ____________");
      const gy = topY + 10;
      const gw = w - m * 2;
      const gh = h - m - gy;
      const legendH = Math.max(30, fs * 2.3);

      rect(m, gy, gw, legendH, { fill: tone.cardBg, stroke: tone.rule, lw: 0.8 });
      const sy = gy + legendH / 2;
      ctx.save();
      ctx.strokeStyle = tone.major;
      ctx.lineWidth = 0.9;
      const segW = gw / 4;
      ctx.beginPath();
      ctx.roundRect(m + 10, sy - 6, 22, 12, 6);
      ctx.stroke();
      label(T("起止", "Start/End"), m + 38, sy, { size: fs * 0.76, color: tone.muted });
      ctx.strokeRect(m + segW + 8, sy - 6, 20, 12);
      label(T("處理", "Process"), m + segW + 34, sy, { size: fs * 0.76, color: tone.muted });
      const dx = m + segW * 2 + 18;
      ctx.beginPath();
      ctx.moveTo(dx, sy - 7);
      ctx.lineTo(dx + 11, sy);
      ctx.lineTo(dx, sy + 7);
      ctx.lineTo(dx - 11, sy);
      ctx.closePath();
      ctx.stroke();
      label(T("判斷", "Decision"), dx + 16, sy, { size: fs * 0.76, color: tone.muted });
      const ix = m + segW * 3 + 12;
      ctx.beginPath();
      ctx.moveTo(ix + 4, sy - 6);
      ctx.lineTo(ix + 22, sy - 6);
      ctx.lineTo(ix + 18, sy + 6);
      ctx.lineTo(ix, sy + 6);
      ctx.closePath();
      ctx.stroke();
      label(T("輸入/出", "I/O"), ix + 28, sy, { size: fs * 0.76, color: tone.muted });
      ctx.restore();

      const cy = gy + legendH + 8;
      const ch = gh - legendH - 8;
      const lanes = landscape ? 4 : 3;
      const laneW = gw / lanes;
      const laneSegs = [];
      for (let i = 1; i < lanes; i++) {
        laneSegs.push([m + i * laneW, cy, m + i * laneW, cy + ch]);
      }
      ctx.save();
      ctx.setLineDash([4, 4]);
      lines(laneSegs, tone.rule, 0.8);
      ctx.restore();

      const step = clamp(Math.min(w, h) * 0.025, 16, 24);
      ctx.save();
      ctx.fillStyle = tone.dot;
      for (let x = m + step; x < m + gw - 4; x += step) {
        for (let y = cy + step; y < cy + ch - 4; y += step) {
          ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
        }
      }
      ctx.restore();
      rect(m, cy, gw, ch, { stroke: tone.major, lw: 1 });
    },

    storyboard(ctx, w, h, tone, H) {
      const { m, fs, landscape, lines, hRows, label, rect, headerBar } = H;
      const topY = headerBar("故事板", "Storyboard", "專案 / 場次  ____________", "Project / Scene  ____________");
      const gy = topY + 12;
      const gw = w - m * 2;
      const gh = h - m - gy;
      const cols = landscape ? 3 : 2;
      const rows = landscape ? 2 : 3;
      const gapX = 16;
      const gapY = 14;
      const cellW = (gw - gapX * (cols - 1)) / cols;
      const cellH = (gh - gapY * (rows - 1)) / rows;
      const frameH = Math.min(cellW * (9 / 16), cellH * 0.64);
      const frameW = frameH * (16 / 9);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c + 1;
          const x = m + c * (cellW + gapX);
          const y = gy + r * (cellH + gapY);
          const fx = x + (cellW - frameW) / 2;
          rect(fx, y, frameW, frameH, { stroke: tone.major, lw: 1.05 });

          lines(
            [
              [fx + frameW / 3, y, fx + frameW / 3, y + frameH],
              [fx + (frameW * 2) / 3, y, fx + (frameW * 2) / 3, y + frameH],
              [fx, y + frameH / 3, fx + frameW, y + frameH / 3],
              [fx, y + (frameH * 2) / 3, fx + frameW, y + (frameH * 2) / 3],
            ],
            tone.soft,
            0.55
          );

          label(`#${String(idx).padStart(2, "0")}`, fx + 5, y + fs * 0.72, { size: fs * 0.74, color: tone.muted });
          const noteY = y + frameH + 8;
          const noteH = cellH - frameH - 8;
          const step = Math.max(15, noteH / 3.2);
          lines(hRows(fx, fx + frameW, noteY + step * 0.8, y + cellH - 2, step), tone.rule, 0.75);
        }
      }
    },

    budget(ctx, w, h, tone, H) {
      const { m, fs, rowStep, T, lines, label, rect, headerBar } = H;
      const topY = headerBar("收支紀錄", "Income & Expense", "期間  ____ / ____", "Period  ____ / ____");
      const gy = topY + 10;
      const gw = w - m * 2;
      const sumH = Math.max(36, fs * 2.8);
      const tableH = h - m - gy - sumH - 10;
      const headH = fs * 1.9;

      const ratios = [0, 0.13, 0.44, 0.58, 0.72, 0.86, 1];
      const xs = ratios.map((r) => m + gw * r);
      const headers = [
        ["日期", "Date"],
        ["項目說明", "Description"],
        ["類別", "Category"],
        ["收入", "Income"],
        ["支出", "Expense"],
        ["結餘", "Balance"],
      ];

      rect(m, gy, gw, headH, { fill: tone.headerBg });
      for (let i = 0; i < headers.length; i++) {
        label(T(headers[i][0], headers[i][1]), (xs[i] + xs[i + 1]) / 2, gy + headH / 2, {
          align: "center",
          size: fs * 0.84,
        });
      }

      const step = Math.max(22, rowStep * 0.96);
      const rowSegs = [];
      for (let y = gy + headH; y <= gy + tableH; y += step) {
        rowSegs.push([m, y, m + gw, y]);
      }
      lines(rowSegs, tone.rule, 0.78);

      const colSegs = xs.map((x) => [x, gy, x, gy + tableH]);
      colSegs.push([m, gy, m + gw, gy]);
      colSegs.push([m, gy + headH, m + gw, gy + headH]);
      colSegs.push([m, gy + tableH, m + gw, gy + tableH]);
      lines(colSegs, tone.major, 0.95);

      const sy = gy + tableH + 10;
      rect(m, sy, gw, sumH, { fill: tone.cardBg, stroke: tone.major, lw: 1 });
      const sCols = [
        ["總收入", "Total Income"],
        ["總支出", "Total Expense"],
        ["本期結餘", "Net Balance"],
      ];
      for (let i = 0; i < 3; i++) {
        const sx = m + (gw * i) / 3;
        if (i > 0) lines([[sx, sy, sx, sy + sumH]], tone.rule, 0.85);
        label(T(sCols[i][0], sCols[i][1]), sx + 10, sy + sumH * 0.52, { size: fs * 0.86, color: tone.muted });
      }
    },
  };

  const draw = (ctx, id, opts = {}) => {
    const w = Math.max(120, Number(opts.w) || 794);
    const h = Math.max(120, Number(opts.h) || 1123);
    const tone = makeTone(opts.tint, opts.dark);
    const lang = opts.lang || (globalThis.Store?.T && globalThis.Store.T("zh", "en") === "en" ? "en" : "zh");
    const fn = renderers[id] || renderers.cornell;

    ctx.save();
    ctx.fillStyle = tone.bgStr;
    ctx.fillRect(0, 0, w, h);
    const helpers = makeHelpers(ctx, w, h, tone, lang);
    fn(ctx, w, h, tone, helpers);
    ctx.restore();
  };

  return { list, groups: GROUPS, draw };
})();

if (typeof module !== "undefined") module.exports = Papers;
