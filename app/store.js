// Where notes live. In AlphaZet: plain files in the notes folder, through the bridge. In the app or
// a browser: the storage of the device, which is then matched with the PC (sync.js).
"use strict";
const Store = (() => {
  const T = (zh, en) => (window.az ? az.t(zh, en) : (localStorage.npLang || navigator.language).startsWith("zh") ? zh : en);
  const newNote = (title, folder = "", o = {}) => { const p = Ink.page(o.paper, o.size, o.tint), t = Date.now(); return [{ v: 1, id: Ink.id(), title, folder, created: t, updated: t, pages: [p.id], marks: {}, recs: [], last: {}, ...(o.cover ? { cover: o.cover } : {}) }, p]; };

  // ── the device ──
  const Device = () => {
    let db; const open = () => (db ||= new Promise((ok, no) => { const r = indexedDB.open("noteplus", 2); r.onupgradeneeded = () => { for (const s of ["notes", "pages", "files", "parts", "folders"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
    const run = async (s, mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(s, mode), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); }); };
    const get = (s, k) => run(s, "readonly", (o) => o.get(k)), put = (s, k, v) => run(s, "readwrite", (o) => o.put(v, k)), del = (s, k) => run(s, "readwrite", (o) => o.delete(k)); const urls = new Map(); const range = (id) => IDBKeyRange.bound(id + "/", id + "/\uffff");
    // Asked for once: the system then does not clear the notes when space runs short.
    navigator.storage?.persist?.().catch(() => {});
    return {
      kind: "device", list: () => run("notes", "readonly", (o) => o.getAll()), note: (id) => get("notes", id), saveNote: (n) => put("notes", n.id, n), page: (n, p) => get("pages", `${n}/${p}`), savePage: (n, p) => put("pages", `${n}/${p.id}`, Ink.clean(p)),
      listFolders: () => run("folders", "readonly", (o) => o.getAll()), saveFolder: (f) => put("folders", f.id, f), removeFolder: (id) => del("folders", id),
      dropPage: (n, p) => del("pages", `${n}/${p}`), putFile: (n, name, blob) => put("files", `${n}/${name}`, blob), dropFile: (n, name) => del("files", `${n}/${name}`), file: (n, name) => get("files", `${n}/${name}`), files: (n) => run("files", "readonly", (o) => o.getAllKeys(range(n))).then((k) => k.map((x) => x.slice(n.length + 1))),
      // A recording is kept piece by piece: what was recorded before a crash is still there.
      addPart: (n, name, i, blob) => put("parts", `${n}/${name}/${String(i).padStart(6, "0")}`, blob),
      joinParts: async (n, name, type) => { const r = range(`${n}/${name}`), l = await run("parts", "readonly", (o) => o.getAll(r)); if (!l.length) return null; const b = new Blob(l, { type }); await put("files", `${n}/${name}`, b); await run("parts", "readwrite", (o) => o.delete(r)); return b; },
      left: async () => { const k = await run("parts", "readonly", (o) => o.getAllKeys()); return [...new Set(k.map((x) => x.split("/").slice(0, 2).join("/")))]; },
      pagesOf: (n) => run("pages", "readonly", (o) => o.getAll(range(n))), partsAll: async () => { const [k, v] = await Promise.all([run("parts", "readonly", (o) => o.getAllKeys()), run("parts", "readonly", (o) => o.getAll())]); return k.map((x, i) => [x, v[i]]); },
      url: async (n, name) => { const k = `${n}/${name}`; if (!urls.has(k)) { const b = await get("files", k); if (!b) return ""; urls.set(k, URL.createObjectURL(b)); } return urls.get(k); },
      remove: async (id) => { await del("notes", id); for (const s of ["pages", "files", "parts"]) await run(s, "readwrite", (o) => o.delete(range(id))); },
    };
  };

  // ── a PC: the folder of documents that AlphaZet keeps for this package ──
  // `host` is the page in AlphaZet or a device that is paired with it; both speak `vault.*`. The PC
  // only stores files. What two devices changed at the same time is joined here.
  const PACK = "note-pack", MARK = { "x-alphazet": "1" };
  const Here = () => ({ kind: "pc", call: (m, p) => az.call(m, p || {}), send: async (path, at, blob) => az.call("vault.append", { path, at, data: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); }) }), piece: 1 << 20, url: async (path) => az.url(await az.call("vault.where", { path })) });
  const Paired = (base = "") => { const go = async (path, o) => { const r = await fetch(`${base}/api/p/${PACK}/${path}`, { credentials: "same-origin", ...o, headers: MARK }); if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || String(r.status)), { status: r.status }); return r.json(); }, q = encodeURIComponent; return { kind: "http", call: (m, p) => go(m.replace(".", "/"), { method: "POST", body: JSON.stringify(p || {}) }), send: (path, at, blob) => go(`vault/piece?path=${q(path)}&at=${at}`, { method: "POST", body: blob }), piece: 4 << 20, url: async (path) => `${base}/api/p/${PACK}/vault/file?path=${q(path)}` }; };
  const Vault = (host) => {
    const dirs = new Map(), pending = new Map(), marks = new Map(), at = new Map(), plain = (t) => t.replace(/[\u0000-\u001f\\/:*?"<>|~]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).replace(/^[. ]+|[. ]+$/g, "") || T("筆記", "Note"), name = (n) => `${plain(n.title || "")}~${n.id}`;
    const list = async () => { const l = await host.call("vault.list", { file: "note.json" }), o = [], seen = new Set(); for (const e of l) { const id = e.json?.id; if (typeof id !== "string" || !e.name.endsWith("~" + id)) continue; seen.add(id); dirs.set(id, e.name); pending.delete(id); marks.set(id + "/note.json", e.mark); o.push(e.json); } for (const id of [...dirs.keys()]) if (!seen.has(id) && !pending.has(id)) dirs.delete(id); return o; };
    const dir = async (id) => { if (!dirs.has(id)) await list(); return dirs.get(id); }, ensureDir = async (id, fallback) => { let d = await dir(id); if (!d) { d = fallback; dirs.set(id, d); pending.set(id, d); } return d; }, path = async (id, rest) => { const d = await dir(id); return d && `${d}/${rest}`; };
    // Another device may have renamed the folder: what is suddenly not there is looked for once more.
    const read = async (id, rest, again) => { const p = await path(id, rest); if (!p) return null; const r = await host.call("vault.read", { path: p }); marks.set(`${id}/${rest}`, r.mark); if (r.json == null && !again) { await list(); if (dirs.get(id) && `${dirs.get(id)}/${rest}` !== p) return read(id, rest, true); } return r.json; };
    const write = async (id, rest, v, join) => { const k = `${id}/${rest}`; let d = dirs.get(id); for (let i = 0; i < 6; i++) { d = dirs.get(id) || d; const r = await host.call("vault.write", { path: `${d}/${rest}`, json: v, was: marks.get(k) ?? "" }); marks.set(k, r.mark); if (!r.conflict) return v; if (r.json) v = join(r.json, v); else { await list(); if (!dirs.has(id)) dirs.set(id, d); else if (dirs.get(id) !== d) { d = dirs.get(id); const q = await host.call("vault.read", { path: `${d}/${rest}` }); marks.set(k, q.mark); if (q.json) v = join(q.json, v); } } } throw new Error(T("這份筆記正由其他裝置寫入，請稍後再試", "Another device is writing this note. Try again in a moment")); };
    const send = async (id, file, blob, from = 0) => { if (!from) await list(); const d = await ensureDir(id, `${T("筆記", "Note")}~${id}`), p = `${d}/files/${file}`; for (let i = 0; i < Math.max(1, blob.size); i += host.piece) await host.send(p, from + i, blob.slice(i, i + host.piece)); };
    return {
      kind: host.kind, host, list, note: (id) => read(id, "note.json"),
      saveNote: async (n) => { const d0 = await ensureDir(n.id, name(n)), v = await write(n.id, "note.json", n, Sync.both), was = dirs.get(n.id) || d0, to = name(v); pending.delete(n.id); if (was !== to) try { await host.call("vault.move", { from: was, to }); dirs.set(n.id, to); } catch { /* in use: it keeps its old name until the next time */ } return v; },
      page: (id, p) => read(id, `pages/${p}.json`), savePage: async (id, p) => { await ensureDir(id, `${T("筆記", "Note")}~${id}`); return write(id, `pages/${p.id}.json`, Ink.clean(p), Ink.merge); },
      dropPage: async (id, p) => { const f = await path(id, `pages/${p}.json`); if (f) await host.call("vault.remove", { path: f, replaced: true }); },
      putFile: async (id, f, blob) => { const tmp = `${f}.part`; try { await send(id, tmp, blob, 0); const d = dirs.get(id); await host.call("vault.move", { from: `${d}/files/${tmp}`, to: `${d}/files/${f}` }); } catch (e) { const d = dirs.get(id); if (d) await host.call("vault.remove", { path: `${d}/files/${tmp}`, replaced: true }).catch(() => {}); throw e; } }, dropFile: async (id, f) => { const p = await path(id, `files/${f}`); if (p) await host.call("vault.remove", { path: p, replaced: true }); },
      files: async (id) => { const p = await path(id, "files"); return p ? (await host.call("vault.list", { at: p })).filter((x) => !x.dir && !x.name.endsWith(".part")).map((x) => x.name) : []; }, where: async (id, f) => host.call("vault.where", { path: await path(id, `files/${f}`) }),
      file: async (id, f) => { const p = await path(id, `files/${f}`), r = p && (await fetch(await host.url(p), { credentials: "same-origin", headers: host.kind === "http" ? MARK : {} })); return r?.ok ? r.blob() : null; }, url: async (id, f) => { const p = await path(id, `files/${f}`); return p ? host.url(p) : ""; },
      addPart: async (id, f, i, blob) => { const k = `${id}/${f}`, p = i ? at.get(k) || 0 : 0; at.set(k, p + blob.size); await send(id, f, blob, p); }, joinParts: async () => null, left: async () => [],
      remove: async (id) => { const d = await dir(id); if (d) { await host.call("vault.remove", { path: d }); dirs.delete(id); } },
    };
  };
  // One damaged note must not keep the others from opening.
  const whole = (n) => n && typeof n === "object" && n.id ? { title: T("未命名", "Untitled"), folder: "", created: 0, updated: 0, last: {}, ...n, pages: Array.isArray(n.pages) ? n.pages : [], marks: n.marks || {}, recs: Array.isArray(n.recs) ? n.recs : [] } : null;
  const safe = (s) => ({ ...s, list: async () => (await s.list()).map(whole).filter(Boolean), note: async (id) => whole(await s.note(id)), page: async (n, p) => { const q = p && (await s.page(n, p)); return q && { size: Ink.A4, paper: "blank", gone: {}, ...q, items: q.items || {} }; } });
  // `remote`: the notes on the PC, for a device that is paired with it. `host`: what else the PC offers.
  const host = () => (window.az ? Here() : Paired()), can = async () => { if (!window.az) return true; const c = await az.call("host.can", {}).catch(() => null); return !!(c?.kit && c.vault && c.link); };
  // Models and materials that the PC fetches for this package when they are wanted (`kit.json`).
  const kit = { list: () => host().call("kit.list"), refresh: () => host().call("kit.refresh"), state: () => host().call("kit.state"), get: (ids) => host().call("kit.get", { ids }), remove: (ids) => host().call("kit.remove", { ids }) };
  return { T, newNote, PACK, host, can, kit, remote: () => safe(Vault(Paired())), Vault, open: async () => { if (window.az) { await az.ready; if (!(await can())) throw new Error(T("請先更新 AlphaZet，這個版本的 Note Plus 需要較新的主程式。", "Update AlphaZet first: this version of Note Plus needs a newer program.")); return safe(Vault(Here())); } if (window.BookApp?.keep) { const s = Shelf(BookApp); await s.ready(Device()); return safe(s); } return safe(Device()); } };
})();
