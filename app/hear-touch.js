"use strict";

const HearTouch = ({ T, call }) => {
  const TEXT = {
    unsupported: [
      "這支手機無法本機轉錄，請改用電腦或 AI 服務。",
      "This phone can't transcribe on-device. Use a PC or an AI service."
    ],
    needLang: [
      "請先下載此語言的離線語音包。",
      "Download this language for offline speech first."
    ],
    downloading: [
      "語言包正在背景下載，請稍候再試。",
      "Language pack is downloading. Try again shortly."
    ],
    downloadFail: [
      "無法下載離線語言包，請確認網路或改用電腦／AI 服務。",
      "Couldn't fetch the offline language. Check your connection or use a PC or AI service."
    ],
    thermal: [
      "手機過熱，已暫停轉錄，已完成的文字已保留。",
      "Stopped due to heat. What's already transcribed is kept."
    ],
    battery: [
      "電量低於 10% 且未充電，已暫停轉錄，已完成的文字已保留。",
      "Stopped because battery is under 10% and not charging. What's done is kept."
    ],
    permission: [
      "缺少錄音權限，無法進行本機轉錄。",
      "Microphone permission is required for on-device transcription."
    ],
    badFile: [
      "找不到或無法讀取此錄音檔。",
      "Recording file is missing or unreadable."
    ],
    error: [
      "本機轉錄中斷，已完成的文字已保留。",
      "Transcription stopped early. What's done is kept."
    ]
  };

  let seq = 0;
  let lastReason = null;
  const pending = new Map();
  const stream = new Map();

  const say = (pair) => {
    if (!pair) return "";
    const [zh, en] = pair;
    if (typeof T === "function") {
      const r = T.length === 1 ? T({ zh, en }) : T(zh, en);
      if (typeof r === "string" && r) return r;
    }
    const lang = (
      typeof T === "string"
        ? T
        : (typeof document !== "undefined" && document.documentElement && document.documentElement.lang)
          || (typeof navigator !== "undefined" && navigator.language)
          || ""
    ).toLowerCase();
    return lang.startsWith("zh") ? zh : en;
  };

  const parse = (d) => {
    if (typeof d === "string") {
      try {
        return JSON.parse(d);
      } catch {
        return {};
      }
    }
    return d && typeof d === "object" ? d : {};
  };

  const root = globalThis;
  const prevHeard = typeof root.appHeard === "function" ? root.appHeard : null;
  const prevHearing = typeof root.appHearing === "function" ? root.appHearing : null;

  root.appHeard = (k, good, data) => {
    const entry = pending.get(k);
    if (!entry) {
      if (prevHeard) prevHeard(k, good, data);
      return;
    }
    pending.delete(k);
    stream.delete(k);
    entry({ good: Boolean(good), data: parse(data) });
  };

  root.appHearing = (k, data) => {
    const fn = stream.get(k);
    if (!fn) {
      if (prevHearing) prevHearing(k, data);
      return;
    }
    fn(parse(data));
  };

  const invoke = (method, args, onStream) => new Promise((resolve) => {
    const k = "h" + (++seq);
    pending.set(k, resolve);
    if (onStream) stream.set(k, onStream);
    try {
      call(method, k, ...args);
    } catch {
      pending.delete(k);
      stream.delete(k);
      resolve({ good: false, data: { code: "unavailable" } });
    }
  });

  const codeToReason = (code) => {
    if (code === "thermal") return TEXT.thermal;
    if (code === "battery") return TEXT.battery;
    if (code === "need_lang") return TEXT.needLang;
    if (code === "unavailable") return TEXT.unsupported;
    if (code === "download") return TEXT.downloadFail;
    if (code === "permission") return TEXT.permission;
    if (code === "bad_file") return TEXT.badFile;
    if (code === "stopped") return null;
    return TEXT.error;
  };

  return {
    async ready(lang) {
      lastReason = null;
      const { good, data } = await invoke("state", []);
      if (!good || !data.onDevice || !data.audioSource) {
        lastReason = TEXT.unsupported;
        return false;
      }
      if (!lang) return true;
      const st = data.langs && data.langs[lang];
      if (st === "installed") return true;
      if (st === "pending") {
        lastReason = TEXT.downloading;
        return false;
      }
      if (st === "available") {
        lastReason = TEXT.needLang;
        return false;
      }
      lastReason = TEXT.unsupported;
      return false;
    },

    async need(lang, onProgress) {
      lastReason = null;
      const { good, data } = await invoke(
        "fetch",
        [lang || "zh-TW"],
        typeof onProgress === "function" ? (d) => {
          if (typeof d.pct === "number") onProgress(d.pct);
        } : null
      );
      if (good) {
        lastReason = data.state === "scheduled" ? TEXT.downloading : null;
        return true;
      }
      lastReason = codeToReason(data.code || "download");
      return false;
    },

    async run(file, lang, hint, said, signal) {
      lastReason = null;
      if (signal && signal.aborted) return false;
      const k = "h" + (++seq);
      let finish = null;
      const onAbort = () => {
        stream.delete(k);
        try {
          call("stop", k);
        } catch {
          if (finish) finish({ good: false, data: { code: "stopped" } });
        }
      };
      const res = await new Promise((resolve) => {
        let settled = false;
        finish = (val) => {
          if (settled) return;
          settled = true;
          pending.delete(k);
          stream.delete(k);
          resolve(val);
        };
        pending.set(k, finish);
        stream.set(k, (seg) => {
          if (signal && signal.aborted) return;
          if (typeof said === "function" && typeof seg.s === "string" && seg.s) {
            said({ from: seg.from, to: seg.to, s: seg.s });
          }
        });
        if (signal) signal.addEventListener("abort", onAbort, { once: true });
        try {
          call("run", k, file, lang || "zh-TW", hint || "");
        } catch {
          finish({ good: false, data: { code: "unavailable" } });
        }
      });
      if (signal) signal.removeEventListener("abort", onAbort);
      if (res.good) return true;
      lastReason = codeToReason(res.data && res.data.code);
      return false;
    },

    why() {
      return say(lastReason);
    }
  };
};
