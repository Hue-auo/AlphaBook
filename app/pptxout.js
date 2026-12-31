// AlphaBook editable PowerPoint (.pptx) exporter
"use strict";

const PptxOut = () => {
  const PT_TO_EMU = 12700;
  const DEFAULT_W = 960;
  const DEFAULT_H = 540;
  const MAX_EDITABLE_STROKES = 4000;
  const GROUP_DIST_PT = 12;
  const DOS_TIME = 0x0000;
  const DOS_DATE = 0x5a21;
  const FIXED_ISO = "2025-01-01T00:00:00Z";
  const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships";
  const NS_CT = "http://schemas.openxmlformats.org/package/2006/content-types";
  const REL_OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
  const REL_CORE = "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties";
  const REL_APP = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties";
  const REL_MASTER = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster";
  const REL_LAYOUT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout";
  const REL_THEME = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme";
  const REL_SLIDE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide";
  const REL_IMAGE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";
  const REL_TBL_STYLES = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles";
  const MIME_PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

  const textEncoder = new TextEncoder();
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  const crc32 = (bytes) => {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  const fnv1a = (bytes) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  };

  const contentSignature = (bytes) => `${bytes.length}:${crc32(bytes)}:${fnv1a(bytes)}`;

  const deflateRaw = async (data) => {
    if (typeof CompressionStream !== "function") return null;
    try {
      const cs = new CompressionStream("deflate-raw");
      const writer = cs.writable.getWriter();
      const reader = cs.readable.getReader();
      const chunks = [];
      let total = 0;
      const pump = (async () => {
        for (;;) {
          const step = await reader.read();
          if (step.done) break;
          chunks.push(step.value);
          total += step.value.byteLength;
        }
      })();
      const feed = (async () => {
        await writer.write(data);
        await writer.close();
      })();
      await Promise.all([feed, pump]);
      const out = new Uint8Array(total);
      let pos = 0;
      for (let i = 0; i < chunks.length; i++) {
        out.set(chunks[i], pos);
        pos += chunks[i].byteLength;
      }
      return out;
    } catch {
      return null;
    }
  };

  const createZip = () => {
    const parts = [];
    const entries = [];
    let offset = 0;

    const add = async (name, data, shouldCompress) => {
      const raw = data instanceof Uint8Array ? data : textEncoder.encode(String(data));
      const nameBytes = textEncoder.encode(name);
      const crc = crc32(raw);
      let payload = raw;
      let method = 0;
      if (shouldCompress && raw.length > 64) {
        const compressed = await deflateRaw(raw);
        if (compressed && compressed.length < raw.length) {
          payload = compressed;
          method = 8;
        }
      }
      const lfh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lfh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, method, true);
      lv.setUint16(10, DOS_TIME, true);
      lv.setUint16(12, DOS_DATE, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, payload.length, true);
      lv.setUint32(22, raw.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);
      parts.push(lfh, !shouldCompress && payload.byteLength > 4096 ? new Blob([payload]) : payload);
      entries.push({
        nameBytes,
        crc,
        compSize: payload.length,
        uncompSize: raw.length,
        method,
        offset
      });
      offset += lfh.length + payload.length;
    };

    const finish = () => {
      const cdOffset = offset;
      let cdSize = 0;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const cd = new Uint8Array(46 + e.nameBytes.length);
        const cv = new DataView(cd.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, e.method, true);
        cv.setUint16(12, DOS_TIME, true);
        cv.setUint16(14, DOS_DATE, true);
        cv.setUint32(16, e.crc, true);
        cv.setUint32(20, e.compSize, true);
        cv.setUint32(24, e.uncompSize, true);
        cv.setUint16(28, e.nameBytes.length, true);
        cv.setUint16(30, 0, true);
        cv.setUint16(32, 0, true);
        cv.setUint16(34, 0, true);
        cv.setUint16(36, 0, true);
        cv.setUint32(38, 0, true);
        cv.setUint32(42, e.offset, true);
        cd.set(e.nameBytes, 46);
        parts.push(cd);
        cdSize += cd.length;
      }
      const eocd = new Uint8Array(22);
      const ev = new DataView(eocd.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(4, 0, true);
      ev.setUint16(6, 0, true);
      ev.setUint16(8, entries.length, true);
      ev.setUint16(10, entries.length, true);
      ev.setUint32(12, cdSize, true);
      ev.setUint32(16, cdOffset, true);
      ev.setUint16(20, 0, true);
      parts.push(eocd);
      return new Blob(parts, { type: MIME_PPTX });
    };

    return { add, finish };
  };

  const num = (v, def) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : def;
  };

  const posNum = (v, def) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : def;
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const toEmu = (pt) => Math.round(num(pt, 0) * PT_TO_EMU);

  const toEmuExtent = (pt, minVal) => Math.max(minVal, Math.round(num(pt, 0) * PT_TO_EMU));

  const stripControl = (str, stripWhitespaceCtrl) => {
    const s = str == null ? "" : String(str);
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff) {
        if (i + 1 < s.length) {
          const next = s.charCodeAt(i + 1);
          if (next >= 0xdc00 && next <= 0xdfff) {
            out += s[i] + s[i + 1];
            i++;
          }
        }
        continue;
      }
      if (code >= 0xdc00 && code <= 0xdfff) continue;
      if (code === 0xfffe || code === 0xffff || code === 0x7f) continue;
      if (code < 0x20) {
        if (!stripWhitespaceCtrl && (code === 0x09 || code === 0x0a || code === 0x0d)) {
          out += s[i];
        }
        continue;
      }
      out += s[i];
    }
    return out;
  };

  const escXml = (str, stripWhitespaceCtrl) => {
    const clean = stripControl(str, stripWhitespaceCtrl);
    return clean
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  };

  const hexByte = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0").toUpperCase();

  const parseColor = (val, fallback) => {
    if (typeof val === "string") {
      const s = val.trim();
      if (s.length > 0) {
        const hexMatch = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(s);
        if (hexMatch) {
          const h = hexMatch[1];
          if (h.length === 3) {
            return {
              hex: (h[0] + h[0] + h[1] + h[1] + h[2] + h[2]).toUpperCase(),
              alpha: null
            };
          }
          if (h.length === 6) {
            return { hex: h.toUpperCase(), alpha: null };
          }
          return {
            hex: h.slice(0, 6).toUpperCase(),
            alpha: parseInt(h.slice(6, 8), 16) / 255
          };
        }
        const rgbMatch = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(s);
        if (rgbMatch) {
          const r = num(rgbMatch[1], 0);
          const g = num(rgbMatch[2], 0);
          const b = num(rgbMatch[3], 0);
          const a = rgbMatch[4] !== undefined ? clamp(num(rgbMatch[4], 1), 0, 1) : null;
          return { hex: hexByte(r) + hexByte(g) + hexByte(b), alpha: a };
        }
      }
    }
    return fallback ? { hex: fallback, alpha: null } : null;
  };

  const srgbXml = (color, extraOpacity) => {
    let alpha = color.alpha !== null ? color.alpha : 1;
    if (extraOpacity !== undefined && extraOpacity !== null) {
      const o = num(extraOpacity, 1);
      alpha *= clamp(o, 0, 1);
    }
    if (alpha < 0.999) {
      const val = clamp(Math.round(alpha * 100000), 0, 100000);
      return `<a:srgbClr val="${color.hex}"><a:alpha val="${val}"/></a:srgbClr>`;
    }
    return `<a:srgbClr val="${color.hex}"/>`;
  };

  const solidFillXml = (color, extraOpacity) => `<a:solidFill>${srgbXml(color, extraOpacity)}</a:solidFill>`;

  const checkAbort = (signal) => {
    if (signal && signal.aborted) {
      if (signal.reason !== undefined) throw signal.reason;
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }
  };

  const blobToBytes = async (blob) => {
    if (!blob) return null;
    if (blob instanceof Uint8Array) return blob;
    if (blob instanceof ArrayBuffer) return new Uint8Array(blob);
    if (ArrayBuffer.isView(blob)) return new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength);
    if (typeof blob.arrayBuffer === "function") {
      try {
        const ab = await blob.arrayBuffer();
        return new Uint8Array(ab);
      } catch {
        return null;
      }
    }
    return null;
  };

  const detectImageType = (bytes, mimeHint, nameHint) => {
    if (bytes.length >= 4) {
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        return { ext: "png", mime: "image/png" };
      }
      if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return { ext: "jpeg", mime: "image/jpeg" };
      }
      if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
        return { ext: "gif", mime: "image/gif" };
      }
      if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
        return { ext: "bmp", mime: "image/bmp" };
      }
      if (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
      ) {
        return { ext: "webp", mime: "image/webp" };
      }
    }
    const hint = `${typeof mimeHint === "string" ? mimeHint : ""} ${typeof nameHint === "string" ? nameHint : ""}`.toLowerCase();
    if (hint.includes("jpeg") || hint.includes(".jpg")) return { ext: "jpeg", mime: "image/jpeg" };
    if (hint.includes("gif")) return { ext: "gif", mime: "image/gif" };
    if (hint.includes("webp")) return { ext: "webp", mime: "image/webp" };
    if (hint.includes("bmp")) return { ext: "bmp", mime: "image/bmp" };
    return { ext: "png", mime: "image/png" };
  };

  const chooseSlideSize = (pages) => {
    const counts = new Map();
    let best = null;
    let bestCount = 0;
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      if (!p || typeof p !== "object" || !Array.isArray(p.size) || p.size.length < 2) continue;
      const w = Number(p.size[0]);
      const h = Number(p.size[1]);
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
      const key = `${Math.round(w * 100)}x${Math.round(h * 100)}`;
      const prev = counts.get(key);
      const nextCount = prev ? prev.count + 1 : 1;
      const entry = prev ? { w: prev.w, h: prev.h, count: nextCount } : { w, h, count: 1 };
      counts.set(key, entry);
      if (nextCount > bestCount) {
        bestCount = nextCount;
        best = entry;
      }
    }
    return best ? [best.w, best.h] : [DEFAULT_W, DEFAULT_H];
  };

  const makePageTransform = (page, slideW, slideH) => {
    let pw = slideW;
    let ph = slideH;
    if (page && typeof page === "object" && Array.isArray(page.size) && page.size.length >= 2) {
      const w = Number(page.size[0]);
      const h = Number(page.size[1]);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        pw = w;
        ph = h;
      }
    }
    const s = Math.min(slideW / pw, slideH / ph);
    const ox = (slideW - pw * s) / 2;
    const oy = (slideH - ph * s) / 2;
    return {
      s,
      ox,
      oy,
      x: (vx) => ox + num(vx, 0) * s,
      y: (vy) => oy + num(vy, 0) * s,
      d: (vd) => num(vd, 0) * s
    };
  };

  const runPropsAttrs = (style, scale) => {
    const szPt = clamp(posNum(style.size, 14) * scale, 1, 4000);
    const sz = Math.round(szPt * 100);
    let attrs = `lang="en-US" sz="${sz}"`;
    if (style.b) attrs += ` b="1"`;
    if (style.i) attrs += ` i="1"`;
    if (style.u) attrs += ` u="sng"`;
    attrs += ` dirty="0"`;
    return attrs;
  };

  const runPropsInner = (style) => {
    const col = parseColor(style.c, "000000");
    return `${solidFillXml(col)}<a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/>`;
  };

  const mapAlign = (a) => (a === "c" || a === "ctr" || a === "center" ? "ctr" : a === "r" || a === "right" ? "r" : "l");

  const buildParagraphsXml = (paragraphs, align, defaultStyle, scale) => {
    const algn = mapAlign(align);
    const list = paragraphs.length > 0 ? paragraphs : [{ runs: [], endStyle: defaultStyle }];
    let xml = "";
    for (let i = 0; i < list.length; i++) {
      const para = list[i];
      xml += `<a:p><a:pPr algn="${algn}"/>`;
      for (let j = 0; j < para.runs.length; j++) {
        const r = para.runs[j];
        const clean = stripControl(r.text, false).replace(/[\r\n]/g, "");
        if (clean.length === 0) continue;
        xml += `<a:r><a:rPr ${runPropsAttrs(r.style, scale)}>${runPropsInner(r.style)}</a:rPr><a:t>${escXml(clean, false)}</a:t></a:r>`;
      }
      const endStyle = para.endStyle || defaultStyle;
      xml += `<a:endParaRPr ${runPropsAttrs(endStyle, scale)}>${runPropsInner(endStyle)}</a:endParaRPr></a:p>`;
    }
    return xml;
  };

  const buildTextShape = (item, tf, nextId) => {
    const id = nextId();
    const x = toEmu(tf.x(item.x));
    const y = toEmu(tf.y(item.y));
    const cx = toEmuExtent(tf.d(posNum(item.w, 120)), 1);
    const cy = toEmuExtent(tf.d(posNum(item.h, 24)), 1);
    const baseStyle = {
      size: posNum(item.size, 14),
      c: item.c,
      b: Boolean(item.b),
      i: Boolean(item.i),
      u: Boolean(item.u)
    };
    const fillCol = parseColor(item.fill, null);
    const fillXml = fillCol ? solidFillXml(fillCol) : "<a:noFill/>";
    const paragraphs = [];
    if (Array.isArray(item.runs) && item.runs.length > 0) {
      let cur = { runs: [], endStyle: baseStyle };
      for (let i = 0; i < item.runs.length; i++) {
        const r = item.runs[i];
        if (!r || typeof r !== "object") continue;
        const style = {
          size: posNum(r.size, baseStyle.size),
          c: r.c !== undefined ? r.c : baseStyle.c,
          b: r.b !== undefined ? Boolean(r.b) : baseStyle.b,
          i: r.i !== undefined ? Boolean(r.i) : baseStyle.i,
          u: r.u !== undefined ? Boolean(r.u) : baseStyle.u
        };
        const rawText = r.s == null ? "" : String(r.s);
        const lines = rawText.split(/\r\n|\r|\n/);
        for (let k = 0; k < lines.length; k++) {
          if (k > 0) {
            paragraphs.push(cur);
            cur = { runs: [], endStyle: style };
          }
          cur.endStyle = style;
          if (lines[k].length > 0) {
            cur.runs.push({ text: lines[k], style });
          }
        }
      }
      paragraphs.push(cur);
    } else {
      const rawText = item.text == null ? "" : String(item.text);
      const lines = rawText.split(/\r\n|\r|\n/);
      for (let k = 0; k < lines.length; k++) {
        const runs = lines[k].length > 0 ? [{ text: lines[k], style: baseStyle }] : [];
        paragraphs.push({ runs, endStyle: baseStyle });
      }
    }
    const pXml = buildParagraphsXml(paragraphs, item.a, baseStyle, tf.s);
    return (
      `<p:sp>` +
      `<p:nvSpPr><p:cNvPr id="${id}" name="TextBox ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr>` +
      `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
      `${fillXml}` +
      `<a:ln><a:noFill/></a:ln>` +
      `</p:spPr>` +
      `<p:txBody>` +
      `<a:bodyPr wrap="square" rtlCol="0" lIns="0" tIns="0" rIns="0" bIns="0"/>` +
      `<a:lstStyle/>` +
      `${pXml}` +
      `</p:txBody>` +
      `</p:sp>`
    );
  };

  const buildPicShape = (xPt, yPt, wPt, hPt, rotDeg, rId, tf, nextId) => {
    const id = nextId();
    const x = toEmu(tf.x(xPt));
    const y = toEmu(tf.y(yPt));
    const cx = toEmuExtent(tf.d(posNum(wPt, 1)), 1);
    const cy = toEmuExtent(tf.d(posNum(hPt, 1)), 1);
    const deg = num(rotDeg, 0);
    const normDeg = ((deg % 360) + 360) % 360;
    const rotAttr = normDeg > 1e-6 ? ` rot="${Math.round(normDeg * 60000)}"` : "";
    return (
      `<p:pic>` +
      `<p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
      `<p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
      `<p:spPr>` +
      `<a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
      `</p:spPr>` +
      `</p:pic>`
    );
  };

  const buildLineConnector = (axE, ayE, bxE, byE, lnW, color, arrow, nextId) => {
    const id = nextId();
    const x0 = Math.min(axE, bxE);
    const y0 = Math.min(ayE, byE);
    const cx = Math.abs(bxE - axE);
    const cy = Math.abs(byE - ayE);
    const flipH = bxE < axE ? ` flipH="1"` : "";
    const flipV = byE < ayE ? ` flipV="1"` : "";
    const tailXml = arrow ? `<a:tailEnd type="triangle" w="med" len="med"/>` : "";
    return (
      `<p:cxnSp>` +
      `<p:nvCxnSpPr><p:cNvPr id="${id}" name="${arrow ? "Arrow" : "Line"} ${id}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>` +
      `<p:spPr>` +
      `<a:xfrm${flipH}${flipV}><a:off x="${x0}" y="${y0}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="line"><a:avLst/></a:prstGeom>` +
      `<a:ln w="${lnW}">${solidFillXml(color)}${tailXml}</a:ln>` +
      `</p:spPr>` +
      `</p:cxnSp>`
    );
  };

  const KNOWN_SHAPES = new Set(["line", "arrow", "box", "oval", "triangle", "axes"]);

  const buildNativeShape = (item, tf, nextId) => {
    const a = Array.isArray(item.a) ? item.a : [0, 0];
    const b = Array.isArray(item.b) ? item.b : [0, 0];
    const axE = toEmu(tf.x(a[0]));
    const ayE = toEmu(tf.y(a[1]));
    const bxE = toEmu(tf.x(b[0]));
    const byE = toEmu(tf.y(b[1]));
    const wPt = num(item.w, 1.5);
    const lnW = clamp(toEmu(tf.d(Math.max(0, wPt))), 0, 20116800);
    const strokeCol = parseColor(item.c, "000000");
    const fillCol = parseColor(item.fill, null);

    if (item.kind === "line" || item.kind === "arrow") {
      return buildLineConnector(axE, ayE, bxE, byE, Math.max(1270, lnW), strokeCol, item.kind === "arrow", nextId);
    }

    if (item.kind === "axes") {
      const grpId = nextId();
      const x0 = Math.min(axE, bxE);
      const y0 = Math.min(ayE, byE);
      const dx = Math.max(1, Math.abs(bxE - axE));
      const dy = Math.max(1, Math.abs(byE - ayE));
      const midX = Math.round(x0 + dx / 2);
      const midY = Math.round(y0 + dy / 2);
      const lw = Math.max(1270, lnW);
      const xAxis = buildLineConnector(x0, midY, x0 + dx, midY, lw, strokeCol, true, nextId);
      const yAxis = buildLineConnector(midX, y0 + dy, midX, y0, lw, strokeCol, true, nextId);
      return (
        `<p:grpSp>` +
        `<p:nvGrpSpPr><p:cNvPr id="${grpId}" name="Axes ${grpId}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
        `<p:grpSpPr><a:xfrm><a:off x="${x0}" y="${y0}"/><a:ext cx="${dx}" cy="${dy}"/><a:chOff x="${x0}" y="${y0}"/><a:chExt cx="${dx}" cy="${dy}"/></a:xfrm></p:grpSpPr>` +
        `${xAxis}${yAxis}` +
        `</p:grpSp>`
      );
    }

    const prst = item.kind === "oval" ? "ellipse" : item.kind === "triangle" ? "triangle" : "rect";
    const id = nextId();
    const x0 = Math.min(axE, bxE);
    const y0 = Math.min(ayE, byE);
    const cx = Math.max(1, Math.abs(bxE - axE));
    const cy = Math.max(1, Math.abs(byE - ayE));
    const fillXml = fillCol ? solidFillXml(fillCol) : "<a:noFill/>";
    const lnXml = lnW > 0 ? `<a:ln w="${lnW}">${solidFillXml(strokeCol)}</a:ln>` : `<a:ln><a:noFill/></a:ln>`;
    return (
      `<p:sp>` +
      `<p:nvSpPr><p:cNvPr id="${id}" name="Shape ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr>` +
      `<a:xfrm><a:off x="${x0}" y="${y0}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>` +
      `${fillXml}` +
      `${lnXml}` +
      `</p:spPr>` +
      `</p:sp>`
    );
  };

  const buildTableShape = (item, tf, nextId) => {
    const rawRows = Array.isArray(item.rows) ? item.rows.slice() : [];
    let hasHead = false;
    if (Array.isArray(item.head)) {
      rawRows.unshift(item.head);
      hasHead = true;
    } else if (item.head) {
      hasHead = true;
    }
    if (rawRows.length === 0) return "";
    let numCols = 0;
    for (let i = 0; i < rawRows.length; i++) {
      if (Array.isArray(rawRows[i]) && rawRows[i].length > numCols) numCols = rawRows[i].length;
    }
    if (numCols === 0) return "";

    const id = nextId();
    const x = toEmu(tf.x(item.x));
    const y = toEmu(tf.y(item.y));
    const tw = toEmuExtent(tf.d(posNum(item.w, numCols * 80)), numCols);
    const th = toEmuExtent(tf.d(posNum(item.h, rawRows.length * 24)), rawRows.length);
    const baseColW = Math.floor(tw / numCols);
    const remColW = tw - baseColW * numCols;
    const baseRowH = Math.floor(th / rawRows.length);
    const remRowH = th - baseRowH * rawRows.length;

    let gridXml = "<a:tblGrid>";
    for (let c = 0; c < numCols; c++) {
      gridXml += `<a:gridCol w="${baseColW + (c === numCols - 1 ? remColW : 0)}"/>`;
    }
    gridXml += "</a:tblGrid>";

    const borderXml =
      `<a:lnL w="12700"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:lnL>` +
      `<a:lnR w="12700"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:lnR>` +
      `<a:lnT w="12700"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:lnT>` +
      `<a:lnB w="12700"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:lnB>`;

    let rowsXml = "";
    for (let r = 0; r < rawRows.length; r++) {
      const row = Array.isArray(rawRows[r]) ? rawRows[r] : [];
      const rowH = baseRowH + (r === rawRows.length - 1 ? remRowH : 0);
      const isHead = hasHead && r === 0;
      const cellFill = isHead ? "D9E1F2" : r % 2 === 1 ? "FFFFFF" : "F7F9FC";
      const cellStyle = { size: 12, c: "#1F1F1F", b: isHead, i: false, u: false };
      rowsXml += `<a:tr h="${rowH}">`;
      for (let c = 0; c < numCols; c++) {
        const val = c < row.length && row[c] != null ? String(row[c]) : "";
        const lines = val.split(/\r\n|\r|\n/);
        const paragraphs = [];
        for (let k = 0; k < lines.length; k++) {
          const runs = lines[k].length > 0 ? [{ text: lines[k], style: cellStyle }] : [];
          paragraphs.push({ runs, endStyle: cellStyle });
        }
        const pXml = buildParagraphsXml(paragraphs, "l", cellStyle, tf.s);
        rowsXml +=
          `<a:tc>` +
          `<a:txBody><a:bodyPr/><a:lstStyle/>${pXml}</a:txBody>` +
          `<a:tcPr>${borderXml}<a:solidFill><a:srgbClr val="${cellFill}"/></a:solidFill></a:tcPr>` +
          `</a:tc>`;
      }
      rowsXml += `</a:tr>`;
    }

    return (
      `<p:graphicFrame>` +
      `<p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
      `<p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${tw}" cy="${th}"/></p:xfrm>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">` +
      `<a:tbl><a:tblPr firstRow="${hasHead ? "1" : "0"}" bandRow="1"/>${gridXml}${rowsXml}</a:tbl>` +
      `</a:graphicData></a:graphic>` +
      `</p:graphicFrame>`
    );
  };

  const parseStroke = (item) => {
    if (!item || !Array.isArray(item.p) || item.p.length < 2) return null;
    const raw = item.p;
    const pts = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let minP = Infinity;
    let maxP = -Infinity;
    const step = raw.length >= 3 ? 3 : 2;
    for (let i = 0; i + 1 < raw.length; i += step) {
      const x = Number(raw[i]);
      const y = Number(raw[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const prRaw = step === 3 && i + 2 < raw.length ? Number(raw[i + 2]) : 0.5;
      const pr = Number.isFinite(prRaw) ? clamp(prRaw, 0.05, 2) : 0.5;
      if (pts.length > 0) {
        const prev = pts[pts.length - 1];
        if (Math.hypot(x - prev.x, y - prev.y) < 0.2 && Math.abs(pr - prev.p) < 0.03) continue;
      }
      pts.push({ x, y, p: pr });
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (pr < minP) minP = pr;
      if (pr > maxP) maxP = pr;
    }
    if (pts.length === 0) return null;
    const w = posNum(item.w, 2);
    const half = w * 0.5;
    return {
      pts,
      w,
      c: item.c,
      o: item.o,
      k: typeof item.k === "string" ? item.k : "pen",
      varying: pts.length >= 2 && (maxP - minP) > 0.05,
      bbox: [minX - half, minY - half, maxX + half, maxY + half]
    };
  };

  const bboxDist = (a, b) => {
    const dx = a[2] < b[0] ? b[0] - a[2] : b[2] < a[0] ? a[0] - b[2] : 0;
    const dy = a[3] < b[1] ? b[1] - a[3] : b[3] < a[1] ? a[1] - b[3] : 0;
    return Math.hypot(dx, dy);
  };

  const simplifyPoints = (pts, tol, usePressure) => {
    const n = pts.length;
    if (n <= 2) return pts;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length > 0) {
      const range = stack.pop();
      const a = range[0];
      const b = range[1];
      if (b - a <= 1) continue;
      const pa = pts[a];
      const pb = pts[b];
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const lenSq = dx * dx + dy * dy;
      let maxScore = 0;
      let idx = -1;
      for (let i = a + 1; i < b; i++) {
        const p = pts[i];
        let t = 0;
        let dist;
        if (lenSq > 1e-12) {
          t = clamp(((p.x - pa.x) * dx + (p.y - pa.y) * dy) / lenSq, 0, 1);
          dist = Math.hypot(p.x - (pa.x + t * dx), p.y - (pa.y + t * dy));
        } else {
          dist = Math.hypot(p.x - pa.x, p.y - pa.y);
        }
        let score = dist / tol;
        if (usePressure) {
          const pScore = Math.abs(p.p - (pa.p + t * (pb.p - pa.p))) / 0.06;
          if (pScore > score) score = pScore;
        }
        if (score > maxScore) {
          maxScore = score;
          idx = i;
        }
      }
      if (maxScore > 1 && idx !== -1) {
        keep[idx] = 1;
        stack.push([a, idx], [idx, b]);
      }
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      if (keep[i]) out.push(pts[i]);
    }
    return out;
  };

  const catmullRomCubics = (pts) => {
    const segs = [];
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i > 0 ? i - 1 : 0];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2 < n ? i + 2 : n - 1];
      const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      let t1x = (p2.x - p0.x) / 6;
      let t1y = (p2.y - p0.y) / 6;
      let t2x = (p3.x - p1.x) / 6;
      let t2y = (p3.y - p1.y) / 6;
      const maxH = segLen * 0.5;
      const l1 = Math.hypot(t1x, t1y);
      if (l1 > maxH && l1 > 0) {
        t1x = (t1x * maxH) / l1;
        t1y = (t1y * maxH) / l1;
      }
      const l2 = Math.hypot(t2x, t2y);
      if (l2 > maxH && l2 > 0) {
        t2x = (t2x * maxH) / l2;
        t2y = (t2y * maxH) / l2;
      }
      segs.push([
        { x: p1.x + t1x, y: p1.y + t1y },
        { x: p2.x - t2x, y: p2.y - t2y },
        p2
      ]);
    }
    return segs;
  };

  const buildDotCommands = (cx, cy, r) => {
    const k = r * 0.5522847498;
    const start = { x: cx, y: cy - r };
    const cubics = [
      [{ x: cx + k, y: cy - r }, { x: cx + r, y: cy - k }, { x: cx + r, y: cy }],
      [{ x: cx + r, y: cy + k }, { x: cx + k, y: cy + r }, { x: cx, y: cy + r }],
      [{ x: cx - k, y: cy + r }, { x: cx - r, y: cy + k }, { x: cx - r, y: cy }],
      [{ x: cx - r, y: cy - k }, { x: cx - k, y: cy - r }, start]
    ];
    return { start, cubics, closed: true };
  };

  const buildStrokeGeometry = (stroke, tf) => {
    const tol = Math.max(0.35, stroke.w * 0.15);
    const simp = simplifyPoints(stroke.pts, tol, stroke.varying);
    const sPts = new Array(simp.length);
    for (let i = 0; i < simp.length; i++) {
      sPts[i] = {
        x: tf.x(simp[i].x) * PT_TO_EMU,
        y: tf.y(simp[i].y) * PT_TO_EMU,
        p: simp[i].p
      };
    }
    const wEmu = clamp(Math.round(tf.d(stroke.w) * PT_TO_EMU), 1270, 20116800);

    if (sPts.length === 1) {
      const r = Math.max(635, wEmu * 0.5 * (stroke.varying ? sPts[0].p : 1));
      return { path: buildDotCommands(sPts[0].x, sPts[0].y, r), filled: true, wEmu };
    }

    if (!stroke.varying) {
      return {
        path: { start: sPts[0], cubics: catmullRomCubics(sPts), closed: false },
        filled: false,
        wEmu
      };
    }

    const n = sPts.length;
    const left = new Array(n);
    const right = new Array(n);
    const tangents = new Array(n);
    for (let i = 0; i < n; i++) {
      let tx = 0;
      let ty = 0;
      if (i > 0) {
        const dx = sPts[i].x - sPts[i - 1].x;
        const dy = sPts[i].y - sPts[i - 1].y;
        const l = Math.hypot(dx, dy);
        if (l > 1e-6) {
          tx += dx / l;
          ty += dy / l;
        }
      }
      if (i + 1 < n) {
        const dx = sPts[i + 1].x - sPts[i].x;
        const dy = sPts[i + 1].y - sPts[i].y;
        const l = Math.hypot(dx, dy);
        if (l > 1e-6) {
          tx += dx / l;
          ty += dy / l;
        }
      }
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-6) {
        tx /= tl;
        ty /= tl;
      } else {
        tx = 1;
        ty = 0;
      }
      tangents[i] = { x: tx, y: ty };
      const nx = -ty;
      const ny = tx;
      const r = Math.max(635, wEmu * 0.5 * sPts[i].p);
      left[i] = { x: sPts[i].x + nx * r, y: sPts[i].y + ny * r, r };
      right[i] = { x: sPts[i].x - nx * r, y: sPts[i].y - ny * r, r };
    }

    const rightRev = new Array(n);
    for (let i = 0; i < n; i++) rightRev[i] = right[n - 1 - i];

    const leftCubics = catmullRomCubics(left);
    const rightCubics = catmullRomCubics(rightRev);
    const capEndK = left[n - 1].r * (4 / 3);
    const capStartK = left[0].r * (4 / 3);
    const endCap = [
      { x: left[n - 1].x + tangents[n - 1].x * capEndK, y: left[n - 1].y + tangents[n - 1].y * capEndK },
      { x: right[n - 1].x + tangents[n - 1].x * capEndK, y: right[n - 1].y + tangents[n - 1].y * capEndK },
      right[n - 1]
    ];
    const startCap = [
      { x: right[0].x - tangents[0].x * capStartK, y: right[0].y - tangents[0].y * capStartK },
      { x: left[0].x - tangents[0].x * capStartK, y: left[0].y - tangents[0].y * capStartK },
      left[0]
    ];

    const cubics = [];
    for (let i = 0; i < leftCubics.length; i++) cubics.push(leftCubics[i]);
    cubics.push(endCap);
    for (let i = 0; i < rightCubics.length; i++) cubics.push(rightCubics[i]);
    cubics.push(startCap);

    return {
      path: { start: left[0], cubics, closed: true },
      filled: true,
      wEmu
    };
  };

  const buildStrokeShape = (stroke, tf, nextId) => {
    const geom = buildStrokeGeometry(stroke, tf);
    const path = geom.path;
    let minX = Math.round(path.start.x);
    let minY = Math.round(path.start.y);
    let maxX = minX;
    let maxY = minY;
    const visit = (pt) => {
      const rx = Math.round(pt.x);
      const ry = Math.round(pt.y);
      if (rx < minX) minX = rx;
      if (ry < minY) minY = ry;
      if (rx > maxX) maxX = rx;
      if (ry > maxY) maxY = ry;
    };
    for (let i = 0; i < path.cubics.length; i++) {
      const seg = path.cubics[i];
      visit(seg[0]);
      visit(seg[1]);
      visit(seg[2]);
    }
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const id = nextId();

    let cmds = `<a:moveTo><a:pt x="${Math.round(path.start.x) - minX}" y="${Math.round(path.start.y) - minY}"/></a:moveTo>`;
    for (let i = 0; i < path.cubics.length; i++) {
      const seg = path.cubics[i];
      cmds +=
        `<a:cubicBezTo>` +
        `<a:pt x="${Math.round(seg[0].x) - minX}" y="${Math.round(seg[0].y) - minY}"/>` +
        `<a:pt x="${Math.round(seg[1].x) - minX}" y="${Math.round(seg[1].y) - minY}"/>` +
        `<a:pt x="${Math.round(seg[2].x) - minX}" y="${Math.round(seg[2].y) - minY}"/>` +
        `</a:cubicBezTo>`;
    }
    if (path.closed) cmds += `<a:close/>`;

    const color = parseColor(stroke.c, "000000");
    const defaultOpacity = stroke.k === "marker" ? 0.4 : 1;
    const opacity = stroke.o !== undefined && stroke.o !== null ? clamp(num(stroke.o, defaultOpacity), 0, 1) : defaultOpacity;
    const pathAttrs = geom.filled ? `w="${bw}" h="${bh}" stroke="0"` : `w="${bw}" h="${bh}" fill="none"`;
    const styleXml = geom.filled
      ? `${solidFillXml(color, opacity)}<a:ln><a:noFill/></a:ln>`
      : `<a:noFill/><a:ln w="${geom.wEmu}" cap="rnd">${solidFillXml(color, opacity)}<a:round/></a:ln>`;

    const xml =
      `<p:sp>` +
      `<p:nvSpPr><p:cNvPr id="${id}" name="Stroke ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr>` +
      `<a:xfrm><a:off x="${minX}" y="${minY}"/><a:ext cx="${bw}" cy="${bh}"/></a:xfrm>` +
      `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path ${pathAttrs}>${cmds}</a:path></a:pathLst></a:custGeom>` +
      `${styleXml}` +
      `</p:spPr>` +
      `</p:sp>`;

    return { xml, x0: minX, y0: minY, x1: minX + bw, y1: minY + bh };
  };

  const buildStrokeGroupXml = (strokes, tf, nextId) => {
    if (strokes.length === 1) {
      return buildStrokeShape(strokes[0], tf, nextId).xml;
    }
    const grpId = nextId();
    let gx0 = Infinity;
    let gy0 = Infinity;
    let gx1 = -Infinity;
    let gy1 = -Infinity;
    let children = "";
    for (let i = 0; i < strokes.length; i++) {
      const built = buildStrokeShape(strokes[i], tf, nextId);
      children += built.xml;
      if (built.x0 < gx0) gx0 = built.x0;
      if (built.y0 < gy0) gy0 = built.y0;
      if (built.x1 > gx1) gx1 = built.x1;
      if (built.y1 > gy1) gy1 = built.y1;
    }
    const gw = Math.max(1, gx1 - gx0);
    const gh = Math.max(1, gy1 - gy0);
    return (
      `<p:grpSp>` +
      `<p:nvGrpSpPr><p:cNvPr id="${grpId}" name="Stroke Group ${grpId}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
      `<p:grpSpPr><a:xfrm><a:off x="${gx0}" y="${gy0}"/><a:ext cx="${gw}" cy="${gh}"/><a:chOff x="${gx0}" y="${gy0}"/><a:chExt cx="${gw}" cy="${gh}"/></a:xfrm></p:grpSpPr>` +
      `${children}` +
      `</p:grpSp>`
    );
  };

  const partitionPageItems = (rawItems) => {
    const entries = [];
    let totalStrokes = 0;
    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      if (!item || typeof item !== "object") continue;
      const t = item.t;
      if (t === "s") {
        const parsed = parseStroke(item);
        if (!parsed) continue;
        totalStrokes++;
        const prev = entries.length > 0 ? entries[entries.length - 1] : null;
        let merged = false;
        if (prev && prev.kind === "strokes" && bboxDist(parsed.bbox, prev.bbox) < GROUP_DIST_PT) {
          for (let j = prev.strokes.length - 1; j >= 0; j--) {
            if (bboxDist(parsed.bbox, prev.strokes[j].bbox) < GROUP_DIST_PT) {
              prev.strokes.push(parsed);
              prev.raw.push(item);
              if (parsed.bbox[0] < prev.bbox[0]) prev.bbox[0] = parsed.bbox[0];
              if (parsed.bbox[1] < prev.bbox[1]) prev.bbox[1] = parsed.bbox[1];
              if (parsed.bbox[2] > prev.bbox[2]) prev.bbox[2] = parsed.bbox[2];
              if (parsed.bbox[3] > prev.bbox[3]) prev.bbox[3] = parsed.bbox[3];
              merged = true;
              break;
            }
          }
        }
        if (!merged) {
          entries.push({
            kind: "strokes",
            strokes: [parsed],
            raw: [item],
            bbox: parsed.bbox.slice()
          });
        }
      } else if (t === "x" || t === "i" || t === "tb" || (t === "g" && KNOWN_SHAPES.has(item.kind))) {
        entries.push({ kind: "native", item });
      } else {
        const prev = entries.length > 0 ? entries[entries.length - 1] : null;
        if (prev && prev.kind === "fallback") {
          prev.items.push(item);
        } else {
          entries.push({ kind: "fallback", items: [item] });
        }
      }
    }

    if (totalStrokes > MAX_EDITABLE_STROKES) {
      let remaining = totalStrokes;
      const flatRaw = [];
      let firstIdx = -1;
      const out = [];
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e.kind === "strokes" && remaining > MAX_EDITABLE_STROKES) {
          remaining -= e.strokes.length;
          for (let j = 0; j < e.raw.length; j++) flatRaw.push(e.raw[j]);
          if (firstIdx === -1) {
            firstIdx = out.length;
            out.push({ kind: "fallback", items: flatRaw });
          }
        } else {
          out.push(e);
        }
      }
      return out;
    }

    return entries;
  };

  const relsXml = (rels) => {
    let body = "";
    for (let i = 0; i < rels.length; i++) {
      const r = rels[i];
      body += `<Relationship Id="${r.id}" Type="${r.type}" Target="${escXml(r.target, true)}"/>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS_REL}">${body}</Relationships>`;
  };

  const buildThemeXml = () => (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<a:theme xmlns:a="${NS_A}" name="AlphaBook">` +
    `<a:themeElements>` +
    `<a:clrScheme name="AlphaBook">` +
    `<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>` +
    `<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>` +
    `<a:dk2><a:srgbClr val="1F497D"/></a:dk2>` +
    `<a:lt2><a:srgbClr val="EEECE1"/></a:lt2>` +
    `<a:accent1><a:srgbClr val="4F81BD"/></a:accent1>` +
    `<a:accent2><a:srgbClr val="C0504D"/></a:accent2>` +
    `<a:accent3><a:srgbClr val="9BBB59"/></a:accent3>` +
    `<a:accent4><a:srgbClr val="8064A2"/></a:accent4>` +
    `<a:accent5><a:srgbClr val="4BACC6"/></a:accent5>` +
    `<a:accent6><a:srgbClr val="F79646"/></a:accent6>` +
    `<a:hlink><a:srgbClr val="0000FF"/></a:hlink>` +
    `<a:folHlink><a:srgbClr val="800080"/></a:folHlink>` +
    `</a:clrScheme>` +
    `<a:fontScheme name="AlphaBook">` +
    `<a:majorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/><a:cs typeface=""/></a:majorFont>` +
    `<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/><a:cs typeface=""/></a:minorFont>` +
    `</a:fontScheme>` +
    `<a:fmtScheme name="AlphaBook">` +
    `<a:fillStyleLst>` +
    `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
    `<a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/></a:schemeClr></a:solidFill>` +
    `<a:solidFill><a:schemeClr val="phClr"><a:shade val="85000"/></a:schemeClr></a:solidFill>` +
    `</a:fillStyleLst>` +
    `<a:lnStyleLst>` +
    `<a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>` +
    `<a:ln w="25400" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>` +
    `<a:ln w="38100" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>` +
    `</a:lnStyleLst>` +
    `<a:effectStyleLst>` +
    `<a:effectStyle><a:effectLst/></a:effectStyle>` +
    `<a:effectStyle><a:effectLst/></a:effectStyle>` +
    `<a:effectStyle><a:effectLst/></a:effectStyle>` +
    `</a:effectStyleLst>` +
    `<a:bgFillStyleLst>` +
    `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>` +
    `<a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/></a:schemeClr></a:solidFill>` +
    `<a:solidFill><a:schemeClr val="phClr"><a:shade val="95000"/></a:schemeClr></a:solidFill>` +
    `</a:bgFillStyleLst>` +
    `</a:fmtScheme>` +
    `</a:themeElements>` +
    `<a:objectDefaults/>` +
    `<a:extraClrSchemeLst/>` +
    `</a:theme>`
  );

  const buildSlideMasterXml = () => (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sldMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">` +
    `<p:cSld>` +
    `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` +
    `<p:spTree>` +
    `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
    `</p:spTree>` +
    `</p:cSld>` +
    `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
    `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
    `<p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles>` +
    `</p:sldMaster>`
  );

  const buildSlideLayoutXml = () => (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<p:sldLayout xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" type="blank" preserve="1">` +
    `<p:cSld name="Blank">` +
    `<p:spTree>` +
    `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
    `</p:spTree>` +
    `</p:cSld>` +
    `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
    `</p:sldLayout>`
  );

  const buildPresentationXml = (slideCount, slideCx, slideCy) => {
    let sldIds = "";
    for (let i = 0; i < slideCount; i++) {
      sldIds += `<p:sldId id="${256 + i}" r:id="rId${2 + i}"/>`;
    }
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:presentation xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${sldIds}</p:sldIdLst>` +
      `<p:sldSz cx="${slideCx}" cy="${slideCy}"/>` +
      `<p:notesSz cx="6858000" cy="9144000"/>` +
      `</p:presentation>`
    );
  };

  const buildCorePropsXml = (title) => (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:title>${escXml(title == null ? "AlphaBook" : String(title), true)}</dc:title>` +
    `<dc:creator>AlphaBook</dc:creator>` +
    `<cp:lastModifiedBy>AlphaBook</cp:lastModifiedBy>` +
    `<cp:revision>1</cp:revision>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${FIXED_ISO}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${FIXED_ISO}</dcterms:modified>` +
    `</cp:coreProperties>`
  );

  const buildAppPropsXml = (slideCount) => (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
    `<PresentationFormat>Custom</PresentationFormat>` +
    `<Slides>${slideCount}</Slides>` +
    `<ScaleCrop>false</ScaleCrop>` +
    `<LinksUpToDate>false</LinksUpToDate>` +
    `<SharedDoc>false</SharedDoc>` +
    `<HyperlinksChanged>false</HyperlinksChanged>` +
    `<Application>AlphaBook</Application>` +
    `</Properties>`
  );

  const buildContentTypesXml = (slideCount, imageTypes) => {
    let defaults =
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>`;
    for (const [ext, mime] of imageTypes.entries()) {
      defaults += `<Default Extension="${ext}" ContentType="${mime}"/>`;
    }
    let overrides =
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      `<Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>` +
      `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
      `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>`;
    for (let i = 1; i <= slideCount; i++) {
      overrides += `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${NS_CT}">${defaults}${overrides}</Types>`;
  };

  const make = async (opts) => {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const title = cfg.title;
    const rawPages = Array.isArray(cfg.pages) && cfg.pages.length > 0 ? cfg.pages : [{ size: [DEFAULT_W, DEFAULT_H], colour: "#ffffff", items: [] }];
    const fileFn = typeof cfg.file === "function" ? cfg.file : null;
    const pictureFn = typeof cfg.picture === "function" ? cfg.picture : null;
    const signal = cfg.signal;
    const told = typeof cfg.told === "function" ? cfg.told : null;

    checkAbort(signal);

    const [rawSlideW, rawSlideH] = chooseSlideSize(rawPages);
    const maxDim = Math.max(rawSlideW, rawSlideH);
    const fit = maxDim > 4032 ? 4032 / maxDim : 1;
    const slideW = clamp(rawSlideW * fit, 72, 4032);
    const slideH = clamp(rawSlideH * fit, 72, 4032);
    const slideCx = clamp(toEmu(slideW), 914400, 51206400);
    const slideCy = clamp(toEmu(slideH), 914400, 51206400);
    const zip = createZip();
    const mediaByName = new Map();
    const mediaByHash = new Map();
    const imageTypes = new Map();
    let mediaSeq = 0;

    const registerMediaBytes = async (bytes, mimeHint, nameHint) => {
      if (!bytes || bytes.length === 0) return null;
      const sig = contentSignature(bytes);
      if (mediaByHash.has(sig)) return mediaByHash.get(sig);
      const info = detectImageType(bytes, mimeHint, nameHint);
      mediaSeq++;
      const filename = `image${mediaSeq}.${info.ext}`;
      const target = `../media/${filename}`;
      imageTypes.set(info.ext, info.mime);
      await zip.add(`ppt/media/${filename}`, bytes, false);
      const entry = { target, ext: info.ext };
      mediaByHash.set(sig, entry);
      return entry;
    };

    const loadNamedImage = async (name) => {
      if (typeof name !== "string" || name.length === 0 || !fileFn) return null;
      if (mediaByName.has(name)) return mediaByName.get(name);
      let blob = null;
      try {
        blob = await fileFn(name);
      } catch {
        mediaByName.set(name, null);
        return null;
      }
      checkAbort(signal);
      const bytes = await blobToBytes(blob);
      const entry = await registerMediaBytes(bytes, blob && blob.type, name);
      mediaByName.set(name, entry);
      return entry;
    };

    const totalSlides = rawPages.length;
    for (let idx = 0; idx < totalSlides; idx++) {
      checkAbort(signal);
      const page = rawPages[idx] && typeof rawPages[idx] === "object" ? rawPages[idx] : {};
      const tf = makePageTransform(page, slideW, slideH);
      const bgCol = parseColor(page.colour, "FFFFFF");
      const rawItems = Array.isArray(page.items) ? page.items : [];
      const entries = partitionPageItems(rawItems);

      let shapeId = 1;
      const nextId = () => ++shapeId;
      const slideRels = [{ id: "rId1", type: REL_LAYOUT, target: "../slideLayouts/slideLayout1.xml" }];
      const slideMediaRel = new Map();
      const bindMedia = (mediaEntry) => {
        if (!mediaEntry) return null;
        if (slideMediaRel.has(mediaEntry.target)) return slideMediaRel.get(mediaEntry.target);
        const rId = `rId${slideRels.length + 1}`;
        slideRels.push({ id: rId, type: REL_IMAGE, target: mediaEntry.target });
        slideMediaRel.set(mediaEntry.target, rId);
        return rId;
      };

      let shapesXml = "";
      for (let i = 0; i < entries.length; i++) {
        checkAbort(signal);
        const e = entries[i];
        if (e.kind === "strokes") {
          shapesXml += buildStrokeGroupXml(e.strokes, tf, nextId);
        } else if (e.kind === "native") {
          const item = e.item;
          if (item.t === "x") {
            shapesXml += buildTextShape(item, tf, nextId);
          } else if (item.t === "i") {
            const media = await loadNamedImage(item.f);
            checkAbort(signal);
            const rId = bindMedia(media);
            if (rId) {
              shapesXml += buildPicShape(item.x, item.y, item.w, item.h, item.r, rId, tf, nextId);
            }
          } else if (item.t === "g") {
            shapesXml += buildNativeShape(item, tf, nextId);
          } else if (item.t === "tb") {
            shapesXml += buildTableShape(item, tf, nextId);
          }
        } else if (e.kind === "fallback" && pictureFn) {
          let rendered = null;
          try {
            rendered = await pictureFn(page, e.items);
          } catch {
            rendered = null;
          }
          checkAbort(signal);
          if (rendered && typeof rendered === "object") {
            const bytes = await blobToBytes(rendered.blob);
            const media = await registerMediaBytes(bytes, rendered.blob && rendered.blob.type, "fallback.png");
            const rId = bindMedia(media);
            if (rId) {
              shapesXml += buildPicShape(rendered.x, rendered.y, rendered.w, rendered.h, 0, rId, tf, nextId);
            }
          }
        }
      }

      const slideXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">` +
        `<p:cSld>` +
        `<p:bg><p:bgPr>${solidFillXml(bgCol)}<a:effectLst/></p:bgPr></p:bg>` +
        `<p:spTree>` +
        `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
        `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>` +
        `${shapesXml}` +
        `</p:spTree>` +
        `</p:cSld>` +
        `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
        `</p:sld>`;

      const slideNum = idx + 1;
      await zip.add(`ppt/slides/slide${slideNum}.xml`, slideXml, true);
      await zip.add(`ppt/slides/_rels/slide${slideNum}.xml.rels`, relsXml(slideRels), true);
      if (told) told(slideNum, totalSlides);
    }

    checkAbort(signal);

    const presRels = [{ id: "rId1", type: REL_MASTER, target: "slideMasters/slideMaster1.xml" }];
    for (let i = 0; i < totalSlides; i++) {
      presRels.push({ id: `rId${2 + i}`, type: REL_SLIDE, target: `slides/slide${i + 1}.xml` });
    }
    presRels.push({ id: `rId${2 + totalSlides}`, type: REL_TBL_STYLES, target: "tableStyles.xml" });

    await zip.add("[Content_Types].xml", buildContentTypesXml(totalSlides, imageTypes), true);
    await zip.add(
      "_rels/.rels",
      relsXml([
        { id: "rId1", type: REL_OFFICE, target: "ppt/presentation.xml" },
        { id: "rId2", type: REL_CORE, target: "docProps/core.xml" },
        { id: "rId3", type: REL_APP, target: "docProps/app.xml" }
      ]),
      true
    );
    await zip.add("docProps/core.xml", buildCorePropsXml(title), true);
    await zip.add("docProps/app.xml", buildAppPropsXml(totalSlides), true);
    await zip.add("ppt/presentation.xml", buildPresentationXml(totalSlides, slideCx, slideCy), true);
    await zip.add("ppt/_rels/presentation.xml.rels", relsXml(presRels), true);
    await zip.add("ppt/slideMasters/slideMaster1.xml", buildSlideMasterXml(), true);
    await zip.add(
      "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      relsXml([
        { id: "rId1", type: REL_LAYOUT, target: "../slideLayouts/slideLayout1.xml" },
        { id: "rId2", type: REL_THEME, target: "../theme/theme1.xml" }
      ]),
      true
    );
    await zip.add("ppt/slideLayouts/slideLayout1.xml", buildSlideLayoutXml(), true);
    await zip.add(
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
      relsXml([{ id: "rId1", type: REL_MASTER, target: "../slideMasters/slideMaster1.xml" }]),
      true
    );
    await zip.add("ppt/theme/theme1.xml", buildThemeXml(), true);
    await zip.add(
      "ppt/tableStyles.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:tblStyleLst xmlns:a="${NS_A}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`,
      true
    );

    checkAbort(signal);
    return zip.finish();
  };

  return { make };
};

if (typeof module !== "undefined") module.exports = { PptxOut };
