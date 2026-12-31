// The AI functions of the notes. Each has its own switch, all of them are off until the user turns
// them on, and nothing they make reaches a note before it was seen.
"use strict";
const Assist = ({ T, h, btn, icon, menu, shut, mem, PC, pen, keepPen, ready }) => {
  // Before and after, drawn small: what the switch is for.
  const pic = (body) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 150 58"); s.setAttribute("class", "demo"); s.setAttribute("aria-hidden", "true"); s.innerHTML = body + '<path class="to" d="M69 29h11M76 25l4 4-4 4"/>'; return s; };
  const HAND = '<g class="ink"><path d="M8 24q9-3 17-2M17 12q0 12-3 18t-8 9M17 24q3 9 10 13"/><path d="M34 21q9 1 18-1M43 11v28M43 22q-4 9-10 13M43 22q4 8 11 12"/></g>', ROWS = (l) => l.map(([x, y, w, c]) => `<rect class="${c || "dim"}" x="${x}" y="${y}" width="${w}" height="4" rx="2"/>`).join("");
  const DEMO = {
    text: () => pic(HAND + '<text x="90" y="37" class="type2">大木</text>'),
    gist: () => pic(ROWS([[8, 9, 50], [8, 18, 44, "hot"], [8, 27, 50], [8, 36, 47, "hot"], [8, 45, 30], [98, 18, 44, "hot"], [98, 36, 47, "hot"]]) + '<circle class="hot" cx="91" cy="20" r="2.200"/><circle class="hot" cx="91" cy="38" r="2.200"/>'),
    find: () => pic(HAND + '<circle class="ring2" cx="112" cy="26" r="12"/><path class="ring2" d="M121 35l9 9"/><text x="105" y="31" class="type2 s">大</text>'),
    sort: () => pic([[8, 8], [26, 18], [44, 10], [16, 34], [38, 36]].map(([x, y], i) => `<rect class="${i % 2 ? "hot" : "dim"}" x="${x}" y="${y}" width="12" height="15" rx="2"/>`).join("") + '<rect class="box" x="90" y="8" width="52" height="19" rx="4"/><rect class="box" x="90" y="32" width="52" height="19" rx="4"/>' + [0, 1].map((i) => `<rect class="hot" x="${96 + i * 15}" y="11" width="10" height="13" rx="2"/>`).join("") + [0, 1, 2].map((i) => `<rect class="dim" x="${96 + i * 15}" y="35" width="10" height="13" rx="2"/>`).join("")),
    link: () => pic('<ellipse class="ring2" cx="32" cy="29" rx="27" ry="17"/><text x="13" y="34" class="type2 s">x² = 9</text><rect class="box" x="88" y="13" width="56" height="32" rx="8"/><text x="96" y="34" class="type2 s">x = ±3</text>'),
    zet: () => pic('<rect class="box" x="14" y="6" width="36" height="46" rx="4"/>' + ROWS([[20, 15, 24], [20, 24, 20], [20, 33, 24]]) + '<rect class="box" x="98" y="6" width="36" height="46" rx="4"/>' + ROWS([[104, 15, 16, "hot"], [104, 24, 24, "hot"], [104, 33, 20, "hot"]])),
    auto: () => pic('<g class="ink"><path d="M8 17q7-2 13 0M14 10v17M27 27q8 1 14 0M34 18q1 9 0 16M46 14q6 0 12-2M52 5v18"/></g><g class="ink"><path d="M89 25h13M95 17v17M107 25h13M113 17v17M125 25h13M131 17v17"/></g>'),
  };
  const LIST = [
    ["text", T("轉文字", "To text"), T("手寫與 PDF 轉成可編輯的文字", "Handwriting and PDFs as text you can edit"), true],
    ["gist", T("摘出重點", "Main points"), T("從原文挑出重要的句子，不改寫", "Picks the important sentences, rewrites nothing"), true],
    ["auto", T("自動整理字跡", "Tidy as I write"), T("書寫後自動拉直並統一大小", "Straight and even a moment after you write"), true],
    ["find", T("搜尋筆記內容", "Search inside notes"), T("手寫與 PDF 的文字也找得到", "Finds handwriting and the words of PDFs"), true],
    ["sort", T("自動分類", "Sort my notes"), T("依內容建議資料夾，由您確認後才移動", "Suggests folders; nothing moves before you agree"), true],
    PC ? null : ["link", T("連結的 AI", "Linked AI"), T("圈選內容後解題、查資料或說明", "Solve, look up or explain what you circle"), false],
    PC ? ["link", T("圈選後詢問 AI", "Ask about what I circle"), T("圖片放入右側訊息框，由您送出", "The picture goes into the message box, you send it"), false] : null,
    PC ? ["zet", T("AI 讀取與寫入筆記", "AI reads and writes notes"), T("右側的 AI 可讀取筆記，寫入前先預覽", "The AI at the right may read notes; you see what it writes first"), false] : null,
  ].filter(Boolean);
  const AIS = [["gemini", "Gemini", "https://gemini.google.com/app"], ["chatgpt", "ChatGPT", "https://chatgpt.com/"], ["claude", "Claude", "https://claude.ai/new"], ["other", T("其他", "Other"), ""]];
  let on = {}; try { on = JSON.parse(mem.npAi || "{}"); } catch { /* a damaged choice counts as off */ }
  const is = (k) => (k === "auto" ? !!pen.auto : on[k] === true), count = () => LIST.filter((x) => is(x[0])).length;
  const set = async (k, v) => { if (v && (k === "text" || k === "gist" || k === "find") && !(await ready())) return false; if (k === "auto") { pen.auto = v; keepPen(); } else { on[k] = v; mem.npAi = JSON.stringify(on); } return true; };
  const linked = () => AIS.find((a) => a[0] === on.app) || AIS[0];
  const panel = (at, then = () => {}) => {
    const word = h("small", { class: "aside" }), tell = () => { word.textContent = count() ? T(`已開啟 ${count()} 項`, `${count()} on`) : T("全部關閉", "All off"); };
    const row2 = ([k, w, sub, local]) => { const c = h("input", { type: "checkbox", class: "switch", role: "switch", checked: is(k), "aria-label": w, onchange: async () => { const v = c.checked; if (!(await set(k, v))) c.checked = false; tell(); more(); then(k); } }); return h("label", { class: "row flip fn" }, DEMO[k](), h("span", {}, w, h("small", {}, sub), !local && h("small", { class: "where" }, PC ? T("傳送至您在 AlphaZet 選擇的 AI", "Goes to the AI you chose in AlphaZet") : T("傳送至您選擇的 AI", "Goes to the AI you choose"))), c); };
    const extra = h("div", {}), more = () => { extra.replaceChildren(...(PC || !is("link") ? [] : [h("div", { class: "cap2" }, T("連結的 AI", "Linked AI")), h("div", { class: "papers" }, AIS.map(([k, w]) => h("button", { type: "button", class: linked()[0] === k ? "on" : "", "aria-pressed": String(linked()[0] === k), onclick: () => { on.app = k; mem.npAi = JSON.stringify(on); more(); } }, w)))])); };
    tell(); more(); menu(at, h("div", { class: "head2" }, h("b", {}, T("AI 功能", "AI functions")), word), h("div", { class: "group2" }, LIST.map(row2)), extra, h("p", {}, T("各項可分別開啟，結果都會先預覽，確認後才放入筆記。", "Switch on what you want. You see every result before it goes into a note.")));
  };

  const card = (title, body, end, done) => { const d = h("div", { class: "veil" }, h("div", { class: "card read", role: "dialog", "aria-modal": "true", "aria-label": title }, h("div", { class: "top" }, h("b", {}, title), btn("close", T("關閉", "Close"), () => close(null))), body, h("div", { class: "end" }, end))), close = (v) => { if (!d.isConnected) return; d.remove(); done(v); }; d.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(null); } }); document.body.append(d); d.querySelector(".end .main")?.focus(); return close; };
  // What is about to leave this device, with the words that go along; `null` when the user stops it.
  const outgoing = (blob, text) => new Promise((ok) => { const url = URL.createObjectURL(blob), area = h("textarea", { class: "words few", "aria-label": T("問題", "Question") }), a = linked(), fin = (v) => { URL.revokeObjectURL(url); ok(v && { how: v, text: area.value.trim() }); }; area.value = text; const close = card(T("預覽要傳送的內容", "What will be sent"), [h("img", { src: url, alt: T("圈選的內容", "What you circled"), class: "shot" }), area, h("small", {}, PC ? T("放入右側訊息框後，仍由您按下送出。", "It is put into the message box; you still send it yourself.") : T("只傳送這張圖片與上方文字。", "Only this picture and the words above are sent."))], PC ? [h("button", { type: "button", onclick: () => close(null) }, T("取消", "Cancel")), h("button", { type: "button", class: "main", onclick: () => close("chat") }, T("放入訊息框", "Put into the message box"))] : [a[2] && h("button", { type: "button", onclick: () => close("open") }, T(`複製圖片並開啟 ${a[1]}`, `Copy it and open ${a[1]}`)), h("button", { type: "button", class: "main", onclick: () => close("share") }, T("分享", "Share"))].filter(Boolean), fin); });
  // What the AI wants to write, before it is written.
  const incoming = (title, text) => new Promise((ok) => { const area = h("textarea", { class: "words" }); area.value = text; const close = card(title || T("AI 寫入的內容", "What the AI wrote"), [area, h("small", {}, T("將放到新的一頁，原有內容不變。", "It goes on a new page, nothing else changes."))], [h("button", { type: "button", onclick: () => close(null) }, T("不加入", "Do not add")), h("button", { type: "button", class: "main", onclick: () => close(area.value) }, T("加入筆記", "Add to the note"))], ok); });
  const allow = () => new Promise((ok) => { const close = card(T("允許 AI 讀取與寫入筆記？", "May the AI read and write notes?"), [h("span", {}, T("右側的 AI 正要使用筆記。開啟後，它讀取的頁面會傳送至您選擇的 AI，寫入前會先顯示預覽。可隨時於「更多」的 AI 功能關閉。", "The AI at the right wants to use your notes. If you allow it, the pages it reads go to the AI you chose, and you see what it writes first. You can switch it off under More, AI functions."))], [h("button", { type: "button", onclick: () => close(false) }, T("不允許", "Do not allow")), h("button", { type: "button", class: "main", onclick: () => { set("zet", true); close(true); } }, T("開啟", "Switch on"))], (v) => ok(!!v)); });
  return { is, set, count, panel, linked, outgoing, incoming, allow };
};
