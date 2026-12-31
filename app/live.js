// A note shown live on the PC while it is written on a tablet or phone (a teacher at the projector).
// `Live.show` runs on the device, `Live.stage` draws on the PC. Only the paper and the ink travel,
// never the tools, and the PC keeps nothing.
"use strict";
const Live = (() => {
  const round = (q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10, Math.round(q[2] * 100) / 100, 0];
  const plain = (s) => { const o = {}; for (const k in s) if (k[0] !== "_") o[k] = s[k]; return o; };

  // A line to the PC. Some browsers refuse a WebSocket until the certificate of the PC is installed:
  // then the same messages go as plain requests.
  const wire = (got, state) => {
    let ws = null, up = "", q = [], busy = false, off = false, tries = 0, beat = 0, timer = 0, stop = null;
    const open = () => { tries = 0; clearInterval(beat); beat = setInterval(() => send({ t: "ping" }), 20000); state("on"); };
    const again = (why) => { clearInterval(beat); ws = null; up = ""; q = []; if (off) return; if (why) { off = true; state(why); return; } state("wait"); timer = setTimeout(start, Math.min(8000, 400 * 2 ** tries++)); };
    const post = async () => { if (busy || !up) return; busy = true; while (q.length && up) { const m = q; q = []; const r = await fetch(`/api/up?kind=pack&c=${encodeURIComponent(up)}`, { method: "POST", headers: { "x-alphazet": "1" }, body: JSON.stringify(m) }).catch(() => null); if (!r?.ok) break; } busy = false; };
    const flow = async () => {
      stop = new AbortController(); const r = await fetch(`/api/down?kind=pack&pack=${Store.PACK}`, { headers: { "x-alphazet": "1" }, signal: stop.signal }).catch(() => null);
      if (!r?.ok) return again(r?.status === 401 ? "login" : r?.status === 409 ? "pack" : r?.status === 404 ? "none" : "");
      const rd = r.body.getReader(), td = new TextDecoder(); let b = new Uint8Array(0);
      try { for (;;) { const { done, value } = await rd.read(); if (done) break; const n = new Uint8Array(b.length + value.length); n.set(b); n.set(value, b.length); b = n; while (b.length >= 5) { const len = new DataView(b.buffer, b.byteOffset).getUint32(0); if (b.length < 4 + len) break; const m = JSON.parse(td.decode(b.subarray(5, 4 + len))); b = b.slice(4 + len); if (m.t === "up") { up = m.c; open(); } else got(m); } } } catch { /* the line broke */ }
      again();
    };
    const start = () => { if (off) return; let lived = false; try { ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/ws/p?pack=${Store.PACK}`); } catch { flow(); return; } const me = ws; me.onopen = () => { lived = true; open(); }; me.onmessage = (e) => { try { got(JSON.parse(e.data)); } catch { /* not ours */ } }; me.onclose = () => { if (ws !== me) return; if (lived) again(); else { ws = null; flow(); } }; };
    const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else if (up) { q.push(m); post(); } };
    start();
    return { send, get slow() { return ws ? ws.bufferedAmount > 3e5 : q.length > 30; }, close: () => { off = true; clearTimeout(timer); clearInterval(beat); if (ws) { const w = ws; ws = null; setTimeout(() => w.close(), 50); } setTimeout(() => stop?.abort(), 400); } };
  };

  // `host`: { title(), now() -> { page, no, of, rect }, back(page) -> canvas or picture, picture(file) -> the same, state(word) }
  const show = (host) => {
    let page = null, sent = new Set(), v = -1, rect = "", full = false, held = false, dark = false, on = false, ink = null, art = new Set(), awake = null;
    const w = wire((m) => {
      if (m.t === "want") { page = null; look(); } else if (m.t === "here") host.state("shown"); else if (m.t === "left") host.state("left"); else if (m.t === "taken") { w.close(); host.state("taken"); }
    }, (s) => { on = s === "on"; if (on) { w.send({ t: "start", title: host.title(), dark, full }); page = null; look(); } host.state(s); });
    const small = async (m, most) => { const k = Math.min(1, most / Math.max(m.width, m.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k)); c.getContext("2d").drawImage(m, 0, 0, c.width, c.height); return c; };
    const picture = async (f) => { if (art.has(f)) return; art.add(f); try { const c = await small(await host.picture(f), 2000); w.send({ t: "pic", f, d: c.toDataURL("image/webp", 0.88) }); } catch { art.delete(f); } };
    const back = async (p) => { try { const c = await small(await host.back(p), 2600); if (page === p.id) w.send({ t: "back", id: p.id, d: /\.svg$/i.test(p.bg.f) ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9) }); } catch { /* without its back the page still shows the ink */ } };
    // Called after every drawing of the page: says what changed since the last time, nothing else.
    const look = () => {
      if (!on || held) return; const n = host.now(); if (!n) return; const p = n.page;
      if (page !== p.id) { page = p.id; v = p._v || 0; rect = ""; art.clear(); const l = Object.values(p.items); sent = new Set(l.map((s) => s.id)); w.send({ t: "page", id: p.id, no: n.no, of: n.of, size: p.size, paper: p.paper, tint: p.tint, bg: !!p.bg, items: l.map(plain) }); if (p.bg) back(p); for (const s of l) if (s.f && s.t === "i") picture(s.f); }
      else if (v !== (p._v || 0)) { v = p._v || 0; const add = [], drop = []; for (const s of Object.values(p.items)) if (!sent.has(s.id)) { add.push(plain(s)); sent.add(s.id); if (s.f && s.t === "i") picture(s.f); } for (const k of sent) if (!p.items[k]) { sent.delete(k); drop.push(k); } if (add.length || drop.length) w.send({ t: "do", add, drop }); }
      const r = n.rect.map((x) => Math.round(x * 10) / 10), k = r.join() + n.no + n.of; if (k !== rect) { rect = k; w.send({ t: "view", r, no: n.no, of: n.of }); }
    };
    // The stroke under the pen, before it is part of the page.
    const wet = (c, lines) => { if (!on || held || (w.slow && !lines)) return; if (c.p.id !== page) return; if (ink?.id !== c.s.id) ink = { id: c.s.id, n: 0 }; const s = { id: c.s.id, k: c.s.k, c: c.s.c, w: c.s.w }; if (lines) { ink.n = 0; w.send({ t: "ink", s: { ...s, k: "ball" }, l: lines.map((l) => l.map(round)) }); return; } if (c.shape) ink.n = 0; const m = { t: "ink", s, from: ink.n, p: c.pts.slice(ink.n).map(round), next: c.next.map(round) }; ink.n = c.shape ? 0 : c.pts.length; w.send(m); };
    const wipe = () => { if (ink) { ink = null; if (on && !held) w.send({ t: "ink" }); } };
    const light = (q, first) => { if (on && !held && !w.slow) w.send({ t: "light", p: [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10], first: !!first }); };
    navigator.wakeLock?.request("screen").then((l) => { awake = l; }).catch(() => {});
    return {
      look, wet, wipe, light, get full() { return full; }, set full(x) { full = x; w.send({ t: "way", full }); }, get held() { return held; }, set held(x) { held = x; if (!x) { page = null; look(); } }, get dark() { return dark; }, set dark(x) { dark = x; w.send({ t: "dark", on: x }); },
      again: () => { w.send({ t: "start", title: host.title(), dark, full }); page = null; look(); },
      end: () => { w.send({ t: "stop" }); w.close(); awake?.release?.().catch(() => {}); },
    };
  };

  // The screen others look at. `say` answers the device; `leave` closes the screen.
  const stage = (root, { say = () => {}, label = null } = {}) => {
    const make = (n, c) => { const e = document.createElement(n); if (c) e.className = c; return e; }, base = make("canvas"), top = make("canvas"), night = make("div", "live-dark"); root.append(base, top, night);
    const g = base.getContext("2d", { alpha: false }), lg = top.getContext("2d", { desynchronized: true });
    let W = 0, H = 0, D = 1, page = null, items = new Map(), view = null, now = null, full = false, backs = new Map(), pics = new Map(), ink = null, glow = [], f1 = 0, f2 = 0, awake = null, last = 0;
    // Where the page lies: the part the writer sees, or all of it.
    const aim = () => { const [w, h] = page.size, r = full || !view ? [0, 0, w, h] : [Ink.clamp(view[0], 0, w - 20), Ink.clamp(view[1], 0, h - 20), Ink.clamp(view[2], 20, w), Ink.clamp(view[3], 20, h)], a = Math.max(20, r[2] - r[0]), b = Math.max(20, r[3] - r[1]), m = full || !view ? 0.97 : 1, z = Math.min((W * m) / a, (H * m) / b); return [z, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; };
    const at = (c) => c.setTransform(now[0] * D, 0, 0, now[0] * D, (W / 2 - now[1] * now[0]) * D, (H / 2 - now[2] * now[0]) * D);
    const seen = (s) => { if (s.t !== "s") return true; const b = Ink.box(s), x = W / 2 / now[0], y = H / 2 / now[0]; return b[2] > now[1] - x && b[0] < now[1] + x && b[3] > now[2] - y && b[1] < now[2] + y; };
    const all = () => {
      f1 = 0; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#15171a"; g.fillRect(0, 0, base.width, base.height); if (!page || !W) return;
      const to = aim(), t = performance.now(), k = now ? 1 - Math.exp(-Math.min(50, t - last) / 70) : 1; last = t;
      if (!now || Math.abs(to[0] / now[0] - 1) + (Math.abs(to[1] - now[1]) + Math.abs(to[2] - now[2])) / 400 < 0.002) now = to; else now = now.map((x, i) => x + (to[i] - x) * k);
      at(g); g.save(); g.beginPath(); g.rect(0, 0, ...page.size); g.clip(); Ink.paper(g, page); const b = backs.get(page.id); if (b) g.drawImage(b, 0, 0, ...page.size); for (const s of Ink.order(page)) if (seen(s)) Ink.item(g, s, pics.get(s.f)); g.restore(); over(); if (now !== to) f1 = requestAnimationFrame(all);
    };
    const draw = () => { if (!f1) { last = performance.now() - 16; f1 = requestAnimationFrame(all); } };
    const over = () => {
      f2 = 0; lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, top.width, top.height); if (!page || !now) return; at(lg);
      if (ink) { lg.save(); lg.beginPath(); lg.rect(0, 0, ...page.size); lg.clip(); for (const l of ink.l || [[...ink.p, ...ink.next]]) if (l.length) Ink.paint(lg, { ...ink.s, t: "s", _o: Ink.outline(ink.s, l) }); lg.restore(); }
      const t = performance.now(); glow = glow.filter((q) => t - q.t < 1100); lg.lineCap = lg.lineJoin = "round"; for (const [c, w] of [["#ff3b3055", 13], ["#ff3b30", 5]]) { lg.strokeStyle = c; lg.lineWidth = w / now[0]; let a = null; for (const q of glow) { lg.globalAlpha = Math.max(0, 1 - (t - q.t) / 1100); lg.beginPath(); lg.moveTo(...(a && !q.first ? a : q.p)); lg.lineTo(q.p[0] + 0.01, q.p[1]); lg.stroke(); a = q.p; } } lg.globalAlpha = 1; if (glow.length) f2 = requestAnimationFrame(over);
    };
    const quick = () => { f2 ||= requestAnimationFrame(over); };
    const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const fit = () => { D = Math.min(devicePixelRatio || 1, 3); W = root.clientWidth; H = root.clientHeight; for (const e of [base, top]) { e.width = Math.round(W * D); e.height = Math.round(H * D); } now = null; draw(); }, size = new ResizeObserver(fit); size.observe(root); fit();
    navigator.wakeLock?.request("screen").then((l) => { awake = l; }).catch(() => {});
    const does = {
      start: (m) => { full = !!m.full; night.classList.toggle("on", !!m.dark); label?.(m); say({ t: "here" }); },
      page: (m) => { const same = page?.id === m.id; page = { id: m.id, size: m.size, paper: m.paper, tint: m.tint, bg: m.bg, items: {}, _v: 0 }; for (const s of m.items) page.items[s.id] = s; ink = null; if (!same) now = null; for (const k of backs.keys()) if (k !== m.id && backs.size > 6) backs.delete(k); label?.(m); },
      back: (m) => load(m.d).then((i) => { backs.set(m.id, i); draw(); }).catch(() => {}),
      pic: (m) => load(m.d).then((i) => { pics.set(m.f, i); draw(); }).catch(() => {}),
      do: (m) => { if (!page) return; for (const k of m.drop) delete page.items[k]; for (const s of m.add) { page.items[s.id] = s; if (ink?.s.id === s.id || ink?.l) ink = null; } page._v++; },
      view: (m) => { view = m.r; label?.(m); }, way: (m) => { full = m.full; }, dark: (m) => night.classList.toggle("on", m.on),
      ink: (m) => { if (!m.s) ink = null; else if (m.l) ink = m; else { if (ink?.s.id !== m.s.id || ink.l) { if (m.from) return; ink = { s: m.s, p: [], next: [] }; } if (m.from > ink.p.length) return; ink.p.length = m.from; ink.p.push(...m.p); ink.next = m.next; } },
      light: (m) => { glow.push({ p: m.p, first: m.first, t: performance.now() }); },
    };
    return { on: (m) => { if (!does[m.t]) return; does[m.t](m); if (m.t === "ink" || m.t === "light") quick(); else draw(); }, redraw: fit, get page() { return page; }, get inked() { return ink?.p?.length || 0; }, close: () => { size.disconnect(); cancelAnimationFrame(f1); cancelAnimationFrame(f2); awake?.release?.().catch(() => {}); root.remove(); } };
  };
  return { show, stage };
})();
if (typeof module !== "undefined") module.exports = Live;
