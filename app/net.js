// Phones and tablets have no model of their own: an AI is one whose key the reader entered (kept by the phone, sent nowhere else).
"use strict";
if (window.BookApp?.apiList && !BookApp.pc) {
  BookApp.touch = true;
  BookApp.zet = (k, what, q) => { if (what === "list") setTimeout(() => window.appZet(k, JSON.parse(BookApp.apiList()))); else if (what === "stop") BookApp.apiStop(q); else BookApp.apiAsk(k, JSON.stringify(q)); };
  BookApp.engine = (k) => setTimeout(() => window.appEngine(k, { ready: false, can: false }));
}
const NetAi = ({ T, h, icon, btn, row, sure, say, changed }) => {
  const FIRMS = [["openai", "OpenAI", "https://api.openai.com/v1", "https://platform.openai.com/api-keys"], ["gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "https://aistudio.google.com/apikey"], ["claude", "Anthropic Claude", "https://api.anthropic.com/v1", "https://console.anthropic.com/settings/keys"], ["openrouter", "OpenRouter", "https://openrouter.ai/api/v1", "https://openrouter.ai/keys"], ["other", T("其他（OpenAI 相容）", "Other (OpenAI compatible)"), "", ""]];
  let seq = 5e8; const pending = new Map();
  const list = () => JSON.parse(BookApp.apiList()), models = (id) => new Promise((ok) => {
    const k = ++seq;
    if (!pending.size) {
      const was = window.appZet;
      window.appZet = (q, v) => {
        const fn = pending.get(q);
        if (!fn) return was?.(q, v);
        pending.delete(q);
        if (!pending.size) window.appZet = was;
        fn(v);
      };
    }
    pending.set(k, ok);
    BookApp.apiModels(k, id);
  });
  const edit = (old) => new Promise((done) => {
    let f = FIRMS.find((x) => x[0] === old?.id) || (old ? FIRMS.at(-1) : FIRMS[1]), made = old?.id || null, created = false, lookReq = 0;
    const dropTemp = () => { if (made && created) { BookApp.apiDrop(made); made = null; created = false; } };
    const end = (v) => { d.remove(); done(v); }, cancel = () => { dropTemp(); end(); };
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && cancel() }), line = (w, e) => h("label", { class: "netline" }, h("span", {}, w), e);
    const firm = h("select", { class: "aipick", disabled: !!old, onchange: () => { dropTemp(); f = FIRMS.find((x) => x[0] === firm.value); base.value = f[2]; base.closest("label").hidden = f[0] !== "other"; model.replaceChildren(); from.hidden = !f[3]; save.disabled = true; st.textContent = ""; } }, FIRMS.map((x) => h("option", { value: x[0] }, x[1]))), base = h("input", { type: "url", inputmode: "url", value: old?.base || f[2], placeholder: "https://", autocapitalize: "off", spellcheck: false }), key = h("input", { type: "password", autocomplete: "off", placeholder: old ? T("沿用已儲存的金鑰", "The key that is kept") : "" }), model = h("select", { class: "aipick" }, old && h("option", { value: old.model }, old.model)), st = h("small", { role: "status" }), from = h("button", { type: "button", onclick: () => window.open(f[3], "_blank", "noopener") }, T("取得金鑰", "Get a key"));
    const id = () => (f[0] === "other" ? old?.id || "other-" + Ink.id() : f[0]), name = () => (f[0] === "other" ? base.value.replace(/^https:\/\/([^/]+).*/, "$1") : f[1]);
    const testBtn = h("button", { type: "button", onclick: () => look() }, T("連線並列出模型", "Connect and list models"));
    const look = async () => {
      if (!key.value.trim() && !old) return void (st.textContent = T("請輸入金鑰", "Enter the key"));
      const cur = made || id(), isNew = !old && !created && !list().some((x) => x.id === cur);
      if (!BookApp.apiSave(cur, name(), base.value.trim(), model.value || old?.model || "", key.value.trim())) return void (st.textContent = T("位址必須以 https:// 開頭", "The address has to begin with https://"));
      made = cur; if (isNew) created = true;
      const req = ++lookReq; testBtn.disabled = true; st.textContent = T("連線中", "Connecting");
      const r = await models(cur);
      testBtn.disabled = false;
      if (req !== lookReq || !d.isConnected) { if (!d.isConnected) dropTemp(); return; }
      if (!r || r.error) { st.textContent = r?.error === "network" ? T("無法連線，請檢查網路", "No connection; check the network") : r?.error || T("無法連線，請檢查網路", "No connection; check the network"); dropTemp(); save.disabled = !old; return; }
      const l = (r.models || []).filter((m) => !/embed|tts|whisper|image|audio|realtime|moderation|dall|imagen|veo|aqa|live/i.test(m)), was = model.value || old?.model;
      model.replaceChildren(...l.map((m) => h("option", { value: m }, m)));
      if (l.includes(was)) model.value = was;
      st.textContent = T(`已連線，${l.length} 個模型`, `Connected, ${l.length} models`);
      save.disabled = !l.length;
    };
    const save = h("button", { type: "button", class: "main", disabled: !old, onclick: () => { if (BookApp.apiSave(made || id(), name(), base.value.trim(), model.value, key.value.trim())) { created = false; end(true); } else st.textContent = T("位址必須以 https:// 開頭", "The address has to begin with https://"); } }, T("儲存", "Save"));
    firm.value = f[0]; d.append(h("div", { class: "card netai", role: "dialog", "aria-label": T("AI 服務", "AI service") }, h("div", { class: "top" }, h("b", {}, T("AI 服務", "AI service")), btn("close", T("關閉", "Close"), cancel)), line(T("服務", "Service"), firm), line(T("位址", "Address"), base), line(T("金鑰", "Key"), key), h("div", { class: "end" }, from, testBtn), st, line(T("模型", "Model"), model), h("small", {}, T("金鑰加密保存在這台裝置。只有在你要求時，內容才會傳送給這個服務，費用由該服務計算。", "The key is kept encrypted on this device. Content is sent to this service only when you ask for it; the service charges for it.")), h("div", { class: "end" }, save))); base.closest("label").hidden = f[0] !== "other"; from.hidden = !f[3]; document.body.append(d);
  });
  const section = () => { const box = h("div", { class: "group2" }), show = () => { box.replaceChildren(...list().map((x) => h("div", { class: "row pick tall" }, h("span", {}, x.name, h("small", {}, x.model)), btn("pen", T("編輯", "Edit"), async () => { if (await edit(x)) { changed(); show(); } }), btn("bin", T("移除", "Remove"), () => sure(T(`移除「${x.name}」和它的金鑰？`, `Remove “${x.name}” and its key?`), T("移除", "Remove"), () => { BookApp.apiDrop(x.id); changed(); show(); })))), row("plus", T("加入 AI 服務", "Add an AI service"), async () => { if (await edit()) { changed(); show(); } })); }; show(); return [h("div", { class: "cap2" }, "AI"), box, h("small", { class: "aihint" }, T("用於整理重點、寫成筆記與處理文字。沒有網路時無法使用，其他功能不受影響。", "For main points, whole notes and work on text. Not available without a network; everything else works."))]; };
  return { list, edit, section };
};
