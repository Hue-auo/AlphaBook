// AlphaBook Desktop Input Module — Mouse, Touchpad, Context Menu & Keyboard Shortcuts
// Pure calculation core (Node + Browser) separated from DOM/UI layer.
"use strict";

const DeskInputCore = (() => {
  const SCHEMA_VERSION = 1;

  // ───────────────────────── Physical Code & Modifier Normalization ─────────────────────────
  const MOD_ORDER = ["Ctrl", "Alt", "Shift", "Meta"];
  const MOD_CODES = new Set([
    "ControlLeft", "ControlRight",
    "AltLeft", "AltRight",
    "ShiftLeft", "ShiftRight",
    "MetaLeft", "MetaRight",
  ]);

  // Display labels for physical KeyboardEvent.code (independent of Zhuyin / IME / non-Latin layouts)
  const CODE_LABELS = {
    Space: "Space", Enter: "Enter", Escape: "Esc", Tab: "Tab",
    Backspace: "Backspace", Delete: "Del", Insert: "Ins",
    Home: "Home", End: "End", PageUp: "PgUp", PageDown: "PgDn",
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
    Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
    Backslash: "\\", Semicolon: ";", Quote: "'", Backquote: "`",
    Comma: ",", Period: ".", Slash: "/",
  };

  // Fallback map when a synthetic KeyboardEvent only supplies `key` without `code`
  const KEY_TO_CODE = {
    " ": "Space", enter: "Enter", escape: "Escape", esc: "Escape", tab: "Tab",
    backspace: "Backspace", delete: "Delete", del: "Delete", insert: "Insert",
    home: "Home", end: "End", pageup: "PageUp", pagedown: "PageDown",
    arrowup: "ArrowUp", arrowdown: "ArrowDown", arrowleft: "ArrowLeft", arrowright: "ArrowRight",
    "-": "Minus", "=": "Equal", "+": "Equal", "[": "BracketLeft", "]": "BracketRight",
    "\\": "Backslash", ";": "Semicolon", "'": "Quote", "`": "Backquote",
    ",": "Comma", ".": "Period", "/": "Slash", "?": "Slash",
  };

  const normalizeCode = (raw) => {
    if (typeof raw !== "string" || !raw) return "";
    const s = raw.trim();
    if (/^Key[A-Z]$/.test(s)) return s;
    if (/^Digit[0-9]$/.test(s)) return s;
    if (/^F([1-9]|1[0-2])$/.test(s)) return s;
    if (s in CODE_LABELS) return s;
    if (/^Numpad([0-9]|Add|Subtract|Multiply|Divide|Enter|Decimal)$/.test(s)) {
      if (s === "NumpadAdd") return "Equal";
      if (s === "NumpadSubtract") return "Minus";
      if (s === "NumpadEnter") return "Enter";
      if (/^Numpad[0-9]$/.test(s)) return "Digit" + s.slice(6);
      return s;
    }
    const low = s.toLowerCase();
    if (/^[a-z]$/.test(low)) return "Key" + low.toUpperCase();
    if (/^[0-9]$/.test(low)) return "Digit" + low;
    if (/^f([1-9]|1[0-2])$/.test(low)) return "F" + low.slice(1);
    if (low in KEY_TO_CODE) return KEY_TO_CODE[low];
    return "";
  };

  const normalizeCombo = (combo) => {
    if (typeof combo !== "string" || !combo.trim()) return "";
    const parts = combo.split("+").map((p) => p.trim()).filter(Boolean);
    const mods = new Set();
    let code = "";
    for (const p of parts) {
      const low = p.toLowerCase();
      if (low === "ctrl" || low === "control" || low === "cmdorctrl") mods.add("Ctrl");
      else if (low === "alt" || low === "option") mods.add("Alt");
      else if (low === "shift") mods.add("Shift");
      else if (low === "meta" || low === "cmd" || low === "win" || low === "super") mods.add("Meta");
      else code = normalizeCode(p);
    }
    if (!code || MOD_CODES.has(code)) return "";
    const ordered = MOD_ORDER.filter((m) => mods.has(m));
    return ordered.length ? `${ordered.join("+")}+${code}` : code;
  };

  // Convert KeyboardEvent to canonical physical combo (ignores layout/Zhuyin by preferring e.code)
  const eventToCombo = (e) => {
    if (!e) return "";
    const code = normalizeCode(e.code || "") || normalizeCode(e.key || "");
    if (!code || MOD_CODES.has(code)) return "";
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push("Ctrl");
    if (e.altKey) mods.push("Alt");
    if (e.shiftKey) mods.push("Shift");
    return mods.length ? `${mods.join("+")}+${code}` : code;
  };

  const formatCombo = (combo) => {
    const norm = normalizeCombo(combo);
    if (!norm) return "";
    return norm
      .split("+")
      .map((part) => {
        if (MOD_ORDER.includes(part)) return part;
        if (part.startsWith("Key")) return part.slice(3);
        if (part.startsWith("Digit")) return part.slice(5);
        return CODE_LABELS[part] || part;
      })
      .join("+");
  };

  const isComposingEvent = (e, state) => {
    if (!e) return false;
    return !!(e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === "Process" || state?.composing);
  };

  const isInputTarget = (target) => {
    if (!target || typeof target !== "object") return false;
    const tag = String(target.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") {
      const t = String(target.type || "text").toLowerCase();
      return !["button", "checkbox", "radio", "range", "color", "submit", "reset"].includes(t);
    }
    if (target.isContentEditable) return true;
    return false;
  };

  // ───────────────────────── Complete 135+ Default Shortcuts Table ─────────────────────────
  // Scopes: global, note, board, easel, text, shelf
  // Every entry: { id, zh, en, cat, key, scopes, allowInInput? }
  const DEFAULT_ACTIONS = [
    // ── File & Tabs (18) ──
    { id: "file.newNote", zh: "新增筆記", en: "New note", cat: "file", key: "Ctrl+KeyN", scopes: ["global"], allowInInput: true },
    { id: "file.newInk", zh: "新增筆記（用筆寫）", en: "New note, with the pen", cat: "file", key: "Ctrl+Alt+KeyH", scopes: ["global"], allowInInput: true },
    { id: "file.newBoard", zh: "新增無邊際畫布", en: "New infinite board", cat: "file", key: "Ctrl+Shift+KeyN", scopes: ["shelf", "note", "board", "text"], allowInInput: true },
    { id: "file.newPaint", zh: "新增繪圖", en: "New painting", cat: "file", key: "Ctrl+Alt+KeyN", scopes: ["global"], allowInInput: true },
    { id: "file.newFolder", zh: "新增資料夾", en: "New folder", cat: "file", key: "Ctrl+Alt+KeyF", scopes: ["shelf"] },
    { id: "file.open", zh: "開啟檔案", en: "Open file", cat: "file", key: "Ctrl+KeyO", scopes: ["global"] },
    { id: "file.save", zh: "立即儲存", en: "Save now", cat: "file", key: "Ctrl+KeyS", scopes: ["global"], allowInInput: true },
    { id: "file.exportPdf", zh: "匯出 PDF", en: "Export PDF", cat: "file", key: "Ctrl+Shift+KeyE", scopes: ["global"], allowInInput: true },
    { id: "file.exportPng", zh: "匯出 PNG 圖片", en: "Export PNG", cat: "file", key: "Ctrl+Alt+KeyE", scopes: ["note", "board", "easel"] },
    { id: "file.print", zh: "列印", en: "Print", cat: "file", key: "Ctrl+KeyP", scopes: ["global"], allowInInput: true },
    { id: "file.import", zh: "匯入檔案", en: "Import file", cat: "file", key: "Ctrl+Shift+KeyI", scopes: ["shelf", "note", "board", "text"] },
    { id: "tab.close", zh: "關閉目前分頁", en: "Close current tab", cat: "file", key: "Ctrl+KeyW", scopes: ["global"], allowInInput: true },
    { id: "tab.closeOthers", zh: "關閉其他分頁", en: "Close other tabs", cat: "file", key: "Ctrl+Shift+KeyW", scopes: ["global"], allowInInput: true },
    { id: "tab.next", zh: "下一個分頁", en: "Next tab", cat: "file", key: "Ctrl+Tab", scopes: ["global"], allowInInput: true },
    { id: "tab.prev", zh: "上一個分頁", en: "Previous tab", cat: "file", key: "Ctrl+Shift+Tab", scopes: ["global"], allowInInput: true },
    { id: "tab.reopen", zh: "重新開啟關閉的分頁", en: "Reopen closed tab", cat: "file", key: "Ctrl+Shift+KeyT", scopes: ["global"], allowInInput: true },
    { id: "file.rename", zh: "重新命名", en: "Rename", cat: "file", key: "F2", scopes: ["global"], allowInInput: true },
    { id: "file.duplicate", zh: "製作副本", en: "Duplicate item", cat: "file", key: "Ctrl+Shift+KeyD", scopes: ["shelf", "note"] },
    { id: "file.delete", zh: "移至垃圾桶", en: "Move to trash", cat: "file", key: "Shift+Delete", scopes: ["shelf"] },

    // ── Edit & Clipboard (15) ──
    { id: "edit.undo", zh: "復原", en: "Undo", cat: "edit", key: "Ctrl+KeyZ", scopes: ["global"], allowInInput: true },
    { id: "edit.redo", zh: "重做", en: "Redo", cat: "edit", key: "Ctrl+KeyY", scopes: ["global"], allowInInput: true },
    { id: "edit.redoAlt", zh: "重做（備用）", en: "Redo (alternate)", cat: "edit", key: "Ctrl+Shift+KeyZ", scopes: ["global"], allowInInput: true },
    { id: "edit.cut", zh: "剪下", en: "Cut", cat: "edit", key: "Ctrl+KeyX", scopes: ["note", "board", "easel", "text"] },
    { id: "edit.copy", zh: "複製", en: "Copy", cat: "edit", key: "Ctrl+KeyC", scopes: ["note", "board", "easel", "text"] },
    { id: "edit.paste", zh: "貼上", en: "Paste", cat: "edit", key: "Ctrl+KeyV", scopes: ["note", "board", "easel", "text"] },
    { id: "edit.pastePlain", zh: "貼上純文字", en: "Paste plain text", cat: "edit", key: "Ctrl+Shift+KeyV", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "fig.calc", zh: "計算與單位", en: "Calculation with units", cat: "insert", key: "Ctrl+Shift+Digit1", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "fig.plot", zh: "函數圖形與物理", en: "Plots and physics", cat: "insert", key: "Ctrl+Shift+Digit2", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "fig.circuit", zh: "電路與訊號", en: "Circuits and signals", cat: "insert", key: "Ctrl+Shift+Digit3", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "fig.mech", zh: "力學與結構", en: "Mechanics and structures", cat: "insert", key: "Ctrl+Shift+Digit4", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "fig.diagram", zh: "圖表與程式碼", en: "Diagrams and code", cat: "insert", key: "Ctrl+Shift+Digit5", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "fig.sketch", zh: "草圖變工整圖", en: "Sketch to figure", cat: "insert", key: "Ctrl+Shift+Digit6", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "app.findAll", zh: "搜尋全部筆記", en: "Search all notes", cat: "view", key: "Ctrl+Shift+KeyF", scopes: ["shelf", "note", "board", "text"], allowInInput: true },
    { id: "app.commands", zh: "指令面板", en: "Command list", cat: "view", key: "F1", scopes: ["global"], allowInInput: true },
    { id: "ai.act", zh: "AI 處理文字", en: "AI on the text", cat: "text", key: "Ctrl+Shift+KeyA", scopes: ["text"], allowInInput: true },
    { id: "insert.mind", zh: "心智圖", en: "Mind map", cat: "insert", key: "Ctrl+Shift+KeyM", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "insert.photo", zh: "照片整理（黑板、投影片）", en: "Photo of a board or slide", cat: "insert", key: "Ctrl+Shift+KeyB", scopes: ["note", "board"] },
    { id: "ai.digest", zh: "整理成筆記", en: "Make a note of this", cat: "insert", key: "Ctrl+Shift+KeyG", scopes: ["note", "shelf"], allowInInput: true },
    { id: "insert.menu", zh: "插入清單", en: "Insert list", cat: "insert", key: "KeyI", scopes: ["note", "board"] },
    { id: "edit.nextObject", zh: "選取下一個物件", en: "Select the next object", cat: "edit", key: "Tab", scopes: ["note", "board"] },
    { id: "edit.prevObject", zh: "選取上一個物件", en: "Select the object before", cat: "edit", key: "Shift+Tab", scopes: ["note", "board"] },
    { id: "edit.duplicate", zh: "原地複製物件", en: "Duplicate selection", cat: "edit", key: "Ctrl+KeyD", scopes: ["note", "board", "text"] },
    { id: "edit.selectAll", zh: "全選", en: "Select all", cat: "edit", key: "Ctrl+KeyA", scopes: ["global"] },
    { id: "edit.deselectNote", zh: "取消選取", en: "Clear selection", cat: "edit", key: "Ctrl+Shift+KeyA", scopes: ["note", "board"] },
    { id: "edit.delete", zh: "刪除選取項目", en: "Delete selection", cat: "edit", key: "Delete", scopes: ["note", "board", "easel", "shelf"] },
    { id: "edit.deleteAlt", zh: "刪除（退格鍵）", en: "Delete (Backspace)", cat: "edit", key: "Backspace", scopes: ["note", "board", "easel"] },
    { id: "edit.find", zh: "搜尋", en: "Find", cat: "edit", key: "Ctrl+KeyF", scopes: ["global"], allowInInput: true },
    { id: "edit.replace", zh: "取代", en: "Find and replace", cat: "edit", key: "Ctrl+KeyH", scopes: ["text"], allowInInput: true },
    { id: "edit.cancel", zh: "取消／關閉視窗", en: "Cancel / close", cat: "edit", key: "Escape", scopes: ["global"], allowInInput: true },

    // ── View & Navigation (25) ──
    { id: "view.zoomIn", zh: "放大", en: "Zoom in", cat: "view", key: "Ctrl+Equal", scopes: ["global"], allowInInput: true },
    { id: "view.zoomOut", zh: "縮小", en: "Zoom out", cat: "view", key: "Ctrl+Minus", scopes: ["global"], allowInInput: true },
    { id: "view.zoomReset", zh: "重設縮放（100%）", en: "Reset zoom (100%)", cat: "view", key: "Ctrl+Digit0", scopes: ["global"], allowInInput: true },
    { id: "view.zoomFitPage", zh: "符合整頁", en: "Fit page", cat: "view", key: "Ctrl+Digit1", scopes: ["note", "board", "easel"] },
    { id: "view.zoomFitWidth", zh: "符合頁寬", en: "Fit width", cat: "view", key: "Ctrl+Digit2", scopes: ["note", "board"] },
    { id: "view.zoomSelection", zh: "縮放至選取範圍", en: "Zoom to selection", cat: "view", key: "Ctrl+Digit3", scopes: ["note", "board"] },
    { id: "view.fullscreen", zh: "全螢幕", en: "Toggle fullscreen", cat: "view", key: "F11", scopes: ["global"], allowInInput: true },
    { id: "view.readMode", zh: "唯讀模式", en: "Reading mode", cat: "view", key: "Ctrl+Shift+KeyR", scopes: ["note", "board", "text"], allowInInput: true },
    { id: "view.toggleSidebar", zh: "切換側欄", en: "Toggle sidebar", cat: "view", key: "Ctrl+Backslash", scopes: ["global"] },
    { id: "view.togglePages", zh: "頁面縮圖檢視", en: "Page thumbnails", cat: "view", key: "Ctrl+Shift+KeyP", scopes: ["note"] },
    { id: "view.toggleOutline", zh: "大綱與書籤", en: "Outline and bookmarks", cat: "view", key: "Ctrl+Shift+KeyO", scopes: ["note"] },
    { id: "view.toggleLayers", zh: "切換圖層面板", en: "Toggle layers panel", cat: "view", key: "F7", scopes: ["easel"] },
    { id: "view.toggleRuler", zh: "切換尺規", en: "Toggle ruler", cat: "view", key: "Ctrl+KeyR", scopes: ["note", "board", "easel"] },
    { id: "view.toggleGrid", zh: "切換格線對齊", en: "Toggle snap grid", cat: "view", key: "Ctrl+Quote", scopes: ["note", "board", "easel"] },
    { id: "view.darkMode", zh: "切換淺色／深色外觀", en: "Toggle light / dark theme", cat: "view", key: "Ctrl+Alt+KeyD", scopes: ["global"] },
    { id: "view.cheatsheet", zh: "快捷鍵速查表", en: "Shortcut cheat sheet", cat: "view", key: "Ctrl+Slash", scopes: ["global"], allowInInput: true },
    { id: "view.settings", zh: "快捷鍵設定", en: "Shortcut settings", cat: "view", key: "Ctrl+Comma", scopes: ["global"], allowInInput: true },
    { id: "nav.prevPage", zh: "上一頁", en: "Previous page", cat: "view", key: "PageUp", scopes: ["note"] },
    { id: "nav.nextPage", zh: "下一頁", en: "Next page", cat: "view", key: "PageDown", scopes: ["note"] },
    { id: "nav.firstPage", zh: "第一頁／頂端", en: "First page / top", cat: "view", key: "Home", scopes: ["note", "shelf"] },
    { id: "nav.lastPage", zh: "最後一頁／底端", en: "Last page / bottom", cat: "view", key: "End", scopes: ["note", "shelf"] },
    { id: "nav.back", zh: "返回上一位置", en: "Navigate back", cat: "view", key: "Alt+ArrowLeft", scopes: ["global"] },
    { id: "nav.forward", zh: "前往下一位置", en: "Navigate forward", cat: "view", key: "Alt+ArrowRight", scopes: ["global"] },
    { id: "nav.goToPage", zh: "跳至指定頁碼", en: "Go to page", cat: "view", key: "Ctrl+KeyG", scopes: ["note"] },
    { id: "nav.homeBoard", zh: "畫布回到起點", en: "Board return to origin", cat: "view", key: "Home", scopes: ["board"] },

    // ── Pages & Layout (11) ──
    { id: "page.addAfter", zh: "在後方新增頁面", en: "Add page after", cat: "page", key: "Ctrl+Enter", scopes: ["note"] },
    { id: "page.addBefore", zh: "在前方新增頁面", en: "Add page before", cat: "page", key: "Ctrl+Shift+Enter", scopes: ["note"] },
    { id: "page.duplicate", zh: "複製目前頁面", en: "Duplicate page", cat: "page", key: "Ctrl+Alt+KeyP", scopes: ["note"] },
    { id: "page.delete", zh: "刪除目前頁面", en: "Delete page", cat: "page", key: "Ctrl+Shift+Backspace", scopes: ["note"] },
    { id: "page.rotateRight", zh: "頁面順時針旋轉 90°", en: "Rotate page clockwise", cat: "page", key: "Ctrl+Alt+BracketRight", scopes: ["note"] },
    { id: "page.rotateLeft", zh: "頁面逆時針旋轉 90°", en: "Rotate page counter-clockwise", cat: "page", key: "Ctrl+Alt+BracketLeft", scopes: ["note"] },
    { id: "page.background", zh: "頁面背景與紙張樣式", en: "Page background", cat: "page", key: "Ctrl+Alt+KeyB", scopes: ["note", "board"] },
    { id: "page.bookmark", zh: "加入／移除書籤", en: "Toggle bookmark", cat: "page", key: "Ctrl+Alt+KeyM", scopes: ["note"] },
    { id: "page.layoutVertical", zh: "直向連續捲動", en: "Vertical scroll layout", cat: "page", key: "Alt+Digit1", scopes: ["note"] },
    { id: "page.layoutHorizontal", zh: "橫向單頁翻頁", en: "Horizontal flip layout", cat: "page", key: "Alt+Digit2", scopes: ["note"] },
    { id: "page.layoutSpread", zh: "雙頁對開檢視", en: "Two-page spread layout", cat: "page", key: "Alt+Digit3", scopes: ["note"] },

    // ── Handwriting & Board Tools (22) ──
    { id: "tool.pen", zh: "書寫筆", en: "Pen tool", cat: "tools", key: "KeyP", scopes: ["note", "board"] },
    { id: "tool.brushPen", zh: "毛筆／筆刷", en: "Brush pen", cat: "tools", key: "KeyB", scopes: ["note", "board"] },
    { id: "tool.marker", zh: "螢光筆", en: "Highlighter", cat: "tools", key: "KeyH", scopes: ["note", "board"] },
    { id: "tool.eraser", zh: "橡皮擦", en: "Eraser", cat: "tools", key: "KeyE", scopes: ["note", "board"] },
    { id: "tool.lasso", zh: "圈選工具", en: "Lasso select", cat: "tools", key: "KeyL", scopes: ["note", "board"] },
    { id: "tool.text", zh: "文字工具", en: "Text tool", cat: "tools", key: "KeyT", scopes: ["note", "board"] },
    { id: "tool.shape", zh: "形狀工具", en: "Shape tool", cat: "tools", key: "KeyS", scopes: ["note", "board"] },
    { id: "tool.sticky", zh: "便利貼工具", en: "Sticky note tool", cat: "tools", key: "KeyN", scopes: ["note", "board"] },
    { id: "tool.tape", zh: "遮蓋膠帶", en: "Tape tool", cat: "tools", key: "KeyK", scopes: ["note", "board"] },
    { id: "tool.laser", zh: "雷射筆", en: "Laser pointer", cat: "tools", key: "KeyR", scopes: ["note", "board"] },
    { id: "tool.hand", zh: "手形移動工具", en: "Hand pan tool", cat: "tools", key: "KeyV", scopes: ["note", "board"] },
    { id: "tool.connector", zh: "連接線工具", en: "Connector tool", cat: "tools", key: "KeyC", scopes: ["note", "board"] },
    { id: "tool.quickRing", zh: "開啟快捷圓環", en: "Open quick ring", cat: "tools", key: "KeyQ", scopes: ["note", "board"] },
    { id: "tool.penSizeDown", zh: "減細筆畫", en: "Decrease pen size", cat: "tools", key: "BracketLeft", scopes: ["note", "board"] },
    { id: "tool.penSizeUp", zh: "加粗筆畫", en: "Increase pen size", cat: "tools", key: "BracketRight", scopes: ["note", "board"] },
    { id: "tool.penColor1", zh: "筆色 1", en: "Pen colour 1", cat: "tools", key: "Digit1", scopes: ["note", "board"] },
    { id: "tool.penColor2", zh: "筆色 2", en: "Pen colour 2", cat: "tools", key: "Digit2", scopes: ["note", "board"] },
    { id: "tool.penColor3", zh: "筆色 3", en: "Pen colour 3", cat: "tools", key: "Digit3", scopes: ["note", "board"] },
    { id: "tool.penColor4", zh: "筆色 4", en: "Pen colour 4", cat: "tools", key: "Digit4", scopes: ["note", "board"] },
    { id: "tool.penColor5", zh: "筆色 5", en: "Pen colour 5", cat: "tools", key: "Digit5", scopes: ["note", "board"] },
    { id: "tool.timer", zh: "計時器", en: "Timer", cat: "tools", key: "Alt+KeyT", scopes: ["note", "board"] },
    { id: "tool.record", zh: "開始／停止錄音", en: "Start / stop recording", cat: "tools", key: "Alt+KeyR", scopes: ["note", "board"] },

    // ── Insert & Object Arrangement (24) ──
    { id: "insert.image", zh: "插入圖片", en: "Insert image", cat: "object", key: "Ctrl+Alt+KeyI", scopes: ["note", "board", "text"] },
    { id: "insert.table", zh: "插入表格", en: "Insert table", cat: "object", key: "Ctrl+Alt+KeyT", scopes: ["note", "board", "text"] },
    { id: "insert.formula", zh: "插入公式", en: "Insert formula", cat: "object", key: "Ctrl+Alt+KeyQ", scopes: ["note", "board", "text"] },
    { id: "insert.file", zh: "插入檔案", en: "Insert file", cat: "object", key: "Ctrl+Alt+KeyA", scopes: ["note", "board", "text"] },
    { id: "insert.sticky", zh: "插入便利貼", en: "Insert sticky note", cat: "object", key: "Ctrl+Alt+KeyS", scopes: ["note", "board"] },
    { id: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", cat: "object", key: "Ctrl+Shift+BracketRight", scopes: ["note", "board"] },
    { id: "obj.bringForward", zh: "上移一層", en: "Bring forward", cat: "object", key: "Ctrl+BracketRight", scopes: ["note", "board"] },
    { id: "obj.sendBackward", zh: "下移一層", en: "Send backward", cat: "object", key: "Ctrl+BracketLeft", scopes: ["note", "board"] },
    { id: "obj.sendToBack", zh: "移至最底層", en: "Send to back", cat: "object", key: "Ctrl+Shift+BracketLeft", scopes: ["note", "board"] },
    { id: "obj.group", zh: "群組", en: "Group", cat: "object", key: "Ctrl+Alt+KeyG", scopes: ["note", "board"] },
    { id: "obj.ungroup", zh: "取消群組", en: "Ungroup", cat: "object", key: "Ctrl+Alt+Shift+KeyG", scopes: ["note", "board"] },
    { id: "obj.lock", zh: "鎖定位置", en: "Lock position", cat: "object", key: "Ctrl+KeyL", scopes: ["note", "board"] },
    { id: "obj.unlock", zh: "解除鎖定", en: "Unlock", cat: "object", key: "Ctrl+Shift+KeyL", scopes: ["note", "board"] },
    { id: "obj.alignLeft", zh: "靠左對齊", en: "Align left", cat: "object", key: "Ctrl+Alt+ArrowLeft", scopes: ["note", "board"] },
    { id: "obj.alignCenter", zh: "水平置中", en: "Align center", cat: "object", key: "Ctrl+Alt+KeyC", scopes: ["note", "board"] },
    { id: "obj.alignRight", zh: "靠右對齊", en: "Align right", cat: "object", key: "Ctrl+Alt+ArrowRight", scopes: ["note", "board"] },
    { id: "obj.alignTop", zh: "靠上對齊", en: "Align top", cat: "object", key: "Ctrl+Alt+ArrowUp", scopes: ["note", "board"] },
    { id: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", cat: "object", key: "Ctrl+Alt+ArrowDown", scopes: ["note", "board"] },
    { id: "obj.nudgeUp", zh: "微調上移", en: "Nudge up", cat: "object", key: "ArrowUp", scopes: ["note", "board"] },
    { id: "obj.nudgeDown", zh: "微調下移", en: "Nudge down", cat: "object", key: "ArrowDown", scopes: ["note", "board"] },
    { id: "obj.nudgeLeft", zh: "微調左移", en: "Nudge left", cat: "object", key: "ArrowLeft", scopes: ["note", "board"] },
    { id: "obj.nudgeRight", zh: "微調右移", en: "Nudge right", cat: "object", key: "ArrowRight", scopes: ["note", "board"] },
    { id: "obj.ocr", zh: "手寫轉文字", en: "Handwriting to text", cat: "object", key: "Ctrl+Shift+KeyC", scopes: ["note", "board"] },
    { id: "obj.tidy", zh: "整理字跡與排版", en: "Tidy handwriting", cat: "object", key: "Ctrl+Shift+KeyU", scopes: ["note", "board"] },

    // ── Text & Typing Formatting (17) ──
    { id: "text.bold", zh: "粗體", en: "Bold", cat: "text", key: "Ctrl+KeyB", scopes: ["text"], allowInInput: true },
    { id: "text.italic", zh: "斜體", en: "Italic", cat: "text", key: "Ctrl+KeyI", scopes: ["text"], allowInInput: true },
    { id: "text.underline", zh: "底線", en: "Underline", cat: "text", key: "Ctrl+KeyU", scopes: ["text"], allowInInput: true },
    { id: "text.strike", zh: "刪除線", en: "Strikethrough", cat: "text", key: "Ctrl+Shift+KeyX", scopes: ["text"], allowInInput: true },
    { id: "text.code", zh: "行內程式碼", en: "Inline code", cat: "text", key: "Ctrl+KeyE", scopes: ["text"], allowInInput: true },
    { id: "text.link", zh: "插入連結", en: "Insert link", cat: "text", key: "Ctrl+KeyK", scopes: ["text"], allowInInput: true },
    { id: "text.highlight", zh: "文字螢光標記", en: "Highlight text", cat: "text", key: "Ctrl+Shift+KeyH", scopes: ["text"], allowInInput: true },
    { id: "text.heading1", zh: "標題 1", en: "Heading 1", cat: "text", key: "Ctrl+Alt+Digit1", scopes: ["text"], allowInInput: true },
    { id: "text.heading2", zh: "標題 2", en: "Heading 2", cat: "text", key: "Ctrl+Alt+Digit2", scopes: ["text"], allowInInput: true },
    { id: "text.heading3", zh: "標題 3", en: "Heading 3", cat: "text", key: "Ctrl+Alt+Digit3", scopes: ["text"], allowInInput: true },
    { id: "text.body", zh: "內文段落", en: "Body text", cat: "text", key: "Ctrl+Alt+Digit0", scopes: ["text"], allowInInput: true },
    { id: "text.bulletList", zh: "項目符號清單", en: "Bulleted list", cat: "text", key: "Ctrl+Shift+Digit8", scopes: ["text"], allowInInput: true },
    { id: "text.numberList", zh: "編號清單", en: "Numbered list", cat: "text", key: "Ctrl+Shift+Digit7", scopes: ["text"], allowInInput: true },
    { id: "text.todo", zh: "轉成待辦事項", en: "Convert to to-do", cat: "text", key: "Ctrl+Shift+Digit9", scopes: ["text"], allowInInput: true },
    { id: "text.clearFormat", zh: "清除格式", en: "Clear formatting", cat: "text", key: "Ctrl+Space", scopes: ["text"], allowInInput: true },
    { id: "text.searchSelected", zh: "搜尋選取的字", en: "Search selected text", cat: "text", key: "", scopes: ["text"], allowInInput: true },
    { id: "text.makeFlashcard", zh: "建立字卡", en: "Create flashcard", cat: "text", key: "Ctrl+Alt+KeyK", scopes: ["text"], allowInInput: true },

    // ── Painting / Easel (30) ──
    { id: "paint.brush", zh: "筆刷", en: "Brush", cat: "easel", key: "KeyB", scopes: ["easel"] },
    { id: "paint.eraser", zh: "橡皮擦", en: "Eraser", cat: "easel", key: "KeyE", scopes: ["easel"] },
    { id: "paint.smudge", zh: "塗抹", en: "Smudge", cat: "easel", key: "KeyS", scopes: ["easel"] },
    { id: "paint.fill", zh: "填色與漸層", en: "Fill & gradient", cat: "easel", key: "KeyG", scopes: ["easel"] },
    { id: "paint.repair", zh: "修復與仿製", en: "Repair & clone", cat: "easel", key: "KeyJ", scopes: ["easel"] },
    { id: "paint.text", zh: "繪圖文字", en: "Paint text", cat: "easel", key: "KeyT", scopes: ["easel"] },
    { id: "paint.picker", zh: "取色滴管", en: "Eyedropper", cat: "easel", key: "KeyI", scopes: ["easel"] },
    { id: "paint.select", zh: "選取工具", en: "Selection tool", cat: "easel", key: "KeyL", scopes: ["easel"] },
    { id: "paint.move", zh: "移動與變形", en: "Move & transform", cat: "easel", key: "KeyV", scopes: ["easel"] },
    { id: "paint.liquify", zh: "液化", en: "Liquify", cat: "easel", key: "KeyY", scopes: ["easel"] },
    { id: "paint.hand", zh: "移動畫布", en: "Pan canvas", cat: "easel", key: "KeyH", scopes: ["easel"] },
    { id: "paint.brushSizeDown", zh: "縮小筆刷尺寸", en: "Decrease brush size", cat: "easel", key: "BracketLeft", scopes: ["easel"] },
    { id: "paint.brushSizeUp", zh: "放大筆刷尺寸", en: "Increase brush size", cat: "easel", key: "BracketRight", scopes: ["easel"] },
    { id: "paint.brushHardnessDown", zh: "降低筆刷硬度", en: "Decrease brush hardness", cat: "easel", key: "Shift+BracketLeft", scopes: ["easel"] },
    { id: "paint.brushHardnessUp", zh: "提高筆刷硬度", en: "Increase brush hardness", cat: "easel", key: "Shift+BracketRight", scopes: ["easel"] },
    { id: "paint.transform", zh: "自由變形", en: "Free transform", cat: "easel", key: "Ctrl+KeyT", scopes: ["easel"] },
    { id: "paint.deselect", zh: "取消選取", en: "Deselect", cat: "easel", key: "Ctrl+KeyD", scopes: ["easel"] },
    { id: "paint.invertSelection", zh: "反轉選取範圍", en: "Invert selection", cat: "easel", key: "Ctrl+Shift+KeyI", scopes: ["easel"] },
    { id: "paint.swapColors", zh: "交換前景色與背景色", en: "Swap foreground / background", cat: "easel", key: "KeyX", scopes: ["easel"] },
    { id: "paint.defaultColors", zh: "重設黑白預設色", en: "Default black & white", cat: "easel", key: "KeyD", scopes: ["easel"] },
    { id: "paint.symmetry", zh: "左右對稱繪圖", en: "Toggle symmetry", cat: "easel", key: "KeyM", scopes: ["easel"] },
    { id: "paint.newLayer", zh: "新增圖層", en: "New layer", cat: "easel", key: "Ctrl+Shift+KeyN", scopes: ["easel"] },
    { id: "paint.duplicateLayer", zh: "複製圖層", en: "Duplicate layer", cat: "easel", key: "Ctrl+KeyJ", scopes: ["easel"] },
    { id: "paint.mergeDown", zh: "向下合併圖層", en: "Merge layer down", cat: "easel", key: "Ctrl+KeyE", scopes: ["easel"] },
    { id: "paint.layerUp", zh: "圖層上移", en: "Move layer up", cat: "easel", key: "Alt+BracketRight", scopes: ["easel"] },
    { id: "paint.layerDown", zh: "圖層下移", en: "Move layer down", cat: "easel", key: "Alt+BracketLeft", scopes: ["easel"] },
    { id: "paint.flipCanvasH", zh: "畫布左右翻轉", en: "Flip canvas horizontally", cat: "easel", key: "Shift+KeyH", scopes: ["easel"] },
    { id: "paint.rotateCanvasRight", zh: "畫布向右旋轉 90°", en: "Rotate canvas clockwise", cat: "easel", key: "Shift+KeyR", scopes: ["easel"] },
    { id: "paint.colorGrading", zh: "色相與調色", en: "Colour grading", cat: "easel", key: "Ctrl+KeyU", scopes: ["easel"] },
    { id: "paint.levels", zh: "色階調整", en: "Levels adjustment", cat: "easel", key: "Ctrl+KeyL", scopes: ["easel"] },
    { id: "paint.apply", zh: "套用目前變形或濾鏡", en: "Apply transform / filter", cat: "easel", key: "Enter", scopes: ["easel"] },
  ].map((a) => ({
    ...a,
    key: normalizeCombo(a.key),
    scopes: Array.isArray(a.scopes) ? a.scopes : ["easel"],
  }));

  const CATEGORIES = [
    { id: "file", zh: "檔案與分頁", en: "Files & Tabs" },
    { id: "edit", zh: "編輯與剪貼簿", en: "Edit & Clipboard" },
    { id: "view", zh: "檢視與導覽", en: "View & Navigation" },
    { id: "page", zh: "頁面與排版", en: "Pages & Layout" },
    { id: "tools", zh: "手寫與畫布工具", en: "Note & Board Tools" },
    { id: "object", zh: "插入與物件", en: "Insert & Objects" },
    { id: "text", zh: "文字格式", en: "Text Formatting" },
    { id: "easel", zh: "繪圖與圖層", en: "Painting & Layers" },
  ];

  const SCOPE_NAMES = {
    global: ["全域", "Global"],
    note: ["手寫頁", "Note"],
    board: ["無邊際畫布", "Board"],
    easel: ["繪圖", "Painting"],
    text: ["打字頁", "Typing"],
    shelf: ["書架", "Shelf"],
  };

  // ───────────────────────── Scope Overlap & Conflict Detection ─────────────────────────
  const scopesOverlap = (a, b) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.includes("global") || b.includes("global")) return true;
    for (const s of a) if (b.includes(s)) return true;
    return false;
  };

  const scopeMatches = (actionScopes, activeScope) => {
    if (!Array.isArray(actionScopes)) return false;
    if (actionScopes.includes("global")) return true;
    return actionScopes.includes(activeScope);
  };

  const createKeyRegistry = (initialConfig) => {
    const actions = DEFAULT_ACTIONS.map((a) => ({ ...a, scopes: [...a.scopes] }));
    const byId = new Map(actions.map((a) => [a.id, a]));
    const overrides = new Map(); // id -> normalized combo or "" (unbound)
    const undoStack = [];
    const redoStack = [];
    let wheelMode = "scroll"; // "scroll" | "zoom"

    const snapshot = () => ({
      wheelMode,
      overrides: Object.fromEntries(overrides),
    });

    const restoreSnapshot = (snap) => {
      wheelMode = snap.wheelMode === "zoom" ? "zoom" : "scroll";
      overrides.clear();
      for (const [k, v] of Object.entries(snap.overrides || {})) {
        if (byId.has(k)) overrides.set(k, v);
      }
    };

    const pushUndo = () => {
      undoStack.push(snapshot());
      if (undoStack.length > 80) undoStack.shift();
      redoStack.length = 0;
    };

    const getKey = (id) => {
      if (overrides.has(id)) return overrides.get(id);
      return byId.get(id)?.key || "";
    };

    const findConflicts = (combo, targetId) => {
      const norm = normalizeCombo(combo);
      if (!norm) return [];
      const target = byId.get(targetId);
      if (!target) return [];
      const hits = [];
      for (const a of actions) {
        if (a.id === targetId) continue;
        if (getKey(a.id) === norm && scopesOverlap(a.scopes, target.scopes)) {
          hits.push(a);
        }
      }
      return hits;
    };

    const findAllConflicts = () => {
      const conflicts = [];
      for (let i = 0; i < actions.length; i++) {
        const a = actions[i];
        const ka = getKey(a.id);
        if (!ka) continue;
        for (let j = i + 1; j < actions.length; j++) {
          const b = actions[j];
          if (getKey(b.id) === ka && scopesOverlap(a.scopes, b.scopes)) {
            conflicts.push({ key: ka, a: a.id, b: b.id });
          }
        }
      }
      return conflicts;
    };

    const setKey = (id, combo, opts = {}) => {
      if (!byId.has(id)) return { ok: false, reason: "unknown-action" };
      const norm = combo ? normalizeCombo(combo) : "";
      if (combo && !norm) return { ok: false, reason: "invalid-combo" };
      const conflicts = norm ? findConflicts(norm, id) : [];
      if (conflicts.length && !opts.force) {
        return { ok: false, reason: "conflict", conflicts };
      }
      if (!opts.silentUndo) pushUndo();
      if (conflicts.length && opts.force) {
        for (const c of conflicts) overrides.set(c.id, "");
      }
      const def = byId.get(id).key;
      if (norm === def) overrides.delete(id);
      else overrides.set(id, norm);
      return { ok: true, key: norm, cleared: conflicts.map((c) => c.id) };
    };

    const resetKey = (id) => {
      if (!byId.has(id) || !overrides.has(id)) return false;
      pushUndo();
      overrides.delete(id);
      return true;
    };

    const resetAll = () => {
      pushUndo();
      overrides.clear();
      wheelMode = "scroll";
      return true;
    };

    const setWheelMode = (mode) => {
      const next = mode === "zoom" ? "zoom" : "scroll";
      if (next === wheelMode) return false;
      pushUndo();
      wheelMode = next;
      return true;
    };

    const undo = () => {
      if (!undoStack.length) return false;
      redoStack.push(snapshot());
      restoreSnapshot(undoStack.pop());
      return true;
    };

    const redo = () => {
      if (!redoStack.length) return false;
      undoStack.push(snapshot());
      restoreSnapshot(redoStack.pop());
      return true;
    };

    const matchEvent = (e, activeScope, state) => {
      if (isComposingEvent(e, state)) return null;
      const combo = eventToCombo(e);
      if (!combo) return null;
      const inInput = isInputTarget(e.target);

      // Prefer scope-specific match over global match
      let globalHit = null;
      for (const a of actions) {
        if (getKey(a.id) !== combo) continue;
        if (!scopeMatches(a.scopes, activeScope)) continue;
        if (inInput && !a.allowInInput) continue;
        if (!a.scopes.includes("global")) return a;
        globalHit = a;
      }
      return globalHit;
    };

    const exportJSON = () =>
      JSON.stringify(
        {
          version: SCHEMA_VERSION,
          wheelMode,
          overrides: Object.fromEntries(overrides),
        },
        null,
        2
      );

    const importJSON = (raw) => {
      const parsed = parseConfig(raw);
      pushUndo();
      wheelMode = parsed.config.wheelMode;
      overrides.clear();
      for (const [id, combo] of Object.entries(parsed.config.overrides)) {
        if (byId.has(id)) overrides.set(id, combo);
      }
      return parsed;
    };

    if (initialConfig) {
      const parsed = parseConfig(initialConfig);
      wheelMode = parsed.config.wheelMode;
      for (const [id, combo] of Object.entries(parsed.config.overrides)) {
        if (byId.has(id)) overrides.set(id, combo);
      }
    }

    return {
      actions,
      byId,
      get wheelMode() { return wheelMode; },
      setWheelMode,
      getKey,
      formatKey: (id) => formatCombo(getKey(id)),
      setKey,
      resetKey,
      resetAll,
      findConflicts,
      findAllConflicts,
      matchEvent,
      exportJSON,
      importJSON,
      undo,
      redo,
      get canUndo() { return undoStack.length > 0; },
      get canRedo() { return redoStack.length > 0; },
      list: () => actions.map((a) => ({ ...a, currentKey: getKey(a.id), label: formatCombo(getKey(a.id)), customized: overrides.has(a.id) })),
    };
  };

  // Fault-tolerant JSON parser for legacy, malformed, or tampered config files
  const parseConfig = (raw) => {
    const warnings = [];
    const clean = { version: SCHEMA_VERSION, wheelMode: "scroll", overrides: {} };
    let obj = raw;
    if (typeof raw === "string") {
      try {
        obj = JSON.parse(raw);
      } catch {
        warnings.push("invalid-json");
        return { ok: false, config: clean, warnings };
      }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      warnings.push("invalid-root");
      return { ok: false, config: clean, warnings };
    }
    if (obj.wheelMode === "zoom" || obj.wheelMode === "scroll") {
      clean.wheelMode = obj.wheelMode;
    } else if (obj.wheel === "zoom" || obj.wheel === "scroll") {
      // Legacy v0 field support
      clean.wheelMode = obj.wheel;
    } else if (obj.wheelMode != null) {
      warnings.push("invalid-wheelMode");
    }

    const src = obj.overrides && typeof obj.overrides === "object" && !Array.isArray(obj.overrides)
      ? obj.overrides
      : obj.keys && typeof obj.keys === "object" && !Array.isArray(obj.keys)
        ? obj.keys
        : null;

    if (src) {
      const validIds = new Set(DEFAULT_ACTIONS.map((a) => a.id));
      for (const [id, val] of Object.entries(src)) {
        if (!validIds.has(id)) {
          warnings.push(`unknown-action:${id}`);
          continue;
        }
        if (val === "" || val === null) {
          clean.overrides[id] = "";
        } else if (typeof val === "string") {
          const norm = normalizeCombo(val);
          if (norm) clean.overrides[id] = norm;
          else warnings.push(`invalid-combo:${id}`);
        } else {
          warnings.push(`invalid-value:${id}`);
        }
      }
    }
    return { ok: warnings.length === 0, config: clean, warnings };
  };

  // ───────────────────────── Wheel & Touchpad Engine ─────────────────────────
  const createWheelEngine = (opts = {}) => {
    const state = {
      lastTime: 0,
      lastDevice: "mouse",
      trackpadAccum: 0,
      trackpadCooldownUntil: 0,
      smallDeltaStreak: 0,
    };

    // Distinguish physical mouse wheel notches vs smooth precision touchpad
    const classifyDevice = (e, now) => {
      if (e.deltaMode === 1 || e.deltaMode === 2) {
        state.smallDeltaStreak = 0;
        state.lastDevice = "mouse";
        return "mouse";
      }
      const ax = Math.abs(e.deltaX || 0);
      const ay = Math.abs(e.deltaY || 0);
      const dt = state.lastTime ? now - state.lastTime : 999;

      // Trackpad pinch emits ctrlKey with small fractional/pixel deltaY
      if (e.ctrlKey && ay > 0 && ay < 50) {
        state.lastDevice = "trackpad";
        return "trackpad";
      }
      // Simultaneous X+Y motion is almost always trackpad
      if (ax > 0 && ay > 0) {
        state.smallDeltaStreak++;
        state.lastDevice = "trackpad";
        return "trackpad";
      }
      // Classic Windows mouse wheel: exact multiples of 100 or 120 (or 53/106 on some drivers)
      const main = Math.max(ax, ay);
      const isDiscreteNotch = main >= 50 && (main % 100 === 0 || main % 120 === 0 || main % 53 === 0);
      if (isDiscreteNotch && dt > 12) {
        state.smallDeltaStreak = 0;
        state.lastDevice = "mouse";
        return "mouse";
      }
      if (main > 0 && (main < 45 || !Number.isInteger(main))) {
        state.smallDeltaStreak++;
        state.lastDevice = "trackpad";
        return "trackpad";
      }
      if (dt < 35 && state.smallDeltaStreak >= 2) {
        state.lastDevice = "trackpad";
        return "trackpad";
      }
      return state.lastDevice;
    };

    // Process a wheel event and return a pure action descriptor:
    // { type: "zoom", factor, x, y, device } | { type: "scroll", dx, dy, device } | { type: "flip", pages, device } | { type: "none", device }
    const handle = (e, ctx = {}) => {
      const now = typeof e.timeStamp === "number" && e.timeStamp > 0 ? e.timeStamp : Date.now();
      const device = classifyDevice(e, now);
      const dt = state.lastTime ? now - state.lastTime : 999;
      state.lastTime = now;

      const viewH = ctx.viewH || 800;
      const mult = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? viewH : 1;
      let dx = (e.deltaX || 0) * mult;
      let dy = (e.deltaY || 0) * mult;
      const x = ctx.x ?? e.clientX ?? 0;
      const y = ctx.y ?? e.clientY ?? 0;
      const wheelMode = ctx.wheelMode || "scroll";
      const layoutMode = ctx.layoutMode || "vertical"; // "vertical" | "horizontal" | "spread" | "board" | "easel"

      // 1. Ctrl + wheel or trackpad pinch -> cursor-centered zoom
      if (e.ctrlKey || e.metaKey) {
        const sens = device === "trackpad" ? 0.01 : 0.0024;
        const factor = Math.max(0.5, Math.min(2.0, Math.exp(-dy * sens)));
        return { type: "zoom", factor, x, y, device };
      }

      // 2. User setting "wheelMode === 'zoom'" for discrete mouse wheel (trackpad two-finger scroll still pans smoothly)
      if (wheelMode === "zoom" && device === "mouse" && !e.shiftKey) {
        const factor = Math.max(0.5, Math.min(2.0, Math.exp(-dy * 0.0024)));
        return { type: "zoom", factor, x, y, device };
      }

      // 3. Horizontal / Spread page-flip mode
      if (layoutMode === "horizontal" || layoutMode === "spread") {
        const primary = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
        if (primary === 0) return { type: "none", device };

        if (device === "mouse") {
          // Exact 1-notch = 1-page guarantee even under 200 rapid consecutive wheel events
          const dir = primary > 0 ? 1 : -1;
          const notches = Math.max(1, Math.round(Math.abs(primary) / 120));
          return { type: "flip", pages: dir * notches, device };
        }

        // Trackpad: smooth threshold + momentum guard so one swipe flips exactly 1 page
        if (dt > 140) {
          state.trackpadAccum = 0;
        }
        if (now < state.trackpadCooldownUntil) {
          return { type: "none", device };
        }
        state.trackpadAccum += primary;
        const threshold = opts.trackpadFlipThreshold || 80;
        if (Math.abs(state.trackpadAccum) >= threshold) {
          const dir = state.trackpadAccum > 0 ? 1 : -1;
          state.trackpadAccum = 0;
          state.trackpadCooldownUntil = now + (opts.trackpadCooldownMs || 260);
          return { type: "flip", pages: dir, device };
        }
        return { type: "none", device };
      }

      // 4. Shift + wheel -> horizontal scroll
      if (e.shiftKey && Math.abs(dx) < 0.01) {
        dx = dy;
        dy = 0;
      }

      return { type: "scroll", dx, dy, device };
    };

    const reset = () => {
      state.lastTime = 0;
      state.trackpadAccum = 0;
      state.trackpadCooldownUntil = 0;
      state.smallDeltaStreak = 0;
    };

    return { handle, classifyDevice, reset, state };
  };

  // ───────────────────────── Pointer & Drag Math Helpers ─────────────────────────
  const constrainAxis = (dx, dy, allowDiagonal = false) => {
    if (!allowDiagonal) {
      return Math.abs(dx) >= Math.abs(dy) ? [dx, 0] : [0, dy];
    }
    const ang = Math.atan2(dy, dx);
    const snap = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
    const dist = Math.hypot(dx, dy);
    return [Math.cos(snap) * dist, Math.sin(snap) * dist];
  };

  const computeEdgeScroll = (x, y, rect, opts = {}) => {
    const margin = opts.margin ?? 40;
    const maxSpeed = opts.maxSpeed ?? 18;
    let vx = 0;
    let vy = 0;
    if (x < rect.left + margin) {
      vx = -Math.min(1, (rect.left + margin - x) / margin) * maxSpeed;
    } else if (x > rect.right - margin) {
      vx = Math.min(1, (x - (rect.right - margin)) / margin) * maxSpeed;
    }
    if (y < rect.top + margin) {
      vy = -Math.min(1, (rect.top + margin - y) / margin) * maxSpeed;
    } else if (y > rect.bottom - margin) {
      vy = Math.min(1, (y - (rect.bottom - margin)) / margin) * maxSpeed;
    }
    return { vx, vy, active: vx !== 0 || vy !== 0 };
  };

  // Classify right-button interaction: pen side button never triggers mouse context menu
  const classifyRightPointer = (e) => {
    if (!e) return "ignore";
    if (e.pointerType === "pen") return "pen-side";
    if (e.pointerType === "touch") return "touch";
    if (e.button === 2) return "mouse-right";
    return "ignore";
  };

  // ───────────────────────── Context Menu Positioning & Safe Triangle ─────────────────────────
  const positionMenu = (anchorX, anchorY, menuW, menuH, viewW, viewH, pad = 8) => {
    let x = anchorX;
    let y = anchorY;
    let flipX = false;
    let flipY = false;

    if (x + menuW + pad > viewW) {
      x = anchorX - menuW;
      flipX = true;
    }
    if (y + menuH + pad > viewH) {
      y = anchorY - menuH;
      flipY = true;
    }
    x = Math.max(pad, Math.min(x, Math.max(pad, viewW - menuW - pad)));
    y = Math.max(pad, Math.min(y, Math.max(pad, viewH - menuH - pad)));
    return { x, y, flipX, flipY };
  };

  const positionSubmenu = (itemRect, subW, subH, viewW, viewH, pad = 8) => {
    let x = itemRect.right - 2;
    let flipX = false;
    if (x + subW + pad > viewW) {
      x = itemRect.left - subW + 2;
      flipX = true;
    }
    let y = itemRect.top - 4;
    let flipY = false;
    if (y + subH + pad > viewH) {
      y = itemRect.bottom - subH + 4;
      flipY = true;
    }
    x = Math.max(pad, Math.min(x, Math.max(pad, viewW - subW - pad)));
    y = Math.max(pad, Math.min(y, Math.max(pad, viewH - subH - pad)));
    return { x, y, flipX, flipY };
  };

  // Point-in-triangle check for forgiving diagonal submenu hover
  const pointInTriangle = (px, py, ax, ay, bx, by, cx, cy) => {
    const sign = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
    const d1 = sign(px, py, ax, ay, bx, by);
    const d2 = sign(px, py, bx, by, cx, cy);
    const d3 = sign(px, py, cx, cy, ax, ay);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
  };

  // ───────────────────────── Context Menu Blueprints ─────────────────────────
  const SEP = { sep: true };

  const MENU_SCHEMAS = {
    blank: [
      { action: "edit.paste", zh: "貼上", en: "Paste", icon: "clip" },
      { action: "edit.pastePlain", zh: "貼上純文字", en: "Paste plain text", icon: "text" },
      SEP,
      {
        id: "sub.insert", zh: "插入", en: "Insert", icon: "plus",
        sub: [
          { action: "tool.text", zh: "文字", en: "Text", icon: "text" },
          { action: "insert.image", zh: "圖片", en: "Image", icon: "image" },
          { action: "insert.table", zh: "表格", en: "Table", icon: "table" },
          { action: "insert.formula", zh: "公式", en: "Formula", icon: "sigma" },
          { action: "insert.file", zh: "檔案", en: "File", icon: "file" },
          { action: "insert.sticky", zh: "便利貼", en: "Sticky note", icon: "note" },
          { action: "tool.shape", zh: "形狀", en: "Shape", icon: "shape" },
        ],
      },
      { action: "edit.selectAll", zh: "全選", en: "Select all", icon: "lasso" },
      SEP,
      { action: "page.background", zh: "頁面背景", en: "Page background", icon: "paper" },
      { action: "page.addAfter", zh: "新增頁面", en: "Add page", icon: "addpage" },
      {
        id: "sub.zoom", zh: "縮放", en: "Zoom", icon: "fit",
        sub: [
          { action: "view.zoomIn", zh: "放大", en: "Zoom in", icon: "plus" },
          { action: "view.zoomOut", zh: "縮小", en: "Zoom out", icon: "collapse" },
          { action: "view.zoomReset", zh: "100%", en: "100%", icon: "fit" },
          { action: "view.zoomFitWidth", zh: "符合頁寬", en: "Fit width", icon: "fit" },
          { action: "view.zoomFitPage", zh: "符合整頁", en: "Fit page", icon: "page1" },
        ],
      },
    ],

    text: [
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.paste", zh: "貼上", en: "Paste", icon: "clip" },
      { action: "edit.pastePlain", zh: "貼上純文字", en: "Paste plain text", icon: "text" },
      SEP,
      {
        id: "sub.format", zh: "格式", en: "Format", icon: "bold_italic",
        sub: [
          { action: "text.bold", zh: "粗體", en: "Bold", icon: "bold_italic" },
          { action: "text.italic", zh: "斜體", en: "Italic", icon: "bold_italic" },
          { action: "text.underline", zh: "底線", en: "Underline", icon: "text" },
          { action: "text.strike", zh: "刪除線", en: "Strikethrough", icon: "text" },
          { action: "text.code", zh: "行內程式碼", en: "Inline code", icon: "text" },
          { action: "text.highlight", zh: "螢光標記", en: "Highlight", icon: "marker" },
          SEP,
          { action: "text.heading1", zh: "標題 1", en: "Heading 1", icon: "font_size" },
          { action: "text.heading2", zh: "標題 2", en: "Heading 2", icon: "font_size" },
          { action: "text.heading3", zh: "標題 3", en: "Heading 3", icon: "font_size" },
          { action: "text.clearFormat", zh: "清除格式", en: "Clear formatting", icon: "clear" },
        ],
      },
      { action: "text.link", zh: "插入連結", en: "Insert link", icon: "connect" },
      { action: "text.todo", zh: "轉成待辦", en: "Convert to to-do", icon: "check" },
      SEP,
      { action: "text.searchSelected", zh: "搜尋選取的字", en: "Search selected text", icon: "search" },
      { action: "text.makeFlashcard", zh: "建立字卡", en: "Create flashcard", icon: "bits" },
    ],

    stroke: [
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "edit.delete", zh: "刪除", en: "Delete", icon: "bin", danger: true },
      SEP,
      { action: "obj.ocr", zh: "轉成文字", en: "Convert to text", icon: "text" },
      { action: "obj.tidy", zh: "整理字跡", en: "Tidy handwriting", icon: "tidy" },
      { action: "obj.playAudio", zh: "播放當時錄音", en: "Play linked audio", icon: "play" },
      SEP,
      {
        id: "sub.order", zh: "上下層順序", en: "Arrange order", icon: "layers",
        sub: [
          { action: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", icon: "upward" },
          { action: "obj.bringForward", zh: "上移一層", en: "Bring forward", icon: "up" },
          { action: "obj.sendBackward", zh: "下移一層", en: "Send backward", icon: "down" },
          { action: "obj.sendToBack", zh: "移至最底層", en: "Send to back", icon: "downward" },
        ],
      },
      { action: "obj.lock", zh: "鎖定／解鎖", en: "Lock / unlock", icon: "lock" },
      { action: "obj.group", zh: "群組", en: "Group", icon: "bits" },
      { action: "obj.ungroup", zh: "取消群組", en: "Ungroup", icon: "bits" },
      {
        id: "sub.align", zh: "對齊", en: "Align", icon: "align",
        sub: [
          { action: "obj.alignLeft", zh: "靠左對齊", en: "Align left", icon: "al" },
          { action: "obj.alignCenter", zh: "水平置中", en: "Align center", icon: "ac" },
          { action: "obj.alignRight", zh: "靠右對齊", en: "Align right", icon: "ar" },
          { action: "obj.alignTop", zh: "靠上對齊", en: "Align top", icon: "at" },
          { action: "obj.alignMiddle", zh: "垂直置中", en: "Align middle", icon: "am" },
          { action: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", icon: "ab" },
          SEP,
          { action: "obj.distributeH", zh: "水平等距", en: "Distribute horizontally", icon: "ah" },
          { action: "obj.distributeV", zh: "垂直等距", en: "Distribute vertically", icon: "av" },
        ],
      },
      SEP,
      { action: "obj.saveImage", zh: "另存圖片", en: "Save as image", icon: "save" },
    ],

    image: [
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "edit.delete", zh: "刪除", en: "Delete", icon: "bin", danger: true },
      SEP,
      { action: "image.crop", zh: "裁切圖片", en: "Crop image", icon: "image" },
      { action: "image.rotate90", zh: "向右轉 90°", en: "Rotate 90° right", icon: "turn" },
      { action: "image.upscale", zh: "AI 提高解析度", en: "AI upscale", icon: "spark" },
      SEP,
      {
        id: "sub.order", zh: "上下層順序", en: "Arrange order", icon: "layers",
        sub: [
          { action: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", icon: "upward" },
          { action: "obj.bringForward", zh: "上移一層", en: "Bring forward", icon: "up" },
          { action: "obj.sendBackward", zh: "下移一層", en: "Send backward", icon: "down" },
          { action: "obj.sendToBack", zh: "移至最底層", en: "Send to back", icon: "downward" },
        ],
      },
      { action: "obj.lock", zh: "鎖定／解鎖", en: "Lock / unlock", icon: "lock" },
      { action: "obj.group", zh: "群組", en: "Group", icon: "bits" },
      { action: "obj.ungroup", zh: "取消群組", en: "Ungroup", icon: "bits" },
      {
        id: "sub.align", zh: "對齊", en: "Align", icon: "align",
        sub: [
          { action: "obj.alignLeft", zh: "靠左對齊", en: "Align left", icon: "al" },
          { action: "obj.alignCenter", zh: "水平置中", en: "Align center", icon: "ac" },
          { action: "obj.alignRight", zh: "靠右對齊", en: "Align right", icon: "ar" },
          { action: "obj.alignTop", zh: "靠上對齊", en: "Align top", icon: "at" },
          { action: "obj.alignMiddle", zh: "垂直置中", en: "Align middle", icon: "am" },
          { action: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", icon: "ab" },
        ],
      },
      SEP,
      { action: "obj.saveImage", zh: "另存圖片", en: "Save as image", icon: "save" },
    ],

    table: [
      { action: "table.addRowBelow", zh: "下方插入列", en: "Insert row below", icon: "table" },
      { action: "table.addRowAbove", zh: "上方插入列", en: "Insert row above", icon: "table" },
      { action: "table.addColRight", zh: "右側插入欄", en: "Insert column right", icon: "table" },
      { action: "table.addColLeft", zh: "左側插入欄", en: "Insert column left", icon: "table" },
      { action: "table.delRow", zh: "刪除列", en: "Delete row", icon: "bin" },
      { action: "table.delCol", zh: "刪除欄", en: "Delete column", icon: "bin" },
      SEP,
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "edit.delete", zh: "刪除表格", en: "Delete table", icon: "bin", danger: true },
      SEP,
      {
        id: "sub.order", zh: "上下層順序", en: "Arrange order", icon: "layers",
        sub: [
          { action: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", icon: "upward" },
          { action: "obj.bringForward", zh: "上移一層", en: "Bring forward", icon: "up" },
          { action: "obj.sendBackward", zh: "下移一層", en: "Send backward", icon: "down" },
          { action: "obj.sendToBack", zh: "移至最底層", en: "Send to back", icon: "downward" },
        ],
      },
      { action: "obj.lock", zh: "鎖定／解鎖", en: "Lock / unlock", icon: "lock" },
      { action: "obj.group", zh: "群組", en: "Group", icon: "bits" },
      { action: "obj.ungroup", zh: "取消群組", en: "Ungroup", icon: "bits" },
      {
        id: "sub.align", zh: "對齊", en: "Align", icon: "align",
        sub: [
          { action: "obj.alignLeft", zh: "靠左對齊", en: "Align left", icon: "al" },
          { action: "obj.alignCenter", zh: "水平置中", en: "Align center", icon: "ac" },
          { action: "obj.alignRight", zh: "靠右對齊", en: "Align right", icon: "ar" },
          { action: "obj.alignTop", zh: "靠上對齊", en: "Align top", icon: "at" },
          { action: "obj.alignMiddle", zh: "垂直置中", en: "Align middle", icon: "am" },
          { action: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", icon: "ab" },
        ],
      },
      { action: "obj.saveImage", zh: "另存圖片", en: "Save as image", icon: "save" },
    ],

    formula: [
      { action: "formula.edit", zh: "編輯公式", en: "Edit formula", icon: "sigma" },
      { action: "formula.copyLatex", zh: "複製 LaTeX", en: "Copy LaTeX", icon: "copy" },
      SEP,
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "edit.delete", zh: "刪除", en: "Delete", icon: "bin", danger: true },
      SEP,
      {
        id: "sub.order", zh: "上下層順序", en: "Arrange order", icon: "layers",
        sub: [
          { action: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", icon: "upward" },
          { action: "obj.bringForward", zh: "上移一層", en: "Bring forward", icon: "up" },
          { action: "obj.sendBackward", zh: "下移一層", en: "Send backward", icon: "down" },
          { action: "obj.sendToBack", zh: "移至最底層", en: "Send to back", icon: "downward" },
        ],
      },
      { action: "obj.lock", zh: "鎖定／解鎖", en: "Lock / unlock", icon: "lock" },
      { action: "obj.group", zh: "群組", en: "Group", icon: "bits" },
      { action: "obj.ungroup", zh: "取消群組", en: "Ungroup", icon: "bits" },
      {
        id: "sub.align", zh: "對齊", en: "Align", icon: "align",
        sub: [
          { action: "obj.alignLeft", zh: "靠左對齊", en: "Align left", icon: "al" },
          { action: "obj.alignCenter", zh: "水平置中", en: "Align center", icon: "ac" },
          { action: "obj.alignRight", zh: "靠右對齊", en: "Align right", icon: "ar" },
          { action: "obj.alignTop", zh: "靠上對齊", en: "Align top", icon: "at" },
          { action: "obj.alignMiddle", zh: "垂直置中", en: "Align middle", icon: "am" },
          { action: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", icon: "ab" },
        ],
      },
      { action: "obj.saveImage", zh: "另存圖片", en: "Save as image", icon: "save" },
    ],

    connector: [
      { action: "connector.styleStraight", zh: "直線連接", en: "Straight line", icon: "s_line" },
      { action: "connector.styleElbow", zh: "折線連接", en: "Elbow connector", icon: "connect" },
      { action: "connector.swapEnds", zh: "反轉箭頭方向", en: "Reverse arrow", icon: "s_arrow" },
      SEP,
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "edit.delete", zh: "刪除", en: "Delete", icon: "bin", danger: true },
      SEP,
      {
        id: "sub.order", zh: "上下層順序", en: "Arrange order", icon: "layers",
        sub: [
          { action: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", icon: "upward" },
          { action: "obj.bringForward", zh: "上移一層", en: "Bring forward", icon: "up" },
          { action: "obj.sendBackward", zh: "下移一層", en: "Send backward", icon: "down" },
          { action: "obj.sendToBack", zh: "移至最底層", en: "Send to back", icon: "downward" },
        ],
      },
      { action: "obj.lock", zh: "鎖定／解鎖", en: "Lock / unlock", icon: "lock" },
      { action: "obj.group", zh: "群組", en: "Group", icon: "bits" },
      { action: "obj.ungroup", zh: "取消群組", en: "Ungroup", icon: "bits" },
      {
        id: "sub.align", zh: "對齊", en: "Align", icon: "align",
        sub: [
          { action: "obj.alignLeft", zh: "靠左對齊", en: "Align left", icon: "al" },
          { action: "obj.alignCenter", zh: "水平置中", en: "Align center", icon: "ac" },
          { action: "obj.alignRight", zh: "靠右對齊", en: "Align right", icon: "ar" },
          { action: "obj.alignTop", zh: "靠上對齊", en: "Align top", icon: "at" },
          { action: "obj.alignMiddle", zh: "垂直置中", en: "Align middle", icon: "am" },
          { action: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", icon: "ab" },
        ],
      },
      { action: "obj.saveImage", zh: "另存圖片", en: "Save as image", icon: "save" },
    ],

    sticky: [
      { action: "sticky.edit", zh: "編輯內容", en: "Edit note", icon: "note" },
      { action: "sticky.color", zh: "更換顏色", en: "Change colour", icon: "picker" },
      SEP,
      { action: "edit.cut", zh: "剪下", en: "Cut", icon: "cut" },
      { action: "edit.copy", zh: "複製", en: "Copy", icon: "copy" },
      { action: "edit.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "edit.delete", zh: "刪除", en: "Delete", icon: "bin", danger: true },
      SEP,
      {
        id: "sub.order", zh: "上下層順序", en: "Arrange order", icon: "layers",
        sub: [
          { action: "obj.bringToFront", zh: "移至最上層", en: "Bring to front", icon: "upward" },
          { action: "obj.bringForward", zh: "上移一層", en: "Bring forward", icon: "up" },
          { action: "obj.sendBackward", zh: "下移一層", en: "Send backward", icon: "down" },
          { action: "obj.sendToBack", zh: "移至最底層", en: "Send to back", icon: "downward" },
        ],
      },
      { action: "obj.lock", zh: "鎖定／解鎖", en: "Lock / unlock", icon: "lock" },
      { action: "obj.group", zh: "群組", en: "Group", icon: "bits" },
      { action: "obj.ungroup", zh: "取消群組", en: "Ungroup", icon: "bits" },
      {
        id: "sub.align", zh: "對齊", en: "Align", icon: "align",
        sub: [
          { action: "obj.alignLeft", zh: "靠左對齊", en: "Align left", icon: "al" },
          { action: "obj.alignCenter", zh: "水平置中", en: "Align center", icon: "ac" },
          { action: "obj.alignRight", zh: "靠右對齊", en: "Align right", icon: "ar" },
          { action: "obj.alignTop", zh: "靠上對齊", en: "Align top", icon: "at" },
          { action: "obj.alignMiddle", zh: "垂直置中", en: "Align middle", icon: "am" },
          { action: "obj.alignBottom", zh: "靠下對齊", en: "Align bottom", icon: "ab" },
        ],
      },
      { action: "obj.saveImage", zh: "另存圖片", en: "Save as image", icon: "save" },
    ],

    "shelf-note": [
      { action: "shelf.open", zh: "開啟", en: "Open", icon: "book" },
      { action: "shelf.openNewTab", zh: "在新分頁開啟", en: "Open in new tab", icon: "addpage" },
      SEP,
      { action: "file.rename", zh: "重新命名", en: "Rename", icon: "pen" },
      { action: "file.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      { action: "shelf.move", zh: "移動至資料夾", en: "Move to folder", icon: "folder" },
      { action: "shelf.star", zh: "加入／移除星號", en: "Toggle star", icon: "star" },
      SEP,
      { action: "file.exportPdf", zh: "匯出", en: "Export", icon: "share" },
      { action: "file.delete", zh: "刪除", en: "Delete", icon: "bin", danger: true },
    ],

    "shelf-folder": [
      { action: "shelf.openFolder", zh: "開啟資料夾", en: "Open folder", icon: "folder" },
      { action: "file.rename", zh: "重新命名", en: "Rename", icon: "pen" },
      { action: "shelf.move", zh: "移動", en: "Move", icon: "folder" },
      SEP,
      { action: "file.exportPdf", zh: "匯出", en: "Export", icon: "share" },
      { action: "file.delete", zh: "刪除資料夾", en: "Delete folder", icon: "bin", danger: true },
    ],

    tab: [
      { action: "file.rename", zh: "重新命名", en: "Rename", icon: "pen" },
      { action: "file.duplicate", zh: "製作副本", en: "Duplicate", icon: "copy" },
      SEP,
      { action: "tab.close", zh: "關閉分頁", en: "Close tab", icon: "close" },
      { action: "tab.closeOthers", zh: "關閉其他分頁", en: "Close other tabs", icon: "close" },
      { action: "tab.closeRight", zh: "關閉右側分頁", en: "Close tabs to the right", icon: "close" },
    ],

    "page-thumb": [
      { action: "page.go", zh: "前往此頁", en: "Go to page", icon: "goto" },
      SEP,
      { action: "page.addAfter", zh: "在後方新增頁面", en: "Add page after", icon: "addpage" },
      { action: "page.addBefore", zh: "在前方新增頁面", en: "Add page before", icon: "addpage" },
      { action: "page.duplicate", zh: "製作副本", en: "Duplicate page", icon: "copy" },
      { action: "page.rotateRight", zh: "向右轉 90°", en: "Rotate right 90°", icon: "turn" },
      { action: "page.background", zh: "頁面背景", en: "Page background", icon: "paper" },
      SEP,
      { action: "file.exportPdf", zh: "匯出此頁", en: "Export page", icon: "share" },
      { action: "page.delete", zh: "刪除頁面", en: "Delete page", icon: "bin", danger: true },
    ],

    layer: [
      { action: "layer.rename", zh: "重新命名", en: "Rename layer", icon: "pen" },
      { action: "paint.duplicateLayer", zh: "製作副本", en: "Duplicate layer", icon: "copy" },
      { action: "layer.toggleVisible", zh: "顯示／隱藏", en: "Show / hide", icon: "eye" },
      SEP,
      { action: "layer.lock", zh: "鎖定圖層", en: "Lock layer", icon: "lock" },
      { action: "layer.alphaLock", zh: "鎖定透明像素", en: "Alpha lock", icon: "lock" },
      { action: "layer.clip", zh: "剪裁遮色片", en: "Clipping mask", icon: "layers" },
      SEP,
      { action: "paint.layerUp", zh: "上移圖層", en: "Move up", icon: "upward" },
      { action: "paint.layerDown", zh: "下移圖層", en: "Move down", icon: "downward" },
      { action: "paint.mergeDown", zh: "向下合併", en: "Merge down", icon: "merge" },
      SEP,
      { action: "file.exportPng", zh: "匯出圖層", en: "Export layer", icon: "save" },
      { action: "layer.delete", zh: "刪除圖層", en: "Delete layer", icon: "bin", danger: true },
    ],
  };

  // Prune unavailable items, empty submenus, and redundant separators
  const filterMenuItems = (items, isAvailable) => {
    const out = [];
    for (const item of items || []) {
      if (item.sep) {
        if (out.length && !out[out.length - 1].sep) out.push(item);
        continue;
      }
      if (item.sub) {
        const sub = filterMenuItems(item.sub, isAvailable);
        if (sub.length) out.push({ ...item, sub });
        continue;
      }
      if (item.action && isAvailable(item.action)) {
        out.push(item);
      }
    }
    while (out.length && out[out.length - 1].sep) out.pop();
    return out;
  };

  // ───────────────────────── Pure SVG & Canvas 2D Drawing Output ─────────────────────────
  const escXml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Layout keycap parts for both SVG and Canvas draw(ctx, obj)
  const layoutKeycap = (combo, opts = {}) => {
    const label = formatCombo(combo);
    const parts = label ? label.split("+") : [];
    const padX = opts.padX ?? 7;
    const h = opts.height ?? 24;
    const gap = opts.gap ?? 4;
    const items = [];
    let x = 0;
    for (const text of parts) {
      const w = Math.max(24, text.length * 8 + padX * 2);
      items.push({ text, x, y: 0, w, h });
      x += w + gap;
    }
    return { items, width: Math.max(0, x - gap), height: h };
  };

  const toSvg = (obj, opts = {}) => {
    const accent = opts.accent || "#4C5E70";
    const bg = opts.bg || "#FBFBFD";
    const ink = opts.ink || "#2F3134";
    const line = opts.line || "rgba(30,34,40,0.18)";
    if (!obj || obj.type === "keycap") {
      const lay = layoutKeycap(obj?.combo || "", opts);
      const w = Math.max(24, lay.width + 2);
      const h = lay.height + 2;
      const rects = lay.items
        .map(
          (k) =>
            `<rect x="${k.x + 1}" y="${k.y + 1}" width="${k.w}" height="${k.h}" rx="5" fill="${bg}" stroke="${line}" stroke-width="1"/>` +
            `<text x="${k.x + 1 + k.w / 2}" y="${k.y + 1 + k.h / 2 + 4}" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="11.5" font-weight="600" fill="${ink}">${escXml(k.text)}</text>`
        )
        .join("");
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${rects}</svg>`;
    }
    if (obj.type === "edge-indicator") {
      const w = obj.w || 160;
      const h = obj.h || 100;
      const m = obj.margin || 18;
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
        `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="6" fill="none" stroke="${line}" stroke-width="1.5"/>` +
        `<rect x="${m}" y="${m}" width="${w - m * 2}" height="${h - m * 2}" rx="4" fill="none" stroke="${accent}" stroke-dasharray="4 3" stroke-width="1.2"/>` +
        `</svg>`
      );
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"></svg>`;
  };

  const draw = (ctx, obj, opts = {}) => {
    if (!ctx || !obj) return;
    const bg = opts.bg || "#FBFBFD";
    const ink = opts.ink || "#2F3134";
    const line = opts.line || "rgba(30,34,40,0.22)";
    const accent = opts.accent || "#4C5E70";
    const ox = obj.x || 0;
    const oy = obj.y || 0;

    ctx.save();
    if (obj.type === "keycap") {
      const lay = layoutKeycap(obj.combo || "", opts);
      ctx.font = "600 11.5px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const k of lay.items) {
        const rx = ox + k.x;
        const ry = oy + k.y;
        const r = 5;
        ctx.beginPath();
        ctx.moveTo(rx + r, ry);
        ctx.lineTo(rx + k.w - r, ry);
        ctx.quadraticCurveTo(rx + k.w, ry, rx + k.w, ry + r);
        ctx.lineTo(rx + k.w, ry + k.h - r);
        ctx.quadraticCurveTo(rx + k.w, ry + k.h, rx + k.w - r, ry + k.h);
        ctx.lineTo(rx + r, ry + k.h);
        ctx.quadraticCurveTo(rx, ry + k.h, rx, ry + k.h - r);
        ctx.lineTo(rx, ry + r);
        ctx.quadraticCurveTo(rx, ry, rx + r, ry);
        ctx.closePath();
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.fillText(k.text, rx + k.w / 2, ry + k.h / 2 + 0.5);
      }
    } else if (obj.type === "edge-indicator") {
      const w = obj.w || 160;
      const h = obj.h || 100;
      const m = obj.margin || 18;
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + 1, oy + 1, w - 2, h - 2);
      ctx.strokeStyle = accent;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(ox + m, oy + m, w - m * 2, h - m * 2);
    }
    ctx.restore();
  };

  return {
    SCHEMA_VERSION,
    DEFAULT_ACTIONS,
    CATEGORIES,
    SCOPE_NAMES,
    MENU_SCHEMAS,
    normalizeCode,
    normalizeCombo,
    eventToCombo,
    formatCombo,
    isComposingEvent,
    isInputTarget,
    scopesOverlap,
    scopeMatches,
    createKeyRegistry,
    parseConfig,
    createWheelEngine,
    constrainAxis,
    computeEdgeScroll,
    classifyRightPointer,
    positionMenu,
    positionSubmenu,
    pointInTriangle,
    filterMenuItems,
    layoutKeycap,
    toSvg,
    draw,
  };
})();

// ───────────────────────── UI / DOM Module: DeskInput ─────────────────────────
const DeskInput = ({ T, h, icon, host = {} }) => {
  const C = DeskInputCore;
  const keys = C.createKeyRegistry(host.loadConfig?.());
  if (host.offers) { const every = keys.list; keys.list = () => every().filter((a) => host.offers(a.id)); }
  const wheel = C.createWheelEngine();

  const attachments = new Map(); // element -> { kind, listeners: [] }
  const state = {
    composing: false,
    spaceDown: false,
    activeScope: host.getScope?.() || "note",
    lastMouse: [200, 200],
    menuEl: null,
    subEl: null,
    subTimer: 0,
    subAnchor: null,
    subCursor: null,
    modalEl: null,
    edgeRaf: 0,
    dragState: null,
    rightDrag: null,
    suppressNextContext: false,
  };

  const persist = () => {
    try {
      host.saveConfig?.(keys.exportJSON());
    } catch {
      // Ignore storage quota or sandbox errors
    }
  };

  // Determine whether an action is actually wired up on host (never show dead menu items)
  const isActionWired = (actionId, ctx) => {
    if (typeof host.hasAction === "function") return !!host.hasAction(actionId, ctx);
    if (host.actions && typeof host.actions === "object") {
      const fn = host.actions[actionId];
      if (typeof fn !== "function") return false;
      if (typeof host.canRun === "function") return !!host.canRun(actionId, ctx);
      return true;
    }
    return false;
  };

  const runAction = (actionId, ctx = {}) => {
    if (typeof host.run === "function") return host.run(actionId, ctx);
    const fn = host.actions?.[actionId];
    if (typeof fn === "function") return fn(ctx);
    return false;
  };

  // ───────────────────────── Context Menu DOM ─────────────────────────
  const shutSubmenu = () => {
    clearTimeout(state.subTimer);
    state.subEl?.remove();
    state.subEl = null;
    state.subAnchor = null;
  };

  const shutMenu = () => {
    shutSubmenu();
    state.menuEl?.remove();
    state.menuEl = null;
  };

  const openMenu = (kind, target = null, coords = null) => {
    shutMenu();
    const schema = C.MENU_SCHEMAS[kind];
    if (!schema) return null;

    const ctx = { kind, target, x: coords?.x ?? state.lastMouse[0], y: coords?.y ?? state.lastMouse[1] };
    const items = C.filterMenuItems(schema, (id) => isActionWired(id, ctx));
    if (!items.length) return null;

    const buildList = (list, isSub) => {
      const box = h("div", {
        class: isSub ? "di-menu di-submenu" : "di-menu",
        role: "menu",
        tabindex: "-1",
      });

      const buttons = [];
      for (const item of list) {
        if (item.sep) {
          box.append(h("div", { class: "di-sep", role: "separator" }));
          continue;
        }
        const label = T(item.zh, item.en);
        const shortcut = item.action ? keys.formatKey(item.action) : "";
        const btnEl = h(
          "button",
          {
            type: "button",
            class: "di-item" + (item.danger ? " di-danger" : "") + (item.sub ? " di-has-sub" : ""),
            role: "menuitem",
            ...(item.sub ? { "aria-haspopup": "true", "aria-expanded": "false" } : {}),
          },
          h("span", { class: "di-ic" }, item.icon && icon ? icon(item.icon) : null),
          h("span", { class: "di-label" }, label),
          item.sub
            ? h("span", { class: "di-arrow" }, "›")
            : shortcut
              ? h("span", { class: "di-kbd" }, shortcut)
              : null
        );

        if (item.sub) {
          const openSub = () => {
            if (state.subAnchor === btnEl && state.subEl) return;
            shutSubmenu();
            state.subAnchor = btnEl;
            btnEl.setAttribute("aria-expanded", "true");
            const subBox = buildList(item.sub, true);
            document.body.append(subBox);
            const ir = btnEl.getBoundingClientRect();
            const sr = subBox.getBoundingClientRect();
            const pos = C.positionSubmenu(ir, sr.width || 190, sr.height || 160, window.innerWidth, window.innerHeight);
            subBox.style.left = pos.x + "px";
            subBox.style.top = pos.y + "px";
            state.subEl = subBox;
          };

          btnEl.addEventListener("pointerenter", () => {
            clearTimeout(state.subTimer);
            openSub();
          });
          btnEl.addEventListener("click", (e) => {
            e.stopPropagation();
            openSub();
            state.subEl?.querySelector(".di-item")?.focus();
          });
          btnEl._openSub = openSub;
        } else {
          btnEl.addEventListener("pointerenter", () => {
            if (!state.subEl) return;
            // Safe triangle + grace delay so diagonal cursor travel to submenu never closes it prematurely
            clearTimeout(state.subTimer);
            const delay = state.subCursor ? 220 : 120;
            state.subTimer = setTimeout(() => {
              if (state.subAnchor !== btnEl) shutSubmenu();
            }, delay);
          });
          btnEl.addEventListener("click", (e) => {
            e.stopPropagation();
            shutMenu();
            runAction(item.action, ctx);
          });
        }

        buttons.push(btnEl);
        box.append(btnEl);
      }

      box.addEventListener("pointermove", (e) => {
        if (isSub) {
          clearTimeout(state.subTimer);
          return;
        }
        if (state.subEl && state.subCursor) {
          const sr = state.subEl.getBoundingClientRect();
          const inTri = C.pointInTriangle(
            e.clientX, e.clientY,
            state.subCursor[0], state.subCursor[1],
            sr.left < state.subCursor[0] ? sr.right : sr.left, sr.top,
            sr.left < state.subCursor[0] ? sr.right : sr.left, sr.bottom
          );
          if (inTri) clearTimeout(state.subTimer);
        }
        state.subCursor = [e.clientX, e.clientY];
      });

      box.addEventListener("keydown", (e) => {
        const idx = buttons.indexOf(document.activeElement);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          buttons[(idx + 1) % buttons.length]?.focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
        } else if (e.key === "Home") {
          e.preventDefault();
          buttons[0]?.focus();
        } else if (e.key === "End") {
          e.preventDefault();
          buttons[buttons.length - 1]?.focus();
        } else if (e.key === "ArrowRight" && !isSub && buttons[idx]?._openSub) {
          e.preventDefault();
          buttons[idx]._openSub();
          state.subEl?.querySelector(".di-item")?.focus();
        } else if (e.key === "ArrowLeft" && isSub) {
          e.preventDefault();
          const anchor = state.subAnchor;
          shutSubmenu();
          anchor?.focus();
        } else if (e.key === "Escape") {
          e.preventDefault();
          shutMenu();
        }
      });

      return box;
    };

    const menuEl = buildList(items, false);
    document.body.append(menuEl);
    const mr = menuEl.getBoundingClientRect();
    const pos = C.positionMenu(
      ctx.x, ctx.y,
      mr.width || 220, mr.height || 260,
      window.innerWidth, window.innerHeight
    );
    menuEl.style.left = pos.x + "px";
    menuEl.style.top = pos.y + "px";
    state.menuEl = menuEl;
    menuEl.querySelector(".di-item")?.focus();
    return menuEl;
  };

  // ───────────────────────── Cheat Sheet Modal (Ctrl+/) ─────────────────────────
  const shutModal = () => {
    state.modalEl?.remove();
    state.modalEl = null;
  };

  const openSheet = () => {
    shutMenu();
    shutModal();
    let query = "";
    let scopeFilter = "all";

    const grid = h("div", { class: "di-sheet-grid" });
    const search = h("input", {
      type: "search",
      class: "di-search",
      placeholder: T("搜尋快捷鍵或動作...", "Search shortcuts or actions..."),
      "aria-label": T("搜尋快捷鍵", "Search shortcuts"),
    });
    const scopeBar = h("div", { class: "di-pills", role: "tablist" });

    const render = () => {
      const q = query.trim().toLowerCase();
      const all = keys.list();
      const cols = [];
      for (const cat of C.CATEGORIES) {
        const rows = all.filter((a) => {
          if (a.cat !== cat.id) return false;
          if (scopeFilter !== "all" && !C.scopeMatches(a.scopes, scopeFilter)) return false;
          if (!q) return true;
          return (
            a.zh.toLowerCase().includes(q) ||
            a.en.toLowerCase().includes(q) ||
            a.id.toLowerCase().includes(q) ||
            a.label.toLowerCase().includes(q)
          );
        });
        if (!rows.length) continue;
        cols.push(
          h(
            "section",
            { class: "di-sheet-sec" },
            h("h3", {}, T(cat.zh, cat.en)),
            h(
              "div",
              { class: "di-sheet-rows" },
              rows.map((a) =>
                h(
                  "div",
                  { class: "di-sheet-row" },
                  h("span", { class: "di-sheet-name" }, T(a.zh, a.en)),
                  h("kbd", { class: "di-kbd-badge" }, a.label || T("未設定", "Unbound"))
                )
              )
            )
          )
        );
      }
      grid.replaceChildren(
        ...(cols.length
          ? cols
          : [h("p", { class: "di-empty" }, T("找不到符合的快捷鍵", "No matching shortcuts"))])
      );
    };

    const scopes = [["all", T("全部", "All")], ...Object.entries(C.SCOPE_NAMES).map(([k, [zh, en]]) => [k, T(zh, en)])];
    const renderPills = () => {
      scopeBar.replaceChildren(
        ...scopes.map(([k, label]) => {
          const b = h("button", {
            type: "button",
            class: "di-pill" + (scopeFilter === k ? " on" : ""),
            role: "tab",
            "aria-selected": String(scopeFilter === k),
          }, label);
          b.addEventListener("click", () => {
            scopeFilter = k;
            renderPills();
            render();
          });
          return b;
        })
      );
    };

    search.addEventListener("input", () => {
      query = search.value;
      render();
    });

    const editBtn = h("button", { type: "button", class: "di-btn" }, T("自訂快捷鍵", "Customize"));
    editBtn.addEventListener("click", () => openSettings());

    const closeBtn = h("button", {
      type: "button",
      class: "di-icon-btn",
      "aria-label": T("關閉", "Close"),
    }, icon ? icon("close") : "×");
    closeBtn.addEventListener("click", shutModal);

    const card = h(
      "div",
      { class: "di-modal di-sheet-modal", role: "dialog", "aria-modal": "true", "aria-label": T("快捷鍵速查表", "Shortcut cheat sheet") },
      h(
        "div",
        { class: "di-modal-head" },
        h("h2", {}, T("快捷鍵速查表", "Shortcut cheat sheet")),
        h("div", { class: "di-head-acts" }, editBtn, closeBtn)
      ),
      h("div", { class: "di-modal-bar" }, search, scopeBar),
      grid
    );

    const veil = h("div", { class: "di-veil" }, card);
    veil.addEventListener("click", (e) => {
      if (e.target === veil) shutModal();
    });

    renderPills();
    render();
    document.body.append(veil);
    state.modalEl = veil;
    search.focus();
    return veil;
  };

  // ───────────────────────── Shortcut Settings Modal ─────────────────────────
  const openSettings = () => {
    shutMenu();
    shutModal();
    let query = "";
    let catFilter = "all";
    let recordingId = null;
    let conflictBox = null;

    const listEl = h("div", { class: "di-set-list" });
    const noticeEl = h("div", { class: "di-notice", role: "status", hidden: true });
    const search = h("input", {
      type: "search",
      class: "di-search",
      placeholder: T("搜尋動作或按鍵...", "Search actions or keys..."),
      "aria-label": T("搜尋快捷鍵設定", "Search shortcut settings"),
    });

    const showNotice = (msg, warn = false) => {
      noticeEl.textContent = msg;
      noticeEl.className = "di-notice" + (warn ? " di-warn" : "");
      noticeEl.hidden = !msg;
    };

    // Wheel mode toggle (Scroll vs Zoom)
    const wheelScrollBtn = h("button", { type: "button", class: "di-seg-btn" }, T("捲動", "Scroll"));
    const wheelZoomBtn = h("button", { type: "button", class: "di-seg-btn" }, T("縮放", "Zoom"));
    const syncWheelSeg = () => {
      const m = keys.wheelMode;
      wheelScrollBtn.classList.toggle("on", m === "scroll");
      wheelZoomBtn.classList.toggle("on", m === "zoom");
      wheelScrollBtn.setAttribute("aria-pressed", String(m === "scroll"));
      wheelZoomBtn.setAttribute("aria-pressed", String(m === "zoom"));
    };
    wheelScrollBtn.addEventListener("click", () => {
      keys.setWheelMode("scroll");
      persist();
      syncWheelSeg();
      syncUndoBtns();
    });
    wheelZoomBtn.addEventListener("click", () => {
      keys.setWheelMode("zoom");
      persist();
      syncWheelSeg();
      syncUndoBtns();
    });

    const undoBtn = h("button", { type: "button", class: "di-btn" }, T("復原", "Undo"));
    const redoBtn = h("button", { type: "button", class: "di-btn" }, T("重做", "Redo"));
    const syncUndoBtns = () => {
      undoBtn.disabled = !keys.canUndo;
      redoBtn.disabled = !keys.canRedo;
    };
    undoBtn.addEventListener("click", () => {
      if (keys.undo()) {
        persist();
        syncWheelSeg();
        syncUndoBtns();
        render();
      }
    });
    redoBtn.addEventListener("click", () => {
      if (keys.redo()) {
        persist();
        syncWheelSeg();
        syncUndoBtns();
        render();
      }
    });

    const render = () => {
      const q = query.trim().toLowerCase();
      const rows = keys.list().filter((a) => {
        if (catFilter !== "all" && a.cat !== catFilter) return false;
        if (!q) return true;
        return (
          a.zh.toLowerCase().includes(q) ||
          a.en.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          a.label.toLowerCase().includes(q)
        );
      });

      listEl.replaceChildren(
        ...(rows.length
          ? rows.map((a) => {
              const isRec = recordingId === a.id;
              const scopeText = a.scopes
                .map((s) => (C.SCOPE_NAMES[s] ? T(C.SCOPE_NAMES[s][0], C.SCOPE_NAMES[s][1]) : s))
                .join(" · ");

              const keyBtn = h(
                "button",
                {
                  type: "button",
                  class: "di-key-btn" + (isRec ? " recording" : "") + (a.customized ? " custom" : ""),
                },
                isRec ? T("請按下新按鍵...", "Press a new key...") : a.label || T("未設定", "Unbound")
              );
              keyBtn.addEventListener("click", () => {
                recordingId = isRec ? null : a.id;
                conflictBox = null;
                showNotice("");
                render();
              });

              const resetOne = a.customized
                ? h("button", {
                    type: "button",
                    class: "di-mini-btn",
                    title: T("回復預設", "Reset"),
                  }, T("回復", "Reset"))
                : null;
              if (resetOne) {
                resetOne.addEventListener("click", () => {
                  keys.resetKey(a.id);
                  persist();
                  syncUndoBtns();
                  render();
                });
              }

              return h(
                "div",
                { class: "di-set-row" },
                h(
                  "div",
                  { class: "di-set-info" },
                  h("span", { class: "di-set-name" }, T(a.zh, a.en)),
                  h("span", { class: "di-set-scope" }, scopeText)
                ),
                h("div", { class: "di-set-ctrl" }, resetOne, keyBtn)
              );
            })
          : [h("p", { class: "di-empty" }, T("找不到符合的項目", "No matching actions"))])
      );

      if (conflictBox) {
        const names = conflictBox.conflicts.map((c) => T(c.zh, c.en)).join("、");
        const forceBtn = h("button", { type: "button", class: "di-btn di-primary" }, T("覆蓋原按鍵", "Replace"));
        const cancelBtn = h("button", { type: "button", class: "di-btn" }, T("取消", "Cancel"));
        forceBtn.addEventListener("click", () => {
          keys.setKey(conflictBox.id, conflictBox.combo, { force: true });
          conflictBox = null;
          recordingId = null;
          persist();
          syncUndoBtns();
          showNotice(T("已更新快捷鍵", "Shortcut updated"));
          render();
        });
        cancelBtn.addEventListener("click", () => {
          conflictBox = null;
          render();
        });
        noticeEl.className = "di-notice di-warn";
        noticeEl.hidden = false;
        noticeEl.replaceChildren(
          h("span", {}, T(`按鍵 ${C.formatCombo(conflictBox.combo)} 與「${names}」衝突`, `${C.formatCombo(conflictBox.combo)} conflicts with "${names}"`)),
          h("div", { class: "di-notice-acts" }, cancelBtn, forceBtn)
        );
      }
    };

    const onCaptureKey = (e) => {
      if (!recordingId) return;
      if (C.isComposingEvent(e, state)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        recordingId = null;
        conflictBox = null;
        showNotice("");
        render();
        return;
      }
      if (e.code === "Backspace" && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        keys.setKey(recordingId, "");
        recordingId = null;
        persist();
        syncUndoBtns();
        render();
        return;
      }
      const combo = C.eventToCombo(e);
      if (!combo) return;
      const res = keys.setKey(recordingId, combo);
      if (res.ok) {
        recordingId = null;
        conflictBox = null;
        persist();
        syncUndoBtns();
        showNotice(T("已更新快捷鍵", "Shortcut updated"));
        render();
      } else if (res.reason === "conflict") {
        conflictBox = { id: recordingId, combo, conflicts: res.conflicts };
        render();
      }
    };

    search.addEventListener("input", () => {
      query = search.value;
      render();
    });

    const catSelect = h(
      "select",
      { class: "di-select", "aria-label": T("分類篩選", "Filter by category") },
      h("option", { value: "all" }, T("全部分類", "All categories")),
      ...C.CATEGORIES.map((c) => h("option", { value: c.id }, T(c.zh, c.en)))
    );
    catSelect.addEventListener("change", () => {
      catFilter = catSelect.value;
      render();
    });

    const exportBtn = h("button", { type: "button", class: "di-btn" }, T("匯出", "Export"));
    exportBtn.addEventListener("click", () => {
      const json = keys.exportJSON();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = h("a", { href: url, download: "alphabook-shortcuts.json" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(T("已匯出快捷鍵設定", "Shortcuts exported"));
    });

    const importInput = h("input", { type: "file", accept: ".json,application/json", hidden: true });
    importInput.addEventListener("change", async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = keys.importJSON(text);
        persist();
        syncWheelSeg();
        syncUndoBtns();
        render();
        showNotice(
          res.ok
            ? T("已匯入快捷鍵設定", "Shortcuts imported")
            : T(`已匯入設定（略過 ${res.warnings.length} 個無效項目）`, `Imported (${res.warnings.length} invalid entries skipped)`),
          !res.ok
        );
      } catch {
        showNotice(T("無法讀取匯入檔案", "Could not read file"), true);
      }
      importInput.value = "";
    });

    const importBtn = h("button", { type: "button", class: "di-btn" }, T("匯入", "Import"));
    importBtn.addEventListener("click", () => importInput.click());

    const resetAllBtn = h("button", { type: "button", class: "di-btn di-danger-btn" }, T("回復預設", "Reset defaults"));
    resetAllBtn.addEventListener("click", () => {
      keys.resetAll();
      recordingId = null;
      conflictBox = null;
      persist();
      syncWheelSeg();
      syncUndoBtns();
      showNotice(T("已回復全部預設值", "All defaults restored"));
      render();
    });

    const closeBtn = h("button", {
      type: "button",
      class: "di-icon-btn",
      "aria-label": T("關閉", "Close"),
    }, icon ? icon("close") : "×");
    const closeSettings = () => {
      window.removeEventListener("keydown", onCaptureKey, true);
      shutModal();
    };
    closeBtn.addEventListener("click", closeSettings);

    const card = h(
      "div",
      { class: "di-modal di-set-modal", role: "dialog", "aria-modal": "true", "aria-label": T("快捷鍵與滑鼠設定", "Shortcuts & Mouse Settings") },
      h(
        "div",
        { class: "di-modal-head" },
        h("h2", {}, T("快捷鍵與滑鼠設定", "Shortcuts & Mouse Settings")),
        h("div", { class: "di-head-acts" }, undoBtn, redoBtn, closeBtn)
      ),
      h(
        "div",
        { class: "di-wheel-bar" },
        h("span", {}, T("滾輪行為", "Mouse wheel")),
        h("div", { class: "di-seg" }, wheelScrollBtn, wheelZoomBtn)
      ),
      h("div", { class: "di-modal-bar" }, search, catSelect),
      noticeEl,
      listEl,
      h(
        "div",
        { class: "di-modal-foot" },
        resetAllBtn,
        h("div", { class: "di-foot-right" }, importInput, importBtn, exportBtn)
      )
    );

    const veil = h("div", { class: "di-veil" }, card);
    veil.addEventListener("click", (e) => {
      if (e.target === veil) closeSettings();
    });

    window.addEventListener("keydown", onCaptureKey, true);
    syncWheelSeg();
    syncUndoBtns();
    render();
    document.body.append(veil);
    state.modalEl = veil;
    search.focus();
    return veil;
  };

  // ───────────────────────── Global Listeners (Keyboard, IME, Mouse, Menu Dismiss) ─────────────────────────
  const onCompStart = () => { state.composing = true; };
  const onCompEnd = () => { state.composing = false; };

  const onGlobalPointerMove = (e) => {
    state.lastMouse = [e.clientX, e.clientY];
  };

  const onGlobalPointerDown = (e) => {
    if (state.menuEl && !state.menuEl.contains(e.target) && !state.subEl?.contains(e.target)) {
      shutMenu();
    }
  };

  const onGlobalKeyDown = (e) => {
    if (state.modalEl) {
      if (e.code === "Escape") {
        e.preventDefault();
        shutModal();
      }
      return;
    }
    if (state.menuEl) {
      if (e.code === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        shutMenu();
      }
      return;
    }
    if (C.isComposingEvent(e, state)) return;

    // Spacebar hold for pan
    if (e.code === "Space" && !e.ctrlKey && !e.altKey && !e.metaKey && !C.isInputTarget(e.target)) {
      if (!state.spaceDown) {
        state.spaceDown = true;
        host.onSpacePan?.(true);
      }
      e.preventDefault();
      return;
    }

    const scope = host.getScope?.() || state.activeScope;
    const hit = keys.matchEvent(e, scope, state);
    if (!hit) return;

    // Built-in modal shortcuts
    if (hit.id === "view.cheatsheet") {
      e.preventDefault();
      openSheet();
      return;
    }
    if (hit.id === "view.settings") {
      e.preventDefault();
      openSettings();
      return;
    }
    if (hit.id === "tool.quickRing" && typeof host.toggleRing === "function") {
      e.preventDefault();
      host.toggleRing(state.lastMouse[0], state.lastMouse[1]);
      return;
    }

    if (isActionWired(hit.id, { scope, event: e })) {
      e.preventDefault();
      runAction(hit.id, { scope, event: e });
    }
  };

  const onGlobalKeyUp = (e) => {
    if (e.code === "Space" && state.spaceDown) {
      state.spaceDown = false;
      host.onSpacePan?.(false);
    }
  };

  const onGlobalBlur = () => {
    if (state.spaceDown) {
      state.spaceDown = false;
      host.onSpacePan?.(false);
    }
    shutMenu();
  };

  if (typeof window !== "undefined") {
    window.addEventListener("compositionstart", onCompStart, true);
    window.addEventListener("compositionend", onCompEnd, true);
    window.addEventListener("pointermove", onGlobalPointerMove, { passive: true });
    window.addEventListener("pointerdown", onGlobalPointerDown, true);
    window.addEventListener("keydown", onGlobalKeyDown, true);
    window.addEventListener("keyup", onGlobalKeyUp, true);
    window.addEventListener("blur", onGlobalBlur);
  }

  // ───────────────────────── Element Attachment (`attach(el, kind)`) ─────────────────────────
  const stopEdgeScroll = () => {
    if (state.edgeRaf) {
      cancelAnimationFrame(state.edgeRaf);
      state.edgeRaf = 0;
    }
  };

  const attach = (el, kind = "note") => {
    if (!el || attachments.has(el)) return () => {};
    const listeners = [];
    const on = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts);
      listeners.push([target, type, fn, opts]);
    };

    // 1. Wheel (scroll, Shift+horizontal, Ctrl+cursor-zoom, horizontal page-flip, trackpad pinch)
    on(el, "wheel", (e) => {
      const rect = el.getBoundingClientRect();
      const layoutMode = host.getLayoutMode?.(kind, el) || (kind === "board" ? "board" : kind === "easel" ? "easel" : "vertical");
      const res = wheel.handle(e, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        viewH: rect.height || window.innerHeight,
        wheelMode: keys.wheelMode,
        layoutMode,
      });
      if (res.type === "none") {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      if (res.type === "zoom") host.onZoom?.(res.factor, res.x, res.y, res.device, kind);
      else if (res.type === "scroll") host.onScroll?.(res.dx, res.dy, res.device, kind);
      else if (res.type === "flip") host.onFlipPage?.(res.pages, res.device, kind);
    }, { passive: false });

    // 2. Pointer buttons: middle-drag pan, Space+left pan, side buttons back/forward,
    //    right-click menu vs right-hold-drag Quick Ring, pen side button passthrough,
    //    Alt+drag duplicate, Shift+drag axis lock, edge auto-scroll
    on(el, "pointerdown", (e) => {
      state.activeScope = kind;
      state.lastMouse = [e.clientX, e.clientY];

      // Side buttons (Back = 3, Forward = 4)
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        runAction(e.button === 3 ? "nav.back" : "nav.forward", { kind, event: e });
        return;
      }

      // Right button handling: pen side button NEVER opens mouse menu
      const rightKind = C.classifyRightPointer(e);
      if (rightKind === "pen-side") {
        state.suppressNextContext = true;
        return;
      }
      if (rightKind === "mouse-right") {
        state.suppressNextContext = false;
        state.rightDrag = {
          id: e.pointerId,
          x0: e.clientX,
          y0: e.clientY,
          ringOpened: false,
          el,
          kind,
          target: e.target,
        };
        return;
      }

      // Middle button OR Space + Left button -> Pan
      if (!host.ownPan && (e.button === 1 || (e.button === 0 && state.spaceDown))) {
        e.preventDefault();
        el.setPointerCapture?.(e.pointerId);
        state.dragState = {
          mode: "pan",
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          el,
          kind,
        };
        host.onPanStart?.(kind);
        return;
      }

      // Left button drag with Alt (duplicate) / Shift (axis constrain) / edge auto-scroll
      if (e.button === 0 && typeof host.onDragStart === "function") {
        const hitTarget = host.hitTarget?.(el, kind, e) || null;
        if (hitTarget) {
          state.dragState = {
            mode: "object",
            id: e.pointerId,
            x0: e.clientX,
            y0: e.clientY,
            x: e.clientX,
            y: e.clientY,
            alt: e.altKey,
            shift: e.shiftKey,
            started: false,
            el,
            kind,
            target: hitTarget,
          };
        }
      }
    });

    on(el, "pointermove", (e) => {
      // Check right-button hold-drag -> open Quick Ring
      if (state.rightDrag && state.rightDrag.id === e.pointerId) {
        const dist = Math.hypot(e.clientX - state.rightDrag.x0, e.clientY - state.rightDrag.y0);
        if (!state.rightDrag.ringOpened && dist >= 8) {
          state.rightDrag.ringOpened = true;
          state.suppressNextContext = true;
          shutMenu();
          host.openRing?.(state.rightDrag.x0, state.rightDrag.y0, e.pointerId, kind);
        }
        return;
      }

      const d = state.dragState;
      if (!d || d.id !== e.pointerId) return;

      if (d.mode === "pan") {
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        d.x = e.clientX;
        d.y = e.clientY;
        host.onScroll?.(-dx, -dy, "mouse", kind);
        return;
      }

      if (d.mode === "object") {
        let dx = e.clientX - d.x0;
        let dy = e.clientY - d.y0;
        if (!d.started && Math.hypot(dx, dy) < 4) return;
        if (!d.started) {
          d.started = true;
          host.onDragStart?.(d.target, { duplicate: d.alt, kind });
        }
        if (e.shiftKey || d.shift) {
          [dx, dy] = C.constrainAxis(dx, dy);
        }
        d.x = e.clientX;
        d.y = e.clientY;
        host.onDragMove?.(d.target, dx, dy, { shift: e.shiftKey, alt: d.alt, kind });

        // Edge auto-scroll during drag
        const rect = el.getBoundingClientRect();
        const edge = C.computeEdgeScroll(e.clientX, e.clientY, rect);
        if (edge.active && !state.edgeRaf) {
          const tick = () => {
            if (!state.dragState || state.dragState.mode !== "object") {
              stopEdgeScroll();
              return;
            }
            const r = el.getBoundingClientRect();
            const ev = C.computeEdgeScroll(state.dragState.x, state.dragState.y, r);
            if (!ev.active) {
              stopEdgeScroll();
              return;
            }
            host.onScroll?.(ev.vx, ev.vy, "edge", kind);
            state.edgeRaf = requestAnimationFrame(tick);
          };
          state.edgeRaf = requestAnimationFrame(tick);
        } else if (!edge.active) {
          stopEdgeScroll();
        }
      }
    });

    const endPointer = (e) => {
      if (state.rightDrag && state.rightDrag.id === e.pointerId) {
        state.rightDrag = null;
      }
      if (state.dragState && state.dragState.id === e.pointerId) {
        const d = state.dragState;
        state.dragState = null;
        stopEdgeScroll();
        if (d.mode === "pan") host.onPanEnd?.(kind);
        else if (d.mode === "object" && d.started) host.onDragEnd?.(d.target, { kind });
      }
    };
    on(el, "pointerup", endPointer);
    on(el, "pointercancel", endPointer);

    // 3. Context menu (right-click release without drag -> show context menu)
    on(el, "contextmenu", (e) => {
      e.preventDefault();
      if (state.suppressNextContext) {
        state.suppressNextContext = false;
        return;
      }
      if (e.pointerType === "pen") return;
      const resolved = host.resolveContext?.(el, kind, e) || { menuKind: "blank", target: e.target };
      openMenu(resolved.menuKind || "blank", resolved.target, { x: e.clientX, y: e.clientY });
    });

    // 4. Double-click to edit
    on(el, "dblclick", (e) => {
      const target = host.hitTarget?.(el, kind, e) || e.target;
      host.onDoubleClick?.(target, kind, e);
    });

    // 5. Prevent middle-click autoscroll icon on Windows WebView2
    on(el, "auxclick", (e) => {
      if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault();
    });

    attachments.set(el, { kind, listeners });
    return () => {
      const rec = attachments.get(el);
      if (!rec) return;
      for (const [t, type, fn, opts] of rec.listeners) t.removeEventListener(type, fn, opts);
      attachments.delete(el);
    };
  };

  const detach = () => {
    shutMenu();
    shutModal();
    stopEdgeScroll();
    for (const [, rec] of attachments) {
      for (const [t, type, fn, opts] of rec.listeners) t.removeEventListener(type, fn, opts);
    }
    attachments.clear();
    if (typeof window !== "undefined") {
      window.removeEventListener("compositionstart", onCompStart, true);
      window.removeEventListener("compositionend", onCompEnd, true);
      window.removeEventListener("pointermove", onGlobalPointerMove);
      window.removeEventListener("pointerdown", onGlobalPointerDown, true);
      window.removeEventListener("keydown", onGlobalKeyDown, true);
      window.removeEventListener("keyup", onGlobalKeyUp, true);
      window.removeEventListener("blur", onGlobalBlur);
    }
  };

  return {
    attach,
    menu: openMenu,
    keys,
    sheet: openSheet,
    settings: openSettings,
    detach,
  };
};

if (typeof window !== "undefined") {
  window.DeskInputCore = DeskInputCore;
  window.DeskInput = DeskInput;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { DeskInput, DeskInputCore };
}
