// What the page gives back while nobody looks at it. On a phone or tablet the system may stop a hidden page
// at any moment, so everything goes at once; on the PC the models wait a minute in case one returns.
"use strict";
const Rest = (() => {
  const light = [], deep = []; let t = 0; const run = (l) => l.forEach((f) => { try { f(); } catch { /* the others still rest */ } }), touch = matchMedia("(pointer: coarse)").matches;
  const go = () => { clearTimeout(t); if (!document.hidden) return; run(light); if (touch) run(deep); else t = setTimeout(() => run(deep), 60000); };
  document.addEventListener("visibilitychange", go); document.addEventListener("freeze", () => { run(light); run(deep); });
  return { light: (f) => light.push(f), deep: (f) => deep.push(f), now: () => { run(light); run(deep); } };
})();
