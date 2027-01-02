// AlphaBook as a page of its own (iPhone and iPad, added by the profile): what the Android shell does, done in the browser.
"use strict";
(async () => {
  const PAGES = self.BOOK_PAGES, later = (f, ...a) => setTimeout(() => f(...a));
  const zh = () => (localStorage.npLang || navigator.language).startsWith("zh"), T = (a, b) => (zh() ? a : b);
  const tellUser = (t) => { const e = document.createElement("div"); e.className = "say"; e.setAttribute("role", "status"); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 7000); return e; };
  if (!navigator.serviceWorker) return void (document.body.textContent = T("請以 https 位址開啟 AlphaBook。", "Open AlphaBook at its https address."));
  // The first start waits until the worker answers for the notes; without it no page could be read.
  const wait = document.createElement("div"); wait.style.cssText = "position:fixed;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;gap:16px;font:16px system-ui;color:#5b6472";
  const slow = setTimeout(() => { wait.textContent = T("正在準備 AlphaBook", "Getting AlphaBook ready"); document.body.append(wait); }, 700);
  const reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => null);
  // Private windows and some company rules refuse it. Say so; a page that only waits helps nobody.
  if (!reg && !navigator.serviceWorker.controller) { clearTimeout(slow); wait.textContent = T("此視窗不允許儲存筆記（例如無痕視窗），請改用一般視窗開啟 AlphaBook。", "This window does not allow notes to be kept (a private window, for example). Open AlphaBook in an ordinary window."); document.body.append(wait); return; }
  await new Promise((ok) => {
    if (navigator.serviceWorker.controller || reg?.active) return ok(); navigator.serviceWorker.ready.then(ok);
    const w = reg.installing || reg.waiting, lost = () => { if (w.state !== "redundant") return; clearTimeout(slow); const b = document.createElement("button"); b.type = "button"; b.style.cssText = "font:inherit;padding:10px 22px;border:0;border-radius:12px;background:#33415a;color:#fff"; b.textContent = T("重試", "Try again"); b.onclick = () => location.reload(); wait.replaceChildren(T("下載未完成，請檢查網路。", "The download did not finish; check the network."), b); document.body.append(wait); };
    w?.addEventListener("statechange", lost); if (w) lost();
  });
  if (!navigator.serviceWorker.controller) {
    const claimed = await new Promise((ok) => {
      const t = setTimeout(() => ok(false), 2500);
      navigator.serviceWorker.addEventListener("controllerchange", () => { clearTimeout(t); ok(true); }, { once: true });
      navigator.serviceWorker.ready.then((r) => r.active?.postMessage("claim"));
    });
    if (!claimed && !navigator.serviceWorker.controller) {
      if (!sessionStorage.abReload) { sessionStorage.abReload = "1"; location.reload(); return; }
      sessionStorage.removeItem("abReload");
      clearTimeout(slow);
      const b = document.createElement("button"); b.type = "button"; b.style.cssText = "font:inherit;padding:10px 22px;border:0;border-radius:12px;background:#33415a;color:#fff"; b.textContent = T("重試", "Try again"); b.onclick = () => location.reload();
      wait.replaceChildren(T("請重新整理以開啟 AlphaBook。", "Reload to open AlphaBook."), b); document.body.append(wait);
      return;
    }
  }
  sessionStorage.removeItem("abReload");
  clearTimeout(slow); wait.remove();
  // A new version waits until every window is closed, which an app on the home screen may never be. The shelf offers it;
  // nobody is interrupted while writing.
  window.appNew = () => {
    if (!reg?.waiting || !navigator.serviceWorker.controller || !document.querySelector(".makenew") || document.querySelector(".newver")) return;
    const e = document.createElement("div"), b = document.createElement("button"), x = document.createElement("button"); e.className = "newver"; e.setAttribute("role", "status");
    b.type = x.type = "button"; b.textContent = T("更新", "Update"); x.textContent = T("稍後", "Later"); x.className = "later";
    b.onclick = () => { b.disabled = true; navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true }); reg.waiting ? reg.waiting.postMessage("now") : location.reload(); };
    x.onclick = () => { e.remove(); window.appNew = null; };
    e.append(T("AlphaBook 有新版本", "A new AlphaBook is ready"), x, b); document.body.append(e);
  };
  reg?.addEventListener("updatefound", () => { const w = reg.installing; w?.addEventListener("statechange", () => { if (w.state === "installed") window.appNew?.(); }); });
  const kept = await navigator.storage?.persisted?.().catch(() => false);
  if (!kept) navigator.storage?.persist?.().catch(() => {});

  const db = await new Promise((ok, no) => { const r = indexedDB.open("alphabook-files", 1); r.onupgradeneeded = () => { r.result.createObjectStore("files"); r.result.createObjectStore("own"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = (s, mode, f) => new Promise((ok, no) => { const t = db.transaction(s, mode), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); });
  const under = (p) => IDBKeyRange.bound(p + "/", p + "/\uffff");
  let line = Promise.resolve(); const parts = new Map();
  const add = (k, f) => { line = line.then(async () => { let ok = false, full = false; try { await f(); ok = true; } catch (e) { full = e?.name === "QuotaExceededError"; } window.appStored?.([[k, ok, full]]); }); };
  const bytes = (t) => { const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };

  // Keys of AI services: encrypted with a key the browser keeps and never gives out.
  const lock = await (async () => { const k = await run("own", "readonly", (o) => o.get("lock")); if (k) return k; const n = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); await run("own", "readwrite", (o) => o.put(n, "lock")); return n; })();
  const shut = async (t) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, d: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, lock, new TextEncoder().encode(t)) }; };
  const read = async (x) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, lock, x.d));
  let services = (await run("own", "readonly", (o) => o.get("ai"))) || [], saving = Promise.resolve(); const fresh = new Map(), asks = new Map();
  const keep = () => { const l = services.map((x) => ({ ...x })); saving = saving.then(() => run("own", "readwrite", (o) => o.put(l, "ai"))).catch(() => {}); };
  const call = async (id, path, body, signal) => {
    const p = services.find((x) => x.id === id); if (!p) throw new Error("none");
    const headers = { Authorization: `Bearer ${fresh.get(id) ?? (await read(p.key))}`, "Content-Type": "application/json" };
    if (new URL(p.base).hostname === "api.anthropic.com") headers["anthropic-dangerous-direct-browser-access"] = "true";
    return fetch(p.base + path, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), signal, credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
  };
  const why = async (r) => { const t = await r.text().catch(() => ""); try { const o = JSON.parse(t), e = (Array.isArray(o) ? o[0] : o).error; return `${r.status}: ${e?.message || e}`; } catch { return String(r.status); } };

  window.BookApp = {
    web: true,
    keep: (k, path, text) => add(k, () => run("files", "readwrite", (o) => o.put(text, path))),
    piece: (k, part, path, data, first, last) => add(k, async () => {
      if (first) parts.set(part, []); const l = parts.get(part); if (!l) throw new Error("piece"); l.push(bytes(data));
      if (last) { parts.delete(part); const b = await new Blob(l).arrayBuffer(); await run("files", "readwrite", (o) => o.put(b, path)); }
    }),
    join: (k, from, to) => add(k, async () => {
      const l = await run("files", "readonly", (o) => o.getAll(under(from)));
      if (!l.length) { if (await run("files", "readonly", (o) => o.getKey(to))) return; throw new Error("parts"); }
      const b = await new Blob(l).arrayBuffer(); await run("files", "readwrite", (o) => { o.put(b, to); o.delete(under(from)); });
    }),
    drop: (k, path) => add(k, () => run("files", "readwrite", (o) => { o.delete(path); o.delete(under(path)); })),
    fetchPack: async (k, url) => {
      let ok = false;
      try {
        const name = /(?:^|\/)(alphabook-[a-z0-9-]+-\d+\.\d+\.\d+\.abpack)$/.exec(url)?.[1]; if (!name) throw 0;
        const r = await fetch(`packs/${name}`, { cache: "no-store" }); if (!r.ok) throw 0;
        const all = +r.headers.get("Content-Length") || 0, i = r.body.getReader(), l = []; let n = 0, said = 0;
        for (;;) { const { done, value } = await i.read(); if (done) break; l.push(value); n += value.length; if (n - said > 400000) { said = n; window.appFetching?.(k, n, all >= n ? all : 0); } }
        const b = await new Blob(l).arrayBuffer(); await run("files", "readwrite", (o) => o.put(b, `inbox/${k}.abpack`)); ok = true;
      } catch { /* the next address */ }
      window.appFetched?.(k, ok);
    },
    apiList: () => JSON.stringify(services.map(({ key, ...x }) => ({ ...x, away: true, models: [] }))),
    apiSave: (id, name, base, model, key) => {
      let u; try { u = new URL(base); } catch { return false; }
      if (!id || u.protocol !== "https:" || !u.hostname || u.username || u.password || u.search || u.hash) return false;
      const clean = base.replace(/\/+$/, ""), old = services.find((x) => x.id === id);
      if (!key && (!old || new URL(old.base).origin !== u.origin)) return false;
      const n = { id, name, base: clean, model, key: old?.key };
      services = [...services.filter((x) => x.id !== id), n];
      if (key) { fresh.set(id, key); shut(key).then((x) => { const s = services.find((y) => y.id === id); if (s && fresh.get(id) === key) { s.key = x; fresh.delete(id); keep(); } }); } else keep();
      return true;
    },
    apiDrop: (id) => { services = services.filter((x) => x.id !== id); fresh.delete(id); keep(); },
    apiModels: async (k, id) => { let o; try { const r = await call(id, "/models"); o = r.ok ? { models: ((await r.json()).data || []).slice(0, 400).map((m) => String(m.id).replace(/^models\//, "")) } : { error: await why(r) }; } catch { o = { error: "network" }; } window.appZet?.(k, o); },
    apiAsk: async (k, question) => {
      const c = new AbortController(), o = {}; asks.set(k, c);
      try {
        const q = JSON.parse(question), p = services.find((x) => x.id === q.id); if (!p) throw new Error("none");
        const r = await call(q.id, "/chat/completions", { model: q.model || p.model, stream: true, messages: [{ role: "user", content: [...(q.images || []).map((url) => ({ type: "image_url", image_url: { url } })), { type: "text", text: q.prompt }] }] }, c.signal);
        if (!r.ok) o.error = await why(r); else {
          const i = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = "", out = "";
          for (;;) { const { done, value } = await i.read(); if (done) break; const l = (rest + value).split("\n"); rest = l.pop(); for (const x of l) { if (!x.startsWith("data:")) continue; try { const d = JSON.parse(x.slice(5)).choices?.[0]?.delta?.content; if (d) { out += d; window.appZet?.(k, { d }); } } catch { /* the end mark */ } } }
          o.text = out;
        }
      } catch { o.error = "network"; } finally { asks.delete(k); }
      window.appZet?.(k, o);
    },
    apiStop: (k) => asks.get(k)?.abort(),
  };

  // Saving: a page on the home screen has no list of downloads, so files go through the share window of the system.
  const alone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (alone && navigator.canShare) {
    const give = async (href, name) => {
      const b = await (await fetch(href)).blob(), f = new File([b], name || "AlphaBook", { type: b.type || "application/octet-stream" }), d = { files: [f] };
      const send = () => navigator.share(d).catch((e) => { if (e.name === "NotAllowedError") { const box = tellUser(T("檔案已準備好", "The file is ready")), go = document.createElement("button"); go.type = "button"; go.className = "open-saved"; go.textContent = T("儲存或分享", "Save or share"); go.onclick = () => { box.remove(); navigator.share(d).catch(() => {}); }; box.append(go); } });
      if (navigator.canShare(d)) await send(); else tellUser(T("這個格式無法儲存", "This kind of file cannot be saved here"));
    };
    const ours = (a) => a?.hasAttribute("download") && /^(blob|data):/.test(a.href), click = HTMLAnchorElement.prototype.click;
    addEventListener("click", (e) => { const a = e.target.closest?.("a[download]"); if (ours(a)) { e.preventDefault(); give(a.href, a.download); } }, true);
    HTMLAnchorElement.prototype.click = function () { if (ours(this)) give(this.href, this.download); else click.call(this); };
  }
  const start = (i) => { if (i < PAGES.length) { const s = document.createElement("script"); s.src = PAGES[i]; s.onload = () => start(i + 1); s.onerror = () => tellUser(T("程式檔案不完整，請重新開啟", "A part of the program is missing; open it again")); document.body.append(s); } };
  later(start, 0);
})().catch((e) => { document.body.textContent = `AlphaBook: ${e?.message || e}`; });
