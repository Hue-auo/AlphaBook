(() => {
  const s = (inner) =>
    `<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;

  // Tactile vertical pens (tip at top); CSS rotates per rail edge and pops active pen out
  const pens = {
    fountain:
      `<path d="M12 1.6L15.1 8.4L13.7 11.4H10.3L8.9 8.4Z" fill="var(--pen-metal,#C7BEB0)"/>` +
      `<path d="M12 1.6L13.9 5.9H10.1Z" fill="var(--c,currentColor)"/>` +
      `<line x1="12" y1="2.2" x2="12" y2="7.5" stroke="var(--pen-body,#3A342E)" stroke-width="1.1"/>` +
      `<circle cx="12" cy="7.9" r="1" fill="var(--pen-body,#3A342E)"/>` +
      `<rect x="9.3" y="11.2" width="5.4" height="2.2" rx=".7" fill="var(--c,currentColor)"/>` +
      `<path d="M9.1 13.4H14.9L15.4 22.8H8.6Z" fill="var(--pen-body,#3A342E)"/>` +
      `<rect x="10.4" y="14.2" width="1.2" height="7.6" rx=".6" fill="var(--pen-body-hi,rgba(255,255,255,.24))"/>`,
    ball:
      `<circle cx="12" cy="2.5" r="1.2" fill="var(--c,currentColor)"/>` +
      `<path d="M11 3.3H13L14.5 9.8H9.5Z" fill="var(--pen-metal,#C7BEB0)"/>` +
      `<rect x="9.1" y="9.8" width="5.8" height="2.6" rx=".8" fill="var(--c,currentColor)"/>` +
      `<rect x="9.1" y="12.4" width="5.8" height="10.4" rx="1.4" fill="var(--pen-body,#3A342E)"/>` +
      `<rect x="10.4" y="13.4" width="1.2" height="8.4" rx=".6" fill="var(--pen-body-hi,rgba(255,255,255,.24))"/>`,
    pencil:
      `<path d="M12 1.7L13.8 5.9H10.2Z" fill="var(--c,currentColor)"/>` +
      `<path d="M10.2 5.9H13.8L15.6 10.6H8.4Z" fill="var(--pen-wood,#DFBA8E)"/>` +
      `<rect x="8.4" y="10.6" width="7.2" height="12.2" rx=".8" fill="var(--c,currentColor)"/>` +
      `<rect x="8.4" y="10.6" width="2.2" height="12.2" fill="rgba(255,255,255,.22)"/>` +
      `<rect x="13.4" y="10.6" width="2.2" height="12.2" fill="rgba(0,0,0,.18)"/>`,
    brush:
      `<path d="M12 1.4C14.3 4.3 15 7.4 14 10.4H10C9 7.4 9.7 4.3 12 1.4Z" fill="var(--c,currentColor)"/>` +
      `<rect x="9.2" y="10.4" width="5.6" height="3.2" rx=".8" fill="var(--pen-metal,#C7BEB0)"/>` +
      `<path d="M9.3 13.6H14.7C15.5 16.8 15.5 20.1 14.9 22.8H9.1C8.5 20.1 8.5 16.8 9.3 13.6Z" fill="var(--pen-body,#3A342E)"/>` +
      `<rect x="9.3" y="15.2" width="5.4" height="1.5" fill="var(--c,currentColor)"/>`,
    marker:
      `<path d="M9.1 4.4L14.8 1.9L15.3 7.6H8.7Z" fill="var(--c,currentColor)"/>` +
      `<path d="M8.5 7.6H15.5L16.4 11.4H7.6Z" fill="var(--pen-metal,#C7BEB0)"/>` +
      `<rect x="7.4" y="11.4" width="9.2" height="11.4" rx="1.4" fill="var(--pen-body,#3A342E)"/>` +
      `<rect x="7.4" y="13.8" width="9.2" height="4.4" fill="var(--c,currentColor)"/>` +
      `<rect x="9.1" y="12.2" width="1.3" height="9.6" rx=".6" fill="var(--pen-body-hi,rgba(255,255,255,.24))"/>`
  };

  const icons = {
    ...pens,
    partial: s('<path d="M7 19h10"/><path d="M15.5 6.5l2 2a2 2 0 0 1 0 2.8L11 17.8H7.2l-2.7-2.7a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0z"/><path d="M9 10l5 5"/>'),
    whole: s('<path d="M4 20l16-16"/><path d="M15.5 6.5l2 2a2 2 0 0 1 0 2.8L11 17.8H7.2l-2.7-2.7a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0z"/>'),
    addpage: s('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>'),
    star: s('<path d="M12 3.4l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.6 6.8 19.4l1-5.8-4.2-4.1 5.8-.8z"/>'),
    camera: s('<path d="M4 8a2 2 0 0 1 2-2h2.2l1.4-2h4.8l1.4 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.2"/>'),
    quick: s('<circle cx="12" cy="12" r="2.2"/><path d="M12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20M6.4 6.4l1.8 1.8M15.8 15.8l1.8 1.8M17.6 6.4l-1.8 1.8M8.2 15.8l-1.8 1.8"/>'),
    book: s('<path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v18H7.5A2.5 2.5 0 0 0 5 22z"/><path d="M5 19.5A2.5 2.5 0 0 1 7.5 17H19"/><path d="M9 7h6"/>'),
    pen: s('<path d="M16.8 3.8l3.4 3.4L8.4 19 4 20l1-4.4z"/><path d="M14.2 6.4l3.4 3.4"/>'),
    eraser: s('<path d="M15.2 5.2l3.6 3.6a1.8 1.8 0 0 1 0 2.6L11.2 19H7l-2.8-2.8a1.8 1.8 0 0 1 0-2.6l8.4-8.4a1.8 1.8 0 0 1 2.6 0z"/><path d="M9.2 10.6l4.8 4.8"/><path d="M11 19h8.5"/>'),
    lasso: s('<path d="M12 4.5c4.4 0 8 2.4 8 5.5s-3.6 5.5-8 5.5-8-2.4-8-5.5 3.6-5.5 8-5.5z" stroke-dasharray="3 2.5"/><circle cx="9.2" cy="15.8" r="1.8"/><path d="M9.6 17.6c.4 1.6 1.5 2.4 2.9 2.4"/>'),
    text: s('<path d="M5 6V4.5h14V6"/><path d="M12 4.5v15"/><path d="M9 19.5h6"/>'),
    image: s('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.8" cy="9.5" r="1.4"/><path d="M4.2 17.2l4.8-4.6 3.4 3.2 2.6-2.4 4.8 4"/>'),
    hand: s('<path d="M8.5 11.5V6a1.2 1.2 0 1 1 2.4 0v4.5M10.9 10.5V4.8a1.2 1.2 0 1 1 2.4 0v5.7M13.3 10.5V5.8a1.2 1.2 0 1 1 2.4 0v5.4M15.7 11.2V7.6a1.2 1.2 0 1 1 2.4 0v6.2c0 3.7-2.6 6.2-6 6.2-2.7 0-4.7-1.4-5.9-4.1l-1.5-3.2a1.2 1.2 0 0 1 2.1-1.1L8.5 13"/>'),
    mic: s('<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0"/><path d="M12 17.5V21M9 21h6"/>'),
    undo: s('<path d="M8.5 7.5H15a4.5 4.5 0 1 1 0 9H9.5"/><path d="M11 4.5L7.5 7.5 11 10.5"/>'),
    redo: s('<path d="M15.5 7.5H9a4.5 4.5 0 1 0 0 9h5.5"/><path d="M13 4.5l3.5 3-3.5 3"/>'),
    pages: s('<rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/>'),
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    back: s('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    more: '<circle cx="5.5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18.5" cy="12" r="1.5" fill="currentColor"/>',
    mark: s('<path d="M6.5 4.5a1.5 1.5 0 0 1 1.5-1.5h8a1.5 1.5 0 0 1 1.5 1.5v16L12 16.8 6.5 20.5z"/>'),
    bin: s('<path d="M4.5 7h15"/><path d="M9 7V4.8a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V7"/><path d="M6.5 7l.9 12a1.8 1.8 0 0 0 1.8 1.7h5.6a1.8 1.8 0 0 0 1.8-1.7l.9-12"/><path d="M10 11v5.5M14 11v5.5"/>'),
    copy: s('<rect x="9" y="9" width="10.5" height="11" rx="2"/><path d="M15 9V6.5a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2v8.5a2 2 0 0 0 2 2H9"/>'),
    play: '<path d="M7.5 5.5l11 6.5-11 6.5z" fill="currentColor"/>',
    pause: '<rect x="6.5" y="5" width="3.8" height="14" rx="1.2" fill="currentColor"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.2" fill="currentColor"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.2" fill="currentColor"/>',
    save: s('<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4h9.4L20 8.1V18.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 18.5z"/><path d="M8.5 4v4.5h6V4"/><rect x="8.5" y="13" width="7" height="7" rx=".8"/>'),
    search: s('<circle cx="11" cy="11" r="6.2"/><path d="M15.8 15.8L20 20"/>'),
    folder: s('<path d="M3.5 7a2 2 0 0 1 2-2h4.2l1.8 2.2h7a2 2 0 0 1 2 2v8.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
    phone: s('<rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M10.8 17.5h2.4"/>'),
    check: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    ring: s('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.6"/>'),
    bar: s('<rect x="3.5" y="8.5" width="17" height="7" rx="3.5"/><circle cx="8" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="16" cy="12" r="1"/>'),
    spark: s('<path d="M12 3.2l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2-5.2-1.8 5.2-1.8z"/><path d="M18.2 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
    file: s('<path d="M6.5 3.5h7.3L18.5 8v12.5a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 20.5V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M13.5 3.5V8.5h5"/>'),
    tidy: s('<path d="M4.5 7h15M4.5 12h11M4.5 17h15"/>'),
    lock: s('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'),
    fit: s('<path d="M3.5 5v14M20.5 5v14M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3"/>'),
    close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
    up: s('<path d="M6 14.5l6-6 6 6"/>'),
    down: s('<path d="M6 9.5l6 6 6-6"/>'),
    settings: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
    vertical: s('<rect x="6" y="3.5" width="12" height="7" rx="1.5"/><rect x="6" y="13.5" width="12" height="7" rx="1.5"/>'),
    horizontal: s('<rect x="3.5" y="5.5" width="7.5" height="13" rx="1.5"/><rect x="13" y="5.5" width="7.5" height="13" rx="1.5"/>'),
    spread: s('<path d="M3.5 5.5h7a1.5 1.5 0 0 1 1.5 1.5v11.5a1 1 0 0 0-1-1h-7.5z"/><path d="M20.5 5.5h-7a1.5 1.5 0 0 0-1.5 1.5v11.5a1 1 0 0 1 1-1h7.5z"/>'),
    folderPlus: s('<path d="M3.5 7a2 2 0 0 1 2-2h4.2l1.8 2.2h7a2 2 0 0 1 2 2v8.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M12 11v5M9.5 13.5h5"/>'),
    sound: s('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>'),
    soundOff: s('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M16 9l5 6M21 9l-5 6"/>'),
    checkSquare: s('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8.5 12.2l2.3 2.3 4.7-4.8"/>')
  };

  // Curated bookbinding cloth palette (deterministic by note id)
  const empty = (h, T) => {
    const box = h('div', {});
    box.className = 'skin-empty';
    const art = h('div', {});
    art.className = 'skin-empty-art';
    art.innerHTML =
      '<svg viewBox="0 0 140 112" fill="none" aria-hidden="true">' +
      '<rect x="24" y="18" width="84" height="76" rx="8" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M40 18v76" stroke="currentColor" stroke-width="1.4" opacity=".5"/>' +
      '<path d="M52 38h42M52 50h36M52 62h24" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".38"/>' +
      '<path d="M84 74c6-8 14-14 26-26l8 8c-12 12-18 20-26 26l-11 3z" fill="var(--bg,#F4F0E8)" stroke="var(--accent,#B54527)" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<path d="M52 76c9-3 15 2 22-2" stroke="var(--accent,#B54527)" stroke-width="1.6" stroke-linecap="round"/>' +
      '</svg>';
    const text = h('p', {});
    text.textContent = T('翻開一頁空白紙，記下今天的第一筆。', 'Open a fresh page and write your first note.');
    box.appendChild(art);
    box.appendChild(text);
    return box;
  };

  const greet = (h, T) => {
    const now = new Date();
    const isZh = T('zh', 'en') === 'zh';
    const hr = now.getHours();
    const part = hr < 12 ? T('早安', 'Good morning') : hr < 18 ? T('午安', 'Good afternoon') : T('晚安', 'Good evening');
    let day = '';
    try {
      day = new Intl.DateTimeFormat(isZh ? 'zh-Hant' : 'en-US', {
        weekday: 'long', month: 'long', day: 'numeric'
      }).format(now);
    } catch (_) {
      day = `${now.getMonth() + 1}/${now.getDate()}`;
    }
    const el = h('div', {});
    el.className = 'skin-greet';
    el.textContent = `${day} · ${part}`;
    return el;
  };

  window.NoteSkin = { icons, empty, greet };
})();
