// Global search, bi-directional links, command palette, shortcuts, auto-organization, and similar notes.
"use strict";

const Finder = (() => {
  // =========================================================================
  // 1. Safe Helpers, Text Tokenization & Undo Stack
  // =========================================================================

  const SCHEMA_VERSION = 1;

  const FIELD_BITS = {
    title: 1,
    body: 2,
    handwriting: 4,
    pdf: 8,
    latex: 16,
    transcript: 32,
    meta: 64,
  };

  const FIELD_WEIGHTS = {
    title: 4.5,
    latex: 2.2,
    meta: 2.0,
    body: 1.5,
    handwriting: 1.4,
    pdf: 1.2,
    transcript: 1.1,
  };

  const FIELD_NAMES = ["title", "body", "handwriting", "pdf", "latex", "transcript", "meta"];

  const safeStr = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const safeNum = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const safeArr = (v) => (Array.isArray(v) ? v : []);
  const safeObj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

  const escapeXml = (s) =>
    safeStr(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const isCJKCode = (c) =>
    (c >= 0x4e00 && c <= 0x9fff) ||
    (c >= 0x3400 && c <= 0x4dbf) ||
    (c >= 0x3040 && c <= 0x30ff) ||
    (c >= 0xac00 && c <= 0xd7a3);

  const hasCJK = (s) => {
    for (let i = 0; i < s.length; i++) {
      if (isCJKCode(s.charCodeAt(i))) return true;
    }
    return false;
  };

  // Normalize full-width ASCII and lowercase for matching.
  const normalizeText = (raw) => {
    const s = safeStr(raw);
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code >= 0xff01 && code <= 0xff5e) {
        out += String.fromCharCode(code - 0xfee0);
      } else if (code === 0x3000) {
        out += " ";
      } else {
        out += s[i];
      }
    }
    return out.toLowerCase();
  };

  // Tokenize into Latin/number/LaTeX-command words + CJK unigrams & bigrams.
  // Returns Map<token, count>.
  const tokenize = (raw, includeUnigrams = true) => {
    const text = normalizeText(raw);
    const counts = new Map();
    const add = (tok) => {
      if (!tok) return;
      counts.set(tok, (counts.get(tok) || 0) + 1);
    };
    const re = /\\[a-z]+|[a-z0-9][a-z0-9_+#.-]*|[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]+/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const run = m[0];
      if (isCJKCode(run.charCodeAt(0))) {
        const len = run.length;
        if (includeUnigrams || len === 1) {
          for (let i = 0; i < len; i++) add(run[i]);
        }
        for (let i = 0; i < len - 1; i++) {
          add(run.slice(i, i + 2));
        }
      } else {
        const clean = run.replace(/^[.-]+|[.-]+$/g, "");
        if (clean.length >= 1) add(clean);
      }
    }
    return counts;
  };

  // Tokenize specifically for TF-IDF (CJK bigrams + single CJK fallback + Latin words >= 2 chars).
  const tokenizeForTfidf = (raw) => {
    const text = normalizeText(raw);
    const counts = new Map();
    const add = (tok) => counts.set(tok, (counts.get(tok) || 0) + 1);
    const re = /\\[a-z]{2,}|[a-z][a-z0-9+#]{1,}|[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]+/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const run = m[0];
      if (isCJKCode(run.charCodeAt(0))) {
        if (run.length === 1) {
          add(run);
        } else {
          for (let i = 0; i < run.length - 1; i++) add(run.slice(i, i + 2));
        }
      } else {
        add(run);
      }
    }
    return counts;
  };

  // Bounded Damerau-Levenshtein distance with early exit.
  const editDistance = (a, b, maxDist = 2) => {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > maxDist) return maxDist + 1;
    if (a === b) return 0;
    if (la === 0) return lb;
    if (lb === 0) return la;

    const prev2 = new Int32Array(lb + 1);
    const prev = new Int32Array(lb + 1);
    const curr = new Int32Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;

    for (let i = 1; i <= la; i++) {
      curr[0] = i;
      let rowMin = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cb = b.charCodeAt(j - 1);
        const cost = ca === cb ? 0 : 1;
        let val = prev[j] + 1;
        const ins = curr[j - 1] + 1;
        const sub = prev[j - 1] + cost;
        if (ins < val) val = ins;
        if (sub < val) val = sub;
        if (
          i > 1 &&
          j > 1 &&
          ca === b.charCodeAt(j - 2) &&
          a.charCodeAt(i - 2) === cb
        ) {
          const trans = prev2[j - 2] + 1;
          if (trans < val) val = trans;
        }
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxDist) return maxDist + 1;
      for (let j = 0; j <= lb; j++) {
        prev2[j] = prev[j];
        prev[j] = curr[j];
      }
    }
    return prev[lb];
  };

  // Extract normalized fields from any note (including legacy, partial, or corrupted objects).
  const extractNoteFields = (note) => {
    const n = safeObj(note);
    const id = safeStr(n.id).trim() || "note_unknown";
    const title = safeStr(n.title).trim();
    const marksText =
      n.marks && typeof n.marks === "object"
        ? Object.values(n.marks)
            .map((v) => safeStr(v))
            .join("\n")
        : "";
    const blocksText = Array.isArray(n.blocks)
      ? n.blocks
          .map((b) => (b && typeof b === "object" ? safeStr(b.text) : safeStr(b)))
          .join("\n")
      : "";
    const bodyParts = [safeStr(n.body), safeStr(n.content), safeStr(n.words), marksText, blocksText].filter(Boolean);
    const body = bodyParts.join("\n");
    const handwriting = [safeStr(n.handwriting), safeStr(n.inkText), safeStr(n.ocr)].filter(Boolean).join("\n");
    const pdf = [safeStr(n.pdfText), safeStr(n.pdf)].filter(Boolean).join("\n");
    const latexArr = Array.isArray(n.formulas)
      ? n.formulas.map((f) => (typeof f === "string" ? f : safeStr(f && f.tex))).join("\n")
      : "";
    const latex = [safeStr(n.latex), latexArr].filter(Boolean).join("\n");
    const transcript = [safeStr(n.transcript), safeStr(n.audioText)].filter(Boolean).join("\n");
    const tags = safeArr(n.tags)
      .map((t) => safeStr(t).trim())
      .filter(Boolean);
    const folder = safeStr(n.folder).trim();
    const folderId = typeof n.folderId === "string" && n.folderId ? n.folderId : null;
    const meta = [folder, ...tags].filter(Boolean).join(" ");
    const thumb = typeof n.thumb === "string" ? n.thumb : "";
    const updated = safeNum(n.updated, 0);
    const trash = Boolean(n.trash);
    return {
      id,
      title,
      body,
      handwriting,
      pdf,
      latex,
      transcript,
      meta,
      tags,
      folder,
      folderId,
      thumb,
      updated,
      trash,
    };
  };

  class UndoStack {
    constructor(limit = 100) {
      this.limit = Math.max(1, safeNum(limit, 100));
      this.past = [];
      this.future = [];
    }
    push(action) {
      if (!action || typeof action.undo !== "function" || typeof action.redo !== "function") return false;
      this.past.push({
        label: safeStr(action.label || "Action"),
        undo: action.undo,
        redo: action.redo,
        time: Date.now(),
      });
      if (this.past.length > this.limit) this.past.shift();
      this.future.length = 0;
      return true;
    }
    execute(action) {
      if (!action || typeof action.redo !== "function" || typeof action.undo !== "function") return undefined;
      const res = action.redo();
      this.push(action);
      return res;
    }
    canUndo() {
      return this.past.length > 0;
    }
    canRedo() {
      return this.future.length > 0;
    }
    undo() {
      if (!this.past.length) return null;
      const act = this.past.pop();
      act.undo();
      this.future.push(act);
      return act.label;
    }
    redo() {
      if (!this.future.length) return null;
      const act = this.future.pop();
      act.redo();
      this.past.push(act);
      return act.label;
    }
    clear() {
      this.past.length = 0;
      this.future.length = 0;
    }
  }

  // =========================================================================
  // 2. Full-Text Search Engine (5,000+ notes < 50ms, CJK, typo-tolerant)
  // =========================================================================

  class SearchIndex {
    constructor() {
      // docId -> integer internal index
      this.idToIdx = new Map();
      // internal index -> doc record (or null if removed)
      this.docs = [];
      this.activeCount = 0;
      // token -> Map<docIdx, { tf, mask }>
      this.postings = new Map();
      // Latin vocabulary grouped by length for fast typo-tolerant lookup
      // length -> Set<token>
      this.latinVocabByLen = new Map();
      // CJK 2-char bigrams for fast fuzzy CJK lookup
      this.cjkBigramSet = new Set();
    }

    _registerVocab(token) {
      if (isCJKCode(token.charCodeAt(0))) {
        if (token.length === 2) this.cjkBigramSet.add(token);
      } else if (token.length >= 2) {
        let bucket = this.latinVocabByLen.get(token.length);
        if (!bucket) {
          bucket = new Set();
          this.latinVocabByLen.set(token.length, bucket);
        }
        bucket.add(token);
      }
    }

    _unregisterVocabIfEmpty(token) {
      const p = this.postings.get(token);
      if (p && p.size > 0) return;
      this.postings.delete(token);
      if (isCJKCode(token.charCodeAt(0))) {
        if (token.length === 2) this.cjkBigramSet.delete(token);
      } else if (token.length >= 2) {
        const bucket = this.latinVocabByLen.get(token.length);
        if (bucket) {
          bucket.delete(token);
          if (bucket.size === 0) this.latinVocabByLen.delete(token.length);
        }
      }
    }

    upsert(note) {
      if (!note || typeof note !== "object") return false;
      const fields = extractNoteFields(note);
      if (!fields.id || fields.id === "note_unknown") {
        if (!note.id) return false;
      }
      if (fields.trash) {
        this.remove(fields.id);
        return true;
      }

      let docIdx = this.idToIdx.get(fields.id);
      if (docIdx !== undefined) {
        this._removePostings(docIdx);
      } else {
        docIdx = this.docs.length;
        this.idToIdx.set(fields.id, docIdx);
        this.docs.push(null);
        this.activeCount++;
      }

      // Tokenize each field and merge into docTokens: token -> { tf, mask }
      const docTokens = new Map();
      let totalTokens = 0;

      for (const fname of FIELD_NAMES) {
        const raw = fields[fname];
        if (!raw) continue;
        const bit = FIELD_BITS[fname];
        const map = tokenize(raw, true);
        for (const [tok, cnt] of map) {
          totalTokens += cnt;
          let entry = docTokens.get(tok);
          if (!entry) {
            entry = { tf: cnt, mask: bit };
            docTokens.set(tok, entry);
          } else {
            entry.tf += cnt;
            entry.mask |= bit;
          }
        }
      }

      const tokenKeys = [];
      for (const [tok, entry] of docTokens) {
        tokenKeys.push(tok);
        let post = this.postings.get(tok);
        if (!post) {
          post = new Map();
          this.postings.set(tok, post);
          this._registerVocab(tok);
        }
        post.set(docIdx, entry);
      }

      this.docs[docIdx] = {
        id: fields.id,
        title: fields.title,
        titleNorm: normalizeText(fields.title),
        folder: fields.folder,
        folderId: fields.folderId,
        tags: fields.tags,
        thumb: fields.thumb,
        updated: fields.updated,
        len: totalTokens || 1,
        fields: {
          title: fields.title,
          body: fields.body,
          handwriting: fields.handwriting,
          pdf: fields.pdf,
          latex: fields.latex,
          transcript: fields.transcript,
          meta: fields.meta,
        },
        tokens: tokenKeys,
      };
      return true;
    }

    _removePostings(docIdx) {
      const old = this.docs[docIdx];
      if (!old || !old.tokens) return;
      for (const tok of old.tokens) {
        const post = this.postings.get(tok);
        if (post) {
          post.delete(docIdx);
          if (post.size === 0) this._unregisterVocabIfEmpty(tok);
        }
      }
    }

    remove(noteId) {
      const id = safeStr(noteId);
      const docIdx = this.idToIdx.get(id);
      if (docIdx === undefined) return false;
      this._removePostings(docIdx);
      this.docs[docIdx] = null;
      this.idToIdx.delete(id);
      this.activeCount = Math.max(0, this.activeCount - 1);
      return true;
    }

    build(notes) {
      this.idToIdx.clear();
      this.docs = [];
      this.activeCount = 0;
      this.postings.clear();
      this.latinVocabByLen.clear();
      this.cjkBigramSet.clear();
      for (const n of safeArr(notes)) {
        this.upsert(n);
      }
      return this;
    }

    _expandLatinFuzzy(term) {
      const out = [];
      const len = term.length;
      if (len < 2) return out;
      const maxDist = len <= 4 ? 1 : 2;
      const minL = Math.max(2, len - maxDist);
      const maxL = len + maxDist;
      const firstChar = term[0];
      const prefixMatches = [];
      const fuzzyMatches = [];

      for (let l = minL; l <= maxL; l++) {
        const bucket = this.latinVocabByLen.get(l);
        if (!bucket) continue;
        for (const cand of bucket) {
          if (cand === term) continue;
          if (l > len && cand.startsWith(term)) {
            prefixMatches.push({ token: cand, weight: 0.78 });
            continue;
          }
          // Fast character filter for speed on large vocabularies
          if (maxDist === 1 && cand[0] !== firstChar && cand[cand.length - 1] !== term[len - 1]) {
            continue;
          }
          const d = editDistance(term, cand, maxDist);
          if (d <= maxDist) {
            fuzzyMatches.push({ token: cand, weight: d === 1 ? 0.65 : 0.42 });
          }
        }
      }
      // Also check longer prefix matches beyond len + maxDist
      for (const [l, bucket] of this.latinVocabByLen) {
        if (l <= maxL) continue;
        for (const cand of bucket) {
          if (cand.startsWith(term)) {
            prefixMatches.push({ token: cand, weight: 0.72 });
            if (prefixMatches.length >= 16) break;
          }
        }
        if (prefixMatches.length >= 16) break;
      }
      prefixMatches.sort((a, b) => a.token.length - b.token.length);
      fuzzyMatches.sort((a, b) => b.weight - a.weight);
      return out.concat(prefixMatches.slice(0, 12), fuzzyMatches.slice(0, 16));
    }

    _buildSnippet(doc, queryNorm, queryTerms, fieldFilterMask) {
      // Pick the best field that matches the query
      let bestField = "body";
      let bestPos = -1;
      let matchLen = 0;

      const order = ["title", "body", "handwriting", "pdf", "latex", "transcript", "meta"];
      // Pass 1: exact substring match across all fields
      for (const f of order) {
        if (fieldFilterMask && !(FIELD_BITS[f] & fieldFilterMask)) continue;
        const txt = doc.fields[f];
        if (!txt) continue;
        const norm = normalizeText(txt);
        const exactIdx = norm.indexOf(queryNorm);
        if (exactIdx !== -1) {
          bestField = f;
          bestPos = exactIdx;
          matchLen = queryNorm.length;
          break;
        }
      }
      // Pass 2: best partial term match across fields
      if (bestPos === -1) {
        let bestHitCount = 0;
        for (const f of order) {
          if (fieldFilterMask && !(FIELD_BITS[f] & fieldFilterMask)) continue;
          const txt = doc.fields[f];
          if (!txt) continue;
          const norm = normalizeText(txt);
          let firstIdx = -1;
          let firstLen = 0;
          let hitCount = 0;
          for (const qt of queryTerms) {
            const idx = norm.indexOf(qt);
            if (idx !== -1) {
              hitCount += qt.length >= 2 ? 2 : 1;
              if (firstIdx === -1) {
                firstIdx = idx;
                firstLen = qt.length;
              }
            }
          }
          if (hitCount > bestHitCount) {
            bestHitCount = hitCount;
            bestField = f;
            bestPos = firstIdx;
            matchLen = firstLen;
          }
        }
      }

      // If typo-only match, find closest word in body/title
      if (bestPos === -1) {
        for (const f of order) {
          if (fieldFilterMask && !(FIELD_BITS[f] & fieldFilterMask)) continue;
          const txt = doc.fields[f];
          if (!txt) continue;
          bestField = f;
          bestPos = 0;
          matchLen = 0;
          const words = txt.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]{2,}|[a-zA-Z0-9_+#-]{2,}/g) || [];
          let running = 0;
          for (const w of words) {
            const idx = txt.indexOf(w, running);
            running = idx + w.length;
            const wn = normalizeText(w);
            for (const qt of queryTerms) {
              if (Math.abs(wn.length - qt.length) <= 2 && editDistance(wn, qt, 2) <= 2) {
                bestPos = idx;
                matchLen = w.length;
                break;
              }
            }
            if (matchLen > 0) break;
          }
          if (matchLen > 0) break;
        }
      }

      const source = doc.fields[bestField] || doc.title || "";
      const radius = 38;
      const start = Math.max(0, bestPos - radius);
      const end = Math.min(source.length, (bestPos >= 0 ? bestPos : 0) + Math.max(matchLen, 1) + radius);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < source.length ? "…" : "";
      const slice = source.slice(start, end).replace(/\s+/g, " ");

      // Locate highlight inside slice
      let hlStart = -1;
      let hlEnd = -1;
      if (bestPos >= 0 && matchLen > 0) {
        const rawMatch = source.slice(bestPos, bestPos + matchLen).replace(/\s+/g, " ");
        const idx = normalizeText(slice).indexOf(normalizeText(rawMatch));
        if (idx !== -1) {
          hlStart = prefix.length + idx;
          hlEnd = hlStart + rawMatch.length;
        }
      }

      return {
        field: bestField,
        offset: Math.max(0, bestPos),
        snippet: prefix + slice + suffix,
        highlight: hlStart >= 0 ? [hlStart, hlEnd] : null,
      };
    }

    _makeThumbSvg(doc) {
      if (doc.thumb) return doc.thumb;
      const t = escapeXml((doc.title || "Note").slice(0, 10));
      const lines = (doc.fields.body || doc.fields.handwriting || doc.fields.latex || "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3);
      const l1 = escapeXml((lines[0] || "").slice(0, 14));
      const l2 = escapeXml((lines[1] || "").slice(0, 14));
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 48" width="64" height="48">` +
        `<rect x="1" y="1" width="62" height="46" rx="4" fill="var(--bg,#fff)" stroke="var(--line,#d0d7de)"/>` +
        `<rect x="6" y="7" width="36" height="4" rx="2" fill="var(--accent,#4C5E70)" opacity="0.85"/>` +
        `<text x="6" y="21" font-size="6.5" fill="var(--ink,#1f2328)" font-family="sans-serif">${t}</text>` +
        `<text x="6" y="31" font-size="5.5" fill="var(--dim,#656d76)" font-family="sans-serif">${l1}</text>` +
        `<text x="6" y="40" font-size="5.5" fill="var(--dim,#656d76)" font-family="sans-serif">${l2}</text>` +
        `</svg>`
      );
    }

    search(rawQuery, opts = {}) {
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      const query = safeStr(rawQuery).trim();
      const limit = Math.max(1, safeNum(opts.limit, 30));
      const fieldsFilter = Array.isArray(opts.fields) && opts.fields.length ? opts.fields : null;
      let fieldFilterMask = 0;
      if (fieldsFilter) {
        for (const f of fieldsFilter) {
          if (FIELD_BITS[f]) fieldFilterMask |= FIELD_BITS[f];
        }
      }
      const folderFilter = typeof opts.folder === "string" && opts.folder ? opts.folder : null;

      if (!query) {
        const recent = [];
        for (let i = 0; i < this.docs.length; i++) {
          const d = this.docs[i];
          if (!d) continue;
          if (folderFilter && d.folder !== folderFilter) continue;
          recent.push(d);
        }
        recent.sort((a, b) => b.updated - a.updated);
        const items = recent.slice(0, limit).map((d) => ({
          id: d.id,
          title: d.title,
          folder: d.folder,
          score: 1,
          field: "title",
          matchedFields: [],
          offset: 0,
          snippet: (d.fields.body || d.fields.handwriting || d.fields.pdf || "").slice(0, 80),
          highlight: null,
          thumb: this._makeThumbSvg(d),
        }));
        const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
        return { results: items, total: recent.length, elapsedMs };
      }

      const queryNorm = normalizeText(query);
      const qTokensMap = tokenize(queryNorm, true);
      const qTerms = [...qTokensMap.keys()];
      const N = Math.max(1, this.activeCount);

      // Build weighted query token plan: exact tokens + fuzzy expansions
      const searchTerms = [];
      const seenTerm = new Set();
      const cjkBigrams = [];
      const cjkUnigrams = [];
      const latinTerms = [];

      for (const tok of qTerms) {
        if (isCJKCode(tok.charCodeAt(0))) {
          if (tok.length === 2) cjkBigrams.push(tok);
          else cjkUnigrams.push(tok);
        } else {
          latinTerms.push(tok);
        }
      }

      const addSearchTerm = (tok, weight, isPrimary) => {
        if (seenTerm.has(tok)) return;
        seenTerm.add(tok);
        const post = this.postings.get(tok);
        if (post && post.size > 0) {
          searchTerms.push({ tok, post, weight, isPrimary });
        }
      };

      // Prioritize CJK bigrams heavily, unigrams lightly (supports CJK typo tolerance)
      for (const bg of cjkBigrams) addSearchTerm(bg, 2.4, true);
      for (const ug of cjkUnigrams) {
        addSearchTerm(ug, cjkBigrams.length ? 0.55 : 1.6, cjkBigrams.length === 0);
      }
      for (const lt of latinTerms) {
        const hasExact = this.postings.has(lt);
        if (hasExact) addSearchTerm(lt, 2.2, true);
        if (opts.fuzzy !== false && (!hasExact || lt.length >= 3)) {
          const expanded = this._expandLatinFuzzy(lt);
          for (const ex of expanded) {
            addSearchTerm(ex.token, ex.weight * (hasExact ? 0.65 : 1.35), !hasExact);
          }
        }
      }

      // Score candidate documents using inverted posting lists
      const scores = new Map(); // docIdx -> { score, mask, hits }
      for (const st of searchTerms) {
        const df = st.post.size;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        for (const [docIdx, entry] of st.post) {
          if (fieldFilterMask && !(entry.mask & fieldFilterMask)) continue;
          const effectiveMask = fieldFilterMask ? entry.mask & fieldFilterMask : entry.mask;

          // Best field multiplier for this token in this document
          let fMult = 1.0;
          if (effectiveMask & FIELD_BITS.title) fMult = FIELD_WEIGHTS.title;
          else if (effectiveMask & FIELD_BITS.latex) fMult = FIELD_WEIGHTS.latex;
          else if (effectiveMask & FIELD_BITS.meta) fMult = FIELD_WEIGHTS.meta;
          else if (effectiveMask & FIELD_BITS.body) fMult = FIELD_WEIGHTS.body;
          else if (effectiveMask & FIELD_BITS.handwriting) fMult = FIELD_WEIGHTS.handwriting;
          else if (effectiveMask & FIELD_BITS.pdf) fMult = FIELD_WEIGHTS.pdf;
          else if (effectiveMask & FIELD_BITS.transcript) fMult = FIELD_WEIGHTS.transcript;

          const tfSat = (entry.tf * 2.2) / (entry.tf + 1.2);
          const delta = st.weight * idf * tfSat * fMult;

          let acc = scores.get(docIdx);
          if (!acc) {
            acc = { score: delta, mask: effectiveMask, hits: st.isPrimary ? 1 : 0.4, primaryHits: st.isPrimary ? 1 : 0, unigramHits: st.isPrimary ? 0 : 1 };
            scores.set(docIdx, acc);
          } else {
            acc.score += delta;
            acc.mask |= effectiveMask;
            acc.hits += st.isPrimary ? 1 : 0.4;
            if (st.isPrimary) acc.primaryHits++;
            else acc.unigramHits++;
          }
        }
      }

      // Require sufficient coverage for multi-character CJK queries so 1 stray shared character does not match
      const needCjkUnigrams = cjkBigrams.length > 0 && latinTerms.length === 0 ? Math.max(2, Math.ceil(cjkUnigrams.length * 0.6)) : 0;

      // Rank top candidates and apply exact-phrase & title bonuses only on top slice
      const candidates = [];
      for (const [docIdx, acc] of scores) {
        if (needCjkUnigrams > 0 && acc.primaryHits === 0 && acc.unigramHits < needCjkUnigrams) continue;
        const doc = this.docs[docIdx];
        if (!doc) continue;
        if (folderFilter && doc.folder !== folderFilter) continue;
        // Coverage bonus
        let totalScore = acc.score * (1 + Math.min(acc.hits, 6) * 0.12);
        if (doc.titleNorm.includes(queryNorm)) {
          totalScore += doc.titleNorm === queryNorm ? 25 : 10;
        }
        candidates.push({ docIdx, doc, score: totalScore, mask: acc.mask });
      }

      candidates.sort((a, b) => b.score - a.score || b.doc.updated - a.doc.updated);
      const top = candidates.slice(0, limit);

      const primaryTerms = [...cjkBigrams, ...latinTerms, ...cjkUnigrams];
      const results = top.map((c) => {
        const snip = this._buildSnippet(c.doc, queryNorm, primaryTerms, fieldFilterMask);
        const matchedFields = [];
        for (const fname of FIELD_NAMES) {
          if (c.mask & FIELD_BITS[fname]) matchedFields.push(fname);
        }
        return {
          id: c.doc.id,
          title: c.doc.title,
          folder: c.doc.folder,
          score: Number(c.score.toFixed(4)),
          field: snip.field,
          matchedFields,
          offset: snip.offset,
          snippet: snip.snippet,
          highlight: snip.highlight,
          thumb: this._makeThumbSvg(c.doc),
        };
      });

      const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      return { results, total: candidates.length, elapsedMs };
    }

    toJSON() {
      const docs = [];
      for (let i = 0; i < this.docs.length; i++) {
        const d = this.docs[i];
        if (!d) continue;
        docs.push({
          id: d.id,
          title: d.title,
          folder: d.folder,
          folderId: d.folderId,
          tags: d.tags,
          thumb: d.thumb,
          updated: d.updated,
          fields: d.fields,
        });
      }
      return {
        version: SCHEMA_VERSION,
        type: "alphabook.searchIndex",
        savedAt: Date.now(),
        docs,
      };
    }

    static fromJSON(raw) {
      const idx = new SearchIndex();
      let data = raw;
      if (typeof raw === "string") {
        try {
          data = JSON.parse(raw);
        } catch {
          return idx;
        }
      }
      if (!data || typeof data !== "object") return idx;
      const list = Array.isArray(data.docs) ? data.docs : Array.isArray(data) ? data : [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const f = safeObj(item.fields);
        idx.upsert({
          id: item.id,
          title: f.title !== undefined ? f.title : item.title,
          body: f.body !== undefined ? f.body : item.body,
          handwriting: f.handwriting !== undefined ? f.handwriting : item.handwriting,
          pdfText: f.pdf !== undefined ? f.pdf : item.pdfText,
          latex: f.latex !== undefined ? f.latex : item.latex,
          transcript: f.transcript !== undefined ? f.transcript : item.transcript,
          folder: item.folder,
          folderId: item.folderId,
          tags: item.tags,
          thumb: item.thumb,
          updated: item.updated,
        });
      }
      return idx;
    }
  }

  // =========================================================================
  // 3. Bi-directional Links, Block References & Knowledge Graph (SVG + Canvas)
  // =========================================================================

  // Parse [[Target]], [[Target|Alias]], [[Target#Heading]], [[Target#^blockId]], and ![[...]]
  const parseLinks = (rawText) => {
    const text = safeStr(rawText);
    const out = [];
    const re = /(!)?\[\[([^\]\n]+)\]\]/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const embed = Boolean(m[1]);
      const inner = m[2].trim();
      if (!inner) continue;
      let targetPart = inner;
      let alias = "";
      const pipeIdx = inner.indexOf("|");
      if (pipeIdx !== -1) {
        targetPart = inner.slice(0, pipeIdx).trim();
        alias = inner.slice(pipeIdx + 1).trim();
      }
      let target = targetPart;
      let heading = "";
      let blockId = "";
      const hashIdx = targetPart.indexOf("#");
      if (hashIdx !== -1) {
        target = targetPart.slice(0, hashIdx).trim();
        const sub = targetPart.slice(hashIdx + 1).trim();
        if (sub.startsWith("^")) blockId = sub.slice(1).trim();
        else heading = sub;
      }
      if (!target) continue;
      out.push({
        raw: m[0],
        embed,
        target,
        alias,
        heading,
        blockId,
        start: m.index,
        end: m.index + m[0].length,
      });
    }
    return out;
  };

  // Extract blocks marked with `^blockId` at end of line or in `note.blocks`.
  const extractBlocks = (note) => {
    const map = new Map();
    const n = safeObj(note);
    if (Array.isArray(n.blocks)) {
      for (const b of n.blocks) {
        if (b && typeof b === "object" && typeof b.id === "string" && b.id.trim()) {
          map.set(b.id.trim(), {
            id: b.id.trim(),
            text: safeStr(b.text),
            offset: safeNum(b.offset, 0),
          });
        }
      }
    }
    const text = safeStr(n.body || n.content || n.words);
    const lines = text.split(/\r?\n/);
    let offset = 0;
    for (const line of lines) {
      const bm = line.match(/\s\^([a-zA-Z0-9_-]{2,40})\s*$/);
      if (bm) {
        const bid = bm[1];
        const cleanLine = line.slice(0, bm.index).trim();
        if (!map.has(bid)) {
          map.set(bid, { id: bid, text: cleanLine, offset });
        }
      }
      offset += line.length + 1;
    }
    return map;
  };

  class LinkGraph {
    constructor(notes = []) {
      this.notesById = new Map();
      this.idByTitleNorm = new Map();
      this.outgoing = new Map(); // noteId -> LinkRecord[]
      this.backlinks = new Map(); // targetKey (noteId or "missing:" + normTitle) -> BacklinkRecord[]
      this.rebuild(notes);
    }

    rebuild(notes) {
      this.notesById.clear();
      this.idByTitleNorm.clear();
      this.outgoing.clear();
      this.backlinks.clear();

      const validNotes = safeArr(notes).filter((n) => n && typeof n === "object" && !n.trash);
      for (const n of validNotes) {
        const id = safeStr(n.id).trim();
        if (!id) continue;
        this.notesById.set(id, n);
        const tn = normalizeText(safeStr(n.title).trim());
        if (tn && !this.idByTitleNorm.has(tn)) {
          this.idByTitleNorm.set(tn, id);
        }
      }

      for (const n of validNotes) {
        const srcId = safeStr(n.id).trim();
        if (!srcId) continue;
        const text = safeStr(n.body || n.content || n.words);
        const links = parseLinks(text);
        const outList = [];

        for (const lk of links) {
          const targetNorm = normalizeText(lk.target);
          const targetId = this.idByTitleNorm.get(targetNorm) || null;
          const ctxStart = Math.max(0, lk.start - 36);
          const ctxEnd = Math.min(text.length, lk.end + 36);
          const context =
            (ctxStart > 0 ? "…" : "") +
            text.slice(ctxStart, ctxEnd).replace(/\s+/g, " ") +
            (ctxEnd < text.length ? "…" : "");

          const rec = {
            ...lk,
            sourceId: srcId,
            sourceTitle: safeStr(n.title),
            targetId,
            missing: !targetId,
            context,
          };
          outList.push(rec);

          const key = targetId || "missing:" + targetNorm;
          let bl = this.backlinks.get(key);
          if (!bl) {
            bl = [];
            this.backlinks.set(key, bl);
          }
          bl.push(rec);
        }
        this.outgoing.set(srcId, outList);
      }
      return this;
    }

    getOutgoing(noteId) {
      return this.outgoing.get(safeStr(noteId)) || [];
    }

    getBacklinks(noteId) {
      return this.backlinks.get(safeStr(noteId)) || [];
    }

    getMissingLinks() {
      const seen = new Map();
      for (const list of this.outgoing.values()) {
        for (const lk of list) {
          if (lk.missing) {
            const k = normalizeText(lk.target);
            if (!seen.has(k)) seen.set(k, { title: lk.target, sources: [] });
            seen.get(k).sources.push(lk.sourceId);
          }
        }
      }
      return [...seen.values()];
    }

    // Hover preview payload for a [[link]] or [[note#^blockId]]
    getPreview(targetTitleOrId, opts = {}) {
      let note = this.notesById.get(safeStr(targetTitleOrId));
      if (!note) {
        const id = this.idByTitleNorm.get(normalizeText(targetTitleOrId));
        if (id) note = this.notesById.get(id);
      }
      if (!note) {
        return {
          exists: false,
          title: safeStr(targetTitleOrId),
          excerpt: "",
          blockId: safeStr(opts.blockId),
          latex: [],
        };
      }
      const blockId = safeStr(opts.blockId).trim();
      const heading = safeStr(opts.heading).trim();
      let excerpt = "";
      if (blockId) {
        const blocks = extractBlocks(note);
        const found = blocks.get(blockId);
        excerpt = found ? found.text : "";
      } else if (heading) {
        const body = safeStr(note.body || note.content || note.words);
        const lines = body.split(/\r?\n/);
        const hNorm = normalizeText(heading);
        const idx = lines.findIndex((l) => normalizeText(l.replace(/^#+\s*/, "")) === hNorm);
        if (idx !== -1) {
          excerpt = lines.slice(idx, idx + 5).join("\n");
        }
      }
      if (!excerpt) {
        const fields = extractNoteFields(note);
        excerpt = (fields.body || fields.handwriting || fields.pdf || fields.latex || "").slice(0, 260);
      }
      const latexMatches = [];
      const texRe = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g;
      let tm;
      while ((tm = texRe.exec(excerpt)) !== null) {
        latexMatches.push({ tex: (tm[1] || tm[2]).trim(), display: Boolean(tm[1]) });
      }
      return {
        exists: true,
        id: note.id,
        title: safeStr(note.title),
        folder: safeStr(note.folder),
        blockId,
        heading,
        excerpt,
        latex: latexMatches,
      };
    }

    // Rename a note and rewrite all [[OldTitle...]] references across all notes without breaking links.
    static renameNote(notes, noteId, newTitle) {
      const cleanNew = safeStr(newTitle).trim();
      if (!cleanNew) return { ok: false, reason: "empty", changes: [] };
      const list = safeArr(notes);
      const target = list.find((n) => n && n.id === noteId);
      if (!target) return { ok: false, reason: "missing", changes: [] };
      const oldTitle = safeStr(target.title).trim();
      if (oldTitle === cleanNew) return { ok: true, oldTitle, newTitle: cleanNew, changes: [] };

      const oldNorm = normalizeText(oldTitle);
      const changes = [];
      const re = /(!)?\[\[([^\]\n]+)\]\]/g;

      target.title = cleanNew;
      target.updated = Date.now();

      for (const n of list) {
        if (!n || typeof n !== "object") continue;
        const key = typeof n.body === "string" ? "body" : typeof n.content === "string" ? "content" : "words";
        const orig = safeStr(n[key]);
        if (!orig || !orig.includes("[[")) continue;
        let touched = false;
        const next = orig.replace(re, (full, bang, inner) => {
          const pipeIdx = inner.indexOf("|");
          const targetPart = pipeIdx !== -1 ? inner.slice(0, pipeIdx) : inner;
          const aliasPart = pipeIdx !== -1 ? inner.slice(pipeIdx) : "";
          const hashIdx = targetPart.indexOf("#");
          const baseName = (hashIdx !== -1 ? targetPart.slice(0, hashIdx) : targetPart).trim();
          const subPart = hashIdx !== -1 ? targetPart.slice(hashIdx) : "";
          if (normalizeText(baseName) !== oldNorm) return full;
          touched = true;
          return `${bang || ""}[[${cleanNew}${subPart}${aliasPart}]]`;
        });
        if (touched) {
          changes.push({ noteId: n.id, field: key, before: orig, after: next });
          n[key] = next;
          n.updated = Date.now();
        }
      }

      return {
        ok: true,
        oldTitle,
        newTitle: cleanNew,
        changes,
        undo() {
          target.title = oldTitle;
          target.updated = Date.now();
          for (const ch of changes) {
            const n = list.find((x) => x && x.id === ch.noteId);
            if (n) {
              n[ch.field] = ch.before;
              n.updated = Date.now();
            }
          }
        },
        redo() {
          target.title = cleanNew;
          target.updated = Date.now();
          for (const ch of changes) {
            const n = list.find((x) => x && x.id === ch.noteId);
            if (n) {
              n[ch.field] = ch.after;
              n.updated = Date.now();
            }
          }
        },
      };
    }

    // Export pure JSON graph topology
    toGraphData() {
      const nodeMap = new Map();
      const edgesMap = new Map();

      for (const [id, n] of this.notesById) {
        nodeMap.set(id, {
          id,
          title: safeStr(n.title) || id,
          folder: safeStr(n.folder),
          missing: false,
          degree: 0,
        });
      }

      for (const [srcId, links] of this.outgoing) {
        for (const lk of links) {
          const tgtId = lk.targetId || "missing:" + normalizeText(lk.target);
          if (!nodeMap.has(tgtId)) {
            nodeMap.set(tgtId, {
              id: tgtId,
              title: lk.target,
              folder: "",
              missing: true,
              degree: 0,
            });
          }
          const eKey = srcId + "->" + tgtId;
          let edge = edgesMap.get(eKey);
          if (!edge) {
            edge = { from: srcId, to: tgtId, count: 0, blockRef: false };
            edgesMap.set(eKey, edge);
          }
          edge.count++;
          if (lk.blockId) edge.blockRef = true;
        }
      }

      for (const e of edgesMap.values()) {
        const a = nodeMap.get(e.from);
        const b = nodeMap.get(e.to);
        if (a) a.degree++;
        if (b) b.degree++;
      }

      return {
        version: SCHEMA_VERSION,
        type: "alphabook.linkGraph",
        nodes: [...nodeMap.values()],
        edges: [...edgesMap.values()],
      };
    }
  }

  // Deterministic force-directed layout producing a JSON-serializable GraphModel
  const computeGraphLayout = (graphData, opts = {}) => {
    const data = safeObj(graphData);
    const width = Math.max(200, safeNum(opts.width, 640));
    const height = Math.max(160, safeNum(opts.height, 400));
    const iterations = Math.max(10, Math.min(200, safeNum(opts.iterations, 80)));

    const rawNodes = safeArr(data.nodes);
    const rawEdges = safeArr(data.edges);
    const nCount = rawNodes.length;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.34;

    const nodes = rawNodes.map((n, i) => {
      const angle = (2 * Math.PI * i) / Math.max(1, nCount);
      const deg = safeNum(n.degree, 0);
      return {
        id: safeStr(n.id),
        title: safeStr(n.title || n.id),
        folder: safeStr(n.folder),
        missing: Boolean(n.missing),
        degree: deg,
        r: Math.min(20, 7 + Math.sqrt(deg) * 3.2),
        x: typeof n.x === "number" && Number.isFinite(n.x) ? n.x : cx + Math.cos(angle) * radius,
        y: typeof n.y === "number" && Number.isFinite(n.y) ? n.y : cy + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
      };
    });

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edges = rawEdges
      .filter((e) => e && byId.has(e.from) && byId.has(e.to))
      .map((e) => ({
        from: safeStr(e.from),
        to: safeStr(e.to),
        count: Math.max(1, safeNum(e.count, 1)),
        blockRef: Boolean(e.blockRef),
      }));

    if (nCount > 1) {
      const area = width * height;
      const k = Math.sqrt(area / nCount) * 0.55;
      for (let iter = 0; iter < iterations; iter++) {
        const temp = 1 - iter / iterations;
        // Repulsion
        for (let i = 0; i < nCount; i++) {
          const a = nodes[i];
          for (let j = i + 1; j < nCount; j++) {
            const b = nodes[j];
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let dist = Math.hypot(dx, dy);
            if (dist < 0.01) {
              dx = 0.5;
              dy = 0.5;
              dist = 0.7;
            }
            const force = (k * k) / dist;
            const fx = (dx / dist) * force * 0.08;
            const fy = (dy / dist) * force * 0.08;
            a.vx += fx;
            a.vy += fy;
            b.vx -= fx;
            b.vy -= fy;
          }
        }
        // Attraction along edges
        for (const e of edges) {
          const a = byId.get(e.from);
          const b = byId.get(e.to);
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const force = (dist * dist) / (k * 2.2);
          const fx = (dx / dist) * force * 0.05;
          const fy = (dy / dist) * force * 0.05;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
        // Centering gravity + damping
        for (const n of nodes) {
          n.vx += (cx - n.x) * 0.018;
          n.vy += (cy - n.y) * 0.018;
          const step = Math.hypot(n.vx, n.vy);
          const maxStep = 14 * (0.2 + temp);
          if (step > maxStep) {
            n.vx = (n.vx / step) * maxStep;
            n.vy = (n.vy / step) * maxStep;
          }
          n.x = Math.max(32, Math.min(width - 32, n.x + n.vx));
          n.y = Math.max(28, Math.min(height - 28, n.y + n.vy));
          n.vx *= 0.65;
          n.vy *= 0.65;
        }
      }
    }

    return {
      version: SCHEMA_VERSION,
      type: "alphabook.graphModel",
      width,
      height,
      nodes: nodes.map(({ id, title, folder, missing, degree, r, x, y }) => ({
        id,
        title,
        folder,
        missing,
        degree,
        r: Number(r.toFixed(2)),
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
      })),
      edges,
    };
  };

  // Dual output 1: SVG string
  const renderGraphSVG = (graphModel, opts = {}) => {
    const model = safeObj(graphModel);
    const width = Math.max(100, safeNum(model.width, 640));
    const height = Math.max(100, safeNum(model.height, 400));
    const nodes = safeArr(model.nodes);
    const edges = safeArr(model.edges);
    const selectedId = safeStr(opts.selectedId);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="fnd-graph-svg">`,
      `<rect x="0" y="0" width="${width}" height="${height}" fill="var(--bg,#F7F9FB)"/>`,
      `<g class="fnd-graph-edges">`,
    ];

    for (const e of edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      const highlight = selectedId && (e.from === selectedId || e.to === selectedId);
      const stroke = highlight ? "var(--accent,#4C5E70)" : "var(--line,#D4DCE4)";
      const dash = e.blockRef ? ` stroke-dasharray="4 3"` : "";
      const sw = highlight ? 2 : Math.min(3, 1 + (e.count - 1) * 0.5);
      parts.push(
        `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`
      );
    }
    parts.push(`</g><g class="fnd-graph-nodes">`);

    for (const n of nodes) {
      const isSel = selectedId && n.id === selectedId;
      const fill = n.missing ? "var(--bg,#F7F9FB)" : isSel ? "var(--accent,#4C5E70)" : "var(--float,#FFFFFF)";
      const stroke = n.missing ? "var(--dim,#708090)" : "var(--accent,#4C5E70)";
      const dash = n.missing ? ` stroke-dasharray="3 2"` : "";
      const sw = isSel ? 2.5 : 1.5;
      const label = escapeXml(safeStr(n.title).slice(0, 24));
      parts.push(
        `<g data-node-id="${escapeXml(n.id)}">` +
          `<circle cx="${n.x}" cy="${n.y}" r="${n.r || 8}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>` +
          `<text x="${n.x}" y="${Number(n.y) + (n.r || 8) + 13}" text-anchor="middle" font-size="11" fill="var(--ink,#1E2832)" font-family="system-ui,sans-serif">${label}</text>` +
          `</g>`
      );
    }
    parts.push(`</g></svg>`);
    return parts.join("");
  };

  // Dual output 2: Canvas 2D draw(ctx, graphModel, opts)
  const drawGraph = (ctx, graphModel, opts = {}) => {
    if (!ctx || typeof ctx.beginPath !== "function") return false;
    const model = safeObj(graphModel);
    const width = Math.max(100, safeNum(model.width, 640));
    const height = Math.max(100, safeNum(model.height, 400));
    const nodes = safeArr(model.nodes);
    const edges = safeArr(model.edges);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const selectedId = safeStr(opts.selectedId);
    const hoveredId = safeStr(opts.hoveredId);
    const transform = safeObj(opts.transform);
    const tx = safeNum(transform.x, 0);
    const ty = safeNum(transform.y, 0);
    const scale = Math.max(0.25, Math.min(4, safeNum(transform.scale, 1)));

    const colors = {
      bg: opts.colors?.bg || "#F7F9FB",
      float: opts.colors?.float || "#FFFFFF",
      line: opts.colors?.line || "#D4DCE4",
      ink: opts.colors?.ink || "#1E2832",
      dim: opts.colors?.dim || "#64748B",
      accent: opts.colors?.accent || "#4C5E70",
    };

    ctx.save();
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);

    // Draw edges
    for (const e of edges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) continue;
      const active =
        (selectedId && (e.from === selectedId || e.to === selectedId)) ||
        (hoveredId && (e.from === hoveredId || e.to === hoveredId));
      ctx.beginPath();
      ctx.strokeStyle = active ? colors.accent : colors.line;
      ctx.lineWidth = active ? 2 : Math.min(3, 1 + (e.count - 1) * 0.5);
      if (typeof ctx.setLineDash === "function") {
        ctx.setLineDash(e.blockRef ? [4, 3] : []);
      }
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);

    // Draw nodes
    ctx.font = "11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const n of nodes) {
      const isSel = selectedId && n.id === selectedId;
      const isHov = hoveredId && n.id === hoveredId;
      const r = n.r || 8;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = n.missing ? colors.bg : isSel ? colors.accent : colors.float;
      ctx.fill();
      ctx.lineWidth = isSel || isHov ? 2.5 : 1.5;
      ctx.strokeStyle = n.missing ? colors.dim : colors.accent;
      if (typeof ctx.setLineDash === "function") {
        ctx.setLineDash(n.missing ? [3, 2] : []);
      }
      ctx.stroke();
      if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);

      ctx.fillStyle = isSel || isHov ? colors.accent : colors.ink;
      ctx.fillText(safeStr(n.title).slice(0, 24), n.x, n.y + r + 4);
    }

    ctx.restore();
    return true;
  };

  const hitTestGraph = (graphModel, px, py, transform = {}) => {
    const model = safeObj(graphModel);
    const tx = safeNum(transform.x, 0);
    const ty = safeNum(transform.y, 0);
    const scale = Math.max(0.25, Math.min(4, safeNum(transform.scale, 1)));
    const gx = (px - tx) / scale;
    const gy = (py - ty) / scale;
    const nodes = safeArr(model.nodes);
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = (n.r || 8) + 6;
      if (Math.hypot(gx - n.x, gy - n.y) <= r) return n;
    }
    return null;
  };

  // =========================================================================
  // 4. Command Palette (Ctrl+K, Actions + Notes + Settings, MRU first)
  // =========================================================================

  const fuzzySubseqScore = (queryNorm, textNorm) => {
    if (!queryNorm) return 1;
    if (!textNorm) return 0;
    const exact = textNorm.indexOf(queryNorm);
    if (exact !== -1) {
      return (exact === 0 ? 10 : 7) + queryNorm.length / Math.max(1, textNorm.length);
    }
    let qi = 0;
    let streak = 0;
    let score = 0;
    for (let ti = 0; ti < textNorm.length && qi < queryNorm.length; ti++) {
      if (textNorm[ti] === queryNorm[qi]) {
        qi++;
        streak++;
        score += 1 + streak * 0.5;
      } else {
        streak = 0;
      }
    }
    return qi === queryNorm.length ? score / queryNorm.length : 0;
  };

  class CommandRegistry {
    constructor() {
      this.items = new Map(); // id -> command/setting descriptor
      this.mru = new Map(); // id -> { lastUsed, count }
    }

    register(item) {
      if (!item || typeof item !== "object" || !item.id) return false;
      const id = safeStr(item.id).trim();
      this.items.set(id, {
        id,
        type: item.type === "setting" ? "setting" : "action",
        title: safeStr(item.title || id),
        titleEn: safeStr(item.titleEn || item.title || id),
        keywords: safeArr(item.keywords).map(safeStr),
        icon: safeStr(item.icon || ""),
        run: typeof item.run === "function" ? item.run : () => {},
        value: typeof item.value === "function" ? item.value : null,
      });
      return true;
    }

    unregister(id) {
      return this.items.delete(safeStr(id));
    }

    recordUse(id) {
      const k = safeStr(id);
      if (!k) return;
      const prev = this.mru.get(k) || { lastUsed: 0, count: 0 };
      const now = Math.max(Date.now(), prev.lastUsed + 1);
      this.mru.set(k, { lastUsed: now, count: prev.count + 1 });
    }

    execute(id, context) {
      const item = this.items.get(safeStr(id));
      if (!item) return false;
      this.recordUse(item.id);
      return item.run(context);
    }

    query(rawQuery, opts = {}) {
      const qNorm = normalizeText(safeStr(rawQuery).trim());
      const typeFilter = opts.type || null; // "action" | "note" | "setting" | null
      const notes = safeArr(opts.notes);
      const keymap = opts.keymap || null;
      const limit = Math.max(1, safeNum(opts.limit, 40));
      const candidates = [];

      // Actions & Settings
      for (const item of this.items.values()) {
        if (typeFilter && item.type !== typeFilter) continue;
        const hay = normalizeText([item.title, item.titleEn, ...item.keywords, item.id].join(" "));
        const matchScore = qNorm ? fuzzySubseqScore(qNorm, hay) : 1;
        if (qNorm && matchScore <= 0) continue;
        const m = this.mru.get(item.id);
        const shortcut = keymap && typeof keymap.getCombo === "function" ? keymap.getCombo(item.id) : "";
        candidates.push({
          id: item.id,
          type: item.type,
          title: item.title,
          titleEn: item.titleEn,
          icon: item.icon,
          shortcut,
          valueText: item.value ? safeStr(item.value()) : "",
          lastUsed: m ? m.lastUsed : 0,
          useCount: m ? m.count : 0,
          matchScore,
        });
      }

      // Notes
      if (!typeFilter || typeFilter === "note") {
        for (const n of notes) {
          if (!n || typeof n !== "object" || n.trash) continue;
          const id = safeStr(n.id);
          const title = safeStr(n.title) || id;
          const folder = safeStr(n.folder);
          const hay = normalizeText(title + " " + folder);
          const matchScore = qNorm ? fuzzySubseqScore(qNorm, hay) : 1;
          if (qNorm && matchScore <= 0) continue;
          const m = this.mru.get("note:" + id);
          candidates.push({
            id: "note:" + id,
            noteId: id,
            type: "note",
            title,
            titleEn: title,
            subtitle: folder,
            icon: "note",
            shortcut: "",
            lastUsed: m ? m.lastUsed : 0,
            useCount: m ? m.count : 0,
            matchScore,
          });
        }
      }

      candidates.sort((a, b) => {
        if (!qNorm) {
          if (b.lastUsed !== a.lastUsed) return b.lastUsed - a.lastUsed;
          if (b.useCount !== a.useCount) return b.useCount - a.useCount;
          return a.title.localeCompare(b.title);
        }
        // When searching, combine match quality with MRU boost
        const aScore = a.matchScore + (a.lastUsed ? 1.5 : 0);
        const bScore = b.matchScore + (b.lastUsed ? 1.5 : 0);
        if (Math.abs(bScore - aScore) > 0.05) return bScore - aScore;
        return b.lastUsed - a.lastUsed;
      });

      return candidates.slice(0, limit);
    }

    toJSON() {
      const mru = {};
      for (const [k, v] of this.mru) mru[k] = v;
      return {
        version: SCHEMA_VERSION,
        type: "alphabook.commandHistory",
        mru,
      };
    }

    fromJSON(raw) {
      let data = raw;
      if (typeof raw === "string") {
        try {
          data = JSON.parse(raw);
        } catch {
          return this;
        }
      }
      const mru = safeObj(data && data.mru);
      this.mru.clear();
      for (const [k, v] of Object.entries(mru)) {
        if (v && typeof v === "object") {
          this.mru.set(k, {
            lastUsed: safeNum(v.lastUsed, 0),
            count: Math.max(0, safeNum(v.count, 0)),
          });
        }
      }
      return this;
    }
  }

  // =========================================================================
  // 5. Shortcut / Keymap Settings (Customizable, Conflict Detection, Presets)
  // =========================================================================

  const KEYMAP_PRESETS = {
    vscode: {
      "finder.search": "Ctrl+Shift+F",
      "finder.palette": "Ctrl+K",
      "finder.quickOpen": "Ctrl+P",
      "finder.graph": "Ctrl+Shift+G",
      "finder.backlinks": "Ctrl+Shift+B",
      "finder.shortcuts": "Ctrl+Alt+K",
      "finder.organize": "Ctrl+Shift+O",
      "finder.similar": "Ctrl+Shift+S",
      "note.new": "Ctrl+N",
      "note.rename": "F2",
      "edit.undo": "Ctrl+Z",
      "edit.redo": "Ctrl+Shift+Z",
      "view.theme": "Ctrl+Shift+T",
    },
    onenote: {
      "finder.search": "Ctrl+E",
      "finder.palette": "Ctrl+K",
      "finder.quickOpen": "Ctrl+G",
      "finder.graph": "Alt+Shift+G",
      "finder.backlinks": "Alt+Shift+B",
      "finder.shortcuts": "Alt+Shift+K",
      "finder.organize": "Ctrl+Shift+M",
      "finder.similar": "Alt+Shift+S",
      "note.new": "Ctrl+N",
      "note.rename": "Ctrl+Shift+T",
      "edit.undo": "Ctrl+Z",
      "edit.redo": "Ctrl+Y",
      "view.theme": "Alt+Shift+T",
    },
  };

  const normalizeCombo = (raw) => {
    const s = safeStr(raw).trim();
    if (!s) return "";
    const parts = s
      .split("+")
      .map((p) => p.trim())
      .filter(Boolean);
    let ctrl = false;
    let alt = false;
    let shift = false;
    let meta = false;
    let key = "";

    for (const p of parts) {
      const low = p.toLowerCase();
      if (low === "ctrl" || low === "control") ctrl = true;
      else if (low === "alt" || low === "option") alt = true;
      else if (low === "shift") shift = true;
      else if (low === "meta" || low === "cmd" || low === "command" || low === "win") meta = true;
      else {
        if (low === "esc" || low === "escape") key = "Escape";
        else if (low === "del" || low === "delete") key = "Delete";
        else if (low === "space" || low === " ") key = "Space";
        else if (low === "enter" || low === "return") key = "Enter";
        else if (/^f\d{1,2}$/i.test(p)) key = p.toUpperCase();
        else if (p.length === 1) key = p.toUpperCase();
        else key = p[0].toUpperCase() + p.slice(1);
      }
    }
    if (!key) return "";
    const out = [];
    if (ctrl) out.push("Ctrl");
    if (alt) out.push("Alt");
    if (shift) out.push("Shift");
    if (meta) out.push("Meta");
    out.push(key);
    return out.join("+");
  };

  const eventToCombo = (e) => {
    if (!e || typeof e.key !== "string") return "";
    const k = e.key;
    if (k === "Control" || k === "Shift" || k === "Alt" || k === "Meta") return "";
    const parts = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    if (e.metaKey) parts.push("Meta");
    parts.push(k === " " ? "Space" : k);
    return normalizeCombo(parts.join("+"));
  };

  class Keymap {
    constructor(preset = "vscode") {
      this.preset = KEYMAP_PRESETS[preset] ? preset : "vscode";
      this.bindings = new Map();
      this.applyPreset(this.preset);
    }

    applyPreset(name) {
      const p = KEYMAP_PRESETS[name];
      if (!p) return false;
      this.preset = name;
      this.bindings.clear();
      for (const [cmd, combo] of Object.entries(p)) {
        this.bindings.set(cmd, normalizeCombo(combo));
      }
      return true;
    }

    getCombo(commandId) {
      return this.bindings.get(safeStr(commandId)) || "";
    }

    setCombo(commandId, rawCombo) {
      const id = safeStr(commandId).trim();
      if (!id) return false;
      const norm = normalizeCombo(rawCombo);
      if (!norm) {
        this.bindings.delete(id);
      } else {
        this.bindings.set(id, norm);
      }
      return true;
    }

    findConflicts() {
      const byCombo = new Map();
      for (const [cmd, combo] of this.bindings) {
        if (!combo) continue;
        let list = byCombo.get(combo);
        if (!list) {
          list = [];
          byCombo.set(combo, list);
        }
        list.push(cmd);
      }
      const conflicts = [];
      for (const [combo, commands] of byCombo) {
        if (commands.length > 1) {
          conflicts.push({ combo, commands });
        }
      }
      return conflicts;
    }

    matchEvent(e) {
      const combo = eventToCombo(e);
      if (!combo) return [];
      const matched = [];
      for (const [cmd, bound] of this.bindings) {
        if (bound === combo) matched.push(cmd);
      }
      return matched;
    }

    exportJSON() {
      const bindings = {};
      for (const [k, v] of this.bindings) bindings[k] = v;
      return JSON.stringify(
        {
          version: SCHEMA_VERSION,
          type: "alphabook.keymap",
          preset: this.preset,
          bindings,
        },
        null,
        2
      );
    }

    importJSON(raw) {
      let data = raw;
      if (typeof raw === "string") {
        try {
          data = JSON.parse(raw);
        } catch {
          return { ok: false, reason: "invalid-json" };
        }
      }
      if (!data || typeof data !== "object") return { ok: false, reason: "invalid-object" };
      if (typeof data.preset === "string" && KEYMAP_PRESETS[data.preset]) {
        this.preset = data.preset;
      }
      const src = safeObj(data.bindings);
      if (Object.keys(src).length === 0 && !KEYMAP_PRESETS[data.preset]) {
        return { ok: false, reason: "empty-bindings" };
      }
      const next = new Map();
      // Start from preset defaults if present so partial imports never break
      if (KEYMAP_PRESETS[this.preset]) {
        for (const [k, v] of Object.entries(KEYMAP_PRESETS[this.preset])) {
          next.set(k, normalizeCombo(v));
        }
      }
      for (const [k, v] of Object.entries(src)) {
        if (typeof k !== "string" || !k.trim()) continue;
        const norm = normalizeCombo(v);
        if (norm) next.set(k.trim(), norm);
        else next.delete(k.trim());
      }
      this.bindings = next;
      return { ok: true, conflicts: this.findConflicts() };
    }
  }

  // =========================================================================
  // 6. Auto-Tagging, Folder Filing & Similar Notes (Model-free + embed() hook)
  // =========================================================================

  const buildTfidfModel = (notes) => {
    const kept = safeArr(notes).filter((n) => n && typeof n === "object" && !n.trash);
    const docs = [];
    const df = new Map();

    for (const n of kept) {
      const f = extractNoteFields(n);
      const combined = `${f.title}\n${f.title}\n${f.title}\n${f.body}\n${f.handwriting}\n${f.pdf}\n${f.latex}\n${f.transcript}`;
      const bag = tokenizeForTfidf(combined);
      docs.push({ note: n, fields: f, bag });
      for (const tok of bag.keys()) {
        df.set(tok, (df.get(tok) || 0) + 1);
      }
    }

    const N = Math.max(1, docs.length);
    const idf = (tok) => Math.log(1 + N / (df.get(tok) || 1));

    const vectors = docs.map((d) => {
      const vec = new Map();
      let sq = 0;
      for (const [tok, tf] of d.bag) {
        const w = (1 + Math.log(tf)) * idf(tok);
        vec.set(tok, w);
        sq += w * w;
      }
      return { ...d, vec, norm: Math.sqrt(sq) || 1 };
    });

    const cosine = (a, b) => {
      let dot = 0;
      const [small, big] = a.vec.size <= b.vec.size ? [a.vec, b.vec] : [b.vec, a.vec];
      for (const [tok, wa] of small) {
        const wb = big.get(tok);
        if (wb) dot += wa * wb;
      }
      return dot / (a.norm * b.norm);
    };

    const sharedTerms = (a, b, topK = 4) => {
      const hits = [];
      for (const [tok, wa] of a.vec) {
        const wb = b.vec.get(tok);
        if (wb) hits.push({ tok, w: wa * wb });
      }
      hits.sort((x, y) => y.w - x.w);
      return hits.slice(0, topK).map((h) => h.tok);
    };

    return { vectors, df, idf, cosine, sharedTerms };
  };

  // Suggest folder based purely on user's existing folders' contents (no model).
  const suggestFolder = (note, allNotes, folders = []) => {
    if (!note || typeof note !== "object") return null;
    const list = safeArr(allNotes);
    const hasTarget = list.some((n) => n && n.id === note.id);
    const corpus = hasTarget ? list : [...list, note];
    const model = buildTfidfModel(corpus);
    const targetDoc = model.vectors.find((v) => v.note.id === note.id);
    if (!targetDoc) return null;

    // Group existing filed notes by folder
    const folderGroups = new Map(); // folderName -> { folderId, docs: [] }
    for (const d of model.vectors) {
      if (d.note.id === note.id) continue;
      const fname = d.fields.folder;
      if (!fname) continue;
      let g = folderGroups.get(fname);
      if (!g) {
        g = { folder: fname, folderId: d.fields.folderId, docs: [] };
        folderGroups.set(fname, g);
      }
      g.docs.push(d);
    }

    // Also allow matching empty folder names if explicitly mentioned in title/body
    for (const fl of safeArr(folders)) {
      if (fl && typeof fl.name === "string" && fl.name.trim() && !folderGroups.has(fl.name.trim())) {
        folderGroups.set(fl.name.trim(), { folder: fl.name.trim(), folderId: fl.id || null, docs: [] });
      }
    }

    const titleAndBodyNorm = normalizeText(targetDoc.fields.title + " " + targetDoc.fields.body);
    const scored = [];

    for (const [fname, g] of folderGroups) {
      const named = titleAndBodyNorm.includes(normalizeText(fname));
      let simScore = 0;
      let topTerms = [];
      if (g.docs.length > 0) {
        const sims = g.docs
          .map((d) => ({ s: model.cosine(targetDoc, d), doc: d }))
          .sort((a, b) => b.s - a.s);
        const top3 = sims.slice(0, 3);
        const avg = top3.reduce((acc, x) => acc + x.s, 0) / top3.length;
        simScore = top3[0].s * 0.6 + avg * 0.4;
        topTerms = model.sharedTerms(targetDoc, top3[0].doc, 3);
      }
      const score = simScore + (named ? 0.35 : 0);
      if (score >= 0.1) {
        scored.push({
          folder: fname,
          folderId: g.folderId,
          score: Number(Math.min(1, score).toFixed(3)),
          matchedTerms: topTerms,
          named,
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    if (!scored.length) return null;
    return {
      best: scored[0],
      alternatives: scored.slice(1, 3),
    };
  };

  // Suggest tags based on existing tagged notes + distinctive note keywords (no model).
  const suggestTags = (note, allNotes, opts = {}) => {
    if (!note || typeof note !== "object") return [];
    const limit = Math.max(1, safeNum(opts.limit, 5));
    const list = safeArr(allNotes);
    const hasTarget = list.some((n) => n && n.id === note.id);
    const corpus = hasTarget ? list : [...list, note];
    const model = buildTfidfModel(corpus);
    const targetDoc = model.vectors.find((v) => v.note.id === note.id);
    if (!targetDoc) return [];

    const existingTags = new Set(targetDoc.fields.tags.map(normalizeText));
    const tagScores = new Map(); // tag -> { tag, score, source }

    // 1. Transfer existing user tags from similar notes
    for (const d of model.vectors) {
      if (d.note.id === note.id || !d.fields.tags.length) continue;
      const sim = model.cosine(targetDoc, d);
      if (sim < 0.08) continue;
      for (const tg of d.fields.tags) {
        const tn = normalizeText(tg);
        if (existingTags.has(tn)) continue;
        const prev = tagScores.get(tn) || { tag: tg, score: 0, source: "existing" };
        prev.score += sim;
        tagScores.set(tn, prev);
      }
    }
    for (const entry of tagScores.values()) {
      entry.score = Math.min(1, entry.score * 1.4 + 0.35);
    }

    // 2. Distinctive keywords from this note's TF-IDF vector
    const kw = [...targetDoc.vec.entries()]
      .filter(([tok]) => tok.length >= 2 && !tok.startsWith("\\") && !existingTags.has(tok))
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit * 2);

    const maxW = kw.length ? kw[0][1] : 1;
    for (const [tok, w] of kw) {
      if (!tagScores.has(tok)) {
        tagScores.set(tok, {
          tag: tok,
          score: Number(((w / maxW) * 0.45).toFixed(3)),
          source: "keyword",
        });
      }
    }

    return [...tagScores.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => ({
        tag: x.tag,
        score: Number(Math.min(1, x.score).toFixed(3)),
        source: x.source,
      }));
  };

  // Similar notes recommender: model-free TF-IDF + link/tag overlap, with pluggable `embed(text)`.
  class Recommender {
    constructor(opts = {}) {
      this.embedFn = typeof opts.embed === "function" ? opts.embed : null;
      this.embedCache = new Map(); // noteId -> { hash, vec, norm }
    }

    setEmbedder(fn) {
      this.embedFn = typeof fn === "function" ? fn : null;
      this.embedCache.clear();
    }

    _noteTextForEmbed(note) {
      const f = extractNoteFields(note);
      return [f.title, f.body, f.handwriting, f.pdf, f.latex, f.transcript].filter(Boolean).join("\n");
    }

    _hashText(s) {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }

    _normalizeVec(raw) {
      if (!raw || (typeof raw.length !== "number") || raw.length === 0) return null;
      let sq = 0;
      const arr = new Float64Array(raw.length);
      for (let i = 0; i < raw.length; i++) {
        const v = Number(raw[i]);
        if (!Number.isFinite(v)) return null;
        arr[i] = v;
        sq += v * v;
      }
      const norm = Math.sqrt(sq);
      if (norm === 0) return null;
      return { vec: arr, norm };
    }

    _cosineDense(a, b) {
      if (!a || !b || a.vec.length !== b.vec.length) return null;
      let dot = 0;
      for (let i = 0; i < a.vec.length; i++) dot += a.vec[i] * b.vec[i];
      return dot / (a.norm * b.norm);
    }

    // Synchronous model-free recommendation (or sync embedder if provided)
    recommend(noteId, allNotes, opts = {}) {
      const limit = Math.max(1, safeNum(opts.limit, 5));
      const model = buildTfidfModel(allNotes);
      const target = model.vectors.find((v) => v.note.id === noteId);
      if (!target) return [];

      const graph = opts.graph || new LinkGraph(allNotes);
      const targetLinks = new Set(graph.getOutgoing(noteId).map((l) => l.targetId || l.target));
      const targetTags = new Set(target.fields.tags.map(normalizeText));

      const out = [];
      for (const d of model.vectors) {
        if (d.note.id === noteId) continue;
        const tfidfSim = model.cosine(target, d);
        const dLinks = new Set(graph.getOutgoing(d.note.id).map((l) => l.targetId || l.target));
        let sharedLinks = 0;
        for (const x of targetLinks) if (dLinks.has(x)) sharedLinks++;
        let sharedTags = 0;
        for (const tg of d.fields.tags) if (targetTags.has(normalizeText(tg))) sharedTags++;

        const linkBoost = sharedLinks > 0 ? Math.min(0.25, sharedLinks * 0.12) : 0;
        const tagBoost = sharedTags > 0 ? Math.min(0.18, sharedTags * 0.09) : 0;
        const score = tfidfSim + linkBoost + tagBoost;
        if (score > 0.03) {
          out.push({
            id: d.note.id,
            title: d.fields.title || d.note.id,
            folder: d.fields.folder,
            score: Number(Math.min(1, score).toFixed(3)),
            sharedTerms: model.sharedTerms(target, d, 3),
            sharedLinks,
            method: "tfidf",
          });
        }
      }

      out.sort((a, b) => b.score - a.score);
      return out.slice(0, limit);
    }

    // Async recommendation supporting async `embed(text)` with safe TF-IDF fallback
    async recommendAsync(noteId, allNotes, opts = {}) {
      const embedFn = typeof opts.embed === "function" ? opts.embed : this.embedFn;
      const limit = Math.max(1, safeNum(opts.limit, 5));
      if (!embedFn) return this.recommend(noteId, allNotes, opts);

      const kept = safeArr(allNotes).filter((n) => n && typeof n === "object" && !n.trash);
      const targetNote = kept.find((n) => n.id === noteId);
      if (!targetNote) return [];

      const getVec = async (note) => {
        const text = this._noteTextForEmbed(note);
        const hash = this._hashText(text);
        const cached = this.embedCache.get(note.id);
        if (cached && cached.hash === hash) return cached;
        try {
          const raw = await embedFn(text);
          const normVec = this._normalizeVec(raw);
          if (!normVec) return null;
          const entry = { hash, ...normVec };
          this.embedCache.set(note.id, entry);
          return entry;
        } catch {
          return null;
        }
      };

      const targetVec = await getVec(targetNote);
      if (!targetVec) return this.recommend(noteId, allNotes, opts);

      const tfidfBase = new Map(
        this.recommend(noteId, kept, { ...opts, limit: kept.length }).map((r) => [r.id, r])
      );

      const out = [];
      for (const n of kept) {
        if (n.id === noteId) continue;
        const v = await getVec(n);
        const embSim = this._cosineDense(targetVec, v);
        const base = tfidfBase.get(n.id);
        if (embSim == null) {
          if (base) out.push(base);
          continue;
        }
        const combined = base ? embSim * 0.7 + base.score * 0.3 : embSim;
        if (combined > 0.05) {
          out.push({
            id: n.id,
            title: safeStr(n.title) || n.id,
            folder: safeStr(n.folder),
            score: Number(Math.max(0, Math.min(1, combined)).toFixed(3)),
            sharedTerms: base ? base.sharedTerms : [],
            sharedLinks: base ? base.sharedLinks : 0,
            method: base ? "hybrid" : "embedding",
          });
        }
      }
      out.sort((a, b) => b.score - a.score);
      return out.slice(0, limit);
    }
  }

  // =========================================================================
  // 7. UI Layer (Decoupled from Core; uses injected host primitives)
  // =========================================================================

  const createDefaultDeps = (deps = {}) => {
    const T =
      typeof deps.T === "function"
        ? deps.T
        : (zh, en) => (deps.lang === "en" ? en : zh);
    const h =
      typeof deps.h === "function"
        ? deps.h
        : (tag, attrs, ...children) => {
            const el = document.createElement(tag);
            if (attrs && typeof attrs === "object") {
              for (const [k, v] of Object.entries(attrs)) {
                if (v == null || v === false) continue;
                if (k === "class") el.className = String(v);
                else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
                else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
                else if (k === "value" && "value" in el) el.value = String(v);
                else el.setAttribute(k, v === true ? "" : String(v));
              }
            }
            for (const ch of children.flat(Infinity)) {
              if (ch == null || ch === false) continue;
              el.appendChild(typeof ch === "string" || typeof ch === "number" ? document.createTextNode(String(ch)) : ch);
            }
            return el;
          };
    const icon = typeof deps.icon === "function" ? deps.icon : (name) => h("span", { class: "fnd-ic", "data-ic": name });
    const btn =
      typeof deps.btn === "function"
        ? deps.btn
        : (ic, label, fn, opts = {}) => {
            const b = h("button", { type: "button", class: opts.class || "fnd-btn", id: opts.id, title: label, "aria-label": label }, icon(ic));
            if (typeof fn === "function") b.addEventListener("click", fn);
            return b;
          };
    const menu = typeof deps.menu === "function" ? deps.menu : () => {};
    const row =
      typeof deps.row === "function"
        ? deps.row
        : (ic, text, fn) => {
            const r = h("button", { type: "button", class: "fnd-row" }, icon(ic), h("span", null, text));
            if (typeof fn === "function") r.addEventListener("click", fn);
            return r;
          };
    const shut = typeof deps.shut === "function" ? deps.shut : () => {};
    const say = typeof deps.say === "function" ? deps.say : () => {};
    const formula = deps.formula && typeof deps.formula.svg === "function" ? deps.formula : { svg: (tex) => `<span class="fnd-tex">${escapeXml(tex)}</span>` };
    return { T, h, icon, btn, menu, row, shut, say, formula };
  };

  const createUI = (hostEl, opts = {}) => {
    const ui = createDefaultDeps(opts);
    const { T, h, icon, btn, shut, say, formula } = ui;

    const state = {
      notes: safeArr(opts.notes),
      folders: safeArr(opts.folders),
      activeNoteId: safeStr(opts.activeNoteId || (opts.notes && opts.notes[0] && opts.notes[0].id)),
      index: opts.index || new SearchIndex().build(opts.notes),
      graph: opts.graph || new LinkGraph(opts.notes),
      commands: opts.commands || new CommandRegistry(),
      keymap: opts.keymap || new Keymap(opts.preset || "vscode"),
      recommender: opts.recommender || new Recommender({ embed: opts.embed }),
      undoStack: opts.undoStack || new UndoStack(100),
      activeModal: null, // "search" | "palette" | "shortcuts" | null
      activeTab: "links", // "links" | "graph" | "organize"
      searchFieldFilter: null,
      graphTransform: { x: 0, y: 0, scale: 1 },
      graphModel: null,
      selectedNodeId: null,
      hoveredNodeId: null,
      recordingCmdId: null,
    };

    const callbacks = {
      onOpenNote: typeof opts.onOpenNote === "function" ? opts.onOpenNote : () => {},
      onCreateNote: typeof opts.onCreateNote === "function" ? opts.onCreateNote : null,
      onChange: typeof opts.onChange === "function" ? opts.onChange : () => {},
      onToggleTheme: typeof opts.onToggleTheme === "function" ? opts.onToggleTheme : () => {},
    };

    const root = h("div", { class: "fnd-root" });
    const overlay = h("div", { class: "fnd-overlay", hidden: true });
    const popover = h("div", { class: "fnd-popover", hidden: true });
    const panel = h("div", { class: "fnd-panel" });

    root.appendChild(panel);
    root.appendChild(overlay);
    root.appendChild(popover);
    if (hostEl) hostEl.appendChild(root);

    const refreshData = () => {
      state.graph.rebuild(state.notes);
      state.graphModel = computeGraphLayout(state.graph.toGraphData(), { width: 520, height: 320 });
      renderPanel();
      callbacks.onChange();
    };

    const openNote = (noteId, jumpInfo) => {
      state.activeNoteId = noteId;
      state.selectedNodeId = noteId;
      state.commands.recordUse("note:" + noteId);
      closeModal();
      callbacks.onOpenNote(noteId, jumpInfo);
      renderPanel();
    };

    const createMissingNote = (title) => {
      const clean = safeStr(title).trim();
      if (!clean) return;
      if (callbacks.onCreateNote) {
        const created = callbacks.onCreateNote(clean);
        if (created && created.id) {
          state.index.upsert(created);
          refreshData();
          openNote(created.id);
        }
        return;
      }
      const newNote = {
        id: "note_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
        title: clean,
        body: "",
        folder: "",
        tags: [],
        updated: Date.now(),
      };
      state.undoStack.execute({
        label: T("建立筆記", "Create note"),
        redo() {
          state.notes.push(newNote);
          state.index.upsert(newNote);
        },
        undo() {
          const idx = state.notes.findIndex((n) => n.id === newNote.id);
          if (idx !== -1) state.notes.splice(idx, 1);
          state.index.remove(newNote.id);
        },
      });
      say(T(`已建立「${clean}」`, `Created "${clean}"`));
      refreshData();
      openNote(newNote.id);
    };

    const renameNoteWithUndo = (noteId, newTitle) => {
      const res = LinkGraph.renameNote(state.notes, noteId, newTitle);
      if (!res.ok) return false;
      state.undoStack.push({
        label: T("重新命名筆記", "Rename note"),
        undo() {
          res.undo();
          state.index.build(state.notes);
          refreshData();
        },
        redo() {
          res.redo();
          state.index.build(state.notes);
          refreshData();
        },
      });
      state.index.build(state.notes);
      say(T(`已更名為「${res.newTitle}」，更新 ${res.changes.length} 處連結`, `Renamed to "${res.newTitle}", updated ${res.changes.length} links`));
      refreshData();
      return true;
    };

    const showHoverPopover = (anchorEl, targetTitle, blockId, heading) => {
      const prev = state.graph.getPreview(targetTitle, { blockId, heading });
      popover.textContent = "";
      popover.appendChild(
        h("div", { class: "fnd-pop-title" }, prev.title, prev.blockId ? h("span", { class: "fnd-badge" }, "^" + prev.blockId) : null)
      );
      if (!prev.exists) {
        popover.appendChild(h("div", { class: "fnd-pop-empty" }, T("尚無此筆記，點擊即可建立", "Note does not exist. Click to create.")));
      } else {
        popover.appendChild(h("div", { class: "fnd-pop-body" }, prev.excerpt || T("（空白筆記）", "(Empty note)")));
        if (prev.latex.length) {
          const mathBox = h("div", { class: "fnd-pop-math" });
          for (const f of prev.latex.slice(0, 2)) {
            const wrap = h("div", { class: "fnd-math-item" });
            wrap.innerHTML = formula.svg(f.tex, f.display);
            mathBox.appendChild(wrap);
          }
          popover.appendChild(mathBox);
        }
      }
      popover.hidden = false;
      if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
        const rect = anchorEl.getBoundingClientRect();
        const rootRect = root.getBoundingClientRect();
        popover.style.left = Math.max(8, Math.min(rootRect.width - 288, rect.left - rootRect.left)) + "px";
        popover.style.top = Math.max(8, rect.bottom - rootRect.top + 6) + "px";
      }
    };

    const hideHoverPopover = () => {
      popover.hidden = true;
    };

    const closeModal = () => {
      state.activeModal = null;
      state.recordingCmdId = null;
      overlay.hidden = true;
      overlay.textContent = "";
      shut();
    };

    // --- Modal 1: Global Search (Ctrl+Shift+F) ---
    const openSearchModal = () => {
      state.activeModal = "search";
      overlay.hidden = false;
      overlay.textContent = "";

      let selectedIdx = 0;
      let currentResults = [];
      const fieldOpts = [
        { key: null, label: T("全部", "All") },
        { key: "title", label: T("標題", "Title") },
        { key: "body", label: T("內容", "Body") },
        { key: "handwriting", label: T("手寫", "Ink") },
        { key: "pdf", label: "PDF" },
        { key: "latex", label: "LaTeX" },
        { key: "transcript", label: T("逐字稿", "Transcript") },
      ];

      const input = h("input", {
        type: "search",
        class: "fnd-input",
        placeholder: T("搜尋所有筆記、手寫、PDF、LaTeX、逐字稿…", "Search notes, ink, PDF, LaTeX, transcript..."),
        "aria-label": T("全域搜尋", "Global search"),
      });
      const statsEl = h("span", { class: "fnd-meta" });
      const filterBar = h("div", { class: "fnd-filters", role: "tablist" });
      const listEl = h("div", { class: "fnd-list", role: "listbox" });

      const renderSnippetNode = (item) => {
        const box = h("div", { class: "fnd-snippet" });
        if (item.highlight) {
          const [s, e] = item.highlight;
          box.appendChild(document.createTextNode(item.snippet.slice(0, s)));
          box.appendChild(h("mark", { class: "fnd-mark" }, item.snippet.slice(s, e)));
          box.appendChild(document.createTextNode(item.snippet.slice(e)));
        } else {
          box.textContent = item.snippet;
        }
        return box;
      };

      const fieldLabel = (f) => {
        const found = fieldOpts.find((x) => x.key === f);
        return found ? found.label : f;
      };

      const renderList = () => {
        const res = state.index.search(input.value, {
          fields: state.searchFieldFilter ? [state.searchFieldFilter] : null,
          limit: 30,
        });
        currentResults = res.results;
        if (selectedIdx >= currentResults.length) selectedIdx = Math.max(0, currentResults.length - 1);
        statsEl.textContent = T(
          `${res.total} 筆 · ${res.elapsedMs.toFixed(1)} ms`,
          `${res.total} results · ${res.elapsedMs.toFixed(1)} ms`
        );
        listEl.textContent = "";
        if (!currentResults.length) {
          listEl.appendChild(h("div", { class: "fnd-empty" }, T("找不到符合的筆記", "No matching notes")));
          return;
        }
        currentResults.forEach((item, idx) => {
          const thumbWrap = h("div", { class: "fnd-thumb" });
          if (item.thumb && item.thumb.startsWith("<svg")) thumbWrap.innerHTML = item.thumb;
          else if (item.thumb) thumbWrap.appendChild(h("img", { src: item.thumb, alt: "" }));

          const rowEl = h(
            "div",
            {
              class: "fnd-result" + (idx === selectedIdx ? " is-active" : ""),
              role: "option",
              "aria-selected": idx === selectedIdx ? "true" : "false",
              tabindex: "-1",
            },
            thumbWrap,
            h(
              "div",
              { class: "fnd-result-main" },
              h(
                "div",
                { class: "fnd-result-head" },
                h("span", { class: "fnd-result-title" }, item.title || item.id),
                item.folder ? h("span", { class: "fnd-badge" }, item.folder) : null,
                h("span", { class: "fnd-badge" }, fieldLabel(item.field))
              ),
              renderSnippetNode(item)
            )
          );
          rowEl.addEventListener("click", () => openNote(item.id, { field: item.field, offset: item.offset }));
          rowEl.addEventListener("dblclick", () => openNote(item.id, { field: item.field, offset: item.offset }));
          listEl.appendChild(rowEl);
        });
      };

      const renderFilters = () => {
        filterBar.textContent = "";
        fieldOpts.forEach((fo) => {
          const chip = h(
            "button",
            {
              type: "button",
              class: "fnd-chip" + (state.searchFieldFilter === fo.key ? " is-active" : ""),
              role: "tab",
              "aria-selected": state.searchFieldFilter === fo.key ? "true" : "false",
            },
            fo.label
          );
          chip.addEventListener("click", () => {
            state.searchFieldFilter = fo.key;
            renderFilters();
            renderList();
            input.focus();
          });
          filterBar.appendChild(chip);
        });
      };

      input.addEventListener("input", () => {
        selectedIdx = 0;
        renderList();
      });

      const dialog = h(
        "div",
        { class: "fnd-modal", role: "dialog", "aria-modal": "true" },
        h("div", { class: "fnd-modal-head" }, icon("search"), input, statsEl, btn("close", T("關閉", "Close"), closeModal)),
        filterBar,
        listEl
      );

      dialog.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          closeModal();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          if (currentResults.length) {
            selectedIdx = (selectedIdx + 1) % currentResults.length;
            renderList();
          }
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (currentResults.length) {
            selectedIdx = (selectedIdx - 1 + currentResults.length) % currentResults.length;
            renderList();
          }
        } else if (e.key === "Enter") {
          e.preventDefault();
          const item = currentResults[selectedIdx];
          if (item) openNote(item.id, { field: item.field, offset: item.offset });
        } else if (e.key === "Tab") {
          e.preventDefault();
          const curI = fieldOpts.findIndex((x) => x.key === state.searchFieldFilter);
          const nextI = (curI + (e.shiftKey ? -1 : 1) + fieldOpts.length) % fieldOpts.length;
          state.searchFieldFilter = fieldOpts[nextI].key;
          renderFilters();
          renderList();
        }
      });

      overlay.appendChild(dialog);
      renderFilters();
      renderList();
      setTimeout(() => input.focus(), 0);
    };

    // --- Modal 2: Command Palette (Ctrl+K) ---
    const openPaletteModal = (initialType = null) => {
      state.activeModal = "palette";
      overlay.hidden = false;
      overlay.textContent = "";

      let selectedIdx = 0;
      let items = [];
      let typeFilter = typeof initialType === "string" ? initialType : null;
      const types = [
        { key: null, label: T("全部", "All") },
        { key: "action", label: T("動作", "Actions") },
        { key: "note", label: T("筆記", "Notes") },
        { key: "setting", label: T("設定", "Settings") },
      ];

      const input = h("input", {
        type: "search",
        class: "fnd-input",
        placeholder: T("輸入指令、筆記或設定…", "Type a command, note, or setting..."),
        "aria-label": T("指令面板", "Command palette"),
      });
      const filterBar = h("div", { class: "fnd-filters" });
      const listEl = h("div", { class: "fnd-list", role: "listbox" });

      const runItem = (item) => {
        if (!item) return;
        if (item.type === "note") {
          openNote(item.noteId);
        } else {
          closeModal();
          state.commands.execute(item.id, { ui: api });
        }
      };

      const renderList = () => {
        items = state.commands.query(input.value, {
          type: typeFilter,
          notes: state.notes,
          keymap: state.keymap,
          limit: 30,
        });
        if (selectedIdx >= items.length) selectedIdx = Math.max(0, items.length - 1);
        listEl.textContent = "";
        if (!items.length) {
          listEl.appendChild(h("div", { class: "fnd-empty" }, T("找不到符合的項目", "No matching items")));
          return;
        }
        items.forEach((item, idx) => {
          const typeLabel =
            item.type === "note" ? T("筆記", "Note") : item.type === "setting" ? T("設定", "Setting") : T("動作", "Action");
          const rowEl = h(
            "div",
            { class: "fnd-cmd-row" + (idx === selectedIdx ? " is-active" : ""), role: "option", "aria-selected": idx === selectedIdx ? "true" : "false" },
            h("span", { class: "fnd-badge" }, typeLabel),
            h("span", { class: "fnd-cmd-title" }, T(item.title, item.titleEn)),
            item.subtitle ? h("span", { class: "fnd-meta" }, item.subtitle) : null,
            item.valueText ? h("span", { class: "fnd-meta" }, item.valueText) : null,
            item.shortcut ? h("kbd", { class: "fnd-kbd" }, item.shortcut) : null
          );
          rowEl.addEventListener("click", () => runItem(item));
          listEl.appendChild(rowEl);
        });
      };

      const renderFilters = () => {
        filterBar.textContent = "";
        types.forEach((tp) => {
          const chip = h("button", { type: "button", class: "fnd-chip" + (typeFilter === tp.key ? " is-active" : "") }, tp.label);
          chip.addEventListener("click", () => {
            typeFilter = tp.key;
            selectedIdx = 0;
            renderFilters();
            renderList();
            input.focus();
          });
          filterBar.appendChild(chip);
        });
      };

      input.addEventListener("input", () => {
        selectedIdx = 0;
        renderList();
      });

      const dialog = h(
        "div",
        { class: "fnd-modal", role: "dialog", "aria-modal": "true" },
        h("div", { class: "fnd-modal-head" }, icon("command"), input, btn("close", T("關閉", "Close"), closeModal)),
        filterBar,
        listEl
      );

      dialog.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          closeModal();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          if (items.length) {
            selectedIdx = (selectedIdx + 1) % items.length;
            renderList();
          }
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (items.length) {
            selectedIdx = (selectedIdx - 1 + items.length) % items.length;
            renderList();
          }
        } else if (e.key === "Enter") {
          e.preventDefault();
          runItem(items[selectedIdx]);
        } else if (e.key === "Tab") {
          e.preventDefault();
          const curI = types.findIndex((x) => x.key === typeFilter);
          typeFilter = types[(curI + (e.shiftKey ? -1 : 1) + types.length) % types.length].key;
          selectedIdx = 0;
          renderFilters();
          renderList();
        }
      });

      overlay.appendChild(dialog);
      renderFilters();
      renderList();
      setTimeout(() => input.focus(), 0);
    };

    // --- Modal 3: Shortcuts Editor ---
    const openShortcutsModal = () => {
      state.activeModal = "shortcuts";
      overlay.hidden = false;
      overlay.textContent = "";

      const listEl = h("div", { class: "fnd-list" });
      const statusEl = h("div", { class: "fnd-conflict-bar" });
      const importArea = h("textarea", { class: "fnd-textarea", rows: "3", hidden: true, "aria-label": "JSON" });

      const applyPresetUndoable = (presetName) => {
        const before = state.keymap.exportJSON();
        state.undoStack.execute({
          label: T("切換快捷鍵組", "Switch keymap preset"),
          redo() {
            state.keymap.applyPreset(presetName);
          },
          undo() {
            state.keymap.importJSON(before);
          },
        });
        renderRows();
        say(T(`已套用 ${presetName === "vscode" ? "VS Code" : "OneNote"} 快捷鍵`, `Applied ${presetName} preset`));
      };

      const rebindUndoable = (cmdId, newCombo) => {
        const oldCombo = state.keymap.getCombo(cmdId);
        if (oldCombo === newCombo) return;
        state.undoStack.execute({
          label: T("修改快捷鍵", "Change shortcut"),
          redo() {
            state.keymap.setCombo(cmdId, newCombo);
          },
          undo() {
            state.keymap.setCombo(cmdId, oldCombo);
          },
        });
        renderRows();
      };

      const renderRows = () => {
        const conflicts = state.keymap.findConflicts();
        const conflictCmds = new Set();
        for (const c of conflicts) for (const id of c.commands) conflictCmds.add(id);

        statusEl.textContent = "";
        if (conflicts.length) {
          statusEl.className = "fnd-conflict-bar is-warn";
          statusEl.textContent = T(
            `偵測到 ${conflicts.length} 組快捷鍵衝突：${conflicts.map((c) => c.combo).join("、")}`,
            `${conflicts.length} shortcut conflict(s): ${conflicts.map((c) => c.combo).join(", ")}`
          );
        } else {
          statusEl.className = "fnd-conflict-bar";
          statusEl.textContent = T("目前沒有快捷鍵衝突", "No shortcut conflicts");
        }

        listEl.textContent = "";
        const allCmdIds = new Set([...state.keymap.bindings.keys(), ...state.commands.items.keys()]);
        for (const cmdId of allCmdIds) {
          const desc = state.commands.items.get(cmdId);
          if (desc && desc.type === "setting") continue;
          const combo = state.keymap.getCombo(cmdId);
          const isRec = state.recordingCmdId === cmdId;
          const hasConflict = conflictCmds.has(cmdId);
          const kbdBtn = h(
            "button",
            {
              type: "button",
              class: "fnd-kbd-btn" + (isRec ? " is-rec" : "") + (hasConflict ? " is-conflict" : ""),
            },
            isRec ? T("按下新組合鍵…", "Press keys...") : combo || T("未設定", "Unbound")
          );
          kbdBtn.addEventListener("click", () => {
            state.recordingCmdId = cmdId;
            renderRows();
          });
          kbdBtn.addEventListener("dblclick", () => {
            state.recordingCmdId = cmdId;
            renderRows();
          });
          const clearBtn = btn("delete", T("清除", "Clear"), () => rebindUndoable(cmdId, ""), { class: "fnd-icon-btn" });
          const rowEl = h(
            "div",
            { class: "fnd-shortcut-row" + (hasConflict ? " is-conflict" : "") },
            h("span", { class: "fnd-cmd-title" }, desc ? T(desc.title, desc.titleEn) : cmdId),
            h("div", { class: "fnd-shortcut-actions" }, kbdBtn, clearBtn)
          );
          listEl.appendChild(rowEl);
        }
      };

      const vsBtn = h("button", { type: "button", class: "fnd-chip" }, "VS Code");
      vsBtn.addEventListener("click", () => applyPresetUndoable("vscode"));
      const onBtn = h("button", { type: "button", class: "fnd-chip" }, "OneNote");
      onBtn.addEventListener("click", () => applyPresetUndoable("onenote"));
      const expBtn = h("button", { type: "button", class: "fnd-chip" }, T("匯出 JSON", "Export JSON"));
      expBtn.addEventListener("click", () => {
        importArea.hidden = false;
        importArea.value = state.keymap.exportJSON();
        importArea.select();
        say(T("已產生快捷鍵 JSON", "Keymap JSON exported"));
      });
      const impBtn = h("button", { type: "button", class: "fnd-chip" }, T("匯入 JSON", "Import JSON"));
      impBtn.addEventListener("click", () => {
        if (importArea.hidden) {
          importArea.hidden = false;
          importArea.value = "";
          importArea.focus();
          return;
        }
        const before = state.keymap.exportJSON();
        const res = state.keymap.importJSON(importArea.value);
        if (!res.ok) {
          say(T("JSON 格式無效", "Invalid JSON"));
          return;
        }
        const after = state.keymap.exportJSON();
        state.undoStack.push({
          label: T("匯入快捷鍵", "Import keymap"),
          undo() {
            state.keymap.importJSON(before);
            renderRows();
          },
          redo() {
            state.keymap.importJSON(after);
            renderRows();
          },
        });
        importArea.hidden = true;
        renderRows();
        say(T("已匯入快捷鍵設定", "Keymap imported"));
      });

      const dialog = h(
        "div",
        { class: "fnd-modal", role: "dialog", "aria-modal": "true" },
        h(
          "div",
          { class: "fnd-modal-head" },
          icon("keyboard"),
          h("span", { class: "fnd-modal-title" }, T("快捷鍵設定", "Shortcuts")),
          btn("close", T("關閉", "Close"), closeModal)
        ),
        h("div", { class: "fnd-filters" }, vsBtn, onBtn, expBtn, impBtn),
        statusEl,
        importArea,
        listEl
      );

      dialog.addEventListener("keydown", (e) => {
        if (state.recordingCmdId) {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") {
            state.recordingCmdId = null;
            renderRows();
            return;
          }
          if (e.key === "Delete" || e.key === "Backspace") {
            const id = state.recordingCmdId;
            state.recordingCmdId = null;
            rebindUndoable(id, "");
            return;
          }
          const combo = eventToCombo(e);
          if (combo) {
            const id = state.recordingCmdId;
            state.recordingCmdId = null;
            rebindUndoable(id, combo);
          }
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          closeModal();
        }
      });

      overlay.appendChild(dialog);
      renderRows();
    };

    // --- Side Panel: Backlinks, Graph, Organize & Similar Notes ---
    const renderPanel = () => {
      panel.textContent = "";
      const activeNote = state.notes.find((n) => n.id === state.activeNoteId) || null;

      // Top toolbar
      const tabLinks = h("button", { type: "button", class: "fnd-tab" + (state.activeTab === "links" ? " is-active" : "") }, T("連結", "Links"));
      const tabGraph = h("button", { type: "button", class: "fnd-tab" + (state.activeTab === "graph" ? " is-active" : "") }, T("關聯圖", "Graph"));
      const tabOrg = h("button", { type: "button", class: "fnd-tab" + (state.activeTab === "organize" ? " is-active" : "") }, T("歸檔與推薦", "Organize"));

      tabLinks.addEventListener("click", () => { state.activeTab = "links"; renderPanel(); });
      tabGraph.addEventListener("click", () => { state.activeTab = "graph"; renderPanel(); });
      tabOrg.addEventListener("click", () => { state.activeTab = "organize"; renderPanel(); });

      const toolbar = h(
        "div",
        { class: "fnd-toolbar" },
        h("div", { class: "fnd-tabs" }, tabLinks, tabGraph, tabOrg),
        h(
          "div",
          { class: "fnd-tools" },
          btn("search", T("全域搜尋", "Search"), openSearchModal, { class: "fnd-icon-btn" }),
          btn("command", T("指令面板", "Commands"), openPaletteModal, { class: "fnd-icon-btn" }),
          btn("keyboard", T("快捷鍵", "Shortcuts"), openShortcutsModal, { class: "fnd-icon-btn" }),
          btn("undo", T("復原", "Undo"), () => { if (state.undoStack.undo()) refreshData(); }, { class: "fnd-icon-btn" }),
          btn("redo", T("重做", "Redo"), () => { if (state.undoStack.redo()) refreshData(); }, { class: "fnd-icon-btn" })
        )
      );
      panel.appendChild(toolbar);

      const body = h("div", { class: "fnd-panel-body" });
      panel.appendChild(body);

      if (state.activeTab === "links") {
        if (!activeNote) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("請選擇一份筆記", "Select a note")));
          return;
        }
        const outgoing = state.graph.getOutgoing(activeNote.id);
        const backlinks = state.graph.getBacklinks(activeNote.id);

        // Outgoing links
        body.appendChild(h("div", { class: "fnd-sec-title" }, T(`連出連結（${outgoing.length}）`, `Outgoing (${outgoing.length})`)));
        if (!outgoing.length) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("無連出連結", "No outgoing links")));
        } else {
          for (const lk of outgoing) {
            const label = lk.alias || lk.target + (lk.blockId ? ` #^${lk.blockId}` : lk.heading ? ` #${lk.heading}` : "");
            const item = h(
              "button",
              { type: "button", class: "fnd-link-item" + (lk.missing ? " is-missing" : "") },
              h("span", { class: "fnd-link-name" }, label),
              lk.missing ? h("span", { class: "fnd-badge" }, T("建立", "Create")) : null
            );
            item.addEventListener("mouseenter", () => showHoverPopover(item, lk.target, lk.blockId, lk.heading));
            item.addEventListener("mouseleave", hideHoverPopover);
            item.addEventListener("focus", () => showHoverPopover(item, lk.target, lk.blockId, lk.heading));
            item.addEventListener("blur", hideHoverPopover);
            item.addEventListener("click", () => {
              hideHoverPopover();
              if (lk.missing) createMissingNote(lk.target);
              else openNote(lk.targetId, { blockId: lk.blockId, heading: lk.heading });
            });
            body.appendChild(item);
          }
        }

        // Backlinks
        body.appendChild(h("div", { class: "fnd-sec-title" }, T(`反向連結（${backlinks.length}）`, `Backlinks (${backlinks.length})`)));
        if (!backlinks.length) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("無反向連結", "No backlinks")));
        } else {
          for (const bl of backlinks) {
            const card = h(
              "button",
              { type: "button", class: "fnd-backlink" },
              h("div", { class: "fnd-backlink-head" }, bl.sourceTitle || bl.sourceId, bl.blockId ? h("span", { class: "fnd-badge" }, "^" + bl.blockId) : null),
              h("div", { class: "fnd-snippet" }, bl.context)
            );
            card.addEventListener("mouseenter", () => showHoverPopover(card, bl.sourceId));
            card.addEventListener("mouseleave", hideHoverPopover);
            card.addEventListener("click", () => {
              hideHoverPopover();
              openNote(bl.sourceId, { offset: bl.start });
            });
            body.appendChild(card);
          }
        }
      } else if (state.activeTab === "graph") {
        if (!state.graphModel) {
          state.graphModel = computeGraphLayout(state.graph.toGraphData(), { width: 520, height: 320 });
        }
        const canvas = h("canvas", { class: "fnd-canvas", width: "520", height: "320", tabindex: "0", "aria-label": T("筆記關聯圖", "Note graph") });
        const svgOut = h("div", { class: "fnd-svg-wrap", hidden: true });
        let useSvg = false;

        const getThemeColors = () => {
          const cs = typeof getComputedStyle === "function" ? getComputedStyle(root) : null;
          const pick = (v, fb) => (cs ? cs.getPropertyValue(v).trim() || fb : fb);
          return {
            bg: pick("--bg", "#F7F9FB"),
            float: pick("--float", "#FFFFFF"),
            line: pick("--line", "#D4DCE4"),
            ink: pick("--ink", "#1E2832"),
            dim: pick("--dim", "#64748B"),
            accent: pick("--accent", "#4C5E70"),
          };
        };

        const repaint = () => {
          if (useSvg) {
            svgOut.innerHTML = renderGraphSVG(state.graphModel, { selectedId: state.selectedNodeId || state.activeNoteId });
          } else {
            const ctx = canvas.getContext("2d");
            drawGraph(ctx, state.graphModel, {
              selectedId: state.selectedNodeId || state.activeNoteId,
              hoveredId: state.hoveredNodeId,
              transform: state.graphTransform,
              colors: getThemeColors(),
            });
          }
        };

        // Pointer interaction (mouse, pen, touch)
        let draggingNode = null;
        let dragStart = null;
        let panning = false;

        const getPt = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) / r.width) * state.graphModel.width,
            y: ((e.clientY - r.top) / r.height) * state.graphModel.height,
          };
        };

        canvas.addEventListener("pointerdown", (e) => {
          const pt = getPt(e);
          const hit = hitTestGraph(state.graphModel, pt.x, pt.y, state.graphTransform);
          if (hit) {
            draggingNode = hit;
            dragStart = { x: hit.x, y: hit.y };
            state.selectedNodeId = hit.id;
            repaint();
          } else {
            panning = true;
            dragStart = { x: pt.x - state.graphTransform.x, y: pt.y - state.graphTransform.y };
          }
          if (typeof canvas.setPointerCapture === "function") canvas.setPointerCapture(e.pointerId);
        });

        canvas.addEventListener("pointermove", (e) => {
          const pt = getPt(e);
          if (draggingNode) {
            draggingNode.x = (pt.x - state.graphTransform.x) / state.graphTransform.scale;
            draggingNode.y = (pt.y - state.graphTransform.y) / state.graphTransform.scale;
            repaint();
          } else if (panning) {
            state.graphTransform.x = pt.x - dragStart.x;
            state.graphTransform.y = pt.y - dragStart.y;
            repaint();
          } else {
            const hit = hitTestGraph(state.graphModel, pt.x, pt.y, state.graphTransform);
            const nextHov = hit ? hit.id : null;
            if (nextHov !== state.hoveredNodeId) {
              state.hoveredNodeId = nextHov;
              repaint();
            }
          }
        });

        canvas.addEventListener("pointerup", () => {
          if (draggingNode && dragStart && (draggingNode.x !== dragStart.x || draggingNode.y !== dragStart.y)) {
            const node = draggingNode;
            const from = { ...dragStart };
            const to = { x: node.x, y: node.y };
            state.undoStack.push({
              label: T("移動節點", "Move node"),
              undo() { node.x = from.x; node.y = from.y; repaint(); },
              redo() { node.x = to.x; node.y = to.y; repaint(); },
            });
          }
          draggingNode = null;
          panning = false;
        });

        canvas.addEventListener("dblclick", (e) => {
          const pt = getPt(e);
          const hit = hitTestGraph(state.graphModel, pt.x, pt.y, state.graphTransform);
          if (!hit) return;
          if (hit.missing) createMissingNote(hit.title);
          else openNote(hit.id);
        });

        canvas.addEventListener("wheel", (e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.1 : 0.9;
          state.graphTransform.scale = Math.max(0.4, Math.min(3, state.graphTransform.scale * factor));
          repaint();
        });

        canvas.addEventListener("keydown", (e) => {
          const nodes = state.graphModel.nodes;
          if (!nodes.length) return;
          const idx = nodes.findIndex((n) => n.id === (state.selectedNodeId || state.activeNoteId));
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            e.preventDefault();
            state.selectedNodeId = nodes[(idx + 1) % nodes.length].id;
            repaint();
          } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            e.preventDefault();
            state.selectedNodeId = nodes[(idx - 1 + nodes.length) % nodes.length].id;
            repaint();
          } else if (e.key === "Enter" && state.selectedNodeId) {
            e.preventDefault();
            const n = nodes.find((x) => x.id === state.selectedNodeId);
            if (n) n.missing ? createMissingNote(n.title) : openNote(n.id);
          }
        });

        const toggleBtn = h("button", { type: "button", class: "fnd-chip" }, T("切換 SVG", "Toggle SVG"));
        toggleBtn.addEventListener("click", () => {
          useSvg = !useSvg;
          canvas.hidden = useSvg;
          svgOut.hidden = !useSvg;
          repaint();
        });
        const resetBtn = h("button", { type: "button", class: "fnd-chip" }, T("重設視角", "Reset view"));
        resetBtn.addEventListener("click", () => {
          state.graphTransform = { x: 0, y: 0, scale: 1 };
          repaint();
        });

        body.appendChild(h("div", { class: "fnd-filters" }, toggleBtn, resetBtn));
        body.appendChild(canvas);
        body.appendChild(svgOut);
        repaint();
      } else if (state.activeTab === "organize") {
        if (!activeNote) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("請選擇一份筆記", "Select a note")));
          return;
        }

        // Folder suggestion
        body.appendChild(h("div", { class: "fnd-sec-title" }, T("歸檔建議", "Filing suggestion")));
        const fSug = suggestFolder(activeNote, state.notes, state.folders);
        if (!fSug) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("目前無足夠相似的資料夾可建議", "No clear folder suggestion")));
        } else {
          const allSugs = [fSug.best, ...fSug.alternatives];
          for (const s of allSugs) {
            const applyBtn = h(
              "button",
              { type: "button", class: "fnd-sug-row" },
              h("span", { class: "fnd-link-name" }, s.folder),
              s.matchedTerms.length ? h("span", { class: "fnd-meta" }, s.matchedTerms.join(" · ")) : null,
              h("span", { class: "fnd-badge" }, T("套用", "Apply"))
            );
            applyBtn.addEventListener("click", () => {
              const prevFolder = activeNote.folder || "";
              const prevFolderId = activeNote.folderId || null;
              state.undoStack.execute({
                label: T("歸檔筆記", "File note"),
                redo() {
                  activeNote.folder = s.folder;
                  activeNote.folderId = s.folderId || null;
                  activeNote.updated = Date.now();
                  state.index.upsert(activeNote);
                },
                undo() {
                  activeNote.folder = prevFolder;
                  activeNote.folderId = prevFolderId;
                  activeNote.updated = Date.now();
                  state.index.upsert(activeNote);
                },
              });
              say(T(`已移至「${s.folder}」`, `Moved to "${s.folder}"`));
              refreshData();
            });
            body.appendChild(applyBtn);
          }
        }

        // Tag suggestions
        body.appendChild(h("div", { class: "fnd-sec-title" }, T("標籤建議", "Suggested tags")));
        const tSugs = suggestTags(activeNote, state.notes, { limit: 6 });
        if (!tSugs.length) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("無新增標籤建議", "No tag suggestions")));
        } else {
          const tagWrap = h("div", { class: "fnd-tag-wrap" });
          for (const ts of tSugs) {
            const chip = h("button", { type: "button", class: "fnd-chip" }, "#" + ts.tag);
            chip.addEventListener("click", () => {
              if (!Array.isArray(activeNote.tags)) activeNote.tags = [];
              if (activeNote.tags.includes(ts.tag)) return;
              state.undoStack.execute({
                label: T("加入標籤", "Add tag"),
                redo() {
                  activeNote.tags.push(ts.tag);
                  state.index.upsert(activeNote);
                },
                undo() {
                  const idx = activeNote.tags.indexOf(ts.tag);
                  if (idx !== -1) activeNote.tags.splice(idx, 1);
                  state.index.upsert(activeNote);
                },
              });
              say(T(`已加入標籤 #${ts.tag}`, `Added tag #${ts.tag}`));
              refreshData();
            });
            tagWrap.appendChild(chip);
          }
          body.appendChild(tagWrap);
        }

        // Similar notes
        body.appendChild(h("div", { class: "fnd-sec-title" }, T("相似筆記", "Similar notes")));
        const sims = state.recommender.recommend(activeNote.id, state.notes, { graph: state.graph, limit: 5 });
        if (!sims.length) {
          body.appendChild(h("div", { class: "fnd-empty" }, T("找不到相似筆記", "No similar notes")));
        } else {
          for (const sn of sims) {
            const card = h(
              "button",
              { type: "button", class: "fnd-sug-row" },
              h("span", { class: "fnd-link-name" }, sn.title),
              sn.sharedTerms.length ? h("span", { class: "fnd-meta" }, sn.sharedTerms.join(" · ")) : null,
              h("span", { class: "fnd-badge" }, Math.round(sn.score * 100) + "%")
            );
            card.addEventListener("click", () => openNote(sn.id));
            body.appendChild(card);
          }
        }
      }
    };

    // Register built-in commands
    const defaultCommands = [
      { id: "finder.search", title: "全域搜尋", titleEn: "Global Search", keywords: ["search", "find", "搜尋"], run: openSearchModal },
      { id: "finder.palette", title: "開啟指令面板", titleEn: "Command Palette", keywords: ["command", "palette", "指令"], run: () => openPaletteModal(null) },
      { id: "finder.quickOpen", title: "快速開啟筆記", titleEn: "Quick Open Note", keywords: ["open", "note", "快速開啟"], run: () => openPaletteModal("note") },
      { id: "finder.graph", title: "顯示筆記關聯圖", titleEn: "Show Note Graph", keywords: ["graph", "關聯圖"], run: () => { state.activeTab = "graph"; renderPanel(); } },
      { id: "finder.backlinks", title: "顯示反向連結", titleEn: "Show Backlinks", keywords: ["backlink", "反向連結"], run: () => { state.activeTab = "links"; renderPanel(); } },
      { id: "finder.organize", title: "自動標籤與歸檔建議", titleEn: "Auto-tag & Filing", keywords: ["tag", "folder", "歸檔", "標籤"], run: () => { state.activeTab = "organize"; renderPanel(); } },
      { id: "finder.similar", title: "查看相似筆記", titleEn: "Similar Notes", keywords: ["similar", "相似"], run: () => { state.activeTab = "organize"; renderPanel(); } },
      { id: "finder.shortcuts", title: "快捷鍵設定", titleEn: "Shortcut Settings", type: "setting", keywords: ["shortcut", "keymap", "快捷鍵"], run: openShortcutsModal },
      { id: "note.new", title: "新增筆記", titleEn: "New Note", keywords: ["new", "create", "新增"], run: () => createMissingNote(T("未命名筆記", "Untitled Note")) },
      { id: "note.rename", title: "重新命名目前筆記", titleEn: "Rename Active Note", keywords: ["rename", "更名"], run: () => { const n = state.notes.find((x) => x.id === state.activeNoteId); if (n && typeof window !== "undefined" && typeof window.prompt === "function") { const next = window.prompt(T("新標題", "New title"), n.title); if (next) renameNoteWithUndo(n.id, next); } } },
      { id: "edit.undo", title: "復原", titleEn: "Undo", keywords: ["undo", "復原"], run: () => { if (state.undoStack.undo()) refreshData(); } },
      { id: "edit.redo", title: "重做", titleEn: "Redo", keywords: ["redo", "重做"], run: () => { if (state.undoStack.redo()) refreshData(); } },
      { id: "view.theme", title: "切換淺色／深色外觀", titleEn: "Toggle Light / Dark Theme", type: "setting", keywords: ["theme", "dark", "light", "深色", "淺色"], run: () => callbacks.onToggleTheme() },
    ];
    for (const c of defaultCommands) {
      if (!state.commands.items.has(c.id)) state.commands.register(c);
    }

    // Global keyboard dispatcher
    const onGlobalKeyDown = (e) => {
      if (state.recordingCmdId) return;
      const matched = state.keymap.matchEvent(e);
      if (!matched.length) return;
      const cmdId = matched[0];
      const tgt = e.target;
      const inText = tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable);
      if (inText && (cmdId === "edit.undo" || cmdId === "edit.redo")) return;
      if (state.commands.items.has(cmdId)) {
        e.preventDefault();
        state.commands.execute(cmdId, { ui: api });
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", onGlobalKeyDown);
    }

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal();
    });

    const api = {
      state,
      openSearch: openSearchModal,
      openPalette: openPaletteModal,
      openShortcuts: openShortcutsModal,
      closeModal,
      setActiveNote(noteId) {
        state.activeNoteId = noteId;
        state.selectedNodeId = noteId;
        renderPanel();
      },
      setNotes(notes, folders) {
        state.notes = safeArr(notes);
        if (folders) state.folders = safeArr(folders);
        state.index.build(state.notes);
        refreshData();
      },
      upsertNote(note) {
        state.index.upsert(note);
        refreshData();
      },
      renameNote: renameNoteWithUndo,
      render: renderPanel,
      destroy() {
        if (typeof window !== "undefined") {
          window.removeEventListener("keydown", onGlobalKeyDown);
        }
        if (root.parentNode) root.parentNode.removeChild(root);
      },
    };

    refreshData();
    return api;
  };

  return {
    SCHEMA_VERSION,
    FIELD_BITS,
    KEYMAP_PRESETS,
    tokenize,
    tokenizeForTfidf,
    editDistance,
    extractNoteFields,
    UndoStack,
    SearchIndex,
    parseLinks,
    extractBlocks,
    LinkGraph,
    computeGraphLayout,
    renderGraphSVG,
    drawGraph,
    hitTestGraph,
    CommandRegistry,
    normalizeCombo,
    eventToCombo,
    Keymap,
    suggestFolder,
    suggestTags,
    Recommender,
    createUI,
  };
})();

if (typeof window !== "undefined") window.Finder = Finder;
if (typeof module !== "undefined") module.exports = Finder;
