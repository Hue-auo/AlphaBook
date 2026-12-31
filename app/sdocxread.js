/*!
 * sdocxread.js — Pure ES2020 Samsung Notes (.sdocx) reader with vector ink preservation.
 * Zero dependencies, no DOM, runs in both browsers (including Web Workers) and Node.js.
 *
 * Independent clean-room implementation based on MIT-licensed public format documentation:
 *  - Downhillghost/Dietrich (MIT License): Kaitai schemas
 *    (samsung_end_tag.ksy, samsung_media_info.ksy, samsung_note.ksy,
 *     samsung_note_text_object.ksy, samsung_page.ksy, samsung_page_id_info.ksy,
 *     samsung_page_layers.ksy)
 *  - bxff/samsung-notes-format (MIT License): RESEARCH.md stroke fixed-point delta layout
 *    and MIT-licensed sample .sdocx notes
 *  - leivorn/sdocx (MIT License): src/parse.ts & src/reader.ts format cross-checks
 *  - squ1dd13/sdocx2pdf (MIT License): sdocx/src/page/object/stroke.rs & sdocx/src/end_tag.rs
 *    for stroke tilt/orientation/timestamp channels and end_tag encryption/document_type fields
 *
 * No GPL-licensed code was read or referenced.
 */

const SdocxRead = (() => {
  "use strict";

  // -------------------------------------------------------------------------
  // Security & Resource Limits
  // -------------------------------------------------------------------------
  const MAX_TOTAL_BYTES = 300 * 1024 * 1024; // 300 MB
  const MAX_ZIP_ENTRIES = 10000;
  const MAX_ZIP_RATIO = 200;
  const ZIP_RATIO_MIN_OUT = 4 * 1024 * 1024;
  const MAX_DEPTH = 32;
  const MAX_PAGES = 4096;
  const MAX_LAYERS = 256;
  const MAX_OBJECTS = 200000;
  const MAX_POINTS_PER_STROKE = 200000;
  const MAX_STRING_CHARS = 4 * 1024 * 1024;
  const MAX_PROBLEMS = 2000;

  function fail(zh, en) {
    return new Error([zh, en].join("||"));
  }

  function addProblem(problems, zh, en) {
    if (problems.length < MAX_PROBLEMS) {
      problems.push([zh, en]);
    }
  }

  function finiteOr(v, fallback) {
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  }

  function clamp01(v) {
    if (!Number.isFinite(v)) return 0;
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function say(said, msg) {
    if (typeof said === "function") {
      try {
        said(msg);
      } catch (_) {
        // Ignore progress callback errors
      }
    }
  }

  // -------------------------------------------------------------------------
  // UTF-8 & UTF-16LE Decoders (No DOM / TextDecoder fallback safe)
  // -------------------------------------------------------------------------
  const HAS_TEXT_DECODER = typeof TextDecoder === "function";
  const utf8Decoder = HAS_TEXT_DECODER ? new TextDecoder("utf-8", { fatal: false }) : null;

  function decodeUtf8(bytes) {
    if (utf8Decoder) return utf8Decoder.decode(bytes);
    let out = "";
    let i = 0;
    const n = bytes.length;
    while (i < n) {
      const b0 = bytes[i++];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
      } else if ((b0 & 0xe0) === 0xc0 && i < n) {
        const b1 = bytes[i++];
        out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
      } else if ((b0 & 0xf0) === 0xe0 && i + 1 < n) {
        const b1 = bytes[i++];
        const b2 = bytes[i++];
        out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
      } else if ((b0 & 0xf8) === 0xf0 && i + 2 < n) {
        const b1 = bytes[i++];
        const b2 = bytes[i++];
        const b3 = bytes[i++];
        let cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
        if (cp <= 0x10ffff) {
          cp -= 0x10000;
          out += String.fromCharCode(0xd800 | (cp >> 10), 0xdc00 | (cp & 0x3ff));
        } else {
          out += "\ufffd";
        }
      } else {
        out += "\ufffd";
      }
    }
    return out;
  }

  function decodeUtf16Le(bytes) {
    const count = bytes.length >>> 1;
    let out = "";
    const CHUNK = 8192;
    for (let i = 0; i < count; i += CHUNK) {
      const end = Math.min(count, i + CHUNK);
      const codes = new Array(end - i);
      for (let j = i; j < end; j++) {
        codes[j - i] = bytes[j * 2] | (bytes[j * 2 + 1] << 8);
      }
      out += String.fromCharCode.apply(null, codes);
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // CRC-32 (IEEE 802.3)
  // -------------------------------------------------------------------------
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  // -------------------------------------------------------------------------
  // Built-in RFC 1951 Raw DEFLATE Decompressor (Bounded against ZIP bombs)
  // -------------------------------------------------------------------------
  const LEN_BASE = new Uint16Array([
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
    35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258
  ]);
  const LEN_EXTRA = new Uint8Array([
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
    3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0
  ]);
  const DIST_BASE = new Uint16Array([
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
    257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
    8193, 12289, 16385, 24577
  ]);
  const DIST_EXTRA = new Uint8Array([
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
    7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13
  ]);
  const CL_ORDER = new Uint8Array([
    16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15
  ]);

  function buildHuff(lengths, count) {
    let maxBits = 0;
    const blCount = new Uint16Array(16);
    for (let i = 0; i < count; i++) {
      const l = lengths[i];
      if (l > 15) throw fail("DEFLATE 霍夫曼碼長無效", "Invalid DEFLATE Huffman code length");
      if (l > 0) {
        blCount[l]++;
        if (l > maxBits) maxBits = l;
      }
    }
    if (maxBits === 0) {
      return { maxBits: 1, table: new Int32Array(2).fill(-1) };
    }
    const nextCode = new Uint16Array(16);
    let code = 0;
    for (let bits = 1; bits <= maxBits; bits++) {
      code = (code + blCount[bits - 1]) << 1;
      nextCode[bits] = code;
    }
    const tableSize = 1 << maxBits;
    const table = new Int32Array(tableSize).fill(-1);
    for (let sym = 0; sym < count; sym++) {
      const len = lengths[sym];
      if (len === 0) continue;
      let c = nextCode[len]++;
      // Reverse bits of `c` of length `len` for LSB-first lookup
      let rev = 0;
      for (let b = 0; b < len; b++) {
        rev = (rev << 1) | ((c >>> b) & 1);
      }
      const step = 1 << len;
      const entry = (sym << 5) | len;
      for (let idx = rev; idx < tableSize; idx += step) {
        table[idx] = entry;
      }
    }
    return { maxBits, table };
  }

  const FIXED_LIT_HUFF = (() => {
    const lens = new Uint8Array(288);
    for (let i = 0; i <= 143; i++) lens[i] = 8;
    for (let i = 144; i <= 255; i++) lens[i] = 9;
    for (let i = 256; i <= 279; i++) lens[i] = 7;
    for (let i = 280; i <= 287; i++) lens[i] = 8;
    return buildHuff(lens, 288);
  })();

  const FIXED_DIST_HUFF = (() => {
    const lens = new Uint8Array(32);
    lens.fill(5);
    return buildHuff(lens, 32);
  })();

  function inflateRaw(src, maxOut) {
    const limit = Math.min(maxOut, MAX_TOTAL_BYTES);
    let bytePos = 0;
    let bitBuf = 0;
    let bitCount = 0;
    const srcLen = src.length;

    function needBits(n) {
      while (bitCount < n) {
        if (bytePos >= srcLen) {
          throw fail("壓縮資料截斷", "Truncated DEFLATE stream");
        }
        bitBuf |= src[bytePos++] << bitCount;
        bitCount += 8;
      }
    }

    function readBits(n) {
      if (n === 0) return 0;
      needBits(n);
      const v = bitBuf & ((1 << n) - 1);
      bitBuf >>>= n;
      bitCount -= n;
      return v;
    }

    function decodeSym(huff) {
      const mb = huff.maxBits;
      while (bitCount < mb && bytePos < srcLen) {
        bitBuf |= src[bytePos++] << bitCount;
        bitCount += 8;
      }
      const mask = (1 << mb) - 1;
      const entry = huff.table[bitBuf & mask];
      if (entry < 0) {
        throw fail("壓縮資料包含無效霍夫曼碼", "Invalid Huffman symbol in DEFLATE stream");
      }
      const len = entry & 31;
      if (len > bitCount) {
        throw fail("壓縮資料截斷", "Truncated DEFLATE stream");
      }
      bitBuf >>>= len;
      bitCount -= len;
      return entry >>> 5;
    }

    let cap = Math.min(Math.max(srcLen * 2, 256), Math.max(limit, 256));
    let out = new Uint8Array(cap);
    let outPos = 0;

    function ensureOut(add) {
      const needed = outPos + add;
      if (needed > limit) {
        throw fail("解壓縮大小超過安全上限（疑似 ZIP 炸彈）", "Decompressed size exceeds safety limit (possible ZIP bomb)");
      }
      if (needed > cap) {
        let nextCap = cap;
        while (nextCap < needed) {
          nextCap = Math.min(limit, Math.max(nextCap * 2, needed));
        }
        const next = new Uint8Array(nextCap);
        next.set(out.subarray(0, outPos));
        out = next;
        cap = nextCap;
      }
    }

    let bfinal = 0;
    while (!bfinal) {
      bfinal = readBits(1);
      const btype = readBits(2);
      if (btype === 0) {
        // Stored block: align to byte boundary
        const drop = bitCount & 7;
        bitBuf >>>= drop;
        bitCount -= drop;
        // Put any whole buffered bytes back into bytePos
        const extraBytes = bitCount >>> 3;
        bytePos -= extraBytes;
        bitBuf = 0;
        bitCount = 0;
        if (bytePos + 4 > srcLen) {
          throw fail("未壓縮區塊標頭截斷", "Truncated stored DEFLATE block header");
        }
        const len = src[bytePos] | (src[bytePos + 1] << 8);
        const nlen = src[bytePos + 2] | (src[bytePos + 3] << 8);
        bytePos += 4;
        if ((len ^ 0xffff) !== nlen) {
          throw fail("未壓縮區塊長度校驗失敗", "Stored DEFLATE block length check failed");
        }
        if (bytePos + len > srcLen) {
          throw fail("未壓縮區塊資料截斷", "Truncated stored DEFLATE block payload");
        }
        ensureOut(len);
        out.set(src.subarray(bytePos, bytePos + len), outPos);
        bytePos += len;
        outPos += len;
      } else if (btype === 1 || btype === 2) {
        let litHuff = FIXED_LIT_HUFF;
        let distHuff = FIXED_DIST_HUFF;
        if (btype === 2) {
          const hlit = readBits(5) + 257;
          const hdist = readBits(5) + 1;
          const hclen = readBits(4) + 4;
          if (hlit > 286 || hdist > 30) {
            throw fail("動態霍夫曼表大小無效", "Invalid dynamic Huffman table sizes");
          }
          const clLens = new Uint8Array(19);
          for (let i = 0; i < hclen; i++) {
            clLens[CL_ORDER[i]] = readBits(3);
          }
          const clHuff = buildHuff(clLens, 19);
          const total = hlit + hdist;
          const allLens = new Uint8Array(total);
          let idx = 0;
          while (idx < total) {
            const sym = decodeSym(clHuff);
            if (sym < 16) {
              allLens[idx++] = sym;
            } else if (sym === 16) {
              if (idx === 0) throw fail("霍夫曼重複碼無前值", "Invalid Huffman repeat code");
              const rep = readBits(2) + 3;
              if (idx + rep > total) throw fail("霍夫曼表長度溢位", "Huffman code length overflow");
              const prev = allLens[idx - 1];
              for (let k = 0; k < rep; k++) allLens[idx++] = prev;
            } else if (sym === 17) {
              const rep = readBits(3) + 3;
              if (idx + rep > total) throw fail("霍夫曼表長度溢位", "Huffman code length overflow");
              idx += rep;
            } else if (sym === 18) {
              const rep = readBits(7) + 11;
              if (idx + rep > total) throw fail("霍夫曼表長度溢位", "Huffman code length overflow");
              idx += rep;
            } else {
              throw fail("未知的霍夫曼碼長符號", "Unknown Huffman code-length symbol");
            }
          }
          litHuff = buildHuff(allLens.subarray(0, hlit), hlit);
          distHuff = buildHuff(allLens.subarray(hlit, total), hdist);
        }

        while (true) {
          const sym = decodeSym(litHuff);
          if (sym < 256) {
            ensureOut(1);
            out[outPos++] = sym;
          } else if (sym === 256) {
            break;
          } else {
            const lenIdx = sym - 257;
            if (lenIdx >= 29) {
              throw fail("DEFLATE 長度碼無效", "Invalid DEFLATE length code");
            }
            const length = LEN_BASE[lenIdx] + readBits(LEN_EXTRA[lenIdx]);
            const distSym = decodeSym(distHuff);
            if (distSym >= 30) {
              throw fail("DEFLATE 距離碼無效", "Invalid DEFLATE distance code");
            }
            const dist = DIST_BASE[distSym] + readBits(DIST_EXTRA[distSym]);
            if (dist > outPos) {
              throw fail("DEFLATE 回溯距離超出已解壓資料", "DEFLATE back-reference exceeds output buffer");
            }
            ensureOut(length);
            let srcIdx = outPos - dist;
            for (let k = 0; k < length; k++) {
              out[outPos++] = out[srcIdx++];
            }
          }
        }
      } else {
        throw fail("DEFLATE 區塊類型無效", "Invalid DEFLATE block type 3");
      }
    }

    return out.subarray(0, outPos);
  }

  // -------------------------------------------------------------------------
  // ZIP Reader (Stored + Deflate, Path Validation, ZIP Bomb Defense)
  // -------------------------------------------------------------------------
  function sanitizeZipPath(rawName) {
    if (!rawName || rawName.length > 1024) {
      throw fail("ZIP 路徑名稱無效或過長", "Invalid or overly long ZIP entry path");
    }
    if (rawName.indexOf("\0") !== -1) {
      throw fail("ZIP 路徑包含 NUL 字元", "ZIP entry path contains NUL byte");
    }
    const norm = rawName.replace(/\\/g, "/");
    if (norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) {
      throw fail("ZIP 路徑不得為絕對路徑", "ZIP entry path must not be absolute");
    }
    const parts = norm.split("/");
    const clean = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p === "..") {
        throw fail("ZIP 路徑包含非法目錄遍歷 (..)", "ZIP entry path contains directory traversal (..)");
      }
      if (p === "" || p === ".") continue;
      clean.push(p);
    }
    return clean.join("/");
  }

  function parseZipDirectory(bytes) {
    if (!(bytes instanceof Uint8Array)) {
      throw fail("輸入必須為 Uint8Array", "Input must be a Uint8Array");
    }
    if (bytes.length > MAX_TOTAL_BYTES) {
      throw fail("輸入檔案超過 300 MB 上限", "Input archive exceeds 300 MB limit");
    }
    if (bytes.length < 22) {
      throw fail("檔案過短，非有效 ZIP 壓縮檔", "File too short to be a valid ZIP archive");
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    // Locate End of Central Directory (EOCD)
    // Samsung Notes appends an end_tag trailer (~148 bytes) after EOCD, so verify CD signature.
    const minEocd = Math.max(0, bytes.length - 65557);
    let eocdPos = -1;
    for (let i = bytes.length - 22; i >= minEocd; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        const cdSizeTry = dv.getUint32(i + 12, true);
        const cdOffTry = dv.getUint32(i + 16, true);
        const commentLen = dv.getUint16(i + 20, true);
        if (i + 22 + commentLen <= bytes.length && cdOffTry + cdSizeTry <= i) {
          if (cdSizeTry === 0 || (cdOffTry + 4 <= i && dv.getUint32(cdOffTry, true) === 0x02014b50)) {
            eocdPos = i;
            break;
          }
        }
      }
    }
    if (eocdPos < 0) {
      throw fail("找不到 ZIP 中央目錄結尾（非有效的 .sdocx）", "ZIP End of Central Directory not found (not a valid .sdocx)");
    }

    const totalEntries = dv.getUint16(eocdPos + 10, true);
    const cdSize = dv.getUint32(eocdPos + 12, true);
    const cdOffset = dv.getUint32(eocdPos + 16, true);

    if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      throw fail("不支援 ZIP64 或標頭值異常", "ZIP64 or malformed central directory size");
    }
    if (totalEntries > MAX_ZIP_ENTRIES) {
      throw fail("ZIP 條目數量超過上限", "ZIP entry count exceeds safety limit");
    }
    if (cdOffset + cdSize > eocdPos) {
      throw fail("ZIP 中央目錄範圍超出檔案結尾", "ZIP central directory extends past EOCD");
    }

    const entries = new Map();
    let pos = cdOffset;
    let declaredTotalUncomp = 0;

    for (let i = 0; i < totalEntries; i++) {
      if (pos + 46 > cdOffset + cdSize) {
        throw fail("ZIP 中央目錄條目截斷", "Truncated ZIP central directory entry");
      }
      if (dv.getUint32(pos, true) !== 0x02014b50) {
        throw fail("ZIP 中央目錄簽章損毀", "Invalid ZIP central directory signature");
      }
      const flags = dv.getUint16(pos + 8, true);
      const method = dv.getUint16(pos + 10, true);
      const expectedCrc = dv.getUint32(pos + 16, true);
      const compSize = dv.getUint32(pos + 20, true);
      const uncompSize = dv.getUint32(pos + 24, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const commentLen = dv.getUint16(pos + 32, true);
      const localOffset = dv.getUint32(pos + 42, true);

      const headerEnd = pos + 46 + nameLen + extraLen + commentLen;
      if (headerEnd > cdOffset + cdSize) {
        throw fail("ZIP 條目名稱或附加欄位超出中央目錄", "ZIP entry metadata exceeds central directory bounds");
      }

      const rawName = decodeUtf8(bytes.subarray(pos + 46, pos + 46 + nameLen));
      pos = headerEnd;

      const isDir = rawName.endsWith("/") || rawName.endsWith("\\");
      if (isDir) {
        // Still validate path safety for directories
        if (rawName.length > 1) sanitizeZipPath(rawName);
        continue;
      }
      const name = sanitizeZipPath(rawName);
      if (!name) continue;

      if (uncompSize > MAX_TOTAL_BYTES) {
        throw fail("單一 ZIP 條目超過 300 MB 上限", "Single ZIP entry exceeds 300 MB limit");
      }
      declaredTotalUncomp += uncompSize;
      if (declaredTotalUncomp > MAX_TOTAL_BYTES) {
        throw fail("ZIP 解壓總量超過 300 MB 上限", "Total ZIP uncompressed size exceeds 300 MB limit");
      }
      if (uncompSize >= ZIP_RATIO_MIN_OUT) {
        if (compSize === 0 || uncompSize / compSize > MAX_ZIP_RATIO) {
          throw fail("偵測到異常壓縮比（疑似 ZIP 炸彈）", "Suspicious compression ratio detected (possible ZIP bomb)");
        }
      }
      if (declaredTotalUncomp >= ZIP_RATIO_MIN_OUT && declaredTotalUncomp / Math.max(bytes.length, 1) > MAX_ZIP_RATIO) {
        throw fail("偵測到異常總壓縮比（疑似 ZIP 炸彈）", "Suspicious aggregate compression ratio detected (possible ZIP bomb)");
      }

      entries.set(name, {
        name,
        flags,
        method,
        crc: expectedCrc,
        compSize,
        uncompSize,
        localOffset,
        encrypted: (flags & 1) !== 0,
      });
    }

    return entries;
  }

  function createZipAccessor(bytes, entries, inflateFn) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let budgetLeft = MAX_TOTAL_BYTES;
    let totalExtracted = 0;
    const archiveRatioCap = Math.max(ZIP_RATIO_MIN_OUT - 1, bytes.length * MAX_ZIP_RATIO);

    function extract(name) {
      const meta = entries.get(name);
      if (!meta) return null;
      if (meta.encrypted) {
        throw fail("ZIP 條目已加密，無法讀取", "ZIP entry is encrypted");
      }
      const off = meta.localOffset;
      if (off + 30 > bytes.length || dv.getUint32(off, true) !== 0x04034b50) {
        throw fail("ZIP 本機檔案標頭損毀", "Corrupted ZIP local file header");
      }
      const lNameLen = dv.getUint16(off + 26, true);
      const lExtraLen = dv.getUint16(off + 28, true);
      const dataStart = off + 30 + lNameLen + lExtraLen;
      const dataEnd = dataStart + meta.compSize;
      if (dataEnd > bytes.length) {
        throw fail("ZIP 檔案資料區截斷", "ZIP entry compressed data is truncated");
      }
      const compSlice = bytes.subarray(dataStart, dataEnd);
      const entryRatioCap = Math.max(ZIP_RATIO_MIN_OUT - 1, meta.compSize * MAX_ZIP_RATIO);
      const maxAllowed = Math.min(budgetLeft, MAX_TOTAL_BYTES, Math.max(0, archiveRatioCap - totalExtracted), entryRatioCap, meta.uncompSize);
      if (meta.uncompSize > maxAllowed) {
        throw fail("解壓總量或壓縮比超過安全上限（疑似 ZIP 炸彈）", "Decompressed size or ratio exceeds safety limit (possible ZIP bomb)");
      }
      let out;
      if (meta.method === 0) {
        if (meta.compSize !== meta.uncompSize) {
          throw fail("ZIP 條目解壓大小與標頭不符", "ZIP entry decompressed size mismatch");
        }
        out = new Uint8Array(compSlice);
      } else if (meta.method === 8) {
        if (meta.compSize === 0 && meta.uncompSize > 0) {
          throw fail("偵測到異常壓縮比（疑似 ZIP 炸彈）", "Suspicious compression ratio detected (possible ZIP bomb)");
        }
        if (typeof inflateFn === "function") {
          const res = inflateFn(compSlice, maxAllowed);
          if (!(res instanceof Uint8Array)) {
            throw fail("外部 inflate 回傳值必須為 Uint8Array", "External inflate must return a Uint8Array");
          }
          if (res.length > maxAllowed) {
            throw fail("解壓總量超過安全上限（疑似 ZIP 炸彈）", "Decompressed size exceeds safety limit (possible ZIP bomb)");
          }
          out = res;
        } else {
          out = inflateRaw(compSlice, maxAllowed);
        }
      } else {
        throw fail(`不支援的 ZIP 壓縮方法 (${meta.method})`, `Unsupported ZIP compression method (${meta.method})`);
      }

      if (out.length >= ZIP_RATIO_MIN_OUT && (meta.compSize === 0 || out.length / meta.compSize > MAX_ZIP_RATIO)) {
        throw fail("實際解壓縮比異常（疑似 ZIP 炸彈）", "Actual decompression ratio suspicious (possible ZIP bomb)");
      }
      if (totalExtracted + out.length >= ZIP_RATIO_MIN_OUT && (totalExtracted + out.length) / Math.max(bytes.length, 1) > MAX_ZIP_RATIO) {
        throw fail("實際總壓縮比異常（疑似 ZIP 炸彈）", "Actual aggregate decompression ratio suspicious (possible ZIP bomb)");
      }
      if (out.length !== meta.uncompSize) {
        throw fail("ZIP 條目解壓大小與標頭不符", "ZIP entry decompressed size mismatch");
      }
      if (meta.crc !== 0 && crc32(out) !== meta.crc) {
        throw fail("ZIP 條目 CRC-32 校驗失敗", "ZIP entry CRC-32 checksum mismatch");
      }
      budgetLeft -= out.length;
      totalExtracted += out.length;
      return out;
    }

    return { extract };
  }

  // -------------------------------------------------------------------------
  // Little-Endian Bounds-Checked Binary Reader
  // -------------------------------------------------------------------------
  class BinReader {
    constructor(bytes, start = 0, end = bytes.length) {
      if (start < 0 || end < start || end > bytes.length) {
        throw fail("二進位切片範圍無效", "Invalid binary slice range");
      }
      this.bytes = bytes;
      this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      this.pos = start;
      this.end = end;
    }

    get left() {
      return this.end - this.pos;
    }

    need(n) {
      if (!Number.isInteger(n) || n < 0 || this.pos + n > this.end) {
        throw fail("二進位資料意外截斷", "Unexpected end of binary data");
      }
    }

    seek(p) {
      if (!Number.isInteger(p) || p < 0 || p > this.end) {
        throw fail("二進位偏移量超出範圍", "Binary offset out of bounds");
      }
      this.pos = p;
    }

    skip(n) {
      this.need(n);
      this.pos += n;
    }

    u8() {
      this.need(1);
      return this.dv.getUint8(this.pos++);
    }

    u16() {
      this.need(2);
      const v = this.dv.getUint16(this.pos, true);
      this.pos += 2;
      return v;
    }

    u32() {
      this.need(4);
      const v = this.dv.getUint32(this.pos, true);
      this.pos += 4;
      return v;
    }

    i32() {
      this.need(4);
      const v = this.dv.getInt32(this.pos, true);
      this.pos += 4;
      return v;
    }

    f32() {
      this.need(4);
      const v = this.dv.getFloat32(this.pos, true);
      this.pos += 4;
      return v;
    }

    f64() {
      this.need(8);
      const v = this.dv.getFloat64(this.pos, true);
      this.pos += 8;
      return v;
    }

    i64() {
      this.need(8);
      const lo = this.dv.getUint32(this.pos, true);
      const hi = this.dv.getInt32(this.pos + 4, true);
      this.pos += 8;
      return hi * 4294967296 + lo;
    }

    take(n) {
      this.need(n);
      const slice = this.bytes.subarray(this.pos, this.pos + n);
      this.pos += n;
      return slice;
    }

    sub(n) {
      this.need(n);
      const r = new BinReader(this.bytes, this.pos, this.pos + n);
      this.pos += n;
      return r;
    }

    /** u8 byte count (0..4) followed by little-endian bitfield bytes. */
    bitfield() {
      const n = this.u8();
      if (n > 4) {
        throw fail("位元旗標長度超出上限", "Bitfield byte length exceeds 4");
      }
      let v = 0;
      for (let i = 0; i < n; i++) {
        v |= this.u8() << (8 * i);
      }
      return v >>> 0;
    }

    str16() {
      const len = this.u16();
      if (len === 0xffff) return "";
      if (len > MAX_STRING_CHARS) {
        throw fail("UTF-16 字串長度超過上限", "UTF-16 string length exceeds limit");
      }
      return decodeUtf16Le(this.take(len * 2));
    }

    str32() {
      const len = this.u32();
      if (len === 0xffffffff) return "";
      if (len > MAX_STRING_CHARS) {
        throw fail("UTF-16 字串長度超過上限", "UTF-16 string length exceeds limit");
      }
      return decodeUtf16Le(this.take(len * 2));
    }

    str8() {
      const len = this.u16();
      if (len === 0xffff) return "";
      return decodeUtf8(this.take(len));
    }
  }

  // -------------------------------------------------------------------------
  // Formatting & Helper Converters
  // -------------------------------------------------------------------------
  function toEpochMs(raw) {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    // Samsung Notes stores microseconds since Unix epoch (e.g. 1.75e15)
    const ms = raw > 1e14 ? Math.round(raw / 1000) : Math.round(raw);
    if (ms >= 946684800000 && ms <= 4102444800000) return ms;
    return null;
  }

  function hexByte(n) {
    const c = Math.max(0, Math.min(255, n | 0));
    return (c < 16 ? "0" : "") + c.toString(16);
  }

  function rgbToHex(r, g, b) {
    return "#" + hexByte(r) + hexByte(g) + hexByte(b);
  }

  function argbToColorAlpha(v) {
    const a = (v >>> 24) & 0xff;
    const r = (v >>> 16) & 0xff;
    const g = (v >>> 8) & 0xff;
    const b = v & 0xff;
    return { color: rgbToHex(r, g, b), alpha: Math.round((a / 255) * 10000) / 10000 };
  }

  function mimeFromName(name) {
    const dot = name.lastIndexOf(".");
    const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
    switch (ext) {
      case "png": return "image/png";
      case "jpg":
      case "jpeg": return "image/jpeg";
      case "webp": return "image/webp";
      case "gif": return "image/gif";
      case "bmp": return "image/bmp";
      case "svg": return "image/svg+xml";
      case "pdf": return "application/pdf";
      case "spi": return "application/x-samsung-spi";
      case "m4a":
      case "aac": return "audio/mp4";
      case "mp3": return "audio/mpeg";
      case "wav": return "audio/wav";
      default: return "application/octet-stream";
    }
  }

  function classifyTool(penName, toolType) {
    const lower = (penName || "").toLowerCase();
    if (lower.includes("highlighter")) return "highlighter";
    if (lower.includes("marker")) return "marker";
    if (lower.includes("pencil")) return "pencil";
    if (lower.includes("brush") || lower.includes("watercolor") || lower.includes("calligraphy") || lower.includes("oil")) {
      return "brush";
    }
    if (lower.includes("pen") || lower.includes("fountain") || lower.includes("ink") || lower.includes("monoline")) {
      return "pen";
    }
    // Fallback when pen name is absent: toolType 2 is S-Pen, 1 is Finger
    if (!lower && (toolType === 1 || toolType === 2)) return "pen";
    return "unknown";
  }

  // -------------------------------------------------------------------------
  // end_tag.bin Parser (Locked Detection + Fallback Metadata)
  // -------------------------------------------------------------------------
  function parseEndTag(bytes, problems) {
    const info = {
      title: "",
      made: null,
      changed: null,
      locked: false,
      documentType: 0,
      hasEncryptionInfo: false,
    };
    if (!bytes || bytes.length < 4) return info;
    try {
      const r = new BinReader(bytes);
      const payloadSize = r.u16();
      const payloadEnd = Math.min(bytes.length, 2 + payloadSize);
      // Trim known trailing SDK identifier if present
      let endLimit = payloadEnd;
      const sdkIdents = [
        "Document for SAMSUNG S-Pen PAINTING SDK",
        "Document for S-Pen PAINTING SDK",
        "Document for SAMSUNG S-Pen SDK",
        "Document for S-Pen SDK",
      ];
      for (const ident of sdkIdents) {
        if (payloadEnd >= 2 + ident.length) {
          const tail = decodeUtf8(bytes.subarray(payloadEnd - ident.length, payloadEnd));
          if (tail === ident) {
            endLimit = payloadEnd - ident.length;
            break;
          }
        }
      }
      const p = new BinReader(bytes, 2, endLimit);
      if (p.left < 4) return info;
      p.u32(); // format_version
      p.str16(); // note_uuid
      info.changed = toEpochMs(p.i64());
      p.u32(); // property_flags
      p.str16(); // cover_image
      p.u32(); // note_width
      p.f32(); // note_height
      const appOrTitle = p.str16();
      // App version / thumbnail dims (s4, s4, str16)
      p.u32();
      p.u32();
      p.str16();
      p.u32(); // min_format_version
      info.made = toEpochMs(p.i64());
      p.u32(); // last_viewed_page_index
      p.u16(); // page_model
      if (p.left >= 2) {
        info.documentType = p.u16();
        if (info.documentType !== 0) {
          info.locked = true;
        }
      }
      if (p.left >= 2) {
        p.str16(); // owner_id
      }
      if (p.left >= 4) {
        const skipLen = p.u32();
        if (skipLen > 0 && skipLen <= p.left) p.skip(skipLen);
      }
      if (p.left >= 4) {
        const encSize = p.u32();
        if (encSize > 0) {
          info.hasEncryptionInfo = true;
          info.locked = true;
        }
      }
      // Only treat appOrTitle as fallback title if it's not an app package/name
      if (appOrTitle && !/^com\./i.test(appOrTitle) && appOrTitle !== "Samsung Notes") {
        info.title = appOrTitle;
      }
    } catch (_) {
      addProblem(problems, "end_tag.bin 解析不完整，已忽略次要中繼資料", "end_tag.bin partially unreadable; ignored secondary metadata");
    }
    return info;
  }

  // -------------------------------------------------------------------------
  // media/mediaInfo.dat & pageIdInfo.dat Parsers
  // -------------------------------------------------------------------------
  function parsePageIdInfo(bytes, problems) {
    if (!bytes) return [];
    const r = new BinReader(bytes);
    if (r.left < 34) {
      addProblem(problems, "pageIdInfo.dat 過短", "pageIdInfo.dat is too short");
      return [];
    }
    r.skip(32); // note hash
    const count = r.u16();
    if (count > MAX_PAGES) {
      throw fail("頁面數量超過安全上限", "Page count exceeds safety limit");
    }
    const ids = [];
    const seen = new Set();
    for (let i = 0; i < count; i++) {
      const id = r.str16();
      r.skip(32); // page hash
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  }

  function parseMediaInfo(bytes, problems) {
    const idToName = new Map();
    if (!bytes) return idToName;
    try {
      const r = new BinReader(bytes);
      r.u32(); // format_version
      const count = r.u16();
      if (count > MAX_ZIP_ENTRIES) {
        throw fail("媒體清單數量超過安全上限", "Media entry count exceeds safety limit");
      }
      for (let i = 0; i < count; i++) {
        const size = r.u32();
        const e = r.sub(size);
        const bindId = e.u32();
        const filename = e.str16();
        if (filename) idToName.set(bindId, filename);
      }
    } catch (err) {
      if (err && typeof err.message === "string" && err.message.includes("||")) throw err;
      addProblem(problems, "mediaInfo.dat 解析失敗，部分媒體參照可能無法對應", "Failed to parse mediaInfo.dat; some media links may be unresolved");
    }
    return idToName;
  }

  // -------------------------------------------------------------------------
  // Record & Text Parsers (Shared by note.note and .page)
  // -------------------------------------------------------------------------
  function readRecordHeader(r) {
    const start = r.pos;
    const size = r.u32();
    const type = r.u16();
    const flex = r.u32();
    const props = r.bitfield();
    const fields = r.bitfield();
    return { start, size, type, flex, props, fields };
  }

  function splitSubRecords(r) {
    const out = {};
    while (r.left >= 6) {
      const start = r.pos;
      const size = r.u32();
      const type = r.u16();
      if (size < 6 || start + size > r.end) {
        throw fail("物件子紀錄長度無效", "Invalid object sub-record size");
      }
      out[type] = new BinReader(r.bytes, start, start + size);
      r.seek(start + size);
    }
    return out;
  }

  function parseTextCommon(r) {
    const text = r.str32();
    return text;
  }

  function parseShapeRecord(r) {
    const h = readRecordHeader(r);
    let text = null;
    let imageId = null;

    if (h.flex > 0) {
      const target = h.start + h.flex;
      if (target > r.end) {
        throw fail("Shape 紀錄的彈性資料偏移無效", "Invalid flexible data offset in shape record");
      }
      r.seek(target);
      if (h.fields & (1 << 0)) {
        const tcSize = r.u32();
        text = parseTextCommon(r.sub(tcSize));
      }
      if (h.fields & (1 << 1)) r.u8();
      if (h.fields & (1 << 2)) r.u32();
      if (h.fields & (1 << 3)) r.u32();
      if (h.fields & (1 << 4)) r.u32();
      if (h.fields & (1 << 5)) {
        const effSize = r.u32();
        const eff = r.sub(effSize);
        if (eff.left >= 1) {
          const effType = eff.u8();
          if (effType === 2 && eff.left >= 5) {
            eff.u8(); // image type
            const id = eff.i32();
            if (id >= 0) imageId = id;
          }
        }
      }
    }
    return { text, imageId };
  }

  function parseNoteTextObject(bytes, problems, label) {
    if (!bytes || bytes.length === 0) return "";
    try {
      const r = new BinReader(bytes);
      let text = "";
      while (r.left >= 6) {
        const start = r.pos;
        const size = r.u32();
        const type = r.u16();
        if (size < 6 || start + size > r.end) break;
        if (type === 7) {
          const shape = parseShapeRecord(new BinReader(bytes, start, start + size));
          if (shape.text !== null) text = shape.text;
        }
        r.seek(start + size);
      }
      return text;
    } catch (_) {
      addProblem(problems, `無法讀取筆記${label}文字`, `Could not parse note ${label} text`);
      return "";
    }
  }

  // -------------------------------------------------------------------------
  // note.note Parser
  // -------------------------------------------------------------------------
  function parseNoteDoc(bytes, problems) {
    const r = new BinReader(bytes);
    const flexAt = r.u32();
    r.bitfield(); // header flags
    const fields = r.bitfield();
    r.u32(); // format version
    r.str16(); // note id
    r.u32(); // file revision
    const made = toEpochMs(r.i64());
    const changed = toEpochMs(r.i64());
    const width = r.u32();
    const height = r.u32();
    r.u32(); // pad horizontal
    r.u32(); // pad vertical
    r.u32(); // min format version

    const titleSize = r.u32();
    const titleBytes = r.take(titleSize);
    const bodySize = r.u32();
    const bodyBytes = r.take(bodySize);

    const strings = new Map();
    if (flexAt > 0 && flexAt < bytes.length) {
      try {
        r.seek(flexAt);
        if (fields & (1 << 0)) r.str16(); // app_name
        if (fields & (1 << 1)) {
          r.u32();
          r.u32();
          r.str16();
        }
        if (fields & (1 << 2)) {
          r.str16();
          r.str16();
          r.str16();
          r.u32();
        }
        if (fields & (1 << 3)) r.skip(16); // geo
        if (fields & (1 << 6)) r.str16(); // template_uri
        if (fields & (1 << 7)) r.u32(); // last_edited_page_index
        if (fields & (1 << 9)) r.skip(12); // last_edited_page_image
        if (fields & (1 << 10)) {
          const sz = r.u32();
          if (sz > 0) {
            const s = r.sub(sz);
            const n = s.u16();
            for (let i = 0; i < n; i++) {
              const id = s.u32();
              strings.set(id, s.str16());
            }
          }
        }
      } catch (_) {
        addProblem(problems, "note.note 字串表解析不完整", "note.note string table partially unreadable");
      }
    }

    const title = parseNoteTextObject(titleBytes, problems, "標題").trim();
    const bodyText = parseNoteTextObject(bodyBytes, problems, "內文");

    return { title, bodyText, width, height, made, changed, strings };
  }

  // -------------------------------------------------------------------------
  // Stroke Delta & Record Decoder (Vector Ink)
  // -------------------------------------------------------------------------
  function decodePointDelta(u16) {
    // Bit 15: sign, bits 5..14: 10-bit integer, bits 0..4: 5-bit fraction (/32)
    const mag = ((u16 & 0x7fff) >>> 5) + (u16 & 0x1f) / 32;
    return (u16 & 0x8000) ? -mag : mag;
  }

  function decodeSmallDelta(u16) {
    // Bit 15: sign, bits 12..14: 3-bit integer, bits 0..11: 12-bit fraction (/4096)
    const mag = ((u16 & 0x7fff) >>> 12) + (u16 & 0xfff) / 4096;
    return (u16 & 0x8000) ? -mag : mag;
  }

  function parseStrokeRecord(r, strings) {
    const h = readRecordHeader(r);
    const compressed = (h.props & 1) !== 0;
    const hasTilt = (h.props & 4) !== 0;

    const n = r.u16();
    if (n === 0) return null;
    if (n > MAX_POINTS_PER_STROKE) {
      throw fail("單一筆跡點數超過安全上限", "Stroke point count exceeds safety limit");
    }

    const points = new Float32Array(n * 6);

    if (compressed) {
      let x = finiteOr(r.f64(), 0);
      let y = finiteOr(r.f64(), 0);
      points[0] = x;
      points[1] = y;
      for (let i = 1; i < n; i++) {
        x += decodePointDelta(r.u16());
        y += decodePointDelta(r.u16());
        points[i * 6] = finiteOr(x, 0);
        points[i * 6 + 1] = finiteOr(y, 0);
      }

      let p = finiteOr(r.f32(), 0.5);
      points[2] = clamp01(p);
      for (let i = 1; i < n; i++) {
        p += decodeSmallDelta(r.u16());
        points[i * 6 + 2] = clamp01(p);
      }

      let t = r.u32();
      points[3] = finiteOr(t, 0);
      for (let i = 1; i < n; i++) {
        t += r.u16();
        points[i * 6 + 3] = finiteOr(t, 0);
      }

      if (hasTilt) {
        let tilt = finiteOr(r.f32(), 0);
        points[4] = tilt;
        for (let i = 1; i < n; i++) {
          tilt += decodeSmallDelta(r.u16());
          points[i * 6 + 4] = finiteOr(tilt, 0);
        }
        let az = finiteOr(r.f32(), 0);
        points[5] = az;
        for (let i = 1; i < n; i++) {
          az += decodeSmallDelta(r.u16());
          points[i * 6 + 5] = finiteOr(az, 0);
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        points[i * 6] = finiteOr(r.f64(), 0);
        points[i * 6 + 1] = finiteOr(r.f64(), 0);
      }
      for (let i = 0; i < n; i++) {
        points[i * 6 + 2] = clamp01(r.f32());
      }
      for (let i = 0; i < n; i++) {
        points[i * 6 + 3] = finiteOr(r.u32(), 0);
      }
      if (hasTilt) {
        for (let i = 0; i < n; i++) {
          points[i * 6 + 4] = finiteOr(r.f32(), 0);
        }
        for (let i = 0; i < n; i++) {
          points[i * 6 + 5] = finiteOr(r.f32(), 0);
        }
      }
    }

    const toolType = r.left >= 2 ? r.u16() : 0;

    let color = "#000000";
    let alpha = 1;
    let width = 2;
    let penName = "";

    if (h.flex > 0) {
      const target = h.start + h.flex;
      if (target <= r.end) {
        r.seek(target);
        const f = h.fields;
        try {
          if (f & (1 << 1)) r.u32(); // advanced setting string id
          if (f & (1 << 2)) {
            const bgra = r.take(4);
            color = rgbToHex(bgra[2], bgra[1], bgra[0]);
            alpha = Math.round((bgra[3] / 255) * 10000) / 10000;
          }
          if (f & (1 << 3)) {
            const w = r.f32();
            if (Number.isFinite(w) && w >= 0) width = w;
          }
          if (f & (1 << 4)) r.u32();
          if (!(f & (1 << 5)) && (f & (1 << 7))) {
            const penId = r.u32();
            penName = strings.get(penId) || "";
          }
        } catch (_) {
          // Keep parsed defaults if trailing optional style fields are truncated
        }
      }
    }

    return {
      tool: classifyTool(penName, toolType),
      color,
      alpha: clamp01(alpha),
      width: finiteOr(width, 2),
      points,
    };
  }

  function parseBaseRecord(r) {
    const h = readRecordHeader(r);
    r.u32(); // format version
    r.str8(); // uuid
    r.i64(); // modified
    const x0 = finiteOr(r.f64(), 0);
    const y0 = finiteOr(r.f64(), 0);
    const x1 = finiteOr(r.f64(), 0);
    const y1 = finiteOr(r.f64(), 0);
    let angle = 0;
    if (h.flex > 0 && (h.fields & 1)) {
      const target = h.start + h.flex;
      if (target + 4 <= r.end) {
        r.seek(target);
        angle = finiteOr(r.f32(), 0);
      }
    }
    return { x: x0, y: y0, w: finiteOr(x1 - x0, 0), h: finiteOr(y1 - y0, 0), angle };
  }

  // -------------------------------------------------------------------------
  // .page Parser (Properties, Layers, Recursive Objects)
  // -------------------------------------------------------------------------
  function parsePage(bytes, fallbackId, strings, mediaIdMap, problems, counter) {
    const r = new BinReader(bytes);
    const rawLayerOffset = r.u32();
    const propertyOffset = r.u32();
    r.bitfield(); // text-only flag
    const mask = r.bitfield();
    r.u32(); // orientation
    const w = finiteOr(r.u32(), 0);
    const h = finiteOr(r.u32(), 0);
    r.u32(); // offset_x
    r.u32(); // offset_y
    const pageUuid = r.str16() || fallbackId;
    if (r.left >= 8) r.i64(); // modified
    const formatVersion = r.left >= 4 ? r.u32() : 0;
    if (r.left >= 4) r.u32(); // min_format_version

    const background = { color: null, template: null, pdf: null };
    let propsEnd = -1;

    if (propertyOffset > 0 && propertyOffset < bytes.length) {
      try {
        r.seek(propertyOffset);
        if (mask & 0x1) r.skip(32); // drawn_rect
        if (mask & 0x2) {
          const nTags = r.u16();
          for (let i = 0; i < nTags; i++) r.str16();
        }
        if (mask & 0x4) {
          const tpl = r.str16();
          if (tpl) background.template = tpl;
        }
        if (mask & 0x8) r.u32(); // bg_image_id
        if (mask & 0x10) r.u32(); // bg_image_mode
        if (mask & 0x20) {
          const c = argbToColorAlpha(r.u32());
          background.color = c.color;
        }
        if (mask & 0x40) r.u32(); // bg_width
        if (mask & 0x80) r.u32(); // bg_rotation
        if (mask & 0x100) {
          const nPdf = r.u16();
          for (let i = 0; i < nPdf; i++) {
            const fileId = r.i32();
            const pageIdx = r.i32();
            if (formatVersion > 0 && formatVersion < 2034) {
              r.f32(); r.f32(); r.f32(); r.f32();
            } else {
              r.i32(); r.i32(); r.i32(); r.i32();
            }
            if (background.pdf === null && fileId >= 0 && pageIdx >= 0) {
              const mediaName = mediaIdMap.get(fileId) || String(fileId);
              background.pdf = { media: mediaName, page: pageIdx };
            }
          }
        }
        if (mask & 0x200) {
          const tplType = r.u32();
          if (background.template === null && tplType !== 0) {
            background.template = String(tplType);
          }
        }
        if (mask & 0x400) {
          const nCache = r.u32();
          const recSize = r.u16();
          r.skip(nCache * recSize);
        }
        if (mask & 0x800) r.u32(); // imported_data_height
        if (mask & 0x1000) r.u32(); // reserved
        if (mask & 0x40000) {
          const nCustom = r.u32();
          for (let i = 0; i < nCustom; i++) {
            r.u32();
            r.skip(r.u32());
          }
        }
        if ((mask & ~0x41fff) === 0) propsEnd = r.pos;
      } catch (_) {
        addProblem(problems, `頁面 ${pageUuid} 屬性區解析不完整`, `Page ${pageUuid} properties partially unreadable`);
      }
    }

    let layerAt = rawLayerOffset;
    if (layerAt >= bytes.length - 60 && propsEnd > 0 && propsEnd < bytes.length) {
      layerAt = propsEnd;
    }

    const strokes = [];
    const texts = [];
    const images = [];

    if (layerAt > 0 && layerAt < bytes.length) {
      const lr = new BinReader(bytes, layerAt, bytes.length);
      const layerCount = lr.u16();
      if (layerCount > MAX_LAYERS) {
        throw fail("頁面圖層數量超過安全上限", "Page layer count exceeds safety limit");
      }
      lr.u16(); // current layer index

      const parsedLayers = [];
      for (let li = 0; li < layerCount; li++) {
        const lStart = lr.pos;
        const headerSize = lr.u32();
        if (headerSize < 16 || lStart + headerSize > lr.end) {
          throw fail("圖層標頭長度無效", "Invalid layer header size");
        }
        lr.u32(); // metadata_offset_abs
        const flags1 = lr.bitfield();
        lr.bitfield(); // flags2
        const layerNum = lr.u32();
        lr.seek(lStart + headerSize);

        const objCount = lr.u32();
        if (objCount > MAX_OBJECTS) {
          throw fail("圖層物件數量超過安全上限", "Layer object count exceeds safety limit");
        }

        const bucket = { n: layerNum, hidden: (flags1 & 1) !== 0, strokes: [], texts: [], images: [] };
        for (let oi = 0; oi < objCount; oi++) {
          readObjectRecord(lr, strings, mediaIdMap, bucket, problems, counter, 0);
        }
        if (lr.left >= 32) lr.skip(32); // layer trailer hash
        parsedLayers.push(bucket);
      }

      parsedLayers.sort((a, b) => a.n - b.n);
      for (const layer of parsedLayers) {
        if (layer.hidden) continue;
        for (const s of layer.strokes) strokes.push(s);
        for (const t of layer.texts) texts.push(t);
        for (const im of layer.images) images.push(im);
      }
    }

    return {
      id: pageUuid,
      w,
      h,
      background,
      strokes,
      texts,
      images,
    };
  }

  function readObjectRecord(r, strings, mediaIdMap, bucket, problems, counter, depth) {
    if (depth > MAX_DEPTH) {
      throw fail("物件巢狀深度超過安全上限", "Object nesting depth exceeds safety limit");
    }
    if (++counter.objects > MAX_OBJECTS) {
      throw fail("筆記物件總數超過安全上限", "Total object count exceeds safety limit");
    }
    const objType = r.u8();
    const childCount = r.u16();
    const objSize = r.u32();
    if (objSize < 32) {
      throw fail("物件大小小於 32 位元組", "Object record size smaller than 32 bytes");
    }
    const payload = r.sub(objSize - 32);
    r.skip(32); // object trailer hash

    if (objType === 1) {
      const subs = splitSubRecords(payload);
      if (subs[1]) {
        const stroke = parseStrokeRecord(subs[1], strings);
        if (stroke) bucket.strokes.push(stroke);
      } else {
        addProblem(problems, "筆跡物件缺少筆跡子紀錄，已跳過", "Stroke object missing stroke sub-record; skipped");
      }
    } else if (objType === 2) {
      const subs = splitSubRecords(payload);
      if (subs[0] && subs[7]) {
        const base = parseBaseRecord(subs[0]);
        const shape = parseShapeRecord(subs[7]);
        if (shape.text !== null) {
          bucket.texts.push({ x: base.x, y: base.y, w: base.w, h: base.h, text: shape.text });
        }
      } else {
        addProblem(problems, "文字方塊物件缺少必要子紀錄，已跳過", "Text object missing required sub-records; skipped");
      }
    } else if (objType === 3) {
      const subs = splitSubRecords(payload);
      if (subs[0] && subs[7]) {
        const base = parseBaseRecord(subs[0]);
        const shape = parseShapeRecord(subs[7]);
        if (shape.imageId !== null) {
          const mediaName = mediaIdMap.get(shape.imageId) || String(shape.imageId);
          bucket.images.push({
            x: base.x,
            y: base.y,
            w: base.w,
            h: base.h,
            angle: base.angle,
            media: mediaName,
          });
        } else {
          addProblem(problems, "圖片物件缺少媒體參照，已跳過", "Image object missing media reference; skipped");
        }
      } else {
        addProblem(problems, "圖片物件缺少必要子紀錄，已跳過", "Image object missing required sub-records; skipped");
      }
    } else {
      // Unknown or unsupported object type: skip strictly by objSize, never guess
      addProblem(
        problems,
        `跳過未知物件類型 (${objType})`,
        `Skipped unknown object type (${objType})`
      );
    }

    for (let c = 0; c < childCount; c++) {
      readObjectRecord(r, strings, mediaIdMap, bucket, problems, counter, depth + 1);
    }
  }

  // -------------------------------------------------------------------------
  // Archive Classification (Legacy .sdoc & Locked Notes)
  // -------------------------------------------------------------------------
  function findRootPrefix(entries) {
    for (const name of entries.keys()) {
      if (name === "note.note") return "";
      if (name.endsWith("/note.note")) return name.slice(0, name.length - "note.note".length);
    }
    return null;
  }

  function detectLegacySdoc(entries) {
    for (const name of entries.keys()) {
      const lower = name.toLowerCase();
      if (
        lower === "note.xml" ||
        lower.endsWith("/note.xml") ||
        lower === "sdoc_info.xml" ||
        lower.endsWith("/sdoc_info.xml") ||
        lower === "content.xml" ||
        lower.endsWith("/content.xml") ||
        lower.endsWith(".sdoc")
      ) {
        return true;
      }
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Public API: peek(bytes, opts) & read(bytes, opts)
  // -------------------------------------------------------------------------
  function peek(bytes, opts = {}) {
    const { inflate, said } = opts || {};
    say(said, "peek:zip");
    const entries = parseZipDirectory(bytes);
    const root = findRootPrefix(entries);
    if (root === null) {
      if (detectLegacySdoc(entries)) {
        throw fail(
          "不支援舊版 .sdoc 格式，請先在 Samsung Notes 轉存為 .sdocx",
          "Legacy .sdoc format is not supported; please export as .sdocx"
        );
      }
      throw fail("壓縮檔內找不到 note.note（非有效的 .sdocx）", "Archive does not contain note.note (not a valid .sdocx)");
    }

    const zip = createZipAccessor(bytes, entries, inflate);
    const problems = [];

    const endTagEntry = entries.get(root + "end_tag.bin");
    const noteEntry = entries.get(root + "note.note");
    const endTag = endTagEntry && !endTagEntry.encrypted
      ? parseEndTag(zip.extract(root + "end_tag.bin"), problems)
      : { title: "", made: null, changed: null, locked: false };

    const isLocked = Boolean(endTag.locked || (noteEntry && noteEntry.encrypted));
    if (isLocked) {
      return {
        title: endTag.title || "",
        made: endTag.made,
        changed: endTag.changed,
        locked: true,
        pageCount: 0,
        pages: [],
        problems,
      };
    }

    const noteBytes = zip.extract(root + "note.note");
    const doc = parseNoteDoc(noteBytes, problems);
    const pageIdBytes = entries.has(root + "pageIdInfo.dat") ? zip.extract(root + "pageIdInfo.dat") : null;
    let pageIds = parsePageIdInfo(pageIdBytes, problems);
    if (pageIds.length === 0) {
      pageIds = Array.from(entries.keys())
        .filter((k) => k.startsWith(root) && k.endsWith(".page"))
        .map((k) => k.slice(root.length, -5))
        .sort();
    }

    return {
      title: doc.title || endTag.title || "",
      made: doc.made !== null ? doc.made : endTag.made,
      changed: doc.changed !== null ? doc.changed : endTag.changed,
      locked: false,
      pageCount: pageIds.length,
      pages: pageIds,
      problems,
    };
  }

  function read(bytes, opts = {}) {
    const { inflate, said } = opts || {};
    say(said, "read:zip");
    const entries = parseZipDirectory(bytes);
    const root = findRootPrefix(entries);
    if (root === null) {
      if (detectLegacySdoc(entries)) {
        throw fail(
          "不支援舊版 .sdoc 格式，請先在 Samsung Notes 轉存為 .sdocx",
          "Legacy .sdoc format is not supported; please export as .sdocx"
        );
      }
      throw fail("壓縮檔內找不到 note.note（非有效的 .sdocx）", "Archive does not contain note.note (not a valid .sdocx)");
    }

    const zip = createZipAccessor(bytes, entries, inflate);
    const problems = [];

    const endTagEntry = entries.get(root + "end_tag.bin");
    const noteEntry = entries.get(root + "note.note");
    const endTag = endTagEntry && !endTagEntry.encrypted
      ? parseEndTag(zip.extract(root + "end_tag.bin"), problems)
      : { title: "", made: null, changed: null, locked: false };

    const anyPageEncrypted = Array.from(entries.values()).some(
      (e) => e.name.startsWith(root) && e.name.endsWith(".page") && e.encrypted
    );
    if (endTag.locked || (noteEntry && noteEntry.encrypted) || anyPageEncrypted) {
      return {
        title: endTag.title || "",
        made: endTag.made,
        changed: endTag.changed,
        locked: true,
        pages: [],
        text: "",
        media: {},
        problems,
      };
    }

    say(said, "read:note");
    const noteBytes = zip.extract(root + "note.note");
    const doc = parseNoteDoc(noteBytes, problems);

    say(said, "read:media");
    const mediaInfoBytes = entries.has(root + "media/mediaInfo.dat")
      ? zip.extract(root + "media/mediaInfo.dat")
      : null;
    const mediaIdMap = parseMediaInfo(mediaInfoBytes, problems);

    const media = {};
    const mediaPrefix = root + "media/";
    for (const [name, meta] of entries.entries()) {
      if (!name.startsWith(mediaPrefix)) continue;
      const rel = name.slice(mediaPrefix.length);
      if (!rel || rel === "mediaInfo.dat") continue;
      if (meta.encrypted) {
        addProblem(problems, `媒體檔案 ${rel} 已加密，已跳過`, `Media file ${rel} is encrypted; skipped`);
        continue;
      }
      const data = zip.extract(name);
      if (data) {
        media[rel] = { type: mimeFromName(rel), bytes: data };
      }
    }

    say(said, "read:pages");
    const pageIdBytes = entries.has(root + "pageIdInfo.dat")
      ? zip.extract(root + "pageIdInfo.dat")
      : null;
    let pageIds = parsePageIdInfo(pageIdBytes, problems);
    if (pageIds.length === 0) {
      pageIds = Array.from(entries.keys())
        .filter((k) => k.startsWith(root) && k.endsWith(".page"))
        .map((k) => k.slice(root.length, -5))
        .sort();
    }

    const pages = [];
    const counter = { objects: 0 };
    for (let i = 0; i < pageIds.length; i++) {
      const pid = pageIds[i];
      const pagePath = root + pid + ".page";
      if (!entries.has(pagePath)) {
        addProblem(problems, `缺少頁面檔案 ${pid}.page`, `Missing page file ${pid}.page`);
        continue;
      }
      const pageBytes = zip.extract(pagePath);
      pages.push(parsePage(pageBytes, pid, doc.strings, mediaIdMap, problems, counter));
    }

    // Aggregate document body text + page text boxes
    const textParts = [];
    if (doc.bodyText && doc.bodyText.trim().length > 0) {
      textParts.push(doc.bodyText);
    }
    for (const p of pages) {
      for (const tb of p.texts) {
        if (tb.text && tb.text.trim().length > 0) {
          textParts.push(tb.text);
        }
      }
    }

    return {
      title: doc.title || endTag.title || "",
      made: doc.made !== null ? doc.made : endTag.made,
      changed: doc.changed !== null ? doc.changed : endTag.changed,
      locked: false,
      pages,
      text: textParts.join("\n"),
      media,
      problems,
    };
  }

  return { read, peek };
})();

if (typeof module !== "undefined") module.exports = SdocxRead;
