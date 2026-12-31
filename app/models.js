const Models = ({ T, h, icon, sure, say, call }) => {
  const t = (zh, en) => {
    if (typeof T === 'function') {
      const r = T(zh, en);
      if (typeof r === 'string') return r;
    }
    return T === 'en' ? en : zh;
  };

  const fmtBytes = (n) => {
    const v = Number(n) || 0;
    if (v >= 1073741824) return `${(v / 1073741824).toFixed(2)} GB`;
    if (v >= 1048576) return `${Math.round(v / 1048576)} MB`;
    if (v >= 1024) return `${Math.round(v / 1024)} KB`;
    return `${v} B`;
  };

  const ensureStyle = () => {
    if (document.getElementById('ab-models-css')) return;
    const css = `
      .abm-wrap{color:var(--ink);display:flex;flex-direction:column;gap:12px;font-size:14px;line-height:1.5}
      .abm-pc{color:var(--dim);font-size:12.5px;padding:8px 12px;background:var(--barbg);border:1px solid var(--line);border-radius:10px}
      .abm-card{background:var(--float);border:1px solid var(--line);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}
      .abm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .abm-title{font-weight:600;color:var(--ink);display:flex;align-items:center;gap:6px}
      .abm-sub{color:var(--dim);font-size:12.5px}
      .abm-badge{font-size:11.5px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);color:var(--dim);background:var(--barbg)}
      .abm-badge-on{border-color:var(--accent);color:var(--accent)}
      .abm-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .abm-bar{height:6px;width:100%;border-radius:999px;background:var(--barbg);overflow:hidden;border:1px solid var(--line)}
      .abm-fill{height:100%;width:0%;background:var(--accent);transition:width .18s linear}
      .abm-list{display:flex;flex-direction:column;gap:8px}
      .abm-other{border:1px solid var(--line);border-radius:12px;padding:10px 14px;background:var(--float)}
      .abm-other summary{cursor:pointer;color:var(--dim);font-size:13px;list-style:none;display:flex;align-items:center;justify-content:space-between}
      .abm-other summary::-webkit-details-marker{display:none}
      .abm-other-body{margin-top:10px;display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--line);padding-top:10px}
      .abm-modal-bg{position:fixed;inset:0;z-index:900;background:color-mix(in srgb,var(--bg) 74%,transparent);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:18px}
      .abm-modal{width:min(540px,100%);max-height:88vh;overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px}
      .abm-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .abm-h{font-size:16px;font-weight:600;color:var(--ink)}
      .abm-btn{background:var(--float);color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:6px 12px;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
      .abm-btn:disabled{opacity:.45;cursor:default}
      .abm-btn-p{background:var(--accent);color:var(--bg);border-color:var(--accent)}
    `;
    document.head.appendChild(h('style', { id: 'ab-models-css' }, css));
  };

  const mkBtn = (label, onClick, { primary = false, disabled = false } = {}) => {
    const el = h('button', { type: 'button', class: 'abm-btn', onclick: onClick }, label);
    if (primary) {
      el.classList.add('abm-btn-p');
      el.style.background = 'var(--accent)';
      el.style.color = 'var(--bg)';
      el.style.borderColor = 'var(--accent)';
    }
    if (disabled) el.disabled = true;
    return el;
  };

  const ic = (name) => (typeof icon === 'function' ? icon(name) : null);

  const pcLine = (pc) => {
    if (!pc) return t('正在偵測本機規格…', 'Checking this PC…');
    const parts = [];
    if (pc.vram > 0 && pc.gpu) {
      parts.push(`${pc.gpu} (${fmtBytes(pc.vram)})`);
    } else if (pc.gpu) {
      parts.push(pc.gpu);
    } else {
      parts.push(t('僅使用處理器', 'CPU only'));
    }
    if (pc.ram > 0) parts.push(`${t('記憶體', 'RAM')} ${fmtBytes(pc.ram)}`);
    if (pc.battery) parts.push(t('電池供電', 'On battery'));
    return parts.join(' · ');
  };

  const speedText = (fits) => {
    if (fits === 'good') return t('本機顯示卡可流暢執行', 'Runs smoothly on this PC');
    if (fits === 'slow') return t('可執行，處理速度較慢', 'Usable, slower on this PC');
    return t('記憶體可能不足', 'May exceed available memory');
  };

  const whyText = (m, engine) => {
    const base = t('可辨識投影片與圖片以整理筆記', 'Reads slides and images to draft notes');
    const pace = speedText(m.fits);
    const eng = engine && !engine.ready ? t('（含執行引擎）', ' (includes engine)') : '';
    return `${base}；${pace}${eng}`;
  };

  let activeDownload = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());

  const runDownload = async (id, onProgress) => {
    if (activeDownload) return { good: false, v: 'busy' };
    activeDownload = { id, got: 0, all: 0, speed: 0, lastAt: Date.now(), lastGot: 0 };
    emit();
    const told = (a, b) => {
      const got = typeof a === 'object' && a ? Number(a.got || 0) : Number(a || 0);
      const all = typeof a === 'object' && a ? Number(a.all || 0) : Number(b || 0);
      const now = Date.now();
      const dt = (now - activeDownload.lastAt) / 1000;
      if (dt >= 0.35) {
        const inst = Math.max(0, (got - activeDownload.lastGot) / dt);
        activeDownload.speed = activeDownload.speed ? activeDownload.speed * 0.65 + inst * 0.35 : inst;
        activeDownload.lastAt = now;
        activeDownload.lastGot = got;
      }
      activeDownload.got = got;
      activeDownload.all = all;
      if (typeof onProgress === 'function') onProgress(got, all, activeDownload.speed);
      emit();
    };
    try {
      const res = await call('get', id, told);
      return res || { good: false };
    } finally {
      activeDownload = null;
      emit();
    }
  };

  const stopDownload = async () => {
    await call('stop');
  };

  const suggest = async () => {
    const res = await call('list');
    if (!res || !res.good || !res.v) return null;
    const data = res.v;
    if (data.usable) return null;
    const best = (data.suggested || []).find((m) => m.best && !m.installed && m.fits !== 'no');
    if (!best) return null;
    const extra = data.engine && !data.engine.ready ? Number(data.engine.bytes || 0) : 0;
    return {
      id: best.id,
      name: best.name,
      bytes: Number(best.bytes || 0) + extra,
      why: whyText(best, data.engine),
    };
  };

  const section = (opts = {}) => {
    ensureStyle();
    const root = h('div', { class: 'abm-wrap' });
    let state = null;
    let loading = true;

    const refresh = async () => {
      loading = true;
      render();
      const res = await call('list');
      loading = false;
      state = res && res.good ? res.v : null;
      render();
      if (state && state.usable && state.engine && state.engine.ready && typeof opts.onReady === 'function') {
        opts.onReady();
      }
    };

    const doInstall = async (id) => {
      const res = await runDownload(id);
      if (res && res.good) {
        if (typeof say === 'function') say(t('模型已安裝', 'The model is installed'));
        await refresh();
      } else if (res && res.v && String(res.v) !== 'stopped') {
        const msg = String(res.v) === 'space'
          ? t('磁碟可用空間不足（需保留至少 2 GB）。', 'Not enough free disk space (2 GB spare required).')
          : String(res.v) === 'sum'
            ? t('檔案驗證失敗，請重試。', 'Checksum verification failed. Please retry.')
            : t('下載未完成，可稍後繼續。', 'Download interrupted. You can resume later.');
        if (typeof say === 'function') say(msg);
        await refresh();
      }
    };

    const doChoose = async (id) => {
      const res = await call('choose', id);
      if (res && res.good) {
        if (typeof say === 'function') say(t('已切換使用模型。', 'Active model updated.'));
        await refresh();
      }
    };

    const doRemove = async (m) => {
      const size = fmtBytes(m.bytes);
      const ask = m.alphazet
        ? t(
            `確定刪除「${m.name}」（釋放 ${size}）？AlphaZet 目前也選用此模型，刪除後 AlphaZet 將無法使用。`,
            `Delete "${m.name}" (${size})? AlphaZet also uses this model and will lose access to it.`
          )
        : t(`確定刪除「${m.name}」（釋放 ${size}）？`, `Delete "${m.name}" (${size})?`);
      const ok = typeof sure === 'function' ? await sure(ask) : window.confirm(ask);
      if (!ok) return;
      const res = await call('remove', m.id);
      if (res && res.good) {
        if (typeof say === 'function') say(t(`已刪除「${m.name}」。`, `Deleted "${m.name}".`));
        await refresh();
      } else {
        const reason = res && String(res.v) === 'running'
          ? t('模型正在執行中，無法刪除。', 'Cannot delete while the model is running.')
          : t('無法刪除此模型。', 'Unable to delete this model.');
        if (typeof say === 'function') say(reason);
      }
    };

    let progFill = null;
    let progSub = null;
    let wasDown = false;
    let seen = false;

    const updateProgress = () => {
      if (!activeDownload || !progFill || !progSub) return;
      const { got, all, speed } = activeDownload;
      const pct = all > 0 ? Math.min(100, Math.round((got / all) * 100)) : 0;
      const speedStr = speed > 0 ? ` · ${fmtBytes(speed)}/s` : '';
      progFill.style.width = `${pct}%`;
      progSub.textContent = all > 0
        ? `${fmtBytes(got)} / ${fmtBytes(all)} (${pct}%)${speedStr}`
        : `${fmtBytes(got)}${speedStr}`;
    };

    const renderProgress = () => {
      if (!activeDownload) return null;
      progFill = h('div', { class: 'abm-fill' });
      progSub = h('div', { class: 'abm-sub' });
      updateProgress();
      return h(
        'div',
        { class: 'abm-card' },
        h(
          'div',
          { class: 'abm-row' },
          h('div', { class: 'abm-title' }, t('正在下載…', 'Downloading…')),
          mkBtn(t('停止', 'Stop'), stopDownload)
        ),
        h('div', { class: 'abm-bar' }, progFill),
        progSub
      );
    };

    const render = () => {
      if (root.isConnected) seen = true;
      const otherOpen = Boolean(root.querySelector('.abm-other')?.open);
      progFill = null;
      progSub = null;
      wasDown = Boolean(activeDownload);
      root.innerHTML = '';
      if (loading && !state) {
        root.appendChild(h('div', { class: 'abm-pc' }, t('讀取中', 'Loading')));
        return;
      }
      if (!state) {
        root.appendChild(h('div', { class: 'abm-pc' }, t('無法讀取本機模型資訊。', 'Unable to read local models.')));
        return;
      }

      root.appendChild(h('div', { class: 'abm-pc' }, pcLine(state.pc)));

      const prog = renderProgress();
      if (prog) root.appendChild(prog);

      const suggested = state.suggested || [];
      const best = suggested.find((m) => m.best);
      const others = suggested.filter((m) => !m.installed && (state.usable || !m.best));

      if (state.usable) {
        root.appendChild(
          h(
            'div',
            { class: 'abm-card' },
            h('div', { class: 'abm-title' }, ic('check'), t('已有可用模型', 'Already installed')),
            h(
              'div',
              { class: 'abm-sub' },
              t('已偵測到可辨識圖片的本機模型，無需重複下載。', 'A local vision model is already available; no download needed.')
            )
          )
        );
      } else if (best) {
        const extra = state.engine && !state.engine.ready ? Number(state.engine.bytes || 0) : 0;
        root.appendChild(
          h(
            'div',
            { class: 'abm-card' },
            h(
              'div',
              { class: 'abm-row' },
              h('div', { class: 'abm-title' }, ic('spark'), best.name),
              h('span', { class: 'abm-badge abm-badge-on' }, fmtBytes(Number(best.bytes || 0) + extra))
            ),
            h('div', { class: 'abm-sub' }, whyText(best, state.engine)),
            h(
              'div',
              { class: 'abm-actions' },
              mkBtn(t('安裝建議模型', 'Install suggested model'), () => doInstall(best.id), {
                primary: true,
                disabled: Boolean(activeDownload),
              })
            )
          )
        );
      }

      const installed = state.installed || [];
      if (installed.length > 0) {
        const list = h('div', { class: 'abm-list' });
        for (const m of installed) {
          const tags = [
            h('span', { class: 'abm-badge' }, fmtBytes(m.bytes)),
            h('span', { class: 'abm-badge' }, m.sees ? t('可看圖', 'Vision') : t('僅文字', 'Text only')),
            h('span', { class: 'abm-badge' }, m.by === 'alphabook' ? 'AlphaBook' : 'AlphaZet'),
          ];
          if (m.alphazet) {
            tags.push(h('span', { class: 'abm-badge' }, t('AlphaZet 使用中', 'Used by AlphaZet')));
          }
          if (m.chosen) {
            tags.push(h('span', { class: 'abm-badge abm-badge-on' }, t('目前使用', 'Active')));
          }
          list.appendChild(
            h(
              'div',
              { class: 'abm-card' },
              h(
                'div',
                { class: 'abm-row' },
                h('div', { class: 'abm-title' }, m.name),
                h(
                  'div',
                  { class: 'abm-actions' },
                  !m.chosen ? mkBtn(t('選用', 'Use'), () => doChoose(m.id), { disabled: Boolean(activeDownload) }) : null,
                  mkBtn(t('刪除', 'Delete'), () => doRemove(m), { disabled: Boolean(activeDownload) })
                )
              ),
              h('div', { class: 'abm-actions' }, ...tags)
            )
          );
        }
        root.appendChild(list);
      }

      const otherBody = h('div', { class: 'abm-other-body' });
      for (const m of others) {
        otherBody.appendChild(
          h(
            'div',
            { class: 'abm-row' },
            h(
              'div',
              {},
              h('div', { class: 'abm-title' }, m.name, ' ', h('span', { class: 'abm-badge' }, fmtBytes(m.bytes))),
              h('div', { class: 'abm-sub' }, speedText(m.fits))
            ),
            mkBtn(t('安裝', 'Install'), () => doInstall(m.id), { disabled: Boolean(activeDownload) })
          )
        );
      }
      if (!otherBody.childNodes.length) return;
      const det = h(
        'details',
        { class: 'abm-other' },
        h('summary', {}, t('其他', 'Other'), ic('down')),
        otherBody
      );
      if (otherOpen) det.open = true;
      root.appendChild(det);
    };

    const onUpdate = () => {
      if (!root.isConnected) {
        if (seen || !loading) listeners.delete(onUpdate);
        return;
      }
      seen = true;
      if (Boolean(activeDownload) === wasDown && activeDownload && progFill && progSub) {
        updateProgress();
        return;
      }
      render();
    };
    onUpdate.dead = () => (seen || !loading) && !root.isConnected;
    for (const fn of [...listeners]) if (fn.dead && fn.dead()) listeners.delete(fn);
    listeners.add(onUpdate);
    refresh();
    return root;
  };

  const need = async (forWhat) => {
    ensureStyle();
    const res = await call('list');
    if (res && res.good && res.v && res.v.usable && res.v.engine && res.v.engine.ready) {
      return true;
    }
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey);
        bg.remove();
        resolve(ok);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') finish(false);
      };
      const title = forWhat
        ? t(`「${forWhat}」需要本機模型`, `Local model needed for ${forWhat}`)
        : t('需要本機模型', 'Local model needed');
      const body = section({ onReady: () => finish(true) });
      const bg = h(
        'div',
        {
          class: 'abm-modal-bg',
          onclick: (e) => {
            if (e.target === bg) finish(false);
          },
        },
        h(
          'div',
          { class: 'abm-modal', role: 'dialog', 'aria-modal': 'true' },
          h(
            'div',
            { class: 'abm-head' },
            h('div', { class: 'abm-h' }, title),
            mkBtn(t('關閉', 'Close'), () => finish(false))
          ),
          body
        )
      );
      document.addEventListener('keydown', onKey);
      document.body.appendChild(bg);
    });
  };

  return { section, need, suggest, get: runDownload, stop: stopDownload };
};
