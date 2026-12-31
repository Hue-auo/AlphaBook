// Samsung Notes (.sdocx) importer, window.appGiven() handler, and BookApp folder watch bridge.
"use strict";
const SdocxImport = (() => {
  const mkId = () => (typeof Ink !== "undefined" && Ink.id ? Ink.id() : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4));

  const mapTool = (t) => {
    const k = String(t || "").toLowerCase();
    if (k === "marker" || k === "highlighter") return "marker";
    if (k === "pencil") return "pencil";
    if (k === "brush" || k === "calligraphy") return "brush";
    if (k === "ball" || k === "ballpoint" || k === "pen") return "ball";
    return "fountain";
  };

  const mapTemplate = (tpl) => {
    const s = String(tpl || "").toLowerCase();
    if (!s) return "blank";
    if (s.includes("narrow")) return "narrow";
    if (s.includes("line") || s.includes("ruled")) return "lines";
    if (s.includes("grid") || s.includes("square")) return "grid";
    if (s.includes("dot")) return "dots";
    if (s.includes("cornell")) return "cornell";
    if (s.includes("todo") || s.includes("check")) return "todo";
    if (s.includes("week")) return "week";
    if (s.includes("music") || s.includes("staff")) return "music";
    return "blank";
  };

  const findMedia = (mediaMap, ref) => {
    if (!mediaMap || !ref) return null;
    if (mediaMap[ref]) return { key: ref, ...mediaMap[ref] };
    const base = String(ref).split("/").pop();
    for (const [k, v] of Object.entries(mediaMap)) {
      if (k === base || k.endsWith("/" + base)) return { key: k, ...v };
    }
    return null;
  };

  const extFromMime = (mime, fallbackName) => {
    const m = String(mime || "").toLowerCase();
    if (m.includes("png")) return "png";
    if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
    if (m.includes("webp")) return "webp";
    if (m.includes("gif")) return "gif";
    if (m.includes("pdf")) return "pdf";
    const ext = String(fallbackName || "").split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
    return ext || "bin";
  };

  const unpackStrokePoints = (pts, scale) => {
    const out = [];
    if (!pts) return out;
    if (pts instanceof Float32Array || (ArrayBuffer.isView(pts) && pts.length >= 6)) {
      const n = Math.floor(pts.length / 6);
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        const x = pts[o] * scale;
        const y = pts[o + 1] * scale;
        const p = Number.isFinite(pts[o + 2]) && pts[o + 2] > 0 ? Math.min(1, Math.max(0.05, pts[o + 2])) : 0.5;
        const t = Number.isFinite(pts[o + 5]) ? pts[o + 5] : i * 8;
        if (Number.isFinite(x) && Number.isFinite(y)) out.push([x, y, p, t]);
      }
      return out;
    }
    if (Array.isArray(pts)) {
      for (let i = 0; i < pts.length; i++) {
        const q = pts[i];
        if (Array.isArray(q) && q.length >= 2) {
          out.push([q[0] * scale, q[1] * scale, q[2] || 0.5, q[3] || i * 8]);
        } else if (q && typeof q === "object" && Number.isFinite(q.x) && Number.isFinite(q.y)) {
          out.push([q.x * scale, q.y * scale, q.pressure || q.p || 0.5, q.t || i * 8]);
        }
      }
    }
    return out;
  };

  /**
   * Convert raw .sdocx bytes into an AlphaBook note + pages + media files + itemized problems.
   */
  const convert = (bytes, fileName = "Samsung Note.sdocx", opts = {}) => {
    const reader = opts.reader || (typeof SdocxRead !== "undefined" ? SdocxRead : null);
    if (!reader) throw new Error("SdocxRead module is not loaded");
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const doc = reader.read(u8, opts);
    const problems = Array.isArray(doc.problems) ? doc.problems.map((p) => (Array.isArray(p) ? p : [String(p), String(p)])) : [];
    const baseTitle = String(doc.title || "").trim() || String(fileName).replace(/\.sdocx$/i, "").trim() || "Samsung Note";

    if (doc.locked) {
      problems.push([
        `「${baseTitle}」已上鎖（加密），請先在 Samsung Notes 解除鎖定後再匯入`,
        `“${baseTitle}” is password-locked. Unlock it in Samsung Notes first before importing.`,
      ]);
      return { locked: true, title: baseTitle, note: null, pages: [], mediaFiles: [], problems };
    }

    const now = Date.now();
    const created = typeof doc.made === "number" && doc.made > 0 ? doc.made : now;
    const updated = typeof doc.changed === "number" && doc.changed > 0 ? doc.changed : now;
    const noteId = opts.noteId || mkId();
    const mediaFiles = [];
    const mediaStored = new Map();
    const ensureMedia = (mediaRef) => {
      const hit = findMedia(doc.media, mediaRef);
      if (!hit || !hit.bytes) return null;
      if (mediaStored.has(hit.key)) return mediaStored.get(hit.key);
      const ext = extFromMime(hit.type, hit.key);
      const storedName = mkId() + "." + ext;
      mediaStored.set(hit.key, storedName);
      mediaFiles.push({ name: storedName, type: hit.type || "application/octet-stream", bytes: hit.bytes });
      return storedName;
    };

    const srcPages = Array.isArray(doc.pages) && doc.pages.length ? doc.pages : [{ id: mkId(), w: 794, h: 1123, background: {}, strokes: [], texts: [], images: [] }];
    const outPages = [];
    let allPageText = "";

    for (let pi = 0; pi < srcPages.length; pi++) {
      const sp = srcPages[pi];
      const rawW = sp.w > 0 ? sp.w : 794;
      const rawH = sp.h > 0 ? sp.h : 1123;
      const scale = rawW > 1200 ? 794 / rawW : 1;
      const pw = Math.max(200, Math.round(rawW * scale));
      const ph = Math.max(200, Math.round(rawH * scale));
      const bg = sp.background || {};
      const tint = bg.color || (typeof Ink !== "undefined" ? Ink.TINT.white : "#ffffff");
      const paper = mapTemplate(bg.template);
      const page = typeof Ink !== "undefined"
        ? Ink.page(paper, [pw, ph], tint)
        : { id: mkId(), size: [pw, ph], paper, tint, items: {}, gone: {} };

      if (bg.pdf && bg.pdf.media) {
        const storedPdf = ensureMedia(bg.pdf.media);
        if (storedPdf) {
          page.bg = { f: storedPdf, n: (bg.pdf.page || 0) + 1 };
        } else {
          problems.push([
            `第 ${pi + 1} 頁的 PDF 背景（${bg.pdf.media}）找不到對應媒體檔，已略過背景`,
            `Page ${pi + 1} PDF background (${bg.pdf.media}) was not found in media; skipped background.`,
          ]);
        }
      }

      let seq = 0;
      for (const im of sp.images || []) {
        const stored = ensureMedia(im.media);
        if (!stored) {
          problems.push([
            `第 ${pi + 1} 頁有 1 張圖片（${im.media || "?"}）無法讀取，已略過`,
            `Page ${pi + 1} has 1 unreadable image (${im.media || "?"}); skipped.`,
          ]);
          continue;
        }
        const id = mkId();
        page.items[id] = {
          t: "i",
          id,
          f: stored,
          x: Math.max(0, (im.x || 0) * scale),
          y: Math.max(0, (im.y || 0) * scale),
          w: Math.max(24, (im.w || 200) * scale),
          h: Math.max(24, (im.h || 200) * scale),
          at: created + seq++,
        };
      }

      for (const st of sp.strokes || []) {
        const pts = unpackStrokePoints(st.points, scale);
        if (!pts.length) continue;
        const id = mkId();
        const k = mapTool(st.tool);
        const w = Math.max(0.8, (st.width || 2) * scale);
        const item = {
          t: "s",
          id,
          k,
          c: st.color || "#1d2530",
          w: k === "marker" ? Math.max(8, w) : Math.min(28, w),
          at: created + seq++,
        };
        if (typeof Ink !== "undefined" && Ink.pack) item.p = Ink.pack(pts);
        else item._p = pts;
        page.items[id] = item;
      }

      for (const tb of sp.texts || []) {
        const txt = String(tb.text || "").trim();
        if (!txt) continue;
        allPageText += txt + "\n";
        const id = mkId();
        const darkBg = typeof Ink !== "undefined" && Ink.dark ? Ink.dark(page) : false;
        page.items[id] = {
          t: "x",
          id,
          x: Math.max(12, (tb.x || 40) * scale),
          y: Math.max(12, (tb.y || 40) * scale),
          w: Math.max(120, Math.min(pw - 24, (tb.w || pw - 80) * scale)),
          h: Math.max(30, (tb.h || 40) * scale),
          text: txt,
          size: 17,
          c: darkBg ? "#eef1f5" : "#1d2530",
          at: created + seq++,
        };
      }

      outPages.push(page);
    }

    // Preserve document-level body text if not already on a page
    const bodyText = String(doc.text || "").trim();
    if (bodyText && !allPageText.trim() && outPages.length) {
      const p0 = outPages[0];
      const id = mkId();
      const darkBg = typeof Ink !== "undefined" && Ink.dark ? Ink.dark(p0) : false;
      p0.items[id] = {
        t: "x",
        id,
        x: 48,
        y: 48,
        w: Math.max(200, p0.size[0] - 96),
        h: 40,
        text: bodyText,
        size: 17,
        c: darkBg ? "#eef1f5" : "#1d2530",
        at: created,
      };
    }

    const note = {
      v: 1,
      id: noteId,
      title: baseTitle,
      folder: opts.folder || "",
      folderId: opts.folderId || null,
      created,
      updated,
      pages: outPages.map((p) => p.id),
      marks: {},
      recs: [],
      last: {},
      words: bodyText.slice(0, 60000),
      importedFrom: {
        kind: "sdocx",
        name: String(fileName),
        changed: updated,
      },
    };

    return { locked: false, title: baseTitle, note, pages: outPages, mediaFiles, problems };
  };

  const saveConverted = async (converted, store, existingNote = null) => {
    const oldPages = existingNote && Array.isArray(existingNote.pages) ? existingNote.pages : [];
    const newPageIds = new Set(converted.pages.map((p) => p.id));
    const droppedPages = oldPages.filter((id) => !newPageIds.has(id));
    const gonePages = [...new Set([...(existingNote?.gonePages || []), ...droppedPages])];
    const target = existingNote
      ? {
          ...converted.note,
          id: existingNote.id,
          folder: existingNote.folder || converted.note.folder,
          folderId: existingNote.folderId ?? converted.note.folderId,
          created: existingNote.created || converted.note.created,
          updated: Math.max(Date.now(), (existingNote.updated || 0) + 1),
          marks: existingNote.marks || {},
          recs: Array.isArray(existingNote.recs) ? existingNote.recs : [],
          ...(gonePages.length ? { gonePages } : {}),
          ...(existingNote.goneRecs?.length ? { goneRecs: existingNote.goneRecs } : {}),
        }
      : converted.note;

    const savedFiles = [], savedPages = [];
    try {
      for (const mf of converted.mediaFiles) {
        const blob = new Blob([mf.bytes], { type: mf.type });
        await store.putFile(target.id, mf.name, blob);
        savedFiles.push(mf.name);
      }
      for (const p of converted.pages) {
        await store.savePage(target.id, p);
        savedPages.push(p.id);
      }
      await store.saveNote(target);
    } catch (e) {
      for (const pid of savedPages) await store.dropPage(target.id, pid).catch(() => {});
      for (const fn of savedFiles) await store.dropFile(target.id, fn).catch(() => {});
      throw e;
    }
    for (const oldPid of droppedPages) {
      await store.dropPage(target.id, oldPid).catch(() => {});
    }
    return target;
  };

  const bookApp = () => {
    const b = typeof window !== "undefined" ? window.BookApp : null;
    if (!b || typeof b.watchFolder !== "function") return null;
    return b;
  };

  return {
    convert,
    saveConverted,
    bookApp,
    SAMSUNG_FOLDER_NAME: "三星筆記",
  };
})();

if (typeof module !== "undefined") module.exports = SdocxImport;
