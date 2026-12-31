// What was said in a recording as text with its times, on this PC. Recordings belong to an ordinary note; what is made of them is asked for.
"use strict";
const Hearing = (c) => {
  const { T, h, icon, btn, sure, say, oops, store, raw } = c, jobs = new Map(); let seq = Date.now() % 1e8, has = null;
  window.appHearing = (k, v) => jobs.get(k)?.step(v); window.appHeard = (k, good, v) => { const j = jobs.get(k); jobs.delete(k); j?.end({ good, v }); };
  // Phones and tablets: the recogniser of the system reads the recording itself; it stays on the device.
  const touch = BookApp.hearRun ? HearTouch({ T, call: (m, k, ...a) => BookApp["hear" + m[0].toUpperCase() + m.slice(1)](k, ...a) }) : null, own = !!touch || !!BookApp.ios;
  const call = (what, a, b, d, step = () => {}) => touch ? Promise.resolve({ good: true, v: what === "plain" ? a : false }) : new Promise((end) => { const k = ++seq; jobs.set(k, { step, end }); BookApp.hear(k, what, a, b, d); }), ready = async () => (has ||= touch ? await touch.ready("zh-TW") : !!(await call("state")).v);
  const clock = (ms) => { const s = Math.floor(ms / 1000), z = (n) => String(n).padStart(2, "0"); return (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + z(Math.floor(s / 60) % 60) + ":" + z(s % 60); }, trad = async (t) => { const r = await call("plain", t); return typeof r.v === "string" ? r.v : t; };
  // Quiet by itself: during a recording and on the battery. The reader may ask for always or never.
  const power = async () => (await call("power")).v === true, still = async (what) => { const m = c.mode(); return m === "always" || (m !== "never" && (what === "along" || c.recording() || (await power()))); };
  const need = async () => (await ready()) || new Promise((ok) => {
    const d = h("div", { class: "veil", onclick: (e) => e.target === d && !b.disabled && end(false) }), bar = h("i"), st = h("small", { role: "status" }), end = (v) => { d.remove(); ok(v); }, b = h("button", { type: "button", class: "main", onclick: async () => { b.disabled = true; if (touch) { st.textContent = T("準備中", "Getting ready"); const good = await touch.need("zh-TW", (p) => { bar.style.width = `${p}%`; }); has = good && (await touch.ready("zh-TW")); if (!d.isConnected) return; if (!has) { b.disabled = false; st.textContent = touch.why(); return; } return end(true); } const r = await call("get", null, null, null, (q) => { if (q.all > 0) bar.style.width = Math.min(100, (q.got * 100) / q.all) + "%"; st.textContent = q.all > 0 ? `${Math.round(q.got / 1048576)} / ${Math.round(q.all / 1048576)} MB` : `${Math.round(q.got / 1048576)} MB`; }); has = !!r.v; if (!d.isConnected) return; if (!r.good) { b.disabled = false; st.textContent = own ? T("這台裝置無法離線辨識語音，可改用電腦版", "This device cannot recognise speech offline; the PC version can") : T("無法下載，請檢查網路後再試", "It could not be downloaded; check the network and try again"); return; } end(true); } }, own ? T("準備", "Get ready") : T("下載", "Download"));
    d.append(h("div", { class: "card", role: "dialog", "aria-label": T("語音轉文字", "Speech to text") }, h("b", {}, T("語音轉文字", "Speech to text")), h("span", {}, own ? T("使用裝置內建的離線語音辨識，聲音不會離開裝置。第一次可能需要下載語言。", "Uses the speech recognition built into the device; sound does not leave it. A language may have to be fetched once.") : T("在這台電腦上把錄音轉成逐字稿，不需要網路與顯示卡。下載一次，約 190 MB。", "Turns recordings into text on this PC, without a network or graphics card. One download, about 190 MB.")), h("div", { class: "upbar" }, bar), st, h("div", { class: "end" }, h("button", { type: "button", onclick: () => { if (b.disabled) call("stop"); end(false); } }, T("取消", "Cancel")), b))); document.body.append(d);
  });
  const wav = (l) => { const n = l.reduce((a, x) => a + x.length, 0), b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((q, i) => b.setUint8(o + i, q.charCodeAt(0))); w(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, "data"); b.setUint32(40, n * 2, true); let o = 44; for (const x of l) for (let i = 0; i < x.length; i++, o += 2) b.setInt16(o, Math.max(-1, Math.min(1, x[i])) * 32767, true); return new Blob([b], { type: "audio/wav" }); };
  const sound = async (f) => { const a = new OfflineAudioContext(1, 16000, 16000), d = await a.decodeAudioData(await f.arrayBuffer()).catch(() => { throw new Error(T("這個檔案沒有可以讀取的聲音", "This file has no sound that can be read")); }), k = d.numberOfChannels; if (k === 1) return d.getChannelData(0); const o = new Float32Array(d.length); for (let q = 0; q < k; q++) { const x = d.getChannelData(q); for (let i = 0; i < x.length; i++) o[i] += x[i] / k; } return o; };
  const listen = async (x, o = {}, step = () => {}) => { const f = x.path || `h${++seq}.wav`, out = []; if (!x.path) await raw.put(`inbox/${f}`, x instanceof Blob ? x : wav([x])); try { const r = await call("run", f, o.lang || "zh", (o.quiet1 ? "~" : "") + (o.hint || ""), (q) => { if (/^[\[(（【].*[\])）】]$|^$/.test(q.s) || out.at(-1)?.s === q.s || /不吝[點点][贊赞]|明[鏡镜][與与][點点][點点]|字幕(由|志[願愿]者|提供)|Amara\.org|[謝谢][謝谢](大家)?[觀观]看/.test(q.s)) return; out.push(q); step(q, out); }); if (!r.good && !o.quiet) throw new Error(T("轉換已中斷", "It was stopped")); return out; } finally { if (!x.path) raw.drop(`inbox/${f}`).catch(() => {}); } };

  const file = (r) => `${r.id}.words.json`, read = async (n, r) => { if (!r.words) return null; const b = await store.file(n.id, r.words); try { return b && JSON.parse(await b.text()); } catch { return null; } };
  const hint = (n) => `以下是繁體中文，內容關於${n.title.replace(/筆記\s*[\d-]+/, "課程")}。`.slice(0, 120);
  const keep = async (n, r, l) => { await store.putFile(n.id, file(r), new Blob([JSON.stringify(l)], { type: "application/json" })); r.words = file(r); delete r.rough; c.touch(n); return l; };
  const write = async (n, r, step, stop, again) => { const old = await read(n, r); if (old && !again) return old; if (stop?.aborted || !(await need()) || stop?.aborted) return null; const f = await store.file(n.id, r.file); if (!f) throw new Error(T("這台裝置沒有這段錄音", "This recording is not on this device")); const path = `files/${n.id}/${r.file}`; if (touch) { const l = [], good = await touch.run(path, "zh-TW", hint(n), (q) => { l.push(q); step(q, l); }, stop); if (stop?.aborted) return null; if (!good && !l.length) throw new Error(touch.why() || T("轉換已中斷", "It was stopped")); if (!good) say(touch.why(), true); if (!l.length) { say(T("沒有聽到說話的內容", "Nothing was heard that is speech")); return null; } return keep(n, r, l); } const pcm = own ? { path } : await sound(f); if (stop?.aborted) return null; const quiet1 = await still("write"); if (stop?.aborted) return null; const l = await listen(pcm, { hint: hint(n), quiet1 }, step); if (stop?.aborted) return null; if (!l.length) { say(T("沒有聽到說話的內容", "Nothing was heard that is speech")); return null; } return keep(n, r, l); };
  const parts = (l, r, from = 1000) => { const o = []; let s = [], a = 0; const put = () => { if (s.length) o.push({ no: from + o.length + 1, label: `recording ${clock(a)}`, md: s.map((q) => q.s).join(" ") }); s = []; }; for (const q of l) { if (!s.length) a = q.from; s.push(q); if (q.to - a > 180000) put(); } put(); return o; };

  const open = async (n, r) => {
    const d = h("div", { class: "veil extra" }), list = h("div", { class: "said" }), st = h("small", { role: "status" }), find = h("input", { type: "search", placeholder: T("搜尋", "Search"), "aria-label": T("搜尋", "Search"), oninput: () => show() }), stop = new AbortController(), live = []; let l = await read(n, r), busy = false; const rough = l && r.rough; if (rough) l = null;
    const end = () => { if (busy) { stop.abort(); call("stop"); } d.remove(); }, act = (w, f, main) => h("button", { type: "button", class: main ? "main" : "", disabled: !l, onclick: () => { d.remove(); f(); } }, w), foot = h("div", { class: "end" });
    const line = (q) => h("button", { type: "button", onclick: () => c.play(r, q.from) }, h("time", {}, clock(q.from)), h("span", {}, q.s)), show = () => { const w = find.value.trim().toLowerCase(); list.replaceChildren(...(l || live).filter((q) => !w || q.s.toLowerCase().includes(w)).map(line)); foot.replaceChildren(act(T("複製", "Copy"), () => navigator.clipboard.writeText(l.map((q) => `[${clock(q.from)}] ${q.s}`).join("\n")).then(() => say(T("已複製", "Copied")))), act(T("放進筆記", "Put into the note"), () => c.insert(l.map((q) => q.s).join("").replace(/([。！？])/g, "$1\n").split("\n").filter(Boolean))), act(T("整理重點", "Main points"), () => c.digest(n, parts(l, r), "short")), act(T("寫成完整筆記", "Write a whole note"), () => c.digest(n, parts(l, r)), true)); };
    d.append(h("div", { class: "card extra-card", role: "dialog", "aria-label": T("逐字稿", "Transcript") }, h("div", { class: "top" }, h("b", {}, `${T("逐字稿", "Transcript")}　${r.name}`), h("div", { class: "group" }, find, btn("close", T("關閉", "Close"), end))), st, list, foot)); document.body.append(d); show();
    if (!l) { busy = true; st.textContent = T("轉換中，可以先看已完成的部分", "Working; what is done can be read already"); try { const got = await write(n, r, (q) => { live.push(q); const w = find.value.trim().toLowerCase(); if (!w || q.s.toLowerCase().includes(w)) list.append(line(q)); st.textContent = `${clock(q.to)} / ${clock(r.ms || q.to)}`; }, stop.signal, rough); busy = false; if (!got) return d.remove(); l = got; st.textContent = T("自動辨識，可能有錯字", "Recognised by the device; there may be mistakes"); show(); } catch (e) { busy = false; if (stop.signal.aborted) return; d.remove(); oops(e); } }
  };

  // A sound or a film becomes a recording of the note; of a film also a picture each time the scene changes.
  const scenes = async (f, step) => {
    const v = document.createElement("video"), u = URL.createObjectURL(f), out = []; v.muted = true; v.preload = "auto"; v.src = u;
    try {
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(T("無法讀取這部影片", "This film cannot be read"))); });
      if (!v.videoWidth || !v.videoHeight || !Number.isFinite(v.duration) || v.duration <= 0) return out;
      const e = document.createElement("canvas"), g = e.getContext("2d", { willReadFrequently: true }); e.width = 64; e.height = 36; let old = null; const gap = Math.max(2, v.duration / 900);
      for (let t = 0.5; t < v.duration && out.length < 80; t += gap) {
        const moved = await new Promise((ok) => {
          const id = setTimeout(() => { v.onseeked = v.onerror = null; ok(false); }, 8000);
          v.onseeked = () => { clearTimeout(id); v.onseeked = v.onerror = null; ok(true); };
          v.onerror = () => { clearTimeout(id); v.onseeked = v.onerror = null; ok(false); };
          v.currentTime = t;
        });
        if (!moved) break;
        g.drawImage(v, 0, 0, 64, 36); const p = g.getImageData(0, 0, 64, 36).data; let s = 0;
        if (old) for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - old[i]) + Math.abs(p[i + 1] - old[i + 1]) + Math.abs(p[i + 2] - old[i + 2]) > 60) s++;
        if (!old || s > 64 * 36 * 0.08) {
          const q = document.createElement("canvas"), k = Math.min(1, 1600 / v.videoWidth); q.width = Math.round(v.videoWidth * k); q.height = Math.round(v.videoHeight * k); q.getContext("2d").drawImage(v, 0, 0, q.width, q.height);
          const b = await new Promise((ok) => q.toBlob(ok, "image/jpeg", 0.88)); q.width = 0;
          if (b) { out.push(new File([b], `film-${clock(t * 1000).replace(/:/g, "-")}.jpg`, { type: "image/jpeg" })); old = p; }
        }
        step(t / v.duration);
      }
      e.width = 0;
      return out;
    } finally { v.onloadeddata = v.onseeked = v.onerror = null; v.removeAttribute("src"); v.load(); URL.revokeObjectURL(u); }
  };
  const bring = async (n, f) => { const film = /^video\//.test(f.type) || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name) && !/^audio/.test(f.type), id = Ink.id(), name = f.name.replace(/\.[^.]+$/, ""); say(T("讀取聲音中", "Reading the sound")); const x = film ? await sound(f) : null, b = film ? wav([x]) : f, ext = film ? "wav" : (f.name.split(".").pop() || "m4a").toLowerCase().replace(/[^a-z0-9]/g, ""); let ms = film ? (x.length / 16000) * 1000 : 0; if (!film) ms = (await c.seconds(f).catch(() => 0)) || 0; const r = { id, file: `${id}.${ext}`, type: b.type || "audio/mpeg", name, start: 0, ms: Math.round(ms) }; await store.putFile(n.id, r.file, b); n.recs.push(r); c.touch(n); return { r, film }; };

  // Along with the talk: every half minute what was said appears, and when it is asked for, points are written into the note.
  const along = (stream, n, o) => {
    const a = new AudioContext({ sampleRate: 16000 }), s = a.createMediaStreamSource(stream), p = a.createScriptProcessor(4096, 1, 1); let buf = [], len = 0, t0 = 0, busy = Promise.resolve(), over = false; const all = [];
    const flush = () => { if (len < 16000) return; const x = buf, at = t0; t0 += (len / 16000) * 1000; buf = []; len = 0; busy = busy.then(async () => { if (over === "drop") return; const l = await listen(wav(x), { hint: hint(n) + (all.at(-1)?.s || "").slice(-60), quiet: true, quiet1: await still("along") }).catch(() => []); for (const q of l) { const w = { from: q.from + at, to: q.to + at, s: q.s }; all.push(w); o.said(w, all); } }); };
    p.onaudioprocess = (e) => { if (o.paused()) return; const x = e.inputBuffer.getChannelData(0); buf.push(x.slice()); len += x.length; if (len > 16000 * 30) flush(); }; s.connect(p); p.connect(a.destination);
    return { all, stop: async () => { if (over) return all; over = true; flush(); s.disconnect(); p.disconnect(); await a.close(); await busy; return all; }, save: async (r) => { if (!all.length) return; await store.putFile(n.id, file(r), new Blob([JSON.stringify(all)], { type: "application/json" })); r.words = file(r); r.rough = true; c.touch(n); } };
  };
  const get = async (told) => { const r = await call("get", null, null, null, (q) => told?.(q.got, q.all)); if (r.good) has = true; return r.good; };
  return { live: !own, ready, get, need, power, still, open, write, read, parts, bring, scenes, along, trad, clock, remove: () => { has = null; return call("remove"); }, get stop() { return () => call("stop"); } };
};
