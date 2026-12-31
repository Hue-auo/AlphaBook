// AlphaBook mind maps and tables
"use strict";
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) {
    root.AlphaMind = api;
    if (!root.Mind) root.Mind = api.Mind;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAX_KIDS = 7;
  var WAYS = ["right", "both", "down", "radial", "org", "timeline", "fishbone"];
  var THEME_VARS = ["--bg", "--float", "--line", "--ink", "--dim", "--accent", "--barbg", "--tabs"];

  var BRANCH_BG = [
    "color-mix(in srgb, var(--accent) 12%, var(--float))",
    "color-mix(in srgb, var(--tabs) 65%, var(--float))",
    "color-mix(in srgb, var(--accent) 7%, var(--barbg))",
    "color-mix(in srgb, var(--dim) 11%, var(--float))",
    "color-mix(in srgb, var(--accent) 16%, var(--bg))",
    "color-mix(in srgb, var(--line) 45%, var(--float))",
    "color-mix(in srgb, var(--ink) 7%, var(--float))"
  ];

  var BRANCH_STROKE = [
    "color-mix(in srgb, var(--accent) 55%, var(--line))",
    "color-mix(in srgb, var(--dim) 65%, var(--line))",
    "color-mix(in srgb, var(--accent) 38%, var(--dim))",
    "color-mix(in srgb, var(--ink) 38%, var(--line))",
    "color-mix(in srgb, var(--accent) 48%, var(--ink))",
    "color-mix(in srgb, var(--dim) 50%, var(--accent))",
    "color-mix(in srgb, var(--ink) 30%, var(--dim))"
  ];

  var SERIES_COLOR = [
    "var(--accent)",
    "color-mix(in srgb, var(--accent) 60%, var(--ink))",
    "color-mix(in srgb, var(--dim) 78%, var(--accent))",
    "color-mix(in srgb, var(--ink) 55%, var(--dim))",
    "color-mix(in srgb, var(--accent) 42%, var(--line))"
  ];

  var EN_FILLER_LEAD = /^(?:in order to|it is important to note that|it should be noted that|basically|actually|furthermore|moreover|however|therefore|in addition|as a result|for example|for instance|specifically|in particular|notably|generally speaking|essentially|overall|meanwhile|consequently)[,\s]+/i;
  var ZH_FILLER_LEAD = /^(?:換句話說|總而言之|除此之外|事實上|基本上|需要注意的是|值得注意的是|舉例來說|一般而言|因此|此外|然而|同時|另外)[，,、\s]*/;
  var EN_ADVERBS = /\b(?:very|really|actually|extremely|significantly|approximately|essentially|typically|usually|often|simply|merely|just|quite|rather|completely|totally|literally|highly|largely|fairly|relatively|particularly|especially|obviously|clearly|definitely|certainly)\b/gi;
  var ZH_FILLER_MID = /(?:非常|相當|十分|某種程度上|可以說|基本上|大致上|相關的|之中的)/g;
  var EN_TRAIL_STOP = /\b(?:the|a|an|of|to|in|for|on|with|at|by|from|and|or|but|that|which|as|is|are|was|were)$/i;
  var NUM_TOKEN_RE = /\d+(?:[.,]\d+)?(?:\s*(?:%|ms|s|min|hr|h|kg|g|mg|km|m|cm|mm|MB|GB|TB|KB|Hz|kHz|MHz|GHz|W|kW|USD|NTD|NT\$|\$|元|萬|億|千|百|年|月|日|小時|分鐘|秒|倍|度|℃|°C|°F))?/g;
  var DATE_RE = /^((?:\d{4}[-\/.年]\d{1,2}(?:[-\/.月]\d{1,2}日?)?)|(?:\d{4}年)|(?:Q[1-4]\s*\d{4})|(?:\d{4}s)|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:,?\s*\d{4})?)|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})|(?:\d{1,2}:\d{2}(?::\d{2})?)|(?:Day\s*\d+)|(?:第\s*\d+\s*[天日週月年])|(?:\b(?:19|20)\d{2}\b))\s*[:：\-—–,，]?\s*(.+)$/i;
  var STEP_RE = /^(?:(?:step|stage|phase)\s*(\d+)|第\s*([一二三四五六七八九十\d]+)\s*[步階段]|(\d+)\s*[.)、])\s*[:：\-—–]?\s*(.+)$/i;
  var PRO_HEAD_RE = /^(?:pros?|advantages?|strengths?|benefits?|positives?|優點|優勢|好處|利|正面)$/i;
  var CON_HEAD_RE = /^(?:cons?|disadvantages?|weaknesses?|drawbacks?|risks?|negatives?|缺點|劣勢|壞處|弊|負面)$/i;
  var PRO_LINE_RE = /^(?:pro|advantage|strength|優點|利|\+)\s*[:：\-—]\s*(.+)$/i;
  var CON_LINE_RE = /^(?:con|disadvantage|weakness|缺點|弊|-)\s*[:：\-—]\s*(.+)$/i;
  var UNIT_NUM_RE = /^\s*(NT\$|US\$|\$|€|£|¥)?\s*([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|ms|s|min|hr|h|kg|g|mg|km|m|cm|mm|MB|GB|TB|KB|Hz|kHz|MHz|GHz|W|kW|V|A|°C|℃|°F|K|USD|NTD|元|萬|億|人|次|倍|px|pt|bps|Mbps|Gbps)?\s*$/;

  var TREE_SCHEMA = {
    type: "object",
    required: ["id", "s", "kids"],
    additionalProperties: false,
    properties: {
      id: { type: "string" },
      s: { type: "string" },
      tex: { type: "string" },
      from: { type: ["object", "null"] },
      kids: { type: "array", maxItems: 7, items: { $ref: "#" } }
    }
  };

  var TABLE_SCHEMA = {
    type: "object",
    required: ["head", "rows", "why"],
    additionalProperties: false,
    properties: {
      head: { type: "array", items: { type: "string" } },
      rows: { type: "array", items: { type: "array", items: { type: "string" } } },
      why: { type: "string" }
    }
  };

  function isCJK(ch) {
    var code = ch.charCodeAt(0);
    return (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) || (code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xffef);
  }

  function visualLen(str) {
    var s = String(str || "");
    var n = 0;
    for (var i = 0; i < s.length; i++) n += isCJK(s[i]) ? 1.8 : 1;
    return n;
  }

  function escXML(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function cloneFrom(from, blockId) {
    if (!from && !blockId) return null;
    var out = {};
    if (from && typeof from === "object") {
      if (from.ai !== undefined) out.ai = Boolean(from.ai);
      if (from.ms !== undefined) out.ms = from.ms;
      if (from.page !== undefined) out.page = from.page;
      if (from.sure !== undefined) out.sure = from.sure;
      if (from.blockId !== undefined) out.blockId = from.blockId;
    }
    if (blockId && !out.blockId) out.blockId = blockId;
    return Object.keys(out).length ? out : null;
  }

  function cloneTree(node) {
    if (!node) return null;
    var copy = {
      id: String(node.id || ""),
      s: String(node.s || ""),
      tex: String(node.tex || ""),
      kids: [],
      from: node.from ? cloneFrom(node.from, node.from.blockId) : null
    };
    if (node.folded) copy.folded = true;
    var kids = Array.isArray(node.kids) ? node.kids : [];
    for (var i = 0; i < kids.length; i++) copy.kids.push(cloneTree(kids[i]));
    return copy;
  }

  function blockText(b) {
    if (!b) return "";
    if (Array.isArray(b.r) && b.r.length) {
      var parts = [];
      for (var i = 0; i < b.r.length; i++) {
        var run = b.r[i];
        if (!run) continue;
        if (typeof run.s === "string") parts.push(run.s);
        else if (typeof run.m === "string") parts.push(run.m);
      }
      var joined = parts.join("");
      if (joined) return joined;
    }
    if (typeof b.text === "string" && b.text) return b.text;
    if (typeof b.caption === "string" && b.caption) return b.caption;
    if (typeof b.label === "string" && b.label) return b.label;
    if (typeof b.tex === "string" && b.tex) return b.tex;
    return "";
  }

  function blockInlineTex(b) {
    if (!b) return "";
    if (b.t === "math") return String(b.tex || b.text || "").trim();
    if (!Array.isArray(b.r)) return "";
    var list = [];
    for (var i = 0; i < b.r.length; i++) {
      var run = b.r[i];
      if (!run) continue;
      if (typeof run.m === "string" && run.m.trim()) list.push(run.m.trim());
      else if (run.m === true && run.s && run.s.trim()) list.push(run.s.trim());
    }
    return list.join("; ");
  }

  function blockBoldTerms(b) {
    if (!b || !Array.isArray(b.r)) return [];
    var out = [];
    var cur = "";
    for (var i = 0; i < b.r.length; i++) {
      var run = b.r[i];
      if (run && run.b && typeof run.s === "string") {
        cur += run.s;
      } else {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      }
    }
    if (cur.trim()) out.push(cur.trim());
    var uniq = [];
    var seen = {};
    for (var j = 0; j < out.length; j++) {
      var k = out[j].replace(/[:：,，.。;；]+$/, "").trim();
      if (k && !seen[k.toLowerCase()]) {
        seen[k.toLowerCase()] = true;
        uniq.push(k);
      }
    }
    return uniq;
  }

  function shortenCore(raw, maxVis) {
    var limit = maxVis || 46;
    var s = String(raw || "").replace(/\s+/g, " ").trim();
    if (!s) return "";
    if (visualLen(s) <= limit) return s;

    var nums = s.match(NUM_TOKEN_RE) || [];
    var cleaned = s
      .replace(/\([^()]{1,80}\)/g, " ")
      .replace(/（[^（）]{1,80}）/g, " ")
      .replace(/\[[^\[\]]{1,60}\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    for (var pass = 0; pass < 3; pass++) {
      cleaned = cleaned.replace(EN_FILLER_LEAD, "").replace(ZH_FILLER_LEAD, "").trim();
    }

    var clauses = cleaned.split(/(?:,\s*(?:which|that|where|while|because|although|whereas|including|such as)\b|[;；]|，(?:其中|因為|然而|並且|例如|包括|特別是|換句話說))/i);
    var core = (clauses[0] || cleaned).trim();
    if (visualLen(core) < 8 && clauses.length > 1) core = (core + " " + clauses[1]).trim();

    core = core
      .replace(/\bdue to the fact that\b/gi, "because")
      .replace(/\bin the process of\b/gi, "while")
      .replace(/\ba large number of\b/gi, "many")
      .replace(EN_ADVERBS, "")
      .replace(ZH_FILLER_MID, "")
      .replace(/\s+/g, " ")
      .replace(/\s+([,.;:!?])/g, "$1")
      .trim();

    var preservedNum = "";
    for (var n = 0; n < nums.length; n++) {
      if (core.indexOf(nums[n]) === -1) {
        preservedNum = nums[n];
        break;
      }
    }

    if (visualLen(core) > limit) {
      var cjkCount = 0;
      for (var c = 0; c < core.length; c++) if (isCJK(core[c])) cjkCount++;
      var reserve = preservedNum ? visualLen(preservedNum) + 3 : 0;
      var budget = Math.max(12, limit - reserve);
      if (cjkCount > core.length * 0.35) {
        var acc = "";
        var accLen = 0;
        for (var i = 0; i < core.length; i++) {
          var chLen = isCJK(core[i]) ? 1.8 : 1;
          if (accLen + chLen > budget) break;
          acc += core[i];
          accLen += chLen;
        }
        core = acc.replace(/[，、。；：,\s]+$/, "");
      } else {
        var words = core.split(" ");
        var outWords = [];
        var len = 0;
        for (var w = 0; w < words.length; w++) {
          var word = words[w];
          var wl = visualLen(word) + (outWords.length ? 1 : 0);
          if (len + wl > budget && outWords.length >= 2) break;
          outWords.push(word);
          len += wl;
        }
        while (outWords.length > 2 && EN_TRAIL_STOP.test(outWords[outWords.length - 1])) {
          outWords.pop();
        }
        core = outWords.join(" ").replace(/[,;:\-]+$/, "").trim();
      }
    }

    if (preservedNum && core.indexOf(preservedNum) === -1) {
      core = core.replace(/[。.!?;；,，]+$/, "") + " (" + preservedNum + ")";
    }

    return core.replace(/^[,\s;；:：\-—]+|[,\s;；]+$/g, "").trim() || s.slice(0, limit);
  }

  function splitTerm(text) {
    var s = String(text || "").trim();
    var m = s.match(/^([^:：\-—]{2,36}?)\s*(?:[:：]|(?:\s+[—–-]\s+))\s*(.+)$/);
    if (!m) return null;
    var term = m[1].trim();
    var def = m[2].trim();
    if (!term || !def || /^https?$/i.test(term)) return null;
    if (visualLen(term) > 36) return null;
    return { term: term, def: def };
  }

  function makeIdGen(prefix) {
    var seq = 0;
    var used = {};
    return function (hint) {
      if (hint && typeof hint === "string" && !used[hint]) {
        used[hint] = true;
        return hint;
      }
      var id;
      do {
        seq++;
        id = (prefix || "n") + seq;
      } while (used[id]);
      used[id] = true;
      return id;
    };
  }

  function groupChildren(node, nextId) {
    if (!node || !Array.isArray(node.kids)) return node;
    for (var i = 0; i < node.kids.length; i++) groupChildren(node.kids[i], nextId);
    if (node.kids.length <= MAX_KIDS) return node;

    var kids = node.kids;
    var byPrefix = {};
    var prefixOrder = [];
    var groupedByKey = true;
    for (var k = 0; k < kids.length; k++) {
      var label = String(kids[k].s || "").trim();
      var key = "";
      var pm = label.match(/^([A-Za-z0-9\u4e00-\u9fff]{2,12})[\s:：\/\-]/);
      if (pm) key = pm[1].toLowerCase();
      if (!key) {
        groupedByKey = false;
        break;
      }
      if (!byPrefix[key]) {
        byPrefix[key] = { title: pm[1], items: [] };
        prefixOrder.push(key);
      }
      byPrefix[key].items.push(kids[k]);
    }

    if (groupedByKey && prefixOrder.length >= 2 && prefixOrder.length <= MAX_KIDS) {
      var semantic = [];
      for (var p = 0; p < prefixOrder.length; p++) {
        var bucket = byPrefix[prefixOrder[p]];
        if (bucket.items.length === 1) {
          semantic.push(bucket.items[0]);
        } else {
          var gNode = { id: nextId("g"), s: bucket.title, tex: "", kids: bucket.items, from: bucket.items[0].from || null };
          groupChildren(gNode, nextId);
          semantic.push(gNode);
        }
      }
      node.kids = semantic;
      return node;
    }

    var groupCount = Math.min(MAX_KIDS, Math.ceil(kids.length / 5));
    if (groupCount < 2) groupCount = 2;
    var chunkSize = Math.ceil(kids.length / groupCount);
    var groups = [];
    for (var idx = 0; idx < kids.length; idx += chunkSize) {
      var slice = kids.slice(idx, idx + chunkSize);
      var firstLabel = shortenCore(slice[0].s || slice[0].tex || "", 18);
      var lastLabel = shortenCore(slice[slice.length - 1].s || slice[slice.length - 1].tex || "", 14);
      var title = slice.length > 1 && lastLabel && lastLabel !== firstLabel
        ? firstLabel + " .. " + lastLabel
        : (firstLabel || ("Group " + (groups.length + 1)));
      var groupNode = {
        id: nextId("g"),
        s: title,
        tex: "",
        kids: slice,
        from: slice[0].from || null
      };
      groupChildren(groupNode, nextId);
      groups.push(groupNode);
    }
    node.kids = groups;
    return node;
  }

  function treeOf(doc) {
    var blocks = Array.isArray(doc) ? doc : (doc && Array.isArray(doc.blocks) ? doc.blocks : []);
    var nextId = makeIdGen("n");
    var h1Count = 0;
    var firstTitle = "";
    var firstFrom = null;
    var firstBlockId = null;

    for (var i = 0; i < blocks.length; i++) {
      var blk = blocks[i];
      if (!blk || blk.t === "hr" || blk.t === "toc") continue;
      if (blk.t === "h1") {
        h1Count++;
        if (!firstTitle) {
          firstTitle = shortenCore(blockText(blk), 48);
          firstFrom = blk.from;
          firstBlockId = blk.id;
        }
      }
    }

    var rootTitle = (doc && typeof doc.title === "string" && doc.title.trim()) ? shortenCore(doc.title, 48) : "";
    var rootNode;
    var consumedFirstH1 = false;

    if (h1Count === 1 && firstTitle) {
      rootNode = { id: nextId(firstBlockId), s: firstTitle, tex: "", kids: [], from: cloneFrom(firstFrom, firstBlockId) };
      consumedFirstH1 = true;
    } else {
      if (!rootTitle) {
        for (var j = 0; j < blocks.length; j++) {
          var b0 = blocks[j];
          if (!b0 || b0.t === "hr" || b0.t === "toc") continue;
          var txt0 = blockText(b0).trim();
          if (txt0) {
            rootTitle = shortenCore(txt0, 40);
            firstFrom = b0.from;
            firstBlockId = b0.id;
            break;
          }
        }
      }
      rootNode = { id: nextId("root"), s: rootTitle || "Topic", tex: "", kids: [], from: cloneFrom(firstFrom, firstBlockId) };
    }

    var headingStack = [{ level: 0, node: rootNode }];
    var listStack = [];

    function currentHeading() {
      return headingStack[headingStack.length - 1].node;
    }

    for (var k = 0; k < blocks.length; k++) {
      var b = blocks[k];
      if (!b || b.t === "hr" || b.t === "toc") continue;
      var t = b.t || "p";
      var raw = blockText(b).trim();
      var tex = blockInlineTex(b);
      var from = cloneFrom(b.from, b.id);

      if (t === "h1" || t === "h2" || t === "h3") {
        listStack = [];
        if (t === "h1" && consumedFirstH1 && b.id === firstBlockId) {
          rootNode.tex = tex;
          continue;
        }
        var level = t === "h1" ? 1 : (t === "h2" ? 2 : 3);
        while (headingStack.length > 1 && headingStack[headingStack.length - 1].level >= level) {
          headingStack.pop();
        }
        var hNode = { id: nextId(b.id), s: shortenCore(raw, 48) || tex || "Section", tex: tex, kids: [], from: from };
        currentHeading().kids.push(hNode);
        headingStack.push({ level: level, node: hNode });
        continue;
      }

      if (t === "ul" || t === "ol" || t === "todo") {
        var indent = typeof b.in === "number" && b.in >= 0 ? b.in : 0;
        while (listStack.length && listStack[listStack.length - 1].indent >= indent) {
          listStack.pop();
        }
        var parent = listStack.length ? listStack[listStack.length - 1].node : currentHeading();
        var prefix = t === "todo" ? (b.done ? "[x] " : "[ ] ") : "";
        var termSplit = splitTerm(raw);
        var itemNode;
        if (termSplit) {
          itemNode = { id: nextId(b.id), s: prefix + shortenCore(termSplit.term, 32), tex: "", kids: [], from: from };
          var defShort = shortenCore(termSplit.def, 44);
          if (defShort || tex) {
            itemNode.kids.push({ id: nextId(), s: defShort, tex: tex, kids: [], from: from });
          }
        } else {
          itemNode = { id: nextId(b.id), s: prefix + shortenCore(raw, 44), tex: tex, kids: [], from: from };
        }
        if (itemNode.s || itemNode.tex) {
          parent.kids.push(itemNode);
          listStack.push({ indent: indent, node: itemNode });
        }
        continue;
      }

      listStack = [];

      if (t === "math") {
        var mTex = String(b.tex || raw || "").trim();
        if (mTex) {
          currentHeading().kids.push({
            id: nextId(b.id),
            s: b.label ? shortenCore(b.label, 32) : "",
            tex: mTex,
            kids: [],
            from: from
          });
        }
        continue;
      }

      if (t === "code") {
        var lines = String(b.text || raw || "").split(/\r?\n/);
        var firstLine = "";
        for (var li = 0; li < lines.length; li++) {
          if (lines[li].trim()) {
            firstLine = lines[li].trim();
            break;
          }
        }
        if (firstLine || b.lang) {
          var codeLabel = (b.lang ? b.lang + ": " : "") + shortenCore(firstLine, 36);
          currentHeading().kids.push({ id: nextId(b.id), s: codeLabel, tex: "", kids: [], from: from });
        }
        continue;
      }

      if (t === "table") {
        var rows = Array.isArray(b.rows) ? b.rows : [];
        var hdr = Array.isArray(b.head) ? b.head : (b.head === true && rows.length ? rows[0] : []);
        var tLabel = hdr.length ? hdr.slice(0, 4).join(" / ") : ("Table (" + rows.length + ")");
        var tNode = { id: nextId(b.id), s: shortenCore(tLabel, 44), tex: "", kids: [], from: from };
        var startRow = b.head === true ? 1 : 0;
        for (var ri = startRow; ri < Math.min(rows.length, startRow + 5); ri++) {
          var rLine = Array.isArray(rows[ri]) ? rows[ri].filter(Boolean).slice(0, 3).join(": ") : "";
          if (rLine) tNode.kids.push({ id: nextId(), s: shortenCore(rLine, 40), tex: "", kids: [], from: from });
        }
        currentHeading().kids.push(tNode);
        continue;
      }

      if (t === "img") {
        var cap = String(b.caption || b.label || b.f || "").trim();
        if (cap) {
          currentHeading().kids.push({ id: nextId(b.id), s: shortenCore(cap, 40), tex: "", kids: [], from: from });
        }
        continue;
      }

      if (!raw && !tex) continue;

      var bolds = blockBoldTerms(b);
      var term = splitTerm(raw);
      if (term) {
        var termNode = { id: nextId(b.id), s: shortenCore(term.term, 32), tex: "", kids: [], from: from };
        var dShort = shortenCore(term.def, 44);
        if (dShort || tex) termNode.kids.push({ id: nextId(), s: dShort, tex: tex, kids: [], from: from });
        currentHeading().kids.push(termNode);
      } else if (bolds.length === 1 && raw.toLowerCase().indexOf(bolds[0].toLowerCase()) === 0) {
        var rest = raw.slice(bolds[0].length).replace(/^[\s:：\-—,，]+/, "").trim();
        var leadNode = { id: nextId(b.id), s: shortenCore(bolds[0], 34), tex: "", kids: [], from: from };
        var restShort = shortenCore(rest, 44);
        if (restShort || tex) leadNode.kids.push({ id: nextId(), s: restShort, tex: tex, kids: [], from: from });
        currentHeading().kids.push(leadNode);
      } else if (bolds.length >= 2) {
        var pCore = shortenCore(raw, 42);
        var pNode = { id: nextId(b.id), s: pCore, tex: tex, kids: [], from: from };
        for (var bi = 0; bi < bolds.length; bi++) {
          var bt = shortenCore(bolds[bi], 30);
          if (bt && bt !== pCore) pNode.kids.push({ id: nextId(), s: bt, tex: "", kids: [], from: from });
        }
        currentHeading().kids.push(pNode);
      } else {
        var sents = raw.split(/(?<=[.!?。！？])\s+/).filter(function (x) { return x.trim().length > 0; });
        if (sents.length > 1 && visualLen(raw) > 85) {
          var lead = { id: nextId(b.id), s: shortenCore(sents[0], 44), tex: tex, kids: [], from: from };
          for (var si = 1; si < sents.length; si++) {
            var sc = shortenCore(sents[si], 42);
            if (sc) lead.kids.push({ id: nextId(), s: sc, tex: "", kids: [], from: from });
          }
          currentHeading().kids.push(lead);
        } else {
          var single = shortenCore(raw, 46);
          if (single || tex) {
            currentHeading().kids.push({ id: nextId(b.id), s: single, tex: tex, kids: [], from: from });
          }
        }
      }
    }

    if (!rootNode.kids.length && !rootNode.s && !rootNode.tex) {
      rootNode.s = "Topic";
    }
    groupChildren(rootNode, nextId);
    return rootNode;
  }

  function stripCodeFence(str) {
    var s = String(str || "").trim();
    var m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return m ? m[1].trim() : s;
  }

  function validateTree(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var nextId = makeIdGen("m");
    var seen = typeof Set !== "undefined" ? new Set() : null;

    function walk(node, depth) {
      if (depth > 16 || !node || typeof node !== "object" || Array.isArray(node)) return null;
      if (seen) {
        if (seen.has(node)) return null;
        seen.add(node);
      }
      var s = typeof node.s === "string" ? node.s.trim() : "";
      var tex = typeof node.tex === "string" ? node.tex.trim() : "";
      if (!s && !tex) return null;
      if (!Array.isArray(node.kids)) return null;
      var outKids = [];
      for (var i = 0; i < node.kids.length; i++) {
        var child = walk(node.kids[i], depth + 1);
        if (!child) return null;
        outKids.push(child);
      }
      var id = typeof node.id === "string" && node.id.trim() ? nextId(node.id.trim()) : nextId();
      var from = node.from && typeof node.from === "object" ? cloneFrom(node.from, node.from.blockId) : null;
      return { id: id, s: shortenCore(s, 60), tex: tex, kids: outKids, from: from };
    }

    var validated = walk(raw, 0);
    if (!validated) return null;
    groupChildren(validated, nextId);
    return validated;
  }

  async function treeByModel(doc, ask) {
    var fallback = treeOf(doc);
    if (typeof ask !== "function") return fallback;
    var blocks = Array.isArray(doc) ? doc : (doc && Array.isArray(doc.blocks) ? doc.blocks : []);
    var lines = [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (!b || b.t === "hr" || b.t === "toc") continue;
      var txt = blockText(b).trim();
      var tex = blockInlineTex(b);
      if (txt || tex) lines.push("[" + (b.id || ("b" + i)) + "|" + (b.t || "p") + "] " + txt + (tex ? " $" + tex + "$" : ""));
    }
    var prompt = "Convert note to concise mind map JSON matching schema. Short labels, keep numbers, max 7 kids per node.\n" + lines.join("\n").slice(0, 6000);
    try {
      var res = await ask(prompt, TREE_SCHEMA);
      if (typeof res === "string") res = JSON.parse(stripCodeFence(res));
      var ok = validateTree(res);
      return ok || fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function defaultMeasure(node, depth, opts) {
    var maxW = (opts && opts.maxW) || 220;
    var padX = (opts && opts.padX) || 14;
    var padY = (opts && opts.padY) || 8;
    var fontSize = depth === 0 ? 16 : (depth === 1 ? 14 : 13);
    var lineH = Math.round(fontSize * 1.38);
    var text = String(node.s || "");
    var tex = String(node.tex || "");
    var combined = text && tex ? (text + "\n" + tex) : (text || tex || " ");
    var rawLines = combined.split("\n");
    var maxLineW = 0;
    var lineCount = 0;
    var charPx = fontSize * 0.56;
    var innerMax = Math.max(60, maxW - padX * 2);

    for (var i = 0; i < rawLines.length; i++) {
      var lw = visualLen(rawLines[i]) * charPx;
      if (lw <= innerMax) {
        lineCount += 1;
        if (lw > maxLineW) maxLineW = lw;
      } else {
        var wrapped = Math.ceil(lw / innerMax);
        lineCount += wrapped;
        maxLineW = innerMax;
      }
    }
    var w = Math.max(64, Math.min(maxW, Math.ceil(maxLineW + padX * 2)));
    var h = Math.max(30, Math.ceil(lineCount * lineH + padY * 2));
    return { w: w, h: h };
  }

  function countDescendants(node) {
    var kids = Array.isArray(node.kids) ? node.kids : [];
    var n = kids.length;
    for (var i = 0; i < kids.length; i++) n += countDescendants(kids[i]);
    return n;
  }

  function buildRT(rootNode, opts, vertical, subsetKids) {
    var measureFn = opts && typeof opts.measure === "function" ? opts.measure : null;
    function wrap(node, parent, depth, number, branch) {
      var sz = measureFn ? measureFn(node, depth) : defaultMeasure(node, depth, opts);
      var w = Math.max(24, Number(sz && sz.w) || 80);
      var h = Math.max(20, Number(sz && sz.h) || 32);
      var wn = {
        id: String(node.id || ("n_" + depth + "_" + number)),
        node: node,
        w: w,
        h: h,
        breadth: vertical ? w : h,
        depth: depth,
        branch: branch,
        parent: parent,
        children: [],
        number: number,
        leftSib: null,
        prelim: 0,
        mod: 0,
        shift: 0,
        change: 0,
        thread: null,
        ancestor: null,
        pos: 0,
        folded: Boolean(node.folded),
        hidden: node.folded ? countDescendants(node) : 0
      };
      wn.ancestor = wn;
      var rawKids = (depth === 0 && subsetKids) ? subsetKids : (node.folded ? [] : (Array.isArray(node.kids) ? node.kids : []));
      for (var i = 0; i < rawKids.length; i++) {
        var childBranch = depth === 0 ? (typeof rawKids[i]._branch === "number" ? rawKids[i]._branch : (i + 1)) : branch;
        var cw = wrap(rawKids[i], wn, depth + 1, i, childBranch);
        if (i > 0) cw.leftSib = wn.children[i - 1];
        wn.children.push(cw);
      }
      return wn;
    }
    return wrap(rootNode, null, 0, 0, 0);
  }

  function nextLeft(v) {
    return v.children.length ? v.children[0] : v.thread;
  }

  function nextRight(v) {
    return v.children.length ? v.children[v.children.length - 1] : v.thread;
  }

  function pickAncestor(vim, v, defAnc) {
    return vim.ancestor.parent === v.parent ? vim.ancestor : defAnc;
  }

  function moveSubtree(wl, wr, shift) {
    var subtrees = wr.number - wl.number;
    if (subtrees <= 0) return;
    wr.change -= shift / subtrees;
    wr.shift += shift;
    wl.change += shift / subtrees;
    wr.prelim += shift;
    wr.mod += shift;
  }

  function executeShifts(v) {
    var shift = 0;
    var change = 0;
    for (var i = v.children.length - 1; i >= 0; i--) {
      var w = v.children[i];
      w.prelim += shift;
      w.mod += shift;
      change += w.change;
      shift += w.shift + change;
    }
  }

  function apportion(v, defAnc, gap) {
    var w = v.leftSib;
    if (!w) return defAnc;
    var vir = v;
    var vor = v;
    var vil = w;
    var vol = v.parent.children[0];
    var sir = v.mod;
    var sor = v.mod;
    var sil = vil.mod;
    var sol = vol.mod;
    while (nextRight(vil) && nextLeft(vir)) {
      vil = nextRight(vil);
      vir = nextLeft(vir);
      vol = nextLeft(vol);
      vor = nextRight(vor);
      vor.ancestor = v;
      var shift = (vil.prelim + sil + vil.breadth * 0.5) - (vir.prelim + sir - vir.breadth * 0.5) + gap;
      if (shift > 0) {
        moveSubtree(pickAncestor(vil, v, defAnc), v, shift);
        sir += shift;
        sor += shift;
      }
      sil += vil.mod;
      sir += vir.mod;
      sol += vol.mod;
      sor += vor.mod;
    }
    if (nextRight(vil) && !nextRight(vor)) {
      vor.thread = nextRight(vil);
      vor.mod += sil - sor;
    }
    if (nextLeft(vir) && !nextLeft(vol)) {
      vol.thread = nextLeft(vir);
      vol.mod += sir - sol;
      defAnc = v;
    }
    return defAnc;
  }

  function firstWalk(v, gap) {
    if (!v.children.length) {
      v.prelim = v.leftSib ? (v.leftSib.prelim + (v.leftSib.breadth + v.breadth) * 0.5 + gap) : 0;
      return;
    }
    var defAnc = v.children[0];
    for (var i = 0; i < v.children.length; i++) {
      var c = v.children[i];
      firstWalk(c, gap);
      defAnc = apportion(c, defAnc, gap);
    }
    executeShifts(v);
    var first = v.children[0];
    var last = v.children[v.children.length - 1];
    var mid = (first.prelim + last.prelim) * 0.5;
    if (v.leftSib) {
      v.prelim = v.leftSib.prelim + (v.leftSib.breadth + v.breadth) * 0.5 + gap;
      v.mod = v.prelim - mid;
    } else {
      v.prelim = mid;
    }
  }

  function secondWalk(v, m) {
    v.pos = v.prelim + m;
    for (var i = 0; i < v.children.length; i++) {
      secondWalk(v.children[i], m + v.mod);
    }
  }

  function runRT(rtRoot, gap) {
    firstWalk(rtRoot, gap);
    secondWalk(rtRoot, -rtRoot.prelim);
  }

  function collectDepthMax(rtRoot, vertical) {
    var maxByDepth = [];
    function walk(v) {
      var extent = vertical ? v.h : v.w;
      if (maxByDepth[v.depth] === undefined || extent > maxByDepth[v.depth]) {
        maxByDepth[v.depth] = extent;
      }
      for (var i = 0; i < v.children.length; i++) walk(v.children[i]);
    }
    walk(rtRoot);
    return maxByDepth;
  }

  function computeBounds(nodes) {
    if (!nodes.length) return { x: 0, y: 0, w: 0, h: 0 };
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + n.w > maxX) maxX = n.x + n.w;
      if (n.y + n.h > maxY) maxY = n.y + n.h;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function makeCurveEdge(p, c, way) {
    var x1, y1, x2, y2, cx1, cy1, cx2, cy2, points = null, kind = "curve";
    if (way === "down") {
      x1 = p.x + p.w * 0.5;
      y1 = p.y + p.h;
      x2 = c.x + c.w * 0.5;
      y2 = c.y;
      var dy = (y2 - y1) * 0.5;
      cx1 = x1;
      cy1 = y1 + dy;
      cx2 = x2;
      cy2 = y2 - dy;
    } else if (way === "org") {
      x1 = p.x + p.w * 0.5;
      y1 = p.y + p.h;
      x2 = c.x + c.w * 0.5;
      y2 = c.y;
      var my = (y1 + y2) * 0.5;
      cx1 = x1;
      cy1 = my;
      cx2 = x2;
      cy2 = my;
      points = [[x1, y1], [x1, my], [x2, my], [x2, y2]];
      kind = "ortho";
    } else if (c.side === -1) {
      x1 = p.x;
      y1 = p.y + p.h * 0.5;
      x2 = c.x + c.w;
      y2 = c.y + c.h * 0.5;
      var dxl = (x1 - x2) * 0.5;
      cx1 = x1 - dxl;
      cy1 = y1;
      cx2 = x2 + dxl;
      cy2 = y2;
    } else {
      x1 = p.x + p.w;
      y1 = p.y + p.h * 0.5;
      x2 = c.x;
      y2 = c.y + c.h * 0.5;
      var dxr = (x2 - x1) * 0.5;
      cx1 = x1 + dxr;
      cy1 = y1;
      cx2 = x2 - dxr;
      cy2 = y2;
    }
    return {
      id: p.id + "->" + c.id,
      from: p.id,
      to: c.id,
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      cx1: cx1,
      cy1: cy1,
      cx2: cx2,
      cy2: cy2,
      points: points,
      branch: c.branch,
      kind: kind
    };
  }

  function layoutHorizontal(tree, opts, hGap, vGap) {
    var rt = buildRT(tree, opts, false, null);
    runRT(rt, vGap);
    var maxW = collectDepthMax(rt, false);
    var colX = [0];
    for (var d = 1; d < maxW.length; d++) colX[d] = colX[d - 1] + maxW[d - 1] + hGap;
    var rootOffset = -rt.w * 0.5;
    var nodes = [];
    var edges = [];
    var map = {};

    function emit(v) {
      var box = {
        id: v.id,
        node: v.node,
        x: colX[v.depth] + rootOffset,
        y: v.pos - v.h * 0.5,
        w: v.w,
        h: v.h,
        depth: v.depth,
        branch: v.branch,
        parentId: v.parent ? v.parent.id : null,
        side: 1,
        folded: v.folded,
        hidden: v.hidden
      };
      nodes.push(box);
      map[box.id] = box;
      if (v.parent) edges.push(makeCurveEdge(map[v.parent.id], box, "right"));
      for (var i = 0; i < v.children.length; i++) emit(v.children[i]);
    }
    emit(rt);
    return { way: "right", nodes: nodes, edges: edges, bounds: computeBounds(nodes) };
  }

  function layoutBoth(tree, opts, hGap, vGap) {
    var rawKids = tree.folded ? [] : (Array.isArray(tree.kids) ? tree.kids : []);
    var rightKids = [];
    var leftKids = [];
    for (var i = 0; i < rawKids.length; i++) {
      var tagged = Object.create(rawKids[i]);
      tagged._branch = i + 1;
      tagged.kids = rawKids[i].kids;
      tagged.folded = rawKids[i].folded;
      if (i % 2 === 0) rightKids.push(tagged);
      else leftKids.push(tagged);
    }
    var rtR = buildRT(tree, opts, false, rightKids);
    var rtL = buildRT(tree, opts, false, leftKids);
    runRT(rtR, vGap);
    runRT(rtL, vGap);

    var maxWR = collectDepthMax(rtR, false);
    var maxWL = collectDepthMax(rtL, false);
    var colXR = [rtR.w * 0.5];
    for (var dr = 1; dr < maxWR.length; dr++) colXR[dr] = (dr === 1 ? rtR.w * 0.5 + hGap : colXR[dr - 1] + maxWR[dr - 1] + hGap);
    var colXL = [-rtL.w * 0.5];
    for (var dl = 1; dl < maxWL.length; dl++) colXL[dl] = (dl === 1 ? -rtL.w * 0.5 - hGap : colXL[dl - 1] - maxWL[dl - 1] - hGap);

    var nodes = [];
    var edges = [];
    var rootBox = {
      id: rtR.id,
      node: tree,
      x: -rtR.w * 0.5,
      y: -rtR.h * 0.5,
      w: rtR.w,
      h: rtR.h,
      depth: 0,
      branch: 0,
      parentId: null,
      side: 0,
      folded: Boolean(tree.folded),
      hidden: tree.folded ? countDescendants(tree) : 0
    };
    nodes.push(rootBox);
    var map = {};
    map[rootBox.id] = rootBox;

    function emitSide(v, side, cols) {
      for (var ci = 0; ci < v.children.length; ci++) {
        var ch = v.children[ci];
        var origNode = ch.depth === 1 ? Object.getPrototypeOf(ch.node) : ch.node;
        var x = side === 1 ? cols[ch.depth] : (cols[ch.depth] - ch.w);
        var box = {
          id: ch.id,
          node: origNode,
          x: x,
          y: ch.pos - ch.h * 0.5,
          w: ch.w,
          h: ch.h,
          depth: ch.depth,
          branch: ch.branch,
          parentId: v.id,
          side: side,
          folded: ch.folded,
          hidden: ch.hidden
        };
        nodes.push(box);
        map[box.id] = box;
        edges.push(makeCurveEdge(map[v.id], box, "both"));
        emitSide(ch, side, cols);
      }
    }

    emitSide(rtR, 1, colXR);
    emitSide(rtL, -1, colXL);
    return { way: "both", nodes: nodes, edges: edges, bounds: computeBounds(nodes) };
  }

  function layoutVertical(tree, opts, hGap, vGap, way) {
    var rt = buildRT(tree, opts, true, null);
    runRT(rt, hGap);
    var maxH = collectDepthMax(rt, true);
    var colY = [0];
    for (var d = 1; d < maxH.length; d++) colY[d] = colY[d - 1] + maxH[d - 1] + vGap * 2.2;
    var rootOffY = -rt.h * 0.5;
    var nodes = [];
    var edges = [];
    var map = {};

    function emit(v) {
      var box = {
        id: v.id,
        node: v.node,
        x: v.pos - v.w * 0.5,
        y: colY[v.depth] + rootOffY,
        w: v.w,
        h: v.h,
        depth: v.depth,
        branch: v.branch,
        parentId: v.parent ? v.parent.id : null,
        side: 1,
        folded: v.folded,
        hidden: v.hidden
      };
      nodes.push(box);
      map[box.id] = box;
      if (v.parent) edges.push(makeCurveEdge(map[v.parent.id], box, way));
      for (var i = 0; i < v.children.length; i++) emit(v.children[i]);
    }
    emit(rt);
    return { way: way, nodes: nodes, edges: edges, bounds: computeBounds(nodes) };
  }

  function layoutRadial(tree, opts) {
    var rt = buildRT(tree, opts, false, null);
    var byDepth = [];

    function prep(v) {
      v.diag = Math.hypot(v.w, v.h);
      if (!byDepth[v.depth]) byDepth[v.depth] = [];
      byDepth[v.depth].push(v);
      var sumW = 0;
      for (var i = 0; i < v.children.length; i++) {
        prep(v.children[i]);
        sumW += v.children[i].wt;
      }
      v.wt = Math.max(v.diag + 16, sumW);
    }
    prep(rt);

    function assignAngles(v, a0, a1) {
      v.angle = (a0 + a1) * 0.5;
      v.a0 = a0;
      v.a1 = a1;
      if (!v.children.length) return;
      var total = 0;
      for (var i = 0; i < v.children.length; i++) total += v.children[i].wt;
      var cur = a0;
      for (var j = 0; j < v.children.length; j++) {
        var span = (a1 - a0) * (v.children[j].wt / total);
        assignAngles(v.children[j], cur, cur + span);
        cur += span;
      }
    }
    assignAngles(rt, -Math.PI, Math.PI);

    var radii = [0];
    var maxHalf = [];
    for (var d = 0; d < byDepth.length; d++) {
      var mh = 0;
      for (var k = 0; k < byDepth[d].length; k++) {
        var hd = byDepth[d][k].diag * 0.5;
        if (hd > mh) mh = hd;
      }
      maxHalf[d] = mh;
    }

    for (var d2 = 1; d2 < byDepth.length; d2++) {
      var ring = byDepth[d2];
      var r = radii[d2 - 1] + maxHalf[d2 - 1] + maxHalf[d2] + 24;
      if (ring.length >= 2) {
        for (var idx = 0; idx < ring.length; idx++) {
          var u = ring[idx];
          var next = ring[(idx + 1) % ring.length];
          var diff = idx + 1 < ring.length ? (next.angle - u.angle) : (next.angle + Math.PI * 2 - u.angle);
          if (diff < 0.001) diff = 0.001;
          var needDist = (u.diag + next.diag) * 0.5 + 14;
          var reqR = needDist / (2 * Math.sin(Math.min(Math.PI * 0.5, diff * 0.5)));
          if (reqR > r) r = reqR;
        }
      }
      radii[d2] = r;
    }

    var nodes = [];
    var edges = [];
    var map = {};

    function emit(v) {
      var cx = v.depth === 0 ? 0 : Math.cos(v.angle) * radii[v.depth];
      var cy = v.depth === 0 ? 0 : Math.sin(v.angle) * radii[v.depth];
      var box = {
        id: v.id,
        node: v.node,
        x: cx - v.w * 0.5,
        y: cy - v.h * 0.5,
        w: v.w,
        h: v.h,
        depth: v.depth,
        branch: v.branch,
        parentId: v.parent ? v.parent.id : null,
        side: cx < 0 ? -1 : 1,
        folded: v.folded,
        hidden: v.hidden
      };
      nodes.push(box);
      map[box.id] = box;
      if (v.parent) {
        var p = map[v.parent.id];
        var pcx = p.x + p.w * 0.5;
        var pcy = p.y + p.h * 0.5;
        var dx = cx - pcx;
        var dy = cy - pcy;
        var len = Math.hypot(dx, dy) || 1;
        var ux = dx / len;
        var uy = dy / len;
        var px = pcx + ux * Math.min(p.w * 0.5 / Math.max(Math.abs(ux), 0.01), p.h * 0.5 / Math.max(Math.abs(uy), 0.01));
        var py = pcy + uy * Math.min(p.w * 0.5 / Math.max(Math.abs(ux), 0.01), p.h * 0.5 / Math.max(Math.abs(uy), 0.01));
        var tx = cx - ux * Math.min(box.w * 0.5 / Math.max(Math.abs(ux), 0.01), box.h * 0.5 / Math.max(Math.abs(uy), 0.01));
        var ty = cy - uy * Math.min(box.w * 0.5 / Math.max(Math.abs(ux), 0.01), box.h * 0.5 / Math.max(Math.abs(uy), 0.01));
        edges.push({
          id: p.id + "->" + box.id,
          from: p.id,
          to: box.id,
          x1: px,
          y1: py,
          x2: tx,
          y2: ty,
          cx1: px + (tx - px) * 0.4,
          cy1: py + (ty - py) * 0.4,
          cx2: px + (tx - px) * 0.6,
          cy2: py + (ty - py) * 0.6,
          points: null,
          branch: box.branch,
          kind: "curve"
        });
      }
      for (var i = 0; i < v.children.length; i++) emit(v.children[i]);
    }
    emit(rt);
    return { way: "radial", nodes: nodes, edges: edges, bounds: computeBounds(nodes) };
  }

  function layoutTimeline(tree, opts, hGap, vGap) {
    var measureFn = opts && typeof opts.measure === "function" ? opts.measure : null;
    var rootSz = measureFn ? measureFn(tree, 0) : defaultMeasure(tree, 0, opts);
    var rootBox = {
      id: String(tree.id || "root"),
      node: tree,
      x: 0,
      y: -rootSz.h * 0.5,
      w: rootSz.w,
      h: rootSz.h,
      depth: 0,
      branch: 0,
      parentId: null,
      side: 0,
      folded: Boolean(tree.folded),
      hidden: tree.folded ? countDescendants(tree) : 0
    };
    var nodes = [rootBox];
    var edges = [];
    var rawKids = tree.folded ? [] : (Array.isArray(tree.kids) ? tree.kids : []);
    var spineGap = Math.max(24, vGap * 1.8);
    var cursorTop = rootBox.w + hGap;
    var cursorBot = rootBox.w + hGap;
    var lastSpineX = rootBox.w + hGap * 0.5;

    for (var i = 0; i < rawKids.length; i++) {
      var side = i % 2 === 0 ? -1 : 1;
      var subRT = buildRT(rawKids[i], opts, true, null);
      subRT.branch = i + 1;
      (function setBranch(v, br) {
        v.branch = br;
        for (var k = 0; k < v.children.length; k++) setBranch(v.children[k], br);
      })(subRT, i + 1);
      runRT(subRT, Math.max(12, hGap * 0.5));
      var maxH = collectDepthMax(subRT, true);
      var colY = [0];
      for (var d = 1; d < maxH.length; d++) colY[d] = colY[d - 1] + maxH[d - 1] + vGap * 1.8;

      var minX = Infinity;
      var maxX = -Infinity;
      (function scan(v) {
        if (v.pos - v.w * 0.5 < minX) minX = v.pos - v.w * 0.5;
        if (v.pos + v.w * 0.5 > maxX) maxX = v.pos + v.w * 0.5;
        for (var c = 0; c < v.children.length; c++) scan(v.children[c]);
      })(subRT);

      var curCursor = side < 0 ? cursorTop : cursorBot;
      var centerX = Math.max(curCursor - minX, lastSpineX + hGap * 0.8);
      if (side < 0) cursorTop = centerX + maxX + hGap;
      else cursorBot = centerX + maxX + hGap;
      lastSpineX = centerX;

      var localMap = {};
      (function emitSub(v, depthOffset) {
        var bx = centerX + v.pos - v.w * 0.5;
        var by = side < 0 ? (-spineGap - colY[v.depth] - v.h) : (spineGap + colY[v.depth]);
        var box = {
          id: v.id,
          node: v.node,
          x: bx,
          y: by,
          w: v.w,
          h: v.h,
          depth: v.depth + depthOffset,
          branch: i + 1,
          parentId: v.parent ? v.parent.id : rootBox.id,
          side: side,
          folded: v.folded,
          hidden: v.hidden
        };
        nodes.push(box);
        localMap[box.id] = box;
        if (v.parent) {
          var pb = localMap[v.parent.id];
          var py1 = side < 0 ? pb.y : (pb.y + pb.h);
          var py2 = side < 0 ? (box.y + box.h) : box.y;
          var my = (py1 + py2) * 0.5;
          edges.push({
            id: pb.id + "->" + box.id,
            from: pb.id,
            to: box.id,
            x1: pb.x + pb.w * 0.5,
            y1: py1,
            x2: box.x + box.w * 0.5,
            y2: py2,
            cx1: pb.x + pb.w * 0.5,
            cy1: my,
            cx2: box.x + box.w * 0.5,
            cy2: my,
            points: null,
            branch: i + 1,
            kind: "curve"
          });
        } else {
          var targetY = side < 0 ? (box.y + box.h) : box.y;
          edges.push({
            id: rootBox.id + "->" + box.id,
            from: rootBox.id,
            to: box.id,
            x1: rootBox.x + rootBox.w,
            y1: 0,
            x2: centerX,
            y2: targetY,
            cx1: centerX,
            cy1: 0,
            cx2: centerX,
            cy2: targetY * 0.5,
            points: [[rootBox.x + rootBox.w, 0], [centerX, 0], [centerX, targetY]],
            branch: i + 1,
            kind: "spine"
          });
        }
        for (var c = 0; c < v.children.length; c++) emitSub(v.children[c], depthOffset);
      })(subRT, 1);
    }

    return { way: "timeline", nodes: nodes, edges: edges, bounds: computeBounds(nodes) };
  }

  function layoutFishbone(tree, opts, hGap, vGap) {
    var measureFn = opts && typeof opts.measure === "function" ? opts.measure : null;
    var rootSz = measureFn ? measureFn(tree, 0) : defaultMeasure(tree, 0, opts);
    var rootBox = {
      id: String(tree.id || "root"),
      node: tree,
      x: 0,
      y: -rootSz.h * 0.5,
      w: rootSz.w,
      h: rootSz.h,
      depth: 0,
      branch: 0,
      parentId: null,
      side: 0,
      folded: Boolean(tree.folded),
      hidden: tree.folded ? countDescendants(tree) : 0
    };
    var nodes = [rootBox];
    var edges = [];
    var rawKids = tree.folded ? [] : (Array.isArray(tree.kids) ? tree.kids : []);
    var spineClear = Math.max(24, vGap * 1.8);
    var cursorTop = -hGap;
    var cursorBot = -hGap;
    var lastAttachX = -hGap * 0.5;

    for (var i = 0; i < rawKids.length; i++) {
      var side = i % 2 === 0 ? -1 : 1;
      var ribNode = rawKids[i];
      var ribSz = measureFn ? measureFn(ribNode, 1) : defaultMeasure(ribNode, 1, opts);
      var subKids = ribNode.folded ? [] : (Array.isArray(ribNode.kids) ? ribNode.kids : []);

      var subLayouts = [];
      var stackH = 0;
      for (var j = 0; j < subKids.length; j++) {
        var rt = buildRT(subKids[j], opts, false, null);
        runRT(rt, Math.max(10, vGap * 0.8));
        var maxW = collectDepthMax(rt, false);
        var colX = [0];
        for (var d = 1; d < maxW.length; d++) colX[d] = colX[d - 1] + maxW[d - 1] + Math.max(18, hGap * 0.65);
        var minY = Infinity;
        var maxY = -Infinity;
        var totalW = 0;
        (function scanSub(v) {
          if (v.pos - v.h * 0.5 < minY) minY = v.pos - v.h * 0.5;
          if (v.pos + v.h * 0.5 > maxY) maxY = v.pos + v.h * 0.5;
          var rightEnd = colX[v.depth] + v.w;
          if (rightEnd > totalW) totalW = rightEnd;
          for (var c = 0; c < v.children.length; c++) scanSub(v.children[c]);
        })(rt);
        var hSpan = maxY - minY;
        subLayouts.push({ rt: rt, colX: colX, minY: minY, maxY: maxY, hSpan: hSpan, totalW: totalW });
        stackH += hSpan + (j > 0 ? vGap : 0);
      }

      var ribH = Math.max(48, stackH + spineClear + 18);
      var slantDX = Math.round(ribH * 0.38);
      var minRelX = -slantDX - ribSz.w * 0.5;

      var yCursor = spineClear;
      for (var j2 = 0; j2 < subLayouts.length; j2++) {
        var sl = subLayouts[j2];
        sl.absTop = yCursor;
        sl.absBot = yCursor + sl.hSpan;
        var farY = sl.absBot;
        var ribAtFar = -slantDX * (farY / ribH);
        sl.anchorRightRel = ribAtFar - 18;
        var subLeftRel = sl.anchorRightRel - sl.totalW;
        if (subLeftRel < minRelX) minRelX = subLeftRel;
        yCursor += sl.hSpan + vGap;
      }

      var maxRelX = Math.max(0, -slantDX + ribSz.w * 0.5);
      var sideCur = side < 0 ? cursorTop : cursorBot;
      var attachX = Math.min(sideCur - maxRelX, lastAttachX - Math.max(28, hGap * 0.9));
      if (side < 0) cursorTop = attachX + minRelX - hGap;
      else cursorBot = attachX + minRelX - hGap;
      lastAttachX = attachX;

      var tipX = attachX - slantDX;
      var tipEdgeY = side * ribH;
      var ribBox = {
        id: String(ribNode.id || ("rib_" + i)),
        node: ribNode,
        x: tipX - ribSz.w * 0.5,
        y: side < 0 ? (tipEdgeY - ribSz.h) : tipEdgeY,
        w: ribSz.w,
        h: ribSz.h,
        depth: 1,
        branch: i + 1,
        parentId: rootBox.id,
        side: side,
        folded: Boolean(ribNode.folded),
        hidden: ribNode.folded ? countDescendants(ribNode) : 0
      };
      nodes.push(ribBox);
      edges.push({
        id: rootBox.id + "->" + ribBox.id,
        from: rootBox.id,
        to: ribBox.id,
        x1: rootBox.x,
        y1: 0,
        x2: tipX,
        y2: tipEdgeY,
        cx1: attachX,
        cy1: 0,
        cx2: (attachX + tipX) * 0.5,
        cy2: tipEdgeY * 0.5,
        points: [[rootBox.x, 0], [attachX, 0], [tipX, tipEdgeY]],
        branch: i + 1,
        kind: "spine"
      });

      for (var j3 = 0; j3 < subLayouts.length; j3++) {
        var sl3 = subLayouts[j3];
        var rightEdgeX = attachX + sl3.anchorRightRel;
        var localMap = {};
        (function emitFishSub(v, depthOffset) {
          var bx = rightEdgeX - sl3.colX[v.depth] - v.w;
          var localY = sl3.absTop + (v.pos - sl3.minY);
          var cy = side * localY;
          var by = cy - v.h * 0.5;
          var box = {
            id: v.id,
            node: v.node,
            x: bx,
            y: by,
            w: v.w,
            h: v.h,
            depth: v.depth + depthOffset,
            branch: i + 1,
            parentId: v.parent ? v.parent.id : ribBox.id,
            side: -1,
            folded: v.folded,
            hidden: v.hidden
          };
          nodes.push(box);
          localMap[box.id] = box;
          if (v.parent) {
            var pb = localMap[v.parent.id];
            edges.push(makeCurveEdge(pb, box, "both"));
          } else {
            var ribAttachX = attachX - slantDX * (Math.abs(cy) / ribH);
            edges.push({
              id: ribBox.id + "->" + box.id,
              from: ribBox.id,
              to: box.id,
              x1: ribAttachX,
              y1: cy,
              x2: box.x + box.w,
              y2: cy,
              cx1: (ribAttachX + box.x + box.w) * 0.5,
              cy1: cy,
              cx2: (ribAttachX + box.x + box.w) * 0.5,
              cy2: cy,
              points: null,
              branch: i + 1,
              kind: "curve"
            });
          }
          for (var c = 0; c < v.children.length; c++) emitFishSub(v.children[c], depthOffset);
        })(sl3.rt, 2);
      }
    }

    return { way: "fishbone", nodes: nodes, edges: edges, bounds: computeBounds(nodes) };
  }

  function layout(tree, opts) {
    if (!tree) return { way: "right", nodes: [], edges: [], bounds: { x: 0, y: 0, w: 0, h: 0 } };
    var o = opts || {};
    var way = WAYS.indexOf(o.way) !== -1 ? o.way : "right";
    var hGap = typeof o.hGap === "number" ? o.hGap : 38;
    var vGap = typeof o.vGap === "number" ? o.vGap : 14;
    if (way === "both") return layoutBoth(tree, o, hGap, vGap);
    if (way === "down" || way === "org") return layoutVertical(tree, o, hGap, vGap, way);
    if (way === "radial") return layoutRadial(tree, o);
    if (way === "timeline") return layoutTimeline(tree, o, hGap, vGap);
    if (way === "fishbone") return layoutFishbone(tree, o, hGap, vGap);
    return layoutHorizontal(tree, o, hGap, vGap);
  }

  function branchBg(branch, isRoot) {
    if (isRoot || branch <= 0) return "var(--barbg)";
    return BRANCH_BG[(branch - 1) % BRANCH_BG.length];
  }

  function branchStroke(branch) {
    if (!branch || branch <= 0) return "var(--line)";
    return BRANCH_STROKE[(branch - 1) % BRANCH_STROKE.length];
  }

  function docOf(tree) {
    var blocks = [];
    var nextId = makeIdGen("b");

    function walk(node, depth) {
      if (!node) return;
      var s = String(node.s || "").trim();
      var tex = String(node.tex || "").trim();
      var id = nextId(node.from && node.from.blockId ? node.from.blockId : node.id);
      var from = node.from ? cloneFrom(node.from, null) : undefined;
      if (from && from.blockId) delete from.blockId;
      var hasFrom = from && Object.keys(from).length > 0;

      if (tex && !s) {
        var mb = { id: id, t: "math", tex: tex };
        if (hasFrom) mb.from = from;
        blocks.push(mb);
      } else {
        var runs = [];
        if (s) runs.push({ s: s });
        if (tex) {
          if (s) runs.push({ s: " " });
          runs.push({ s: tex, m: true });
        }
        var blk;
        if (depth === 0) blk = { id: id, t: "h1", r: runs };
        else if (depth === 1) blk = { id: id, t: "h2", r: runs };
        else if (depth === 2) blk = { id: id, t: "h3", r: runs };
        else blk = { id: id, t: "ul", in: depth - 3, r: runs };
        if (hasFrom) blk.from = from;
        blocks.push(blk);
      }

      var kids = Array.isArray(node.kids) ? node.kids : [];
      for (var i = 0; i < kids.length; i++) walk(kids[i], depth + 1);
    }

    walk(tree, 0);
    return { v: 1, blocks: blocks };
  }

  function itemsOf(lay) {
    if (!lay || !Array.isArray(lay.nodes)) return [];
    var items = [];
    for (var i = 0; i < lay.nodes.length; i++) {
      var n = lay.nodes[i];
      var txt = n.node && n.node.s && n.node.tex
        ? (n.node.s + "\n" + n.node.tex)
        : String((n.node && (n.node.s || n.node.tex)) || "");
      items.push({
        t: "x",
        x: Math.round(n.x),
        y: Math.round(n.y),
        w: Math.round(n.w),
        h: Math.round(n.h),
        text: txt,
        size: n.depth === 0 ? 16 : (n.depth === 1 ? 14 : 13),
        bg: branchBg(n.branch, n.depth === 0),
        c: "var(--ink)"
      });
    }
    var edges = Array.isArray(lay.edges) ? lay.edges : [];
    for (var j = 0; j < edges.length; j++) {
      var e = edges[j];
      var qx = (e.cx1 + e.cx2) * 0.5;
      var qy = (e.cy1 + e.cy2) * 0.5;
      items.push({
        t: "c",
        a: [Math.round(e.x1), Math.round(e.y1)],
        b: [Math.round(e.x2), Math.round(e.y2)],
        q: [Math.round(qx), Math.round(qy)],
        n: [e.from, e.to],
        c: branchStroke(e.branch),
        lw: e.kind === "spine" ? 2 : 1.5,
        e: 0
      });
    }
    return items;
  }

  function toMarkdown(tree) {
    var lines = [];
    function walk(node, depth) {
      if (!node) return;
      var text = String(node.s || "").trim();
      var tex = String(node.tex || "").trim();
      var body = text && tex ? (text + " $" + tex + "$") : (text || ("$" + tex + "$"));
      if (depth === 0) lines.push("# " + body);
      else if (depth === 1) lines.push("\n## " + body);
      else if (depth === 2) lines.push("\n### " + body);
      else lines.push(new Array(depth - 2).join("  ") + "- " + body);
      var kids = Array.isArray(node.kids) ? node.kids : [];
      for (var i = 0; i < kids.length; i++) walk(kids[i], depth + 1);
    }
    walk(tree, 0);
    return lines.join("\n").trim() + "\n";
  }

  function toOPML(tree) {
    function walk(node, pad) {
      var text = String(node.s || node.tex || "").trim();
      var attrs = 'text="' + escXML(text) + '"';
      if (node.tex) attrs += ' tex="' + escXML(node.tex) + '"';
      var kids = Array.isArray(node.kids) ? node.kids : [];
      if (!kids.length) return pad + "<outline " + attrs + "/>";
      var inner = [];
      for (var i = 0; i < kids.length; i++) inner.push(walk(kids[i], pad + "  "));
      return pad + "<outline " + attrs + ">\n" + inner.join("\n") + "\n" + pad + "</outline>";
    }
    var title = escXML(String((tree && (tree.s || tree.tex)) || "Mind Map"));
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<opml version="2.0">\n' +
      "  <head><title>" + title + "</title></head>\n" +
      "  <body>\n" +
      walk(tree, "    ") + "\n" +
      "  </body>\n" +
      "</opml>\n";
  }

  function edgePathD(e) {
    if (e.points && e.points.length >= 2) {
      var segs = ["M " + e.points[0][0].toFixed(1) + " " + e.points[0][1].toFixed(1)];
      for (var i = 1; i < e.points.length; i++) {
        segs.push("L " + e.points[i][0].toFixed(1) + " " + e.points[i][1].toFixed(1));
      }
      return segs.join(" ");
    }
    return "M " + e.x1.toFixed(1) + " " + e.y1.toFixed(1) +
      " C " + e.cx1.toFixed(1) + " " + e.cy1.toFixed(1) + ", " +
      e.cx2.toFixed(1) + " " + e.cy2.toFixed(1) + ", " +
      e.x2.toFixed(1) + " " + e.y2.toFixed(1);
  }

  function wrapLines(text, maxW, fontSize) {
    var inner = Math.max(40, maxW - 24);
    var charPx = fontSize * 0.56;
    var rawLines = String(text || "").split("\n");
    var out = [];
    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i];
      if (!line) {
        out.push("");
        continue;
      }
      var cur = "";
      var curW = 0;
      for (var j = 0; j < line.length; j++) {
        var cw = (isCJK(line[j]) ? 1.8 : 1) * charPx;
        if (curW + cw > inner && cur) {
          out.push(cur);
          cur = line[j];
          curW = cw;
        } else {
          cur += line[j];
          curW += cw;
        }
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : [""];
  }

  function themeStyleBlock(theme) {
    if (!theme || typeof theme !== "object") return "";
    var decls = [];
    for (var i = 0; i < THEME_VARS.length; i++) {
      var k = THEME_VARS[i];
      if (theme[k]) decls.push(k + ":" + theme[k]);
    }
    return decls.length ? ":root{" + decls.join(";") + "}" : "";
  }

  function toSVG(treeOrLayout, opts) {
    var o = opts || {};
    var lay = treeOrLayout && Array.isArray(treeOrLayout.nodes) ? treeOrLayout : layout(treeOrLayout, o);
    var pad = typeof o.pad === "number" ? o.pad : 32;
    var b = lay.bounds;
    var vx = Math.floor(b.x - pad);
    var vy = Math.floor(b.y - pad);
    var vw = Math.max(120, Math.ceil(b.w + pad * 2));
    var vh = Math.max(80, Math.ceil(b.h + pad * 2));
    var parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vx + " " + vy + " " + vw + " " + vh + '" width="' + vw + '" height="' + vh + '">');
    var style = themeStyleBlock(o.theme) +
      "svg{background:var(--bg);font-family:system-ui,-apple-system,Segoe UI,sans-serif}" +
      "text{fill:var(--ink)}" +
      ".e{fill:none;stroke-linecap:round;stroke-linejoin:round}";
    parts.push("<style>" + style + "</style>");
    parts.push('<rect x="' + vx + '" y="' + vy + '" width="' + vw + '" height="' + vh + '" fill="var(--bg)"/>');

    for (var i = 0; i < lay.edges.length; i++) {
      var e = lay.edges[i];
      parts.push('<path class="e" d="' + edgePathD(e) + '" stroke="' + branchStroke(e.branch) + '" stroke-width="' + (e.kind === "spine" ? 2 : 1.5) + '"/>');
    }

    for (var j = 0; j < lay.nodes.length; j++) {
      var n = lay.nodes[j];
      var isRoot = n.depth === 0;
      var fs = isRoot ? 16 : (n.depth === 1 ? 14 : 13);
      var fill = branchBg(n.branch, isRoot);
      var stroke = isRoot ? "var(--accent)" : branchStroke(n.branch);
      parts.push('<rect x="' + n.x.toFixed(1) + '" y="' + n.y.toFixed(1) + '" width="' + n.w.toFixed(1) + '" height="' + n.h.toFixed(1) + '" rx="' + (isRoot ? 10 : 7) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (isRoot ? 1.8 : 1.1) + '"/>');
      var text = n.node.s && n.node.tex ? (n.node.s + "\n" + n.node.tex) : (n.node.s || n.node.tex || "");
      var lines = wrapLines(text, n.w, fs);
      var lh = Math.round(fs * 1.35);
      var startY = n.y + (n.h - lines.length * lh) * 0.5 + fs * 0.85;
      parts.push('<text x="' + (n.x + n.w * 0.5).toFixed(1) + '" font-size="' + fs + '" font-weight="' + (isRoot ? 600 : 400) + '" text-anchor="middle">');
      for (var l = 0; l < lines.length; l++) {
        parts.push('<tspan x="' + (n.x + n.w * 0.5).toFixed(1) + '" y="' + (startY + l * lh).toFixed(1) + '">' + escXML(lines[l]) + "</tspan>");
      }
      parts.push("</text>");
    }

    parts.push("</svg>");
    return parts.join("");
  }

  function parseDelimited(text, delim) {
    var rows = [];
    var row = [];
    var cell = "";
    var inQuote = false;
    var s = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQuote) {
        if (ch === '"') {
          if (s[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            inQuote = false;
          }
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"' && cell === "") {
          inQuote = true;
        } else if (ch === delim) {
          row.push(cell);
          cell = "";
        } else if (ch === "\n") {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = "";
        } else {
          cell += ch;
        }
      }
    }
    if (cell !== "" || row.length) {
      row.push(cell);
      rows.push(row);
    }
    while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0].trim() === "") {
      rows.pop();
    }
    if (!rows.length) return { head: [], rows: [] };
    var head = rows[0].map(function (c) { return String(c).trim(); });
    var body = [];
    for (var r = 1; r < rows.length; r++) {
      var cur = [];
      for (var c = 0; c < head.length; c++) cur.push(rows[r][c] !== undefined ? String(rows[r][c]).trim() : "");
      body.push(cur);
    }
    return { head: head, rows: body };
  }

  function parseCSV(text) {
    return parseDelimited(text, ",");
  }

  function parseTSV(text) {
    return parseDelimited(text, "\t");
  }

  function serializeDelimited(table, delim) {
    var head = Array.isArray(table && table.head) ? table.head : [];
    var rows = Array.isArray(table && table.rows) ? table.rows : [];
    var all = head.length ? [head].concat(rows) : rows;
    var lines = [];
    for (var i = 0; i < all.length; i++) {
      var cells = [];
      for (var j = 0; j < all[i].length; j++) {
        var v = String(all[i][j] == null ? "" : all[i][j]);
        if (delim === "\t") {
          if (v.indexOf("\t") !== -1 || v.indexOf("\n") !== -1 || v.indexOf('"') !== -1) {
            v = '"' + v.replace(/"/g, '""') + '"';
          }
        } else if (v.indexOf(delim) !== -1 || v.indexOf('"') !== -1 || v.indexOf("\n") !== -1) {
          v = '"' + v.replace(/"/g, '""') + '"';
        }
        cells.push(v);
      }
      lines.push(cells.join(delim));
    }
    return lines.join("\n");
  }

  function toCSV(table) {
    return serializeDelimited(table, ",");
  }

  function toTSV(table) {
    return serializeDelimited(table, "\t");
  }

  function parseMarkdownPipeTable(lines) {
    var pipeLines = lines.filter(function (l) { return l.indexOf("|") !== -1; });
    if (pipeLines.length < 2) return null;
    function splitRow(l) {
      return l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(function (c) { return c.trim(); });
    }
    var sepIdx = -1;
    for (var i = 1; i < Math.min(pipeLines.length, 3); i++) {
      if (/^[\s|:\-]+$/.test(pipeLines[i]) && pipeLines[i].indexOf("-") !== -1) {
        sepIdx = i;
        break;
      }
    }
    if (sepIdx === -1) return null;
    var head = splitRow(pipeLines[sepIdx - 1]);
    var rows = [];
    for (var r = sepIdx + 1; r < pipeLines.length; r++) {
      var cells = splitRow(pipeLines[r]);
      if (cells.length) {
        while (cells.length < head.length) cells.push("");
        rows.push(cells.slice(0, head.length));
      }
    }
    return rows.length ? { head: head, rows: rows, why: "Parsed Markdown table", kind: "table" } : null;
  }

  function parseSpaceAlignedTable(lines) {
    if (lines.length < 2) return null;
    var split = lines.map(function (l) { return l.trim().split(/\s{2,}/); });
    var cols = split[0].length;
    if (cols < 2) return null;
    var matching = 0;
    for (var i = 1; i < split.length; i++) {
      if (split[i].length === cols) matching++;
    }
    if (matching < Math.max(1, Math.floor((split.length - 1) * 0.75))) return null;
    var rows = [];
    for (var r = 1; r < split.length; r++) {
      if (split[r].length >= 2) {
        var row = split[r].slice(0, cols);
        while (row.length < cols) row.push("");
        rows.push(row);
      }
    }
    return rows.length ? { head: split[0], rows: rows, why: "Parsed aligned columns", kind: "table" } : null;
  }

  function textToBlocks(text) {
    var lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    var blocks = [];
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var trimmed = raw.trim();
      if (!trimmed) continue;
      var indent = Math.floor((raw.length - raw.replace(/^\s+/, "").length) / 2);
      var hm = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (hm) {
        blocks.push({ id: "p" + i, t: "h" + hm[1].length, r: [{ s: hm[2].trim() }] });
        continue;
      }
      var ulm = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulm) {
        blocks.push({ id: "p" + i, t: "ul", in: indent, r: [{ s: ulm[1].trim() }] });
        continue;
      }
      var olm = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (olm) {
        blocks.push({ id: "p" + i, t: "ol", in: indent, r: [{ s: trimmed }] });
        continue;
      }
      blocks.push({ id: "p" + i, t: "p", r: [{ s: trimmed }] });
    }
    return blocks;
  }

  function detectThingsProperties(blocks) {
    var items = [];
    var current = null;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var txt = blockText(b).trim();
      if (!txt) continue;
      if (b.t === "h2" || b.t === "h3") {
        current = { name: txt, props: {} };
        items.push(current);
        continue;
      }
      var inlineMatch = txt.match(/^([^:：\-—]{1,30}?)\s*[:：\-—]\s*(.+)$/);
      if (inlineMatch && /[,;，；]/.test(inlineMatch[2])) {
        var pairs = inlineMatch[2].split(/[,;，；]/);
        var props = {};
        var hits = 0;
        for (var p = 0; p < pairs.length; p++) {
          var pm = pairs[p].trim().match(/^([^:：=]+?)\s*(?:[:：=]|(?:\s+(?=[+-]?\d|NT\$|US\$|\$)))\s*(.+)$/);
          if (pm && pm[1].trim().length <= 24) {
            props[pm[1].trim()] = pm[2].trim();
            hits++;
          }
        }
        if (hits >= 2) {
          items.push({ name: inlineMatch[1].trim(), props: props });
          current = null;
          continue;
        }
      }
      if (current) {
        var kv = splitTerm(txt);
        if (kv) current.props[kv.term] = kv.def;
      }
    }
    var valid = items.filter(function (it) { return Object.keys(it.props).length >= 2; });
    if (valid.length < 2) return null;
    var propKeys = [];
    var seen = {};
    for (var v = 0; v < valid.length; v++) {
      var keys = Object.keys(valid[v].props);
      for (var k = 0; k < keys.length; k++) {
        if (!seen[keys[k]]) {
          seen[keys[k]] = true;
          propKeys.push(keys[k]);
        }
      }
    }
    if (propKeys.length < 2) return null;
    var shared = 0;
    for (var pk = 0; pk < propKeys.length; pk++) {
      var cnt = 0;
      for (var v2 = 0; v2 < valid.length; v2++) {
        if (valid[v2].props[propKeys[pk]] !== undefined) cnt++;
      }
      if (cnt >= 2) shared++;
    }
    if (shared < 1) return null;
    var rows = valid.map(function (it) {
      var r = [it.name];
      for (var c = 0; c < propKeys.length; c++) r.push(it.props[propKeys[c]] || "");
      return r;
    });
    return {
      head: ["Item"].concat(propKeys),
      rows: rows,
      why: "Compared " + valid.length + " items across " + propKeys.length + " properties",
      kind: "compare"
    };
  }

  function detectProsCons(blocks) {
    var pros = [];
    var cons = [];
    var mode = "";
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var txt = blockText(b).trim();
      if (!txt) continue;
      if (PRO_HEAD_RE.test(txt.replace(/[:：]+$/, ""))) {
        mode = "pro";
        continue;
      }
      if (CON_HEAD_RE.test(txt.replace(/[:：]+$/, ""))) {
        mode = "con";
        continue;
      }
      var pm = txt.match(PRO_LINE_RE);
      if (pm) {
        pros.push(pm[1].trim());
        continue;
      }
      var cm = txt.match(CON_LINE_RE);
      if (cm) {
        cons.push(cm[1].trim());
        continue;
      }
      if (b.t === "h1" || b.t === "h2" || b.t === "h3") {
        mode = "";
        continue;
      }
      if (mode === "pro") pros.push(txt);
      else if (mode === "con") cons.push(txt);
    }
    if (!pros.length || !cons.length) return null;
    var n = Math.max(pros.length, cons.length);
    var rows = [];
    for (var r = 0; r < n; r++) rows.push([pros[r] || "", cons[r] || ""]);
    return { head: ["Pros", "Cons"], rows: rows, why: "Paired pros and cons", kind: "proscons" };
  }

  function detectDatesEvents(blocks) {
    var rows = [];
    for (var i = 0; i < blocks.length; i++) {
      var txt = blockText(blocks[i]).trim();
      if (!txt) continue;
      var m = txt.match(DATE_RE);
      if (m && m[1] && m[2]) {
        rows.push([m[1].trim(), m[2].trim()]);
      }
    }
    if (rows.length < 2) return null;
    return { head: ["Date", "Event"], rows: rows, why: "Extracted dates and events", kind: "timeline" };
  }

  function detectSteps(blocks) {
    var rows = [];
    var hasDetail = false;
    var olCount = 0;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var txt = blockText(b).trim();
      if (!txt) continue;
      var m = txt.match(STEP_RE);
      if (m) {
        var stepNum = m[1] || m[2] || m[3] || String(rows.length + 1);
        var rest = m[4].trim();
        var sp = splitTerm(rest);
        if (sp) {
          hasDetail = true;
          rows.push([String(stepNum), sp.term, sp.def]);
        } else {
          rows.push([String(stepNum), rest, ""]);
        }
      } else if (b.t === "ol") {
        olCount++;
        var sp2 = splitTerm(txt);
        if (sp2) {
          hasDetail = true;
          rows.push([String(olCount), sp2.term, sp2.def]);
        } else {
          rows.push([String(olCount), txt, ""]);
        }
      }
    }
    if (rows.length < 2) return null;
    if (!hasDetail) {
      return {
        head: ["Step", "Action"],
        rows: rows.map(function (r) { return [r[0], r[1]]; }),
        why: "Extracted sequential steps",
        kind: "steps"
      };
    }
    return { head: ["Step", "Action", "Detail"], rows: rows, why: "Extracted sequential steps with details", kind: "steps" };
  }

  function detectTermsMeanings(blocks) {
    var rows = [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.t === "h1" || b.t === "h2" || b.t === "h3") continue;
      var txt = blockText(b).trim();
      if (!txt) continue;
      var sp = splitTerm(txt);
      if (sp) {
        rows.push([sp.term, sp.def]);
        continue;
      }
      var bolds = blockBoldTerms(b);
      if (bolds.length === 1 && txt.indexOf(bolds[0]) === 0) {
        var def = txt.slice(bolds[0].length).replace(/^[\s:：\-—]+/, "").trim();
        if (def) rows.push([bolds[0], def]);
      }
    }
    if (rows.length < 2) return null;
    return { head: ["Term", "Meaning"], rows: rows, why: "Extracted terms and meanings", kind: "glossary" };
  }

  function tableOf(input) {
    if (!input) return null;
    if (typeof input === "string") {
      var raw = input.trim();
      if (!raw) return null;
      var lines = raw.replace(/\r\n/g, "\n").split("\n").filter(function (l) { return l.trim().length > 0; });
      var md = parseMarkdownPipeTable(lines);
      if (md) return md;
      var tabLines = lines.filter(function (l) { return l.indexOf("\t") !== -1; });
      if (tabLines.length >= 2 && tabLines.length >= Math.floor(lines.length * 0.7)) {
        var tsv = parseTSV(raw);
        if (tsv.head.length >= 2 && tsv.rows.length >= 1) {
          return { head: tsv.head, rows: tsv.rows, why: "Parsed TSV data", kind: "table" };
        }
      }
      var commaLines = lines.filter(function (l) { return l.indexOf(",") !== -1; });
      if (commaLines.length >= 2 && commaLines.length === lines.length) {
        var csv = parseCSV(raw);
        var consistent = csv.head.length >= 2 && csv.rows.length >= 1;
        if (consistent) {
          var firstComma = (lines[0].match(/,/g) || []).length;
          var sameCols = true;
          for (var ci = 1; ci < lines.length; ci++) {
            if (Math.abs((lines[ci].match(/,/g) || []).length - firstComma) > 1) sameCols = false;
          }
          if (sameCols) return { head: csv.head, rows: csv.rows, why: "Parsed CSV data", kind: "table" };
        }
      }
      var aligned = parseSpaceAlignedTable(lines);
      if (aligned) return aligned;
      return tableOf(textToBlocks(raw));
    }

    var blocks = Array.isArray(input) ? input : (Array.isArray(input.blocks) ? input.blocks : []);
    if (!blocks.length) return null;

    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i] && blocks[i].t === "table" && Array.isArray(blocks[i].rows) && blocks[i].rows.length) {
        var tb = blocks[i];
        var head = Array.isArray(tb.head) ? tb.head.map(String) : (tb.head === true ? tb.rows[0].map(String) : tb.rows[0].map(function (_x, idx) { return "Col " + (idx + 1); }));
        var body = tb.head === true ? tb.rows.slice(1) : tb.rows.slice();
        return {
          head: head,
          rows: body.map(function (r) { return r.map(function (c) { return String(c == null ? "" : c); }); }),
          why: "Extracted existing table block",
          kind: "table"
        };
      }
    }

    return detectThingsProperties(blocks) ||
      detectProsCons(blocks) ||
      detectDatesEvents(blocks) ||
      detectSteps(blocks) ||
      detectTermsMeanings(blocks) ||
      null;
  }

  function validateTable(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (!Array.isArray(raw.head) || !raw.head.length || !Array.isArray(raw.rows)) return null;
    var head = raw.head.map(function (h) { return String(h == null ? "" : h).trim(); });
    if (!head.some(Boolean)) return null;
    var rows = [];
    for (var i = 0; i < raw.rows.length; i++) {
      if (!Array.isArray(raw.rows[i])) return null;
      var row = [];
      for (var j = 0; j < head.length; j++) {
        row.push(raw.rows[i][j] !== undefined && raw.rows[i][j] !== null ? String(raw.rows[i][j]).trim() : "");
      }
      rows.push(row);
    }
    var why = typeof raw.why === "string" && raw.why.trim() ? raw.why.trim() : "Structured by model";
    return { head: head, rows: rows, why: why, kind: "table" };
  }

  async function tableByModel(input, ask) {
    var fallback = tableOf(input);
    if (typeof ask !== "function") return fallback;
    var text = typeof input === "string"
      ? input
      : (Array.isArray(input) ? input : (input && Array.isArray(input.blocks) ? input.blocks : []))
        .map(function (b) { return blockText(b).trim(); }).filter(Boolean).join("\n");
    var prompt = "Extract a concise comparison table JSON matching schema with head, rows, why.\n" + text.slice(0, 6000);
    try {
      var res = await ask(prompt, TABLE_SCHEMA);
      if (typeof res === "string") res = JSON.parse(stripCodeFence(res));
      var ok = validateTable(res);
      return ok || fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function parseNumericCell(str) {
    var s = String(str == null ? "" : str).trim();
    if (!s) return null;
    var m = s.match(UNIT_NUM_RE);
    if (!m) return null;
    var pre = m[1] || "";
    var numStr = m[2].replace(/,/g, "");
    var suf = m[3] || "";
    var val = Number(numStr);
    if (!isFinite(val)) return null;
    var dot = numStr.indexOf(".");
    var dec = dot === -1 ? 0 : (numStr.length - dot - 1);
    return { val: val, unit: pre || suf, dec: dec, raw: numStr };
  }

  function tidy(table, opts) {
    if (!table || !Array.isArray(table.head)) return { head: [], rows: [], why: "", align: [], units: [], decimals: [] };
    var o = opts || {};
    var origHead = table.head.map(function (h) { return String(h == null ? "" : h).trim(); });
    var origRows = Array.isArray(table.rows) ? table.rows : [];
    var colCount = origHead.length;
    for (var r0 = 0; r0 < origRows.length; r0++) {
      if (origRows[r0].length > colCount) colCount = origRows[r0].length;
    }

    var normHead = [];
    for (var c0 = 0; c0 < colCount; c0++) normHead.push(origHead[c0] || "");
    var normRows = origRows.map(function (r) {
      var out = [];
      for (var c = 0; c < colCount; c++) out.push(String(r[c] == null ? "" : r[c]).trim());
      return out;
    });

    var keepCols = [];
    for (var c1 = 0; c1 < colCount; c1++) {
      var hasVal = false;
      for (var r1 = 0; r1 < normRows.length; r1++) {
        if (normRows[r1][c1] !== "") {
          hasVal = true;
          break;
        }
      }
      if (hasVal || (!normRows.length && normHead[c1] !== "")) keepCols.push(c1);
    }

    var head = keepCols.map(function (idx) { return normHead[idx]; });
    var rows = normRows.map(function (r) { return keepCols.map(function (idx) { return r[idx]; }); });
    var units = [];
    var align = [];
    var decimals = [];

    for (var j = 0; j < head.length; j++) {
      var parsed = [];
      var nonEmpty = 0;
      var numCount = 0;
      var unitCounts = {};
      var maxDec = 0;
      for (var i = 0; i < rows.length; i++) {
        var cell = rows[i][j];
        if (!cell) {
          parsed.push(null);
          continue;
        }
        nonEmpty++;
        var p = parseNumericCell(cell);
        parsed.push(p);
        if (p) {
          numCount++;
          if (p.dec > maxDec) maxDec = p.dec;
          if (p.unit) unitCounts[p.unit] = (unitCounts[p.unit] || 0) + 1;
        }
      }

      var isNumCol = nonEmpty > 0 && numCount === nonEmpty;
      var dominantUnit = "";
      var uKeys = Object.keys(unitCounts);
      if (isNumCol && uKeys.length === 1 && unitCounts[uKeys[0]] >= Math.max(1, Math.ceil(nonEmpty * 0.7))) {
        dominantUnit = uKeys[0];
      }

      if (dominantUnit && head[j].indexOf(dominantUnit) === -1) {
        head[j] = head[j] ? (head[j] + " (" + dominantUnit + ")") : dominantUnit;
      }

      units.push(dominantUnit);
      align.push(isNumCol ? "decimal" : "left");
      decimals.push(isNumCol ? Math.min(6, maxDec) : 0);

      if (isNumCol) {
        var dec = Math.min(6, maxDec);
        for (var i2 = 0; i2 < rows.length; i2++) {
          if (parsed[i2]) {
            rows[i2][j] = dec > 0 ? parsed[i2].val.toFixed(dec) : String(parsed[i2].val);
          }
        }
      }
    }

    var result = {
      head: head,
      rows: rows,
      why: table.why || "",
      kind: table.kind || "table",
      align: align,
      units: units,
      decimals: decimals
    };
    if (o.sort !== undefined) result = sortTable(result, o.sort, o.dir || "asc");
    if (o.transpose) result = transposeTable(result);
    return result;
  }

  function resolveColIndex(table, col) {
    if (typeof col === "number") return col >= 0 && col < table.head.length ? col : -1;
    var target = String(col || "").trim().toLowerCase();
    for (var i = 0; i < table.head.length; i++) {
      var h = String(table.head[i] || "").trim().toLowerCase();
      if (h === target || h.replace(/\s*\([^)]+\)\s*$/, "") === target) return i;
    }
    return -1;
  }

  function sortTable(table, col, dir) {
    var idx = resolveColIndex(table, col);
    if (idx === -1) return table;
    var mul = dir === "desc" ? -1 : 1;
    var decorated = table.rows.map(function (r, i) {
      var p = parseNumericCell(r[idx]);
      return { r: r, i: i, raw: String(r[idx] || ""), num: p ? p.val : NaN };
    });
    var allNum = decorated.every(function (d) { return d.raw === "" || !isNaN(d.num); });
    decorated.sort(function (a, b) {
      if (a.raw === "" && b.raw === "") return a.i - b.i;
      if (a.raw === "") return 1;
      if (b.raw === "") return -1;
      if (allNum) return a.num === b.num ? (a.i - b.i) : (a.num - b.num) * mul;
      var cmp = a.raw.localeCompare(b.raw, undefined, { numeric: true });
      return cmp === 0 ? (a.i - b.i) : cmp * mul;
    });
    return Object.assign({}, table, { rows: decorated.map(function (d) { return d.r.slice(); }) });
  }

  function aggregateTable(table) {
    var head = Array.isArray(table && table.head) ? table.head : [];
    var rows = Array.isArray(table && table.rows) ? table.rows : [];
    var stats = [];
    for (var c = 0; c < head.length; c++) {
      var count = 0;
      var numCount = 0;
      var sum = 0;
      var min = Infinity;
      var max = -Infinity;
      for (var r = 0; r < rows.length; r++) {
        var v = String(rows[r][c] == null ? "" : rows[r][c]).trim();
        if (!v) continue;
        count++;
        var p = parseNumericCell(v);
        if (p) {
          numCount++;
          sum += p.val;
          if (p.val < min) min = p.val;
          if (p.val > max) max = p.val;
        }
      }
      stats.push({
        col: head[c],
        count: count,
        numericCount: numCount,
        sum: numCount ? Number(sum.toFixed(6)) : null,
        mean: numCount ? Number((sum / numCount).toFixed(6)) : null,
        min: numCount ? min : null,
        max: numCount ? max : null
      });
    }
    return stats;
  }

  function sumCol(table, col) {
    var idx = resolveColIndex(table, col);
    if (idx === -1) return null;
    return aggregateTable(table)[idx].sum;
  }

  function meanCol(table, col) {
    var idx = resolveColIndex(table, col);
    if (idx === -1) return null;
    return aggregateTable(table)[idx].mean;
  }

  function countCol(table, col) {
    var idx = resolveColIndex(table, col);
    if (idx === -1) return 0;
    return aggregateTable(table)[idx].count;
  }

  function transposeTable(table) {
    var head = Array.isArray(table && table.head) ? table.head : [];
    var rows = Array.isArray(table && table.rows) ? table.rows : [];
    if (!head.length) return { head: [], rows: [], why: table.why || "" };
    var matrix = [head].concat(rows);
    var tHead = matrix.map(function (r) { return String(r[0] == null ? "" : r[0]); });
    var tRows = [];
    for (var c = 1; c < head.length; c++) {
      var nr = [];
      for (var r = 0; r < matrix.length; r++) nr.push(String(matrix[r][c] == null ? "" : matrix[r][c]));
      tRows.push(nr);
    }
    return { head: tHead, rows: tRows, why: table.why || "", kind: table.kind || "table" };
  }

  function joinTables(left, right, key, opts) {
    var o = opts || {};
    var type = o.type || "inner";
    var lk = typeof key === "object" && key ? key.left : key;
    var rk = typeof key === "object" && key ? key.right : key;
    var li = resolveColIndex(left, lk);
    var ri = resolveColIndex(right, rk);
    if (li === -1 || ri === -1) return null;

    var rightCols = [];
    var head = left.head.slice();
    var headSet = {};
    for (var h = 0; h < head.length; h++) headSet[head[h]] = true;
    for (var rc = 0; rc < right.head.length; rc++) {
      if (rc === ri) continue;
      rightCols.push(rc);
      var name = right.head[rc];
      if (headSet[name]) name = name + "_2";
      headSet[name] = true;
      head.push(name);
    }

    var rightIndex = {};
    var rightMatched = {};
    for (var j = 0; j < right.rows.length; j++) {
      var kv = String(right.rows[j][ri] == null ? "" : right.rows[j][ri]).trim();
      if (!rightIndex[kv]) rightIndex[kv] = [];
      rightIndex[kv].push(j);
    }

    var rows = [];
    for (var i = 0; i < left.rows.length; i++) {
      var lRow = left.rows[i];
      var lKey = String(lRow[li] == null ? "" : lRow[li]).trim();
      var matches = rightIndex[lKey];
      if (matches && matches.length) {
        for (var m = 0; m < matches.length; m++) {
          var rIdx = matches[m];
          rightMatched[rIdx] = true;
          var merged = lRow.slice();
          for (var c = 0; c < rightCols.length; c++) merged.push(right.rows[rIdx][rightCols[c]] || "");
          rows.push(merged);
        }
      } else if (type === "left" || type === "outer") {
        var padded = lRow.slice();
        for (var p = 0; p < rightCols.length; p++) padded.push("");
        rows.push(padded);
      }
    }

    if (type === "outer") {
      for (var j2 = 0; j2 < right.rows.length; j2++) {
        if (rightMatched[j2]) continue;
        var outRow = [];
        for (var lc = 0; lc < left.head.length; lc++) {
          outRow.push(lc === li ? (right.rows[j2][ri] || "") : "");
        }
        for (var c2 = 0; c2 < rightCols.length; c2++) outRow.push(right.rows[j2][rightCols[c2]] || "");
        rows.push(outRow);
      }
    }

    return { head: head, rows: rows, why: "Joined on " + left.head[li], kind: "table" };
  }

  function looksLikeDateCell(str) {
    var s = String(str || "").trim();
    return /^(?:\d{4}[-\/.年]\d{1,2}(?:[-\/.月]\d{1,2}日?)?|\d{4}年|Q[1-4]\s*\d{4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s*\d{0,4}|\d{1,2}:\d{2}|Day\s*\d+|第\s*\d+\s*[天日週月年])$/i.test(s);
  }

  function suggestChart(table) {
    if (!table || !Array.isArray(table.head) || !Array.isArray(table.rows) || !table.rows.length) {
      return { type: "none", x: -1, ys: [], reason: "No data rows" };
    }
    var dateCols = [];
    var numCols = [];
    var catCols = [];
    for (var c = 0; c < table.head.length; c++) {
      var nonEmpty = 0;
      var nums = 0;
      var dates = 0;
      for (var r = 0; r < table.rows.length; r++) {
        var v = String(table.rows[r][c] == null ? "" : table.rows[r][c]).trim();
        if (!v) continue;
        nonEmpty++;
        if (looksLikeDateCell(v)) dates++;
        else if (parseNumericCell(v)) nums++;
      }
      if (!nonEmpty) continue;
      if (dates === nonEmpty) dateCols.push(c);
      else if (nums === nonEmpty) numCols.push(c);
      else catCols.push(c);
    }

    if (!numCols.length) return { type: "none", x: -1, ys: [], reason: "No numeric columns" };
    if (dateCols.length) {
      return { type: "line", x: dateCols[0], ys: numCols.slice(0, 4), reason: "Time series over numeric values" };
    }
    if (numCols.length >= 2 && !catCols.length) {
      return { type: "scatter", x: numCols[0], ys: [numCols[1]], reason: "Two numeric variables" };
    }
    if (catCols.length) {
      return { type: "bar", x: catCols[0], ys: numCols.slice(0, 4), reason: "Categories against numeric values" };
    }
    return { type: "bar", x: 0, ys: numCols.slice(0, 4), reason: "Numeric distribution" };
  }

  function niceTicks(minV, maxV, count) {
    var span = maxV - minV;
    if (span <= 0) {
      maxV = minV + 1;
      span = 1;
    }
    var step0 = span / Math.max(2, count || 4);
    var mag = Math.pow(10, Math.floor(Math.log10(step0)));
    var norm = step0 / mag;
    var step = norm <= 1 ? mag : (norm <= 2 ? 2 * mag : (norm <= 5 ? 5 * mag : 10 * mag));
    var lo = Math.floor(minV / step) * step;
    var hi = Math.ceil(maxV / step) * step;
    var ticks = [];
    for (var v = lo; v <= hi + step * 0.5; v += step) ticks.push(Number(v.toFixed(6)));
    return { lo: lo, hi: hi, ticks: ticks };
  }

  function chartSVG(table, specOrOpts) {
    var spec = specOrOpts && specOrOpts.type ? specOrOpts : suggestChart(table);
    var opts = specOrOpts || {};
    var type = spec.type;
    var W = opts.width || 560;
    var H = opts.height || 300;
    if (type === "none" || !spec.ys || !spec.ys.length) {
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '"><rect width="' + W + '" height="' + H + '" fill="var(--bg)"/></svg>';
    }

    var padL = 56;
    var padR = 24;
    var padT = 28;
    var padB = 46;
    var pw = W - padL - padR;
    var ph = H - padT - padB;
    var rows = table.rows;
    var ys = spec.ys;
    var xCol = spec.x;

    var parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '">');
    var style = themeStyleBlock(opts.theme) +
      "svg{background:var(--bg);font-family:system-ui,-apple-system,Segoe UI,sans-serif}" +
      ".ax{stroke:var(--line);stroke-width:1}" +
      ".gr{stroke:var(--line);stroke-width:0.6;stroke-dasharray:3 3}" +
      ".lb{fill:var(--dim);font-size:11px}" +
      ".lg{fill:var(--ink);font-size:11px}";
    parts.push("<style>" + style + "</style>");
    parts.push('<rect width="' + W + '" height="' + H + '" fill="var(--bg)"/>');

    var yVals = [];
    for (var r = 0; r < rows.length; r++) {
      for (var s = 0; s < ys.length; s++) {
        var py = parseNumericCell(rows[r][ys[s]]);
        if (py) yVals.push(py.val);
      }
    }
    var yMin = type === "bar" ? Math.min(0, Math.min.apply(null, yVals)) : Math.min.apply(null, yVals);
    var yMax = Math.max.apply(null, yVals);
    if (!isFinite(yMin)) yMin = 0;
    if (!isFinite(yMax)) yMax = 1;
    var yScale = niceTicks(yMin, yMax, 4);

    function mapY(v) {
      return padT + ph - ((v - yScale.lo) / (yScale.hi - yScale.lo || 1)) * ph;
    }

    for (var ti = 0; ti < yScale.ticks.length; ti++) {
      var tv = yScale.ticks[ti];
      var ty = mapY(tv);
      parts.push('<line class="gr" x1="' + padL + '" y1="' + ty.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ty.toFixed(1) + '"/>');
      parts.push('<text class="lb" x="' + (padL - 8) + '" y="' + (ty + 4).toFixed(1) + '" text-anchor="end">' + escXML(String(tv)) + "</text>");
    }
    parts.push('<line class="ax" x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (padT + ph) + '"/>');
    parts.push('<line class="ax" x1="' + padL + '" y1="' + (padT + ph) + '" x2="' + (W - padR) + '" y2="' + (padT + ph) + '"/>');

    if (type === "scatter") {
      var xVals = [];
      for (var r2 = 0; r2 < rows.length; r2++) {
        var px = parseNumericCell(rows[r2][xCol]);
        if (px) xVals.push(px.val);
      }
      var xScale = niceTicks(Math.min.apply(null, xVals), Math.max.apply(null, xVals), 4);
      function mapX(v) {
        return padL + ((v - xScale.lo) / (xScale.hi - xScale.lo || 1)) * pw;
      }
      for (var xi = 0; xi < xScale.ticks.length; xi++) {
        var xv = xScale.ticks[xi];
        var tx = mapX(xv);
        parts.push('<text class="lb" x="' + tx.toFixed(1) + '" y="' + (padT + ph + 18) + '" text-anchor="middle">' + escXML(String(xv)) + "</text>");
      }
      for (var r3 = 0; r3 < rows.length; r3++) {
        var pxs = parseNumericCell(rows[r3][xCol]);
        var pys = parseNumericCell(rows[r3][ys[0]]);
        if (pxs && pys) {
          parts.push('<circle cx="' + mapX(pxs.val).toFixed(1) + '" cy="' + mapY(pys.val).toFixed(1) + '" r="4.5" fill="' + SERIES_COLOR[0] + '"/>');
        }
      }
    } else if (type === "line") {
      var stepX = rows.length > 1 ? (pw / (rows.length - 1)) : 0;
      for (var s2 = 0; s2 < ys.length; s2++) {
        var pts = [];
        var col = SERIES_COLOR[s2 % SERIES_COLOR.length];
        for (var r4 = 0; r4 < rows.length; r4++) {
          var pyl = parseNumericCell(rows[r4][ys[s2]]);
          if (!pyl) continue;
          var lx = rows.length === 1 ? (padL + pw * 0.5) : (padL + r4 * stepX);
          var ly = mapY(pyl.val);
          pts.push(lx.toFixed(1) + "," + ly.toFixed(1));
        }
        if (pts.length) {
          parts.push('<polyline fill="none" stroke="' + col + '" stroke-width="2" points="' + pts.join(" ") + '"/>');
          for (var p2 = 0; p2 < pts.length; p2++) {
            var xy = pts[p2].split(",");
            parts.push('<circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="3.2" fill="' + col + '"/>');
          }
        }
      }
      var labelStride = Math.max(1, Math.ceil(rows.length / 8));
      for (var r5 = 0; r5 < rows.length; r5 += labelStride) {
        var lx2 = rows.length === 1 ? (padL + pw * 0.5) : (padL + r5 * stepX);
        var xl = shortenCore(String(rows[r5][xCol] || (r5 + 1)), 12);
        parts.push('<text class="lb" x="' + lx2.toFixed(1) + '" y="' + (padT + ph + 18) + '" text-anchor="middle">' + escXML(xl) + "</text>");
      }
    } else {
      var groupW = pw / Math.max(1, rows.length);
      var innerW = groupW * 0.72;
      var barW = Math.max(4, innerW / ys.length - 2);
      var baseY = mapY(0);
      for (var r6 = 0; r6 < rows.length; r6++) {
        var gx = padL + r6 * groupW + (groupW - innerW) * 0.5;
        for (var s3 = 0; s3 < ys.length; s3++) {
          var pyb = parseNumericCell(rows[r6][ys[s3]]);
          if (!pyb) continue;
          var by = mapY(pyb.val);
          var topY = Math.min(by, baseY);
          var bh = Math.max(1, Math.abs(baseY - by));
          var bx = gx + s3 * (barW + 2);
          parts.push('<rect x="' + bx.toFixed(1) + '" y="' + topY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' + SERIES_COLOR[s3 % SERIES_COLOR.length] + '"/>');
        }
        var bl = shortenCore(String(rows[r6][xCol] || (r6 + 1)), 12);
        parts.push('<text class="lb" x="' + (padL + (r6 + 0.5) * groupW).toFixed(1) + '" y="' + (padT + ph + 18) + '" text-anchor="middle">' + escXML(bl) + "</text>");
      }
    }

    if (ys.length > 1) {
      var legX = padL;
      for (var lg = 0; lg < ys.length; lg++) {
        var lText = shortenCore(String(table.head[ys[lg]] || ("S" + (lg + 1))), 16);
        parts.push('<rect x="' + legX + '" y="8" width="10" height="10" rx="2" fill="' + SERIES_COLOR[lg % SERIES_COLOR.length] + '"/>');
        parts.push('<text class="lg" x="' + (legX + 14) + '" y="17">' + escXML(lText) + "</text>");
        legX += 26 + visualLen(lText) * 7;
      }
    }

    parts.push("</svg>");
    return parts.join("");
  }

  function findNodeAndParent(rootNode, id, parent) {
    if (!rootNode) return null;
    if (rootNode.id === id) return { node: rootNode, parent: parent || null };
    var kids = Array.isArray(rootNode.kids) ? rootNode.kids : [];
    for (var i = 0; i < kids.length; i++) {
      var found = findNodeAndParent(kids[i], id, rootNode);
      if (found) return found;
    }
    return null;
  }

  function isDescendant(rootNode, ancestorId, targetId) {
    var a = findNodeAndParent(rootNode, ancestorId, null);
    if (!a) return false;
    return Boolean(findNodeAndParent(a.node, targetId, null));
  }

  function renderMathFallback(tex, el) {
    var s = String(tex || "").trim();
    var syms = {
      "\\alpha": "\u03b1", "\\beta": "\u03b2", "\\gamma": "\u03b3", "\\delta": "\u03b4",
      "\\theta": "\u03b8", "\\lambda": "\u03bb", "\\mu": "\u03bc", "\\pi": "\u03c0",
      "\\sigma": "\u03c3", "\\omega": "\u03c9", "\\Delta": "\u0394", "\\Sigma": "\u03a3",
      "\\sum": "\u2211", "\\int": "\u222b", "\\infty": "\u221e", "\\pm": "\u00b1",
      "\\times": "\u00d7", "\\cdot": "\u00b7", "\\le": "\u2264", "\\ge": "\u2265",
      "\\ne": "\u2260", "\\approx": "\u2248", "\\to": "\u2192", "\\rightarrow": "\u2192"
    };
    var out = s.replace(/\\[A-Za-z]+/g, function (tok) { return syms[tok] || tok; });
    var doc = el.ownerDocument;
    var fracRe = /\\frac\{([^{}]+)\}\{([^{}]+)\}/g;
    var last = 0;
    var m;
    while ((m = fracRe.exec(out)) !== null) {
      if (m.index > last) el.appendChild(doc.createTextNode(out.slice(last, m.index)));
      var f = doc.createElement("span");
      f.className = "ab-frac";
      var num = doc.createElement("span");
      num.className = "ab-fnum";
      num.textContent = m[1];
      var den = doc.createElement("span");
      den.className = "ab-fden";
      den.textContent = m[2];
      f.appendChild(num);
      f.appendChild(den);
      el.appendChild(f);
      last = fracRe.lastIndex;
    }
    if (last < out.length) {
      var tail = out.slice(last).replace(/\\sqrt\{([^{}]+)\}/g, "\u221a($1)").replace(/[{}]/g, "");
      el.appendChild(doc.createTextNode(tail));
    }
  }

  function makeUiKit(cfg) {
    var c = cfg || {};
    var T = typeof c.T === "function" ? c.T : function (_zh, en) { return en || _zh; };
    var h = typeof c.h === "function" ? c.h : function (tag, attrs) {
      var el = document.createElement(tag);
      if (attrs && typeof attrs === "object") {
        var keys = Object.keys(attrs);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var v = attrs[k];
          if (v == null || v === false) continue;
          if (k === "class" || k === "className") el.className = v;
          else if (k === "text") el.textContent = v;
          else if (k.indexOf("on") === 0 && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
          else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
          else el.setAttribute(k, v === true ? "" : String(v));
        }
      }
      for (var a = 2; a < arguments.length; a++) {
        var ch = arguments[a];
        if (ch == null || ch === false) continue;
        if (Array.isArray(ch)) {
          for (var j = 0; j < ch.length; j++) if (ch[j]) el.appendChild(typeof ch[j] === "string" ? document.createTextNode(ch[j]) : ch[j]);
        } else {
          el.appendChild(typeof ch === "string" ? document.createTextNode(ch) : ch);
        }
      }
      return el;
    };
    var icon = typeof c.icon === "function" ? c.icon : function (name) {
      var ns = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.setAttribute("width", "14");
      svg.setAttribute("height", "14");
      svg.setAttribute("class", "ab-ico");
      var paths = {
        undo: "M5 4L2 7l3 3M3 7h7a4 4 0 1 1 0 8H7",
        fit: "M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4",
        plus: "M8 3v10M3 8h10",
        minus: "M3 8h10",
        out: "M8 2v8M5 5l3-3 3 3M3 12h10",
        close: "M4 4l8 8M12 4l-8 8",
        chart: "M3 13V7M8 13V3M13 13V9",
        tidy: "M3 4h10M3 8h7M3 12h4",
        swap: "M4 5h8l-2-2M12 11H4l2 2"
      };
      var p = document.createElementNS(ns, "path");
      p.setAttribute("d", paths[name] || "M3 8h10");
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", "currentColor");
      p.setAttribute("stroke-width", "1.5");
      p.setAttribute("stroke-linecap", "round");
      p.setAttribute("stroke-linejoin", "round");
      svg.appendChild(p);
      return svg;
    };
    var btn = typeof c.btn === "function" ? c.btn : function (label, onClick, opts) {
      var o = opts || {};
      var b = h("button", { type: "button", class: "ab-btn" + (o.active ? " is-active" : ""), title: o.title || label });
      if (o.icon) b.appendChild(typeof o.icon === "string" ? icon(o.icon) : o.icon);
      if (label) b.appendChild(document.createTextNode(label));
      if (typeof onClick === "function") b.addEventListener("click", onClick);
      return b;
    };
    var row = typeof c.row === "function" ? c.row : function () {
      var args = ["div", { class: "ab-row" }];
      for (var i = 0; i < arguments.length; i++) args.push(arguments[i]);
      return h.apply(null, args);
    };
    var menu = typeof c.menu === "function" ? c.menu : function (anchor, items) {
      var doc = anchor.ownerDocument || document;
      var old = doc.querySelector(".ab-menu");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var box = h("div", { class: "ab-menu", role: "menu" });
      function dismiss() {
        if (box.parentNode) box.parentNode.removeChild(box);
        doc.removeEventListener("pointerdown", onOut, true);
        doc.removeEventListener("keydown", onEsc, true);
      }
      function onOut(ev) {
        if (!box.contains(ev.target) && ev.target !== anchor) dismiss();
      }
      function onEsc(ev) {
        if (ev.key === "Escape") dismiss();
      }
      for (var i = 0; i < items.length; i++) {
        (function (it) {
          var mi = h("button", { type: "button", class: "ab-menu-item", role: "menuitem" }, it.label);
          mi.addEventListener("click", function () {
            dismiss();
            if (typeof it.run === "function") it.run();
          });
          box.appendChild(mi);
        })(items[i]);
      }
      var rect = anchor.getBoundingClientRect();
      box.style.left = Math.round(rect.left) + "px";
      box.style.top = Math.round(rect.bottom + 4) + "px";
      doc.body.appendChild(box);
      doc.addEventListener("pointerdown", onOut, true);
      doc.addEventListener("keydown", onEsc, true);
      return dismiss;
    };
    return { T: T, h: h, icon: icon, btn: btn, menu: menu, row: row, shut: c.shut, formula: c.formula, changed: c.changed, jump: c.jump || c.onJump };
  }

  function readThemeVars(el) {
    var out = {};
    if (typeof getComputedStyle !== "function" || !el) return out;
    var cs = getComputedStyle(el);
    for (var i = 0; i < THEME_VARS.length; i++) {
      var k = THEME_VARS[i];
      var v = cs.getPropertyValue(k).trim();
      if (v) out[k] = v;
    }
    return out;
  }

  function triggerDownload(filename, blobOrText, mime) {
    var blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function Mind(cfg) {
    var ui = makeUiKit(cfg);
    var T = ui.T;

    function open(host, initialTree, openOpts) {
      var opts = openOpts || {};
      var offs = [];
      function on(target, type, fn, opt) {
        target.addEventListener(type, fn, opt);
        offs.push(function () { target.removeEventListener(type, fn, opt); });
      }

      var state = {
        tree: cloneTree(initialTree || { id: "root", s: T("主題", "Topic"), tex: "", kids: [], from: null }),
        way: WAYS.indexOf(opts.way) !== -1 ? opts.way : "right",
        selected: null,
        editing: null,
        scale: 1,
        tx: 0,
        ty: 0,
        undo: [],
        redo: [],
        lay: null,
        drag: null,
        pan: null,
        closed: false,
        menuDismiss: null
      };
      state.selected = state.tree.id;
      var nextId = makeIdGen("m");

      var root = ui.h("div", { class: "ab-mind", tabindex: "0" });
      var waySel = ui.h("select", { class: "ab-select", "aria-label": T("版型", "Layout") });
      var wayLabels = {
        right: T("右向", "Right"),
        both: T("雙向", "Both"),
        down: T("向下", "Down"),
        radial: T("放射", "Radial"),
        org: T("組織圖", "Org"),
        timeline: T("時間軸", "Timeline"),
        fishbone: T("魚骨圖", "Fishbone")
      };
      for (var wi = 0; wi < WAYS.length; wi++) {
        var optEl = ui.h("option", { value: WAYS[wi] }, wayLabels[WAYS[wi]]);
        if (WAYS[wi] === state.way) optEl.selected = true;
        waySel.appendChild(optEl);
      }
      on(waySel, "change", function () {
        state.way = waySel.value;
        render();
        fit();
      });

      var undoBtn = ui.btn(T("復原", "Undo"), function () { undo(); }, { icon: "undo" });
      var zoomOutBtn = ui.btn("", function () { zoomBy(1 / 1.18); }, { icon: "minus", title: T("縮小", "Zoom Out") });
      var fitBtn = ui.btn(T("適配", "Fit"), function () { fit(); }, { icon: "fit" });
      var zoomInBtn = ui.btn("", function () { zoomBy(1.18); }, { icon: "plus", title: T("放大", "Zoom In") });
      var exportBtn = ui.btn(T("匯出", "Export"), function () {
        state.menuDismiss = ui.menu(exportBtn, [
          { label: T("匯出 PNG", "Export PNG"), run: exportPNG },
          { label: T("匯出 SVG", "Export SVG"), run: exportSVG },
          { label: T("列印 PDF", "Print PDF"), run: exportPDF },
          { label: T("匯出 Markdown", "Export Markdown"), run: exportMarkdown },
          { label: T("匯出 OPML", "Export OPML"), run: exportOPML },
          { label: T("轉回筆記", "To Note"), run: function () { emitExport("doc", docOf(state.tree)); } },
          { label: T("送至白板", "To Board"), run: function () { emitExport("board", itemsOf(state.lay)); } }
        ]);
      }, { icon: "out" });
      var closeBtn = ui.btn("", function () { close(); }, { icon: "close", title: T("關閉", "Close") });

      var bar = ui.row(waySel, undoBtn, zoomOutBtn, fitBtn, zoomInBtn, exportBtn, closeBtn);
      bar.classList.add("ab-bar");

      var canvas = ui.h("div", { class: "ab-canvas" });
      var stage = ui.h("div", { class: "ab-stage" });
      var ns = "http://www.w3.org/2000/svg";
      var svgEl = document.createElementNS(ns, "svg");
      svgEl.setAttribute("class", "ab-svg");
      var edgeGroup = document.createElementNS(ns, "g");
      var dropLine = document.createElementNS(ns, "path");
      dropLine.setAttribute("class", "ab-drop-line");
      dropLine.style.display = "none";
      svgEl.appendChild(edgeGroup);
      svgEl.appendChild(dropLine);

      var nodesLayer = ui.h("div", { class: "ab-nodes" });
      var ghostEl = ui.h("div", { class: "ab-ghost" });
      ghostEl.style.display = "none";

      stage.appendChild(svgEl);
      stage.appendChild(nodesLayer);
      stage.appendChild(ghostEl);
      canvas.appendChild(stage);
      root.appendChild(bar);
      root.appendChild(canvas);
      host.appendChild(root);

      function emitExport(kind, payload) {
        root.dispatchEvent(new CustomEvent("mind-export", { bubbles: true, detail: { kind: kind, data: payload } }));
        if (typeof opts.onExport === "function") opts.onExport(kind, payload);
      }

      function notifyChange(action) {
        var snap = cloneTree(state.tree);
        if (typeof ui.changed === "function") ui.changed(snap, { type: action });
        root.dispatchEvent(new CustomEvent("mind-change", { bubbles: true, detail: { type: action, tree: snap } }));
      }

      function pushUndo() {
        state.undo.push(cloneTree(state.tree));
        if (state.undo.length > 60) state.undo.shift();
        state.redo.length = 0;
      }

      function undo() {
        if (!state.undo.length) return;
        state.redo.push(cloneTree(state.tree));
        state.tree = state.undo.pop();
        if (!findNodeAndParent(state.tree, state.selected, null)) state.selected = state.tree.id;
        state.editing = null;
        render();
        notifyChange("undo");
      }

      function redo() {
        if (!state.redo.length) return;
        state.undo.push(cloneTree(state.tree));
        state.tree = state.redo.pop();
        if (!findNodeAndParent(state.tree, state.selected, null)) state.selected = state.tree.id;
        state.editing = null;
        render();
        notifyChange("redo");
      }

      function applyTransform() {
        stage.style.transform = "translate(" + state.tx.toFixed(1) + "px," + state.ty.toFixed(1) + "px) scale(" + state.scale.toFixed(4) + ")";
      }

      function zoomBy(factor, cx, cy) {
        var rect = canvas.getBoundingClientRect();
        var px = typeof cx === "number" ? cx : rect.width * 0.5;
        var py = typeof cy === "number" ? cy : rect.height * 0.5;
        var next = Math.max(0.2, Math.min(3, state.scale * factor));
        var ratio = next / state.scale;
        state.tx = px - (px - state.tx) * ratio;
        state.ty = py - (py - state.ty) * ratio;
        state.scale = next;
        applyTransform();
      }

      function fit() {
        if (!state.lay) return;
        var rect = canvas.getBoundingClientRect();
        var cw = Math.max(200, rect.width);
        var ch = Math.max(160, rect.height);
        var b = state.lay.bounds;
        var bw = Math.max(1, b.w + 80);
        var bh = Math.max(1, b.h + 80);
        state.scale = Math.max(0.25, Math.min(1.25, Math.min(cw / bw, ch / bh)));
        state.tx = cw * 0.5 - (b.x + b.w * 0.5) * state.scale;
        state.ty = ch * 0.5 - (b.y + b.h * 0.5) * state.scale;
        applyTransform();
      }

      function screenToStage(clientX, clientY) {
        var rect = canvas.getBoundingClientRect();
        return {
          x: (clientX - rect.left - state.tx) / state.scale,
          y: (clientY - rect.top - state.ty) / state.scale
        };
      }

      function renderFormulaInto(tex, container) {
        if (typeof ui.formula === "function") {
          var res = ui.formula(tex, container);
          if (res && typeof res === "object" && res.nodeType) container.appendChild(res);
          else if (!container.childNodes.length && typeof res === "string") container.textContent = res;
        } else {
          renderMathFallback(tex, container);
        }
      }

      function startEdit(id, appendNewline) {
        var info = findNodeAndParent(state.tree, id, null);
        if (!info) return;
        state.selected = id;
        state.editing = id;
        render();
        var ta = nodesLayer.querySelector("textarea.ab-edit");
        if (ta) {
          if (appendNewline) ta.value = ta.value + "\n";
          ta.focus();
          ta.selectionStart = ta.selectionEnd = ta.value.length;
        }
      }

      function commitEdit(id, value) {
        var info = findNodeAndParent(state.tree, id, null);
        state.editing = null;
        if (info) {
          var nextVal = String(value == null ? "" : value).trim();
          if (nextVal !== info.node.s) {
            pushUndo();
            info.node.s = nextVal || info.node.s || T("新節點", "New Node");
            notifyChange("edit");
          }
        }
        render();
        root.focus();
      }

      function addChild(parentId) {
        var info = findNodeAndParent(state.tree, parentId || state.selected, null);
        if (!info) return;
        pushUndo();
        info.node.folded = false;
        var child = { id: nextId(), s: T("新節點", "New Node"), tex: "", kids: [], from: null };
        info.node.kids.push(child);
        state.selected = child.id;
        state.editing = child.id;
        render();
        notifyChange("add");
        var ta = nodesLayer.querySelector("textarea.ab-edit");
        if (ta) {
          ta.focus();
          ta.select();
        }
      }

      function addSibling(nodeId) {
        var info = findNodeAndParent(state.tree, nodeId || state.selected, null);
        if (!info) return;
        if (!info.parent) {
          addChild(info.node.id);
          return;
        }
        pushUndo();
        var idx = info.parent.kids.indexOf(info.node);
        var sib = { id: nextId(), s: T("新節點", "New Node"), tex: "", kids: [], from: null };
        info.parent.kids.splice(idx + 1, 0, sib);
        state.selected = sib.id;
        state.editing = sib.id;
        render();
        notifyChange("add");
        var ta = nodesLayer.querySelector("textarea.ab-edit");
        if (ta) {
          ta.focus();
          ta.select();
        }
      }

      function deleteSelected() {
        var info = findNodeAndParent(state.tree, state.selected, null);
        if (!info || !info.parent) return;
        pushUndo();
        var kids = info.parent.kids;
        var idx = kids.indexOf(info.node);
        kids.splice(idx, 1);
        var nextSel = kids[idx] || kids[idx - 1] || info.parent;
        state.selected = nextSel.id;
        render();
        notifyChange("delete");
      }

      function toggleFold(id) {
        var info = findNodeAndParent(state.tree, id || state.selected, null);
        if (!info || !info.node.kids.length) return;
        pushUndo();
        info.node.folded = !info.node.folded;
        render();
        notifyChange("fold");
      }

      function reparent(nodeId, targetParentId) {
        if (!nodeId || !targetParentId || nodeId === targetParentId) return;
        if (nodeId === state.tree.id) return;
        if (isDescendant(state.tree, nodeId, targetParentId)) return;
        var src = findNodeAndParent(state.tree, nodeId, null);
        var dst = findNodeAndParent(state.tree, targetParentId, null);
        if (!src || !src.parent || !dst || src.parent.id === dst.node.id) return;
        pushUndo();
        var idx = src.parent.kids.indexOf(src.node);
        src.parent.kids.splice(idx, 1);
        dst.node.folded = false;
        dst.node.kids.push(src.node);
        state.selected = src.node.id;
        render();
        notifyChange("move");
      }

      function navigateArrow(key) {
        if (!state.lay || !state.lay.nodes.length) return;
        var cur = null;
        for (var i = 0; i < state.lay.nodes.length; i++) {
          if (state.lay.nodes[i].id === state.selected) {
            cur = state.lay.nodes[i];
            break;
          }
        }
        if (!cur) return;
        var cx = cur.x + cur.w * 0.5;
        var cy = cur.y + cur.h * 0.5;
        var best = null;
        var bestScore = Infinity;
        for (var j = 0; j < state.lay.nodes.length; j++) {
          var cand = state.lay.nodes[j];
          if (cand.id === cur.id) continue;
          var dx = (cand.x + cand.w * 0.5) - cx;
          var dy = (cand.y + cand.h * 0.5) - cy;
          var ok = false;
          var primary = 0;
          var perp = 0;
          if (key === "ArrowRight" && dx > 6) { ok = true; primary = dx; perp = Math.abs(dy); }
          else if (key === "ArrowLeft" && dx < -6) { ok = true; primary = -dx; perp = Math.abs(dy); }
          else if (key === "ArrowDown" && dy > 6) { ok = true; primary = dy; perp = Math.abs(dx); }
          else if (key === "ArrowUp" && dy < -6) { ok = true; primary = -dy; perp = Math.abs(dx); }
          if (!ok) continue;
          var score = primary + perp * 2.4;
          if (score < bestScore) {
            bestScore = score;
            best = cand;
          }
        }
        if (best) {
          state.selected = best.id;
          render();
        }
      }

      function findDropTarget(sx, sy, dragId) {
        if (!state.lay) return null;
        var best = null;
        var bestDist = 180;
        for (var i = 0; i < state.lay.nodes.length; i++) {
          var b = state.lay.nodes[i];
          if (b.id === dragId) continue;
          if (isDescendant(state.tree, dragId, b.id)) continue;
          var cx = Math.max(b.x, Math.min(sx, b.x + b.w));
          var cy = Math.max(b.y, Math.min(sy, b.y + b.h));
          var d = Math.hypot(sx - cx, sy - cy);
          if (d < bestDist) {
            bestDist = d;
            best = b;
          }
        }
        return best;
      }

      function jumpToNote(node) {
        if (typeof ui.jump === "function") ui.jump(node.from, node);
        root.dispatchEvent(new CustomEvent("mind-jump", { bubbles: true, detail: { id: node.id, from: node.from, node: node } }));
      }

      function render() {
        if (state.closed) return;
        state.lay = layout(state.tree, { way: state.way, measure: opts.measure });
        while (edgeGroup.firstChild) edgeGroup.removeChild(edgeGroup.firstChild);
        for (var i = 0; i < state.lay.edges.length; i++) {
          var e = state.lay.edges[i];
          var path = document.createElementNS(ns, "path");
          path.setAttribute("d", edgePathD(e));
          path.setAttribute("class", "ab-edge ab-edge-b" + (e.branch > 0 ? ((e.branch - 1) % 7) : 0));
          if (e.kind === "spine") path.setAttribute("stroke-width", "2");
          edgeGroup.appendChild(path);
        }

        while (nodesLayer.firstChild) nodesLayer.removeChild(nodesLayer.firstChild);
        for (var j = 0; j < state.lay.nodes.length; j++) {
          (function (box) {
            var isRoot = box.depth === 0;
            var cls = "ab-node " + (isRoot ? "ab-root" : ("ab-b" + ((box.branch - 1) % 7)));
            if (box.id === state.selected) cls += " ab-sel";
            if (state.drag && state.drag.target && state.drag.target.id === box.id) cls += " ab-drop";
            var el = ui.h("div", { class: cls, "data-id": box.id });
            el.style.left = box.x.toFixed(1) + "px";
            el.style.top = box.y.toFixed(1) + "px";
            el.style.width = box.w.toFixed(1) + "px";
            el.style.minHeight = box.h.toFixed(1) + "px";

            if (state.editing === box.id) {
              var ta = ui.h("textarea", { class: "ab-edit", rows: "1" });
              ta.value = box.node.s || "";
              ta.addEventListener("keydown", function (ev) {
                ev.stopPropagation();
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault();
                  commitEdit(box.id, ta.value);
                } else if (ev.key === "Escape") {
                  ev.preventDefault();
                  state.editing = null;
                  render();
                  root.focus();
                }
              });
              ta.addEventListener("blur", function () {
                if (state.editing === box.id) commitEdit(box.id, ta.value);
              });
              el.appendChild(ta);
            } else {
              if (box.node.s) {
                el.appendChild(ui.h("div", { class: "ab-label" }, box.node.s));
              }
              if (box.node.tex) {
                var fm = ui.h("div", { class: "ab-math" });
                renderFormulaInto(box.node.tex, fm);
                el.appendChild(fm);
              }
            }

            if (box.node.kids && box.node.kids.length) {
              var fBtn = ui.h("button", {
                type: "button",
                class: "ab-fold",
                "aria-label": box.folded ? T("展開", "Unfold") : T("摺疊", "Fold")
              }, box.folded ? ("+" + box.hidden) : "-");
              fBtn.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
              fBtn.addEventListener("click", function (ev) {
                ev.stopPropagation();
                toggleFold(box.id);
              });
              el.appendChild(fBtn);
            }

            el.addEventListener("pointerdown", function (ev) {
              if (ev.button !== 0 || state.editing === box.id) return;
              ev.stopPropagation();
              root.focus();
              state.selected = box.id;
              state.drag = {
                id: box.id,
                box: box,
                startX: ev.clientX,
                startY: ev.clientY,
                active: false,
                target: null
              };
            });
            el.addEventListener("dblclick", function (ev) {
              ev.stopPropagation();
              startEdit(box.id, false);
            });

            nodesLayer.appendChild(el);
          })(state.lay.nodes[j]);
        }

        undoBtn.disabled = state.undo.length === 0;
        applyTransform();
      }

      on(canvas, "pointerdown", function (ev) {
        if (ev.button !== 0) return;
        root.focus();
        state.pan = { x: ev.clientX, y: ev.clientY, tx: state.tx, ty: state.ty };
      });

      on(window, "pointermove", function (ev) {
        if (state.pan) {
          state.tx = state.pan.tx + (ev.clientX - state.pan.x);
          state.ty = state.pan.ty + (ev.clientY - state.pan.y);
          applyTransform();
          return;
        }
        if (state.drag) {
          var dist = Math.hypot(ev.clientX - state.drag.startX, ev.clientY - state.drag.startY);
          if (!state.drag.active && dist > 6 && state.drag.id !== state.tree.id) {
            state.drag.active = true;
            ghostEl.textContent = state.drag.box.node.s || state.drag.box.node.tex || "";
            ghostEl.style.display = "block";
          }
          if (state.drag.active) {
            var pt = screenToStage(ev.clientX, ev.clientY);
            ghostEl.style.left = (pt.x + 8).toFixed(1) + "px";
            ghostEl.style.top = (pt.y - 12).toFixed(1) + "px";
            var target = findDropTarget(pt.x, pt.y, state.drag.id);
            var prevId = state.drag.target ? state.drag.target.id : null;
            state.drag.target = target;
            if (target) {
              var tx1 = pt.x >= target.x + target.w * 0.5 ? (target.x + target.w) : target.x;
              var ty1 = target.y + target.h * 0.5;
              var mx = (tx1 + pt.x) * 0.5;
              dropLine.setAttribute("d", "M " + tx1.toFixed(1) + " " + ty1.toFixed(1) + " C " + mx.toFixed(1) + " " + ty1.toFixed(1) + ", " + mx.toFixed(1) + " " + pt.y.toFixed(1) + ", " + pt.x.toFixed(1) + " " + pt.y.toFixed(1));
              dropLine.style.display = "block";
            } else {
              dropLine.style.display = "none";
            }
            if ((target ? target.id : null) !== prevId) {
              var all = nodesLayer.querySelectorAll(".ab-node");
              for (var k = 0; k < all.length; k++) {
                all[k].classList.toggle("ab-drop", Boolean(target && all[k].getAttribute("data-id") === target.id));
              }
            }
          }
        }
      });

      on(window, "pointerup", function () {
        if (state.pan) {
          state.pan = null;
          return;
        }
        if (state.drag) {
          var d = state.drag;
          state.drag = null;
          ghostEl.style.display = "none";
          dropLine.style.display = "none";
          if (d.active && d.target) {
            reparent(d.id, d.target.id);
          } else if (!d.active) {
            render();
            jumpToNote(d.box.node);
          } else {
            render();
          }
        }
      });

      on(canvas, "wheel", function (ev) {
        ev.preventDefault();
        var rect = canvas.getBoundingClientRect();
        var factor = ev.deltaY < 0 ? 1.12 : (1 / 1.12);
        zoomBy(factor, ev.clientX - rect.left, ev.clientY - rect.top);
      }, { passive: false });

      on(root, "keydown", function (ev) {
        if (state.editing) return;
        var mod = ev.ctrlKey || ev.metaKey;
        if (mod && ev.key.toLowerCase() === "z") {
          ev.preventDefault();
          if (ev.shiftKey) redo();
          else undo();
        } else if (mod && ev.key.toLowerCase() === "y") {
          ev.preventDefault();
          redo();
        } else if (ev.key === "Tab") {
          ev.preventDefault();
          addChild(state.selected);
        } else if (ev.key === "Enter" && ev.shiftKey) {
          ev.preventDefault();
          startEdit(state.selected, true);
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          addSibling(state.selected);
        } else if (ev.key === "F2") {
          ev.preventDefault();
          startEdit(state.selected, false);
        } else if (ev.key === "Delete" || ev.key === "Backspace") {
          ev.preventDefault();
          deleteSelected();
        } else if (ev.key === " ") {
          ev.preventDefault();
          toggleFold(state.selected);
        } else if (ev.key === "ArrowUp" || ev.key === "ArrowDown" || ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
          ev.preventDefault();
          navigateArrow(ev.key);
        }
      });

      function exportSVG() {
        var svg = toSVG(state.lay, { theme: readThemeVars(root) });
        triggerDownload((state.tree.s || "mind") + ".svg", svg, "image/svg+xml;charset=utf-8");
        emitExport("svg", svg);
        return svg;
      }

      function exportPNG() {
        var svg = toSVG(state.lay, { theme: readThemeVars(root) });
        var blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.addEventListener("load", function () {
          var scale = 2;
          var cv = document.createElement("canvas");
          cv.width = Math.max(1, img.width * scale);
          cv.height = Math.max(1, img.height * scale);
          var ctx = cv.getContext("2d");
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          cv.toBlob(function (png) {
            if (png) {
              triggerDownload((state.tree.s || "mind") + ".png", png, "image/png");
              emitExport("png", png);
            }
          }, "image/png");
        });
        img.addEventListener("error", function () { URL.revokeObjectURL(url); });
        img.src = url;
      }

      function exportPDF() {
        var svg = toSVG(state.lay, { theme: readThemeVars(root) });
        var sheet = ui.h("div", { class: "ab-print-sheet" });
        var parsed = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
        if (parsed && parsed.nodeName.toLowerCase() === "svg") sheet.appendChild(document.importNode(parsed, true));
        document.body.appendChild(sheet);
        function cleanup() {
          if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
          window.removeEventListener("afterprint", cleanup);
        }
        window.addEventListener("afterprint", cleanup);
        window.print();
        emitExport("pdf", svg);
      }

      function exportMarkdown() {
        var md = toMarkdown(state.tree);
        triggerDownload((state.tree.s || "mind") + ".md", md, "text/markdown;charset=utf-8");
        emitExport("markdown", md);
        return md;
      }

      function exportOPML() {
        var opml = toOPML(state.tree);
        triggerDownload((state.tree.s || "mind") + ".opml", opml, "text/xml;charset=utf-8");
        emitExport("opml", opml);
        return opml;
      }

      function close() {
        if (state.closed) return;
        state.closed = true;
        if (state.menuDismiss) state.menuDismiss();
        for (var i = 0; i < offs.length; i++) offs[i]();
        offs.length = 0;
        if (root.parentNode) root.parentNode.removeChild(root);
        if (typeof ui.shut === "function") ui.shut();
      }

      render();
      fit();

      return {
        close: close,
        destroy: close,
        getTree: function () { return cloneTree(state.tree); },
        setTree: function (nextTree) { state.tree = cloneTree(nextTree); state.selected = state.tree.id; render(); fit(); },
        setWay: function (w) { if (WAYS.indexOf(w) !== -1) { state.way = w; waySel.value = w; render(); fit(); } },
        undo: undo,
        redo: redo,
        fit: fit,
        zoomTo: function (s) { state.scale = Math.max(0.2, Math.min(3, s)); applyTransform(); },
        exportSVG: exportSVG,
        exportPNG: exportPNG,
        exportPDF: exportPDF,
        exportMarkdown: exportMarkdown,
        exportOPML: exportOPML,
        toDoc: function () { return docOf(state.tree); },
        toBoardItems: function () { return itemsOf(state.lay); }
      };
    }

    return { open: open };
  }

  function Table(cfg) {
    var ui = makeUiKit(cfg);
    var T = ui.T;

    function open(host, initial) {
      var offs = [];
      function on(target, type, fn, opt) {
        target.addEventListener(type, fn, opt);
        offs.push(function () { target.removeEventListener(type, fn, opt); });
      }

      var base = initial && Array.isArray(initial.head) ? initial : (tableOf(initial) || { head: [], rows: [], why: "" });
      var state = {
        table: tidy(base),
        sortCol: -1,
        sortDir: "asc",
        showChart: false,
        chartType: "",
        closed: false,
        menuDismiss: null
      };

      var wrap = ui.h("div", { class: "ab-table-wrap" });
      var tidyBtn = ui.btn(T("整理", "Tidy"), function () {
        state.table = tidy(state.table);
        render();
        notify();
      }, { icon: "tidy" });
      var swapBtn = ui.btn(T("轉置", "Transpose"), function () {
        state.table = tidy(transposeTable(state.table));
        state.sortCol = -1;
        render();
        notify();
      }, { icon: "swap" });
      var chartBtn = ui.btn(T("圖表", "Chart"), function () {
        state.showChart = !state.showChart;
        render();
      }, { icon: "chart" });
      var exportBtn = ui.btn(T("匯出", "Export"), function () {
        state.menuDismiss = ui.menu(exportBtn, [
          { label: T("匯出 CSV", "Export CSV"), run: function () { triggerDownload("table.csv", toCSV(state.table), "text/csv;charset=utf-8"); } },
          { label: T("匯出 TSV", "Export TSV"), run: function () { triggerDownload("table.tsv", toTSV(state.table), "text/tab-separated-values;charset=utf-8"); } }
        ]);
      }, { icon: "out" });
      var closeBtn = ui.btn("", function () { close(); }, { icon: "close", title: T("關閉", "Close") });

      var bar = ui.row(tidyBtn, swapBtn, chartBtn, exportBtn, closeBtn);
      bar.classList.add("ab-bar");

      var whyEl = ui.h("div", { class: "ab-why" });
      var scrollEl = ui.h("div", { class: "ab-table-scroll" });
      var chartBox = ui.h("div", { class: "ab-chart" });

      wrap.appendChild(bar);
      wrap.appendChild(whyEl);
      wrap.appendChild(scrollEl);
      wrap.appendChild(chartBox);
      host.appendChild(wrap);

      function notify() {
        if (typeof ui.changed === "function") ui.changed(state.table);
      }

      function render() {
        if (state.closed) return;
        whyEl.textContent = state.table.why || "";
        whyEl.style.display = state.table.why ? "block" : "none";
        while (scrollEl.firstChild) scrollEl.removeChild(scrollEl.firstChild);

        var tbl = ui.h("table", { class: "ab-table" });
        var thead = ui.h("thead");
        var htr = ui.h("tr");
        for (var c = 0; c < state.table.head.length; c++) {
          (function (ci) {
            var mark = state.sortCol === ci ? (state.sortDir === "asc" ? " \u2191" : " \u2193") : "";
            var th = ui.h("th", { class: state.table.align && state.table.align[ci] === "decimal" ? "ab-num" : "" }, state.table.head[ci] + mark);
            th.addEventListener("click", function () {
              if (state.sortCol === ci) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
              else { state.sortCol = ci; state.sortDir = "asc"; }
              state.table = sortTable(state.table, ci, state.sortDir);
              render();
              notify();
            });
            htr.appendChild(th);
          })(c);
        }
        thead.appendChild(htr);
        tbl.appendChild(thead);

        var tbody = ui.h("tbody");
        for (var r = 0; r < state.table.rows.length; r++) {
          var tr = ui.h("tr");
          for (var c2 = 0; c2 < state.table.head.length; c2++) {
            var isNum = state.table.align && state.table.align[c2] === "decimal";
            tr.appendChild(ui.h("td", { class: isNum ? "ab-num" : "" }, state.table.rows[r][c2] || ""));
          }
          tbody.appendChild(tr);
        }
        tbl.appendChild(tbody);

        var stats = aggregateTable(state.table);
        var hasNum = stats.some(function (s) { return s.numericCount > 0; });
        if (hasNum) {
          var tfoot = ui.h("tfoot", { class: "ab-foot" });
          var rowsDef = [
            { label: T("總計", "Sum"), key: "sum" },
            { label: T("平均", "Mean"), key: "mean" },
            { label: T("筆數", "Count"), key: "count" }
          ];
          for (var f = 0; f < rowsDef.length; f++) {
            var ftr = ui.h("tr");
            for (var c3 = 0; c3 < stats.length; c3++) {
              var val = c3 === 0 && stats[c3][rowsDef[f].key] == null ? rowsDef[f].label : (stats[c3][rowsDef[f].key] != null ? String(stats[c3][rowsDef[f].key]) : "");
              ftr.appendChild(ui.h("td", { class: stats[c3].numericCount > 0 ? "ab-num" : "" }, val));
            }
            tfoot.appendChild(ftr);
          }
          tbl.appendChild(tfoot);
        }
        scrollEl.appendChild(tbl);

        while (chartBox.firstChild) chartBox.removeChild(chartBox.firstChild);
        if (state.showChart) {
          var spec = suggestChart(state.table);
          if (state.chartType && spec.type !== "none") spec = Object.assign({}, spec, { type: state.chartType });
          var svgStr = chartSVG(state.table, spec);
          var parsed = new DOMParser().parseFromString(svgStr, "image/svg+xml").documentElement;
          if (parsed && parsed.nodeName.toLowerCase() === "svg") chartBox.appendChild(document.importNode(parsed, true));
          chartBox.style.display = "block";
        } else {
          chartBox.style.display = "none";
        }
      }

      on(wrap, "paste", function (ev) {
        var text = ev.clipboardData && ev.clipboardData.getData("text/plain");
        if (!text) return;
        var parsed = tableOf(text);
        if (parsed && parsed.head.length) {
          ev.preventDefault();
          state.table = tidy(parsed);
          state.sortCol = -1;
          render();
          notify();
        }
      });

      function close() {
        if (state.closed) return;
        state.closed = true;
        if (state.menuDismiss) state.menuDismiss();
        for (var i = 0; i < offs.length; i++) offs[i]();
        offs.length = 0;
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        if (typeof ui.shut === "function") ui.shut();
      }

      render();

      return {
        close: close,
        destroy: close,
        getTable: function () { return state.table; },
        setTable: function (t) { state.table = tidy(t); render(); }
      };
    }

    return { open: open };
  }

  return {
    TREE_SCHEMA: TREE_SCHEMA,
    TABLE_SCHEMA: TABLE_SCHEMA,
    WAYS: WAYS,
    shortenCore: shortenCore,
    treeOf: treeOf,
    treeByModel: treeByModel,
    layout: layout,
    docOf: docOf,
    itemsOf: itemsOf,
    toMarkdown: toMarkdown,
    toOPML: toOPML,
    toSVG: toSVG,
    Mind: Mind,
    Table: Table,
    tableOf: tableOf,
    tableByModel: tableByModel,
    tidy: tidy,
    sortTable: sortTable,
    aggregateTable: aggregateTable,
    sum: sumCol,
    mean: meanCol,
    count: countCol,
    transposeTable: transposeTable,
    joinTables: joinTables,
    parseCSV: parseCSV,
    parseTSV: parseTSV,
    toCSV: toCSV,
    toTSV: toTSV,
    suggestChart: suggestChart,
    chartSVG: chartSVG
  };
});
