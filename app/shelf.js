// In the Android app: every page is a file of its own in the private folder of the app.
"use strict";
const Shelf = (app) => {
  // One table per page: a second Shelf must not take the first one's answers, and a reloaded page must not get the old page's answers.
  const w0 = (window.appWaits ||= { waits: new Map(), next: 1 + ((Math.random() * 2 ** 30) | 0), moved: null }), waits = w0.waits, urls = new Map();
  window.appStored = (l) => { for (const [k, ok, full] of l) { const w = waits.get(k); waits.delete(k); if (ok) w?.ok(); else w?.no(Object.assign(new Error("storage"), full ? { name: "QuotaExceededError" } : {})); } };
  const ask = (f) => new Promise((ok, no) => { const k = w0.next++; waits.set(k, { ok, no }); try { f(k); } catch (e) { waits.delete(k); no(e); } });
  const enc = (p) => p.split("/").map(encodeURIComponent).join("/"), get = async (p) => { const r = await fetch(`/shelf/${enc(p)}`); if (r.status === 404) return null; if (!r.ok) throw new Error("storage"); return r; };
  const json = async (p) => { const r = await get(p), t = r && (await r.text()); if (!t) return undefined; try { return JSON.parse(t); } catch { return undefined; } };
  const all = async (d) => { const o = []; for (const l of (await (await get(`${d}/*`))?.text() || "").split("\n")) if (l) try { o.push(JSON.parse(l)); } catch { /* the others still open */ } return o; };
  const names = async (d) => { const r = await get(`${d}/`); if (!r) return []; try { const v = await r.json(); return Array.isArray(v) ? v : []; } catch { return []; } };
  const put = (p, v) => { const t = JSON.stringify(v); return ask((k) => app.keep(k, p, t)); }, drop = (p) => ask((k) => app.drop(k, p));
  const SIZE = 3 * 131072, text = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  const putBlob = async (p, b) => { const part = w0.next++; for (let i = 0; i === 0 || i < b.size; i += SIZE) { const t = b.size ? await text(b.slice(i, i + SIZE)) : ""; await ask((k) => app.piece(k, part, p, t, i === 0, i + SIZE >= b.size)); } };
  const blob = async (p) => { const r = await get(p); return r ? r.blob() : undefined; }, forget = (k) => { const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } };
  const me = {
    kind: "device", list: () => all("notes"), note: (id) => json(`notes/${id}.json`), saveNote: (n) => put(`notes/${n.id}.json`, n), page: (n, p) => json(`pages/${n}/${p}.json`), savePage: (n, p) => put(`pages/${n}/${p.id}.json`, Ink.clean(p)),
    listFolders: () => all("folders"), saveFolder: (f) => put(`folders/${f.id}.json`, f), removeFolder: (id) => drop(`folders/${id}.json`),
    dropPage: (n, p) => drop(`pages/${n}/${p}.json`), putFile: (n, name, b) => putBlob(`files/${n}/${name}`, b).then(() => forget(`${n}/${name}`)), dropFile: (n, name) => drop(`files/${n}/${name}`).then(() => forget(`${n}/${name}`)), file: (n, name) => blob(`files/${n}/${name}`), files: (n) => names(`files/${n}`),
    addPart: (n, name, i, b) => putBlob(`parts/${n}/${name}/${String(i).padStart(6, "0")}`, b),
    joinParts: async (n, name) => { const l = await names(`parts/${n}/${name}`); if (!l.length) return null; await ask((k) => app.join(k, `parts/${n}/${name}`, `files/${n}/${name}`)); forget(`${n}/${name}`); return blob(`files/${n}/${name}`); },
    left: async () => { const o = []; for (const n of await names("parts")) for (const f of await names(`parts/${n}`)) o.push(`${n}/${f}`); return o; },
    url: async (n, name) => { const k = `${n}/${name}`; if (!urls.has(k)) { const b = await blob(`files/${k}`); if (!b) return ""; if (!urls.has(k)) urls.set(k, URL.createObjectURL(b)); } return urls.get(k); },
    remove: async (id) => { await drop(`notes/${id}.json`); for (const s of ["pages", "files", "parts"]) await drop(`${s}/${id}`); for (const k of [...urls.keys()]) if (k.startsWith(`${id}/`)) forget(k); },
  };
  // Notes of versions that kept them in the storage of the page. A note counts as moved only when all of it is there.
  const move = async (old) => {
    if (await json("moved.json")) return;
    const here = new Set((await me.list()).map((n) => n?.id)), had = new Set((await me.listFolders()).map((f) => f?.id));
    // A note that fails stays in the old storage and is tried again at the next start; the others open now.
    let done = true; const step = async (f) => { try { await f(); } catch (e) { done = false; console.error("move", e); } };
    // What the old storage can no longer give back is left out; a failed write here stops the note.
    const copy = async (f) => { try { await f(); } catch (e) { if (e?.message === "storage") throw e; console.error("move", e); } };
    let folders = [], notes = [], parts = [];
    await step(async () => { folders = await old.listFolders(); notes = await old.list(); parts = await old.partsAll(); });
    for (const f of folders) if (f?.id && !had.has(f.id)) await step(() => me.saveFolder(f));
    for (const n of notes) {
      if (!n?.id || here.has(n.id)) continue;
      await step(async () => {
        for (const p of await old.pagesOf(n.id)) if (p?.id) await me.savePage(n.id, p);
        for (const f of await old.files(n.id)) { const b = await old.file(n.id, f); if (b) await copy(() => me.putFile(n.id, f, b)); }
        for (const [k, b] of parts) if (b && k.startsWith(`${n.id}/`)) await copy(() => putBlob(`parts/${k}`, b));
        await me.saveNote(n);
      });
    }
    if (done) await put("moved.json", { at: Date.now() }).catch(() => {});
  };
  const raw = { put: putBlob, json: async (p) => (await json(p)) ?? null, save: put, drop, url: (p) => `/shelf/${enc(p)}/` };
  return { ...me, raw, ready: (old) => (w0.moved ||= move(old)) };
};
