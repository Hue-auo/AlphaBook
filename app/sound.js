const Sound = (() => {
  let ctx = null, node = null, on = false, vol = 0.5, rest = 0, last = null, making = null;
  const PX = 25.4 / 96;
  const KIND = { fountain: 1, ball: 1, pencil: 1, brush: 1, marker: 1, eraser: 1, chalk: 1 };
  const make = () => (making ||= (async () => {
    try {
      const c = new AudioContext({ latencyHint: "interactive" });
      await c.audioWorklet.addModule("sound-dsp.js");
      const n = new AudioWorkletNode(c, "pen-scratch", { numberOfInputs: 0, outputChannelCount: [1] });
      n.connect(c.destination);
      n.port.postMessage({ vol });
      ctx = c;
      node = n;
      fetch("sound-grains.bin").then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => {
        if (buf && node === n) n.port.postMessage({ bank: buf }, [buf]);
      }).catch(() => {});
    } catch {
      on = false;
      making = null;
    }
  })());
  const sleep = (ms = 2000) => { clearTimeout(rest); rest = setTimeout(() => { last = null; ctx?.suspend(); }, ms); };
  const say = (m) => node?.port.postMessage(m);
  const press = (e, kind, paper) => {
    if (!on || !KIND[kind]) return;
    clearTimeout(rest);
    if (!ctx) make();
    else if (ctx.state !== "running") ctx.resume();
    last = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0, first: true };
    say({ kind, paper, press: e.pressure || 0.5 });
  };
  const move = (e) => {
    if (!last || last.id !== e.pointerId) return;
    const dt = e.timeStamp - last.t;
    if (dt < 2.5) return;
    const v = (Math.hypot(e.clientX - last.x, e.clientY - last.y) * PX * 1000) / dt;
    last.v = last.first ? v : last.v + (v - last.v) * 0.65;
    last.first = false;
    last.x = e.clientX; last.y = e.clientY; last.t = e.timeStamp;
    say({ v: last.v, p: e.pressure || 0.5 });
  };
  const lift = (e) => {
    if (!last || last.id !== e.pointerId) return;
    last = null;
    say({ lift: true });
    sleep();
  };
  addEventListener("visibilitychange", () => {
    if (document.hidden && ctx) { last = null; say({ lift: true }); clearTimeout(rest); ctx.suspend(); }
  });
  return {
    get on() { return on; },
    set: (o) => {
      if (o.vol != null) { vol = o.vol; say({ vol }); }
      if (o.on != null) {
        on = o.on;
        if (!on) { last = null; clearTimeout(rest); ctx?.close(); ctx = node = making = null; }
      }
    },
    tie: (el, what) => {
      el.addEventListener("pointerdown", (e) => { const w = on && what(); if (w) press(e, w.kind, w.paper); });
      el.addEventListener("pointermove", move);
      for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, lift);
    },
  };
})();
