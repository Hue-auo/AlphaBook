// Add-ons: signed files (.abpack) that are fetched apart from the app and checked completely before anything of them is used.
"use strict";
const PACK_KEY = "f13fc962892590f74e254eaa0b1284a4d8c00f1af141b8a1e8ce204e64f9e72f5e80b2afea57d573849314cfda7c829c1247255538d8fbae8f85c2851c6df108";
const PackFile = (() => {
  const bad = (k) => Object.assign(new Error(k), { pack: k }), MOST = 200 * 1048576, NAME = /^[A-Za-z0-9][\w.-]{0,79}$/;
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), un = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));
  const v3 = (v) => { const m = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(v || ""); return m ? m.slice(1).map(Number) : null; }, older = (a, b) => { const x = v3(a), y = v3(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
  // The head of the file, once its signature is right: nothing in it counts before.
  const head = async (blob, key = PACK_KEY) => {
    if (blob.size < 72 || blob.size > MOST) throw bad("form");
    const a = new Uint8Array(await blob.slice(0, 8).arrayBuffer()), n = new DataView(a.buffer).getUint32(4, true); if (String.fromCharCode(...a.slice(0, 4)) !== "ABP1" || n < 2 || n > 1048576 || blob.size < 72 + n) throw bad("form");
    const raw = await blob.slice(8, 8 + n).arrayBuffer(), sig = await blob.slice(8 + n, 72 + n).arrayBuffer(), k = await crypto.subtle.importKey("raw", un("04" + key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, sig, raw))) throw bad("sign");
    let q; try { q = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)); } catch { throw bad("form"); }
    const l = q?.files, seen = new Set(), whole = (x) => Number.isInteger(x) && x >= 0 && x <= MOST; if (!NAME.test(q?.id || "") || !v3(q.v) || !Array.isArray(l) || !l.length || l.length > 400 || !Array.isArray(q.needs) || !q.needs.every((x) => NAME.test(x))) throw bad("form");
    let at = 72 + n, full = 0; for (const f of l) { if (!NAME.test(f?.n || "") || /\.$/.test(f.n) || seen.has(f.n.toLowerCase()) || !whole(f.size) || !whole(f.full) || !/^[0-9a-f]{64}$/.test(f.sha256 || "")) throw bad("form"); seen.add(f.n.toLowerCase()); f.at = at; at += f.size; full += f.full; }
    if (at !== blob.size || full > MOST) throw bad("form"); return { ...q, full };
  };
  const part = async (blob, f) => {
    const b = await blob.slice(f.at, f.at + f.size).arrayBuffer(); if (hex(await crypto.subtle.digest("SHA-256", b)) !== f.sha256) throw bad("sign"); if (!f.packed) { if (b.byteLength !== f.full) throw bad("form"); return new Blob([b]); }
    // What unpacks to more than the head says is stopped on the way.
    const r = new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), o = []; let n = 0; try { for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > f.full) throw 0; o.push(value); } } catch { r.cancel().catch(() => {}); throw bad("form"); } if (n !== f.full) throw bad("form"); return new Blob(o);
  };
  return { head, part, older, bad };
})();
// Where each add-on is, in the order they are asked: the release, then the folder of the test phase. What is in neither has no button.
const PACK_CLOUD = { "circuits": "16GlrtRkk1Y_PvKidTD37842cA30DPidb", "diagrams": "1O5RM1uHxSUD2aQcZGqTK3nUiLg_UFkUZ", "latex": "1JQ8sHPae6JBx-5xwQxGo8diT18ul8xv9", "live-calc": "18lrF5dsHMvcH__26x0AXBpLtS2oCv2q0", "mechanics": "1KoK6a_lLhFsldhgOldqG7iYOrp5uAHgX", "plots": "1E9U_A43LRXsiqM0OHJfnAFugRys8TDPU", "reader-ko": "1WepZc7hhrGgmIWIgZR2fIr-CZMUOCwdP", "sketch": "1h5QOkAe8k2vh8i5IjONrSJezYE-B18y4" };
const PACK_AT = Object.fromEntries(Object.entries(PACK_CLOUD).map(([k, v]) => [k, [`https://github.com/Hue-auo/AlphaZet/releases/latest/download/alphabook-${k}-1.0.0.abpack`, `https://drive.usercontent.google.com/download?id=${v}&export=download&confirm=t`]]));
const Packs = ({ T, h, icon, btn, sure, say, pick, store, address = (id) => (globalThis.BookApp?.web ? [`packs/alphabook-${id}-1.0.0.abpack`] : PACK_AT[id] || []), fetchPack = globalThis.BookApp?.fetchPack, inside = {}, key }) => {
  const LIST = [["latex", T("LaTeX 公式", "LaTeX formulas"), T("輸入與編輯數學、化學與物理公式。", "Write and edit formulas of mathematics, chemistry and physics."), 0.7], ["reader", T("文字辨識", "Text recognition"), T("手寫與圖片轉文字（中文、日文、英文）、搜尋手寫內容、圖片放大。", "Handwriting and pictures to text (Chinese, Japanese, English), search in handwriting, larger pictures."), 22], ["reader-ko", T("文字辨識：韓文", "Text recognition: Korean"), T("為文字辨識加入韓文。", "Adds Korean to text recognition."), 8.3], ["live-calc", T("計算與單位", "Calculation with units"), T("會自動重算、檢查單位的計算。", "Calculation that keeps itself up to date and checks units."), 0.1], ["plots", T("函數圖形與物理", "Plots and physics"), T("函數、向量場、3D 曲面、光學與統計圖。", "Functions, vector fields, 3D surfaces, optics and statistics."), 0.1], ["circuits", T("電路與訊號", "Circuits and signals"), T("電路圖與分析、邏輯化簡、數位波形、波德圖。", "Circuits and their analysis, logic, waveforms, Bode plots."), 0.1], ["mechanics", T("力學與結構", "Mechanics and structures"), T("自由體圖、梁、桁架、斷面、莫耳圓與工程圖。", "Free body diagrams, beams, trusses, sections, Mohr's circle, drawings."), 0.1], ["diagrams", T("圖表與程式碼", "Diagrams and code"), T("流程圖、狀態機、UML、資料結構與程式碼。", "Flowcharts, state machines, UML, data structures and code."), 0.1], ["sketch", T("草圖變工整圖", "Sketch to figure"), T("把手繪草圖變成工整、可編輯的圖。", "Turns a sketch into a clean figure that can be edited."), 0.1], ["chemistry", T("化學", "Chemistry"), T("分子結構、化學方程式、週期表、滴定曲線與製程流程圖。", "Structures, equations, the periodic table, titration curves and process diagrams."), 0.1]];
  const WHY = { form: T("這不是完整的 AlphaBook 套件檔", "This is not a complete AlphaBook add-on file"), sign: T("套件檔的簽章不符，未安裝", "The signature of the add-on does not match; it was not installed"), older: T("已安裝較新的版本", "A newer version is installed"), space: T("儲存空間不足，未安裝", "Storage is full; it was not installed") };
  let index = null, busy = false; const waits = new Set();
  const all = async () => { if (index) return index; const q = await store.json("packs/index.json").catch(() => null); index = {}; for (const [k, v] of Object.entries(q?.packs || {})) if (v?.v && Array.isArray(v.files)) index[k] = v; return index; };
  const keep = async (l) => { await store.save("packs/index.json", { v: 1, packs: l }); index = l; };
  const install = async (blob) => {
    if (busy) throw new Error(T("正在安裝另一個套件", "Another add-on is being installed")); busy = true;
    let dir = "";
    try {
      const q = await PackFile.head(blob, key), l = { ...(await all()) }, old = l[q.id]; if (old && PackFile.older(q.v, old.v)) throw PackFile.bad("older");
      dir = `packs/${q.id}/${q.v}-${Date.now().toString(36)}`; for (const f of q.files) await store.put(`${dir}/${f.n}`, await PackFile.part(blob, f));
      // Only this last step makes the new one count; until then the old one stays in use.
      l[q.id] = { v: q.v, zh: q.zh, en: q.en, about: q.about, needs: q.needs, dir, bytes: q.full, files: q.files.map((f) => f.n) }; await keep(l); if (old?.dir && old.dir !== dir) await store.drop(old.dir).catch(() => {});
      for (const f of [...waits]) f(q.id); return q.id;
    } catch (e) { if (dir && index && !Object.values(index).some((p) => p.dir === dir)) await store.drop(dir).catch(() => {}); if (e?.name === "QuotaExceededError") throw new Error(WHY.space); if (e?.pack) throw new Error(WHY[e.pack]); throw e; } finally { busy = false; }
  };
  const has = async (id) => { if (inside[id]) return true; const l = await all(), p = l[id]; return !!p && p.needs.every((n) => l[n] || inside[n]); };
  const base = async (id) => { if (inside[id]) return inside[id]; const p = (await all())[id]; return p ? store.url(p.dir) : null; };
  const remove = async (id) => { const l = { ...(await all()) }, out = [id, ...Object.keys(l).filter((k) => l[k].needs.includes(id))], dirs = out.map((k) => l[k]?.dir).filter(Boolean); for (const k of out) delete l[k]; await keep(l); for (const d of dirs) await store.drop(d).catch(() => {}); };
  const jobs = new Map(); let job = Date.now() % 1e9;
  if (typeof window !== "undefined" && fetchPack) { window.appFetching = (k, a, n) => jobs.get(k)?.step(a, n); window.appFetched = (k, ok) => { const j = jobs.get(k); jobs.delete(k); j?.end(ok); }; }
  const load = async (id, step) => {
    let last = new Error(T("無法下載套件，請檢查網路後再試", "The add-on could not be downloaded; check the network and try again"));
    for (const u of address(id)) {
      if (!fetchPack) { try { const r = await fetch(u); if (!r.ok) continue; return await install(await r.blob()); } catch (e) { last = e; continue; } }
      const k = ++job, there = await new Promise((end) => { jobs.set(k, { step, end }); fetchPack(k, u); }); if (!there) continue;
      const at = `inbox/${k}.abpack`; try { const b = await (await fetch("/shelf/" + at)).blob(); return await install(b); } catch (e) { last = e; } finally { store.drop(at).catch(() => {}); }
    }
    throw last;
  };
  const mb = (n) => (n < 1 ? n.toFixed(1) : Math.round(n)) + " MB";
  const add = async (l) => { let last = null; for (const f of l) try { last = await install(f); } catch (e) { say(e.message, true); } if (last) say(T("套件已安裝", "The add-on is installed")); return last; };
  const sheet = (want) => new Promise((done) => {
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && end(false) }), card = h("div", { class: "card settings-card packs", role: "dialog", "aria-label": T("套件", "Add-ons") });
    const end = (v) => { waits.delete(seen); d.remove(); done(v); }, seen = async (id) => { if (want && (await has(want))) end(true); else show(); };
    const show = async () => {
      const l = await all(), rows = [...LIST.filter((x) => !inside[x[0]]).filter((x) => !want || x[0] === want || LIST.length < 2), ...(want ? [] : Object.keys(l).filter((k) => !LIST.some((x) => x[0] === k)).map((k) => [k, T(l[k].zh, l[k].en), T(l[k].about?.zh || "", l[k].about?.en || ""), 0]))];
      card.replaceChildren(h("div", { class: "top" }, h("b", {}, want ? T("需要套件", "An add-on is needed") : T("套件", "Add-ons")), btn("close", T("關閉", "Close"), () => end(false))),
        h("div", { class: "settings-body" }, h("div", { class: "group2" }, rows.map(([k, w, t, n]) => { const p = l[k], to = address(k), also = Object.keys(l).filter((x) => l[x].needs.includes(k)).map((x) => T(l[x].zh, l[x].en)); return h("div", { class: "row pick tall" }, h("span", {}, w, h("small", {}, t), h("small", {}, p ? T(`版本 ${p.v}，占用 ${mb(p.bytes / 1048576)}`, `Version ${p.v}, ${mb(p.bytes / 1048576)}`) : T(`下載約 ${mb(n)}`, `About ${mb(n)} to download`))),
          p ? h("button", { type: "button", class: "warn", onclick: () => sure(also.length ? T(`移除「${w}」？「${also.join("、")}」需要它，會一併移除。筆記內容不受影響。`, `Remove “${w}”? “${also.join(", ")}” needs it and is removed too. Notes stay as they are.`) : T(`移除「${w}」？筆記內容不受影響。`, `Remove “${w}”? Notes stay as they are.`), T("移除", "Remove"), async () => { await remove(k); show(); }) }, T("移除", "Remove")) : to.length > 0 && h("button", { type: "button", onclick: async (e) => {
            if (!fetchPack) return void window.open(to[0], "_blank", "noopener"); const b = e.currentTarget; b.disabled = true; b.textContent = T("下載中", "Downloading");
            try { for (const n of k === "reader-ko" && !l.reader && !inside.reader && address("reader").length ? ["reader", k] : [k]) await load(n, (a, all2) => { b.textContent = all2 ? `${Math.floor((a * 100) / all2)}%` : mb(a / 1048576); }); say(T("套件已安裝", "The add-on is installed")); } catch (x) { say(x.message, true); if (d.isConnected) show(); }
          } }, T("下載", "Download"))); })),
          h("div", { class: "end" }, h("button", { type: "button", class: "main", onclick: async () => { const f = await pick(".abpack,application/octet-stream"); if (f.length) await add(f); } }, T("從檔案安裝", "Install from a file")))));
    };
    waits.add(seen); show(); d.append(card); document.body.append(d);
  });
  const need = async (id) => (await has(id)) || sheet(id);
  // For the guide of the first start: what can be fetched at once.
  const offers = async () => { const l = await all(); return LIST.filter((x) => !inside[x[0]] && address(x[0]).length).map(([id, name, desc, n]) => ({ id, name, desc, bytes: Math.round(n * 1048576), installed: !!l[id], kind: /^reader/.test(id) ? "hand" : "eng" })); };
  return { offers, list: all, load, install, add, remove, has, base, need, sheet };
};
if (typeof module !== "undefined") module.exports = { PackFile, Packs };
