// Recording beside the writing. Every stroke knows where in which recording it was written.
"use strict";
const Recorder = (store, note, changed) => {
  let r = null, stream = null, rec = null, part = 0, from = 0, before = 0, lock = null, chain = Promise.resolve();
  const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/webm"], type = () => TYPES.find((t) => window.MediaRecorder?.isTypeSupported(t)) || "";
  const awake = async (on) => { try { if (on) lock = await navigator.wakeLock?.request("screen"); else { await lock?.release(); lock = null; } } catch { /* the screen may go dark then */ } };
  const now = () => (!rec ? 0 : before + (r?.state === "recording" ? performance.now() - from : 0));
  const start = async () => {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); const t = type(), ext = t.includes("mp4") ? "m4a" : "webm", d = new Date(), z = (n) => String(n).padStart(2, "0"), id = Ink.id();
    rec = { id, file: `${id}.${ext}`, type: t.split(";")[0], name: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`, start: Date.now(), ms: 0 }; part = 0; before = 0;
    r = new MediaRecorder(stream, { mimeType: t || undefined, audioBitsPerSecond: 64000 }); const n = note(), mine = rec;
    r.ondataavailable = (e) => { if (e.data.size) { const i = part++; chain = chain.then(() => store.addPart(n.id, mine.file, i, e.data)).catch((x) => changed("error", x)); } };
    // The system took the microphone away (a call, a locked iPad): what is there is kept as a recording.
    stream.getAudioTracks()[0].onended = () => stop("cut"); r.onerror = () => stop("cut"); r.start(5000); from = performance.now(); n.recs.push(rec); await awake(true); changed("start");
  };
  const stop = async (why) => { if (!rec) return; const mine = rec, n = note(); mine.ms = Math.round(now()); rec = null; if (r?.state !== "inactive") await new Promise((ok) => { r.onstop = ok; r.stop(); }); stream?.getTracks().forEach((t) => t.stop()); await chain; await store.joinParts(n.id, mine.file, mine.type); await awake(false); changed(why === "cut" ? "cut" : "stop", mine); };
  const pause = () => { if (r?.state === "recording") { before = now(); r.pause(); } else if (r?.state === "paused") { from = performance.now(); r.resume(); } changed("pause"); };
  document.addEventListener("visibilitychange", () => { if (rec && document.visibilityState === "visible") { if (!lock) awake(true); if (r?.state === "inactive" || stream?.getAudioTracks()[0].readyState === "ended") stop("cut"); } });
  return { start, stop, pause, now, get stream() { return stream; }, get on() { return rec; }, get paused() { return r?.state === "paused"; } };
};
