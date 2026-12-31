// Feature table, add-on packs and device menu orders for AlphaBook across phone, tablet and PC.
"use strict";

const TouchPlan = (opt) => {
  const DEVICES = new Set(["phone", "tablet", "pc"]);
  const safeGet = (o, k) => {
    try {
      return o != null && (typeof o === "object" || typeof o === "function") ? o[k] : undefined;
    } catch {
      return undefined;
    }
  };
  const readDevice = (o) => {
    const v = safeGet(o, "device");
    if (typeof v !== "string") return "pc";
    const s = v.trim().toLowerCase();
    return DEVICES.has(s) ? s : "pc";
  };
  const makeT = (o) => {
    const fn = safeGet(o, "T");
    const base = typeof fn === "function" ? fn : (typeof globalThis === "object" && typeof globalThis.T === "function" ? globalThis.T : null);
    if (!base) return (zh, en) => en || zh;
    return (zh, en) => {
      try {
        const r = base(zh, en);
        return typeof r === "string" ? r : (en || zh);
      } catch {
        return en || zh;
      }
    };
  };

  const T = makeT(opt);
  const device = readDevice(opt);
  const pen = safeGet(opt, "pen") === true;
  const rawKeyboard = safeGet(opt, "keyboard");
  const keyboard = device === "pc" ? rawKeyboard !== false : rawKeyboard === true;

  const PACKS = [
    { id: "handwriting", size: 48, name: T("手寫辨識", "Handwriting recognition"), desc: T("手寫轉文字、自動整理字跡與筆記內文搜尋", "Handwriting to text, tidying and search inside notes"), keyboard: false },
    { id: "latex", size: 14, name: T("LaTeX 數學式", "LaTeX"), desc: T("輸入與排版數學公式", "Write and format math formulas"), keyboard: false },
    { id: "subject-math", size: 12, name: T("數學套件", "Mathematics"), desc: T("座標格、幾何工具與常用公式", "Coordinate grids, geometry tools and formulas"), keyboard: false },
    { id: "subject-physics", size: 10, name: T("物理套件", "Physics"), desc: T("電路圖、力學圖示與物理符號", "Circuit sketches, mechanics and physics symbols"), keyboard: false },
    { id: "subject-chemistry", size: 11, name: T("化學套件", "Chemistry"), desc: T("分子結構、實驗器材與週期表", "Molecules, lab sketches and periodic table"), keyboard: false },
    { id: "subject-music", size: 8, name: T("音樂套件", "Music"), desc: T("五線譜與樂譜記號", "Staff paper and music notation"), keyboard: false },
    { id: "subject-language", size: 10, name: T("語文套件", "Languages"), desc: T("習字格、單字卡與注音標記", "Practice grids, word cards and phonetic guides"), keyboard: false },
    { id: "transcripts", size: 75, name: T("錄音逐字稿", "Transcripts"), desc: T("將隨筆錄音轉成文字逐字稿", "Turn synced recordings into text transcripts"), keyboard: false },
    { id: "typing", size: 6, name: T("紙面打字", "Typing on the paper"), desc: T("外接鍵盤時直接在紙面上打字排版", "Type straight on the paper with a keyboard"), keyboard: true },
    { id: "office", size: 36, name: T("Office 文件", "Office documents"), desc: T("開啟並標註 Word、簡報與試算表", "Open and mark up Word, slide and sheet files"), keyboard: false },
  ];

  const packMap = Object.create(null);
  for (const p of PACKS) packMap[p.id] = p;

  const installed = new Set();
  const rawPacks = safeGet(opt, "packs");
  if (rawPacks && typeof rawPacks === "object") {
    if (Array.isArray(rawPacks) || rawPacks instanceof Set) {
      try {
        for (const item of rawPacks) {
          if (typeof item === "string" && packMap[item]) installed.add(item);
        }
      } catch {}
    } else {
      try {
        for (const k of Object.keys(rawPacks)) {
          if (packMap[k] && safeGet(rawPacks, k) === true) installed.add(k);
        }
      } catch {}
    }
  }

  const FEATURES = [
    { id: "writing", group: "ink", name: T("書寫", "Writing"), phone: "default", tablet: "default", pc: "default" },
    { id: "marker", group: "ink", name: T("螢光筆", "Highlighter"), phone: "default", tablet: "default", pc: "default" },
    { id: "eraser", group: "ink", name: T("橡皮擦", "Eraser"), phone: "default", tablet: "default", pc: "default" },
    { id: "circling", group: "ink", name: T("圈選", "Circling"), phone: "default", tablet: "default", pc: "default" },
    { id: "shapes", group: "ink", name: T("形狀", "Shapes"), phone: "default", tablet: "default", pc: "default" },
    { id: "tape", group: "ink", name: T("遮蓋膠帶", "Masking tape"), phone: "default", tablet: "default", pc: "default" },
    { id: "textBox", group: "paper", name: T("小型文字框", "Small text box"), phone: "default", tablet: "default", pc: "default" },
    { id: "stickyNote", group: "paper", name: T("便利貼", "Sticky notes"), phone: "default", tablet: "default", pc: "default" },
    { id: "pictures", group: "media", name: T("圖片", "Pictures"), phone: "default", tablet: "default", pc: "default" },
    { id: "pdf", group: "media", name: T("PDF 文件", "PDF"), phone: "default", tablet: "default", pc: "default" },
    { id: "camera", group: "media", name: T("拍照與黑板拍攝", "Camera and board photos"), phone: "default", tablet: "default", pc: "default" },
    { id: "audioSync", group: "media", name: T("隨筆錄音", "Recording tied to writing"), phone: "default", tablet: "default", pc: "default" },
    { id: "titleSearch", group: "organize", name: T("搜尋標題", "Search in titles"), phone: "default", tablet: "default", pc: "default" },
    { id: "covers", group: "organize", name: T("封面", "Covers"), phone: "default", tablet: "default", pc: "default" },
    { id: "folders", group: "organize", name: T("資料夾", "Folders"), phone: "default", tablet: "default", pc: "default" },
    { id: "export", group: "share", name: T("匯出與備份", "Export"), phone: "default", tablet: "default", pc: "default" },
    { id: "board", group: "paper", name: T("白板", "Board"), phone: "default", tablet: "default", pc: "default" },
    { id: "templates", group: "paper", name: T("頁面範本", "Paper templates"), phone: "default", tablet: "default", pc: "default" },
    { id: "bookmarks", group: "organize", name: T("書籤與大綱", "Bookmarks and outline"), phone: "default", tablet: "default", pc: "default" },
    { id: "pages", group: "paper", name: T("頁面管理", "Page management"), phone: "default", tablet: "default", pc: "default" },
    { id: "writingSound", group: "settings", name: T("書寫聲音", "Writing sound"), phone: "default", tablet: "default", pc: "default" },
    { id: "align", group: "settings", name: T("物件對齊", "Align objects"), phone: "default", tablet: "default", pc: "default" },
    { id: "zoomLock", group: "settings", name: T("鎖定縮放", "Lock zoom"), phone: "default", tablet: "default", pc: "default" },
    { id: "leftHanded", group: "settings", name: T("左手模式", "Left-handed"), phone: "default", tablet: "default", pc: "default" },
    { id: "linkedAi", group: "ai", name: T("連結的 AI", "Linked AI"), phone: "default", tablet: "default", pc: "default" },
    { id: "fingerPan", group: "settings", name: T("手指只移動頁面", "Fingers only move the page"), phone: "default", tablet: "default", pc: "none" },
    { id: "cast", group: "share", name: T("投影到電腦或電視", "Show on PC or TV"), phone: "default", tablet: "default", pc: "none" },
    { id: "pcHandoff", group: "ai", name: T("交給連結的電腦整理", "Hand note to linked PC"), phone: "default", tablet: "default", pc: "none" },
    { id: "twoPageSpread", group: "paper", name: T("雙頁並排", "Two-page spread"), phone: "none", tablet: "default", pc: "default" },
    { id: "handwritingRead", group: "addon", name: T("手寫辨識轉文字", "Reading handwriting"), phone: "handwriting", tablet: "handwriting", pc: "default" },
    { id: "contentSearch", group: "addon", name: T("搜尋筆記內容", "Search inside notes"), phone: "handwriting", tablet: "handwriting", pc: "default" },
    { id: "handwritingTidy", group: "addon", name: T("自動整理字跡", "Tidy as I write"), phone: "handwriting", tablet: "handwriting", pc: "default" },
    { id: "latex", group: "addon", name: T("LaTeX 數學式", "LaTeX"), phone: "latex", tablet: "latex", pc: "default" },
    { id: "subjectMath", group: "addon", name: T("數學科目工具", "Math subject"), phone: "subject-math", tablet: "subject-math", pc: "default" },
    { id: "subjectPhysics", group: "addon", name: T("物理科目工具", "Physics subject"), phone: "subject-physics", tablet: "subject-physics", pc: "default" },
    { id: "subjectChemistry", group: "addon", name: T("化學科目工具", "Chemistry subject"), phone: "subject-chemistry", tablet: "subject-chemistry", pc: "default" },
    { id: "subjectMusic", group: "addon", name: T("音樂與五線譜", "Music subject"), phone: "subject-music", tablet: "subject-music", pc: "default" },
    { id: "subjectLanguage", group: "addon", name: T("語文科目工具", "Language subject"), phone: "subject-language", tablet: "subject-language", pc: "default" },
    { id: "transcripts", group: "addon", name: T("錄音逐字稿", "Transcripts"), phone: "transcripts", tablet: "transcripts", pc: "default" },
    { id: "paperTyping", group: "paper", name: T("紙面打字", "Typing on the paper"), phone: "none", tablet: "typing", pc: "default" },
    { id: "officeDocs", group: "media", name: T("Office 文件", "Office documents"), phone: "office", tablet: "office", pc: "default" },
    { id: "shortcuts", group: "pc", name: T("鍵盤快速鍵", "Shortcuts"), phone: "none", tablet: "none", pc: "default" },
    { id: "rightClick", group: "pc", name: T("右鍵選單", "Right click"), phone: "none", tablet: "none", pc: "default" },
    { id: "commandList", group: "pc", name: T("指令清單", "Command list"), phone: "none", tablet: "none", pc: "default" },
    { id: "localModel", group: "pc", name: T("本機模型生成筆記", "Notes by local model"), phone: "none", tablet: "none", pc: "default" },
    { id: "aiZet", group: "pc", name: T("AI 讀取與寫入筆記", "AI reads and writes notes"), phone: "none", tablet: "none", pc: "default" },
  ];

  const featureMap = Object.create(null);
  const packFeatures = Object.create(null);
  for (const p of PACKS) packFeatures[p.id] = [];
  for (const f of FEATURES) {
    featureMap[f.id] = f;
    for (const dev of DEVICES) {
      const spec = f[dev];
      if (packFeatures[spec] && !packFeatures[spec].includes(f.id)) packFeatures[spec].push(f.id);
    }
  }

  const resolveFor = (f, dev, kb) => {
    const spec = f[dev];
    if (spec === "default") return { mode: "default", pack: null, size: 0 };
    if (spec === "none") return { mode: "none", pack: null, size: 0 };
    const p = packMap[spec];
    if (!p || (p.keyboard && !kb)) return { mode: "none", pack: null, size: 0 };
    return { mode: "addon", pack: p.id, size: p.size };
  };

  const stateOf = (f) => {
    const r = resolveFor(f, device, keyboard);
    const active = r.mode === "default" || (r.mode === "addon" && installed.has(r.pack));
    return { mode: r.mode, pack: r.pack, size: r.size, active };
  };

  const has = (feature) => {
    if (typeof feature !== "string") return false;
    const f = featureMap[feature];
    return f ? stateOf(f).active : false;
  };

  const grid = () => FEATURES.map((f) => {
    const s = stateOf(f);
    return {
      id: f.id,
      name: f.name,
      group: f.group,
      mode: s.mode,
      active: s.active,
      pack: s.pack,
      size: s.size,
      byDevice: {
        phone: resolveFor(f, "phone", false),
        tablet: resolveFor(f, "tablet", true),
        pc: resolveFor(f, "pc", true),
      },
    };
  });

  const buildMenu = (ids) => {
    const out = [];
    for (const id of ids) {
      const f = featureMap[id];
      if (!f) continue;
      const s = stateOf(f);
      if (!s.active) continue;
      out.push({ id: f.id, name: f.name, group: f.group, pack: s.pack, order: out.length });
    }
    return out;
  };

  const TOOLS_ORDER = {
    phone: ["writing", "marker", "eraser", "circling", "shapes", "textBox", "tape", "audioSync", "latex", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"],
    tablet: keyboard && !pen
      ? ["writing", "marker", "eraser", "paperTyping", "circling", "shapes", "tape", "textBox", "audioSync", "latex", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"]
      : ["writing", "marker", "eraser", "circling", "shapes", "tape", "textBox", "paperTyping", "audioSync", "latex", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"],
    pc: pen
      ? ["paperTyping", "writing", "marker", "eraser", "circling", "shapes", "textBox", "tape", "latex", "audioSync", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"]
      : ["paperTyping", "textBox", "writing", "marker", "eraser", "circling", "shapes", "tape", "latex", "audioSync", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"],
  };

  const INSERT_ORDER = {
    phone: ["camera", "pictures", "audioSync", "textBox", "stickyNote", "pdf", "templates", "board", "officeDocs", "latex", "transcripts", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"],
    tablet: ["pictures", "camera", "pdf", "audioSync", "templates", "stickyNote", "textBox", "board", "paperTyping", "officeDocs", "latex", "transcripts", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage"],
    pc: ["pdf", "officeDocs", "pictures", "templates", "stickyNote", "textBox", "latex", "board", "audioSync", "transcripts", "subjectMath", "subjectPhysics", "subjectChemistry", "subjectMusic", "subjectLanguage", "camera"],
  };

  const KIT_ORDER = {
    phone: ["handwriting", "transcripts", "office", "latex", "subject-math", "subject-physics", "subject-chemistry", "subject-music", "subject-language"],
    tablet: keyboard
      ? ["typing", "handwriting", "latex", "office", "transcripts", "subject-math", "subject-physics", "subject-chemistry", "subject-music", "subject-language"]
      : ["handwriting", "latex", "office", "transcripts", "subject-math", "subject-physics", "subject-chemistry", "subject-music", "subject-language"],
    pc: [],
  };

  const SETTINGS_ORDER = {
    phone: pen
      ? ["fingerPan", "zoomLock", "leftHanded", "writingSound", "align", "pages", "templates", "bookmarks", "covers", "folders", "titleSearch", "cast", "pcHandoff", "linkedAi", "export", "handwritingRead", "handwritingTidy", "contentSearch", "transcripts"]
      : ["zoomLock", "leftHanded", "fingerPan", "writingSound", "align", "pages", "templates", "bookmarks", "covers", "folders", "titleSearch", "cast", "pcHandoff", "linkedAi", "export", "handwritingRead", "handwritingTidy", "contentSearch", "transcripts"],
    tablet: pen
      ? ["fingerPan", "leftHanded", "writingSound", "align", "zoomLock", "twoPageSpread", "pages", "templates", "bookmarks", "covers", "folders", "titleSearch", "cast", "pcHandoff", "linkedAi", "export", "handwritingRead", "handwritingTidy", "contentSearch", "transcripts"]
      : ["zoomLock", "twoPageSpread", "leftHanded", "fingerPan", "writingSound", "align", "pages", "templates", "bookmarks", "covers", "folders", "titleSearch", "cast", "pcHandoff", "linkedAi", "export", "handwritingRead", "handwritingTidy", "contentSearch", "transcripts"],
    pc: ["shortcuts", "commandList", "rightClick", "localModel", "aiZet", "linkedAi", "handwritingRead", "contentSearch", "handwritingTidy", "transcripts", "twoPageSpread", "pages", "templates", "bookmarks", "covers", "folders", "titleSearch", "export", "align", "writingSound", "zoomLock", "leftHanded"],
  };

  const tools = () => buildMenu(TOOLS_ORDER[device]);
  const insert = () => buildMenu(INSERT_ORDER[device]);
  const settings = () => buildMenu(SETTINGS_ORDER[device]);
  const kit = () => {
    const out = [];
    for (const id of KIT_ORDER[device]) {
      const p = packMap[id];
      if (!p || (p.keyboard && !keyboard)) continue;
      out.push({
        id: p.id,
        name: p.name,
        desc: p.desc,
        size: p.size,
        installed: installed.has(p.id),
        features: packFeatures[p.id].slice(),
        order: out.length,
      });
    }
    return out;
  };

  return { has, grid, insert, tools, kit, settings };
};

if (typeof module === "object" && module.exports) module.exports = TouchPlan;

// Lines that must ask TouchPlan.has(...) or use its menu lists:
// panels.js:
//   L17 papers(): filter Ink.PAPERS so "music" checks has("subjectMusic"), others has("templates").
//   L26 add(): gate image with has("pictures"), scan/camera with has("camera"), paper/shelf
//       with has("templates"); add .docx,.pptx,.xlsx to pick() only if has("officeDocs") and
//       .pdf only if has("pdf"); order insert actions with plan.insert().
//   L32 share(): gate Export with has("export"), PDF rows with has("pdf"), PNG with
//       has("pictures"), backup recording label with has("audioSync").
//   L33 share(): add a hand-to-linked-PC row when has("pcHandoff").
//   L34-35 share(): replace !c.PC with has("cast") for PC and TV/projector groups.
//   L38-44 wipe(): keep all KINDS so items made on PC can still be removed on touch devices.
//   L51 more(): gate mark/outline with has("bookmarks"), setPaper with has("templates"),
//       twin/turn/goTo with has("pages").
//   L53-54 more(): show "spread" and coverSingle only when has("twoPageSpread").
//   L55 more(): gate wipe/clear with has("eraser"), delPage with has("pages").
//   L57-62 more(): gate sound with has("writingSound"), align with has("align"), finger with
//       has("fingerPan"), lock with has("zoomLock"), left with has("leftHanded").
//   L64-68 more(): show add-ons entry when kit().length > 0; gate AI entry on any active AI
//       or has("pcHandoff"); gate bin with has("folders"); order items with plan.settings().
// assist.js:
//   L17 text -> has("handwritingRead"); L18 gist -> has("localModel").
//   L19 auto -> has("handwritingTidy"); L20 find -> has("contentSearch").
//   L21 sort -> has("localModel"); L22-23 link -> has("linkedAi"); L24 zet -> has("aiZet").
//   L28-29 is()/set(): return false when has(...) is false so stale synced flags never run.
//   L32-35 panel(): when has("pcHandoff"), offer handing the note to the linked PC.
//   L38 outgoing(): check has("linkedAi"); L40-41 incoming()/allow(): check has("aiZet").
// Other AlphaBook modules:
//   Toolbar uses plan.tools(); page typing checks has("paperTyping") else has("textBox").
//   Input handlers check has("shortcuts"), has("rightClick"), has("commandList").
//   Audio bar checks has("audioSync") and gates transcription with has("transcripts").
//   Shelf/library checks has("titleSearch"), has("covers"), has("folders"), has("board").
//   Subject panels check has("latex") and has("subjectMath".."subjectLanguage").
