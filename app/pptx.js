// AlphaBook PowerPoint (.pptx) to standalone SVG renderer
"use strict";

const Pptx = ({ T, decode } = {}) => {
  const tr = typeof T === "function" ? T : (zh, en) => en || zh;
  const MAX_TOTAL = 500 * 1024 * 1024;
  const MAX_ENTRY = 200 * 1024 * 1024;
  const MAX_ENTRIES = 4000;
  const MAX_DEPTH = 48;
  const EMU = 12700;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const XLINK_NS = "http://www.w3.org/1999/xlink";

  const PRST_CLR = {
    aliceBlue: "F0F8FF", antiqueWhite: "FAEBD7", aqua: "00FFFF", aquamarine: "7FFFD4",
    azure: "F0FFFF", beige: "F5F5DC", bisque: "FFE4C4", black: "000000",
    blanchedAlmond: "FFEBCD", blue: "0000FF", blueViolet: "8A2BE2", brown: "A52A2A",
    burlyWood: "DEB887", cadetBlue: "5F9EA0", chartreuse: "7FFF00", chocolate: "D2691E",
    coral: "FF7F50", cornflowerBlue: "6495ED", cornsilk: "FFF8DC", crimson: "DC143C",
    cyan: "00FFFF", darkBlue: "00008B", darkCyan: "008B8B", darkGoldenrod: "B8860B",
    darkGray: "A9A9A9", darkGrey: "A9A9A9", darkGreen: "006400", darkKhaki: "BDB76B",
    darkMagenta: "8B008B", darkOliveGreen: "556B2F", darkOrange: "FF8C00", darkOrchid: "9932CC",
    darkRed: "8B0000", darkSalmon: "E9967A", darkSeaGreen: "8FBC8F", darkSlateBlue: "483D8B",
    darkSlateGray: "2F4F4F", darkSlateGrey: "2F4F4F", darkTurquoise: "00CED1", darkViolet: "9400D3",
    deepPink: "FF1493", deepSkyBlue: "00BFFF", dimGray: "696969", dimGrey: "696969",
    dodgerBlue: "1E90FF", firebrick: "B22222", floralWhite: "FFFAF0", forestGreen: "228B22",
    fuchsia: "FF00FF", gainsboro: "DCDCDC", ghostWhite: "F8F8FF", gold: "FFD700",
    goldenrod: "DAA520", gray: "808080", grey: "808080", green: "008000",
    greenYellow: "ADFF2F", honeydew: "F0FFF0", hotPink: "FF69B4", indianRed: "CD5C5C",
    indigo: "4B0082", ivory: "FFFFF0", khaki: "F0E68C", lavender: "E6E6FA",
    lavenderBlush: "FFF0F5", lawnGreen: "7CFC00", lemonChiffon: "FFFACD", lightBlue: "ADD8E6",
    lightCoral: "F08080", lightCyan: "E0FFFF", lightGoldenrodYellow: "FAFAD2", lightGray: "D3D3D3",
    lightGrey: "D3D3D3", lightGreen: "90EE90", lightPink: "FFB6C1", lightSalmon: "FFA07A",
    lightSeaGreen: "20B2AA", lightSkyBlue: "87CEFA", lightSlateGray: "778899", lightSlateGrey: "778899",
    lightSteelBlue: "B0C4DE", lightYellow: "FFFFE0", lime: "00FF00", limeGreen: "32CD32",
    linen: "FAF0E6", magenta: "FF00FF", maroon: "800000", medAquamarine: "66CDAA",
    medBlue: "0000CD", medOrchid: "BA55D3", medPurple: "9370DB", medSeaGreen: "3CB371",
    medSlateBlue: "7B68EE", medSpringGreen: "00FA9A", medTurquoise: "48D1CC", medVioletRed: "C71585",
    midnightBlue: "191970", mintCream: "F5FFFA", mistyRose: "FFE4E1", moccasin: "FFE4B5",
    navajoWhite: "FFDEAD", navy: "000080", oldLace: "FDF5E6", olive: "808000",
    oliveDrab: "6B8E23", orange: "FFA500", orangeRed: "FF4500", orchid: "DA70D6",
    paleGoldenrod: "EEE8AA", paleGreen: "98FB98", paleTurquoise: "AFEEEE", paleVioletRed: "DB7093",
    papayaWhip: "FFEFD5", peachPuff: "FFDAB9", peru: "CD853F", pink: "FFC0CB",
    plum: "DDA0DD", powderBlue: "B0E0E6", purple: "800080", red: "FF0000",
    rosyBrown: "BC8F8F", royalBlue: "4169E1", saddleBrown: "8B4513", salmon: "FA8072",
    sandyBrown: "F4A460", seaGreen: "2E8B57", seaShell: "FFF5EE", sienna: "A0522D",
    silver: "C0C0C0", skyBlue: "87CEEB", slateBlue: "6A5ACD", slateGray: "708090",
    slateGrey: "708090", snow: "FFFAFA", springGreen: "00FF7F", steelBlue: "4682B4",
    tan: "D2B48C", teal: "008080", thistle: "D8BFD8", tomato: "FF6347",
    turquoise: "40E0D0", violet: "EE82EE", wheat: "F5DEB3", white: "FFFFFF",
    whiteSmoke: "F5F5F5", yellow: "FFFF00", yellowGreen: "9ACD32",
    dkBlue: "00008B", dkCyan: "008B8B", dkGoldenrod: "B8860B", dkGray: "A9A9A9",
    dkGreen: "006400", dkKhaki: "BDB76B", dkMagenta: "8B008B", dkOliveGreen: "556B2F",
    dkOrange: "FF8C00", dkOrchid: "9932CC", dkRed: "8B0000", dkSalmon: "E9967A",
    dkSeaGreen: "8FBC8F", dkSlateBlue: "483D8B", dkSlateGray: "2F4F4F", dkTurquoise: "00CED1",
    dkViolet: "9400D3", ltBlue: "ADD8E6", ltCoral: "F08080", ltCyan: "E0FFFF",
    ltGoldenrodYellow: "FAFAD2", ltGray: "D3D3D3", ltGreen: "90EE90", ltPink: "FFB6C1",
    ltSalmon: "FFA07A", ltSeaGreen: "20B2AA", ltSkyBlue: "87CEFA", ltSlateGray: "778899",
    ltSteelBlue: "B0C4DE", ltYellow: "FFFFE0"
  };

  const SYS_CLR = {
    window: "FFFFFF", windowText: "000000", background: "FFFFFF", highlight: "0078D7",
    highlightText: "FFFFFF", btnFace: "F0F0F0", btnText: "000000", grayText: "808080"
  };

  const DEF_CLR_MAP = {
    bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2",
    accent1: "accent1", accent2: "accent2", accent3: "accent3",
    accent4: "accent4", accent5: "accent5", accent6: "accent6",
    hlink: "hlink", folHlink: "folHlink"
  };

  const DEF_THEME_CLRS = {
    dk1: "000000", lt1: "FFFFFF", dk2: "1F497D", lt2: "EEECE1",
    accent1: "4F81BD", accent2: "C0504D", accent3: "9BBB59",
    accent4: "8064A2", accent5: "4BACC6", accent6: "F79646",
    hlink: "0000FF", folHlink: "800080"
  };

  const FONT_CHAINS = {
    calibri: ["Calibri", "Carlito", "Liberation Sans", "Segoe UI", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    "calibri light": ["Calibri Light", "Carlito", "Segoe UI Light", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    cambria: ["Cambria", "Caladea", "Liberation Serif", "Georgia", "Noto Serif TC", "serif"],
    arial: ["Arial", "Liberation Sans", "Arimo", "Helvetica Neue", "Helvetica", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    "arial narrow": ["Arial Narrow", "Liberation Sans Narrow", "Liberation Sans", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    helvetica: ["Helvetica", "Helvetica Neue", "Liberation Sans", "Arial", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    "helvetica neue": ["Helvetica Neue", "Helvetica", "Liberation Sans", "Arial", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    "times new roman": ["Times New Roman", "Liberation Serif", "Tinos", "Georgia", "Noto Serif TC", "PMingLiU", "serif"],
    "courier new": ["Courier New", "Liberation Mono", "Cousine", "monospace"],
    consolas: ["Consolas", "DejaVu Sans Mono", "Liberation Mono", "monospace"],
    georgia: ["Georgia", "Liberation Serif", "Noto Serif TC", "serif"],
    verdana: ["Verdana", "DejaVu Sans", "Liberation Sans", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    tahoma: ["Tahoma", "DejaVu Sans", "Liberation Sans", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    "trebuchet ms": ["Trebuchet MS", "Liberation Sans", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    "segoe ui": ["Segoe UI", "Liberation Sans", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "sans-serif"],
    pmingliu: ["PMingLiU", "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", "serif"],
    mingliu: ["MingLiU", "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", "serif"],
    "dfkai-sb": ["DFKai-SB", "BiauKai", "Noto Serif TC", "PingFang TC", "serif"]
  };

  const MIME_BY_EXT = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
    webp: "image/webp", bmp: "image/bmp", avif: "image/avif", svg: "image/svg+xml",
    emf: "image/x-emf", wmf: "image/x-wmf", tif: "image/tiff", tiff: "image/tiff"
  };

  const KINSOKU_NO_START = new Set(Array.from("。、，．？！：；）」』】〉》〕〗〙〛％‰°℃・ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ.,!?:;)]}%"));
  const KINSOKU_NO_END = new Set(Array.from("（「『【〈《〔〖〘〚([{$¥£€"));

  const CHART_PALETTE = ["#4F81BD", "#C0504D", "#9BBB59", "#8064A2", "#4BACC6", "#F79646", "#2C4D75", "#772C2A", "#5F7530", "#4D3B62"];

  const abortErr = () => {
    const e = new Error(tr("已取消開啟簡報。", "Cancelled opening presentation."));
    e.name = "AbortError";
    return e;
  };

  const checkAbort = (signal) => {
    if (signal && signal.aborted) throw abortErr();
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const finite = (v, d = 0) => (Number.isFinite(v) ? v : d);
  const fmt = (v) => {
    const n = finite(v, 0);
    return Math.abs(n) < 1e-4 ? "0" : String(Math.round(n * 100) / 100);
  };

  const stripCtrl = (s) => String(s == null ? "" : s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "");
  const escXml = (s) => stripCtrl(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const safeDataUrl = (url) => {
    if (typeof url !== "string") return "";
    const u = url.trim();
    if (/^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|x-icon);base64,[A-Za-z0-9+/=\r\n]+$/i.test(u)) {
      return u.replace(/[\r\n]/g, "");
    }
    return "";
  };

  const cleanFontName = (name) => stripCtrl(name || "").replace(/["'<>;&]/g, "").trim();

  const fontStack = (latin, ea) => {
    const list = [];
    const add = (f) => {
      const c = cleanFontName(f);
      if (!c) return;
      const key = c.toLowerCase();
      if (!list.some((x) => x.toLowerCase() === key)) list.push(c);
    };
    const latClean = cleanFontName(latin);
    if (latClean) {
      const chain = FONT_CHAINS[latClean.toLowerCase()];
      if (chain) {
        add(chain[0]);
        if (ea) add(ea);
        for (let i = 1; i < chain.length; i++) add(chain[i]);
      } else {
        add(latClean);
        if (ea) add(ea);
        add("Noto Sans TC");
        add("Microsoft JhengHei");
        add("PingFang TC");
        add("Liberation Sans");
        add("sans-serif");
      }
    } else {
      if (ea) add(ea);
      add("Noto Sans TC");
      add("Microsoft JhengHei");
      add("PingFang TC");
      add("Liberation Sans");
      add("sans-serif");
    }
    return list.map((f) => (/[\s,]/.test(f) && !/^(sans-serif|serif|monospace)$/.test(f) ? `'${f}'` : f)).join(", ");
  };

  const isCjkChar = (ch) => {
    if (!ch) return false;
    const c = ch.codePointAt(0);
    return (c >= 0x3000 && c <= 0x30FF) ||
      (c >= 0x3100 && c <= 0x312F) ||
      (c >= 0x3400 && c <= 0x4DBF) ||
      (c >= 0x4E00 && c <= 0x9FFF) ||
      (c >= 0xAC00 && c <= 0xD7AF) ||
      (c >= 0xF900 && c <= 0xFAFF) ||
      (c >= 0xFF00 && c <= 0xFFEF);
  };

  const makeMeasurer = () => {
    let ctx = null;
    try {
      if (typeof OffscreenCanvas !== "undefined") {
        ctx = new OffscreenCanvas(1, 1).getContext("2d");
      } else if (typeof document !== "undefined" && document.createElement) {
        ctx = document.createElement("canvas").getContext("2d");
      }
    } catch {
      ctx = null;
    }
    const fallbackWidth = (text, sz, bold) => {
      let w = 0;
      for (const ch of text) {
        if (isCjkChar(ch)) w += sz;
        else if (ch === " ") w += sz * 0.28;
        else if ("iljt1.,!|:;'`".includes(ch)) w += sz * 0.32;
        else if ("MW@#%&".includes(ch)) w += sz * 0.85;
        else w += sz * 0.55;
      }
      return bold ? w * 1.05 : w;
    };
    return (text, sz, family, bold, italic, spc = 0) => {
      if (!text) return 0;
      let w = 0;
      if (ctx && typeof ctx.measureText === "function") {
        try {
          ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${sz}px ${family}`;
          const m = ctx.measureText(text);
          w = finite(m && m.width, 0);
        } catch {
          w = fallbackWidth(text, sz, bold);
        }
      } else {
        w = fallbackWidth(text, sz, bold);
      }
      if (spc && text.length > 1) w += spc * (text.length - 1);
      return Math.max(0, w);
    };
  };

  const normPath = (p) => {
    const raw = String(p || "").replace(/\\/g, "/").replace(/^\/+/, "");
    const segs = raw.split("/");
    const out = [];
    for (const s of segs) {
      if (!s || s === ".") continue;
      if (s === "..") {
        if (out.length === 0) return "";
        out.pop();
      } else {
        out.push(s);
      }
    }
    return out.join("/");
  };

  const resolveRel = (basePart, target) => {
    if (!target) return "";
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) || target.startsWith("//")) return "";
    if (target.startsWith("/")) return normPath(target.slice(1));
    const dir = basePart.includes("/") ? basePart.slice(0, basePart.lastIndexOf("/") + 1) : "";
    return normPath(dir + target);
  };

  const relsPathFor = (partPath) => {
    if (!partPath) return "_rels/.rels";
    const idx = partPath.lastIndexOf("/");
    if (idx < 0) return `_rels/${partPath}.rels`;
    return `${partPath.slice(0, idx)}/_rels/${partPath.slice(idx + 1)}.rels`;
  };

  const toBytes = async (blob) => {
    if (!blob) throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));
    if (blob instanceof Uint8Array) return new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength);
    if (blob instanceof ArrayBuffer) return new Uint8Array(blob);
    if (typeof blob.arrayBuffer === "function") return new Uint8Array(await blob.arrayBuffer());
    throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));
  };

  const readZipIndex = (bytes) => {
    if (bytes.length >= 8 &&
      bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0 &&
      bytes[4] === 0xA1 && bytes[5] === 0xB1 && bytes[6] === 0x1A && bytes[7] === 0xE1) {
      throw new Error(tr("此檔案已加密或為舊版格式，無法開啟。", "This file is encrypted or in an unsupported legacy format."));
    }
    if (bytes.length < 22) throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const minOff = Math.max(0, bytes.length - 65557);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        const cmtLen = dv.getUint16(i + 20, true);
        if (i + 22 + cmtLen === bytes.length) {
          eocd = i;
          break;
        }
      }
    }
    if (eocd < 0) throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));
    let totalEntries = dv.getUint16(eocd + 10, true);
    let cdSize = dv.getUint32(eocd + 12, true);
    let cdOff = dv.getUint32(eocd + 16, true);
    if (totalEntries === 0xFFFF || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) {
      if (eocd >= 20 && dv.getUint32(eocd - 20, true) === 0x07064b50) {
        const z64Off = dv.getUint32(eocd - 12, true) + dv.getUint32(eocd - 8, true) * 4294967296;
        if (z64Off >= 0 && z64Off + 56 <= bytes.length && dv.getUint32(z64Off, true) === 0x06064b50) {
          totalEntries = dv.getUint32(z64Off + 32, true) + dv.getUint32(z64Off + 36, true) * 4294967296;
          cdSize = dv.getUint32(z64Off + 40, true) + dv.getUint32(z64Off + 44, true) * 4294967296;
          cdOff = dv.getUint32(z64Off + 48, true) + dv.getUint32(z64Off + 52, true) * 4294967296;
        }
      }
    }
    if (totalEntries > MAX_ENTRIES) {
      throw new Error(tr("簡報檔案項目過多，超過安全上限。", "Archive contains too many entries."));
    }
    if (cdOff < 0 || cdSize < 0 || cdOff + cdSize > bytes.length) {
      throw new Error(tr("簡報檔案結構受損，無法開啟。", "Corrupted archive structure."));
    }
    const entries = new Map();
    const lowerMap = new Map();
    const dec = new TextDecoder("utf-8");
    let pos = cdOff;
    const end = cdOff + cdSize;
    let count = 0;
    let declaredTotal = 0;
    while (pos < end) {
      if (count >= MAX_ENTRIES) {
        throw new Error(tr("簡報檔案項目過多，超過安全上限。", "Archive contains too many entries."));
      }
      if (pos + 46 > end || dv.getUint32(pos, true) !== 0x02014b50) {
        throw new Error(tr("簡報檔案結構受損，無法開啟。", "Corrupted archive structure."));
      }
      const flags = dv.getUint16(pos + 8, true);
      const method = dv.getUint16(pos + 10, true);
      let compSize = dv.getUint32(pos + 20, true);
      let uncompSize = dv.getUint32(pos + 24, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const cmtLen = dv.getUint16(pos + 32, true);
      let localOff = dv.getUint32(pos + 42, true);
      if (pos + 46 + nameLen + extraLen + cmtLen > end) {
        throw new Error(tr("簡報檔案結構受損，無法開啟。", "Corrupted archive structure."));
      }
      const rawName = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      if (compSize === 0xFFFFFFFF || uncompSize === 0xFFFFFFFF || localOff === 0xFFFFFFFF) {
        let ep = pos + 46 + nameLen;
        const eEnd = ep + extraLen;
        while (ep + 4 <= eEnd) {
          const eid = dv.getUint16(ep, true);
          const esz = dv.getUint16(ep + 2, true);
          ep += 4;
          if (eid === 0x0001 && ep + esz <= eEnd) {
            let p64 = ep;
            if (uncompSize === 0xFFFFFFFF && p64 + 8 <= ep + esz) {
              uncompSize = dv.getUint32(p64, true) + dv.getUint32(p64 + 4, true) * 4294967296;
              p64 += 8;
            }
            if (compSize === 0xFFFFFFFF && p64 + 8 <= ep + esz) {
              compSize = dv.getUint32(p64, true) + dv.getUint32(p64 + 4, true) * 4294967296;
              p64 += 8;
            }
            if (localOff === 0xFFFFFFFF && p64 + 8 <= ep + esz) {
              localOff = dv.getUint32(p64, true) + dv.getUint32(p64 + 4, true) * 4294967296;
            }
          }
          ep += esz;
        }
      }
      pos += 46 + nameLen + extraLen + cmtLen;
      count++;
      if (uncompSize > MAX_ENTRY) {
        throw new Error(tr("簡報內單一項目過大，超過安全上限。", "Archive entry exceeds size limit."));
      }
      declaredTotal += uncompSize;
      if (declaredTotal > MAX_TOTAL) {
        throw new Error(tr("簡報解壓縮後過大，超過安全上限。", "Archive exceeds unpacked size limit."));
      }
      if (rawName.endsWith("/") || rawName.includes("..")) continue;
      const safeName = normPath(rawName);
      if (!safeName) continue;
      const meta = { name: safeName, flags, method, compSize, uncompSize, localOff };
      entries.set(safeName, meta);
      lowerMap.set(safeName.toLowerCase(), meta);
    }
    const state = { unpacked: 0 };
    const counted = new Set();
    const inflateRaw = async (comp, signal, entryName) => {
      if (typeof DecompressionStream === "undefined") {
        throw new Error(tr("此環境不支援解壓縮簡報檔案。", "DecompressionStream is not supported."));
      }
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      const reader = ds.readable.getReader();
      let writeErr = null;
      const onAbort = () => {
        reader.cancel().catch(() => {});
        writer.abort().catch(() => {});
      };
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
      const writeDone = (async () => {
        try {
          const CHUNK = 65536;
          for (let off = 0; off < comp.length; off += CHUNK) {
            if (signal && signal.aborted) break;
            await writer.write(comp.subarray(off, Math.min(off + CHUNK, comp.length)));
          }
          await writer.close();
        } catch (e) {
          writeErr = e;
        }
      })();
      const parts = [];
      let size = 0;
      const shouldCount = !counted.has(entryName);
      try {
        while (true) {
          checkAbort(signal);
          const res = await reader.read();
          if (res.done) break;
          const v = res.value;
          if (v && v.byteLength) {
            size += v.byteLength;
            if (shouldCount) state.unpacked += v.byteLength;
            if (size > MAX_ENTRY || state.unpacked > MAX_TOTAL) {
              throw new Error(tr("簡報解壓縮後過大，超過安全上限。", "Archive exceeds unpacked size limit."));
            }
            parts.push(v);
          }
        }
        checkAbort(signal);
        if (shouldCount) counted.add(entryName);
      } finally {
        if (signal) signal.removeEventListener("abort", onAbort);
        await reader.cancel().catch(() => {});
        await writer.abort().catch(() => {});
        await writeDone.catch(() => {});
      }
      if (writeErr && size === 0) throw writeErr;
      const out = new Uint8Array(size);
      let off = 0;
      for (const p of parts) {
        out.set(p, off);
        off += p.byteLength;
      }
      return out;
    };
    const getEntry = (p) => {
      const k = normPath(p);
      if (!k) return null;
      return entries.get(k) || lowerMap.get(k.toLowerCase()) || null;
    };
    const readBytes = async (p, signal) => {
      checkAbort(signal);
      const m = getEntry(p);
      if (!m) return null;
      if (m.flags & 1) {
        throw new Error(tr("此檔案已加密，無法開啟。", "Encrypted archive cannot be opened."));
      }
      if (m.localOff < 0 || m.localOff + 30 > bytes.length || dv.getUint32(m.localOff, true) !== 0x04034b50) {
        throw new Error(tr("簡報檔案結構受損，無法開啟。", "Corrupted archive entry offset."));
      }
      const lfhNameLen = dv.getUint16(m.localOff + 26, true);
      const lfhExtraLen = dv.getUint16(m.localOff + 28, true);
      const dataStart = m.localOff + 30 + lfhNameLen + lfhExtraLen;
      if (dataStart < 0 || dataStart + m.compSize > bytes.length) {
        throw new Error(tr("簡報檔案結構受損，無法開啟。", "Corrupted archive entry bounds."));
      }
      const slice = bytes.subarray(dataStart, dataStart + m.compSize);
      if (m.method === 0) {
        if (!counted.has(m.name)) {
          state.unpacked += slice.byteLength;
          counted.add(m.name);
        }
        if (slice.byteLength > MAX_ENTRY || state.unpacked > MAX_TOTAL) {
          throw new Error(tr("簡報解壓縮後過大，超過安全上限。", "Archive exceeds unpacked size limit."));
        }
        return slice.slice();
      }
      if (m.method === 8) return inflateRaw(slice, signal, m.name);
      throw new Error(tr("不支援的壓縮方式。", "Unsupported ZIP compression method."));
    };
    const readText = async (p, signal) => {
      const b = await readBytes(p, signal);
      if (!b) return null;
      return new TextDecoder("utf-8").decode(b);
    };
    return { getEntry, readBytes, readText, entries };
  };

  const ln = (el) => {
    if (!el) return "";
    if (el.localName) return el.localName;
    const t = el.tagName || el.nodeName || "";
    const i = t.indexOf(":");
    return i >= 0 ? t.slice(i + 1) : t;
  };

  const kids = (el, name) => {
    if (!el || !el.childNodes) return [];
    const out = [];
    const cn = el.childNodes;
    for (let i = 0; i < cn.length; i++) {
      const n = cn[i];
      if (n && n.nodeType === 1 && (!name || ln(n) === name)) out.push(n);
    }
    return out;
  };

  const kid = (el, name) => {
    if (!el || !el.childNodes) return null;
    const cn = el.childNodes;
    for (let i = 0; i < cn.length; i++) {
      const n = cn[i];
      if (n && n.nodeType === 1 && ln(n) === name) return n;
    }
    return null;
  };

  const findAll = (root, name) => {
    const out = [];
    if (!root) return out;
    const stack = [[root, 0]];
    while (stack.length) {
      const [cur, d] = stack.pop();
      if (d && ln(cur) === name) out.push(cur);
      if (d > MAX_DEPTH) continue;
      const cn = cur.childNodes;
      if (!cn) continue;
      for (let i = cn.length - 1; i >= 0; i--) {
        const n = cn[i];
        if (n && n.nodeType === 1) stack.push([n, d + 1]);
      }
    }
    return out;
  };

  const attr = (el, name) => {
    if (!el) return null;
    if (typeof el.getAttribute === "function") {
      const v = el.getAttribute(name);
      if (v !== null && v !== undefined) return v;
    }
    if (name.includes(":")) {
      const local = name.split(":").pop();
      const attrs = el.attributes;
      if (attrs) {
        for (let i = 0; i < attrs.length; i++) {
          const a = attrs[i];
          if (!a) continue;
          const al = a.localName || (a.name.includes(":") ? a.name.split(":").pop() : a.name);
          if (al === local && (a.name === name || (a.namespaceURI && a.namespaceURI.includes("relationships")) || a.name.includes(":"))) {
            return a.value;
          }
        }
      }
    }
    return null;
  };

  const numAttr = (el, name, def = 0) => {
    const v = attr(el, name);
    if (v === null || v === "") return def;
    const n = Number(v);
    return Number.isFinite(n) ? n : def;
  };

  const boolAttr = (el, name, def = false) => {
    const v = attr(el, name);
    if (v === null || v === "") return def;
    return v === "1" || v === "true";
  };

  const parseXml = (text) => {
    if (typeof text !== "string" || !text.trim()) return null;
    const cleaned = stripCtrl(text.replace(/^\uFEFF/, ""));
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(cleaned)) {
      throw new Error(tr("簡報包含不安全的 XML 定義。", "Unsafe XML declaration rejected."));
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleaned, "application/xml");
    const root = doc && doc.documentElement;
    if (!root || ln(root) === "parsererror" || findAll(root, "parsererror").length > 0) {
      throw new Error(tr("XML 內容受損。", "Corrupted XML content."));
    }
    return root;
  };

  const unwrapMc = (el) => {
    if (!el || ln(el) !== "AlternateContent") return el ? [el] : [];
    const choices = kids(el, "Choice");
    for (const ch of choices) {
      if (findAll(ch, "oMath").length > 0 || findAll(ch, "oMathPara").length > 0 || findAll(ch, "m").length > 0) {
        return kids(ch);
      }
    }
    const fb = kid(el, "Fallback");
    if (fb) {
      const fk = kids(fb);
      if (fk.length) return fk;
    }
    if (choices.length) return kids(choices[0]);
    return [];
  };

  const expandKids = (el) => {
    const out = [];
    for (const c of kids(el)) {
      if (ln(c) === "AlternateContent") {
        for (const u of unwrapMc(c)) out.push(u);
      } else {
        out.push(c);
      }
    }
    return out;
  };

  const rgbToHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h, s, l];
  };

  const hslToRgb = (h, s, l) => {
    h = ((h % 1) + 1) % 1;
    s = clamp(s, 0, 1);
    l = clamp(l, 0, 1);
    if (s === 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [
      Math.round(clamp(hue2rgb(h + 1 / 3), 0, 1) * 255),
      Math.round(clamp(hue2rgb(h), 0, 1) * 255),
      Math.round(clamp(hue2rgb(h - 1 / 3), 0, 1) * 255)
    ];
  };

  const hexToRgb = (hex) => {
    const h = String(hex || "").replace(/^#/, "").trim();
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return [0, 0, 0];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };

  const rgbToHex = (r, g, b) => "#" + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");

  const resolveColor = (container, theme, clrMap, phClr) => {
    if (!container) return null;
    const map = clrMap || DEF_CLR_MAP;
    const scheme = (theme && theme.clrScheme) || DEF_THEME_CLRS;
    let node = null;
    let rgb = null;
    let a = 1;
    const cList = kids(container);
    for (const c of cList) {
      const n = ln(c);
      if (n === "srgbClr") {
        rgb = hexToRgb(attr(c, "val"));
        node = c;
        break;
      }
      if (n === "scrgbClr") {
        rgb = [
          clamp(numAttr(c, "r", 0) / 100000, 0, 1) * 255,
          clamp(numAttr(c, "g", 0) / 100000, 0, 1) * 255,
          clamp(numAttr(c, "b", 0) / 100000, 0, 1) * 255
        ];
        node = c;
        break;
      }
      if (n === "hslClr") {
        rgb = hslToRgb(
          numAttr(c, "hue", 0) / 21600000,
          numAttr(c, "sat", 0) / 100000,
          numAttr(c, "lum", 0) / 100000
        );
        node = c;
        break;
      }
      if (n === "sysClr") {
        const hex = attr(c, "lastClr") || SYS_CLR[attr(c, "val")] || "000000";
        rgb = hexToRgb(hex);
        node = c;
        break;
      }
      if (n === "prstClr") {
        const hex = PRST_CLR[attr(c, "val")] || "000000";
        rgb = hexToRgb(hex);
        node = c;
        break;
      }
      if (n === "schemeClr") {
        const val = attr(c, "val") || "";
        if (val === "phClr" && phClr) {
          rgb = hexToRgb(phClr.hex);
          a = phClr.a;
        } else {
          const mapped = map[val] || val;
          const hex = scheme[mapped] || scheme[val] || DEF_THEME_CLRS[mapped] || "000000";
          rgb = hexToRgb(hex);
        }
        node = c;
        break;
      }
    }
    if (!node || !rgb) return null;
    let [r, g, b] = rgb;
    for (const mod of kids(node)) {
      const mn = ln(mod);
      const val = numAttr(mod, "val", 0);
      if (mn === "alpha") a = clamp(val / 100000, 0, 1);
      else if (mn === "alphaMod") a = clamp(a * (val / 100000), 0, 1);
      else if (mn === "alphaOff") a = clamp(a + val / 100000, 0, 1);
      else if (mn === "tint") {
        const f = clamp(val / 100000, 0, 1);
        r = r * f + 255 * (1 - f);
        g = g * f + 255 * (1 - f);
        b = b * f + 255 * (1 - f);
      } else if (mn === "shade") {
        const f = clamp(val / 100000, 0, 1);
        r *= f; g *= f; b *= f;
      } else if (mn === "lumMod" || mn === "lumOff" || mn === "lum" || mn === "satMod" || mn === "satOff" || mn === "sat" || mn === "hueMod" || mn === "hueOff" || mn === "hue" || mn === "comp") {
        let [h, s, l] = rgbToHsl(r, g, b);
        if (mn === "lumMod") l = clamp(l * (val / 100000), 0, 1);
        else if (mn === "lumOff") l = clamp(l + val / 100000, 0, 1);
        else if (mn === "lum") l = clamp(val / 100000, 0, 1);
        else if (mn === "satMod") s = clamp(s * (val / 100000), 0, 1);
        else if (mn === "satOff") s = clamp(s + val / 100000, 0, 1);
        else if (mn === "sat") s = clamp(val / 100000, 0, 1);
        else if (mn === "hueMod") h = (h * (val / 100000)) % 1;
        else if (mn === "hueOff") h = (h + val / 21600000) % 1;
        else if (mn === "hue") h = (val / 21600000) % 1;
        else if (mn === "comp") h = (h + 0.5) % 1;
        [r, g, b] = hslToRgb(h, s, l);
      } else if (mn === "inv") {
        r = 255 - r; g = 255 - g; b = 255 - b;
      } else if (mn === "gray") {
        const gr = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = gr; g = gr; b = gr;
      }
    }
    return { hex: rgbToHex(r, g, b), a: clamp(a, 0, 1) };
  };

  const avgPatternColor = (pattEl, theme, clrMap, phClr) => {
    const fg = resolveColor(kid(pattEl, "fgClr"), theme, clrMap, phClr) || { hex: "#000000", a: 1 };
    const bg = resolveColor(kid(pattEl, "bgClr"), theme, clrMap, phClr) || { hex: "#ffffff", a: 1 };
    const prst = attr(pattEl, "prst") || "";
    let f = 0.5;
    const pm = /^pct(\d+)$/.exec(prst);
    if (pm) f = clamp(Number(pm[1]) / 100, 0, 1);
    else if (prst.startsWith("lt") || prst.includes("Nar")) f = 0.25;
    else if (prst.startsWith("dk") || prst.includes("Wd")) f = 0.7;
    const [fr, fg2, fb] = hexToRgb(fg.hex);
    const [br, bg2, bb] = hexToRgb(bg.hex);
    return {
      hex: rgbToHex(fr * f + br * (1 - f), fg2 * f + bg2 * (1 - f), fb * f + bb * (1 - f)),
      a: clamp(fg.a * f + bg.a * (1 - f), 0, 1)
    };
  };

  const parseRels = async (zip, partPath, signal) => {
    const rp = relsPathFor(partPath);
    const map = new Map();
    const byType = new Map();
    let txt = null;
    try {
      txt = await zip.readText(rp, signal);
    } catch {
      return { map, byType };
    }
    if (!txt) return { map, byType };
    let root = null;
    try {
      root = parseXml(txt);
    } catch {
      return { map, byType };
    }
    for (const rel of kids(root, "Relationship")) {
      const id = attr(rel, "Id") || "";
      const type = attr(rel, "Type") || "";
      const target = attr(rel, "Target") || "";
      const mode = attr(rel, "TargetMode") || "";
      const external = mode.toLowerCase() === "external" || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target);
      const resolved = external ? "" : resolveRel(partPath, target);
      const rec = { id, type, target: resolved, external };
      if (id) map.set(id, rec);
      const shortType = type.includes("/") ? type.slice(type.lastIndexOf("/") + 1) : type;
      if (!byType.has(shortType)) byType.set(shortType, []);
      byType.get(shortType).push(rec);
    }
    return { map, byType };
  };

  const parseContentTypes = async (zip, signal) => {
    const defaults = new Map();
    const overrides = new Map();
    const txt = await zip.readText("[Content_Types].xml", signal);
    if (!txt) return null;
    const root = parseXml(txt);
    for (const c of kids(root)) {
      const n = ln(c);
      if (n === "Default") {
        const ext = (attr(c, "Extension") || "").toLowerCase();
        const ct = attr(c, "ContentType") || "";
        if (ext && ct) defaults.set(ext, ct);
      } else if (n === "Override") {
        const pn = normPath(attr(c, "PartName") || "").toLowerCase();
        const ct = attr(c, "ContentType") || "";
        if (pn && ct) overrides.set(pn, ct);
      }
    }
    const getMime = (partPath) => {
      const p = normPath(partPath).toLowerCase();
      if (overrides.has(p)) return overrides.get(p);
      const dot = p.lastIndexOf(".");
      const ext = dot >= 0 ? p.slice(dot + 1) : "";
      return defaults.get(ext) || MIME_BY_EXT[ext] || "application/octet-stream";
    };
    return { getMime, overrides, defaults };
  };

  const parseTheme = async (zip, themePath, signal) => {
    const theme = {
      clrScheme: { ...DEF_THEME_CLRS },
      majorLatin: "Calibri",
      minorLatin: "Calibri",
      majorEa: "",
      minorEa: "",
      fillStyleLst: [],
      bgFillStyleLst: [],
      lnStyleLst: [],
      effectStyleLst: []
    };
    if (!themePath) return theme;
    let txt = null;
    try {
      txt = await zip.readText(themePath, signal);
    } catch {
      return theme;
    }
    if (!txt) return theme;
    let root = null;
    try {
      root = parseXml(txt);
    } catch {
      return theme;
    }
    const elms = kid(root, "themeElements");
    if (!elms) return theme;
    const cs = kid(elms, "clrScheme");
    if (cs) {
      for (const c of kids(cs)) {
        const name = ln(c);
        const col = resolveColor(c, theme, DEF_CLR_MAP, null);
        if (col) theme.clrScheme[name] = col.hex.slice(1);
      }
    }
    const fs = kid(elms, "fontScheme");
    if (fs) {
      const pickEa = (grp) => {
        if (!grp) return "";
        const ea = kid(grp, "ea");
        if (ea && attr(ea, "typeface")) return attr(ea, "typeface");
        for (const f of kids(grp, "font")) {
          const sc = attr(f, "script");
          if (sc === "Hant" || sc === "Hans" || sc === "Jpan" || sc === "Hang") {
            const tf = attr(f, "typeface");
            if (tf) return tf;
          }
        }
        return "";
      };
      const mj = kid(fs, "majorFont");
      if (mj) {
        const l = kid(mj, "latin");
        if (l && attr(l, "typeface")) theme.majorLatin = attr(l, "typeface");
        theme.majorEa = pickEa(mj);
      }
      const mn = kid(fs, "minorFont");
      if (mn) {
        const l = kid(mn, "latin");
        if (l && attr(l, "typeface")) theme.minorLatin = attr(l, "typeface");
        theme.minorEa = pickEa(mn);
      }
    }
    const fmtSch = kid(elms, "fmtScheme");
    if (fmtSch) {
      const fl = kid(fmtSch, "fillStyleLst");
      if (fl) theme.fillStyleLst = kids(fl);
      const bfl = kid(fmtSch, "bgFillStyleLst");
      if (bfl) theme.bgFillStyleLst = kids(bfl);
      const ll = kid(fmtSch, "lnStyleLst");
      if (ll) theme.lnStyleLst = kids(ll);
      const efl = kid(fmtSch, "effectStyleLst");
      if (efl) theme.effectStyleLst = kids(efl);
    }
    return theme;
  };

  const parseClrMap = (el, base) => {
    const out = { ...(base || DEF_CLR_MAP) };
    if (!el) return out;
    const keys = Object.keys(DEF_CLR_MAP);
    for (const k of keys) {
      const v = attr(el, k);
      if (v) out[k] = v;
    }
    return out;
  };

  const resolveThemeFont = (tf, theme, isEa) => {
    if (!tf) return "";
    if (tf === "+mj-lt") return theme.majorLatin;
    if (tf === "+mn-lt") return theme.minorLatin;
    if (tf === "+mj-ea") return theme.majorEa || "";
    if (tf === "+mn-ea") return theme.minorEa || "";
    if (tf === "+mj-cs") return isEa ? theme.majorEa : theme.majorLatin;
    if (tf === "+mn-cs") return isEa ? theme.minorEa : theme.minorLatin;
    return tf;
  };

  const parseXfrm = (xfrmEl) => {
    if (!xfrmEl) return null;
    const off = kid(xfrmEl, "off");
    const ext = kid(xfrmEl, "ext");
    const chOff = kid(xfrmEl, "chOff");
    const chExt = kid(xfrmEl, "chExt");
    return {
      x: off ? numAttr(off, "x", 0) / EMU : null,
      y: off ? numAttr(off, "y", 0) / EMU : null,
      w: ext ? numAttr(ext, "cx", 0) / EMU : null,
      h: ext ? numAttr(ext, "cy", 0) / EMU : null,
      chX: chOff ? numAttr(chOff, "x", 0) / EMU : 0,
      chY: chOff ? numAttr(chOff, "y", 0) / EMU : 0,
      chW: chExt ? numAttr(chExt, "cx", 0) / EMU : 0,
      chH: chExt ? numAttr(chExt, "cy", 0) / EMU : 0,
      rot: numAttr(xfrmEl, "rot", 0) / 60000,
      flipH: boolAttr(xfrmEl, "flipH", false),
      flipV: boolAttr(xfrmEl, "flipV", false)
    };
  };

  const matMul = (m1, m2) => [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
  ];

  const matTranslate = (tx, ty) => [1, 0, 0, 1, tx, ty];
  const matScale = (sx, sy) => [sx, 0, 0, sy, 0, 0];
  const matRotate = (deg) => {
    const r = (deg * Math.PI) / 180;
    const c = Math.cos(r), s = Math.sin(r);
    return [c, s, -s, c, 0, 0];
  };

  const applyMat = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  const boxToSlideRect = (m, x, y, w, h) => {
    const pts = [
      applyMat(m, x, y),
      applyMat(m, x + w, y),
      applyMat(m, x + w, y + h),
      applyMat(m, x, y + h)
    ];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of pts) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    return {
      x: Math.round(finite(minX, 0) * 100) / 100,
      y: Math.round(finite(minY, 0) * 100) / 100,
      w: Math.round(Math.max(0, finite(maxX - minX, 0)) * 100) / 100,
      h: Math.round(Math.max(0, finite(maxY - minY, 0)) * 100) / 100
    };
  };

  const shapeTransform = (xf) => {
    const x = xf.x || 0, y = xf.y || 0, w = Math.max(0, xf.w || 0), h = Math.max(0, xf.h || 0);
    const sx = xf.flipH ? -1 : 1, sy = xf.flipV ? -1 : 1;
    let m = matTranslate(x + w / 2, y + h / 2);
    const ops = [];
    if (xf.rot || xf.flipH || xf.flipV) {
      ops.push(`translate(${fmt(x + w / 2)},${fmt(y + h / 2)})`);
      if (xf.rot) {
        m = matMul(m, matRotate(xf.rot));
        ops.push(`rotate(${fmt(xf.rot)})`);
      }
      if (xf.flipH || xf.flipV) {
        m = matMul(m, matScale(sx, sy));
        ops.push(`scale(${sx},${sy})`);
      }
      m = matMul(m, matTranslate(-w / 2, -h / 2));
      ops.push(`translate(${fmt(-w / 2)},${fmt(-h / 2)})`);
    } else {
      m = matTranslate(x, y);
      if (x || y) ops.push(`translate(${fmt(x)},${fmt(y)})`);
    }
    return { str: ops.join(" "), mat: m };
  };

  const groupTransform = (xf) => {
    const x = xf.x || 0, y = xf.y || 0, w = Math.max(0, xf.w || 0), h = Math.max(0, xf.h || 0);
    const scX = xf.chW > 0 && w > 0 ? w / xf.chW : 1;
    const scY = xf.chH > 0 && h > 0 ? h / xf.chH : 1;
    const sx = xf.flipH ? -1 : 1, sy = xf.flipV ? -1 : 1;
    let m = matTranslate(x + w / 2, y + h / 2);
    const ops = [`translate(${fmt(x + w / 2)},${fmt(y + h / 2)})`];
    if (xf.rot) {
      m = matMul(m, matRotate(xf.rot));
      ops.push(`rotate(${fmt(xf.rot)})`);
    }
    if (xf.flipH || xf.flipV) {
      m = matMul(m, matScale(sx, sy));
      ops.push(`scale(${sx},${sy})`);
    }
    m = matMul(m, matTranslate(-w / 2, -h / 2));
    ops.push(`translate(${fmt(-w / 2)},${fmt(-h / 2)})`);
    if (Math.abs(scX - 1) > 1e-4 || Math.abs(scY - 1) > 1e-4) {
      m = matMul(m, matScale(scX, scY));
      ops.push(`scale(${fmt(scX)},${fmt(scY)})`);
    }
    if (xf.chX || xf.chY) {
      m = matMul(m, matTranslate(-xf.chX, -xf.chY));
      ops.push(`translate(${fmt(-xf.chX)},${fmt(-xf.chY)})`);
    }
    return { str: ops.join(" "), mat: m };
  };

  const parsePh = (spEl) => {
    const nv = kid(spEl, "nvSpPr") || kid(spEl, "nvPicPr") || kid(spEl, "nvGraphicFramePr");
    const nvPr = nv && kid(nv, "nvPr");
    const ph = nvPr && kid(nvPr, "ph");
    if (!ph) return null;
    return {
      type: attr(ph, "type") || "",
      idx: attr(ph, "idx") || ""
    };
  };

  const indexPlaceholders = (spTree) => {
    const byIdx = new Map();
    const byType = new Map();
    const byTypeIdx = new Map();
    const nonPh = [];
    if (!spTree) return { byIdx, byType, byTypeIdx, nonPh };
    for (const c of expandKids(spTree)) {
      const n = ln(c);
      if (n !== "sp" && n !== "pic" && n !== "grpSp" && n !== "cxnSp" && n !== "graphicFrame") continue;
      const ph = parsePh(c);
      if (ph) {
        if (ph.type && ph.idx) byTypeIdx.set(`${ph.type}|${ph.idx}`, c);
        if (ph.idx && !byIdx.has(ph.idx)) byIdx.set(ph.idx, c);
        if (ph.type && !byType.has(ph.type)) byType.set(ph.type, c);
      } else {
        nonPh.push(c);
      }
    }
    return { byIdx, byType, byTypeIdx, nonPh };
  };

  const findPlaceholder = (phIndex, ph) => {
    if (!phIndex || !ph) return null;
    if (ph.type && ph.idx && phIndex.byTypeIdx.has(`${ph.type}|${ph.idx}`)) {
      return phIndex.byTypeIdx.get(`${ph.type}|${ph.idx}`);
    }
    if (ph.idx && phIndex.byIdx.has(ph.idx)) return phIndex.byIdx.get(ph.idx);
    if (ph.type && phIndex.byType.has(ph.type)) return phIndex.byType.get(ph.type);
    if (ph.type === "ctrTitle" && phIndex.byType.has("title")) return phIndex.byType.get("title");
    if ((ph.type === "subTitle" || ph.type === "obj" || !ph.type) && phIndex.byType.has("body")) {
      return phIndex.byType.get("body");
    }
    return null;
  };

  const readAdjs = (geomEl) => {
    const out = {};
    const avLst = geomEl && kid(geomEl, "avLst");
    if (!avLst) return out;
    for (const gd of kids(avLst, "gd")) {
      const name = attr(gd, "name");
      const fmla = attr(gd, "fmla") || "";
      const m = /^val\s+(-?\d+(?:\.\d+)?)$/.exec(fmla.trim());
      if (name && m) out[name] = Number(m[1]);
    }
    return out;
  };

  const regPoly = (cx, cy, rx, ry, sides, startDeg = -90) => {
    let d = "";
    for (let i = 0; i < sides; i++) {
      const a = ((startDeg + (i * 360) / sides) * Math.PI) / 180;
      d += `${i === 0 ? "M" : "L"}${fmt(cx + rx * Math.cos(a))},${fmt(cy + ry * Math.sin(a))} `;
    }
    return d + "Z";
  };

  const starPoly = (w, h, pts, innerRatio) => {
    const cx = w / 2, cy = h / 2, rx = w / 2, ry = h / 2;
    const ir = clamp(innerRatio, 0.05, 0.95);
    let d = "";
    for (let i = 0; i < pts * 2; i++) {
      const a = ((-90 + (i * 180) / pts) * Math.PI) / 180;
      const r = i % 2 === 0 ? 1 : ir;
      d += `${i === 0 ? "M" : "L"}${fmt(cx + rx * r * Math.cos(a))},${fmt(cy + ry * r * Math.sin(a))} `;
    }
    return d + "Z";
  };

  const roundRectPath = (w, h, rTL, rTR, rBR, rBL) => {
    const tl = clamp(rTL, 0, Math.min(w, h) / 2);
    const tr2 = clamp(rTR, 0, Math.min(w, h) / 2);
    const br = clamp(rBR, 0, Math.min(w, h) / 2);
    const bl = clamp(rBL, 0, Math.min(w, h) / 2);
    return `M${fmt(tl)},0 L${fmt(w - tr2)},0 ` +
      (tr2 ? `A${fmt(tr2)},${fmt(tr2)} 0 0 1 ${fmt(w)},${fmt(tr2)} ` : "") +
      `L${fmt(w)},${fmt(h - br)} ` +
      (br ? `A${fmt(br)},${fmt(br)} 0 0 1 ${fmt(w - br)},${fmt(h)} ` : "") +
      `L${fmt(bl)},${fmt(h)} ` +
      (bl ? `A${fmt(bl)},${fmt(bl)} 0 0 1 0,${fmt(h - bl)} ` : "") +
      `L0,${fmt(tl)} ` +
      (tl ? `A${fmt(tl)},${fmt(tl)} 0 0 1 ${fmt(tl)},0 ` : "") + "Z";
  };

  const presetPath = (prst, w, h, adjs) => {
    const ss = Math.min(w, h);
    const adj = (k, def) => (adjs && k in adjs ? adjs[k] : def) / 100000;
    const rectD = `M0,0 L${fmt(w)},0 L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z`;
    switch (prst) {
      case "rect":
      case "flowChartProcess":
        return { d: rectD };
      case "roundRect":
      case "flowChartAlternateProcess": {
        const r = clamp(adj("adj", 16667), 0, 0.5) * ss;
        return { d: roundRectPath(w, h, r, r, r, r) };
      }
      case "round1Rect": {
        const r = clamp(adj("adj", 16667), 0, 0.5) * ss;
        return { d: roundRectPath(w, h, 0, r, 0, 0) };
      }
      case "round2SameRect": {
        const r1 = clamp(adj("adj1", 16667), 0, 0.5) * ss;
        const r2 = clamp(adj("adj2", 0), 0, 0.5) * ss;
        return { d: roundRectPath(w, h, r1, r1, r2, r2) };
      }
      case "round2DiagRect": {
        const r1 = clamp(adj("adj1", 16667), 0, 0.5) * ss;
        const r2 = clamp(adj("adj2", 0), 0, 0.5) * ss;
        return { d: roundRectPath(w, h, r1, r2, r1, r2) };
      }
      case "snip1Rect": {
        const s = clamp(adj("adj", 16667), 0, 0.5) * ss;
        return { d: `M0,0 L${fmt(w - s)},0 L${fmt(w)},${fmt(s)} L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "snip2SameRect": {
        const s1 = clamp(adj("adj1", 16667), 0, 0.5) * ss;
        const s2 = clamp(adj("adj2", 0), 0, 0.5) * ss;
        return { d: `M${fmt(s1)},0 L${fmt(w - s1)},0 L${fmt(w)},${fmt(s1)} L${fmt(w)},${fmt(h - s2)} L${fmt(w - s2)},${fmt(h)} L${fmt(s2)},${fmt(h)} L0,${fmt(h - s2)} L0,${fmt(s1)} Z` };
      }
      case "snip2DiagRect": {
        const s1 = clamp(adj("adj1", 16667), 0, 0.5) * ss;
        const s2 = clamp(adj("adj2", 0), 0, 0.5) * ss;
        return { d: `M${fmt(s1)},0 L${fmt(w - s2)},0 L${fmt(w)},${fmt(s2)} L${fmt(w)},${fmt(h - s1)} L${fmt(w - s1)},${fmt(h)} L${fmt(s2)},${fmt(h)} L0,${fmt(h - s2)} L0,${fmt(s1)} Z` };
      }
      case "snipRoundRect": {
        const r = clamp(adj("adj1", 16667), 0, 0.5) * ss;
        const s = clamp(adj("adj2", 16667), 0, 0.5) * ss;
        return { d: `M${fmt(r)},0 L${fmt(w - s)},0 L${fmt(w)},${fmt(s)} L${fmt(w)},${fmt(h)} L0,${fmt(h)} L0,${fmt(r)} A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(r)},0 Z` };
      }
      case "ellipse":
      case "flowChartConnector": {
        const rx = w / 2, ry = h / 2;
        return { d: `M${fmt(rx)},0 A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},${fmt(h)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},0 Z` };
      }
      case "triangle": {
        const ax = clamp(adj("adj", 50000), 0, 1) * w;
        return { d: `M${fmt(ax)},0 L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "rtTriangle":
        return { d: `M0,0 L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z` };
      case "parallelogram":
      case "flowChartInputOutput": {
        const dx = clamp(adj("adj", 25000), 0, 1) * ss;
        const s = Math.min(dx, w * 0.49);
        return { d: `M${fmt(s)},0 L${fmt(w)},0 L${fmt(w - s)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "trapezoid":
      case "flowChartManualOperation": {
        const dx = clamp(adj("adj", 25000), 0, 0.5) * ss;
        const s = Math.min(dx, w * 0.49);
        return { d: `M${fmt(s)},0 L${fmt(w - s)},0 L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "diamond":
      case "flowChartDecision":
        return { d: `M${fmt(w / 2)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(w / 2)},${fmt(h)} L0,${fmt(h / 2)} Z` };
      case "pentagon":
        return { d: regPoly(w / 2, h / 2, w / 2, h / 2, 5, -90) };
      case "hexagon":
      case "flowChartPreparation": {
        const dx = Math.min(clamp(adj("adj", 25000), 0, 0.5) * ss, w / 2);
        return { d: `M${fmt(dx)},0 L${fmt(w - dx)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(w - dx)},${fmt(h)} L${fmt(dx)},${fmt(h)} L0,${fmt(h / 2)} Z` };
      }
      case "heptagon":
        return { d: regPoly(w / 2, h / 2, w / 2, h / 2, 7, -90) };
      case "octagon": {
        const dx = clamp(adj("adj", 29289), 0, 0.5) * ss;
        return { d: `M${fmt(dx)},0 L${fmt(w - dx)},0 L${fmt(w)},${fmt(dx)} L${fmt(w)},${fmt(h - dx)} L${fmt(w - dx)},${fmt(h)} L${fmt(dx)},${fmt(h)} L0,${fmt(h - dx)} L0,${fmt(dx)} Z` };
      }
      case "decagon":
        return { d: regPoly(w / 2, h / 2, w / 2, h / 2, 10, -90) };
      case "dodecagon":
        return { d: regPoly(w / 2, h / 2, w / 2, h / 2, 12, -75) };
      case "star4":
        return { d: starPoly(w, h, 4, adj("adj", 12500) * 2) };
      case "star5":
        return { d: starPoly(w, h, 5, adj("adj", 19098) * 2) };
      case "star6":
        return { d: starPoly(w, h, 6, adj("adj", 28868) * 2) };
      case "star7":
        return { d: starPoly(w, h, 7, adj("adj", 34601) * 2) };
      case "star8":
        return { d: starPoly(w, h, 8, adj("adj", 37500) * 2) };
      case "star10":
        return { d: starPoly(w, h, 10, adj("adj", 42533) * 2) };
      case "star12":
        return { d: starPoly(w, h, 12, adj("adj", 37500) * 2) };
      case "star16":
        return { d: starPoly(w, h, 16, adj("adj", 37500) * 2) };
      case "star24":
        return { d: starPoly(w, h, 24, adj("adj", 37500) * 2) };
      case "star32":
        return { d: starPoly(w, h, 32, adj("adj", 37500) * 2) };
      case "rightArrow": {
        const sh = clamp(adj("adj1", 50000), 0, 1) * h;
        const hw = Math.min(w, clamp(adj("adj2", 50000), 0, 2) * ss);
        const y1 = (h - sh) / 2, y2 = h - y1, x1 = w - hw;
        return { d: `M0,${fmt(y1)} L${fmt(x1)},${fmt(y1)} L${fmt(x1)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(x1)},${fmt(h)} L${fmt(x1)},${fmt(y2)} L0,${fmt(y2)} Z` };
      }
      case "leftArrow": {
        const sh = clamp(adj("adj1", 50000), 0, 1) * h;
        const hw = Math.min(w, clamp(adj("adj2", 50000), 0, 2) * ss);
        const y1 = (h - sh) / 2, y2 = h - y1;
        return { d: `M0,${fmt(h / 2)} L${fmt(hw)},0 L${fmt(hw)},${fmt(y1)} L${fmt(w)},${fmt(y1)} L${fmt(w)},${fmt(y2)} L${fmt(hw)},${fmt(y2)} L${fmt(hw)},${fmt(h)} Z` };
      }
      case "upArrow": {
        const sw = clamp(adj("adj1", 50000), 0, 1) * w;
        const hh = Math.min(h, clamp(adj("adj2", 50000), 0, 2) * ss);
        const x1 = (w - sw) / 2, x2 = w - x1;
        return { d: `M${fmt(w / 2)},0 L${fmt(w)},${fmt(hh)} L${fmt(x2)},${fmt(hh)} L${fmt(x2)},${fmt(h)} L${fmt(x1)},${fmt(h)} L${fmt(x1)},${fmt(hh)} L0,${fmt(hh)} Z` };
      }
      case "downArrow": {
        const sw = clamp(adj("adj1", 50000), 0, 1) * w;
        const hh = Math.min(h, clamp(adj("adj2", 50000), 0, 2) * ss);
        const x1 = (w - sw) / 2, x2 = w - x1, y1 = h - hh;
        return { d: `M${fmt(x1)},0 L${fmt(x2)},0 L${fmt(x2)},${fmt(y1)} L${fmt(w)},${fmt(y1)} L${fmt(w / 2)},${fmt(h)} L0,${fmt(y1)} L${fmt(x1)},${fmt(y1)} Z` };
      }
      case "leftRightArrow": {
        const sh = clamp(adj("adj1", 50000), 0, 1) * h;
        const hw = Math.min(w / 2, clamp(adj("adj2", 50000), 0, 1) * ss);
        const y1 = (h - sh) / 2, y2 = h - y1;
        return { d: `M0,${fmt(h / 2)} L${fmt(hw)},0 L${fmt(hw)},${fmt(y1)} L${fmt(w - hw)},${fmt(y1)} L${fmt(w - hw)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(w - hw)},${fmt(h)} L${fmt(w - hw)},${fmt(y2)} L${fmt(hw)},${fmt(y2)} L${fmt(hw)},${fmt(h)} Z` };
      }
      case "upDownArrow": {
        const sw = clamp(adj("adj1", 50000), 0, 1) * w;
        const hh = Math.min(h / 2, clamp(adj("adj2", 50000), 0, 1) * ss);
        const x1 = (w - sw) / 2, x2 = w - x1;
        return { d: `M${fmt(w / 2)},0 L${fmt(w)},${fmt(hh)} L${fmt(x2)},${fmt(hh)} L${fmt(x2)},${fmt(h - hh)} L${fmt(w)},${fmt(h - hh)} L${fmt(w / 2)},${fmt(h)} L0,${fmt(h - hh)} L${fmt(x1)},${fmt(h - hh)} L${fmt(x1)},${fmt(hh)} L0,${fmt(hh)} Z` };
      }
      case "quadArrow": {
        const t = clamp(adj("adj1", 22500), 0.05, 0.45) * ss;
        const a = clamp(adj("adj3", 22500), 0.05, 0.45) * ss;
        const cx = w / 2, cy = h / 2, ht = t / 2;
        return {
          d: `M${fmt(cx)},0 L${fmt(cx + t)},${fmt(a)} L${fmt(cx + ht)},${fmt(a)} L${fmt(cx + ht)},${fmt(cy - ht)} ` +
            `L${fmt(w - a)},${fmt(cy - ht)} L${fmt(w - a)},${fmt(cy - t)} L${fmt(w)},${fmt(cy)} L${fmt(w - a)},${fmt(cy + t)} L${fmt(w - a)},${fmt(cy + ht)} ` +
            `L${fmt(cx + ht)},${fmt(cy + ht)} L${fmt(cx + ht)},${fmt(h - a)} L${fmt(cx + t)},${fmt(h - a)} L${fmt(cx)},${fmt(h)} L${fmt(cx - t)},${fmt(h - a)} L${fmt(cx - ht)},${fmt(h - a)} ` +
            `L${fmt(cx - ht)},${fmt(cy + ht)} L${fmt(a)},${fmt(cy + ht)} L${fmt(a)},${fmt(cy + t)} L0,${fmt(cy)} L${fmt(a)},${fmt(cy - t)} L${fmt(a)},${fmt(cy - ht)} ` +
            `L${fmt(cx - ht)},${fmt(cy - ht)} L${fmt(cx - ht)},${fmt(a)} L${fmt(cx - t)},${fmt(a)} Z`
        };
      }
      case "chevron": {
        const dx = Math.min(w * 0.9, clamp(adj("adj", 50000), 0, 1) * ss);
        return { d: `M0,0 L${fmt(w - dx)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(w - dx)},${fmt(h)} L0,${fmt(h)} L${fmt(dx)},${fmt(h / 2)} Z` };
      }
      case "homePlate": {
        const dx = Math.min(w, clamp(adj("adj", 50000), 0, 1) * ss);
        return { d: `M0,0 L${fmt(w - dx)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(w - dx)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "notchedRightArrow": {
        const sh = clamp(adj("adj1", 50000), 0, 1) * h;
        const hw = Math.min(w * 0.8, clamp(adj("adj2", 50000), 0, 1) * ss);
        const y1 = (h - sh) / 2, y2 = h - y1, x1 = w - hw;
        return { d: `M0,${fmt(y1)} L${fmt(x1)},${fmt(y1)} L${fmt(x1)},0 L${fmt(w)},${fmt(h / 2)} L${fmt(x1)},${fmt(h)} L${fmt(x1)},${fmt(y2)} L0,${fmt(y2)} L${fmt(hw * 0.4)},${fmt(h / 2)} Z` };
      }
      case "plus":
      case "mathPlus": {
        const t = clamp(adj("adj", 25000), 0.05, 0.5) * ss;
        const x1 = (w - t) / 2, x2 = w - x1, y1 = (h - t) / 2, y2 = h - y1;
        return { d: `M${fmt(x1)},0 L${fmt(x2)},0 L${fmt(x2)},${fmt(y1)} L${fmt(w)},${fmt(y1)} L${fmt(w)},${fmt(y2)} L${fmt(x2)},${fmt(y2)} L${fmt(x2)},${fmt(h)} L${fmt(x1)},${fmt(h)} L${fmt(x1)},${fmt(y2)} L0,${fmt(y2)} L0,${fmt(y1)} L${fmt(x1)},${fmt(y1)} Z` };
      }
      case "mathMinus": {
        const t = clamp(adj("adj", 23520), 0.05, 0.8) * h;
        const y1 = (h - t) / 2;
        return { d: `M0,${fmt(y1)} L${fmt(w)},${fmt(y1)} L${fmt(w)},${fmt(h - y1)} L0,${fmt(h - y1)} Z` };
      }
      case "mathEqual": {
        const t = clamp(adj("adj1", 23520), 0.05, 0.4) * h;
        const g = clamp(adj("adj2", 11760), 0.02, 0.4) * h;
        const y1 = h / 2 - g / 2 - t, y2 = h / 2 + g / 2;
        return { d: `M0,${fmt(y1)} L${fmt(w)},${fmt(y1)} L${fmt(w)},${fmt(y1 + t)} L0,${fmt(y1 + t)} Z M0,${fmt(y2)} L${fmt(w)},${fmt(y2)} L${fmt(w)},${fmt(y2 + t)} L0,${fmt(y2 + t)} Z` };
      }
      case "mathMultiply": {
        const t = clamp(adj("adj", 23520), 0.05, 0.4) * ss * 0.7;
        const cx = w / 2, cy = h / 2;
        return { d: `M${fmt(t)},0 L${fmt(cx)},${fmt(cy - t)} L${fmt(w - t)},0 L${fmt(w)},${fmt(t)} L${fmt(cx + t)},${fmt(cy)} L${fmt(w)},${fmt(h - t)} L${fmt(w - t)},${fmt(h)} L${fmt(cx)},${fmt(cy + t)} L${fmt(t)},${fmt(h)} L0,${fmt(h - t)} L${fmt(cx - t)},${fmt(cy)} L0,${fmt(t)} Z` };
      }
      case "donut": {
        const t = clamp(adj("adj", 25000), 0.01, 0.49) * ss;
        const rx = w / 2, ry = h / 2, irx = Math.max(0.1, rx - t), iry = Math.max(0.1, ry - t);
        return {
          d: `M${fmt(rx)},0 A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},${fmt(h)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},0 Z ` +
            `M${fmt(rx)},${fmt(ry - iry)} A${fmt(irx)},${fmt(iry)} 0 1 0 ${fmt(rx)},${fmt(ry + iry)} A${fmt(irx)},${fmt(iry)} 0 1 0 ${fmt(rx)},${fmt(ry - iry)} Z`,
          evenOdd: true
        };
      }
      case "frame": {
        const t = clamp(adj("adj1", 12500), 0.01, 0.49) * ss;
        return {
          d: `${rectD} M${fmt(t)},${fmt(t)} L${fmt(t)},${fmt(h - t)} L${fmt(w - t)},${fmt(h - t)} L${fmt(w - t)},${fmt(t)} Z`,
          evenOdd: true
        };
      }
      case "halfFrame": {
        const t1 = clamp(adj("adj1", 33333), 0.05, 0.9) * ss;
        const t2 = clamp(adj("adj2", 33333), 0.05, 0.9) * ss;
        return { d: `M0,0 L${fmt(w)},0 L${fmt(w - t2)},${fmt(t1)} L${fmt(t2)},${fmt(t1)} L${fmt(t2)},${fmt(h - t1)} L0,${fmt(h)} Z` };
      }
      case "corner": {
        const t1 = clamp(adj("adj1", 50000), 0.05, 0.95) * ss;
        const t2 = clamp(adj("adj2", 50000), 0.05, 0.95) * ss;
        return { d: `M0,0 L${fmt(t2)},0 L${fmt(t2)},${fmt(h - t1)} L${fmt(w)},${fmt(h - t1)} L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "plaque": {
        const r = clamp(adj("adj", 16667), 0, 0.5) * ss;
        return {
          d: `M${fmt(r)},0 L${fmt(w - r)},0 A${fmt(r)},${fmt(r)} 0 0 0 ${fmt(w)},${fmt(r)} L${fmt(w)},${fmt(h - r)} ` +
            `A${fmt(r)},${fmt(r)} 0 0 0 ${fmt(w - r)},${fmt(h)} L${fmt(r)},${fmt(h)} A${fmt(r)},${fmt(r)} 0 0 0 0,${fmt(h - r)} ` +
            `L0,${fmt(r)} A${fmt(r)},${fmt(r)} 0 0 0 ${fmt(r)},0 Z`
        };
      }
      case "can":
      case "flowChartMagneticDisk": {
        const ry = clamp(adj("adj", 25000), 0.05, 0.45) * ss * 0.5;
        const rx = w / 2;
        return {
          d: `M0,${fmt(ry)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(w)},${fmt(ry)} L${fmt(w)},${fmt(h - ry)} ` +
            `A${fmt(rx)},${fmt(ry)} 0 1 1 0,${fmt(h - ry)} Z M0,${fmt(ry)} A${fmt(rx)},${fmt(ry)} 0 0 0 ${fmt(w)},${fmt(ry)}`
        };
      }
      case "cube": {
        const d = clamp(adj("adj", 25000), 0.05, 0.5) * ss;
        return {
          d: `M0,${fmt(d)} L${fmt(d)},0 L${fmt(w)},0 L${fmt(w)},${fmt(h - d)} L${fmt(w - d)},${fmt(h)} L0,${fmt(h)} Z ` +
            `M0,${fmt(d)} L${fmt(w - d)},${fmt(d)} L${fmt(w)},0 M${fmt(w - d)},${fmt(d)} L${fmt(w - d)},${fmt(h)}`
        };
      }
      case "bevel": {
        const t = clamp(adj("adj", 12500), 0.02, 0.45) * ss;
        return {
          d: `${rectD} M${fmt(t)},${fmt(t)} L${fmt(w - t)},${fmt(t)} L${fmt(w - t)},${fmt(h - t)} L${fmt(t)},${fmt(h - t)} Z ` +
            `M0,0 L${fmt(t)},${fmt(t)} M${fmt(w)},0 L${fmt(w - t)},${fmt(t)} M${fmt(w)},${fmt(h)} L${fmt(w - t)},${fmt(h - t)} M0,${fmt(h)} L${fmt(t)},${fmt(h - t)}`
        };
      }
      case "foldedCorner": {
        const f = clamp(adj("adj", 16667), 0.05, 0.5) * ss;
        return {
          d: `M0,0 L${fmt(w)},0 L${fmt(w)},${fmt(h - f)} L${fmt(w - f)},${fmt(h)} L0,${fmt(h)} Z ` +
            `M${fmt(w - f)},${fmt(h)} L${fmt(w - f)},${fmt(h - f)} L${fmt(w)},${fmt(h - f)}`
        };
      }
      case "cloud":
        return {
          d: `M${fmt(w * 0.25)},${fmt(h * 0.78)} C${fmt(w * 0.06)},${fmt(h * 0.78)} 0,${fmt(h * 0.62)} ${fmt(w * 0.08)},${fmt(h * 0.46)} ` +
            `C${fmt(w * 0.03)},${fmt(h * 0.28)} ${fmt(w * 0.18)},${fmt(h * 0.14)} ${fmt(w * 0.34)},${fmt(h * 0.2)} ` +
            `C${fmt(w * 0.42)},${fmt(h * 0.02)} ${fmt(w * 0.68)},${fmt(h * 0.04)} ${fmt(w * 0.74)},${fmt(h * 0.22)} ` +
            `C${fmt(w * 0.92)},${fmt(h * 0.18)} ${fmt(w)},${fmt(h * 0.38)} ${fmt(w * 0.92)},${fmt(h * 0.54)} ` +
            `C${fmt(w * 1.0)},${fmt(h * 0.72)} ${fmt(w * 0.84)},${fmt(h * 0.86)} ${fmt(w * 0.68)},${fmt(h * 0.8)} ` +
            `C${fmt(w * 0.56)},${fmt(h * 0.94)} ${fmt(w * 0.34)},${fmt(h * 0.92)} ${fmt(w * 0.25)},${fmt(h * 0.78)} Z`
        };
      case "heart":
        return {
          d: `M${fmt(w / 2)},${fmt(h)} C${fmt(w * 0.1)},${fmt(h * 0.72)} 0,${fmt(h * 0.42)} 0,${fmt(h * 0.28)} ` +
            `C0,${fmt(h * 0.1)} ${fmt(w * 0.15)},0 ${fmt(w * 0.28)},0 C${fmt(w * 0.38)},0 ${fmt(w * 0.46)},${fmt(h * 0.08)} ${fmt(w / 2)},${fmt(h * 0.2)} ` +
            `C${fmt(w * 0.54)},${fmt(h * 0.08)} ${fmt(w * 0.62)},0 ${fmt(w * 0.72)},0 C${fmt(w * 0.85)},0 ${fmt(w)},${fmt(h * 0.1)} ${fmt(w)},${fmt(h * 0.28)} ` +
            `C${fmt(w)},${fmt(h * 0.42)} ${fmt(w * 0.9)},${fmt(h * 0.72)} ${fmt(w / 2)},${fmt(h)} Z`
        };
      case "lightningBolt":
        return {
          d: `M${fmt(w * 0.4)},0 L${fmt(w * 0.72)},0 L${fmt(w * 0.54)},${fmt(h * 0.38)} L${fmt(w * 0.86)},${fmt(h * 0.38)} ` +
            `L${fmt(w * 0.28)},${fmt(h)} L${fmt(w * 0.44)},${fmt(h * 0.54)} L${fmt(w * 0.14)},${fmt(h * 0.54)} Z`
        };
      case "moon": {
        const k = clamp(adj("adj", 50000), 0.1, 0.9);
        return {
          d: `M${fmt(w)},0 A${fmt(w)},${fmt(h / 2)} 0 1 0 ${fmt(w)},${fmt(h)} A${fmt(w * k)},${fmt(h / 2)} 0 1 1 ${fmt(w)},0 Z`
        };
      }
      case "sun":
        return { d: starPoly(w, h, 8, 0.65) };
      case "teardrop": {
        const rx = w / 2, ry = h / 2;
        return { d: `M${fmt(w)},0 L${fmt(w)},${fmt(ry)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},0 Z` };
      }
      case "pie":
      case "pieWedge":
      case "arc":
      case "chord": {
        const st = ((adjs && "adj1" in adjs ? adjs.adj1 : prst === "pieWedge" ? 10800000 : 16200000) / 60000) * Math.PI / 180;
        const en = ((adjs && "adj2" in adjs ? adjs.adj2 : prst === "pieWedge" ? 16200000 : 0) / 60000) * Math.PI / 180;
        const cx = w / 2, cy = h / 2, rx = w / 2, ry = h / 2;
        let sw = en - st;
        if (sw <= 0) sw += Math.PI * 2;
        const x1 = cx + rx * Math.cos(st), y1 = cy + ry * Math.sin(st);
        const x2 = cx + rx * Math.cos(en), y2 = cy + ry * Math.sin(en);
        const lg = sw > Math.PI ? 1 : 0;
        if (prst === "arc") return { d: `M${fmt(x1)},${fmt(y1)} A${fmt(rx)},${fmt(ry)} 0 ${lg} 1 ${fmt(x2)},${fmt(y2)}`, open: true };
        if (prst === "chord") return { d: `M${fmt(x1)},${fmt(y1)} A${fmt(rx)},${fmt(ry)} 0 ${lg} 1 ${fmt(x2)},${fmt(y2)} Z` };
        return { d: `M${fmt(cx)},${fmt(cy)} L${fmt(x1)},${fmt(y1)} A${fmt(rx)},${fmt(ry)} 0 ${lg} 1 ${fmt(x2)},${fmt(y2)} Z` };
      }
      case "wedgeRectCallout":
      case "wedgeRoundRectCallout":
      case "wedgeEllipseCallout":
      case "cloudCallout": {
        const px = (0.5 + adj("adj1", -20833)) * w;
        const py = (0.5 + adj("adj2", 62500)) * h;
        const r = prst === "wedgeRectCallout" ? 0 : ss * 0.14;
        const b1 = clamp(w * 0.28, r, w - r), b2 = clamp(w * 0.45, b1 + 4, w - r);
        return {
          d: `M${fmt(r)},0 L${fmt(w - r)},0 ${r ? `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(w)},${fmt(r)}` : ""} ` +
            `L${fmt(w)},${fmt(h - r)} ${r ? `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(w - r)},${fmt(h)}` : ""} ` +
            `L${fmt(b2)},${fmt(h)} L${fmt(px)},${fmt(py)} L${fmt(b1)},${fmt(h)} ` +
            `L${fmt(r)},${fmt(h)} ${r ? `A${fmt(r)},${fmt(r)} 0 0 1 0,${fmt(h - r)}` : ""} ` +
            `L0,${fmt(r)} ${r ? `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(r)},0` : ""} Z`
        };
      }
      case "line":
      case "straightConnector1":
        return { d: `M0,0 L${fmt(w)},${fmt(h)}`, open: true };
      case "bentConnector2":
        return { d: `M0,0 L${fmt(w)},0 L${fmt(w)},${fmt(h)}`, open: true };
      case "bentConnector3": {
        const mx = clamp(adj("adj1", 50000), -2, 3) * w;
        return { d: `M0,0 L${fmt(mx)},0 L${fmt(mx)},${fmt(h)} L${fmt(w)},${fmt(h)}`, open: true };
      }
      case "bentConnector4":
      case "bentConnector5": {
        const mx = clamp(adj("adj1", 50000), 0, 1) * w;
        const my = clamp(adj("adj2", 50000), 0, 1) * h;
        return { d: `M0,0 L${fmt(mx)},0 L${fmt(mx)},${fmt(my)} L${fmt(w)},${fmt(my)} L${fmt(w)},${fmt(h)}`, open: true };
      }
      case "curvedConnector2":
        return { d: `M0,0 Q${fmt(w)},0 ${fmt(w)},${fmt(h)}`, open: true };
      case "curvedConnector3":
      case "curvedConnector4":
      case "curvedConnector5": {
        const mx = clamp(adj("adj1", 50000), 0, 1) * w;
        return { d: `M0,0 C${fmt(mx)},0 ${fmt(mx)},${fmt(h)} ${fmt(w)},${fmt(h)}`, open: true };
      }
      case "leftBrace": {
        const q = h * 0.25;
        return { d: `M${fmt(w)},0 Q${fmt(w / 2)},0 ${fmt(w / 2)},${fmt(q)} L${fmt(w / 2)},${fmt(h / 2 - q * 0.4)} Q${fmt(w / 2)},${fmt(h / 2)} 0,${fmt(h / 2)} Q${fmt(w / 2)},${fmt(h / 2)} ${fmt(w / 2)},${fmt(h / 2 + q * 0.4)} L${fmt(w / 2)},${fmt(h - q)} Q${fmt(w / 2)},${fmt(h)} ${fmt(w)},${fmt(h)}`, open: true };
      }
      case "rightBrace": {
        const q = h * 0.25;
        return { d: `M0,0 Q${fmt(w / 2)},0 ${fmt(w / 2)},${fmt(q)} L${fmt(w / 2)},${fmt(h / 2 - q * 0.4)} Q${fmt(w / 2)},${fmt(h / 2)} ${fmt(w)},${fmt(h / 2)} Q${fmt(w / 2)},${fmt(h / 2)} ${fmt(w / 2)},${fmt(h / 2 + q * 0.4)} L${fmt(w / 2)},${fmt(h - q)} Q${fmt(w / 2)},${fmt(h)} 0,${fmt(h)}`, open: true };
      }
      case "leftBracket":
        return { d: `M${fmt(w)},0 Q0,0 0,${fmt(h * 0.15)} L0,${fmt(h * 0.85)} Q0,${fmt(h)} ${fmt(w)},${fmt(h)}`, open: true };
      case "rightBracket":
        return { d: `M0,0 Q${fmt(w)},0 ${fmt(w)},${fmt(h * 0.15)} L${fmt(w)},${fmt(h * 0.85)} Q${fmt(w)},${fmt(h)} 0,${fmt(h)}`, open: true };
      case "bracketPair": {
        const r = Math.min(w * 0.2, h * 0.15);
        return { d: `M${fmt(r)},0 Q0,0 0,${fmt(r)} L0,${fmt(h - r)} Q0,${fmt(h)} ${fmt(r)},${fmt(h)} M${fmt(w - r)},0 Q${fmt(w)},0 ${fmt(w)},${fmt(r)} L${fmt(w)},${fmt(h - r)} Q${fmt(w)},${fmt(h)} ${fmt(w - r)},${fmt(h)}`, open: true };
      }
      case "bracePair": {
        const r = Math.min(w * 0.15, h * 0.2);
        return { d: `M${fmt(r * 2)},0 Q${fmt(r)},0 ${fmt(r)},${fmt(r)} L${fmt(r)},${fmt(h / 2 - r / 2)} Q${fmt(r)},${fmt(h / 2)} 0,${fmt(h / 2)} Q${fmt(r)},${fmt(h / 2)} ${fmt(r)},${fmt(h / 2 + r / 2)} L${fmt(r)},${fmt(h - r)} Q${fmt(r)},${fmt(h)} ${fmt(r * 2)},${fmt(h)} M${fmt(w - r * 2)},0 Q${fmt(w - r)},0 ${fmt(w - r)},${fmt(r)} L${fmt(w - r)},${fmt(h / 2 - r / 2)} Q${fmt(w - r)},${fmt(h / 2)} ${fmt(w)},${fmt(h / 2)} Q${fmt(w - r)},${fmt(h / 2)} ${fmt(w - r)},${fmt(h / 2 + r / 2)} L${fmt(w - r)},${fmt(h - r)} Q${fmt(w - r)},${fmt(h)} ${fmt(w - r * 2)},${fmt(h)}`, open: true };
      }
      case "flowChartTerminator": {
        const r = Math.min(w / 2, h / 2);
        return { d: roundRectPath(w, h, r, r, r, r) };
      }
      case "flowChartDocument":
        return { d: `M0,0 L${fmt(w)},0 L${fmt(w)},${fmt(h * 0.82)} Q${fmt(w * 0.75)},${fmt(h * 0.68)} ${fmt(w / 2)},${fmt(h * 0.85)} Q${fmt(w * 0.25)},${fmt(h * 1.02)} 0,${fmt(h * 0.88)} Z` };
      case "flowChartPredefinedProcess": {
        const s = w * 0.12;
        return { d: `${rectD} M${fmt(s)},0 L${fmt(s)},${fmt(h)} M${fmt(w - s)},0 L${fmt(w - s)},${fmt(h)}` };
      }
      case "flowChartDelay": {
        const r = Math.min(w / 2, h / 2);
        return { d: `M0,0 L${fmt(w - r)},0 A${fmt(r)},${fmt(h / 2)} 0 0 1 ${fmt(w - r)},${fmt(h)} L0,${fmt(h)} Z` };
      }
      case "wave":
        return { d: `M0,${fmt(h * 0.15)} Q${fmt(w * 0.25)},0 ${fmt(w * 0.5)},${fmt(h * 0.15)} T${fmt(w)},${fmt(h * 0.15)} L${fmt(w)},${fmt(h * 0.85)} Q${fmt(w * 0.75)},${fmt(h)} ${fmt(w * 0.5)},${fmt(h * 0.85)} T0,${fmt(h * 0.85)} Z` };
      case "ribbon":
      case "ribbon2":
        return { d: `M0,${fmt(h * 0.2)} L${fmt(w * 0.15)},${fmt(h * 0.2)} L${fmt(w * 0.15)},0 L${fmt(w * 0.85)},0 L${fmt(w * 0.85)},${fmt(h * 0.2)} L${fmt(w)},${fmt(h * 0.2)} L${fmt(w * 0.92)},${fmt(h * 0.6)} L${fmt(w)},${fmt(h)} L${fmt(w * 0.78)},${fmt(h)} L${fmt(w * 0.78)},${fmt(h * 0.82)} L${fmt(w * 0.22)},${fmt(h * 0.82)} L${fmt(w * 0.22)},${fmt(h)} L0,${fmt(h)} L${fmt(w * 0.08)},${fmt(h * 0.6)} Z` };
      case "noSmoking": {
        const rx = w / 2, ry = h / 2, t = clamp(adj("adj", 18750), 0.05, 0.35) * ss;
        const irx = Math.max(1, rx - t), iry = Math.max(1, ry - t);
        return {
          d: `M${fmt(rx)},0 A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},${fmt(h)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},0 Z ` +
            `M${fmt(rx)},${fmt(ry - iry)} A${fmt(irx)},${fmt(iry)} 0 1 0 ${fmt(rx)},${fmt(ry + iry)} A${fmt(irx)},${fmt(iry)} 0 1 0 ${fmt(rx)},${fmt(ry - iry)} Z ` +
            `M${fmt(w * 0.22)},${fmt(h * 0.22)} L${fmt(w * 0.78)},${fmt(h * 0.78)}`,
          evenOdd: true
        };
      }
      case "smileyFace": {
        const rx = w / 2, ry = h / 2;
        return {
          d: `M${fmt(rx)},0 A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},${fmt(h)} A${fmt(rx)},${fmt(ry)} 0 1 1 ${fmt(rx)},0 Z ` +
            `M${fmt(w * 0.3)},${fmt(h * 0.64)} Q${fmt(w * 0.5)},${fmt(h * 0.82)} ${fmt(w * 0.7)},${fmt(h * 0.64)}`
        };
      }
      case "bentArrow":
      case "uturnArrow":
        return { d: `M0,${fmt(h)} L0,${fmt(h * 0.35)} Q0,${fmt(h * 0.15)} ${fmt(w * 0.25)},${fmt(h * 0.15)} L${fmt(w * 0.65)},${fmt(h * 0.15)} L${fmt(w * 0.65)},0 L${fmt(w)},${fmt(h * 0.28)} L${fmt(w * 0.65)},${fmt(h * 0.55)} L${fmt(w * 0.65)},${fmt(h * 0.4)} L${fmt(w * 0.28)},${fmt(h * 0.4)} L${fmt(w * 0.28)},${fmt(h)} Z` };
      case "funnel":
        return { d: `M0,0 L${fmt(w)},0 L${fmt(w * 0.65)},${fmt(h * 0.55)} L${fmt(w * 0.65)},${fmt(h)} L${fmt(w * 0.35)},${fmt(h)} L${fmt(w * 0.35)},${fmt(h * 0.55)} Z` };
      default:
        return { d: rectD };
    }
  };

  const evalCustGeom = (custEl, w, h) => {
    const vars = {
      l: 0, t: 0, r: w, b: h, w, h, hc: w / 2, vc: h / 2,
      wd2: w / 2, hd2: h / 2, wd4: w / 4, hd4: h / 4, wd3: w / 3, hd3: h / 3,
      ss: Math.min(w, h), ls: Math.max(w, h),
      ssd2: Math.min(w, h) / 2, ssd4: Math.min(w, h) / 4, ssd6: Math.min(w, h) / 6,
      cd2: 10800000, cd4: 5400000, cd8: 2700000, "3cd4": 16200000, "3cd8": 8100000, "5cd8": 13500000, "7cd8": 18900000
    };
    const valOf = (tok) => {
      if (tok in vars) return vars[tok];
      const n = Number(tok);
      return Number.isFinite(n) ? n : 0;
    };
    const evalList = (lstEl) => {
      if (!lstEl) return;
      for (const gd of kids(lstEl, "gd")) {
        const name = attr(gd, "name");
        const parts = (attr(gd, "fmla") || "").trim().split(/\s+/);
        const op = parts[0];
        const x = valOf(parts[1]), y = valOf(parts[2]), z = valOf(parts[3]);
        let res = 0;
        if (op === "val") res = x;
        else if (op === "+-") res = x + y - z;
        else if (op === "*/") res = z ? (x * y) / z : 0;
        else if (op === "+/") res = z ? (x + y) / z : 0;
        else if (op === "?:") res = x > 0 ? y : z;
        else if (op === "abs") res = Math.abs(x);
        else if (op === "min") res = Math.min(x, y);
        else if (op === "max") res = Math.max(x, y);
        else if (op === "sqrt") res = Math.sqrt(Math.max(0, x));
        else if (op === "pin") res = clamp(y, x, z);
        else if (op === "mod") res = Math.sqrt(x * x + y * y + z * z);
        else if (op === "sin") res = x * Math.sin((y / 60000) * Math.PI / 180);
        else if (op === "cos") res = x * Math.cos((y / 60000) * Math.PI / 180);
        else if (op === "tan") res = x * Math.tan((y / 60000) * Math.PI / 180);
        else if (op === "at2") res = (Math.atan2(y, x) * 180 / Math.PI) * 60000;
        if (name) vars[name] = finite(res, 0);
      }
    };
    evalList(kid(custEl, "avLst"));
    evalList(kid(custEl, "gdLst"));
    const pathLst = kid(custEl, "pathLst");
    if (!pathLst) return { d: `M0,0 L${fmt(w)},0 L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z` };
    const ds = [];
    let anyOpen = true;
    for (const p of kids(pathLst, "path")) {
      const pw = numAttr(p, "w", 0);
      const ph = numAttr(p, "h", 0);
      const sx = pw > 0 ? w / pw : (w > 0 ? 1 / EMU : 1);
      const sy = ph > 0 ? h / ph : (h > 0 ? 1 / EMU : 1);
      const px = (el) => valOf(attr(el, "x")) * sx;
      const py = (el) => valOf(attr(el, "y")) * sy;
      let curX = 0, curY = 0;
      let d = "";
      for (const cmd of kids(p)) {
        const cn = ln(cmd);
        if (cn === "moveTo") {
          const pt = kid(cmd, "pt");
          if (pt) {
            curX = px(pt); curY = py(pt);
            d += `M${fmt(curX)},${fmt(curY)} `;
          }
        } else if (cn === "lnTo") {
          const pt = kid(cmd, "pt");
          if (pt) {
            curX = px(pt); curY = py(pt);
            d += `L${fmt(curX)},${fmt(curY)} `;
          }
        } else if (cn === "cubicBezTo") {
          const pts = kids(cmd, "pt");
          if (pts.length >= 3) {
            curX = px(pts[2]); curY = py(pts[2]);
            d += `C${fmt(px(pts[0]))},${fmt(py(pts[0]))} ${fmt(px(pts[1]))},${fmt(py(pts[1]))} ${fmt(curX)},${fmt(curY)} `;
          }
        } else if (cn === "quadBezTo") {
          const pts = kids(cmd, "pt");
          if (pts.length >= 2) {
            curX = px(pts[1]); curY = py(pts[1]);
            d += `Q${fmt(px(pts[0]))},${fmt(py(pts[0]))} ${fmt(curX)},${fmt(curY)} `;
          }
        } else if (cn === "arcTo") {
          const rx = Math.abs(valOf(attr(cmd, "wR")) * sx);
          const ry = Math.abs(valOf(attr(cmd, "hR")) * sy);
          const st = (valOf(attr(cmd, "stAng")) / 60000) * Math.PI / 180;
          const sw = (valOf(attr(cmd, "swAng")) / 60000) * Math.PI / 180;
          const cx = curX - rx * Math.cos(st);
          const cy = curY - ry * Math.sin(st);
          if (Math.abs(sw) >= Math.PI * 2 - 1e-3) {
            const mx = cx + rx * Math.cos(st + sw / 2);
            const my = cy + ry * Math.sin(st + sw / 2);
            const ex = cx + rx * Math.cos(st + sw);
            const ey = cy + ry * Math.sin(st + sw);
            const sf = sw > 0 ? 1 : 0;
            d += `A${fmt(rx)},${fmt(ry)} 0 1 ${sf} ${fmt(mx)},${fmt(my)} A${fmt(rx)},${fmt(ry)} 0 1 ${sf} ${fmt(ex)},${fmt(ey)} `;
            curX = ex; curY = ey;
          } else {
            const ex = cx + rx * Math.cos(st + sw);
            const ey = cy + ry * Math.sin(st + sw);
            const lg = Math.abs(sw) > Math.PI ? 1 : 0;
            const sf = sw > 0 ? 1 : 0;
            d += `A${fmt(rx)},${fmt(ry)} 0 ${lg} ${sf} ${fmt(ex)},${fmt(ey)} `;
            curX = ex; curY = ey;
          }
        } else if (cn === "close") {
          d += "Z ";
          anyOpen = false;
        }
      }
      if (d) ds.push(d.trim());
      if (attr(p, "fill") !== "none") anyOpen = false;
    }
    return { d: ds.join(" ") || `M0,0 L${fmt(w)},0 L${fmt(w)},${fmt(h)} L0,${fmt(h)} Z`, open: anyOpen };
  };

  const toRoman = (n) => {
    const vals = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
    const syms = ["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"];
    let v = clamp(Math.floor(n), 1, 3999), s = "";
    for (let i = 0; i < vals.length; i++) {
      while (v >= vals[i]) { s += syms[i]; v -= vals[i]; }
    }
    return s;
  };

  const toAlpha = (n) => {
    let v = Math.max(1, Math.floor(n)), s = "";
    while (v > 0) {
      v--;
      s = String.fromCharCode(65 + (v % 26)) + s;
      v = Math.floor(v / 26);
    }
    return s;
  };

  const toZhNum = (n) => {
    const d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    if (n <= 0) return String(n);
    if (n < 10) return d[n];
    if (n < 20) return "十" + (n === 10 ? "" : d[n % 10]);
    if (n < 100) return d[Math.floor(n / 10)] + "十" + (n % 10 ? d[n % 10] : "");
    return String(n);
  };

  const formatAutoNum = (type, n) => {
    switch (type) {
      case "arabicPeriod": return `${n}.`;
      case "arabicParenR": return `${n})`;
      case "arabicParenBoth": return `(${n})`;
      case "arabicPlain": return `${n}`;
      case "alphaLcPeriod": return `${toAlpha(n).toLowerCase()}.`;
      case "alphaLcParenR": return `${toAlpha(n).toLowerCase()})`;
      case "alphaLcParenBoth": return `(${toAlpha(n).toLowerCase()})`;
      case "alphaUcPeriod": return `${toAlpha(n)}.`;
      case "alphaUcParenR": return `${toAlpha(n)})`;
      case "alphaUcParenBoth": return `(${toAlpha(n)})`;
      case "romanLcPeriod": return `${toRoman(n).toLowerCase()}.`;
      case "romanLcParenR": return `${toRoman(n).toLowerCase()})`;
      case "romanLcParenBoth": return `(${toRoman(n).toLowerCase()})`;
      case "romanUcPeriod": return `${toRoman(n)}.`;
      case "romanUcParenR": return `${toRoman(n)})`;
      case "romanUcParenBoth": return `(${toRoman(n)})`;
      case "ea1ChtPeriod":
      case "ea1ChsPeriod":
      case "ea1JpnChsDbPeriod":
      case "ea1JpnKorPeriod": return `${toZhNum(n)}、`;
      case "ea1ChtPlain":
      case "ea1ChsPlain":
      case "ea1JpnKorPlain": return toZhNum(n);
      case "circleNumWdBlackPlain":
      case "circleNumDbPlain":
      case "circleNumWdWhitePlain":
        return n >= 1 && n <= 20 ? String.fromCodePoint(0x2460 + n - 1) : `(${n})`;
      default: return `${n}.`;
    }
  };

  const mapBulletChar = (ch, font) => {
    if (!ch) return "•";
    const c = ch.codePointAt(0);
    if (c === 0xF0B7 || c === 0xF06C) return "•";
    if (c === 0xF0A7 || c === 0xF06E) return "▪";
    if (c === 0xF0D8 || c === 0xF0FC) return "➢";
    if (c === 0xF076 || c === 0xF0A8) return "❖";
    if (c >= 0xF000 && c <= 0xF0FF) return "•";
    const lf = (font || "").toLowerCase();
    if (lf.includes("wingdings") || lf.includes("symbol")) {
      if (ch === "l" || ch === "·") return "•";
      if (ch === "n" || ch === "q") return "▪";
      if (ch === "v") return "❖";
      if (ch === "ü") return "✓";
      return "•";
    }
    return ch;
  };

  const ommlToText = (el, depth = 0) => {
    if (!el || depth > 32) return "";
    const n = ln(el);
    if (n === "t") return el.textContent || "";
    if (n === "r") {
      let s = "";
      for (const c of kids(el)) s += ommlToText(c, depth + 1);
      return s;
    }
    if (n === "f") {
      const num = ommlToText(kid(el, "num"), depth + 1).trim();
      const den = ommlToText(kid(el, "den"), depth + 1).trim();
      const a = num.length > 1 && /[+\-*/\s]/.test(num) ? `(${num})` : num;
      const b = den.length > 1 && /[+\-*/\s]/.test(den) ? `(${den})` : den;
      return `${a}/${b}`;
    }
    if (n === "sSup") {
      const base = ommlToText(kid(el, "e"), depth + 1).trim();
      const sup = ommlToText(kid(el, "sup"), depth + 1).trim();
      return `${base}^${sup.length > 1 ? `(${sup})` : sup}`;
    }
    if (n === "sSub") {
      const base = ommlToText(kid(el, "e"), depth + 1).trim();
      const sub = ommlToText(kid(el, "sub"), depth + 1).trim();
      return `${base}_${sub.length > 1 ? `(${sub})` : sub}`;
    }
    if (n === "sSubSup") {
      const base = ommlToText(kid(el, "e"), depth + 1).trim();
      const sub = ommlToText(kid(el, "sub"), depth + 1).trim();
      const sup = ommlToText(kid(el, "sup"), depth + 1).trim();
      return `${base}_${sub.length > 1 ? `(${sub})` : sub}^${sup.length > 1 ? `(${sup})` : sup}`;
    }
    if (n === "rad") {
      const deg = ommlToText(kid(el, "deg"), depth + 1).trim();
      const body = ommlToText(kid(el, "e"), depth + 1).trim();
      const inner = body.length > 1 ? `(${body})` : body;
      return deg ? `${deg}√${inner}` : `√${inner}`;
    }
    if (n === "nary") {
      const pr = kid(el, "naryPr");
      const chrEl = pr && kid(pr, "chr");
      const chr = (chrEl && attr(chrEl, "val")) || "∑";
      const sub = ommlToText(kid(el, "sub"), depth + 1).trim();
      const sup = ommlToText(kid(el, "sup"), depth + 1).trim();
      const body = ommlToText(kid(el, "e"), depth + 1).trim();
      const lim = sub || sup ? `(${sub}${sup ? "→" + sup : ""})` : "";
      return `${chr}${lim} ${body}`.trim();
    }
    if (n === "d") {
      const pr = kid(el, "dPr");
      const beg = (pr && kid(pr, "begChr") && attr(kid(pr, "begChr"), "val")) ?? "(";
      const end = (pr && kid(pr, "endChr") && attr(kid(pr, "endChr"), "val")) ?? ")";
      const sep = (pr && kid(pr, "sepChr") && attr(kid(pr, "sepChr"), "val")) ?? ", ";
      const items = kids(el, "e").map((x) => ommlToText(x, depth + 1).trim());
      return `${beg}${items.join(sep)}${end}`;
    }
    if (n === "func") {
      const fn = ommlToText(kid(el, "fName"), depth + 1).trim();
      const body = ommlToText(kid(el, "e"), depth + 1).trim();
      return `${fn}(${body})`;
    }
    if (n === "m" && kid(el, "mr")) {
      const rows = kids(el, "mr").map((mr) => kids(mr, "e").map((e) => ommlToText(e, depth + 1).trim()).join(", "));
      return `[${rows.join("; ")}]`;
    }
    if (n === "limLow" || n === "limUpp") {
      const body = ommlToText(kid(el, "e"), depth + 1).trim();
      const lim = ommlToText(kid(el, "lim"), depth + 1).trim();
      return `${body}${n === "limLow" ? "_" : "^"}(${lim})`;
    }
    if (n === "eqArr") {
      return kids(el, "e").map((e) => ommlToText(e, depth + 1).trim()).join("; ");
    }
    if (n === "sPre") {
      const sub = ommlToText(kid(el, "sub"), depth + 1).trim();
      const sup = ommlToText(kid(el, "sup"), depth + 1).trim();
      const body = ommlToText(kid(el, "e"), depth + 1).trim();
      return `${sub ? `_${sub}` : ""}${sup ? `^${sup}` : ""}${body}`;
    }
    if (n.endsWith("Pr")) return "";
    let out = "";
    for (const c of kids(el)) out += ommlToText(c, depth + 1);
    return out;
  };

  const mergeObj = (base, over) => {
    const out = { ...base };
    for (const k of Object.keys(over)) {
      if (over[k] !== undefined && over[k] !== null) out[k] = over[k];
    }
    return out;
  };

  const parseRPr = (rPrEl, theme, clrMap, phClr) => {
    if (!rPrEl) return {};
    const out = {};
    if (attr(rPrEl, "sz")) out.sz = numAttr(rPrEl, "sz", 1800) / 100;
    if (attr(rPrEl, "b") !== null) out.b = boolAttr(rPrEl, "b");
    if (attr(rPrEl, "i") !== null) out.i = boolAttr(rPrEl, "i");
    if (attr(rPrEl, "u") !== null) out.u = attr(rPrEl, "u");
    if (attr(rPrEl, "strike") !== null) out.strike = attr(rPrEl, "strike");
    if (attr(rPrEl, "baseline") !== null) out.baseline = numAttr(rPrEl, "baseline", 0);
    if (attr(rPrEl, "spc") !== null) out.spc = numAttr(rPrEl, "spc", 0) / 100;
    if (attr(rPrEl, "cap") !== null) out.cap = attr(rPrEl, "cap");
    const lat = kid(rPrEl, "latin");
    if (lat && attr(lat, "typeface")) out.latin = resolveThemeFont(attr(lat, "typeface"), theme, false);
    const ea = kid(rPrEl, "ea");
    if (ea && attr(ea, "typeface")) out.ea = resolveThemeFont(attr(ea, "typeface"), theme, true);
    const sf = kid(rPrEl, "solidFill");
    if (sf) {
      const col = resolveColor(sf, theme, clrMap, phClr);
      if (col) out.color = col;
    } else if (kid(rPrEl, "gradFill")) {
      const gs = findAll(kid(rPrEl, "gradFill"), "gs");
      if (gs.length) {
        const col = resolveColor(gs[0], theme, clrMap, phClr);
        if (col) out.color = col;
      }
    }
    const hl = kid(rPrEl, "highlight");
    if (hl) {
      const col = resolveColor(hl, theme, clrMap, phClr);
      if (col) out.highlight = col;
    }
    return out;
  };

  const parsePPr = (pPrEl, theme, clrMap, phClr) => {
    if (!pPrEl) return {};
    const out = {};
    if (attr(pPrEl, "algn")) out.algn = attr(pPrEl, "algn");
    if (attr(pPrEl, "marL") !== null) out.marL = numAttr(pPrEl, "marL", 0) / EMU;
    if (attr(pPrEl, "marR") !== null) out.marR = numAttr(pPrEl, "marR", 0) / EMU;
    if (attr(pPrEl, "indent") !== null) out.indent = numAttr(pPrEl, "indent", 0) / EMU;
    if (attr(pPrEl, "lvl") !== null) out.lvl = clamp(numAttr(pPrEl, "lvl", 0), 0, 8);
    const parseSpc = (el) => {
      if (!el) return null;
      const pct = kid(el, "spcPct");
      if (pct) return { pct: numAttr(pct, "val", 100000) / 100000 };
      const pts = kid(el, "spcPts");
      if (pts) return { pts: numAttr(pts, "val", 0) / 100 };
      return null;
    };
    const lnSpc = parseSpc(kid(pPrEl, "lnSpc"));
    if (lnSpc) out.lnSpc = lnSpc;
    const spcBef = parseSpc(kid(pPrEl, "spcBef"));
    if (spcBef) out.spcBef = spcBef;
    const spcAft = parseSpc(kid(pPrEl, "spcAft"));
    if (spcAft) out.spcAft = spcAft;
    if (kid(pPrEl, "buNone")) {
      out.bullet = { kind: "none" };
    } else if (kid(pPrEl, "buChar")) {
      out.bullet = { kind: "char", char: attr(kid(pPrEl, "buChar"), "char") || "•" };
    } else if (kid(pPrEl, "buBlip")) {
      out.bullet = { kind: "blip", char: "•" };
    } else if (kid(pPrEl, "buAutoNum")) {
      const an = kid(pPrEl, "buAutoNum");
      out.bullet = {
        kind: "auto",
        type: attr(an, "type") || "arabicPeriod",
        startAt: Math.max(1, numAttr(an, "startAt", 1))
      };
    }
    const buFont = kid(pPrEl, "buFont");
    if (buFont && attr(buFont, "typeface")) out.buFont = attr(buFont, "typeface");
    const buClr = kid(pPrEl, "buClr");
    if (buClr) {
      const col = resolveColor(buClr, theme, clrMap, phClr);
      if (col) out.buClr = col;
    }
    const buSzPct = kid(pPrEl, "buSzPct");
    if (buSzPct) out.buSzPct = numAttr(buSzPct, "val", 100000) / 100000;
    const buSzPts = kid(pPrEl, "buSzPts");
    if (buSzPts) out.buSzPts = numAttr(buSzPts, "val", 1200) / 100;
    const defRPr = kid(pPrEl, "defRPr");
    if (defRPr) out.defRPr = parseRPr(defRPr, theme, clrMap, phClr);
    return out;
  };

  const parseLstStyle = (lstEl, theme, clrMap, phClr) => {
    const levels = {};
    if (!lstEl) return levels;
    const defP = kid(lstEl, "defPPr");
    if (defP) levels.def = parsePPr(defP, theme, clrMap, phClr);
    for (let i = 1; i <= 9; i++) {
      const lp = kid(lstEl, `lvl${i}pPr`);
      if (lp) levels[i - 1] = parsePPr(lp, theme, clrMap, phClr);
    }
    return levels;
  };

  const mergePStyle = (styles, lvl) => {
    let p = { algn: "l", marL: 0, marR: 0, indent: 0, lnSpc: { pct: 1 }, bullet: { kind: "none" } };
    let r = { sz: 18, b: false, i: false, u: "none", strike: "noStrike", baseline: 0, spc: 0, cap: "none", color: { hex: "#000000", a: 1 } };
    for (const st of styles) {
      if (!st) continue;
      for (const layer of [st.def, st[lvl]]) {
        if (!layer) continue;
        const { defRPr, ...rest } = layer;
        p = mergeObj(p, rest);
        if (defRPr) r = mergeObj(r, defRPr);
      }
    }
    return { p, r };
  };

  const parseBodyPr = (el, base) => {
    const out = { ...(base || { lIns: 7.2, rIns: 7.2, tIns: 3.6, bIns: 3.6, anchor: "t", wrap: "square", vert: "horz", numCol: 1, spcCol: 0, normAutofit: null }) };
    if (!el) return out;
    if (attr(el, "lIns") !== null) out.lIns = numAttr(el, "lIns", 91440) / EMU;
    if (attr(el, "rIns") !== null) out.rIns = numAttr(el, "rIns", 91440) / EMU;
    if (attr(el, "tIns") !== null) out.tIns = numAttr(el, "tIns", 45720) / EMU;
    if (attr(el, "bIns") !== null) out.bIns = numAttr(el, "bIns", 45720) / EMU;
    if (attr(el, "anchor")) out.anchor = attr(el, "anchor");
    if (attr(el, "wrap")) out.wrap = attr(el, "wrap");
    if (attr(el, "vert")) out.vert = attr(el, "vert");
    if (attr(el, "numCol")) out.numCol = clamp(numAttr(el, "numCol", 1), 1, 8);
    if (attr(el, "spcCol")) out.spcCol = Math.max(0, numAttr(el, "spcCol", 0) / EMU);
    const na = kid(el, "normAutofit");
    if (na) {
      out.normAutofit = {
        fontScale: attr(na, "fontScale") ? clamp(numAttr(na, "fontScale", 100000) / 100000, 0.1, 1) : null,
        lnSpcReduction: attr(na, "lnSpcReduction") ? clamp(numAttr(na, "lnSpcReduction", 0) / 100000, 0, 0.8) : 0
      };
    } else if (kid(el, "noAutofit") || kid(el, "spAutoFit")) {
      out.normAutofit = null;
    }
    return out;
  };

  const tokenizeRunText = (text) => {
    const raw = [];
    let buf = "";
    let mode = 0;
    const flush = () => {
      if (buf) { raw.push(buf); buf = ""; }
    };
    for (const ch of text) {
      if (ch === " " || ch === "\t") {
        flush();
        raw.push(ch);
        mode = 0;
      } else if (isCjkChar(ch)) {
        flush();
        raw.push(ch);
        mode = 0;
      } else if (ch === "-" || ch === "/") {
        buf += ch;
        flush();
        mode = 0;
      } else {
        if (mode !== 1) flush();
        buf += ch;
        mode = 1;
      }
    }
    flush();
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      let tok = raw[i];
      while (tok.length > 0 && KINSOKU_NO_END.has(tok[tok.length - 1]) && i + 1 < raw.length && raw[i + 1] !== " " && raw[i + 1] !== "\t") {
        tok += raw[++i];
      }
      if (out.length > 0 && tok.length > 0 && KINSOKU_NO_START.has(tok[0]) && out[out.length - 1] !== " " && out[out.length - 1] !== "\t") {
        out[out.length - 1] += tok;
      } else {
        out.push(tok);
      }
    }
    return out;
  };

  const niceTicks = (minV, maxV, count = 5) => {
    let lo = minV, hi = maxV;
    if (lo === hi) { lo = Math.min(0, lo - 1); hi = hi + 1; }
    const range = hi - lo;
    const rough = range / Math.max(1, count);
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    const step = (frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10) * pow10;
    const start = Math.floor(lo / step) * step;
    const end = Math.ceil(hi / step) * step;
    const ticks = [];
    for (let v = start; v <= end + step * 1e-6 && ticks.length < 20; v += step) {
      ticks.push(Math.round(v * 1e6) / 1e6);
    }
    return { min: start, max: end, ticks };
  };

  const open = async (blob, opts = {}) => {
    const { signal, told } = opts || {};
    checkAbort(signal);
    const bytes = await toBytes(blob);
    const zip = readZipIndex(bytes);
    const ct = await parseContentTypes(zip, signal);
    if (!ct) throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));

    const rootRels = await parseRels(zip, "", signal);
    let presPath = "";
    const presRec = rootRels.byType.get("officeDocument") && rootRels.byType.get("officeDocument")[0];
    if (presRec && presRec.target) presPath = presRec.target;
    else if (zip.getEntry("ppt/presentation.xml")) presPath = "ppt/presentation.xml";
    if (!presPath) throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));

    const presTxt = await zip.readText(presPath, signal);
    if (!presTxt) throw new Error(tr("這不是有效的簡報檔案。", "Not a valid PPTX file."));
    const presRoot = parseXml(presTxt);
    const presRels = await parseRels(zip, presPath, signal);

    let deckTitle = "";
    const coreRec = rootRels.byType.get("core-properties") && rootRels.byType.get("core-properties")[0];
    const corePath = (coreRec && coreRec.target) || (zip.getEntry("docProps/core.xml") ? "docProps/core.xml" : "");
    if (corePath) {
      try {
        const coreTxt = await zip.readText(corePath, signal);
        const coreRoot = coreTxt && parseXml(coreTxt);
        const tEl = coreRoot && findAll(coreRoot, "title")[0];
        if (tEl && tEl.textContent) deckTitle = stripCtrl(tEl.textContent).trim();
      } catch {}
    }

    const sldSz = kid(presRoot, "sldSz");
    const slideW = sldSz ? Math.max(1, numAttr(sldSz, "cx", 9144000) / EMU) : 720;
    const slideH = sldSz ? Math.max(1, numAttr(sldSz, "cy", 6858000) / EMU) : 540;

    const presDefTxtEl = kid(presRoot, "defaultTextStyle");
    const measure = makeMeasurer();
    const missing = [];
    const addMissing = (msg) => {
      if (msg && !missing.includes(msg)) missing.push(msg);
    };

    const themeCache = new Map();
    const masterCache = new Map();
    const layoutCache = new Map();

    const loadTheme = async (p) => {
      if (!p) return parseTheme(zip, "", signal);
      if (themeCache.has(p)) return themeCache.get(p);
      const t = await parseTheme(zip, p, signal);
      themeCache.set(p, t);
      return t;
    };

    const loadMaster = async (p) => {
      if (!p) return null;
      if (masterCache.has(p)) return masterCache.get(p);
      const m = { path: p, root: null, rels: { map: new Map(), byType: new Map() }, theme: await loadTheme(""), clrMap: { ...DEF_CLR_MAP }, bg: null, phIndex: indexPlaceholders(null), txStyles: {} };
      try {
        const txt = await zip.readText(p, signal);
        if (txt) {
          m.root = parseXml(txt);
          m.rels = await parseRels(zip, p, signal);
          const thRec = m.rels.byType.get("theme") && m.rels.byType.get("theme")[0];
          if (thRec && thRec.target) m.theme = await loadTheme(thRec.target);
          m.clrMap = parseClrMap(kid(m.root, "clrMap"), DEF_CLR_MAP);
          const cSld = kid(m.root, "cSld");
          m.bg = cSld && kid(cSld, "bg");
          m.phIndex = indexPlaceholders(cSld && kid(cSld, "spTree"));
          const txs = kid(m.root, "txStyles");
          if (txs) {
            m.txStyles = {
              title: parseLstStyle(kid(txs, "titleStyle"), m.theme, m.clrMap, null),
              body: parseLstStyle(kid(txs, "bodyStyle"), m.theme, m.clrMap, null),
              other: parseLstStyle(kid(txs, "otherStyle"), m.theme, m.clrMap, null)
            };
          }
        }
      } catch {}
      masterCache.set(p, m);
      return m;
    };

    const loadLayout = async (p) => {
      if (!p) return null;
      if (layoutCache.has(p)) return layoutCache.get(p);
      const l = { path: p, root: null, rels: { map: new Map(), byType: new Map() }, master: null, clrMap: null, bg: null, showMasterSp: true, phIndex: indexPlaceholders(null) };
      try {
        const txt = await zip.readText(p, signal);
        if (txt) {
          l.root = parseXml(txt);
          l.rels = await parseRels(zip, p, signal);
          l.showMasterSp = attr(l.root, "showMasterSp") !== "0" && attr(l.root, "showMasterSp") !== "false";
          const mRec = l.rels.byType.get("slideMaster") && l.rels.byType.get("slideMaster")[0];
          if (mRec && mRec.target) l.master = await loadMaster(mRec.target);
          const ovr = kid(l.root, "clrMapOvr");
          const ovrMap = ovr && kid(ovr, "overrideClrMapping");
          l.clrMap = ovrMap ? parseClrMap(ovrMap, l.master ? l.master.clrMap : DEF_CLR_MAP) : (l.master ? { ...l.master.clrMap } : { ...DEF_CLR_MAP });
          const cSld = kid(l.root, "cSld");
          l.bg = cSld && kid(cSld, "bg");
          l.phIndex = indexPlaceholders(cSld && kid(cSld, "spTree"));
        }
      } catch {}
      layoutCache.set(p, l);
      return l;
    };

    const sldIdLst = kid(presRoot, "sldIdLst");
    const slideEntries = [];
    if (sldIdLst) {
      for (const sid of kids(sldIdLst, "sldId")) {
        const rid = attr(sid, "r:id");
        const rec = rid && presRels.map.get(rid);
        if (rec && rec.target) slideEntries.push(rec.target);
      }
    }

    const totalSlides = slideEntries.length;
    const slides = [];

    for (let sIdx = 0; sIdx < totalSlides; sIdx++) {
      checkAbort(signal);
      const slideNum = sIdx + 1;
      const slidePath = slideEntries[sIdx];
      let defs = [];
      let defSeq = 0;
      const nextId = (p) => `${p}${++defSeq}`;
      const words = [];
      const slideImgCache = new Map();
      let hidden = false;
      let notes = "";
      let bodySvg = "";

      const loadImage = async (partRels, rId) => {
        if (!partRels || !rId) return null;
        const rec = partRels.map.get(rId);
        if (!rec || rec.external || !rec.target) return null;
        if (slideImgCache.has(rec.target)) return slideImgCache.get(rec.target);
        let res = null;
        try {
          if (typeof decode === "function") {
            const raw = await zip.readBytes(rec.target, signal);
            if (raw) {
              const mime = ct.getMime(rec.target);
              const d = await decode(raw, mime);
              const url = safeDataUrl(d && d.url);
              if (url) {
                res = { url, w: finite(d.w, 0), h: finite(d.h, 0) };
              }
            }
          }
        } catch (err) {
          if (err && err.name === "AbortError") throw err;
          res = null;
        }
        slideImgCache.set(rec.target, res);
        return res;
      };

      const makeGradDef = (gradEl, theme, clrMap, phClr) => {
        const gsLst = kid(gradEl, "gsLst");
        if (!gsLst) return null;
        const pct100 = (el, k, def) => {
          const v = attr(el, k);
          if (v === null || v === "") return def;
          if (v.endsWith("%")) {
            const n = Number(v.slice(0, -1));
            return Number.isFinite(n) ? n : def;
          }
          const n = Number(v);
          return Number.isFinite(n) ? n / 1000 : def;
        };
        const stops = kids(gsLst, "gs").map((gs) => {
          const pos = clamp(pct100(gs, "pos", 0), 0, 100);
          const col = resolveColor(gs, theme, clrMap, phClr) || { hex: "#000000", a: 1 };
          return { pos, col };
        }).sort((a, b) => a.pos - b.pos);
        if (!stops.length) return null;
        const gid = nextId("g");
        const stopXml = stops.map((s) => `<stop offset="${fmt(s.pos)}%" stop-color="${s.col.hex}" stop-opacity="${fmt(s.col.a)}"/>`).join("");
        const pathEl = kid(gradEl, "path");
        if (pathEl) {
          const ftr = kid(pathEl, "fillToRect");
          const l = ftr ? pct100(ftr, "l", 0) : 50;
          const r = ftr ? pct100(ftr, "r", 0) : 50;
          const t = ftr ? pct100(ftr, "t", 0) : 50;
          const b = ftr ? pct100(ftr, "b", 0) : 50;
          const cx = (l + (100 - r)) / 2;
          const cy = (t + (100 - b)) / 2;
          const rad = Math.hypot(Math.max(cx, 100 - cx), Math.max(cy, 100 - cy));
          defs.push(`<radialGradient id="${gid}" cx="${fmt(cx)}%" cy="${fmt(cy)}%" r="${fmt(rad)}%">${stopXml}</radialGradient>`);
        } else {
          const lin = kid(gradEl, "lin");
          const ang = ((lin ? numAttr(lin, "ang", 0) : 0) / 60000) * Math.PI / 180;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const span = Math.abs(ca) + Math.abs(sa);
          const dx = ca * 50 * span, dy = sa * 50 * span;
          defs.push(`<linearGradient id="${gid}" x1="${fmt(50 - dx)}%" y1="${fmt(50 - dy)}%" x2="${fmt(50 + dx)}%" y2="${fmt(50 + dy)}%">${stopXml}</linearGradient>`);
        }
        return `url(#${gid})`;
      };

      const makeShadowFilter = (effectLst, theme, clrMap, phClr) => {
        const sh = effectLst && kid(effectLst, "outerShdw");
        if (!sh) return "";
        const blur = Math.max(0, numAttr(sh, "blurRad", 38100) / EMU / 2);
        const dist = numAttr(sh, "dist", 38100) / EMU;
        const dir = (numAttr(sh, "dir", 2700000) / 60000) * Math.PI / 180;
        const dx = dist * Math.cos(dir), dy = dist * Math.sin(dir);
        const col = resolveColor(sh, theme, clrMap, phClr) || { hex: "#000000", a: 0.35 };
        const fid = nextId("sh");
        defs.push(
          `<filter id="${fid}" x="-40%" y="-40%" width="180%" height="180%">` +
          `<feGaussianBlur in="SourceAlpha" stdDeviation="${fmt(blur)}" result="b"/>` +
          `<feOffset in="b" dx="${fmt(dx)}" dy="${fmt(dy)}" result="o"/>` +
          `<feFlood flood-color="${col.hex}" flood-opacity="${fmt(col.a)}" result="c"/>` +
          `<feComposite in="c" in2="o" operator="in" result="s"/>` +
          `<feMerge><feMergeNode in="s"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
        );
        return ` filter="url(#${fid})"`;
      };

      const makeArrowMarker = (endEl, colorHex, strokeW, isStart) => {
        if (!endEl) return "";
        const type = attr(endEl, "type");
        if (!type || type === "none") return "";
        const szMap = { sm: 2.2, med: 3.4, lg: 5 };
        const mw = (szMap[attr(endEl, "w")] || 3.4) * Math.max(1, strokeW);
        const mh = (szMap[attr(endEl, "len")] || 3.4) * Math.max(1, strokeW);
        const mid = nextId("mk");
        let shape = "";
        let refX = isStart ? 1 : 9;
        if (type === "triangle") {
          shape = isStart
            ? `<path d="M10,1 L0,5 L10,9 Z" fill="${colorHex}"/>`
            : `<path d="M0,1 L10,5 L0,9 Z" fill="${colorHex}"/>`;
        } else if (type === "stealth") {
          shape = isStart
            ? `<path d="M10,1 L0,5 L10,9 L7,5 Z" fill="${colorHex}"/>`
            : `<path d="M0,1 L10,5 L0,9 L3,5 Z" fill="${colorHex}"/>`;
        } else if (type === "arrow") {
          shape = isStart
            ? `<path d="M9,1 L1,5 L9,9" fill="none" stroke="${colorHex}" stroke-width="1.6"/>`
            : `<path d="M1,1 L9,5 L1,9" fill="none" stroke="${colorHex}" stroke-width="1.6"/>`;
        } else if (type === "diamond") {
          refX = 5;
          shape = `<path d="M5,1 L9,5 L5,9 L1,5 Z" fill="${colorHex}"/>`;
        } else if (type === "oval") {
          refX = 5;
          shape = `<circle cx="5" cy="5" r="4" fill="${colorHex}"/>`;
        } else {
          return "";
        }
        defs.push(`<marker id="${mid}" viewBox="0 0 10 10" refX="${refX}" refY="5" markerWidth="${fmt(mw)}" markerHeight="${fmt(mh)}" markerUnits="userSpaceOnUse" orient="auto">${shape}</marker>`);
        return `url(#${mid})`;
      };

      const renderBlipSvg = async (blipFillEl, partRels, w, h, clipD, evenOdd) => {
        const blip = blipFillEl && kid(blipFillEl, "blip");
        const rId = blip && attr(blip, "r:embed");
        const img = rId ? await loadImage(partRels, rId) : null;
        if (!img) return { svg: "", failed: true };
        const pct = (el, k, def) => {
          const v = attr(el, k);
          if (v === null || v === "") return def;
          if (v.endsWith("%")) {
            const n = Number(v.slice(0, -1));
            return Number.isFinite(n) ? n / 100 : def;
          }
          const n = Number(v);
          return Number.isFinite(n) ? n / 100000 : def;
        };
        let alpha = 1;
        for (const c of kids(blip)) {
          if (ln(c) === "alphaModFix") alpha = clamp(pct(c, "amt", 1), 0, 1);
        }
        const opAttr = alpha < 0.999 ? ` opacity="${fmt(alpha)}"` : "";
        const tile = kid(blipFillEl, "tile");
        if (tile) {
          const sx = clamp(pct(tile, "sx", 1), 0.05, 10);
          const sy = clamp(pct(tile, "sy", 1), 0.05, 10);
          const tx = numAttr(tile, "tx", 0) / EMU;
          const ty = numAttr(tile, "ty", 0) / EMU;
          const tw = Math.max(4, (img.w ? img.w * 0.75 : w / 3) * sx);
          const th = Math.max(4, (img.h ? img.h * 0.75 : h / 3) * sy);
          const pid = nextId("pat");
          defs.push(`<pattern id="${pid}" patternUnits="userSpaceOnUse" x="${fmt(tx)}" y="${fmt(ty)}" width="${fmt(tw)}" height="${fmt(th)}"><image href="${img.url}" width="${fmt(tw)}" height="${fmt(th)}" preserveAspectRatio="none"${opAttr}/></pattern>`);
          return { svg: `<path d="${clipD}" fill="url(#${pid})"${evenOdd ? ' fill-rule="evenodd"' : ""}/>`, failed: false };
        }
        const srcRect = kid(blipFillEl, "srcRect");
        const sl = srcRect ? clamp(pct(srcRect, "l", 0), -1, 0.98) : 0;
        const st = srcRect ? clamp(pct(srcRect, "t", 0), -1, 0.98) : 0;
        const sr = srcRect ? clamp(pct(srcRect, "r", 0), -1, 0.98) : 0;
        const sb = srcRect ? clamp(pct(srcRect, "b", 0), -1, 0.98) : 0;
        const stretch = kid(blipFillEl, "stretch");
        const fillRect = stretch && kid(stretch, "fillRect");
        const fl = fillRect ? pct(fillRect, "l", 0) : 0;
        const ft = fillRect ? pct(fillRect, "t", 0) : 0;
        const fr = fillRect ? pct(fillRect, "r", 0) : 0;
        const fb = fillRect ? pct(fillRect, "b", 0) : 0;
        const dw = Math.max(0.1, w * (1 - fl - fr));
        const dh = Math.max(0.1, h * (1 - ft - fb));
        const vw = Math.max(0.01, 1 - sl - sr);
        const vh = Math.max(0.01, 1 - st - sb);
        const iw = dw / vw;
        const ih = dh / vh;
        const ix = w * fl - sl * iw;
        const iy = h * ft - st * ih;
        const cid = nextId("cp");
        defs.push(`<clipPath id="${cid}"><path d="${clipD}"${evenOdd ? ' clip-rule="evenodd"' : ""}/></clipPath>`);
        return {
          svg: `<g clip-path="url(#${cid})"><image href="${img.url}" x="${fmt(ix)}" y="${fmt(iy)}" width="${fmt(iw)}" height="${fmt(ih)}" preserveAspectRatio="none"${opAttr}/></g>`,
          failed: false
        };
      };

      const resolveFill = async (container, styleEl, theme, clrMap, partRels, w, h, clipD, evenOdd) => {
        let fillNode = null;
        let phClr = null;
        if (container) {
          for (const c of kids(container)) {
            const n = ln(c);
            if (n === "noFill" || n === "solidFill" || n === "gradFill" || n === "blipFill" || n === "pattFill") {
              fillNode = c;
              break;
            }
          }
        }
        if (!fillNode && styleEl) {
          const fr = kid(styleEl, "fillRef");
          const idx = fr ? numAttr(fr, "idx", 0) : 0;
          if (idx > 0) {
            phClr = resolveColor(fr, theme, clrMap, null);
            if (idx >= 1001 && theme.bgFillStyleLst[idx - 1001]) fillNode = theme.bgFillStyleLst[idx - 1001];
            else if (idx < 1000 && theme.fillStyleLst[idx - 1]) fillNode = theme.fillStyleLst[idx - 1];
            else if (phClr) return { fillAttr: `fill="${phClr.hex}" fill-opacity="${fmt(phClr.a)}"`, extraSvg: "", emptyFrame: false };
          }
        }
        if (!fillNode || ln(fillNode) === "noFill") return { fillAttr: 'fill="none"', extraSvg: "", emptyFrame: false };
        const fn = ln(fillNode);
        if (fn === "solidFill") {
          const col = resolveColor(fillNode, theme, clrMap, phClr);
          if (!col) return { fillAttr: 'fill="none"', extraSvg: "", emptyFrame: false };
          return { fillAttr: `fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}`, extraSvg: "", emptyFrame: false };
        }
        if (fn === "gradFill") {
          const url = makeGradDef(fillNode, theme, clrMap, phClr);
          return { fillAttr: url ? `fill="${url}"` : 'fill="none"', extraSvg: "", emptyFrame: false };
        }
        if (fn === "pattFill") {
          const col = avgPatternColor(fillNode, theme, clrMap, phClr);
          return { fillAttr: `fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}`, extraSvg: "", emptyFrame: false };
        }
        if (fn === "blipFill") {
          const b = await renderBlipSvg(fillNode, partRels, w, h, clipD, evenOdd);
          return { fillAttr: 'fill="none"', extraSvg: b.svg, emptyFrame: b.failed };
        }
        return { fillAttr: 'fill="none"', extraSvg: "", emptyFrame: false };
      };

      const resolveStroke = (lnEl, styleEl, theme, clrMap) => {
        let lineNode = lnEl;
        let phClr = null;
        if (!lineNode && styleEl) {
          const lr = kid(styleEl, "lnRef");
          const idx = lr ? numAttr(lr, "idx", 0) : 0;
          if (idx > 0) {
            phClr = resolveColor(lr, theme, clrMap, null);
            lineNode = theme.lnStyleLst[idx - 1] || null;
            if (!lineNode && phClr) {
              return `stroke="${phClr.hex}" stroke-width="0.75"${phClr.a < 0.999 ? ` stroke-opacity="${fmt(phClr.a)}"` : ""}`;
            }
          }
        }
        if (!lineNode || kid(lineNode, "noFill")) return "";
        let strokePaint = "";
        let strokeOp = 1;
        let arrowColor = "#000000";
        const sf = kid(lineNode, "solidFill");
        const gf = kid(lineNode, "gradFill");
        const pf = kid(lineNode, "pattFill");
        if (sf) {
          const col = resolveColor(sf, theme, clrMap, phClr);
          if (!col) return "";
          strokePaint = col.hex;
          strokeOp = col.a;
          arrowColor = col.hex;
        } else if (gf) {
          const url = makeGradDef(gf, theme, clrMap, phClr);
          if (!url) return "";
          strokePaint = url;
          const gs = findAll(gf, "gs")[0];
          const gc = gs && resolveColor(gs, theme, clrMap, phClr);
          if (gc) arrowColor = gc.hex;
        } else if (pf) {
          const col = avgPatternColor(pf, theme, clrMap, phClr);
          strokePaint = col.hex;
          strokeOp = col.a;
          arrowColor = col.hex;
        } else if (phClr) {
          strokePaint = phClr.hex;
          strokeOp = phClr.a;
          arrowColor = phClr.hex;
        } else if (styleEl) {
          const lr = kid(styleEl, "lnRef");
          const idx = lr ? numAttr(lr, "idx", 0) : 0;
          if (idx > 0) {
            const c = resolveColor(lr, theme, clrMap, null);
            if (c) {
              strokePaint = c.hex;
              strokeOp = c.a;
              arrowColor = c.hex;
            }
          }
        }
        if (!strokePaint) return "";
        const sw = Math.max(0.25, (attr(lineNode, "w") !== null ? numAttr(lineNode, "w", 9525) : 9525) / EMU);
        let out = `stroke="${strokePaint}" stroke-width="${fmt(sw)}"`;
        if (strokeOp < 0.999) out += ` stroke-opacity="${fmt(strokeOp)}"`;
        const cap = attr(lineNode, "cap");
        if (cap === "rnd") out += ' stroke-linecap="round"';
        else if (cap === "sq") out += ' stroke-linecap="square"';
        else if (cap === "flat") out += ' stroke-linecap="butt"';
        if (kid(lineNode, "round")) out += ' stroke-linejoin="round"';
        else if (kid(lineNode, "bevel")) out += ' stroke-linejoin="bevel"';
        const pd = kid(lineNode, "prstDash");
        const cd = kid(lineNode, "custDash");
        if (cd) {
          const da = [];
          for (const ds of kids(cd, "ds")) {
            da.push(fmt(Math.max(0.5, (numAttr(ds, "d", 100000) / 100000) * sw)));
            da.push(fmt(Math.max(0.5, (numAttr(ds, "sp", 100000) / 100000) * sw)));
          }
          if (da.length) out += ` stroke-dasharray="${da.join(",")}"`;
        } else if (pd) {
          const v = attr(pd, "val");
          const dMap = {
            dot: [sw, sw * 2], sysDot: [sw, sw * 2],
            dash: [sw * 4, sw * 3], sysDash: [sw * 3, sw * 2],
            lgDash: [sw * 8, sw * 3],
            dashDot: [sw * 4, sw * 3, sw, sw * 3], sysDashDot: [sw * 3, sw * 2, sw, sw * 2],
            lgDashDot: [sw * 8, sw * 3, sw, sw * 3],
            lgDashDotDot: [sw * 8, sw * 3, sw, sw * 3, sw, sw * 3],
            sysDashDotDot: [sw * 3, sw * 2, sw, sw * 2, sw, sw * 2]
          };
          if (dMap[v]) out += ` stroke-dasharray="${dMap[v].map(fmt).join(",")}"`;
        }
        const mStart = makeArrowMarker(kid(lineNode, "headEnd"), arrowColor, sw, true);
        const mEnd = makeArrowMarker(kid(lineNode, "tailEnd"), arrowColor, sw, false);
        if (mStart) out += ` marker-start="${mStart}"`;
        if (mEnd) out += ` marker-end="${mEnd}"`;
        return out;
      };

      const renderTextBody = (txBody, boxW, boxH, styleChain, baseBodyPr, theme, clrMap, phClr, curMat, defaultColor) => {
        if (!txBody || boxW <= 0 || boxH <= 0) return "";
        const bodyPr = parseBodyPr(kid(txBody, "bodyPr"), baseBodyPr);
        const lstStyle = parseLstStyle(kid(txBody, "lstStyle"), theme, clrMap, phClr);
        const fullChain = [...styleChain, lstStyle];
        const pEls = kids(txBody, "p");
        if (!pEls.length) return "";

        const autoCounters = {};
        const paras = [];
        for (let pi = 0; pi < pEls.length; pi++) {
          const pEl = pEls[pi];
          const pPrEl = kid(pEl, "pPr");
          const lvl = pPrEl && attr(pPrEl, "lvl") !== null ? clamp(numAttr(pPrEl, "lvl", 0), 0, 8) : 0;
          const inh = mergePStyle(fullChain, lvl);
          const ownP = parsePPr(pPrEl, theme, clrMap, phClr);
          const { defRPr, ...ownPRest } = ownP;
          const pSty = mergeObj(inh.p, ownPRest);
          let rBase = mergeObj(inh.r, defRPr || {});
          if (defaultColor && !rBase.color) rBase.color = defaultColor;
          if (!rBase.latin) rBase.latin = theme.minorLatin;
          if (!rBase.ea) rBase.ea = theme.minorEa;

          const endRPr = parseRPr(kid(pEl, "endParaRPr"), theme, clrMap, phClr);
          const runs = [];
          for (const ch of expandKids(pEl)) {
            const cn = ln(ch);
            if (cn === "r" || cn === "fld") {
              const tEl = kid(ch, "t");
              let txt = tEl ? tEl.textContent || "" : "";
              if (cn === "fld" && !txt && attr(ch, "type") === "slidenum") txt = String(slideNum);
              const rSty = mergeObj(rBase, parseRPr(kid(ch, "rPr"), theme, clrMap, phClr));
              if (rSty.cap === "all") txt = txt.toUpperCase();
              else if (rSty.cap === "small") { txt = txt.toUpperCase(); rSty.sz = (rSty.sz || 18) * 0.8; }
              if (txt) runs.push({ text: txt, r: rSty });
            } else if (cn === "br") {
              runs.push({ br: true, r: mergeObj(rBase, parseRPr(kid(ch, "rPr"), theme, clrMap, phClr)) });
            } else if (cn === "m" || cn === "oMath" || cn === "oMathPara") {
              const mathTxt = ommlToText(ch).trim();
              if (mathTxt) {
                const mSty = mergeObj(rBase, { i: true });
                runs.push({ text: mathTxt, r: mSty });
              }
            }
          }
          const hasText = runs.some((x) => !x.br && x.text && x.text.length > 0);
          let bulletText = "";
          if (hasText && pSty.bullet && pSty.bullet.kind !== "none") {
            if (pSty.bullet.kind === "char") {
              bulletText = mapBulletChar(pSty.bullet.char, pSty.buFont);
              delete autoCounters[lvl];
            } else if (pSty.bullet.kind === "blip") {
              bulletText = "•";
              delete autoCounters[lvl];
            } else if (pSty.bullet.kind === "auto") {
              const key = `${lvl}|${pSty.bullet.type}`;
              for (const k of Object.keys(autoCounters)) {
                const kl = Number(k.split("|")[0]);
                if (kl > lvl) delete autoCounters[k];
              }
              if (!(key in autoCounters)) autoCounters[key] = pSty.bullet.startAt || 1;
              else autoCounters[key]++;
              bulletText = formatAutoNum(pSty.bullet.type, autoCounters[key]);
            }
          } else if (!hasText) {
            for (const k of Object.keys(autoCounters)) delete autoCounters[k];
          }
          paras.push({
            p: pSty,
            rDef: mergeObj(rBase, endRPr),
            runs,
            bulletText
          });
        }

        const isVert90 = bodyPr.vert === "vert";
        const isVert270 = bodyPr.vert === "vert270";
        const isEaVert = bodyPr.vert === "eaVert";

        if (isEaVert) {
          const availH = Math.max(4, boxH - bodyPr.tIns - bodyPr.bIns);
          const availW = Math.max(4, boxW - bodyPr.lIns - bodyPr.rIns);
          const fScale = bodyPr.normAutofit && bodyPr.normAutofit.fontScale ? bodyPr.normAutofit.fontScale : 1;
          let svg = "";
          let curX = boxW - bodyPr.rIns;
          for (const para of paras) {
            const baseSz = (para.rDef.sz || 18) * fScale;
            const colStep = baseSz * 1.35;
            curX -= colStep * 0.5;
            let curY = bodyPr.tIns;
            const fullRuns = para.bulletText ? [{ text: para.bulletText, r: para.rDef }, ...para.runs] : para.runs;
            for (const run of fullRuns) {
              if (run.br) {
                curX -= colStep;
                curY = bodyPr.tIns;
                continue;
              }
              const sz = (run.r.sz || 18) * fScale;
              const fam = fontStack(run.r.latin, run.r.ea);
              const col = run.r.color || { hex: "#000000", a: 1 };
              for (const ch of run.text) {
                if (curY + sz > boxH - bodyPr.bIns && curY > bodyPr.tIns) {
                  curX -= colStep;
                  curY = bodyPr.tIns;
                }
                if (curX < bodyPr.lIns - colStep) break;
                const gx = curX, gy = curY + sz * 0.85;
                if (isCjkChar(ch)) {
                  svg += `<text x="${fmt(gx)}" y="${fmt(gy)}" text-anchor="middle" font-family="${escXml(fam)}" font-size="${fmt(sz)}"${run.r.b ? ' font-weight="bold"' : ""}${run.r.i ? ' font-style="italic"' : ""} fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}>${escXml(ch)}</text>`;
                } else {
                  svg += `<text x="${fmt(gx)}" y="${fmt(curY + sz * 0.5)}" text-anchor="middle" transform="rotate(90,${fmt(gx)},${fmt(curY + sz * 0.5)})" font-family="${escXml(fam)}" font-size="${fmt(sz)}"${run.r.b ? ' font-weight="bold"' : ""}${run.r.i ? ' font-style="italic"' : ""} fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}>${escXml(ch)}</text>`;
                }
                if (ch.trim()) {
                  const box = boxToSlideRect(curMat, gx - sz / 2, curY, sz, sz);
                  words.push({ text: ch, ...box });
                }
                curY += sz * 1.08;
              }
            }
            curX -= colStep * 0.5;
            if (curX < bodyPr.lIns - availW) break;
          }
          return svg;
        }

        const layW = isVert90 || isVert270 ? boxH : boxW;
        const layH = isVert90 || isVert270 ? boxW : boxH;
        const numCol = bodyPr.numCol || 1;
        const spcCol = bodyPr.spcCol || 0;
        const innerW = Math.max(4, layW - bodyPr.lIns - bodyPr.rIns);
        const colW = Math.max(4, (innerW - spcCol * (numCol - 1)) / numCol);
        const innerH = Math.max(4, layH - bodyPr.tIns - bodyPr.bIns);

        const layoutWith = (fScale, lnRed) => {
          const allLines = [];
          for (let pi = 0; pi < paras.length; pi++) {
            const para = paras[pi];
            const p = para.p;
            const marL = Math.max(0, finite(p.marL, 0));
            const marR = Math.max(0, finite(p.marR, 0));
            const indent = finite(p.indent, 0);
            const firstStart = para.bulletText && indent < 0 ? marL : Math.max(0, marL + indent);
            const contStart = marL;
            const firstW = Math.max(4, colW - firstStart - marR);
            const contW = Math.max(4, colW - contStart - marR);

            const runMax = para.runs.reduce((m, x) => (x.br ? m : Math.max(m, (x.r.sz || 18) * fScale)), 0);
            const maxRunSz = runMax || (para.rDef.sz || 18) * fScale;
            const spcBefore = pi === 0 ? 0 : (p.spcBef ? (p.spcBef.pts != null ? p.spcBef.pts : p.spcBef.pct * maxRunSz * 1.2) : 0);
            const spcAfter = p.spcAft ? (p.spcAft.pts != null ? p.spcAft.pts : p.spcAft.pct * maxRunSz * 1.2) : 0;

            const segs = [];
            for (const run of para.runs) {
              if (run.br) {
                segs.push({ br: true, r: run.r });
                continue;
              }
              const bl = run.r.baseline || 0;
              const baseSz = (run.r.sz || 18) * fScale;
              const effSz = bl ? baseSz * 0.65 : baseSz;
              const fam = fontStack(run.r.latin, run.r.ea);
              const spc = (run.r.spc || 0) * fScale;
              const toks = tokenizeRunText(run.text);
              for (const tok of toks) {
                segs.push({
                  text: tok,
                  r: run.r,
                  sz: effSz,
                  baseSz,
                  fam,
                  spc,
                  w: measure(tok, effSz, fam, run.r.b, run.r.i, spc),
                  isSpace: tok === " " || tok === "\t"
                });
              }
            }

            const pLines = [];
            let cur = [];
            let curW = 0;
            let isFirst = true;
            const curLimit = () => (isFirst ? firstW : contW);
            const pushLine = (hardBr) => {
              while (cur.length && cur[cur.length - 1].isSpace) {
                curW -= cur.pop().w;
              }
              const maxSz = cur.length ? cur.reduce((m, s) => Math.max(m, s.baseSz || s.sz), 0) : (para.rDef.sz || 18) * fScale;
              let lh = maxSz * 1.2;
              if (p.lnSpc) {
                if (p.lnSpc.pts != null) lh = Math.max(maxSz * 0.9, p.lnSpc.pts);
                else if (p.lnSpc.pct != null) lh = maxSz * 1.2 * Math.max(0.5, p.lnSpc.pct - lnRed);
              }
              pLines.push({
                segs: cur,
                width: Math.max(0, curW),
                maxSz,
                lh,
                startX: isFirst ? firstStart : contStart,
                availW: curLimit(),
                algn: p.algn || "l",
                hardBr,
                isFirst,
                bullet: isFirst ? para.bulletText : "",
                p,
                rDef: para.rDef,
                spcBef: isFirst ? spcBefore : 0,
                spcAft: 0
              });
              cur = [];
              curW = 0;
              isFirst = false;
            };

            let bulletPrefixW = 0;
            if (para.bulletText) {
              const bSz = (p.buSzPts ? p.buSzPts : (para.rDef.sz || 18) * (p.buSzPct || 1)) * fScale;
              const bFam = fontStack(para.rDef.latin, para.rDef.ea);
              const bw = measure(para.bulletText + " ", bSz, bFam, false, false, 0);
              if (indent >= 0) bulletPrefixW = bw;
            }

            const doWrap = bodyPr.wrap !== "none";
            for (const seg of segs) {
              if (seg.br) {
                pushLine(true);
                continue;
              }
              const lim = curLimit() - (isFirst ? bulletPrefixW : 0);
              if (seg.text === "\t") {
                const tabW = Math.max(12, 36 - ((curW + (isFirst ? firstStart : contStart)) % 36));
                seg.w = tabW;
                cur.push(seg);
                curW += tabW;
                continue;
              }
              if (doWrap && cur.length > 0 && !seg.isSpace && curW + seg.w > lim + 0.5) {
                pushLine(false);
              }
              const newLim = curLimit() - (isFirst ? bulletPrefixW : 0);
              if (doWrap && cur.length === 0 && !seg.isSpace && seg.w > newLim + 0.5 && seg.text.length > 1) {
                let rem = seg.text;
                while (rem.length) {
                  let cut = rem.length;
                  while (cut > 1 && measure(rem.slice(0, cut), seg.sz, seg.fam, seg.r.b, seg.r.i, seg.spc) > newLim) {
                    cut--;
                  }
                  const part = rem.slice(0, cut);
                  const pw = measure(part, seg.sz, seg.fam, seg.r.b, seg.r.i, seg.spc);
                  cur.push({ ...seg, text: part, w: pw });
                  curW += pw;
                  rem = rem.slice(cut);
                  if (rem.length) pushLine(false);
                }
                continue;
              }
              if (cur.length === 0 && seg.isSpace) continue;
              cur.push(seg);
              curW += seg.w;
            }
            pushLine(true);
            if (pLines.length) {
              pLines[pLines.length - 1].isLast = true;
              pLines[pLines.length - 1].spcAft = spcAfter;
            }
            for (const l of pLines) allLines.push(l);
          }

          const cols = Array.from({ length: numCol }, () => ({ lines: [], h: 0 }));
          let ci = 0;
          for (const line of allLines) {
            const addH = line.spcBef + line.lh + line.spcAft;
            if (numCol > 1 && ci < numCol - 1 && cols[ci].lines.length > 0 && cols[ci].h + addH > innerH) {
              ci++;
            }
            cols[ci].lines.push(line);
            cols[ci].h += addH;
          }
          const maxColH = cols.reduce((m, c) => Math.max(m, c.h), 0);
          return { cols, maxColH };
        };

        let fScale = bodyPr.normAutofit && bodyPr.normAutofit.fontScale ? bodyPr.normAutofit.fontScale : 1;
        const lnRed = bodyPr.normAutofit ? bodyPr.normAutofit.lnSpcReduction : 0;
        let lay = layoutWith(fScale, lnRed);
        if (bodyPr.normAutofit && lay.maxColH > innerH + 0.5) {
          for (let iter = 0; iter < 12 && lay.maxColH > innerH + 0.5 && fScale > 0.25; iter++) {
            const ratio = Math.sqrt(innerH / lay.maxColH);
            fScale = Math.max(0.25, fScale * Math.min(0.92, Math.max(0.6, ratio)));
            lay = layoutWith(fScale, lnRed);
          }
        }

        let localMat = curMat;
        let wrapOpen = "";
        let wrapClose = "";
        if (isVert90) {
          const m = matMul(matMul(matTranslate(boxW / 2, boxH / 2), matRotate(90)), matTranslate(-layW / 2, -layH / 2));
          localMat = matMul(curMat, m);
          wrapOpen = `<g transform="translate(${fmt(boxW / 2)},${fmt(boxH / 2)}) rotate(90) translate(${fmt(-layW / 2)},${fmt(-layH / 2)})">`;
          wrapClose = "</g>";
        } else if (isVert270) {
          const m = matMul(matMul(matTranslate(boxW / 2, boxH / 2), matRotate(-90)), matTranslate(-layW / 2, -layH / 2));
          localMat = matMul(curMat, m);
          wrapOpen = `<g transform="translate(${fmt(boxW / 2)},${fmt(boxH / 2)}) rotate(-90) translate(${fmt(-layW / 2)},${fmt(-layH / 2)})">`;
          wrapClose = "</g>";
        }

        const anchorCtr = boolAttr(kid(txBody, "bodyPr"), "anchorCtr", false);
        let svg = wrapOpen;
        for (let ci = 0; ci < lay.cols.length; ci++) {
          const colObj = lay.cols[ci];
          const colX = bodyPr.lIns + ci * (colW + spcCol);
          const lastLine = colObj.lines[colObj.lines.length - 1];
          const colH = colObj.h - (lastLine ? lastLine.spcAft : 0);
          let y = bodyPr.tIns;
          if (bodyPr.anchor === "ctr") y = bodyPr.tIns + (innerH - colH) / 2;
          else if (bodyPr.anchor === "b") y = bodyPr.tIns + (innerH - colH);
          const blockW = anchorCtr ? colObj.lines.reduce((m, l) => Math.max(m, l.width), 0) : 0;
          const blockOff = anchorCtr ? (colW - blockW) / 2 : 0;

          for (const line of colObj.lines) {
            y += line.spcBef;
            const baselineY = y + line.maxSz * 0.88;
            let xStart = colX + line.startX;
            let extraGap = 0;
            let gapCount = 0;
            const isJust = (line.algn === "just" || line.algn === "justLow" || line.algn === "dist") && !line.isLast && !line.hardBr;
            if (anchorCtr) {
              xStart = colX + blockOff + (line.algn === "ctr" ? (blockW - line.width) / 2 : line.algn === "r" ? blockW - line.width : 0);
            } else if (line.algn === "ctr") {
              xStart += (line.availW - line.width) / 2;
            } else if (line.algn === "r") {
              xStart += line.availW - line.width;
            } else if (isJust && line.segs.length > 1) {
              const rem = line.availW - line.width;
              if (rem > 0 && rem < line.availW * 0.5) {
                const spaceSegs = line.segs.filter((s) => s.isSpace).length;
                gapCount = spaceSegs > 0 ? spaceSegs : line.segs.length - 1;
                if (gapCount > 0) extraGap = rem / gapCount;
              }
            }

            if (line.bullet) {
              const bSz = (line.p.buSzPts ? line.p.buSzPts : (line.rDef.sz || 18) * (line.p.buSzPct || 1)) * fScale;
              const bClr = line.p.buClr || (line.segs[0] && line.segs[0].r.color) || line.rDef.color || { hex: "#000000", a: 1 };
              const bFam = fontStack(line.rDef.latin, line.rDef.ea);
              const bx = line.p.indent < 0 ? colX + Math.max(0, line.p.marL + line.p.indent) : xStart;
              const bw = measure(line.bullet + " ", bSz, bFam, false, false, 0);
              svg += `<text x="${fmt(bx)}" y="${fmt(baselineY)}" font-family="${escXml(bFam)}" font-size="${fmt(bSz)}" fill="${bClr.hex}"${bClr.a < 0.999 ? ` fill-opacity="${fmt(bClr.a)}"` : ""}>${escXml(line.bullet)}</text>`;
              if (line.p.indent >= 0) {
                xStart += bw;
              } else if (bx + bw > xStart) {
                xStart = bx + bw;
              }
            }

            let cx = xStart;
            let wordBuf = "";
            let wordX = cx;
            let wordW = 0;
            let wordH = line.maxSz;
            const flushWord = () => {
              if (wordBuf.trim()) {
                const rect = boxToSlideRect(localMat, wordX, y, Math.max(1, wordW), Math.max(1, wordH));
                words.push({ text: wordBuf.trim(), ...rect });
              }
              wordBuf = "";
              wordW = 0;
            };

            let bgSvg = "";
            let textSvg = "";
            let decoSvg = "";
            let textOpen = false;
            let spanBuf = "";
            let spanKey = "";
            let spanAttrs = "";
            const flushSpan = () => {
              if (!spanBuf) return;
              textSvg += `<tspan${spanAttrs}>${escXml(spanBuf)}</tspan>`;
              spanBuf = "";
              spanKey = "";
              spanAttrs = "";
            };
            const closeText = () => {
              flushSpan();
              if (textOpen) {
                textSvg += "</text>";
                textOpen = false;
              }
            };

            const hasSpaces = line.segs.some((s) => s.isSpace);
            for (let si = 0; si < line.segs.length; si++) {
              const seg = line.segs[si];
              if (seg.isSpace) {
                flushWord();
                if (seg.text === "\t" || (extraGap && hasSpaces)) {
                  closeText();
                  cx += seg.w + (extraGap && hasSpaces ? extraGap : 0);
                  continue;
                }
                if (textOpen && spanKey) {
                  spanBuf += seg.text;
                } else {
                  const col = seg.r.color || { hex: "#000000", a: 1 };
                  const sk = `${seg.fam}|${fmt(seg.sz)}|${seg.r.b ? 1 : 0}|${seg.r.i ? 1 : 0}|${fmt(seg.spc)}|${col.hex}|${fmt(col.a)}|${fmt(baselineY)}`;
                  if (!textOpen) {
                    textSvg += `<text x="${fmt(cx)}" y="${fmt(baselineY)}" xml:space="preserve">`;
                    textOpen = true;
                  }
                  spanKey = sk;
                  spanAttrs = ` y="${fmt(baselineY)}" font-family="${escXml(seg.fam)}" font-size="${fmt(seg.sz)}"` +
                    `${seg.r.b ? ' font-weight="bold"' : ""}${seg.r.i ? ' font-style="italic"' : ""}` +
                    `${seg.spc ? ` letter-spacing="${fmt(seg.spc)}"` : ""}` +
                    ` fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}`;
                  spanBuf = seg.text;
                }
                cx += seg.w;
                continue;
              }
              const bl = seg.r.baseline || 0;
              const dy = bl > 0 ? -seg.baseSz * (bl / 100000) : bl < 0 ? seg.baseSz * (-bl / 100000) : 0;
              const ty = baselineY + dy;
              const col = seg.r.color || { hex: "#000000", a: 1 };
              if (seg.r.highlight) {
                bgSvg += `<rect x="${fmt(cx)}" y="${fmt(ty - seg.sz * 0.85)}" width="${fmt(seg.w)}" height="${fmt(seg.sz * 1.15)}" fill="${seg.r.highlight.hex}"${seg.r.highlight.a < 0.999 ? ` fill-opacity="${fmt(seg.r.highlight.a)}"` : ""}/>`;
              }
              const sk = `${seg.fam}|${fmt(seg.sz)}|${seg.r.b ? 1 : 0}|${seg.r.i ? 1 : 0}|${fmt(seg.spc)}|${col.hex}|${fmt(col.a)}|${fmt(ty)}`;
              if (!textOpen) {
                textSvg += `<text x="${fmt(cx)}" y="${fmt(baselineY)}" xml:space="preserve">`;
                textOpen = true;
              }
              if (sk !== spanKey) {
                flushSpan();
                spanKey = sk;
                spanAttrs = ` y="${fmt(ty)}" font-family="${escXml(seg.fam)}" font-size="${fmt(seg.sz)}"` +
                  `${seg.r.b ? ' font-weight="bold"' : ""}${seg.r.i ? ' font-style="italic"' : ""}` +
                  `${seg.spc ? ` letter-spacing="${fmt(seg.spc)}"` : ""}` +
                  ` fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}`;
              }
              spanBuf += seg.text;
              if (seg.r.u && seg.r.u !== "none") {
                const uy = ty + seg.sz * 0.14;
                const uw = Math.max(0.5, seg.sz * 0.06);
                decoSvg += `<line x1="${fmt(cx)}" y1="${fmt(uy)}" x2="${fmt(cx + seg.w)}" y2="${fmt(uy)}" stroke="${col.hex}" stroke-width="${fmt(uw)}"${seg.r.u === "dotted" ? ' stroke-dasharray="1,1"' : ""}/>`;
                if (seg.r.u === "dbl") {
                  decoSvg += `<line x1="${fmt(cx)}" y1="${fmt(uy + uw * 2)}" x2="${fmt(cx + seg.w)}" y2="${fmt(uy + uw * 2)}" stroke="${col.hex}" stroke-width="${fmt(uw)}"/>`;
                }
              }
              if (seg.r.strike && seg.r.strike !== "noStrike") {
                const sy = ty - seg.sz * 0.3;
                const sw = Math.max(0.5, seg.sz * 0.06);
                decoSvg += `<line x1="${fmt(cx)}" y1="${fmt(sy)}" x2="${fmt(cx + seg.w)}" y2="${fmt(sy)}" stroke="${col.hex}" stroke-width="${fmt(sw)}"/>`;
                if (seg.r.strike === "dblStrike") {
                  decoSvg += `<line x1="${fmt(cx)}" y1="${fmt(sy + sw * 2)}" x2="${fmt(cx + seg.w)}" y2="${fmt(sy + sw * 2)}" stroke="${col.hex}" stroke-width="${fmt(sw)}"/>`;
                }
              }
              if (!wordBuf) { wordX = cx; wordH = seg.baseSz; }
              wordBuf += seg.text;
              wordW = (cx + seg.w) - wordX;
              if (extraGap && !hasSpaces && si < line.segs.length - 1) {
                closeText();
                cx += seg.w + extraGap;
              } else {
                cx += seg.w;
              }
            }
            closeText();
            svg += bgSvg + textSvg + decoSvg;
            flushWord();
            y += line.lh + line.spcAft;
          }
        }
        svg += wrapClose;
        return svg;
      };

      const renderTable = async (tblEl, xf, theme, clrMap, curMat) => {
        const tblGrid = kid(tblEl, "tblGrid");
        const gridCols = tblGrid ? kids(tblGrid, "gridCol").map((c) => Math.max(1, numAttr(c, "w", 914400) / EMU)) : [];
        const trs = kids(tblEl, "tr");
        if (!gridCols.length || !trs.length) return "";
        const rawW = gridCols.reduce((a, b) => a + b, 0);
        const scaleX = xf.w > 0 && rawW > 0 ? xf.w / rawW : 1;
        const colWs = gridCols.map((w) => w * scaleX);
        const colXs = [];
        let accX = 0;
        for (const w of colWs) { colXs.push(accX); accX += w; }
        const rowHs = trs.map((trEl) => Math.max(12, numAttr(trEl, "h", 370840) / EMU));
        const rowYs = [];
        let accY = 0;
        for (const h of rowHs) { rowYs.push(accY); accY += h; }

        if (!presRels._tblStyles) {
          const tsMap = new Map();
          const tsRec = presRels.byType.get("tableStyles") && presRels.byType.get("tableStyles")[0];
          const tsPath = (tsRec && tsRec.target) || (zip.getEntry("ppt/tableStyles.xml") ? "ppt/tableStyles.xml" : "");
          if (tsPath) {
            try {
              const tsTxt = await zip.readText(tsPath, signal);
              const tsRoot = tsTxt && parseXml(tsTxt);
              if (tsRoot) {
                for (const st of kids(tsRoot, "tblStyle")) {
                  const sid = (attr(st, "styleId") || "").trim().toLowerCase();
                  if (sid) tsMap.set(sid, st);
                }
              }
            } catch {}
          }
          presRels._tblStyles = tsMap;
        }

        const tblPr = kid(tblEl, "tblPr");
        const firstRow = boolAttr(tblPr, "firstRow", false);
        const lastRow = boolAttr(tblPr, "lastRow", false);
        const firstCol = boolAttr(tblPr, "firstCol", false);
        const lastCol = boolAttr(tblPr, "lastCol", false);
        const bandRow = boolAttr(tblPr, "bandRow", false);
        const bandCol = boolAttr(tblPr, "bandCol", false);
        const styleIdEl = tblPr && kid(tblPr, "tableStyleId");
        const styleGuid = styleIdEl ? (styleIdEl.textContent || "").trim().toLowerCase() : "";
        const tblStyleEl = (tblPr && kid(tblPr, "tblStyle")) || (styleGuid ? presRels._tblStyles.get(styleGuid) : null) || null;
        const isNoGrid = styleGuid === "{2d5abb26-0587-4c30-8999-92f81fd0307c}";
        const isNoStyle = isNoGrid || styleGuid === "{5940675a-b579-460e-94d1-54222c63f5da}";
        const accentHex = "#" + (theme.clrScheme.accent1 || "4F81BD");
        const lightBand = "#" + (theme.clrScheme.lt2 || "EAEFF7");
        const trsMat = shapeTransform(xf);
        const tblMat = matMul(curMat, trsMat.mat);
        let svg = `<g${trsMat.str ? ` transform="${trsMat.str}"` : ""}>`;

        const evalFillNode = (fillWrap, phClr) => {
          if (!fillWrap) return null;
          const fn = ln(fillWrap);
          if (fn === "noFill") return 'fill="none"';
          if (fn === "solidFill") {
            const col = resolveColor(fillWrap, theme, clrMap, phClr);
            return col ? `fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}` : 'fill="none"';
          }
          if (fn === "gradFill") {
            const url = makeGradDef(fillWrap, theme, clrMap, phClr);
            return url ? `fill="${url}"` : 'fill="none"';
          }
          return null;
        };

        const partFill = (partEl) => {
          const tcStyle = partEl && kid(partEl, "tcStyle");
          if (!tcStyle) return null;
          const fillEl = kid(tcStyle, "fill");
          if (fillEl) {
            for (const ch of kids(fillEl)) {
              const r = evalFillNode(ch, null);
              if (r !== null) return r;
            }
          }
          const fillRef = kid(tcStyle, "fillRef");
          if (fillRef) {
            const idx = numAttr(fillRef, "idx", 0);
            const phClr = resolveColor(fillRef, theme, clrMap, null);
            if (idx > 0) {
              const node = idx >= 1001 ? theme.bgFillStyleLst[idx - 1001] : theme.fillStyleLst[idx - 1];
              const res = node && evalFillNode(node, phClr);
              if (res !== null && res !== undefined) return res;
              if (phClr) return `fill="${phClr.hex}"${phClr.a < 0.999 ? ` fill-opacity="${fmt(phClr.a)}"` : ""}`;
            }
          }
          return null;
        };

        const partBorder = (partEl, side) => {
          const tcStyle = partEl && kid(partEl, "tcStyle");
          const bdr = tcStyle && kid(tcStyle, "tcBdr");
          const sideEl = bdr && kid(bdr, side);
          if (!sideEl) return null;
          const lnEl = kid(sideEl, "ln");
          if (lnEl) return resolveStroke(lnEl, null, theme, clrMap);
          const lnRef = kid(sideEl, "lnRef");
          if (lnRef) return resolveStroke(null, { childNodes: [lnRef] }, theme, clrMap);
          return null;
        };

        for (let r = 0; r < trs.length; r++) {
          const tcs = kids(trs[r], "tc");
          for (let c = 0; c < tcs.length && c < colWs.length; c++) {
            const tc = tcs[c];
            if (boolAttr(tc, "hMerge", false) || boolAttr(tc, "vMerge", false)) continue;
            const gSpan = clamp(numAttr(tc, "gridSpan", 1), 1, colWs.length - c);
            const rSpan = clamp(numAttr(tc, "rowSpan", 1), 1, trs.length - r);
            let cw = 0;
            for (let k = 0; k < gSpan; k++) cw += colWs[c + k];
            let ch = 0;
            for (let k = 0; k < rSpan; k++) ch += rowHs[r + k];
            const cx = colXs[c], cy = rowYs[r];
            const tcPr = kid(tc, "tcPr");

            const parts = [];
            if (tblStyleEl) {
              const pushPart = (name) => { const p = kid(tblStyleEl, name); if (p) parts.push(p); };
              pushPart("wholeTbl");
              if (bandRow && !(firstRow && r === 0) && !(lastRow && r === trs.length - 1)) {
                const br = firstRow ? r - 1 : r;
                pushPart(br % 2 === 0 ? "band1H" : "band2H");
              }
              if (bandCol && !(firstCol && c === 0) && !(lastCol && c === colWs.length - 1)) {
                const bc = firstCol ? c - 1 : c;
                pushPart(bc % 2 === 0 ? "band1V" : "band2V");
              }
              if (firstCol && c === 0) pushPart("firstCol");
              if (lastCol && c + gSpan >= colWs.length) pushPart("lastCol");
              if (firstRow && r === 0) pushPart("firstRow");
              if (lastRow && r + rSpan >= trs.length) pushPart("lastRow");
            }

            let fillAttr = 'fill="none"';
            let hasExplicitFill = false;
            if (tcPr) {
              if (kid(tcPr, "noFill")) {
                hasExplicitFill = true;
              } else if (kid(tcPr, "solidFill")) {
                hasExplicitFill = true;
                const col = resolveColor(kid(tcPr, "solidFill"), theme, clrMap, null);
                if (col) fillAttr = `fill="${col.hex}"${col.a < 0.999 ? ` fill-opacity="${fmt(col.a)}"` : ""}`;
              } else if (kid(tcPr, "gradFill")) {
                hasExplicitFill = true;
                const url = makeGradDef(kid(tcPr, "gradFill"), theme, clrMap, null);
                if (url) fillAttr = `fill="${url}"`;
              }
            }
            if (!hasExplicitFill) {
              if (parts.length) {
                for (const part of parts) {
                  const pf = partFill(part);
                  if (pf !== null) fillAttr = pf;
                }
              } else if (!isNoStyle) {
                if (firstRow && r === 0) fillAttr = `fill="${accentHex}"`;
                else if (bandRow && r % 2 === 1) fillAttr = `fill="${lightBand}"`;
              }
            }
            svg += `<rect x="${fmt(cx)}" y="${fmt(cy)}" width="${fmt(cw)}" height="${fmt(ch)}" ${fillAttr}/>`;

            const drawBorder = (bName, side, insideSide, isEdge, x1, y1, x2, y2) => {
              const lnEl = tcPr && kid(tcPr, bName);
              if (lnEl) {
                const st = resolveStroke(lnEl, null, theme, clrMap);
                if (st) svg += `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" ${st}/>`;
                return;
              }
              if (parts.length) {
                let st = null;
                for (const part of parts) {
                  const pb = partBorder(part, isEdge ? side : insideSide) ?? partBorder(part, side);
                  if (pb !== null) st = pb;
                }
                if (st) svg += `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" ${st}/>`;
                return;
              }
              if (!isNoGrid) {
                svg += `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="#BFBFBF" stroke-width="0.5"/>`;
              }
            };
            drawBorder("lnL", "left", "insideV", c === 0, cx, cy, cx, cy + ch);
            drawBorder("lnR", "right", "insideV", c + gSpan >= colWs.length, cx + cw, cy, cx + cw, cy + ch);
            drawBorder("lnT", "top", "insideH", r === 0, cx, cy, cx + cw, cy);
            drawBorder("lnB", "bottom", "insideH", r + rSpan >= trs.length, cx, cy + ch, cx + cw, cy + ch);

            const txBody = kid(tc, "txBody");
            if (txBody) {
              const cellBodyPr = {
                lIns: tcPr && attr(tcPr, "marL") !== null ? numAttr(tcPr, "marL", 91440) / EMU : 7.2,
                rIns: tcPr && attr(tcPr, "marR") !== null ? numAttr(tcPr, "marR", 91440) / EMU : 7.2,
                tIns: tcPr && attr(tcPr, "marT") !== null ? numAttr(tcPr, "marT", 45720) / EMU : 3.6,
                bIns: tcPr && attr(tcPr, "marB") !== null ? numAttr(tcPr, "marB", 45720) / EMU : 3.6,
                anchor: (tcPr && attr(tcPr, "anchor")) || "t",
                wrap: "square", vert: "horz", numCol: 1, spcCol: 0, normAutofit: null
              };
              const cellRPr = {};
              if (parts.length) {
                for (const part of parts) {
                  const txSt = kid(part, "tcTxStyle");
                  if (!txSt) continue;
                  const bAttr = attr(txSt, "b");
                  if (bAttr === "on") cellRPr.b = true;
                  else if (bAttr === "off") cellRPr.b = false;
                  const iAttr = attr(txSt, "i");
                  if (iAttr === "on") cellRPr.i = true;
                  else if (iAttr === "off") cellRPr.i = false;
                  const tcCol = resolveColor(txSt, theme, clrMap, null);
                  if (tcCol) cellRPr.color = tcCol;
                  const fRef = kid(txSt, "fontRef");
                  const fIdx = fRef && attr(fRef, "idx");
                  if (fIdx === "major") { cellRPr.latin = theme.majorLatin; cellRPr.ea = theme.majorEa; }
                  else if (fIdx === "minor") { cellRPr.latin = theme.minorLatin; cellRPr.ea = theme.minorEa; }
                }
              } else if (!hasExplicitFill && !isNoStyle && firstRow && r === 0) {
                cellRPr.color = { hex: "#ffffff", a: 1 };
                cellRPr.b = true;
              }
              const defCol = cellRPr.color || { hex: "#000000", a: 1 };
              const cellChain = Object.keys(cellRPr).length ? [{ def: { defRPr: cellRPr } }] : [];
              const cellMat = matMul(tblMat, matTranslate(cx, cy));
              const inner = renderTextBody(txBody, cw, ch, cellChain, cellBodyPr, theme, clrMap, null, cellMat, defCol);
              if (inner) svg += `<g transform="translate(${fmt(cx)},${fmt(cy)})">${inner}</g>`;
            }
          }
        }
        svg += "</g>";
        return svg;
      };

      const renderChart = async (chartRelId, partRels, xf, theme, clrMap, curMat) => {
        const rec = partRels.map.get(chartRelId);
        if (!rec || rec.external || !rec.target) {
          addMissing(tr(`第 ${slideNum} 頁：無法載入圖表。`, `Slide ${slideNum}: Chart could not be loaded.`));
          return "";
        }
        let chartRoot = null;
        try {
          const txt = await zip.readText(rec.target, signal);
          chartRoot = txt && parseXml(txt);
        } catch (err) {
          if (err && err.name === "AbortError") throw err;
          chartRoot = null;
        }
        const chartEl = chartRoot && kid(chartRoot, "chart");
        const plotArea = chartEl && kid(chartEl, "plotArea");
        if (!plotArea) {
          addMissing(tr(`第 ${slideNum} 頁：圖表資料受損。`, `Slide ${slideNum}: Chart data is damaged.`));
          return "";
        }

        const w = Math.max(10, xf.w || 300), h = Math.max(10, xf.h || 200);
        const trs = shapeTransform(xf);
        const cMat = matMul(curMat, trs.mat);

        const extractCache = (node) => {
          if (!node) return [];
          const readPts = (container) => {
            const pts = [];
            for (const pt of kids(container, "pt")) {
              const idx = numAttr(pt, "idx", pts.length);
              if (!Number.isInteger(idx) || idx < 0 || idx >= 4096) continue;
              const v = kid(pt, "v");
              pts[idx] = v ? v.textContent || "" : "";
            }
            return pts;
          };
          const cache = kid(node, "strCache") || kid(node, "numCache") || kid(node, "strLit") || kid(node, "numLit");
          if (cache) return readPts(cache);
          const ref = kid(node, "strRef") || kid(node, "numRef") || kid(node, "multiLvlStrRef");
          if (ref) {
            const c2 = kid(ref, "strCache") || kid(ref, "numCache");
            if (c2) return extractCache(ref);
            const ml = kid(ref, "multiLvlStrCache");
            if (ml) {
              const lv = kid(ml, "lvl");
              if (lv) return readPts(lv);
            }
          }
          return [];
        };

        const accentPalette = [
          "#" + (theme.clrScheme.accent1 || "4F81BD"),
          "#" + (theme.clrScheme.accent2 || "C0504D"),
          "#" + (theme.clrScheme.accent3 || "9BBB59"),
          "#" + (theme.clrScheme.accent4 || "8064A2"),
          "#" + (theme.clrScheme.accent5 || "4BACC6"),
          "#" + (theme.clrScheme.accent6 || "F79646"),
          ...CHART_PALETTE
        ];

        const parseSeries = (chartNode, isScatter) => kids(chartNode, "ser").map((ser, idx) => {
          const tx = kid(ser, "tx");
          let name = `Series ${idx + 1}`;
          if (tx) {
            const v = kid(tx, "v");
            if (v && v.textContent) name = v.textContent.trim();
            else {
              const arr = extractCache(tx);
              if (arr[0]) name = arr[0];
            }
          }
          const spPr = kid(ser, "spPr");
          let color = accentPalette[idx % accentPalette.length];
          if (spPr) {
            const sf = kid(spPr, "solidFill");
            const lnS = kid(spPr, "ln") && kid(kid(spPr, "ln"), "solidFill");
            const c = resolveColor(sf || lnS, theme, clrMap, null);
            if (c) color = c.hex;
          }
          const dPtColors = {};
          for (const dp of kids(ser, "dPt")) {
            const di = kid(dp, "idx") ? numAttr(kid(dp, "idx"), "val", -1) : -1;
            const dSp = kid(dp, "spPr");
            const dc = dSp && resolveColor(kid(dSp, "solidFill"), theme, clrMap, null);
            if (di >= 0 && dc) dPtColors[di] = dc.hex;
          }
          if (isScatter) {
            const xs = extractCache(kid(ser, "xVal")).map(Number);
            const ys = extractCache(kid(ser, "yVal")).map(Number);
            return { name, color, dPtColors, xs, ys };
          }
          const cats = extractCache(kid(ser, "cat"));
          const vals = extractCache(kid(ser, "val")).map((v) => {
            const n = Number(v);
            return Number.isFinite(n) ? n : 0;
          });
          return { name, color, dPtColors, cats, vals };
        });

        let kind = "";
        let chartNode = null;
        for (const c of kids(plotArea)) {
          const n = ln(c);
          if (n === "barChart" || n === "bar3DChart") { kind = "bar"; chartNode = c; break; }
          if (n === "lineChart" || n === "line3DChart") { kind = "line"; chartNode = c; break; }
          if (n === "areaChart" || n === "area3DChart") { kind = "area"; chartNode = c; break; }
          if (n === "pieChart" || n === "pie3DChart" || n === "doughnutChart") { kind = n === "doughnutChart" ? "doughnut" : "pie"; chartNode = c; break; }
          if (n === "scatterChart") { kind = "scatter"; chartNode = c; break; }
        }
        if (!kind || !chartNode) {
          addMissing(tr(`第 ${slideNum} 頁：不支援此圖表類型。`, `Slide ${slideNum}: Unsupported chart type.`));
          return `<g${trs.str ? ` transform="${trs.str}"` : ""}><rect width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="#999999" stroke-dasharray="4,3"/></g>`;
        }

        const series = parseSeries(chartNode, kind === "scatter");
        const hasValues = series.some((s) => (kind === "scatter" ? s.xs.length > 0 && s.ys.length > 0 : s.vals.length > 0));
        if (!hasValues) {
          addMissing(tr(`第 ${slideNum} 頁：圖表缺少快取數值，無法繪製。`, `Slide ${slideNum}: Chart has no cached values.`));
          return `<g${trs.str ? ` transform="${trs.str}"` : ""}><rect width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="#999999" stroke-dasharray="4,3"/></g>`;
        }

        let title = "";
        const titleEl = kid(chartEl, "title");
        if (titleEl) {
          const rich = findAll(titleEl, "t");
          if (rich.length) title = rich.map((x) => x.textContent || "").join("").trim();
          else {
            const arr = extractCache(kid(titleEl, "tx"));
            if (arr[0]) title = arr[0];
          }
        }
        const legendEl = kid(chartEl, "legend");
        const legPos = legendEl ? (attr(kid(legendEl, "legendPos"), "val") || "r") : "";
        const fam = fontStack(theme.minorLatin, theme.minorEa);
        const fontSz = clamp(Math.min(w, h) * 0.045, 7, 11);

        let svg = `<g${trs.str ? ` transform="${trs.str}"` : ""}>`;
        const cSp = kid(chartRoot, "spPr");
        const bgCol = cSp && resolveColor(kid(cSp, "solidFill"), theme, clrMap, null);
        if (bgCol) svg += `<rect width="${fmt(w)}" height="${fmt(h)}" fill="${bgCol.hex}" fill-opacity="${fmt(bgCol.a)}"/>`;

        let pL = kind === "pie" || kind === "doughnut" ? 12 : 42;
        let pR = 14;
        let pT = title ? fontSz * 2.4 : 14;
        let pB = kind === "pie" || kind === "doughnut" ? 12 : 28;
        if (legendEl) {
          if (legPos === "r") pR = Math.min(w * 0.3, 95);
          else if (legPos === "l") pL += Math.min(w * 0.28, 90);
          else if (legPos === "b") pB += 22;
          else if (legPos === "t") pT += 20;
        }
        const pw = Math.max(20, w - pL - pR);
        const ph = Math.max(20, h - pT - pB);

        const pushChartText = (tx, x, y, sz, anchor = "start", color = "#333333", bold = false) => {
          if (!tx) return;
          svg += `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" font-family="${escXml(fam)}" font-size="${fmt(sz)}"${bold ? ' font-weight="bold"' : ""} fill="${color}">${escXml(tx)}</text>`;
          const tw = measure(tx, sz, fam, bold, false, 0);
          const lx = anchor === "middle" ? x - tw / 2 : anchor === "end" ? x - tw : x;
          words.push({ text: tx, ...boxToSlideRect(cMat, lx, y - sz, tw, sz) });
        };

        if (title) pushChartText(title, w / 2, fontSz * 1.6, fontSz * 1.25, "middle", "#222222", true);

        const cats = series[0].cats && series[0].cats.length ? series[0].cats : Array.from({ length: Math.max(...series.map((s) => (s.vals || []).length), 1) }, (_, i) => String(i + 1));

        if (kind === "pie" || kind === "doughnut") {
          const s0 = series[0];
          const total = s0.vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
          const cx = pL + pw / 2, cy = pT + ph / 2;
          const r = Math.min(pw, ph) * 0.45;
          const ir = kind === "doughnut" ? r * 0.5 : 0;
          let ang = -Math.PI / 2;
          for (let i = 0; i < s0.vals.length; i++) {
            const v = Math.max(0, s0.vals[i]);
            if (v <= 0) continue;
            const sw = (v / total) * Math.PI * 2;
            const col = s0.dPtColors[i] || accentPalette[i % accentPalette.length];
            const a2 = ang + Math.min(sw, Math.PI * 2 - 1e-4);
            const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
            const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
            const lg = sw > Math.PI ? 1 : 0;
            if (ir > 0) {
              const ix1 = cx + ir * Math.cos(a2), iy1 = cy + ir * Math.sin(a2);
              const ix2 = cx + ir * Math.cos(ang), iy2 = cy + ir * Math.sin(ang);
              svg += `<path d="M${fmt(x1)},${fmt(y1)} A${fmt(r)},${fmt(r)} 0 ${lg} 1 ${fmt(x2)},${fmt(y2)} L${fmt(ix1)},${fmt(iy1)} A${fmt(ir)},${fmt(ir)} 0 ${lg} 0 ${fmt(ix2)},${fmt(iy2)} Z" fill="${col}" stroke="#ffffff" stroke-width="1"/>`;
            } else {
              svg += `<path d="M${fmt(cx)},${fmt(cy)} L${fmt(x1)},${fmt(y1)} A${fmt(r)},${fmt(r)} 0 ${lg} 1 ${fmt(x2)},${fmt(y2)} Z" fill="${col}" stroke="#ffffff" stroke-width="1"/>`;
            }
            ang += sw;
          }
        } else if (kind === "scatter") {
          const allX = series.flatMap((s) => s.xs.filter(Number.isFinite));
          const allY = series.flatMap((s) => s.ys.filter(Number.isFinite));
          const tx = niceTicks(Math.min(0, ...allX), Math.max(...allX), 4);
          const ty = niceTicks(Math.min(0, ...allY), Math.max(...allY), 4);
          const mapX = (v) => pL + ((v - tx.min) / Math.max(1e-9, tx.max - tx.min)) * pw;
          const mapY = (v) => pT + ph - ((v - ty.min) / Math.max(1e-9, ty.max - ty.min)) * ph;
          for (const v of ty.ticks) {
            const yy = mapY(v);
            svg += `<line x1="${fmt(pL)}" y1="${fmt(yy)}" x2="${fmt(pL + pw)}" y2="${fmt(yy)}" stroke="#E0E0E0" stroke-width="0.6"/>`;
            pushChartText(String(v), pL - 4, yy + fontSz * 0.35, fontSz * 0.85, "end", "#555555");
          }
          for (const v of tx.ticks) {
            const xx = mapX(v);
            svg += `<line x1="${fmt(xx)}" y1="${fmt(pT)}" x2="${fmt(xx)}" y2="${fmt(pT + ph)}" stroke="#E0E0E0" stroke-width="0.6"/>`;
            pushChartText(String(v), xx, pT + ph + fontSz * 1.2, fontSz * 0.85, "middle", "#555555");
          }
          svg += `<line x1="${fmt(pL)}" y1="${fmt(pT)}" x2="${fmt(pL)}" y2="${fmt(pT + ph)}" stroke="#888888" stroke-width="0.8"/>`;
          svg += `<line x1="${fmt(pL)}" y1="${fmt(pT + ph)}" x2="${fmt(pL + pw)}" y2="${fmt(pT + ph)}" stroke="#888888" stroke-width="0.8"/>`;
          const sStyle = attr(kid(chartNode, "scatterStyle"), "val") || "marker";
          for (const s of series) {
            const pts = [];
            const len = Math.min(s.xs.length, s.ys.length);
            for (let i = 0; i < len; i++) {
              if (Number.isFinite(s.xs[i]) && Number.isFinite(s.ys[i])) pts.push([mapX(s.xs[i]), mapY(s.ys[i])]);
            }
            if (sStyle.includes("line") && pts.length > 1) {
              svg += `<polyline fill="none" stroke="${s.color}" stroke-width="1.5" points="${pts.map((p) => `${fmt(p[0])},${fmt(p[1])}`).join(" ")}"/>`;
            }
            for (const [px, py] of pts) {
              svg += `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="3" fill="${s.color}"/>`;
            }
          }
        } else {
          const isHorzBar = kind === "bar" && attr(kid(chartNode, "barDir"), "val") === "bar";
          const grp = attr(kid(chartNode, "grouping"), "val") || "clustered";
          const isStacked = grp === "stacked" || grp === "percentStacked";
          const isPct = grp === "percentStacked";
          const nCat = Math.max(1, cats.length);
          let minV = 0, maxV = 0;
          if (isPct) {
            minV = 0; maxV = 100;
          } else if (isStacked) {
            for (let i = 0; i < nCat; i++) {
              let posSum = 0, negSum = 0;
              for (const s of series) {
                const v = s.vals[i] || 0;
                if (v >= 0) posSum += v; else negSum += v;
              }
              if (posSum > maxV) maxV = posSum;
              if (negSum < minV) minV = negSum;
            }
          } else {
            for (const s of series) {
              for (const v of s.vals) {
                if (v > maxV) maxV = v;
                if (v < minV) minV = v;
              }
            }
          }
          const tInfo = niceTicks(minV, maxV, 4);
          const span = Math.max(1e-9, tInfo.max - tInfo.min);

          if (isHorzBar) {
            const mapX = (v) => pL + ((v - tInfo.min) / span) * pw;
            const zeroX = mapX(0);
            for (const v of tInfo.ticks) {
              const xx = mapX(v);
              svg += `<line x1="${fmt(xx)}" y1="${fmt(pT)}" x2="${fmt(xx)}" y2="${fmt(pT + ph)}" stroke="#E0E0E0" stroke-width="0.6"/>`;
              pushChartText(isPct ? `${v}%` : String(v), xx, pT + ph + fontSz * 1.2, fontSz * 0.85, "middle", "#555555");
            }
            const catH = ph / nCat;
            for (let i = 0; i < nCat; i++) {
              const cy = pT + i * catH;
              pushChartText(String(cats[i] || ""), pL - 4, cy + catH / 2 + fontSz * 0.3, fontSz * 0.85, "end", "#555555");
              const tot = isPct ? (series.reduce((a, s) => a + Math.abs(s.vals[i] || 0), 0) || 1) : 1;
              let stackPos = 0, stackNeg = 0;
              const barH = isStacked ? catH * 0.65 : (catH * 0.72) / Math.max(1, series.length);
              for (let si = 0; si < series.length; si++) {
                const s = series[si];
                const raw = s.vals[i] || 0;
                const v = isPct ? (raw / tot) * 100 : raw;
                const col = s.dPtColors[i] || s.color;
                if (isStacked) {
                  const base = v >= 0 ? stackPos : stackNeg;
                  const x1 = mapX(base), x2 = mapX(base + v);
                  if (v >= 0) stackPos += v; else stackNeg += v;
                  svg += `<rect x="${fmt(Math.min(x1, x2))}" y="${fmt(cy + (catH - barH) / 2)}" width="${fmt(Math.max(0.5, Math.abs(x2 - x1)))}" height="${fmt(barH)}" fill="${col}"/>`;
                } else {
                  const x2 = mapX(v);
                  const by = cy + catH * 0.14 + si * barH;
                  svg += `<rect x="${fmt(Math.min(zeroX, x2))}" y="${fmt(by)}" width="${fmt(Math.max(0.5, Math.abs(x2 - zeroX)))}" height="${fmt(Math.max(1, barH - 1))}" fill="${col}"/>`;
                }
              }
            }
            svg += `<line x1="${fmt(zeroX)}" y1="${fmt(pT)}" x2="${fmt(zeroX)}" y2="${fmt(pT + ph)}" stroke="#888888" stroke-width="0.8"/>`;
          } else {
            const mapY = (v) => pT + ph - ((v - tInfo.min) / span) * ph;
            const zeroY = mapY(0);
            for (const v of tInfo.ticks) {
              const yy = mapY(v);
              svg += `<line x1="${fmt(pL)}" y1="${fmt(yy)}" x2="${fmt(pL + pw)}" y2="${fmt(yy)}" stroke="#E0E0E0" stroke-width="0.6"/>`;
              pushChartText(isPct ? `${v}%` : String(v), pL - 4, yy + fontSz * 0.35, fontSz * 0.85, "end", "#555555");
            }
            const catW = pw / nCat;
            for (let i = 0; i < nCat; i++) {
              pushChartText(String(cats[i] || ""), pL + (i + 0.5) * catW, pT + ph + fontSz * 1.25, fontSz * 0.85, "middle", "#555555");
            }
            if (kind === "bar") {
              for (let i = 0; i < nCat; i++) {
                const cx = pL + i * catW;
                const tot = isPct ? (series.reduce((a, s) => a + Math.abs(s.vals[i] || 0), 0) || 1) : 1;
                let stackPos = 0, stackNeg = 0;
                const barW = isStacked ? catW * 0.62 : (catW * 0.72) / Math.max(1, series.length);
                for (let si = 0; si < series.length; si++) {
                  const s = series[si];
                  const raw = s.vals[i] || 0;
                  const v = isPct ? (raw / tot) * 100 : raw;
                  const col = s.dPtColors[i] || s.color;
                  if (isStacked) {
                    const base = v >= 0 ? stackPos : stackNeg;
                    const y1 = mapY(base), y2 = mapY(base + v);
                    if (v >= 0) stackPos += v; else stackNeg += v;
                    svg += `<rect x="${fmt(cx + (catW - barW) / 2)}" y="${fmt(Math.min(y1, y2))}" width="${fmt(barW)}" height="${fmt(Math.max(0.5, Math.abs(y1 - y2)))}" fill="${col}"/>`;
                  } else {
                    const y2 = mapY(v);
                    const bx = cx + catW * 0.14 + si * barW;
                    svg += `<rect x="${fmt(bx)}" y="${fmt(Math.min(zeroY, y2))}" width="${fmt(Math.max(1, barW - 1))}" height="${fmt(Math.max(0.5, Math.abs(zeroY - y2)))}" fill="${col}"/>`;
                  }
                }
              }
            } else if (kind === "line") {
              for (const s of series) {
                const pts = [];
                for (let i = 0; i < nCat; i++) {
                  pts.push([pL + (i + 0.5) * catW, mapY(s.vals[i] || 0)]);
                }
                svg += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${pts.map((p) => `${fmt(p[0])},${fmt(p[1])}`).join(" ")}"/>`;
                for (const [px, py] of pts) svg += `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="2.8" fill="${s.color}"/>`;
              }
            } else if (kind === "area") {
              const prevTop = Array(nCat).fill(0);
              for (const s of series) {
                const topPts = [];
                const botPts = [];
                for (let i = 0; i < nCat; i++) {
                  const xx = pL + (i + 0.5) * catW;
                  const base = isStacked ? prevTop[i] : 0;
                  const val = base + (s.vals[i] || 0);
                  if (isStacked) prevTop[i] = val;
                  topPts.push([xx, mapY(val)]);
                  botPts.push([xx, mapY(base)]);
                }
                const poly = [...topPts, ...botPts.reverse()].map((p) => `${fmt(p[0])},${fmt(p[1])}`).join(" ");
                svg += `<polygon points="${poly}" fill="${s.color}" fill-opacity="0.7" stroke="${s.color}" stroke-width="1"/>`;
              }
            }
            svg += `<line x1="${fmt(pL)}" y1="${fmt(pT)}" x2="${fmt(pL)}" y2="${fmt(pT + ph)}" stroke="#888888" stroke-width="0.8"/>`;
            svg += `<line x1="${fmt(pL)}" y1="${fmt(zeroY)}" x2="${fmt(pL + pw)}" y2="${fmt(zeroY)}" stroke="#888888" stroke-width="0.8"/>`;
          }
        }

        if (legendEl) {
          const items = (kind === "pie" || kind === "doughnut")
            ? cats.map((c, i) => ({ label: String(c), color: (series[0].dPtColors[i]) || accentPalette[i % accentPalette.length] }))
            : series.map((s) => ({ label: s.name, color: s.color }));
          if (legPos === "r" || legPos === "l") {
            const lx = legPos === "r" ? pL + pw + 8 : 8;
            let ly = pT + 6;
            for (const it of items) {
              if (ly > h - 8) break;
              svg += `<rect x="${fmt(lx)}" y="${fmt(ly)}" width="8" height="8" fill="${it.color}"/>`;
              pushChartText(it.label, lx + 12, ly + 7.5, fontSz * 0.85, "start", "#333333");
              ly += fontSz * 1.45;
            }
          } else {
            let lx = pL;
            const ly = legPos === "t" ? (title ? fontSz * 2.1 : 6) : h - 14;
            for (const it of items) {
              svg += `<rect x="${fmt(lx)}" y="${fmt(ly)}" width="8" height="8" fill="${it.color}"/>`;
              pushChartText(it.label, lx + 11, ly + 7.5, fontSz * 0.85, "start", "#333333");
              lx += 18 + measure(it.label, fontSz * 0.85, fam, false, false, 0);
            }
          }
        }
        svg += "</g>";
        return svg;
      };

      const renderNode = async (el, ctx, curMat, depth = 0) => {
        if (!el || depth > MAX_DEPTH) return "";
        checkAbort(signal);
        const tag = ln(el);
        try {
          if (tag === "grpSp") {
            const grpPr = kid(el, "grpSpPr");
            const xf = parseXfrm(grpPr && kid(grpPr, "xfrm")) || { x: 0, y: 0, w: 0, h: 0, chX: 0, chY: 0, chW: 0, chH: 0, rot: 0, flipH: false, flipV: false };
            const gt = groupTransform(xf);
            const nextMat = matMul(curMat, gt.mat);
            let inner = "";
            for (const ch of expandKids(el)) {
              const cn = ln(ch);
              if (cn === "sp" || cn === "pic" || cn === "grpSp" || cn === "cxnSp" || cn === "graphicFrame") {
                inner += await renderNode(ch, ctx, nextMat, depth + 1);
              }
            }
            return inner ? `<g transform="${gt.str}">${inner}</g>` : "";
          }

          if (tag === "pic") {
            const nvPic = kid(el, "nvPicPr");
            const nvPr = nvPic && kid(nvPic, "nvPr");
            if (nvPr && (kid(nvPr, "videoFile") || kid(nvPr, "quickTimeFile"))) {
              addMissing(tr(`第 ${slideNum} 頁：無法顯示影片內容。`, `Slide ${slideNum}: Video content not supported.`));
            }
            if (nvPr && (kid(nvPr, "audioFile") || kid(nvPr, "wavAudioFile"))) {
              addMissing(tr(`第 ${slideNum} 頁：無法顯示音訊內容。`, `Slide ${slideNum}: Audio content not supported.`));
            }
            const ph = parsePh(el);
            const layPh = ph ? findPlaceholder(ctx.layoutPh, ph) : null;
            const masPh = ph ? findPlaceholder(ctx.masterPh, ph) : null;
            const spPr = kid(el, "spPr");
            const pickXf = (e) => parseXfrm(e && kid(e, "spPr") && kid(kid(e, "spPr"), "xfrm"));
            const xf = mergeObj(mergeObj(pickXf(masPh) || {}, pickXf(layPh) || {}), pickXf(el) || {});
            if (!xf.w || !xf.h) return "";
            const geom = spPr && kid(spPr, "prstGeom");
            const cust = spPr && kid(spPr, "custGeom");
            const gRes = cust
              ? evalCustGeom(cust, xf.w, xf.h)
              : presetPath(geom ? attr(geom, "prst") : "rect", xf.w, xf.h, readAdjs(geom));
            const trs = shapeTransform(xf);
            const blipFill = kid(el, "blipFill");
            const b = await renderBlipSvg(blipFill, ctx.rels, xf.w, xf.h, gRes.d, gRes.evenOdd);
            const strokeAttr = resolveStroke(spPr && kid(spPr, "ln"), kid(el, "style"), ctx.theme, ctx.clrMap);
            const shAttr = makeShadowFilter(spPr && kid(spPr, "effectLst"), ctx.theme, ctx.clrMap, null);
            let inner = "";
            if (b.failed) {
              inner += `<path d="${gRes.d}" fill="none" stroke="#AAAAAA" stroke-width="1" stroke-dasharray="4,3"/>`;
            } else {
              inner += b.svg;
            }
            if (strokeAttr) inner += `<path d="${gRes.d}" fill="none" ${strokeAttr}/>`;
            return `<g${trs.str ? ` transform="${trs.str}"` : ""}${shAttr}>${inner}</g>`;
          }

          if (tag === "graphicFrame") {
            const xf = parseXfrm(kid(el, "xfrm"));
            if (!xf || !xf.w || !xf.h) return "";
            const graphic = kid(el, "graphic");
            const gData = graphic && kid(graphic, "graphicData");
            if (!gData) return "";
            const tbl = kid(gData, "tbl");
            if (tbl) return renderTable(tbl, xf, ctx.theme, ctx.clrMap, curMat);
            const chEl = kid(gData, "chart");
            if (chEl) {
              const rid = attr(chEl, "r:id");
              return renderChart(rid, ctx.rels, xf, ctx.theme, ctx.clrMap, curMat);
            }
            const dgm = kid(gData, "relIds");
            if (dgm) {
              let drawPath = "";
              const dmId = attr(dgm, "r:dm");
              const dmRec = dmId && ctx.rels.map.get(dmId);
              if (dmRec && dmRec.target) {
                try {
                  const dmTxt = await zip.readText(dmRec.target, signal);
                  const dmRoot = dmTxt && parseXml(dmTxt);
                  const extEl = dmRoot && findAll(dmRoot, "dataModelExt")[0];
                  const drawRid = extEl && attr(extEl, "relId");
                  const drawRec = drawRid && ctx.rels.map.get(drawRid);
                  if (drawRec && drawRec.target) drawPath = drawRec.target;
                } catch {}
              }
              if (!drawPath) {
                const drList = ctx.rels.byType.get("diagramDrawing");
                if (drList && drList.length && drList[0].target) drawPath = drList[0].target;
              }
              if (drawPath) {
                try {
                  const dTxt = await zip.readText(drawPath, signal);
                  const dRoot = dTxt && parseXml(dTxt);
                  const spTree = dRoot && kid(dRoot, "spTree");
                  if (spTree) {
                    const dRels = await parseRels(zip, drawPath, signal);
                    const dCtx = { ...ctx, rels: dRels, layoutPh: null, masterPh: null };
                    const trs = shapeTransform(xf);
                    const dMat = matMul(curMat, trs.mat);
                    let inner = "";
                    for (const sc of expandKids(spTree)) {
                      const sn = ln(sc);
                      if (sn === "sp" || sn === "pic" || sn === "grpSp" || sn === "cxnSp") {
                        inner += await renderNode(sc, dCtx, dMat, depth + 1);
                      }
                    }
                    return `<g${trs.str ? ` transform="${trs.str}"` : ""}>${inner}</g>`;
                  }
                } catch (err) {
                  if (err && err.name === "AbortError") throw err;
                }
              }
              addMissing(tr(`第 ${slideNum} 頁：SmartArt 缺少繪圖資料，無法顯示。`, `Slide ${slideNum}: SmartArt has no drawing fallback.`));
              const trs = shapeTransform(xf);
              return `<g${trs.str ? ` transform="${trs.str}"` : ""}><rect width="${fmt(xf.w)}" height="${fmt(xf.h)}" fill="none" stroke="#AAAAAA" stroke-dasharray="4,3"/></g>`;
            }
            const ole = kid(gData, "oleObj") || findAll(gData, "oleObj")[0];
            if (ole) {
              addMissing(tr(`第 ${slideNum} 頁：無法顯示 OLE 內嵌物件。`, `Slide ${slideNum}: OLE embedded object not supported.`));
              const pic = kid(ole, "pic");
              if (pic) return renderNode(pic, ctx, curMat, depth + 1);
              const trs = shapeTransform(xf);
              return `<g${trs.str ? ` transform="${trs.str}"` : ""}><rect width="${fmt(xf.w)}" height="${fmt(xf.h)}" fill="none" stroke="#AAAAAA" stroke-dasharray="4,3"/></g>`;
            }
            return "";
          }

          if (tag === "sp" || tag === "cxnSp") {
            const ph = parsePh(el);
            const layPh = ph ? findPlaceholder(ctx.layoutPh, ph) : null;
            const layPhInfo = layPh ? parsePh(layPh) : null;
            const effType = ph ? (ph.type || (layPhInfo && layPhInfo.type) || "") : "";
            const masPh = ph ? findPlaceholder(ctx.masterPh, { type: effType, idx: "" }) : null;
            const spPr = kid(el, "spPr");
            const laySpPr = layPh && kid(layPh, "spPr");
            const masSpPr = masPh && kid(masPh, "spPr");
            const pickXf = (s) => parseXfrm(s && kid(s, "xfrm")) || {};
            const xf = mergeObj(mergeObj(pickXf(masSpPr), pickXf(laySpPr)), pickXf(spPr));
            const w = Math.max(0, finite(xf.w, 0));
            const h = Math.max(0, finite(xf.h, 0));
            if (w === 0 && h === 0) return "";
            const styleEl = kid(el, "style") || (layPh && kid(layPh, "style")) || (masPh && kid(masPh, "style"));
            const cust = (spPr && kid(spPr, "custGeom")) || (laySpPr && kid(laySpPr, "custGeom")) || (masSpPr && kid(masSpPr, "custGeom"));
            const geom = (spPr && kid(spPr, "prstGeom")) || (laySpPr && kid(laySpPr, "prstGeom")) || (masSpPr && kid(masSpPr, "prstGeom"));
            const defPrst = tag === "cxnSp" ? "straightConnector1" : "rect";
            const gRes = cust
              ? evalCustGeom(cust, w, h)
              : presetPath((geom && attr(geom, "prst")) || defPrst, w, h, readAdjs(geom));

            const fillSrc = [spPr, laySpPr, masSpPr].find((s) => s && (kid(s, "noFill") || kid(s, "solidFill") || kid(s, "gradFill") || kid(s, "blipFill") || kid(s, "pattFill")));
            const fillRels = fillSrc === laySpPr && ctx.layoutRels ? ctx.layoutRels : fillSrc === masSpPr && ctx.masterRels ? ctx.masterRels : ctx.rels;
            const fillRes = gRes.open
              ? { fillAttr: 'fill="none"', extraSvg: "", emptyFrame: false }
              : await resolveFill(fillSrc, styleEl, ctx.theme, ctx.clrMap, fillRels, w, h, gRes.d, gRes.evenOdd);
            const lnSrc = (spPr && kid(spPr, "ln")) || (laySpPr && kid(laySpPr, "ln")) || (masSpPr && kid(masSpPr, "ln"));
            const strokeAttr = resolveStroke(lnSrc, styleEl, ctx.theme, ctx.clrMap);
            const effSrc = (spPr && kid(spPr, "effectLst")) || (laySpPr && kid(laySpPr, "effectLst")) || (masSpPr && kid(masSpPr, "effectLst"));
            const shAttr = makeShadowFilter(effSrc, ctx.theme, ctx.clrMap, null);
            const trs = shapeTransform({ ...xf, w, h });
            const spMat = matMul(curMat, trs.mat);

            let inner = "";
            if (fillRes.extraSvg) inner += fillRes.extraSvg;
            if (fillRes.emptyFrame) {
              inner += `<path d="${gRes.d}" fill="none" stroke="#AAAAAA" stroke-width="1" stroke-dasharray="4,3"/>`;
            } else if (fillRes.fillAttr !== 'fill="none"' || strokeAttr) {
              inner += `<path d="${gRes.d}" ${fillRes.fillAttr}${gRes.evenOdd ? ' fill-rule="evenodd"' : ""}${strokeAttr ? " " + strokeAttr : ""}/>`;
            }

            const txBody = kid(el, "txBody");
            if (txBody && tag === "sp") {
              const chain = [];
              const fontRef = styleEl && kid(styleEl, "fontRef");
              const fontCol = fontRef ? resolveColor(fontRef, ctx.theme, ctx.clrMap, null) : null;
              const fidx = fontRef ? attr(fontRef, "idx") : null;
              const fontStyle = fidx && fidx !== "none"
                ? { def: { defRPr: { latin: fidx === "major" ? ctx.theme.majorLatin : ctx.theme.minorLatin, ea: fidx === "major" ? ctx.theme.majorEa : ctx.theme.minorEa, color: fontCol || undefined } } }
                : (fontCol ? { def: { defRPr: { color: fontCol } } } : null);
              if (ctx.presDefTxt) chain.push(ctx.presDefTxt);
              if (ph && fontStyle) chain.push(fontStyle);
              if (ctx.masterTxStyles) {
                if (ph && (effType === "title" || effType === "ctrTitle") && ctx.masterTxStyles.title) chain.push(ctx.masterTxStyles.title);
                else if (ph && (effType === "body" || effType === "subTitle" || effType === "obj" || !effType) && ctx.masterTxStyles.body) chain.push(ctx.masterTxStyles.body);
                else if (ctx.masterTxStyles.other) chain.push(ctx.masterTxStyles.other);
              }
              if (masPh && kid(masPh, "txBody")) chain.push(parseLstStyle(kid(kid(masPh, "txBody"), "lstStyle"), ctx.theme, ctx.clrMap, null));
              if (layPh && kid(layPh, "txBody")) chain.push(parseLstStyle(kid(kid(layPh, "txBody"), "lstStyle"), ctx.theme, ctx.clrMap, null));
              if (!ph && fontStyle) chain.push(fontStyle);
              let baseBodyPr = parseBodyPr(masPh && kid(masPh, "txBody") && kid(kid(masPh, "txBody"), "bodyPr"), null);
              baseBodyPr = parseBodyPr(layPh && kid(layPh, "txBody") && kid(kid(layPh, "txBody"), "bodyPr"), baseBodyPr);
              inner += renderTextBody(txBody, w, h, chain, baseBodyPr, ctx.theme, ctx.clrMap, fontCol, spMat, fontCol);
            }
            if (!inner) return "";
            return `<g${trs.str ? ` transform="${trs.str}"` : ""}${shAttr}>${inner}</g>`;
          }
        } catch (err) {
          if (err && err.name === "AbortError") throw err;
          addMissing(tr(`第 ${slideNum} 頁：部分受損元件已略過。`, `Slide ${slideNum}: A damaged element was skipped.`));
          return "";
        }
        return "";
      };

      const renderBg = async (bgEl, bgRels, theme, clrMap) => {
        const fullRect = `M0,0 L${fmt(slideW)},0 L${fmt(slideW)},${fmt(slideH)} L0,${fmt(slideH)} Z`;
        if (!bgEl) return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="#ffffff"/>`;
        const bgPr = kid(bgEl, "bgPr");
        if (bgPr) {
          const res = await resolveFill(bgPr, null, theme, clrMap, bgRels, slideW, slideH, fullRect, false);
          if (res.extraSvg) return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="#ffffff"/>${res.extraSvg}`;
          if (res.fillAttr !== 'fill="none"') return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" ${res.fillAttr}/>`;
          return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="#ffffff"/>`;
        }
        const bgRef = kid(bgEl, "bgRef");
        if (bgRef) {
          const idx = numAttr(bgRef, "idx", 0);
          const phClr = resolveColor(bgRef, theme, clrMap, null);
          let fillNode = null;
          if (idx >= 1001 && theme.bgFillStyleLst[idx - 1001]) fillNode = theme.bgFillStyleLst[idx - 1001];
          else if (idx > 0 && idx < 1000 && theme.fillStyleLst[idx - 1]) fillNode = theme.fillStyleLst[idx - 1];
          if (fillNode) {
            const fn = ln(fillNode);
            if (fn === "solidFill") {
              const col = resolveColor(fillNode, theme, clrMap, phClr);
              if (col) return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="${col.hex}" fill-opacity="${fmt(col.a)}"/>`;
            } else if (fn === "gradFill") {
              const url = makeGradDef(fillNode, theme, clrMap, phClr);
              if (url) return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="${url}"/>`;
            } else if (fn === "pattFill") {
              const col = avgPatternColor(fillNode, theme, clrMap, phClr);
              return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="${col.hex}" fill-opacity="${fmt(col.a)}"/>`;
            }
          }
          if (phClr) return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="${phClr.hex}" fill-opacity="${fmt(phClr.a)}"/>`;
        }
        return `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="#ffffff"/>`;
      };

      try {
        const sldTxt = await zip.readText(slidePath, signal);
        if (!sldTxt) throw new Error("missing slide");
        const sldRoot = parseXml(sldTxt);
        hidden = attr(sldRoot, "show") === "0" || attr(sldRoot, "show") === "false";
        const showMasterSp = attr(sldRoot, "showMasterSp") !== "0" && attr(sldRoot, "showMasterSp") !== "false";
        const sldRels = await parseRels(zip, slidePath, signal);

        const layRec = sldRels.byType.get("slideLayout") && sldRels.byType.get("slideLayout")[0];
        const layout = layRec && layRec.target ? await loadLayout(layRec.target) : null;
        const master = layout && layout.master ? layout.master : null;
        const presThemeRec = presRels.byType.get("theme") && presRels.byType.get("theme")[0];
        const theme = (master && master.theme) || await loadTheme(presThemeRec ? presThemeRec.target : "");

        const ovr = kid(sldRoot, "clrMapOvr");
        const ovrMap = ovr && kid(ovr, "overrideClrMapping");
        const clrMap = ovrMap ? parseClrMap(ovrMap, layout ? layout.clrMap : DEF_CLR_MAP) : (layout ? { ...layout.clrMap } : { ...DEF_CLR_MAP });
        const presDefTxt = presDefTxtEl ? parseLstStyle(presDefTxtEl, theme, clrMap, null) : null;
        const masterTxsEl = master && master.root && kid(master.root, "txStyles");
        const slideMasterTxStyles = masterTxsEl ? {
          title: parseLstStyle(kid(masterTxsEl, "titleStyle"), theme, clrMap, null),
          body: parseLstStyle(kid(masterTxsEl, "bodyStyle"), theme, clrMap, null),
          other: parseLstStyle(kid(masterTxsEl, "otherStyle"), theme, clrMap, null)
        } : (master ? master.txStyles : null);

        const cSld = kid(sldRoot, "cSld");
        const sldBg = cSld && kid(cSld, "bg");
        if (sldBg) bodySvg += await renderBg(sldBg, sldRels, theme, clrMap);
        else if (layout && layout.bg) bodySvg += await renderBg(layout.bg, layout.rels, theme, clrMap);
        else if (master && master.bg) bodySvg += await renderBg(master.bg, master.rels, theme, clrMap);
        else bodySvg += `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="#ffffff"/>`;

        const idMat = [1, 0, 0, 1, 0, 0];
        if (showMasterSp && (!layout || layout.showMasterSp) && master) {
          const mCtx = { theme, clrMap, rels: master.rels, layoutRels: null, masterRels: master.rels, layoutPh: null, masterPh: null, masterTxStyles: slideMasterTxStyles, presDefTxt };
          for (const el of master.phIndex.nonPh) {
            bodySvg += await renderNode(el, mCtx, idMat, 0);
          }
        }
        if (showMasterSp && layout) {
          const lCtx = { theme, clrMap, rels: layout.rels, layoutRels: layout.rels, masterRels: master ? master.rels : null, layoutPh: null, masterPh: master ? master.phIndex : null, masterTxStyles: slideMasterTxStyles, presDefTxt };
          for (const el of layout.phIndex.nonPh) {
            bodySvg += await renderNode(el, lCtx, idMat, 0);
          }
        }

        const spTree = cSld && kid(cSld, "spTree");
        const sCtx = {
          theme, clrMap, rels: sldRels,
          layoutRels: layout ? layout.rels : null,
          masterRels: master ? master.rels : null,
          layoutPh: layout ? layout.phIndex : null,
          masterPh: master ? master.phIndex : null,
          masterTxStyles: slideMasterTxStyles,
          presDefTxt
        };
        if (spTree) {
          for (const el of expandKids(spTree)) {
            const cn = ln(el);
            if (cn === "sp" || cn === "pic" || cn === "grpSp" || cn === "cxnSp" || cn === "graphicFrame") {
              if (!deckTitle && sIdx === 0 && cn === "sp") {
                const ph = parsePh(el);
                if (ph && (ph.type === "title" || ph.type === "ctrTitle")) {
                  const ts = findAll(el, "t").map((x) => x.textContent || "").join("").trim();
                  if (ts) deckTitle = stripCtrl(ts);
                }
              }
              bodySvg += await renderNode(el, sCtx, idMat, 0);
            }
          }
        }

        const nRec = sldRels.byType.get("notesSlide") && sldRels.byType.get("notesSlide")[0];
        if (nRec && nRec.target) {
          try {
            const nTxt = await zip.readText(nRec.target, signal);
            const nRoot = nTxt && parseXml(nTxt);
            const nTree = nRoot && kid(nRoot, "cSld") && kid(kid(nRoot, "cSld"), "spTree");
            if (nTree) {
              const lines = [];
              for (const sp of findAll(nTree, "sp")) {
                const ph = parsePh(sp);
                if (ph && ph.type === "body") {
                  for (const p of findAll(sp, "p")) {
                    let pt = "";
                    for (const ch of kids(p)) {
                      const cn = ln(ch);
                      if (cn === "r") {
                        const t = kid(ch, "t");
                        if (t) pt += t.textContent || "";
                      } else if (cn === "br") {
                        pt += "\n";
                      }
                    }
                    lines.push(pt);
                  }
                }
              }
              notes = stripCtrl(lines.join("\n")).trim();
            }
          } catch {}
        }
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
        addMissing(tr(`第 ${slideNum} 頁：投影片資料受損，無法完整顯示。`, `Slide ${slideNum}: Slide data is damaged.`));
        if (!bodySvg) bodySvg = `<rect width="${fmt(slideW)}" height="${fmt(slideH)}" fill="#ffffff"/>`;
      }

      const defsSvg = defs.length ? `<defs>${defs.join("")}</defs>` : "";
      const svg = `<svg xmlns="${SVG_NS}" xmlns:xlink="${XLINK_NS}" viewBox="0 0 ${fmt(slideW)} ${fmt(slideH)}" width="${fmt(slideW)}" height="${fmt(slideH)}">${defsSvg}${bodySvg}</svg>`;
      slideImgCache.clear();
      defs = [];

      slides.push({ svg, words, notes, hidden });
      if (typeof told === "function") told(slideNum, totalSlides);
    }

    return {
      w: Math.round(slideW * 100) / 100,
      h: Math.round(slideH * 100) / 100,
      title: deckTitle,
      slides,
      missing
    };
  };

  return { open };
};

if (typeof module !== "undefined") module.exports = { Pptx };
