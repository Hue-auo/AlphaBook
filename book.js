/* Interactive demonstrations for AlphaBook:
   1) Flipbook with cover open/close and drag/click/keyboard page turning (Canvas 2D)
   2) Arc shortcut menu + live writing pad with optional paper friction sound (Canvas 2D + Web Audio)
   Everything runs locally in the browser; no external resources or tracking. */
(() => {
  const zh = document.documentElement.lang.startsWith('zh');
  const T = (en, tw) => (zh ? tw : en);
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

  /* ==================== 1. INTERACTIVE FLIPBOOK ==================== */
  const bookRoot = document.getElementById('book-demo');
  if (bookRoot) {
    const canvas = bookRoot.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const btnPrev = bookRoot.querySelector('[data-book="prev"]');
    const btnNext = bookRoot.querySelector('[data-book="next"]');
    const btnCover = bookRoot.querySelector('[data-book="cover"]');
    const statusEl = bookRoot.querySelector('.book-status');

    // States: 0 = Front Cover (closed), 1 = Pages 1-2, 2 = Pages 3-4, 3 = Pages 5-6, 4 = Back Cover (closed)
    const MAX_STATE = 4;
    let state = 1; // Start opened to spread 1-2 so readers see pages immediately, can close to cover or flip forward
    let anim = null; // { from, to, dir, p, dragging, startX, pointerId }
    let rafId = 0;

    function palette() {
      const dark = isDark();
      return dark
        ? {
            bg: '#16171a',
            cover: '#233242',
            coverBorder: '#35495e',
            coverInk: '#e8eef5',
            coverSoft: '#9fb3c8',
            paper: '#252420',
            paperAlt: '#21201c',
            paperEdge: '#3a3832',
            rule: '#35332d',
            grid: '#33312b',
            ink: '#e8e5dc',
            soft: '#a09b90',
            accent: '#7aa8d8',
            hl: 'rgba(222, 184, 78, 0.28)',
            red: '#d97872',
            green: '#6ea884',
            spine: 'rgba(0,0,0,0.45)',
          }
        : {
            bg: '#eceef1',
            cover: '#2b3b4c',
            coverBorder: '#1f2c3a',
            coverInk: '#f4f7fa',
            coverSoft: '#b2c3d4',
            paper: '#fdfbf7',
            paperAlt: '#f7f3eb',
            paperEdge: '#dcd5c7',
            rule: '#e6e0d5',
            grid: '#e9e4da',
            ink: '#222326',
            soft: '#6d6b66',
            accent: '#33567c',
            hl: 'rgba(245, 208, 92, 0.38)',
            red: '#b84b44',
            green: '#2f6e49',
            spine: 'rgba(27,36,46,0.18)',
          };
    }

    function drawCover(x, y, w, h, isBack, pal) {
      ctx.save();
      ctx.fillStyle = pal.cover;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, isBack ? [10, 3, 3, 10] : [3, 10, 10, 3]);
      ctx.fill();

      // Spine binding band
      const bandW = Math.max(14, w * 0.075);
      ctx.fillStyle = pal.coverBorder;
      if (isBack) {
        ctx.fillRect(x + w - bandW, y, bandW, h);
      } else {
        ctx.fillRect(x, y, bandW, h);
      }

      // Subtle embossed border
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + bandW * 0.5 + 10, y + 14, w - bandW * 0.5 - 22, h - 28);

      // Cover typography
      ctx.fillStyle = pal.coverInk;
      ctx.textAlign = 'left';
      const padX = x + (isBack ? 26 : bandW + 24);
      if (!isBack) {
        ctx.font = `600 ${Math.max(18, Math.round(w * 0.082))}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        ctx.fillText('AlphaBook', padX, y + h * 0.34);
        ctx.fillStyle = pal.coverSoft;
        ctx.font = `400 ${Math.max(12, Math.round(w * 0.042))}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        ctx.fillText(T('2027 Notebook', '2027 手寫筆記本'), padX, y + h * 0.43);

        // Minimal bookmark ribbon
        ctx.fillStyle = '#c95c4f';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.76, y + h);
        ctx.lineTo(x + w * 0.76, y + h + 16);
        ctx.lineTo(x + w * 0.76 + 8, y + h + 10);
        ctx.lineTo(x + w * 0.76 + 16, y + h + 16);
        ctx.lineTo(x + w * 0.76 + 16, y + h);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = pal.coverSoft;
        ctx.font = `500 ${Math.max(10, Math.round(w * 0.032))}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        ctx.fillText(T('Infinite Response Studio', '無限響應工作室'), padX, y + h - 28);
      } else {
        ctx.fillStyle = pal.coverSoft;
        ctx.textAlign = 'center';
        ctx.font = `500 ${Math.max(11, Math.round(w * 0.036))}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        ctx.fillText('AlphaBook', x + w * 0.48, y + h * 0.5);
        ctx.font = `400 ${Math.max(10, Math.round(w * 0.03))}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        ctx.fillText(T('Infinite Response Studio', '無限響應工作室'), x + w * 0.48, y + h * 0.56);
      }
      ctx.restore();
    }

    function drawPage(pageNum, x, y, w, h, side, pal) {
      ctx.save();
      // Paper base
      ctx.fillStyle = side === 'left' ? pal.paperAlt : pal.paper;
      ctx.fillRect(x, y, w, h);

      // Subtle paper edge line
      ctx.strokeStyle = pal.paperEdge;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      const pad = Math.max(16, w * 0.085);
      const innerW = w - pad * 2;
      const topY = y + pad * 1.15;
      const fs = Math.max(11, Math.round(w * 0.04));

      // Template & drawn content per page (1..6)
      if (pageNum === 1 || pageNum === 2) {
        // Ruled paper
        ctx.strokeStyle = pal.rule;
        ctx.lineWidth = 1;
        const step = Math.max(18, h * 0.068);
        for (let ly = topY + step; ly < y + h - pad; ly += step) {
          ctx.beginPath();
          ctx.moveTo(x + pad, ly);
          ctx.lineTo(x + w - pad, ly);
          ctx.stroke();
        }
        ctx.fillStyle = pal.soft;
        ctx.font = `600 ${fs}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        if (pageNum === 1) {
          ctx.fillText(T('Jan 1 · Field Notes', '1 月 1 日 · 隨手筆記'), x + pad, topY);
          // Hand-drawn style highlight + strokes
          ctx.fillStyle = pal.hl;
          ctx.fillRect(x + pad, topY + step * 0.55, innerW * 0.62, step * 0.5);
          ctx.fillStyle = pal.ink;
          ctx.font = `500 ${Math.round(fs * 1.05)}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          ctx.fillText(T('Reading mode & pen feel', '閱讀節奏與書寫手感'), x + pad + 4, topY + step * 0.92);
          ctx.font = `400 ${Math.round(fs * 0.92)}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          const lines = zh
            ? ['• 闔上即封面，翻開直接書寫', '• 快捷圓環在筆尖旁展開', '• 紙張摩擦聲可隨時靜音', '• 筆記檔案只存在本機裝置']
            : ['• Close for the cover, open to write', '• The quick ring opens at the pen tip', '• Paper sound can be muted anytime', '• Notes stay locally on the device'];
          lines.forEach((line, idx) => {
            ctx.fillText(line, x + pad, topY + step * (2.0 + idx * 1.15));
          });
          // Small hand-drawn underline curve
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + pad, topY + step * 6.8);
          ctx.bezierCurveTo(
            x + pad + innerW * 0.25, topY + step * 6.5,
            x + pad + innerW * 0.55, topY + step * 7.1,
            x + pad + innerW * 0.78, topY + step * 6.75
          );
          ctx.stroke();
        } else {
          ctx.fillText(T('Checklist', '今日待辦'), x + pad, topY);
          const items = zh
            ? [[true, '整理本週閱讀 PDF'], [true, '測試摺疊機雙頁顯示'], [false, '匯入舊筆記並分類'], [false, '更換專案資料夾封面']]
            : [[true, 'Organize weekly PDF readings'], [true, 'Check two-page spread on foldable'], [false, 'Import older notes into folders'], [false, 'Set a cover for the project folder']];
          items.forEach(([done, label], idx) => {
            const cy = topY + step * (1.7 + idx * 1.25);
            ctx.strokeStyle = done ? pal.green : pal.soft;
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x + pad, cy - fs * 0.78, fs * 0.82, fs * 0.82);
            if (done) {
              ctx.beginPath();
              ctx.moveTo(x + pad + 2, cy - fs * 0.38);
              ctx.lineTo(x + pad + fs * 0.34, cy - 2);
              ctx.lineTo(x + pad + fs * 0.74, cy - fs * 0.7);
              ctx.stroke();
            }
            ctx.fillStyle = done ? pal.soft : pal.ink;
            ctx.font = `400 ${Math.round(fs * 0.92)}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
            ctx.fillText(label, x + pad + fs * 1.25, cy);
          });
        }
      } else if (pageNum === 3 || pageNum === 4) {
        // Grid paper
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        const g = Math.max(14, Math.round(w * 0.055));
        for (let gx = x + pad; gx <= x + w - pad; gx += g) {
          ctx.beginPath(); ctx.moveTo(gx, y + pad); ctx.lineTo(gx, y + h - pad); ctx.stroke();
        }
        for (let gy = y + pad; gy <= y + h - pad; gy += g) {
          ctx.beginPath(); ctx.moveTo(x + pad, gy); ctx.lineTo(x + w - pad, gy); ctx.stroke();
        }
        if (pageNum === 3) {
          ctx.fillStyle = pal.soft;
          ctx.font = `600 ${fs}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          ctx.fillText(T('Grid · Structure Sketch', '方格頁 · 結構草圖'), x + pad, topY);
          // Draw clean geometric diagram
          const cx = x + w * 0.5, cy = y + h * 0.52, r = Math.min(w, h) * 0.22;
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx - r * 1.25, cy);
          ctx.lineTo(cx + r * 1.25, cy);
          ctx.moveTo(cx, cy - r * 1.25);
          ctx.lineTo(cx, cy + r * 1.25);
          ctx.stroke();
          // Vector arrow
          ctx.strokeStyle = pal.red;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + r * 0.72, cy - r * 0.68);
          ctx.stroke();
          ctx.fillStyle = pal.red;
          ctx.font = `600 ${Math.round(fs * 0.9)}px "SF Pro Display","Segoe UI",sans-serif`;
          ctx.fillText('r', cx + r * 0.42, cy - r * 0.44);
        } else {
          ctx.fillStyle = pal.soft;
          ctx.font = `600 ${fs}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          ctx.fillText(T('Layout Notes', '版面與裝置配置'), x + pad, topY);
          // Draw miniature device diagrams (Phone, Tablet, Foldable)
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 1.6;
          const by = y + h * 0.34;
          const bw = innerW;
          // Phone
          ctx.strokeRect(x + pad + bw * 0.05, by + 18, bw * 0.16, h * 0.22);
          // Tablet
          ctx.strokeRect(x + pad + bw * 0.30, by + 6, bw * 0.28, h * 0.26);
          // Foldable with hinge line
          ctx.strokeRect(x + pad + bw * 0.66, by + 8, bw * 0.28, h * 0.25);
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(x + pad + bw * 0.80, by + 8);
          ctx.lineTo(x + pad + bw * 0.80, by + 8 + h * 0.25);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = pal.soft;
          ctx.font = `400 ${Math.round(fs * 0.82)}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          ctx.fillText(T('Phone · Tablet · Foldable', '手機 · 平板 · 摺疊機'), x + pad + bw * 0.05, by + h * 0.36);
        }
      } else {
        // Pages 5-6: PDF annotation preview
        ctx.fillStyle = pal.soft;
        ctx.font = `600 ${fs}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
        ctx.fillText(pageNum === 5 ? T('Imported PDF · Page 1', '匯入的 PDF · 第 1 頁') : T('Margin Notes', '空白頁筆記'), x + pad, topY);

        if (pageNum === 5) {
          // Simulated document lines (abstract typographic bars, not fake screenshot)
          const startY = topY + 22;
          for (let i = 0; i < 8; i++) {
            const lw = innerW * (i === 3 || i === 7 ? 0.62 : 0.92);
            ctx.fillStyle = i === 1 || i === 5 ? pal.hl : pal.rule;
            ctx.fillRect(x + pad, startY + i * 20, lw, i === 1 || i === 5 ? 11 : 7);
          }
          // Handwritten circle & callout arrow
          ctx.strokeStyle = pal.red;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(x + pad + innerW * 0.42, startY + 26, innerW * 0.36, 14, -0.04, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = pal.red;
          ctx.font = `500 ${Math.round(fs * 0.86)}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          ctx.fillText(T('Check figure', '待核對數據'), x + pad + innerW * 0.45, startY + 185);
        } else {
          ctx.fillStyle = pal.ink;
          ctx.font = `400 ${Math.round(fs * 0.92)}px "SF Pro Display","Segoe UI","PingFang TC","Microsoft JhengHei UI",sans-serif`;
          const notes = zh
            ? ['• 支援直接匯入 PDF 並標註', '• 支援匯入三星筆記檔案', '• AI 功能預設維持關閉', '• 匯出後仍保留原始清晰度']
            : ['• Import PDFs and annotate directly', '• Import Samsung Notes files', '• AI features stay off by default', '• Export clean annotated pages'];
          notes.forEach((n, idx) => {
            ctx.fillText(n, x + pad, topY + 34 + idx * 28);
          });
        }
      }

      // Page number at bottom
      ctx.fillStyle = pal.soft;
      ctx.font = `400 ${Math.max(10, Math.round(fs * 0.78))}px "SF Pro Display","Segoe UI",sans-serif`;
      ctx.textAlign = side === 'left' ? 'left' : 'right';
      ctx.fillText(String(pageNum), side === 'left' ? x + pad : x + w - pad, y + h - 12);

      // Subtle gutter shadow near spine
      const gW = Math.max(14, w * 0.08);
      const grad =
        side === 'left'
          ? ctx.createLinearGradient(x + w - gW, 0, x + w, 0)
          : ctx.createLinearGradient(x, 0, x + gW, 0);
      grad.addColorStop(0, side === 'left' ? 'rgba(0,0,0,0)' : pal.spine);
      grad.addColorStop(1, side === 'left' ? pal.spine : 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(side === 'left' ? x + w - gW : x, y, gW, h);

      ctx.restore();
    }

    function drawSpreadFace(s, side, x, y, w, h, pal) {
      if (s === 0) {
        if (side === 'right') drawCover(x, y, w, h, false, pal);
      } else if (s === MAX_STATE) {
        if (side === 'left') drawCover(x, y, w, h, true, pal);
      } else {
        const pageNum = side === 'left' ? s * 2 - 1 : s * 2;
        drawPage(pageNum, x, y, w, h, side, pal);
      }
    }

    function layoutMetrics(cw, ch) {
      const compact = cw < 460;
      const padX = compact ? 18 : 34;
      const padY = compact ? 22 : 26;
      const availW = cw - padX * 2;
      const availH = ch - padY * 2 - 12;
      let pageW, pageH;
      if (compact) {
        pageW = Math.min(availW, availH * 0.74);
        pageH = Math.min(availH, pageW / 0.74);
        return {
          compact: true,
          pageW,
          pageH,
          leftX: (cw - pageW) / 2,
          rightX: (cw - pageW) / 2,
          topY: (ch - pageH) / 2 - 4,
          spineX: (cw - pageW) / 2,
        };
      }
      pageW = Math.min(availW / 2, availH * 0.78);
      pageH = Math.min(availH, pageW / 0.78);
      const spineX = cw / 2;
      return {
        compact: false,
        pageW,
        pageH,
        leftX: spineX - pageW,
        rightX: spineX,
        topY: (ch - pageH) / 2 - 4,
        spineX,
      };
    }

    function draw() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(240, rect.width);
      const ch = Math.max(220, rect.height);
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pal = palette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, cw, ch);

      const m = layoutMetrics(cw, ch);

      if (m.compact) {
        // Single-page / cover presentation on narrow phones
        const active = anim ? (anim.p < 0.5 ? anim.from : anim.to) : state;
        // Paper stack shadow
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.roundRect(m.leftX + 5, m.topY + 8, m.pageW, m.pageH, 8);
        ctx.fill();

        if (active === 0) {
          drawCover(m.leftX, m.topY, m.pageW, m.pageH, false, pal);
        } else if (active === MAX_STATE) {
          drawCover(m.leftX, m.topY, m.pageW, m.pageH, true, pal);
        } else {
          drawPage(active * 2 - 1, m.leftX, m.topY, m.pageW, m.pageH, 'right', pal);
        }

        // Flip wipe highlight when animating on compact screen
        if (anim) {
          const foldX = anim.dir > 0 ? m.leftX + m.pageW * (1 - anim.p) : m.leftX + m.pageW * anim.p;
          const grad = ctx.createLinearGradient(foldX - 24, 0, foldX + 24, 0);
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(0.5, 'rgba(0,0,0,0.22)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(m.leftX, m.topY, m.pageW, m.pageH);
        }
        return;
      }

      // Desktop & Tablet: full hardcover two-page book
      const drawState = anim ? anim.from : state;
      const nextState = anim ? anim.to : state;
      const p = anim ? anim.p : 0;
      const dir = anim ? anim.dir : 0;

      // Book base shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      if (!anim && state === 0) {
        ctx.beginPath();
        ctx.roundRect(m.rightX + 4, m.topY + 10, m.pageW + 4, m.pageH + 4, 10);
        ctx.fill();
      } else if (!anim && state === MAX_STATE) {
        ctx.beginPath();
        ctx.roundRect(m.leftX - 4, m.topY + 10, m.pageW + 4, m.pageH + 4, 10);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(m.leftX - 5, m.topY + 10, m.pageW * 2 + 10, m.pageH + 4, 10);
        ctx.fill();
        // Hardcover rim peeking behind pages
        ctx.fillStyle = pal.coverBorder;
        ctx.beginPath();
        ctx.roundRect(m.leftX - 6, m.topY - 4, m.pageW * 2 + 12, m.pageH + 8, 8);
        ctx.fill();
      }
      ctx.restore();

      if (!anim) {
        if (state > 0) drawSpreadFace(state, 'left', m.leftX, m.topY, m.pageW, m.pageH, pal);
        if (state < MAX_STATE) drawSpreadFace(state, 'right', m.rightX, m.topY, m.pageW, m.pageH, pal);
      } else if (dir > 0) {
        // Turning forward: right page lifts from right to left
        // Underlying left = drawState left; underlying right = nextState right
        if (drawState > 0) drawSpreadFace(drawState, 'left', m.leftX, m.topY, m.pageW, m.pageH, pal);
        if (nextState < MAX_STATE) drawSpreadFace(nextState, 'right', m.rightX, m.topY, m.pageW, m.pageH, pal);

        // Turning leaf projected via cosine scale
        const angle = p * Math.PI;
        const cos = Math.cos(angle);
        ctx.save();
        ctx.translate(m.spineX, m.topY);
        if (p < 0.5) {
          // Front of turning sheet (drawState right) shrinking toward spine
          ctx.scale(Math.max(0.002, cos), 1);
          drawSpreadFace(drawState, 'right', 0, 0, m.pageW, m.pageH, pal);
          ctx.fillStyle = `rgba(0,0,0,${(1 - cos) * 0.22})`;
          ctx.fillRect(0, 0, m.pageW, m.pageH);
        } else {
          // Back of turning sheet (nextState left) unfolding onto left side
          const wScale = Math.max(0.002, -cos);
          ctx.scale(wScale, 1);
          drawSpreadFace(nextState, 'left', -m.pageW, 0, m.pageW, m.pageH, pal);
          ctx.fillStyle = `rgba(0,0,0,${(1 - wScale) * 0.18})`;
          ctx.fillRect(-m.pageW, 0, m.pageW, m.pageH);
        }
        ctx.restore();

        // Dynamic cast shadow across the open book
        const shadowX = m.spineX + cos * m.pageW;
        const sg = ctx.createLinearGradient(shadowX - 28, 0, shadowX + 28, 0);
        sg.addColorStop(0, 'rgba(0,0,0,0)');
        sg.addColorStop(0.5, `rgba(0,0,0,${Math.sin(angle) * 0.24})`);
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(m.leftX, m.topY, m.pageW * 2, m.pageH);
      } else {
        // Turning backward: left page lifts from left to right
        if (nextState > 0) drawSpreadFace(nextState, 'left', m.leftX, m.topY, m.pageW, m.pageH, pal);
        if (drawState < MAX_STATE) drawSpreadFace(drawState, 'right', m.rightX, m.topY, m.pageW, m.pageH, pal);

        const angle = p * Math.PI;
        const cos = Math.cos(angle);
        ctx.save();
        ctx.translate(m.spineX, m.topY);
        if (p < 0.5) {
          ctx.scale(Math.max(0.002, cos), 1);
          drawSpreadFace(drawState, 'left', -m.pageW, 0, m.pageW, m.pageH, pal);
          ctx.fillStyle = `rgba(0,0,0,${(1 - cos) * 0.22})`;
          ctx.fillRect(-m.pageW, 0, m.pageW, m.pageH);
        } else {
          const wScale = Math.max(0.002, -cos);
          ctx.scale(wScale, 1);
          drawSpreadFace(nextState, 'right', 0, 0, m.pageW, m.pageH, pal);
          ctx.fillStyle = `rgba(0,0,0,${(1 - wScale) * 0.18})`;
          ctx.fillRect(0, 0, m.pageW, m.pageH);
        }
        ctx.restore();

        const shadowX = m.spineX - cos * m.pageW;
        const sg = ctx.createLinearGradient(shadowX - 28, 0, shadowX + 28, 0);
        sg.addColorStop(0, 'rgba(0,0,0,0)');
        sg.addColorStop(0.5, `rgba(0,0,0,${Math.sin(angle) * 0.24})`);
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(m.leftX, m.topY, m.pageW * 2, m.pageH);
      }
    }

    function updateControls() {
      btnPrev.disabled = state <= 0;
      btnNext.disabled = state >= MAX_STATE;
      if (state === 0) {
        statusEl.textContent = T('Front cover', '封面（已闔上）');
        btnCover.textContent = T('Open book', '翻開書本');
      } else if (state === MAX_STATE) {
        statusEl.textContent = T('Back cover', '封底（已闔上）');
        btnCover.textContent = T('Open book', '翻開書本');
      } else {
        const p1 = state * 2 - 1;
        const p2 = state * 2;
        statusEl.textContent = T(`Pages ${p1}–${p2} / 6`, `第 ${p1}–${p2} 頁 / 共 6 頁`);
        btnCover.textContent = T('Close cover', '闔上封面');
      }
    }

    function animateTo(target) {
      target = Math.max(0, Math.min(MAX_STATE, target));
      if (target === state) return;
      if (reducedMotion()) {
        state = target;
        anim = null;
        updateControls();
        draw();
        return;
      }
      const dir = target > state ? 1 : -1;
      const startP = anim && anim.to === target ? anim.p : 0;
      anim = { from: state, to: target, dir, p: startP, dragging: false };
      const t0 = performance.now();
      const dur = Math.max(180, (1 - startP) * 420);
      cancelAnimationFrame(rafId);
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const ease = 1 - Math.pow(1 - t, 3);
        anim.p = startP + (1 - startP) * ease;
        draw();
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          state = target;
          anim = null;
          updateControls();
          draw();
        }
      };
      rafId = requestAnimationFrame(step);
    }

    function snapBack() {
      if (!anim) return;
      if (reducedMotion()) {
        anim = null;
        draw();
        return;
      }
      const startP = anim.p;
      const t0 = performance.now();
      const dur = Math.max(120, startP * 260);
      cancelAnimationFrame(rafId);
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        anim.p = startP * (1 - t);
        draw();
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          anim = null;
          draw();
        }
      };
      rafId = requestAnimationFrame(step);
    }

    // Pointer drag & click interaction
    let dragStart = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / rect.width;
      const dir = rx >= 0.5 ? 1 : -1;
      if ((dir > 0 && state >= MAX_STATE) || (dir < 0 && state <= 0)) return;
      canvas.setPointerCapture(e.pointerId);
      cancelAnimationFrame(rafId);
      dragStart = { x: e.clientX, dir, moved: false, width: rect.width };
      anim = { from: state, to: state + dir, dir, p: 0.02, dragging: true };
      draw();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!dragStart || !anim || !anim.dragging) return;
      const dx = e.clientX - dragStart.x;
      if (Math.abs(dx) > 6) dragStart.moved = true;
      const span = Math.max(140, dragStart.width * 0.45);
      const raw = dragStart.dir > 0 ? -dx / span : dx / span;
      anim.p = Math.max(0.02, Math.min(0.98, raw));
      draw();
    });

    const endDrag = () => {
      if (!dragStart || !anim) return;
      const { moved, dir } = dragStart;
      const progress = anim.p;
      dragStart = null;
      anim.dragging = false;
      if (!moved || progress > 0.28) {
        animateTo(state + dir);
      } else {
        snapBack();
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // Button & keyboard controls
    btnPrev.addEventListener('click', () => animateTo(state - 1));
    btnNext.addEventListener('click', () => animateTo(state + 1));
    btnCover.addEventListener('click', () => animateTo(state === 0 || state === MAX_STATE ? 1 : 0));

    canvas.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        animateTo(state + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        animateTo(state - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        animateTo(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        animateTo(MAX_STATE);
      }
    });

    new ResizeObserver(draw).observe(canvas);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
    updateControls();
    draw();
  }

})();
