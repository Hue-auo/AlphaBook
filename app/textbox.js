const TextBox = (() => {
  "use strict";

  const DEFAULT_LEAD = 1.45;
  const BOX_PAD = 10;
  const SIZES = [10, 12, 14, 17, 20, 24, 30, 36, 48, 64];
  const LEADS = [1.0, 1.2, 1.5, 2.0];
  const DEFAULT_COLOURS = [
    "#1d2530", "#4b5563", "#2b63ab", "#0d9488", "#15803d",
    "#ca8a04", "#ea580c", "#dc2626", "#9333ea", "#ffffff"
  ];
  const BOX_FILLS = [
    "#fef3c7", "#dbeafe", "#dcfce7", "#fce7f3",
    "#f3e8ff", "#f1f5f9", "#ffffff", "#1e293b"
  ];

  const FONTS = {
    sans: '"Segoe UI","Noto Sans TC","PingFang TC",sans-serif',
    serif: 'Georgia,"Noto Serif TC","Songti TC","PMingLiU",serif',
    mono: '"Cascadia Mono","SF Mono","Noto Sans Mono CJK TC",Consolas,monospace',
    hand: '"Segoe Print","Bradley Hand","Kaiti TC","DFKai-SB","Noto Serif TC",cursive'
  };

  const defaults = {
    size: 17,
    font: "sans",
    bold: false,
    italic: false,
    under: false,
    strike: false,
    align: "left",
    lead: DEFAULT_LEAD,
    box: null,
    list: null
  };

  // Own-drawn 24x24 stroke icon paths for toolbar controls.
  const icons = {
    tbFont: "M4 19L10 5L16 19M6.2 14H13.8M18 11V19M18 15C18 13 21 13 21 15V19",
    tbStyle: "M4.5 6H9.5A2.5 2.5 0 0 1 9.5 11H4.5ZM4.5 11H10A2.5 2.5 0 0 1 10 16H4.5ZM16 6H20M14 18H18M18 6L16 18",
    tbBold: "M7 5H13.5A3.5 3.5 0 0 1 13.5 12H7ZM7 12H14.5A3.5 3.5 0 0 1 14.5 19H7Z",
    tbItalic: "M10 5H17M7 19H14M13.5 5L10.5 19",
    tbUnder: "M7 5V11A5 5 0 0 0 17 11V5M6 19H18",
    tbStrike: "M16.5 7.5C16.5 5.8 14.5 5 12 5C9.5 5 8 6.2 8 7.8C8 9.2 9.2 10 11.5 10.6M13 13.4C15.2 14 16.5 14.8 16.5 16.4C16.5 18 14.7 19 12 19C9.5 19 7.5 18 7.5 16.5M5 12H19",
    tbAlignL: "M4 6H20M4 10H15M4 14H19M4 18H13",
    tbAlignC: "M4 6H20M7 10H17M5 14H19M8 18H16",
    tbAlignR: "M4 6H20M9 10H20M5 14H20M11 18H20",
    tbListNone: "M5 7H19M5 12H19M5 17H19",
    tbListDot: "M9 7H20M9 12H20M9 17H20M5 7H5.01M5 12H5.01M5 17H5.01",
    tbListNum: "M10 7H20M10 12H20M10 17H20M4 6L5.5 5V9M4 12C4 11.2 4.7 10.8 5.5 11C6.2 11.2 6.2 12 5.3 12.7L4 14H6.3M4.2 16.5H6L4.8 18C5.8 18 6.3 18.6 6 19.3C5.7 19.9 4.7 20 4 19.6",
    tbLead: "M6 5V19M4 7L6 5L8 7M4 17L6 19L8 17M11 7H20M11 12H20M11 17H20",
    tbColor: "M6 16L12 4L18 16M8.2 12H15.8M5 20H19",
    tbBox: "M4 6A2 2 0 0 1 6 4H18A2 2 0 0 1 20 6V18A2 2 0 0 1 18 20H6A2 2 0 0 1 4 18ZM8 10H16M8 14H13",
    tbBoxNone: "M5 5H19V19H5ZM5 19L19 5",
    tbBoxFill: "M4 5H20V19H4ZM8 19L19 8M4 15L14 5M14 19L20 13",
    tbBoxLine: "M4 5H20V19H4Z",
    tbBoxRound: "M4 9A4 4 0 0 1 8 5H16A4 4 0 0 1 20 9V15A4 4 0 0 1 16 19H8A4 4 0 0 1 4 15Z",
    tbPin: "M9 4H15L14 9L17 12V14H12.5V20L12 21L11.5 20V14H7V12L10 9Z",
    tbMinus: "M6 12H18",
    tbPlus: "M12 6V18M6 12H18"
  };

  // Kinsoku sets: closing CJK punctuation never begins a line, opening never ends one.
  const CLOSE = new Set("。，、；：？！）】」』》〉〕｝］”’．·‧…—～ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ・");
  const OPEN = new Set("（【「『《〈〔｛［“‘");
  const TOKEN_RE = /[^\s\u2e80-\uffff\u2018\u2019\u201c\u201d\u2026\u2014]+|[ \t]+|[\s\S]/gu;

  const isSpace = (tok) => {
    const code = tok.charCodeAt(0);
    return code === 32 || code === 9;
  };

  const boxPad = (item) => (item && item.box && (item.box.fill || item.box.line) ? BOX_PAD : 0);

  // Deterministic gutter width so css(item, z) matches layout() without needing a canvas context.
  const listIndentFor = (size, list, paraCount) => {
    if (list === "dot") return size * 1.2;
    if (list === "num") {
      const digits = String(Math.max(1, paraCount)).length;
      return size * (0.9 + 0.65 * digits);
    }
    return 0;
  };

  const fontStr = (item) => {
    const size = item.size > 0 ? item.size : defaults.size;
    const style = item.italic ? "italic " : "";
    const weight = item.bold ? "700 " : "";
    const family = FONTS[item.font] || FONTS.sans;
    return `${style}${weight}${size}px ${family}`;
  };

  const styleOf = (item) => {
    const src = item || {};
    return {
      size: src.size > 0 ? src.size : defaults.size,
      c: src.c || undefined,
      font: FONTS[src.font] ? src.font : defaults.font,
      bold: !!src.bold,
      italic: !!src.italic,
      under: !!src.under,
      strike: !!src.strike,
      align: src.align === "center" || src.align === "right" ? src.align : "left",
      lead: src.lead > 0 ? src.lead : DEFAULT_LEAD,
      box: src.box && (src.box.fill || src.box.line)
        ? {
            fill: src.box.fill || null,
            line: src.box.line || null,
            lw: src.box.lw > 0 ? src.box.lw : (src.box.line ? 1.5 : 0),
            round: src.box.round > 0 ? src.box.round : 0
          }
        : null,
      list: src.list === "dot" || src.list === "num" ? src.list : null
    };
  };

  const joinTrimEnd = (arr, end) => {
    let e = end;
    while (e > 0 && isSpace(arr[e - 1])) e--;
    let s = "";
    for (let i = 0; i < e; i++) s += arr[i];
    return s;
  };

  const wrapPara = (ctx, para, maxW) => {
    if (!para) return [{ text: "", w: 0 }];
    const toks = para.match(TOKEN_RE);
    if (!toks) return [{ text: "", w: 0 }];

    const out = [];
    let cur = [];
    let curStr = "";

    const pushLine = (text) => {
      out.push({ text, w: text ? ctx.measureText(text).width : 0 });
    };

    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i];
      if (!cur.length) {
        cur.push(tok);
        curStr = tok;
        continue;
      }

      const nextStr = curStr + tok;
      if (ctx.measureText(nextStr).width <= maxW) {
        cur.push(tok);
        curStr = nextStr;
        continue;
      }

      if (isSpace(tok)) {
        let split = cur.length;
        while (split > 0) {
          let li = split - 1;
          while (li >= 0 && isSpace(cur[li])) li--;
          if (li < 0) {
            split = 0;
            break;
          }
          if (!OPEN.has(cur[li]) && !(split < cur.length && isSpace(cur[split]))) break;
          split--;
        }
        if (split > 0) {
          pushLine(joinTrimEnd(cur, split));
          const carry = cur.slice(split);
          cur = carry;
          curStr = carry.join("");
          if (cur.length) {
            cur.push(tok);
            curStr += tok;
          }
        } else {
          pushLine(joinTrimEnd(cur, cur.length));
          cur = [];
          curStr = "";
        }
        continue;
      }

      let split = cur.length;
      while (split > 0) {
        let li = split - 1;
        while (li >= 0 && isSpace(cur[li])) li--;
        if (li < 0) {
          split = 0;
          break;
        }
        const leftTok = cur[li];
        const rightTok = split < cur.length ? cur[split] : tok;
        if (!CLOSE.has(rightTok) && !OPEN.has(leftTok) && !isSpace(rightTok)) break;
        split--;
      }

      if (split > 0) {
        pushLine(joinTrimEnd(cur, split));
        const carry = [];
        let cStr = "";
        for (let j = split; j < cur.length; j++) {
          carry.push(cur[j]);
          cStr += cur[j];
        }
        carry.push(tok);
        cStr += tok;
        cur = carry;
        curStr = cStr;
      } else {
        let hasNonSpace = false;
        for (let j = 0; j < cur.length; j++) {
          if (!isSpace(cur[j])) {
            hasNonSpace = true;
            break;
          }
        }
        if (!hasNonSpace) {
          pushLine("");
          cur = [tok];
          curStr = tok;
        } else {
          // Hang token rather than emitting an empty line or violating kinsoku.
          cur.push(tok);
          curStr = nextStr;
        }
      }
    }

    if (cur.length) pushLine(joinTrimEnd(cur, cur.length));
    return out;
  };

  const layout = (ctx, item) => {
    const size = item.size > 0 ? item.size : defaults.size;
    const lead = item.lead > 0 ? item.lead : DEFAULT_LEAD;
    const lh = size * lead;
    const pad = boxPad(item);
    const text = typeof item.text === "string" ? item.text : "";
    const align = item.align === "center" || item.align === "right" ? item.align : "left";
    const list = item.list === "dot" || item.list === "num" ? item.list : null;
    const x0 = item.x || 0;
    const y0 = item.y || 0;
    const boxW = item.w || 0;
    const bgFlag = item.bg ? 1 : 0;
    const fontName = FONTS[item.font] ? item.font : "sans";
    const bold = item.bold ? 1 : 0;
    const italic = item.italic ? 1 : 0;

    const key =
      x0 + "\0" + y0 + "\0" + boxW + "\0" + size + "\0" +
      fontName + "\0" + bold + "\0" + italic + "\0" +
      align + "\0" + lead + "\0" + (list || "") + "\0" +
      pad + "\0" + bgFlag + "\0" + text;

    if (item._l && item._l.key === key) return item._l;

    const font = fontStr(item);
    const prevFont = ctx.font;
    ctx.font = font;

    const paras = text.replace(/\r\n?/g, "\n").split("\n");
    const indent = listIndentFor(size, list, paras.length);
    const innerLeft = x0 + pad;
    const textLeft = innerLeft + indent;
    const availW = Math.max(1, boxW - 2 * pad - indent);

    const lines = [];
    let y = y0 + pad;

    for (let p = 0; p < paras.length; p++) {
      const wrapped = wrapPara(ctx, paras[p], availW);
      for (let k = 0; k < wrapped.length; k++) {
        const wl = wrapped[k];
        let lx = textLeft;
        if (align === "center") lx = textLeft + Math.max(0, availW - wl.w) / 2;
        else if (align === "right") lx = textLeft + Math.max(0, availW - wl.w);
        const entry = { text: wl.text, x: lx, y, w: wl.w };
        if (list && k === 0) {
          entry.marker = list === "num" ? (p + 1) + "." : "\u2022";
          entry.mx = lx - indent;
        }
        lines.push(entry);
        y += lh;
      }
    }

    ctx.font = prevFont;

    const contentH = y - (y0 + pad);
    const h = Math.max(item.bg ? 116 : lh, contentH) + 2 * pad;
    const res = { key, lines, h, lh, font };
    item._l = res;
    return res;
  };

  const roundPath = (ctx, x, y, w, h, r) => {
    const rad = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    if (rad <= 0) {
      ctx.rect(x, y, w, h);
    } else if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, rad);
    } else {
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }
  };

  const draw = (ctx, item) => {
    const l = layout(ctx, item);
    if (item.h !== l.h) {
      item.h = l.h;
      item._b = null;
    }

    const b = item.box;
    const hasBoxFill = !!(b && b.fill);
    const hasBoxLine = !!(b && b.line);

    if (item.bg && !hasBoxFill) {
      const m = 12;
      ctx.save();
      ctx.fillStyle = "#0002";
      ctx.beginPath();
      roundPath(ctx, item.x - m + 1, item.y - m + 3, item.w + 2 * m, l.h + 2 * m, 7);
      ctx.fill();
      ctx.fillStyle = item.bg;
      ctx.beginPath();
      roundPath(ctx, item.x - m, item.y - m, item.w + 2 * m, l.h + 2 * m, 7);
      ctx.fill();
      ctx.restore();
    }

    if (hasBoxFill || hasBoxLine) {
      const r = b.round > 0 ? b.round : 0;
      const lw = hasBoxLine ? (b.lw > 0 ? b.lw : 1.5) : 0;
      ctx.save();
      if (hasBoxFill) {
        ctx.fillStyle = b.fill;
        ctx.beginPath();
        roundPath(ctx, item.x, item.y, item.w, l.h, r);
        ctx.fill();
      }
      if (hasBoxLine) {
        // Inset by half stroke width so the border stays inside [x, y, w, h] like CSS inset shadow.
        const half = lw / 2;
        ctx.strokeStyle = b.line;
        ctx.lineWidth = lw;
        ctx.beginPath();
        roundPath(
          ctx,
          item.x + half,
          item.y + half,
          Math.max(0, item.w - lw),
          Math.max(0, l.h - lw),
          Math.max(0, r - half)
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    const lines = l.lines;
    const size = item.size > 0 ? item.size : defaults.size;

    ctx.save();
    ctx.fillStyle = item.c;
    ctx.font = l.font;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (ln.marker) ctx.fillText(ln.marker, ln.mx, ln.y);
      if (ln.text) ctx.fillText(ln.text, ln.x, ln.y);
    }

    if (item.under || item.strike) {
      const underOff = size * 1.06;
      const strikeOff = size * 0.56;
      let any = false;
      ctx.beginPath();
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        if (ln.w <= 0) continue;
        any = true;
        if (item.under) {
          ctx.moveTo(ln.x, ln.y + underOff);
          ctx.lineTo(ln.x + ln.w, ln.y + underOff);
        }
        if (item.strike) {
          ctx.moveTo(ln.x, ln.y + strikeOff);
          ctx.lineTo(ln.x + ln.w, ln.y + strikeOff);
        }
      }
      if (any) {
        ctx.strokeStyle = item.c;
        ctx.lineWidth = Math.max(1, size * 0.065);
        ctx.stroke();
      }
    }

    ctx.restore();
  };

  const css = (item, z) => {
    const zoom = z > 0 ? z : 1;
    const size = item.size > 0 ? item.size : defaults.size;
    const lead = item.lead > 0 ? item.lead : DEFAULT_LEAD;
    const pad = boxPad(item);
    const list = item.list === "dot" || item.list === "num" ? item.list : null;
    const paraCount = list === "num"
      ? (typeof item.text === "string" ? item.text.replace(/\r\n?/g, "\n").split("\n").length : 1)
      : 1;
    const indent = listIndentFor(size, list, paraCount);
    const b = item.box;
    const lw = b && b.line ? (b.lw > 0 ? b.lw : 1.5) : 0;
    const deco = (item.under ? "underline " : "") + (item.strike ? "line-through" : "");
    const pTop = pad * zoom;
    const pLeft = (pad + indent) * zoom;
    const padding = indent > 0
      ? `${pTop}px ${pTop}px ${pTop}px ${pLeft}px`
      : `${pTop}px`;

    return {
      fontFamily: FONTS[item.font] || FONTS.sans,
      fontSize: size * zoom + "px",
      fontWeight: item.bold ? "700" : "400",
      fontStyle: item.italic ? "italic" : "normal",
      textDecoration: deco.trim() || "none",
      lineHeight: size * lead * zoom + "px",
      textAlign: item.align === "center" || item.align === "right" ? item.align : "left",
      color: item.c || "#1d2530",
      boxSizing: "border-box",
      margin: "0",
      padding,
      background: b && b.fill ? b.fill : (item.bg || "transparent"),
      border: "0",
      borderRadius: (b && b.round > 0 ? b.round * zoom : (item.bg ? 7 * zoom : 0)) + "px",
      boxShadow: b && b.line ? `inset 0 0 0 ${lw * zoom}px ${b.line}` : "none",
      whiteSpace: "pre-wrap",
      wordBreak: "normal",
      overflowWrap: "normal",
      lineBreak: "strict",
      letterSpacing: "0px"
    };
  };

  const keepFocus = (ev) => {
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
  };

  const styleCtl = (el) => {
    if (!el) return el;
    if (el.style) {
      Object.assign(el.style, {
        width: "42px",
        height: "40px",
        minWidth: "42px",
        minHeight: "40px",
        boxSizing: "border-box",
        flex: "0 0 auto"
      });
    }
    if (typeof el.addEventListener === "function") {
      el.addEventListener("mousedown", keepFocus);
    }
    return el;
  };

  const setActive = (el, on) => {
    if (!el) return;
    if (el.classList) el.classList.toggle("on", !!on);
    if (typeof el.setAttribute === "function") {
      el.setAttribute("aria-pressed", on ? "true" : "false");
    }
  };

  const setWord = (el, txt) => {
    if (!el) return;
    const sp = el.querySelector && el.querySelector("span");
    if (sp) sp.textContent = txt;
    else el.textContent = txt;
  };

  const swapIcon = (el, iconFn, name) => {
    if (!el || typeof iconFn !== "function") return;
    const oldSvg = el.querySelector && el.querySelector("svg");
    const next = iconFn(name);
    if (oldSvg && next && oldSvg.parentNode) oldSvg.parentNode.replaceChild(next, oldSvg);
  };

  const alignIcon = (a) => (a === "center" ? "tbAlignC" : a === "right" ? "tbAlignR" : "tbAlignL");
  const listIcon = (l) => (l === "num" ? "tbListNum" : l === "dot" ? "tbListDot" : "tbListNone");

  const bar = ({ T, h, btn, menu, icon, get, set, colours, palette }) => {
    const cols = Array.isArray(colours) && colours.length ? colours : DEFAULT_COLOURS;
    const cur = () => Object.assign({}, defaults, get ? get() : null);

    let lastFill = BOX_FILLS[0];
    let lastLine = cols[2] || cols[0];

    const syncBoxMemory = (s) => {
      if (s.box && s.box.fill) lastFill = s.box.fill;
      if (s.box && s.box.line) lastLine = s.box.line;
    };

    const mkBtn = (attrs, label, fn) => {
      const el = h("button", Object.assign({ type: "button" }, attrs), label);
      if (typeof el.addEventListener === "function") {
        el.addEventListener("mousedown", keepFocus);
        el.addEventListener("click", fn);
      }
      return el;
    };

    const mkSwatch = (col, tip, active, fn) => {
      const el = mkBtn({ class: "tb-sw" + (active ? " on" : ""), title: tip, "aria-label": tip }, col ? "" : "×", fn);
      if (el.style) {
        Object.assign(el.style, {
          width: "24px",
          height: "24px",
          borderRadius: "6px",
          border: "1px solid rgba(0,0,0,0.22)",
          background: col || "transparent",
          padding: "0",
          cursor: "pointer"
        });
      }
      return el;
    };

    const apply = (patch) => {
      set(patch);
      syncStrip();
    };

    const sizeBtn = styleCtl(btn("", T("字級", "Size"), () => {
      const s0 = cur();
      const readout = h("span", { class: "tb-size-val" }, String(s0.size));
      if (readout.style) {
        Object.assign(readout.style, { minWidth: "34px", textAlign: "center", fontWeight: "600" });
      }
      const presetBtns = [];

      const refresh = () => {
        const v = cur().size;
        readout.textContent = String(v);
        for (let i = 0; i < presetBtns.length; i++) {
          setActive(presetBtns[i].el, presetBtns[i].val === v);
        }
      };

      const step = (delta) => {
        const next = Math.max(8, Math.min(144, Math.round(cur().size + delta)));
        apply({ size: next });
        refresh();
      };

      const dec = btn("tbMinus", T("縮小字級", "Smaller"), () => step(-1), { class: "tb-step" });
      const inc = btn("tbPlus", T("放大字級", "Larger"), () => step(1), { class: "tb-step" });
      if (dec && dec.addEventListener) dec.addEventListener("mousedown", keepFocus);
      if (inc && inc.addEventListener) inc.addEventListener("mousedown", keepFocus);

      const stepRow = h("div", { class: "tb-row tb-stepper" }, dec, readout, inc);
      if (stepRow.style) {
        Object.assign(stepRow.style, { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", marginBottom: "6px" });
      }

      const grid = h("div", { class: "tb-grid tb-sizes" });
      if (grid.style) {
        Object.assign(grid.style, { display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "4px" });
      }
      for (let i = 0; i < SIZES.length; i++) {
        const val = SIZES[i];
        const bEl = mkBtn({ class: "tb-opt" }, String(val), () => {
          apply({ size: val });
          refresh();
        });
        if (bEl.style) Object.assign(bEl.style, { padding: "5px 6px", minWidth: "34px" });
        setActive(bEl, val === s0.size);
        presetBtns.push({ el: bEl, val });
        grid.appendChild(bEl);
      }
      menu(sizeBtn, stepRow, grid);
    }, { class: "tb-ctl tb-size", word: String(cur().size) }));

    const fontBtn = styleCtl(btn("tbFont", T("字體", "Font"), () => {
      const items = [
        ["sans", T("無襯線", "Sans")],
        ["serif", T("襯線", "Serif")],
        ["mono", T("等寬", "Mono")],
        ["hand", T("手寫", "Hand")]
      ];
      const btns = [];
      const refresh = () => {
        const f = cur().font;
        for (let i = 0; i < btns.length; i++) setActive(btns[i].el, btns[i].key === f);
      };
      const col = h("div", { class: "tb-col tb-fonts" });
      if (col.style) Object.assign(col.style, { display: "flex", flexDirection: "column", gap: "4px" });
      for (let i = 0; i < items.length; i++) {
        const [key, label] = items[i];
        const bEl = mkBtn({ class: "tb-opt" }, label, () => {
          apply({ font: key });
          refresh();
        });
        if (bEl.style) {
          Object.assign(bEl.style, { fontFamily: FONTS[key], padding: "6px 10px", textAlign: "left" });
        }
        btns.push({ el: bEl, key });
        col.appendChild(bEl);
      }
      refresh();
      menu(fontBtn, col);
    }, { class: "tb-ctl tb-font" }));

    const styleBtn = styleCtl(btn("tbStyle", T("樣式", "Style"), () => {
      const specs = [
        ["bold", "tbBold", T("粗體", "Bold")],
        ["italic", "tbItalic", T("斜體", "Italic")],
        ["under", "tbUnder", T("底線", "Underline")],
        ["strike", "tbStrike", T("刪除線", "Strike")]
      ];
      const btns = [];
      const refresh = () => {
        const s = cur();
        for (let i = 0; i < btns.length; i++) setActive(btns[i].el, !!s[btns[i].key]);
      };
      const row = h("div", { class: "tb-row tb-styles" });
      if (row.style) Object.assign(row.style, { display: "flex", gap: "4px" });
      for (let i = 0; i < specs.length; i++) {
        const [key, ico, tip] = specs[i];
        const bEl = btn(ico, tip, () => {
          apply({ [key]: !cur()[key] });
          refresh();
        }, { class: "tb-opt" });
        if (bEl && bEl.addEventListener) bEl.addEventListener("mousedown", keepFocus);
        btns.push({ el: bEl, key });
        row.appendChild(bEl);
      }
      refresh();
      menu(styleBtn, row);
    }, { class: "tb-ctl tb-style" }));

    const alignBtn = styleCtl(btn(alignIcon(cur().align), T("對齊", "Align"), () => {
      const specs = [
        ["left", "tbAlignL", T("靠左", "Left")],
        ["center", "tbAlignC", T("置中", "Centre")],
        ["right", "tbAlignR", T("靠右", "Right")]
      ];
      const btns = [];
      const refresh = () => {
        const a = cur().align;
        for (let i = 0; i < btns.length; i++) setActive(btns[i].el, btns[i].key === a);
      };
      const row = h("div", { class: "tb-row tb-aligns" });
      if (row.style) Object.assign(row.style, { display: "flex", gap: "4px" });
      for (let i = 0; i < specs.length; i++) {
        const [key, ico, tip] = specs[i];
        const bEl = btn(ico, tip, () => {
          apply({ align: key });
          refresh();
        }, { class: "tb-opt" });
        if (bEl && bEl.addEventListener) bEl.addEventListener("mousedown", keepFocus);
        btns.push({ el: bEl, key });
        row.appendChild(bEl);
      }
      refresh();
      menu(alignBtn, row);
    }, { class: "tb-ctl tb-align" }));

    const listBtn = styleCtl(btn(listIcon(cur().list), T("清單", "List"), () => {
      const specs = [
        [null, "tbListNone", T("無清單", "None")],
        ["dot", "tbListDot", T("項目符號", "Bullets")],
        ["num", "tbListNum", T("編號", "Numbered")]
      ];
      const btns = [];
      const refresh = () => {
        const v = cur().list || null;
        for (let i = 0; i < btns.length; i++) setActive(btns[i].el, btns[i].val === v);
      };
      const row = h("div", { class: "tb-row tb-lists" });
      if (row.style) Object.assign(row.style, { display: "flex", gap: "4px" });
      for (let i = 0; i < specs.length; i++) {
        const [val, ico, tip] = specs[i];
        const bEl = btn(ico, tip, () => {
          apply({ list: val });
          refresh();
        }, { class: "tb-opt" });
        if (bEl && bEl.addEventListener) bEl.addEventListener("mousedown", keepFocus);
        btns.push({ el: bEl, val });
        row.appendChild(bEl);
      }
      refresh();
      menu(listBtn, row);
    }, { class: "tb-ctl tb-list" }));

    const leadBtn = styleCtl(btn("tbLead", T("行距", "Spacing"), () => {
      const btns = [];
      const refresh = () => {
        const v = cur().lead;
        for (let i = 0; i < btns.length; i++) {
          setActive(btns[i].el, Math.abs(btns[i].val - v) < 0.05);
        }
      };
      const row = h("div", { class: "tb-row tb-leads" });
      if (row.style) Object.assign(row.style, { display: "flex", gap: "4px" });
      for (let i = 0; i < LEADS.length; i++) {
        const val = LEADS[i];
        const bEl = mkBtn({ class: "tb-opt" }, val.toFixed(1), () => {
          apply({ lead: val });
          refresh();
        });
        if (bEl.style) Object.assign(bEl.style, { padding: "6px 8px" });
        btns.push({ el: bEl, val });
        row.appendChild(bEl);
      }
      refresh();
      menu(leadBtn, row);
    }, { class: "tb-ctl tb-lead" }));

    const colorBtn = styleCtl(btn("tbColor", T("文字顏色", "Text colour"), () => {
      const s = cur();
      const pick = (c) => apply({ c });
      if (typeof palette === "function") {
        const res = palette.length >= 3 ? palette(colorBtn, s.c, pick) : palette(s.c, pick);
        if (Array.isArray(res)) menu(colorBtn, ...res);
        else if (res) menu(colorBtn, res);
        return;
      }
      const grid = h("div", { class: "tb-grid tb-pal" });
      if (grid.style) Object.assign(grid.style, { display: "grid", gridTemplateColumns: "repeat(5, 24px)", gap: "5px" });
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        grid.appendChild(mkSwatch(c, c, s.c === c, () => pick(c)));
      }
      menu(colorBtn, grid);
    }, { class: "tb-ctl tb-color" }));

    const boxBtn = styleCtl(btn("tbBox", T("方框", "Box"), () => {
      syncBoxMemory(cur());
      const modeBtns = [];
      const fillSwatches = [];
      const lineSwatches = [];

      const boxKind = (b) => {
        if (!b || (!b.fill && !b.line)) return "none";
        if (b.round > 0) return "round";
        if (b.fill && !b.line) return "fill";
        return "line";
      };

      const refresh = () => {
        const b = cur().box;
        const kind = boxKind(b);
        for (let i = 0; i < modeBtns.length; i++) setActive(modeBtns[i].el, modeBtns[i].key === kind);
        for (let i = 0; i < fillSwatches.length; i++) {
          setActive(fillSwatches[i].el, (b ? b.fill || null : null) === fillSwatches[i].col);
        }
        for (let i = 0; i < lineSwatches.length; i++) {
          setActive(lineSwatches[i].el, (b ? b.line || null : null) === lineSwatches[i].col);
        }
      };

      const setMode = (kind) => {
        const b = cur().box;
        syncBoxMemory(cur());
        if (kind === "none") {
          apply({ box: null });
        } else if (kind === "fill") {
          apply({ box: { fill: (b && b.fill) || lastFill, line: null, lw: 0, round: 0 } });
        } else if (kind === "line") {
          apply({ box: { fill: null, line: (b && b.line) || lastLine, lw: 1.5, round: 0 } });
        } else {
          apply({
            box: {
              fill: (b && (b.fill || b.line)) ? (b.fill || null) : lastFill,
              line: (b && (b.fill || b.line)) ? (b.line || null) : lastLine,
              lw: (b && b.lw) || 1.5,
              round: 10
            }
          });
        }
        refresh();
      };

      const setFill = (col) => {
        const b = cur().box;
        if (col) lastFill = col;
        const line = b ? b.line || null : null;
        const lw = line ? (b.lw > 0 ? b.lw : 1.5) : 0;
        const round = b && b.round > 0 ? b.round : 0;
        apply({ box: col || line ? { fill: col, line, lw, round } : null });
        refresh();
      };

      const setLine = (col) => {
        const b = cur().box;
        if (col) lastLine = col;
        const fill = b ? b.fill || null : null;
        const lw = col ? ((b && b.lw > 0) ? b.lw : 1.5) : 0;
        const round = b && b.round > 0 ? b.round : 0;
        apply({ box: fill || col ? { fill, line: col, lw, round } : null });
        refresh();
      };

      const modes = [
        ["none", "tbBoxNone", T("無", "None")],
        ["fill", "tbBoxFill", T("填色", "Fill")],
        ["line", "tbBoxLine", T("框線", "Outline")],
        ["round", "tbBoxRound", T("圓角", "Rounded")]
      ];
      const modeRow = h("div", { class: "tb-row tb-box-modes" });
      if (modeRow.style) Object.assign(modeRow.style, { display: "flex", gap: "4px", marginBottom: "8px" });
      for (let i = 0; i < modes.length; i++) {
        const [key, ico, tip] = modes[i];
        const bEl = btn(ico, tip, () => setMode(key), { class: "tb-opt" });
        if (bEl && bEl.addEventListener) bEl.addEventListener("mousedown", keepFocus);
        modeBtns.push({ el: bEl, key });
        modeRow.appendChild(bEl);
      }

      const fillLbl = h("div", { class: "tb-lbl" }, T("底色", "Fill"));
      if (fillLbl.style) Object.assign(fillLbl.style, { fontSize: "12px", marginBottom: "4px", opacity: "0.75" });
      const fillRow = h("div", { class: "tb-grid tb-box-fills" });
      if (fillRow.style) Object.assign(fillRow.style, { display: "grid", gridTemplateColumns: "repeat(5, 24px)", gap: "5px", marginBottom: "8px" });
      const fillOpts = [null, ...BOX_FILLS];
      for (let i = 0; i < fillOpts.length; i++) {
        const col = fillOpts[i];
        const sw = mkSwatch(col, col || T("清除", "Clear"), false, () => setFill(col));
        fillSwatches.push({ el: sw, col });
        fillRow.appendChild(sw);
      }

      const lineLbl = h("div", { class: "tb-lbl" }, T("框線色", "Line"));
      if (lineLbl.style) Object.assign(lineLbl.style, { fontSize: "12px", marginBottom: "4px", opacity: "0.75" });
      const lineRow = h("div", { class: "tb-grid tb-box-lines" });
      if (lineRow.style) Object.assign(lineRow.style, { display: "grid", gridTemplateColumns: "repeat(5, 24px)", gap: "5px" });
      const lineOpts = [null, ...cols];
      for (let i = 0; i < lineOpts.length; i++) {
        const col = lineOpts[i];
        const sw = mkSwatch(col, col || T("清除", "Clear"), false, () => setLine(col));
        lineSwatches.push({ el: sw, col });
        lineRow.appendChild(sw);
      }

      refresh();
      menu(boxBtn, modeRow, fillLbl, fillRow, lineLbl, lineRow);
    }, { class: "tb-ctl tb-box" }));

    const pinBtn = styleCtl(btn("tbPin", T("設為預設", "Keep as default"), () => {
      apply({ pin: !cur().pin });
    }, { class: "tb-ctl tb-pin" }));

    const syncStrip = () => {
      const s = cur();
      syncBoxMemory(s);
      setWord(sizeBtn, String(s.size));
      setActive(styleBtn, !!(s.bold || s.italic || s.under || s.strike));
      swapIcon(alignBtn, icon, alignIcon(s.align));
      swapIcon(listBtn, icon, listIcon(s.list));
      setActive(listBtn, !!s.list);
      if (colorBtn && colorBtn.style) {
        colorBtn.style.setProperty?.("--tc", s.c || "#1d2530");
      }
      setActive(boxBtn, !!(s.box && (s.box.fill || s.box.line)));
      setActive(pinBtn, !!s.pin);
    };

    syncStrip();
    return [sizeBtn, fontBtn, styleBtn, alignBtn, listBtn, leadBtn, colorBtn, boxBtn, pinBtn];
  };

  return { layout, draw, css, bar, icons, defaults, styleOf, fonts: FONTS };
})();
if (typeof module !== "undefined" && module.exports) module.exports = TextBox;
