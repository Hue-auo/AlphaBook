const Welcome = ({
  T,
  h,
  icon,
  state,
  language,
  models,
  packs,
  speech,
  ais,
  choose,
  touch = false,
  done,
}) => {
  let langChoice = null;
  let activeBg = null;
  let leave = null;
  let shelfBar = null;

  const t = (zh, en) => {
    if (typeof T === 'function') {
      const probe = T('甲', 'A');
      if (langChoice === 'en' && probe !== 'A') return en;
      if (langChoice === 'zh-TW' && probe !== '甲') return zh;
      const r = T(zh, en);
      if (typeof r === 'string') return r;
    }
    return langChoice === 'en' || T === 'en' ? en : zh;
  };

  const fmtBytes = (n) => {
    const v = Number(n) || 0;
    if (v >= 1073741824) return `${(v / 1073741824).toFixed(2)} GB`;
    if (v >= 1048576) return `${Math.round(v / 1048576)} MB`;
    if (v >= 1024) return `${Math.round(v / 1024)} KB`;
    return `${v} B`;
  };

  const readSaved = () => {
    try {
      const v = state && typeof state.get === 'function' ? state.get('welcome') : null;
      if (!v) return {};
      return typeof v === 'string' ? JSON.parse(v) : v;
    } catch {
      return {};
    }
  };

  const writeSaved = (patch) => {
    const next = { ...readSaved(), ...patch };
    if (state && typeof state.set === 'function') state.set('welcome', next);
    return next;
  };

  const ensureStyle = () => {
    if (document.getElementById('abw-css')) return;
    const css = `
      .abw-bg{position:fixed;inset:0;z-index:950;background:color-mix(in srgb,var(--bg) 76%,transparent);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:20px}
      .abw-card{width:min(520px,100%);max-height:90vh;overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:18px;padding:24px;color:var(--ink);display:flex;flex-direction:column;gap:16px}
      .abw-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .abw-dots{display:flex;gap:6px}
      .abw-dot{width:8px;height:8px;border-radius:999px;background:var(--line)}
      .abw-dot-on{background:var(--accent);width:20px}
      .abw-h{font-size:19px;font-weight:600;color:var(--ink);margin:0}
      .abw-p{font-size:13.5px;color:var(--dim);margin:0;line-height:1.5}
      .abw-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;background:var(--barbg);padding:3px;gap:4px;align-self:flex-start}
      .abw-seg button{border:none;background:transparent;color:var(--dim);padding:6px 12px;border-radius:8px;font-size:13px;cursor:pointer}
      .abw-seg button.on{background:var(--float);color:var(--ink);font-weight:600}
      .abw-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .abw-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
      .abw-tint{width:22px;height:22px;border-radius:50%;background:#4a6480}.abw-tint.warm{background:#d97a3a}
      .abw-opt{background:var(--float);border:1px solid var(--line);border-radius:12px;padding:14px 12px;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;font-size:14px}
      .abw-opt:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
      .abw-opt.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--float))}
      .abw-opt-sub{font-size:12px;color:var(--dim)}
      .abw-list{display:flex;flex-direction:column;gap:8px}
      .abw-item{background:var(--float);border:1px solid var(--line);border-radius:11px;padding:10px 12px;display:flex;align-items:flex-start;gap:10px;cursor:pointer}
      .abw-item input{margin-top:3px;accent-color:var(--accent)}
      .abw-item-body{flex:1;display:flex;flex-direction:column;gap:2px}
      .abw-item-row{display:flex;justify-content:space-between;gap:8px;font-size:13.5px;color:var(--ink)}
      .abw-note{font-size:12.5px;color:var(--dim);padding:8px 12px;border-radius:10px;background:var(--barbg);border:1px solid var(--line)}
      .abw-warn{border-color:var(--accent);color:var(--ink)}
      .abw-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:4px}
      .abw-foot-r{display:flex;align-items:center;gap:8px}
      .abw-btn{background:var(--float);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 14px;font-size:13.5px;cursor:pointer}
      .abw-btn-p{background:var(--accent);color:var(--bg);border-color:var(--accent)}
      .abw-ghost{background:transparent;border:none;color:var(--dim);font-size:13px;cursor:pointer;padding:6px 8px}
      .abw-shelf{position:fixed;right:18px;bottom:18px;z-index:850;width:min(320px,calc(100vw - 36px));background:var(--float);border:1px solid var(--line);border-radius:12px;padding:12px 14px;color:var(--ink);display:flex;flex-direction:column;gap:8px}
      .abw-bar{height:5px;border-radius:999px;background:var(--barbg);overflow:hidden;border:1px solid var(--line)}
      .abw-fill{height:100%;width:0%;background:var(--accent);transition:width .18s linear}
      @media (max-width:520px){.abw-grid{grid-template-columns:1fr}}
    `;
    document.head.appendChild(h('style', { id: 'abw-css' }, css));
  };

  const mkBtn = (label, onClick, { primary = false } = {}) => {
    const el = h('button', { type: 'button', class: 'abw-btn', onclick: onClick }, label);
    if (primary) {
      el.classList.add('abw-btn-p');
      el.style.background = 'var(--accent)';
      el.style.color = 'var(--bg)';
      el.style.borderColor = 'var(--accent)';
    }
    return el;
  };

  const ic = (name) => (typeof icon === 'function' ? icon(name) : null);

  const showShelfProgress = (tasks) => {
    if (!tasks.length) return;
    ensureStyle();
    if (shelfBar) shelfBar.remove();

    const titleEl = h('div', { class: 'abw-item-row' });
    const subEl = h('div', { class: 'abw-opt-sub' });
    const fillEl = h('div', { class: 'abw-fill' });
    const closeEl = h(
      'button',
      {
        type: 'button',
        class: 'abw-ghost',
        onclick: () => {
          if (shelfBar) shelfBar.remove();
          shelfBar = null;
        },
      },
      t('關閉', 'Dismiss')
    );
    closeEl.style.display = 'none';

    shelfBar = h(
      'div',
      { class: 'abw-shelf', role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'abw-top' }, titleEl, closeEl),
      h('div', { class: 'abw-bar' }, fillEl),
      subEl
    );
    document.body.appendChild(shelfBar);

    (async () => {
      let failed = 0;
      for (let i = 0; i < tasks.length; i++) {
        const task = tasks[i];
        titleEl.textContent = `${t('正在安裝', 'Installing')} (${i + 1}/${tasks.length}) · ${task.label}`;
        subEl.textContent = task.bytes ? fmtBytes(task.bytes) : '';
        fillEl.style.width = `${Math.round((i / tasks.length) * 100)}%`;
        try {
          const ok = await task.run((got, all) => {
            const frac = all > 0 ? Math.min(1, got / all) : 0;
            const overall = Math.round(((i + frac) / tasks.length) * 100);
            fillEl.style.width = `${overall}%`;
            if (all > 0) subEl.textContent = `${fmtBytes(got)} / ${fmtBytes(all)}`;
          });
          if (ok === false) failed++;
        } catch {
          failed++;
        }
      }
      fillEl.style.width = '100%';
      titleEl.textContent = failed === 0
        ? t('已全部安裝就緒', 'Everything is ready')
        : t('部分項目未完成，可在設定重試', 'Some downloads failed; retry in Settings');
      subEl.textContent = failed === 0
        ? t('現在即可使用所有已選功能。', 'Your selected features are ready to use.')
        : '';
      closeEl.style.display = '';
    })();
  };

  const needed = () => {
    const s = readSaved();
    return !s.done && !s.dismissed;
  };

  const start = async () => {
    if (activeBg) return;
    ensureStyle();

    const saved = readSaved();
    const prefs = {
      lang: saved.lang || (typeof language === 'function' ? language() : null) || 'zh-TW',
      theme: saved.theme || '',
      uses: new Set(Array.isArray(saved.uses) ? saved.uses : []),
      aiId: saved.aiId || null,
    };
    langChoice = prefs.lang;

    let step = 0;
    let lastStep = -1;
    const totalSteps = 4;
    let planLoaded = false;
    let suggestion = null;
    let speechReady = true;
    let packList = [];
    let aiList = [];
    let selectedItems = new Set();
    let bgStarted = false;

    const loadInstallOptions = async () => {
      if (planLoaded) return;
      planLoaded = true;
      const [sug, sp, pk, azAis] = await Promise.all([
        !touch && models && typeof models.suggest === 'function' ? models.suggest().catch(() => null) : null,
        !touch && speech && typeof speech.ready === 'function' ? Promise.resolve(speech.ready()).catch(() => true) : true,
        packs && typeof packs.list === 'function' ? Promise.resolve(packs.list()).catch(() => []) : [],
        !touch && typeof ais === 'function' ? Promise.resolve(ais()).catch(() => []) : [],
      ]);
      suggestion = sug;
      speechReady = Boolean(sp);
      packList = Array.isArray(pk) ? pk : [];
      aiList = Array.isArray(azAis) ? azAis : [];

      selectedItems = new Set();
      if (!touch) {
        if (suggestion && !prefs.aiId) selectedItems.add('model');
        if (!speechReady && (prefs.uses.has('lectures') || prefs.uses.has('meetings'))) {
          selectedItems.add('speech');
        }
      }
      for (const p of packList) {
        if (p.installed) continue;
        const kind = String(p.kind || p.id || '').toLowerCase();
        const matchHand = kind.includes('hand') || kind.includes('ocr');
        const matchEng = kind.includes('eng') || kind.includes('math') || kind.includes('sci');
        const matchDoc = kind.includes('doc') || kind.includes('paper');
        const matchLec = kind.includes('lec') || kind.includes('course');
        if (
          (matchHand && prefs.uses.has('handwriting')) ||
          (matchEng && prefs.uses.has('engineering')) ||
          (matchDoc && prefs.uses.has('docs')) ||
          (matchLec && prefs.uses.has('lectures'))
        ) {
          selectedItems.add(`pack:${p.id}`);
        }
      }
    };

    const close = (result, markDone = false) => {
      document.removeEventListener('keydown', onKey);
      if (activeBg) activeBg.remove();
      activeBg = null;
      writeSaved({
        lang: prefs.lang,
        theme: prefs.theme,
        uses: [...prefs.uses],
        aiId: prefs.aiId,
        done: markDone || Boolean(readSaved().done),
        dismissed: true,
      });
      if (typeof done === 'function') done(result);
    };

    leave = () => close('skip', false);

    const applyLang = (code) => {
      prefs.lang = code;
      langChoice = code;
      if (typeof language === 'function') language(code);
      writeSaved({ lang: code });
      render();
    };

    const applyTheme = (theme) => {
      prefs.theme = theme;
      writeSaved({ theme });
      if (typeof choose === 'function') choose({ theme });
      render();
    };

    let loadingOptions = false;

    const launchSelectedDownloads = () => {
      if (bgStarted) return;
      const tasks = [];
      if (!touch && selectedItems.has('model') && suggestion) {
        tasks.push({
          label: suggestion.name,
          bytes: suggestion.bytes,
          run: async (progress) => {
            if (models && typeof models.get === 'function') {
              const r = await models.get(suggestion.id, progress);
              return Boolean(r && r.good);
            }
            if (typeof choose === 'function') {
              await choose({ downloadModel: suggestion.id, told: progress });
              return true;
            }
            return false;
          },
        });
      }
      if (!touch && selectedItems.has('speech') && speech && typeof speech.get === 'function') {
        tasks.push({
          label: t('語音轉文字', 'Speech to text'),
          bytes: 190085487,
          run: async (progress) => {
            const r = await speech.get(progress);
            return r !== false;
          },
        });
      }
      for (const p of packList) {
        if (selectedItems.has(`pack:${p.id}`) && packs && typeof packs.load === 'function') {
          tasks.push({
            label: p.name || p.id,
            bytes: Number(p.bytes || 0),
            run: async (progress) => {
              const r = await packs.load(p.id, progress);
              return r !== false;
            },
          });
        }
      }
      if (tasks.length > 0) {
        bgStarted = true;
        showShelfProgress(tasks);
      }
    };

    const nextStep = async () => {
      if (loadingOptions) return;
      if (step === 2) {
        if (prefs.aiId && typeof choose === 'function') choose({ ai: prefs.aiId });
        launchSelectedDownloads();
      }
      if (step + 1 >= totalSteps) {
        close('done', true);
        return;
      }
      step++;
      if (step === 2) {
        loadingOptions = true;
        render(true);
        try {
          await loadInstallOptions();
        } finally {
          loadingOptions = false;
        }
        if (!activeBg || step !== 2) return;
      }
      render();
    };

    const card = h('div', { class: 'abw-card', role: 'dialog', 'aria-modal': 'true' });
    activeBg = h('div', { class: 'abw-bg' }, card);

    const onKey = (e) => {
      if (!activeBg) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close('skip', false);
        return;
      }
      const opts = [...card.querySelectorAll('.abw-opt')];
      if (e.key >= '1' && e.key <= '3' && opts[Number(e.key) - 1]) {
        e.preventDefault();
        opts[Number(e.key) - 1].click();
        opts[Number(e.key) - 1].focus();
        return;
      }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowDown') && opts.length) {
        e.preventDefault();
        const idx = opts.indexOf(document.activeElement);
        opts[(idx + 1) % opts.length].focus();
        return;
      }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowUp') && opts.length) {
        e.preventDefault();
        const idx = opts.indexOf(document.activeElement);
        opts[(idx <= 0 ? opts.length : idx) - 1].focus();
        return;
      }
      if (e.key === 'Enter' && (!document.activeElement || !document.activeElement.closest('button,input,select,textarea,a'))) {
        if (step < totalSteps - 1) {
          e.preventDefault();
          nextStep();
        }
      }
    };

    const dots = () =>
      h(
        'div',
        { class: 'abw-dots' },
        ...Array.from({ length: totalSteps }, (_, i) =>
          h('span', { class: `abw-dot${i === step ? ' abw-dot-on' : ''}` })
        )
      );

    const renderStep1 = () => {
      const themes = [
        ['', t('冰川藍', 'Glacier blue'), 'colour'],
        ['orange', t('暖橘', 'Warm orange'), 'colour'],
      ];
      return [
        h('h2', { class: 'abw-h' }, t('歡迎使用 AlphaBook', 'Welcome to AlphaBook')),
        h('p', { class: 'abw-p' }, t('選擇語言與配色，之後可在設定中變更。', 'Choose the language and the colour. Both can be changed in the settings.')),
        h(
          'div',
          { class: 'abw-seg', role: 'group', 'aria-label': t('語言', 'Language') },
          h(
            'button',
            { type: 'button', class: prefs.lang !== 'en' ? 'on' : '', onclick: () => applyLang('zh-TW') },
            '繁體中文'
          ),
          h(
            'button',
            { type: 'button', class: prefs.lang === 'en' ? 'on' : '', onclick: () => applyLang('en') },
            'English'
          )
        ),
        h(
          'div',
          { class: 'abw-grid' },
          ...themes.map(([id, label, icName]) =>
            h(
              'button',
              {
                type: 'button',
                class: `abw-opt${prefs.theme === id ? ' on' : ''}`,
                'aria-pressed': String(prefs.theme === id),
                onclick: () => applyTheme(id),
              },
              h('span', { class: `abw-tint${id ? ' warm' : ''}` }),
              h('span', {}, label)
            )
          )
        ),
      ];
    };

    const renderUsesStep = () => {
      const items = [
        ['lectures', t('課堂與講座', 'Lectures')],
        ['engineering', t('工程與理工', 'Engineering')],
        ['docs', t('文件與論文', 'Documents & papers')],
        ['handwriting', t('手寫筆記', 'Handwriting')],
        ['meetings', t('會議記錄', 'Meetings')],
      ];
      return [
        h('h2', { class: 'abw-h' }, t('主要用途', 'Main use')),
        h('p', { class: 'abw-p' }, t('可複選，用來建議需要的項目。', 'Several may be chosen; suggestions follow from them.')),
        h(
          'div',
          { class: 'abw-grid' },
          ...items.map(([id, label]) => {
            const on = prefs.uses.has(id);
            return h(
              'button',
              {
                type: 'button',
                class: `abw-opt${on ? ' on' : ''}`,
                'aria-pressed': String(on),
                onclick: () => {
                  if (prefs.uses.has(id)) prefs.uses.delete(id);
                  else prefs.uses.add(id);
                  planLoaded = false;
                  render();
                },
              },
              h('span', {}, label)
            );
          })
        ),
      ];
    };

    const renderInstallStep = (loading) => {
      if (loading) {
        return [
          h('h2', { class: 'abw-h' }, t('建議安裝項目', 'Suggested setup')),
          h('p', { class: 'abw-p' }, t('正在確認', 'Checking')),
        ];
      }
      const rows = [];
      let totalBytes = 0;

      const addRow = (key, title, size, desc) => {
        const checked = selectedItems.has(key);
        if (checked && size > 0) totalBytes += size;
        rows.push(
          h(
            'label',
            { class: 'abw-item' },
            h('input', {
              type: 'checkbox',
              checked,
              onchange: (e) => {
                if (e.target.checked) {
                  selectedItems.add(key);
                  if (key === 'model') prefs.aiId = null;
                } else {
                  selectedItems.delete(key);
                }
                render();
              },
            }),
            h(
              'div',
              { class: 'abw-item-body' },
              h(
                'div',
                { class: 'abw-item-row' },
                h('span', {}, title),
                size > 0 ? h('span', { class: 'abw-opt-sub' }, fmtBytes(size)) : null
              ),
              desc ? h('div', { class: 'abw-opt-sub' }, desc) : null
            )
          )
        );
      };

      if (!touch) {
        if (suggestion) {
          addRow('model', suggestion.name, Number(suggestion.bytes || 0), suggestion.why);
        } else {
          rows.push(
            h('div', { class: 'abw-note' }, t('已有可用的模型，不需要下載。', 'A model is already there; nothing to download.'))
          );
        }
        if (!speechReady) {
          addRow(
            'speech',
            t('語音轉文字（小型模型）', 'Speech to text (compact)'),
            190085487,
            t('本機離線將錄音轉為逐字稿', 'Offline recording transcription on this PC')
          );
        }
      }

      for (const p of packList) {
        if (p.installed) continue;
        addRow(`pack:${p.id}`, p.name || p.id, Number(p.bytes || 0), p.desc || '');
      }

      const nodes = [
        h('h2', { class: 'abw-h' }, touch ? t('選擇擴充套件', 'Choose add-ons') : t('準備本機功能', 'Set up local features')),
        h(
          'p',
          { class: 'abw-p' },
          t('都可以不選，之後可在設定中安裝。', 'All items are optional and can be installed later in Settings.')
        ),
        rows.length
          ? h('div', { class: 'abw-list' }, ...rows)
          : h('div', { class: 'abw-note' }, t('目前無需下載額外項目。', 'Nothing additional needs to be downloaded.')),
      ];

      if (totalBytes > 0) {
        nodes.push(
          h('div', { class: 'abw-note' }, `${t('預計下載合計', 'Total download')}：${fmtBytes(totalBytes)}`)
        );
      }

      if (!touch && aiList.length > 0) {
        const pickedAi = aiList.find((a) => a.id === prefs.aiId);
        nodes.push(
          h(
            'div',
            { class: 'abw-list' },
            h('div', { class: 'abw-opt-sub' }, t('或改用 AlphaZet 已設定的 AI：', 'Or use an AI already configured in AlphaZet:')),
            h(
              'div',
              { class: 'abw-grid' },
              ...aiList.slice(0, 3).map((ai) =>
                h(
                  'button',
                  {
                    type: 'button',
                    class: `abw-opt${prefs.aiId === ai.id ? ' on' : ''}`,
                    'aria-pressed': String(prefs.aiId === ai.id),
                    onclick: () => {
                      if (prefs.aiId === ai.id) {
                        prefs.aiId = null;
                        if (suggestion) selectedItems.add('model');
                      } else {
                        prefs.aiId = ai.id;
                        selectedItems.delete('model');
                      }
                      render();
                    },
                  },
                  h('span', {}, ai.name),
                  h('span', { class: 'abw-opt-sub' }, ai.model || '')
                )
              )
            ),
            pickedAi && pickedAi.away
              ? h(
                  'div',
                  { class: 'abw-note abw-warn' },
                  t('使用此 AI 時，筆記內容會離開本機傳送至外部服務。', 'With this AI, your note content leaves this PC to an external service.')
                )
              : null
          )
        );
      }

      return nodes;
    };

    const renderFinalStep = () => {
      const actions = [
        ['new', t('新增筆記', 'New note'), 'plus'],
        ['import', t('匯入文件', 'Import a document'), 'file'],
        ['guide', t('使用教學', 'Guide'), 'book'],
      ];
      return [
        h('h2', { class: 'abw-h' }, t('開始使用', 'Ready to begin')),
        h(
          'p',
          { class: 'abw-p' },
          bgStarted
            ? t('所選項目正在背景下載，現在即可開始使用。', 'Downloads continue in the background while you get started.')
            : t('選擇一種方式開始第一份筆記。', 'Choose how you would like to start.')
        ),
        h(
          'div',
          { class: 'abw-grid' },
          ...actions.map(([action, label, icName]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'abw-opt',
                onclick: () => {
                  if (typeof choose === 'function') choose({ action });
                  close(action, true);
                },
              },
              ic(icName),
              h('span', {}, label)
            )
          )
        ),
      ];
    };

    const render = (loading = false) => {
      card.innerHTML = '';
      card.appendChild(
        h(
          'div',
          { class: 'abw-top' },
          dots(),
          h('button', { type: 'button', class: 'abw-ghost', onclick: () => close('skip', false) }, t('略過', 'Skip'))
        )
      );

      let content;
      if (step === 0) content = renderStep1();
      else if (step === 1) content = renderUsesStep();
      else if (step === 2) content = renderInstallStep(loading);
      else content = renderFinalStep();
      for (const node of content) {
        if (node) card.appendChild(node);
      }

      const isInstallStep = step === 2;
      const isLast = step === totalSteps - 1;
      const nextLabel = isInstallStep
        ? selectedItems.size > 0
          ? t('背景安裝並繼續', 'Install in background')
          : t('繼續', 'Continue')
        : t('繼續', 'Continue');

      card.appendChild(
        h(
          'div',
          { class: 'abw-foot' },
          step > 0
            ? mkBtn(t('上一步', 'Back'), () => {
                step--;
                render();
              })
            : h('span'),
          h(
            'div',
            { class: 'abw-foot-r' },
            !isLast
              ? mkBtn(nextLabel, nextStep, { primary: true })
              : mkBtn(t('留在書架', 'Stay on shelf'), () => close('shelf', true))
          )
        )
      );

      if (lastStep !== step) card.scrollTop = 0;
      lastStep = step;
      (card.querySelector('.abw-btn-p') || card.querySelector('.abw-opt'))?.focus({ preventScroll: true });
    };

    document.addEventListener('keydown', onKey);
    document.body.appendChild(activeBg);
    render();
  };

  const hide = () => { if (!activeBg) return false; leave?.(); return true; };
  return { start, needed, hide };
};
