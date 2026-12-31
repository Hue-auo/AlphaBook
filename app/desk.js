// What the home screen shows: the notes changed last and the favourites. Told to the app when the shelf is seen; nothing runs by itself.
"use strict";
const Desk = ({ app, mem, draw, when }) => {
  let busy = false, again = null;
  const tell = async (notes) => {
    if (!app?.desk) return; if (busy) { again = notes; return; } busy = true;
    try {
      const live = notes.filter((n) => !n.trash && !n.hidden).sort((a, b) => (b.updated || 0) - (a.updated || 0)), recent = live.slice(0, 4), fav = live.filter((n) => n.star).slice(0, 4), all = live.slice(0, 40), show = [...new Set([...recent, ...fav, ...all.slice(0, 12)])];
      let was = {}; try { was = JSON.parse(mem.npDesk || "{}"); } catch { /* told anew */ }
      const now = {}, pics = {}; let left = 6;
      for (const n of show) { const v = `${n.updated}${n.lock ? "L" : ""}`; if (was[n.id] === v) { now[n.id] = v; continue; } if (!left--) break; const c = await draw(n).catch(() => null); pics[n.id] = c ? c.toDataURL("image/webp", 0.8).split(",")[1] : ""; now[n.id] = v; await new Promise((r) => setTimeout(r, 0)); }
      const o = { all: [...new Set([...all, ...fav])].map((n) => ({ id: n.id, title: n.title, when: when(n.updated) })), recent: recent.map((n) => n.id), fav: fav.map((n) => n.id) }, sum = JSON.stringify([o, Object.keys(pics)]);
      if (sum !== was.sum && app.desk(JSON.stringify({ ...o, pics }))) mem.npDesk = JSON.stringify({ ...now, sum: JSON.stringify([o, []]) });
    } finally { busy = false; if (again) { const l = again; again = null; tell(l); } }
  };
  return { tell };
};
