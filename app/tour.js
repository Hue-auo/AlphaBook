"use strict";

const Tour = ({ T, h, PC, NAME, mem, before }) => {
  const PAD = 8;
  const GAP = 12;

  const isRendered = (el) => {
    if (!el || !el.isConnected || el.hidden) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
  };

  const isOnScreen = (el) => {
    if (!isRendered(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.left < innerWidth && r.right > 0 && r.top < innerHeight && r.bottom > 0) return true;
    const bar = el.closest(".bar-tools");
    return !!(bar && isRendered(bar));
  };

  const matchTarget = (node, sel) => node instanceof Element && !!node.closest(sel);

  const visiblePops = () => {
    const out = new Set();
    const nodes = document.querySelectorAll(".pop");
    for (let i = 0; i < nodes.length; i++) {
      if (isRendered(nodes[i])) out.add(nodes[i]);
    }
    return out;
  };

  const pickCanvas = () => {
    const nodes = document.querySelectorAll(".stage canvas");
    let best = null;
    let bestArea = 0;
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!isRendered(el)) continue;
      const r = el.getBoundingClientRect();
      const iw = Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left));
      const ih = Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
      const area = iw * ih;
      if (area > bestArea) {
        bestArea = area;
        best = el;
      }
    }
    return best;
  };

  const pickTool = () => {
    const ids = ["#t-marker", "#t-pen", "#t-eraser"];
    let fallback = null;
    for (let i = 0; i < ids.length; i++) {
      const el = document.querySelector(ids[i]);
      if (!isOnScreen(el)) continue;
      if (!fallback) fallback = el;
      if (!el.classList.contains("on")) return el;
    }
    return fallback;
  };

  const pickTabsControl = () => {
    const slim = document.querySelector("#b-slim");
    if (isOnScreen(slim)) return slim;
    const back = document.querySelector("#b-back");
    if (isOnScreen(back)) return back;
    return null;
  };

  const setBox = (el, x, y, w, hVal) => {
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.width = Math.max(0, w) + "px";
    el.style.height = Math.max(0, hVal) + "px";
  };

  const clamp = (v, lo, hi) => Math.min(Math.max(lo, v), Math.max(lo, hi));

  let active = false;
  let e = null;
  let scrims = null;
  let hole = null;
  let card = null;
  let hintEl = null;
  let list = [];
  let at = 0;
  let currentEl = null;
  let stepOff = null;
  let bodyObs = null;
  let rafId = 0;
  let advTimer = 0;

  const alive = () => {
    if (!active) return false;
    if (!e || !e.isConnected) {
      end();
      return false;
    }
    return true;
  };

  const watchDraw = (_el, done) => {
    let pid = null;
    let sx = 0;
    let sy = 0;
    let maxD = 0;
    const onDown = (ev) => {
      if (!alive() || pid !== null) return;
      if (!matchTarget(ev.target, ".stage canvas")) return;
      pid = ev.pointerId;
      sx = ev.clientX;
      sy = ev.clientY;
      maxD = 0;
    };
    const onMove = (ev) => {
      if (ev.pointerId !== pid) return;
      const d = Math.hypot(ev.clientX - sx, ev.clientY - sy);
      if (d > maxD) maxD = d;
    };
    const onUp = (ev) => {
      if (ev.pointerId !== pid) return;
      const d = Math.hypot(ev.clientX - sx, ev.clientY - sy);
      if (d > maxD) maxD = d;
      pid = null;
      if (maxD > 40 && (matchTarget(ev.target, ".stage canvas") || matchTarget(ev.target, ".tour-s"))) {
        done();
      }
    };
    const onCancel = (ev) => {
      if (ev.pointerId === pid) pid = null;
    };
    const opts = { capture: true, passive: true };
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("pointermove", onMove, opts);
    document.addEventListener("pointerup", onUp, opts);
    document.addEventListener("pointercancel", onCancel, opts);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onCancel, true);
    };
  };

  const watchClassOn = (el, done) => {
    const mo = new MutationObserver(() => {
      if (alive() && el.classList.contains("on")) done();
    });
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  };

  const watchPropsEdge = (el, done) => {
    const startEdge = el.dataset.edge;
    const mo = new MutationObserver(() => {
      if (alive() && el.dataset.edge !== startEdge) done();
    });
    mo.observe(el, { attributes: true, attributeFilter: ["data-edge"] });
    return () => mo.disconnect();
  };

  const watchUndo = (el, done) => {
    let pid = null;
    let sx = 0;
    let sy = 0;
    const onClick = (ev) => {
      if (alive() && ev.target instanceof Element && el.contains(ev.target)) done();
    };
    // Capture pointer taps so disabled undo still completes the step if drawing was skipped.
    const onDown = (ev) => {
      if (!alive() || pid !== null) return;
      if (!(ev.target instanceof Element) || !el.contains(ev.target)) return;
      pid = ev.pointerId;
      sx = ev.clientX;
      sy = ev.clientY;
    };
    const onUp = (ev) => {
      if (ev.pointerId !== pid) return;
      pid = null;
      if (alive() && ev.target instanceof Element && el.contains(ev.target)) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 24) done();
      }
    };
    const onCancel = (ev) => {
      if (ev.pointerId === pid) pid = null;
    };
    const onKey = (ev) => {
      if (!alive()) return;
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === "z") done();
    };
    const opts = { capture: true, passive: true };
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("pointerup", onUp, opts);
    document.addEventListener("pointercancel", onCancel, opts);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onCancel, true);
      document.removeEventListener("keydown", onKey, true);
    };
  };

  const watchPop = (el, done) => {
    const seenPops = visiblePops();
    const wasOn = el.classList.contains("on");
    let touched = false;
    const markTouch = (ev) => {
      if (ev.target instanceof Element && el.contains(ev.target)) touched = true;
    };
    const mo = new MutationObserver((records) => {
      if (!alive()) return;
      if (!wasOn && el.classList.contains("on")) {
        done();
        return;
      }
      const now = visiblePops();
      seenPops.forEach((p) => {
        if (!now.has(p)) seenPops.delete(p);
      });
      for (const p of now) {
        if (!seenPops.has(p)) {
          done();
          return;
        }
      }
      if (touched) {
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          if (rec.type !== "childList" || !(rec.target instanceof Element)) continue;
          const pop = rec.target.closest(".pop");
          if (pop && now.has(pop)) {
            done();
            return;
          }
        }
      }
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "style"],
    });
    document.addEventListener("pointerdown", markTouch, { capture: true, passive: true });
    document.addEventListener("click", markTouch, true);
    return () => {
      mo.disconnect();
      document.removeEventListener("pointerdown", markTouch, true);
      document.removeEventListener("click", markTouch, true);
    };
  };

  const watchTabsControl = (el, done) => {
    const onClick = (ev) => {
      if (!alive()) return;
      if (ev.target instanceof Element && el.contains(ev.target)) {
        if (el.id === "b-back") end();
        else done();
      }
    };
    document.addEventListener("click", onClick, true);
    let mo = null;
    if (el.id === "b-slim") {
      const startClass = el.className;
      const rootClass = document.documentElement.className;
      const row = document.querySelector(".row1");
      const rowClass = row ? row.className : "";
      mo = new MutationObserver(() => {
        if (!alive()) return;
        if (
          el.className !== startClass ||
          document.documentElement.className !== rootClass ||
          (row && (row.className !== rowClass || row.hidden))
        ) {
          done();
        }
      });
      mo.observe(el, { attributes: true, attributeFilter: ["class"] });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      if (row) mo.observe(row, { attributes: true, attributeFilter: ["class", "hidden", "style"] });
    }
    return () => {
      document.removeEventListener("click", onClick, true);
      if (mo) mo.disconnect();
    };
  };

  const STEPS = [
    {
      canvas: true,
      target: pickCanvas,
      title: () => T("在頁面上書寫", "Write on the page"),
      text: () =>
        T(
          "在亮起區域畫一筆。拖動可翻頁，尾頁續拖會加新頁，雙指可縮放。",
          "Draw in the lit area. Drag to turn pages, drag past the last to add one, pinch to zoom."
        ),
      hint: () => T("請畫一筆", "Draw a stroke"),
      watch: watchDraw,
    },
    {
      target: pickTool,
      title: () => T("切換書寫工具", "Switch tools"),
      text: (el) => {
        if (el && el.id === "t-pen") {
          return T(
            "工具列含筆、螢光筆、橡皮擦、圈選、文字、插入、圖形與錄音。請點選鋼筆。",
            "The bar holds pen, highlighter, eraser, lasso, text, insert, shape and recording. Select the pen."
          );
        }
        if (el && el.id === "t-eraser") {
          return T(
            "工具列含筆、螢光筆、橡皮擦、圈選、文字、插入、圖形與錄音。請點選橡皮擦。",
            "The bar holds pen, highlighter, eraser, lasso, text, insert, shape and recording. Select the eraser."
          );
        }
        return T(
          "工具列含筆、螢光筆、橡皮擦、圈選、文字、插入、圖形與錄音。請點選螢光筆。",
          "The bar holds pen, highlighter, eraser, lasso, text, insert, shape and recording. Select the highlighter."
        );
      },
      hint: (el) => {
        if (el && el.id === "t-pen") return T("請點選鋼筆", "Select pen");
        if (el && el.id === "t-eraser") return T("請點選橡皮擦", "Select eraser");
        return T("請點選螢光筆", "Select highlighter");
      },
      watch: watchClassOn,
    },
    {
      pass: true,
      target: () => {
        const el = document.querySelector(".props");
        return isOnScreen(el) ? el : null;
      },
      title: () => T("筆寬與顏色", "Width and colour"),
      text: () =>
        T(
          "在此調整粗細與顏色。按住把手，將浮動條拖曳至畫面另一側。",
          "Adjust width and colour here. Drag the grip to move this strip to another side."
        ),
      hint: () => T("請拖曳至另一側", "Drag to another side"),
      watch: watchPropsEdge,
    },
    {
      target: () => {
        const el = document.querySelector(".undo");
        return isOnScreen(el) ? el : null;
      },
      title: () => T("復原與重做", "Undo and redo"),
      text: () =>
        PC
          ? T(
              "請點一下復原。觸控裝置亦支援雙指輕點復原、三指輕點重做。",
              "Tap undo. On touch screens, two-finger tap undoes and three-finger tap redoes."
            )
          : T(
              "請點一下復原。雙指輕點頁面可復原，三指輕點可重做。",
              "Tap undo. Tap the page with two fingers to undo and three to redo."
            ),
      hint: () => T("請點一下復原", "Tap undo"),
      watch: watchUndo,
    },
    {
      target: () => {
        const el = document.querySelector("#t-kit");
        return isOnScreen(el) ? el : null;
      },
      title: () => T("配件與 AI", "Kit and AI"),
      text: () =>
        T(
          "請開啟配件選單。內有膠帶、尺與計時器；AI 功能預設皆為關閉。",
          "Open the kit menu. It holds tape, ruler and timer; all AI functions start off."
        ),
      hint: () => T("請開啟配件選單", "Open the kit menu"),
      watch: watchPop,
    },
    {
      target: () => {
        const el = document.querySelector("#t-add");
        return isOnScreen(el) ? el : null;
      },
      title: () => T("新增頁面與搜尋", "Pages and search"),
      text: () =>
        T(
          "請開啟新增頁面。相鄰按鈕可檢視頁面縮圖與搜尋筆記內容。",
          "Open Add a page. Nearby buttons show page thumbnails and search."
        ),
      hint: () => T("請開啟新增頁面", "Open Add a page"),
      watch: watchPop,
    },
    {
      target: () => {
        const el = document.querySelector("#t-share");
        return isOnScreen(el) ? el : null;
      },
      title: () => (PC ? T("匯出與分享", "Export and share") : T("匯出與投影", "Export and show")),
      text: () =>
        T(
          "請開啟分享選單，可匯出筆記或即時投影至電腦。",
          "Open the share menu to export notes or show them on a PC."
        ),
      hint: () => T("請開啟分享選單", "Open the share menu"),
      watch: watchPop,
    },
    {
      target: () => {
        const el = document.querySelector("#b-more");
        return isOnScreen(el) ? el : null;
      },
      title: () => T("更多設定", "More options"),
      text: () =>
        T(
          "請開啟更多選單，可設翻頁方向（直捲、橫翻、雙頁）、書寫聲、唯讀與全螢幕。",
          "Open More for page direction (scroll, sideways, two pages), writing sound, reading only and full screen."
        ),
      hint: () => T("請開啟更多選單", "Open More"),
      watch: watchPop,
    },
    {
      target: pickTabsControl,
      title: (el) => (el && el.id === "b-back" ? T("返回書架", "Back to shelf") : T("分頁與書架", "Tabs and shelf")),
      text: (el) =>
        el && el.id === "b-back"
          ? T("已完成導覽。請點此返回書架，管理或建立筆記。", "Guide complete. Tap here to return to the shelf to manage or create notes.")
          : T("分頁列顯示已開啟筆記，返回鍵回書架。請點此按鈕收合分頁列。", "Tabs show open notes; Back returns to the shelf. Tap here to hide the tab row."),
      hint: (el) => (el && el.id === "b-back" ? T("請點按返回", "Tap Back") : T("請點按此按鈕", "Tap this button")),
      watch: watchTabsControl,
    },
  ];

  const place = () => {
    if (!alive() || !currentEl || !card || !hole || !scrims) return;
    const step = list[at];
    const vw = innerWidth;
    const vh = innerHeight;

    card.style.maxWidth = "";
    card.style.maxHeight = "";
    let w = card.offsetWidth;
    let k = card.offsetHeight;

    let x1 = 0;
    let y1 = 0;
    let x2 = 0;
    let y2 = 0;
    let canvasSideBySide = false;

    if (step.canvas) {
      const cr = currentEl.getBoundingClientRect();
      const cl = Math.max(0, cr.left);
      const ct = Math.max(0, cr.top);
      const crR = Math.min(vw, cr.right);
      const cb = Math.min(vh, cr.bottom);
      const crW = Math.max(0, crR - cl);
      const crH = Math.max(0, cb - ct);

      if (crH >= k + GAP + 120 + 20) {
        const padW = Math.min(Math.max(160, crW - 24), 520);
        const availH = cb - Math.max(ct + 8, PAD) - k - GAP - 12;
        const padH = Math.min(Math.max(110, availH), 280);
        const totalH = k + GAP + padH;
        const groupTop = Math.round(Math.max(Math.max(ct + 8, PAD), ct + (crH - totalH) / 2));
        x1 = Math.round(cl + (crW - padW) / 2);
        x2 = Math.round(x1 + padW);
        y1 = groupTop + k + GAP;
        y2 = Math.min(Math.round(cb - 8), y1 + Math.round(padH));
      } else if (crW >= 360) {
        canvasSideBySide = true;
        const sideCardW = Math.min(w, Math.max(170, Math.floor(crW * 0.44)));
        x1 = Math.round(cl + sideCardW + GAP + 12);
        x2 = Math.round(crR - 12);
        y1 = Math.round(ct + 10);
        y2 = Math.round(cb - 10);
      } else {
        x1 = Math.round(cl + 12);
        x2 = Math.round(crR - 12);
        y1 = Math.round(ct + Math.max(8, crH * 0.48));
        y2 = Math.round(cb - 8);
      }
    } else {
      const r = currentEl.getBoundingClientRect();
      const m = 6;
      x1 = Math.max(0, Math.floor(r.left - m));
      y1 = Math.max(0, Math.floor(r.top - m));
      x2 = Math.min(vw, Math.ceil(r.right + m));
      y2 = Math.min(vh, Math.ceil(r.bottom + m));
    }

    setBox(scrims[0], 0, 0, vw, y1);
    setBox(scrims[1], 0, y2, vw, vh - y2);
    setBox(scrims[2], 0, y1, x1, y2 - y1);
    setBox(scrims[3], x2, y1, vw - x2, y2 - y1);
    setBox(hole, x1, y1, x2 - x1, y2 - y1);

    const sTop = y1 - GAP - PAD;
    const sBot = vh - y2 - GAP - PAD;
    const sLeft = x1 - GAP - PAD;
    const sRight = vw - x2 - GAP - PAD;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const hw = x2 - x1;
    const hh = y2 - y1;
    const isPhone = document.documentElement.dataset.device === "phone";
    const tall = hh > hw * 1.4 && hh > vh * 0.32;

    let order;
    if (canvasSideBySide) order = ["left", "right", "top", "bottom"];
    else if (step.canvas) order = ["top", "bottom", "left", "right"];
    else if (tall) order = sRight >= sLeft ? ["right", "left", "bottom", "top"] : ["left", "right", "bottom", "top"];
    else if (isPhone && cy > vh * 0.55) order = ["top", "bottom", "right", "left"];
    else order = sBot >= sTop ? ["bottom", "top", "right", "left"] : ["top", "bottom", "right", "left"];

    let placed = false;
    let left = PAD;
    let top = PAD;

    for (let i = 0; i < order.length; i++) {
      const side = order[i];
      if (side === "bottom" && sBot >= k) {
        left = clamp(cx - w / 2, PAD, vw - w - PAD);
        top = y2 + GAP;
        placed = true;
        break;
      }
      if (side === "top" && sTop >= k) {
        left = clamp(cx - w / 2, PAD, vw - w - PAD);
        top = y1 - GAP - k;
        placed = true;
        break;
      }
      if (side === "right" && sRight >= 170) {
        if (sRight < w) {
          card.style.maxWidth = Math.floor(sRight) + "px";
          w = card.offsetWidth;
          k = card.offsetHeight;
        }
        if (k <= vh - 2 * PAD) {
          left = x2 + GAP;
          top = clamp(cy - k / 2, PAD, vh - k - PAD);
          placed = true;
          break;
        }
        card.style.maxWidth = "";
        w = card.offsetWidth;
        k = card.offsetHeight;
      }
      if (side === "left" && sLeft >= 170) {
        if (sLeft < w) {
          card.style.maxWidth = Math.floor(sLeft) + "px";
          w = card.offsetWidth;
          k = card.offsetHeight;
        }
        if (k <= vh - 2 * PAD) {
          left = x1 - GAP - w;
          top = clamp(cy - k / 2, PAD, vh - k - PAD);
          placed = true;
          break;
        }
        card.style.maxWidth = "";
        w = card.offsetWidth;
        k = card.offsetHeight;
      }
    }

    if (!placed) {
      const areas = [
        ["bottom", sBot * vw],
        ["top", sTop * vw],
        ["right", sRight * vh],
        ["left", sLeft * vh],
      ];
      areas.sort((a, b) => b[1] - a[1]);
      const best = areas[0][0];
      if (best === "bottom") {
        card.style.maxHeight = Math.max(64, Math.floor(sBot)) + "px";
        left = clamp(cx - w / 2, PAD, vw - w - PAD);
        top = y2 + GAP;
      } else if (best === "top") {
        card.style.maxHeight = Math.max(64, Math.floor(sTop)) + "px";
        k = card.offsetHeight;
        left = clamp(cx - w / 2, PAD, vw - w - PAD);
        top = Math.max(PAD, y1 - GAP - k);
      } else if (best === "right") {
        card.style.maxWidth = Math.max(120, Math.floor(sRight)) + "px";
        card.style.maxHeight = Math.max(64, Math.floor(vh - 2 * PAD)) + "px";
        left = x2 + GAP;
        top = PAD;
      } else {
        card.style.maxWidth = Math.max(120, Math.floor(sLeft)) + "px";
        card.style.maxHeight = Math.max(64, Math.floor(vh - 2 * PAD)) + "px";
        w = card.offsetWidth;
        left = Math.max(PAD, x1 - GAP - w);
        top = PAD;
      }
    }

    card.style.left = Math.round(left) + "px";
    card.style.top = Math.round(top) + "px";
  };

  const schedulePlace = () => {
    if (!alive() || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      place();
    });
  };

  const clearStep = () => {
    if (advTimer) {
      clearTimeout(advTimer);
      advTimer = 0;
    }
    if (stepOff) {
      stepOff();
      stepOff = null;
    }
  };

  const end = () => {
    if (!active) return;
    active = false;
    clearStep();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (bodyObs) {
      bodyObs.disconnect();
      bodyObs = null;
    }
    removeEventListener("resize", schedulePlace);
    removeEventListener("orientationchange", schedulePlace);
    removeEventListener("keydown", keys, true);
    if (window.visualViewport) {
      visualViewport.removeEventListener("resize", schedulePlace);
      visualViewport.removeEventListener("scroll", schedulePlace);
    }
    if (mem) mem.npTour = "1";
    if (e) {
      if (e.isConnected) e.remove();
      e = null;
    }
    scrims = null;
    hole = null;
    card = null;
    hintEl = null;
    currentEl = null;
    list = [];
  };

  const keys = (v) => {
    if (!alive()) return;
    if (v.key === "Escape") {
      v.preventDefault();
      v.stopPropagation();
      end();
    } else if (v.key === "ArrowRight") {
      v.preventDefault();
      v.stopPropagation();
      go(1);
    } else if (v.key === "ArrowLeft") {
      v.preventDefault();
      v.stopPropagation();
      go(-1);
    }
  };

  const draw = (dir = 1) => {
    if (!alive()) return;
    clearStep();

    let step = null;
    let el = null;
    while (at >= 0 && at < list.length) {
      step = list[at];
      el = step.target();
      if (el) break;
      at += dir < 0 ? -1 : 1;
    }
    if (!el || at < 0 || at >= list.length) {
      end();
      return;
    }

    currentEl = el;
    if (!step.canvas) {
      const r = el.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) {
        el.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }

    e.classList.remove("done");
    // Let pointer moves cross the viewport freely while dragging the floating strip.
    e.classList.toggle("tour-pass", !!step.pass);

    const title = step.title(el);
    const text = step.text(el);
    const hint = step.hint(el);
    const last = at === list.length - 1;

    const skipBtn = h("button", { type: "button", class: "skip" }, T("略過", "Skip"));
    skipBtn.addEventListener("click", end);

    const backBtn = at > 0 ? h("button", { type: "button" }, T("上一步", "Back")) : null;
    if (backBtn) backBtn.addEventListener("click", () => go(-1));

    const nextBtn = h("button", { type: "button", class: "main" }, last ? T("完成", "Done") : T("下一步", "Next"));
    nextBtn.addEventListener("click", () => go(1));

    hintEl = h("div", { class: "tour-hint" }, hint);

    card.setAttribute("aria-label", title);
    card.replaceChildren(
      h("div", { class: "tour-hd" }, h("b", {}, title), h("small", {}, `${at + 1} / ${list.length}`)),
      h("p", {}, text),
      hintEl,
      h("div", { class: "end" }, skipBtn, backBtn, nextBtn)
    );

    place();
    if (PC) nextBtn.focus({ preventScroll: true });

    let finished = false;
    const onDone = () => {
      if (finished || !alive()) return;
      finished = true;
      if (stepOff) {
        stepOff();
        stepOff = null;
      }
      e.classList.add("done");
      if (hintEl) hintEl.textContent = T("已完成", "Done");
      advTimer = setTimeout(() => {
        advTimer = 0;
        if (alive()) go(1);
      }, 520);
    };

    stepOff = step.watch(el, onDone);
  };

  const go = (d) => {
    if (!alive()) return;
    at += d;
    if (at < 0) at = 0;
    if (at >= list.length) {
      end();
      return;
    }
    draw(d < 0 ? -1 : 1);
  };

  const start = () => {
    end();
    if (before) before();

    list = STEPS.filter((s) => !!s.target());
    if (!list.length) return;

    active = true;
    at = 0;

    scrims = [
      h("div", { class: "tour-s" }),
      h("div", { class: "tour-s" }),
      h("div", { class: "tour-s" }),
      h("div", { class: "tour-s" }),
    ];
    hole = h("div", { class: "tour-hole" });
    card = h("div", { class: "tourcard", role: "dialog", "aria-live": "polite" });
    e = h(
      "div",
      { class: "tour", "aria-label": T(`${NAME} 導覽`, `${NAME} Guide`) },
      scrims[0],
      scrims[1],
      scrims[2],
      scrims[3],
      hole,
      card
    );
    document.body.append(e);

    // Clean up all listeners if the host removes .tour directly (e.g. Android back key).
    bodyObs = new MutationObserver(() => {
      if (active && (!e || !e.isConnected)) end();
    });
    bodyObs.observe(document.body, { childList: true });

    addEventListener("resize", schedulePlace);
    addEventListener("orientationchange", schedulePlace);
    addEventListener("keydown", keys, true);
    if (window.visualViewport) {
      visualViewport.addEventListener("resize", schedulePlace);
      visualViewport.addEventListener("scroll", schedulePlace);
    }

    draw(1);
  };

  return {
    start,
    end,
    first: () => {},
    get on() {
      // Synchronous cleanup if .tour was removed before the observer microtask runs.
      if (active && (!e || !e.isConnected)) end();
      return active;
    },
  };
};
