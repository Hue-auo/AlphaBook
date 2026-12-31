// Two places with notes become alike: the device and the PC. Each side keeps everything it wrote;
// what was erased on one side goes away on the other.
"use strict";
const Sync = (() => {
  const uniq = (l) => [...new Set(l)];
  // Two states of a note: the later one, with the pages and recordings of both.
  const both = (a, b) => { if (!a || !b) return a || b; const [n, o] = (b.updated || 0) >= (a.updated || 0) ? [b, a] : [a, b], out = { ...n }; for (const k of ["gonePages", "goneRecs"]) { const l = uniq([...(n[k] || []), ...(o[k] || [])]); if (l.length) out[k] = l; } const gp = new Set(out.gonePages), gr = new Set(out.goneRecs), pages = n.pages.filter((p) => !gp.has(p)); let at = -1; for (const p of o.pages) { const i = pages.indexOf(p); if (i >= 0) at = i; else if (!gp.has(p)) pages.splice(++at, 0, p); } out.pages = pages; out.recs = [...n.recs, ...o.recs.filter((r) => !n.recs.some((x) => x.id === r.id))].filter((r) => !gr.has(r.id)); return out; };
  const same = (a, b) => { const k = (p) => (p ? JSON.stringify([Object.keys(p.items || {}).sort().map((id) => [id, p.items[id]]), Object.keys(p.gone || {}).sort().map((id) => [id, p.gone[id]]), p.paper, p.tint, p.size, p.bg || null]) : ""); return k(a) === k(b); };
  // `memo` remembers what both sides had the last time, so that an unchanged note costs nothing.
  const match = async (a, b, memo = {}, said = () => {}) => {
    const [la, lb] = await Promise.all([a.list(), b.list()]), ma = new Map(la.map((n) => [n.id, n])), mb = new Map(lb.map((n) => [n.id, n])), ids = uniq([...ma.keys(), ...mb.keys()]), todo = ids.filter((id) => { const m = memo[id], x = ma.get(id), y = mb.get(id); return !(m && x && y && m[0] === x.updated && m[1] === y.updated); }), out = { notes: 0, pages: 0, files: 0, failed: [] };
    for (const [i, id] of todo.entries()) {
      const x = ma.get(id), y = mb.get(id), n = both(x, y); said(i, todo.length, n.title);
      try {
        // Pages and recordings first, the note itself last: a broken line leaves no note without its pages.
        let again = false;
        for (const p of n.pages) { const [u, v] = await Promise.all([x ? a.page(id, p) : null, y ? b.page(id, p) : null]); if (!u && !v) continue; const m = u && v ? Ink.merge(u, v) : u || v; let moved = false; if (!same(u, m)) { const sa = await a.savePage(id, m); if (sa && !same(m, sa)) { await b.savePage(id, sa); again = true; } moved = true; } if (!same(v, m)) { const sb = await b.savePage(id, m); if (sb && !same(m, sb)) { await a.savePage(id, sb); again = true; } moved = true; } if (moved) out.pages++; }
        const [fa, fb] = await Promise.all([x ? a.files(id) : [], y ? b.files(id) : []]), dead = new Set(n.goneRecs || []); for (const f of uniq([...fa, ...fb])) { if (dead.has(f.split(".")[0])) continue; const from = !fa.includes(f) ? b : !fb.includes(f) ? a : null; if (!from) continue; const blob = await from.file(id, f); if (!blob) throw new Error("missing file: " + f); await (from === a ? b : a).putFile(id, f, blob); out.files++; }
        const nb = (await b.saveNote(n)) || n, added = (nb.pages || []).filter((p) => !n.pages.includes(p));
        if (added.length) { await a.saveNote(n); again = true; }
        else { const na = (await a.saveNote(nb)) || nb; if (!again && na.updated === n.updated && nb.updated === n.updated) memo[id] = [na.updated, nb.updated]; }
        out.notes++;
      } catch (e) { if (e?.status === 401 || e?.name === "TypeError") throw e; out.failed.push(n.title); }
    }
    said(todo.length, todo.length, ""); return out;
  };
  return { match, both };
})();
if (typeof module !== "undefined") module.exports = Sync;
