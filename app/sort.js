// Sorts notes into folders on this device: first by what the user already put into a folder, then by the
// words of a subject. Where neither is clear a note stays where it is.
"use strict";
const Sorter = (() => {
  const SUBJECTS = [
    ["數學", "Mathematics", "數學 微積分 線性代數 矩陣 向量 微分 積分 方程式 機率 統計 幾何 函數 極限 特徵值 離散 三角函數 calculus algebra matrix vector derivative integral equation probability statistics geometry theorem eigenvalue"],
    ["物理", "Physics", "物理 力學 動量 牛頓 電磁 熱力學 量子 波動 光學 加速度 能量守恆 physics momentum newton thermodynamics quantum optics acceleration"],
    ["化學", "Chemistry", "化學 有機 分子 反應式 莫耳 酸鹼 氧化 還原 催化 平衡常數 chemistry molecule reaction organic oxidation catalyst titration"],
    ["生物醫學", "Biology and medicine", "生物 細胞 基因 蛋白質 解剖 生理 藥理 病理 免疫 臨床 護理 biology cell gene protein anatomy physiology pharmacology pathology clinical"],
    ["電機電子", "Electronics", "電子學 電路 電路學 放大器 電晶體 二極體 訊號 電壓 電流 阻抗 濾波器 半導體 circuit amplifier transistor diode voltage impedance filter mosfet semiconductor"],
    ["程式與資訊", "Computing", "程式 演算法 資料結構 作業系統 資料庫 網路 編譯 函式 變數 機器學習 python rust java algorithm database compiler function variable network linux code"],
    ["語言", "Languages", "英文 日文 韓文 單字 文法 片語 發音 聽力 作文 多益 雅思 vocabulary grammar phrase pronunciation toefl ielts toeic 単語 文法 漢字"],
    ["商管財經", "Business", "會計 經濟 財務 行銷 管理學 投資 供需 損益 資產負債 現金流 accounting economics finance marketing revenue balance profit demand"],
    ["歷史與社會", "History and society", "歷史 地理 政治 法律 哲學 社會學 憲法 戰爭 朝代 心理學 history geography politics law philosophy sociology constitution psychology"],
    ["會議", "Meetings", "會議 議程 決議 待辦 出席 紀錄 結論 專案 進度 meeting agenda minutes action attendees decision project deadline"],
    ["旅行", "Travel", "旅行 行程 機票 飯店 住宿 景點 航班 護照 車票 travel trip flight hotel itinerary passport sightseeing"],
    ["日記", "Diary", "日記 今天 心情 感謝 晚安 diary journal mood grateful"],
    ["食譜", "Recipes", "食譜 食材 小匙 大匙 烤箱 公克 醬油 recipe ingredients tablespoon teaspoon oven simmer"],
  ].map(([zh, en, w]) => ({ zh, en, w: w.split(" ") }));
  const titleOf = (n) => (typeof n?.title === "string" ? n.title : "");
  const folderOf = (n) => (typeof n?.folder === "string" ? n.folder : "");
  const text = (n) => { const t = titleOf(n), marks = n?.marks && typeof n.marks === "object" ? Object.values(n.marks).join("\n") : "", words = typeof n?.words === "string" ? n.words : ""; return `${t}\n${t}\n${t}\n${marks}\n${words}`.toLowerCase(); };
  // Pairs of characters for Chinese, Japanese and Korean, whole words for the rest.
  const bag = (t) => { const m = new Map(), add = (k) => m.set(k, (m.get(k) || 0) + 1); for (const run of t.match(/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7a3]+|[a-z][a-z0-9+#]{2,}/g) || []) if (/^[a-z]/.test(run)) add(run); else for (let i = 0; i < run.length - 1; i++) add(run.slice(i, i + 2)); return m; };
  const hits = (t, w) => (/^[a-z]/.test(w) ? new RegExp(`\\b${w.replace(/[+#]/g, "\\$&")}s?\\b`).test(t) : t.includes(w));
  /// For every note without a folder where it may belong: `{ note, folder, why, sure }`.
  const suggest = (notes, zh = true) => {
    const kept = (Array.isArray(notes) ? notes : []).filter((n) => n && typeof n === "object" && !n.trash), all = kept.map((n) => bag(text(n))), df = new Map(); for (const b of all) for (const k of b.keys()) df.set(k, (df.get(k) || 0) + 1);
    const idf = (k) => Math.log(1 + kept.length / (df.get(k) || 1)), norm = (b) => { let s = 0; for (const [k, v] of b) s += ((1 + Math.log(v)) * idf(k)) ** 2; return Math.sqrt(s) || 1; }, near = (a, b) => { let s = 0; for (const [k, v] of a) { const u = b.get(k); if (u) s += (1 + Math.log(v)) * (1 + Math.log(u)) * idf(k) ** 2; } return s / (norm(a) * norm(b)); };
    const folders = new Map(); kept.forEach((n, i) => { const f = folderOf(n); if (f) { if (!folders.has(f)) folders.set(f, []); folders.get(f).push(all[i]); } }); const out = [];
    kept.forEach((n, i) => {
      if (folderOf(n)) return; const t = text(n), l = [];
      for (const [f, b] of folders) { const s = b.map((x) => near(all[i], x)).sort((a, c) => c - a).slice(0, 3); const named = t.includes(f.toLowerCase()); l.push({ folder: f, sure: s[0] * 0.6 + (s.reduce((a, c) => a + c, 0) / s.length) * 0.4 + (named ? 0.4 : 0), same: named ? 9 : [...all[i].keys()].filter((k) => b.some((x) => x.has(k))).length, why: "" }); }
      l.sort((a, b) => b.sure - a.sure); if (l[0]?.sure >= 0.12 && l[0].same >= 2 && l[0].sure > (l[1]?.sure || 0) * 1.6) return out.push({ note: n, ...l[0] });
      const s = SUBJECTS.map((x) => ({ x, w: x.w.filter((w) => hits(t, w)) })).sort((a, b) => b.w.length - a.w.length), [a, b] = s, head = a.w.some((w) => hits(titleOf(n).toLowerCase(), w)); if ((a.w.length >= 2 || head) && a.w.length > b.w.length) { const name = zh ? a.x.zh : a.x.en, own = [...folders.keys()].find((f) => [a.x.zh, a.x.en.toLowerCase()].includes(f.toLowerCase())); out.push({ note: n, folder: own || name, sure: Math.min(1, 0.3 + a.w.length * 0.15), why: a.w.slice(0, 3).join(zh ? "、" : ", ") }); }
    });
    return out;
  };
  return { suggest, bag, SUBJECTS };
})();
if (typeof module !== "undefined") module.exports = Sorter;
