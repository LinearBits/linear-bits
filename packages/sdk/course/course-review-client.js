// GENERATED FROM course/client/*.js — run `npm run build:client` after editing modules.
(() => {
  'use strict';

  // === 00-store-theme.js ===
  function esc(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      (ch) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[ch],
    );
  }

  const courseData = window.__LINEAR_COURSE_DATA__ || null;
  const courseId =
    courseData?.courseId ||
    document.querySelector('[data-course-id]')?.dataset.courseId ||
    'linear-course';
  const storageKey = `linearbits:course-study:${courseId}`;

  const entryRoot = `${storageKey}:entry:`;
  const sections = ['completed', 'bookmarks', 'notes', 'cards'];
  const emptyStore = () => ({ completed: {}, bookmarks: {}, notes: {}, cards: {}, theme: '' });
  let revision = '';
  let baseText = null;
  let refreshCardQueue = () => {};
  const entryPrefix = () => `${entryRoot}${revision}:`;
  const pending = new Map();

  function applyEntry(target, section, id, value) {
    if (section === 'theme') target.theme = value || '';
    else if (sections.includes(section)) {
      if (value === null) delete target[section][id];
      else target[section][id] = value;
    }
  }

  function loadStore(raw) {
    const result = emptyStore();
    try {
      baseText = raw === undefined ? localStorage.getItem(storageKey) : raw;
      const base = JSON.parse(baseText || '{}') || {};
      if (revision !== (base.revision || '')) pending.clear();
      revision = base.revision || '';
      result.theme = base.theme || '';
      for (const section of sections) {
        if (base[section] && typeof base[section] === 'object') result[section] = base[section];
      }
      const prefix = entryPrefix();
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const [section, id] = JSON.parse(key.slice(prefix.length));
          applyEntry(result, section, id, JSON.parse(localStorage.getItem(key)));
        } catch {
          /* A malformed entry must not discard the rest of the course. */
        }
      }
      for (const entry of pending.values()) applyEntry(result, ...entry);
    } catch {
      /* The current page can still be used without browser storage. */
    }
    return result;
  }

  let store = loadStore();

  function showSaveError(failed) {
    let message = document.querySelector('[data-study-save-error]');
    if (!failed) {
      message?.remove();
      return;
    }
    if (message) return;
    message = document.createElement('p');
    message.dataset.studySaveError = '';
    message.setAttribute('role', 'status');
    message.textContent =
      'Could not save your study changes on this device. Keep this page open and free up browser storage.';
    (document.querySelector('main') || document.body).prepend(message);
  }

  function saveStore(section, id = '') {
    const value = section === 'theme' ? store.theme : (store[section][id] ?? null);
    try {
      const latest = localStorage.getItem(storageKey);
      if (latest !== baseText) {
        store = loadStore(latest);
        applyEntry(store, section, id, value);
      }
    } catch {
      /* The write below reports unavailable storage. */
    }
    pending.set(JSON.stringify([section, id]), [section, id, value]);
    for (const [key, entry] of pending) {
      try {
        localStorage.setItem(entryPrefix() + key, JSON.stringify(entry[2]));
        pending.delete(key);
      } catch {
        /* Keep this entry for the next save. */
      }
    }
    showSaveError(pending.size > 0);
    if (section === 'completed' || section === 'bookmarks') refreshProgressUi();
  }

  function resetProgress() {
    const nextRevision = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const next = { ...emptyStore(), theme: store.theme, revision: nextRevision };
    const oldPrefix = entryPrefix();
    const serialized = JSON.stringify(next);
    try {
      localStorage.setItem(storageKey, serialized);
    } catch {
      showSaveError(true);
      return;
    }
    baseText = serialized;
    revision = nextRevision;
    pending.clear();
    store = next;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(oldPrefix)) localStorage.removeItem(key);
    }
    showSaveError(false);
    refreshProgressUi();
  }

  window.addEventListener('storage', (event) => {
    let section, id;
    if (event.key === null || event.key === storageKey) {
      store = loadStore();
      showSaveError(pending.size > 0);
    } else {
      if (!event.key.startsWith(entryPrefix())) return;
      const key = event.key.slice(entryPrefix().length);
      if (pending.has(key)) return;
      try {
        [section, id] = JSON.parse(key);
        applyEntry(store, section, id, JSON.parse(event.newValue));
      } catch {
        return;
      }
    }
    if (!section || section === 'theme') applyTheme(store.theme);
    if (!section || section === 'completed' || section === 'bookmarks') refreshProgressUi();
    if (!section || section === 'cards') refreshCardQueue();
    if (!section || section === 'notes') {
      for (const input of document.querySelectorAll('[data-note-input]')) {
        if ((!id || input.dataset.noteInput === id) && document.activeElement !== input)
          input.value = store.notes[input.dataset.noteInput] || '';
      }
    }
  });

  // --- Theme Switcher (System / Light / Dark / Calm) ---
  const themes = ['', 'light', 'dark', 'calm'];
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)');
  function redrawCanvases() {
    for (const canvas of document.querySelectorAll('canvas[data-scene]')) draw(canvas);
    for (const canvas of document.querySelectorAll('canvas[data-calc-canvas]')) {
      canvas.dispatchEvent(new Event('redraw'));
    }
  }
  systemDark?.addEventListener('change', () => {
    if (!store.theme) redrawCanvases();
  });

  function applyTheme(theme) {
    if (!themes.includes(theme)) theme = store.theme = '';
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    const themeName = theme ? theme[0].toUpperCase() + theme.slice(1) : 'Auto';
    for (const btn of document.querySelectorAll('[data-cycle-theme]')) {
      const label = btn.querySelector('[data-theme-label]');
      if (label) label.textContent = `Theme: ${themeName}`;
      else btn.textContent = `Theme: ${themeName}`;
      btn.setAttribute('aria-label', `Switch theme, ${themeName}`);
    }
    redrawCanvases();
  }
  applyTheme(store.theme);
  for (const btn of document.querySelectorAll('[data-cycle-theme]')) {
    btn.addEventListener('click', () => {
      const next = themes[(themes.indexOf(store.theme) + 1) % themes.length];
      store.theme = next;
      applyTheme(next);
      saveStore('theme');
    });
  }

  // === 10-canvas-renderer.js ===
  // --- Canvas Scene Renderer ---
  function scenePalette() {
    const dark = store.theme === 'dark' || (!store.theme && systemDark?.matches);
    return dark
      ? {
          pink: '#ff94c5',
          blue: '#91c5ff',
          orange: '#ffc083',
          green: '#66d2a0',
          purple: '#cbb0ff',
          teal: '#66d2ce',
          yellow: '#fbd26c',
          red: '#ff9294',
        }
      : {
          pink: '#a12664',
          blue: '#285fa1',
          orange: '#934607',
          green: '#06734d',
          purple: '#7344ae',
          teal: '#106865',
          yellow: '#795400',
          red: '#b03551',
        };
  }

  function draw(canvas) {
    const scene = JSON.parse(canvas.dataset.scene);
    const context = canvas.getContext('2d');
    if (!context) return;
    const frame = scene.frames[0] || {};
    const styles = getComputedStyle(canvas);
    const ink = styles.color || '#23252c';
    const bg = styles.backgroundColor || '#fffdf9';
    const { width, height } = canvas;
    const palette = scenePalette();
    const color = (tone) => palette[tone] ?? ink;
    context.clearRect(0, 0, width, height);
    context.font = '15px system-ui, sans-serif';
    context.lineWidth = 2;

    const text = (value, x, y, tone = ink) => {
      context.fillStyle = tone;
      context.fillText(String(value), x, y);
    };
    const line = (points, tone = ink, dashed = false, widthPx = 2) => {
      if (points.length < 2) return;
      context.beginPath();
      context.lineWidth = widthPx;
      context.setLineDash(dashed ? [6, 5] : []);
      context.strokeStyle = tone;
      for (const [index, [x, y]] of points.entries()) {
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
      context.setLineDash([]);
      context.lineWidth = 2;
    };
    const arrowHead = ([x1, y1], [x2, y2], tone = ink) => {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const r = 13;
      const tx = x2 - Math.cos(angle) * r;
      const ty = y2 - Math.sin(angle) * r;
      context.beginPath();
      context.fillStyle = tone;
      context.moveTo(tx, ty);
      context.lineTo(tx - 8 * Math.cos(angle - 0.45), ty - 8 * Math.sin(angle - 0.45));
      context.lineTo(tx - 8 * Math.cos(angle + 0.45), ty - 8 * Math.sin(angle + 0.45));
      context.closePath();
      context.fill();
    };
    const fill = (points, tone) => {
      if (points.length < 3) return;
      context.beginPath();
      points.forEach(([x, y], index) =>
        index === 0 ? context.moveTo(x, y) : context.lineTo(x, y),
      );
      context.closePath();
      context.globalAlpha = 0.18;
      context.fillStyle = tone;
      context.fill();
      context.globalAlpha = 1;
    };
    const dot = ([x, y], tone, open, radius = 6) => {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.strokeStyle = tone;
      context.fillStyle = open ? bg : tone;
      context.fill();
      context.stroke();
    };

    if (scene.kind === 'plot') {
      drawPlotScene(scene, frame, { width, height, context, color, text, line, fill, dot });
      return;
    }
    if (scene.kind === 'graph') {
      drawGraphScene(scene, frame, { width, height, color, text, line, arrowHead, dot });
      return;
    }
    drawGridScene(scene, frame, { width, height, context, color, text });
  }

  function drawPlotScene(scene, frame, ctx) {
    const { width, height, context, color, text, line, fill, dot } = ctx;
    const x = (value) =>
      42 + ((value - scene.x.min) / (scene.x.max - scene.x.min || 1)) * (width - 88);
    const y = (value) =>
      height - 36 - ((value - scene.y.min) / (scene.y.max - scene.y.min || 1)) * (height - 72);
    const point = ([px, py]) => [x(px), y(py)];
    const axisX = Math.max(scene.x.min, Math.min(0, scene.x.max));
    const axisY = Math.max(scene.y.min, Math.min(0, scene.y.max));
    line([point([scene.x.min, axisY]), point([scene.x.max, axisY])]);
    line([point([axisX, scene.y.min]), point([axisX, scene.y.max])]);
    text(scene.x.label ?? 'x', x(scene.x.max) + 8, y(axisY) - 5);
    text(scene.y.label ?? 'y', x(axisX) + 6, y(scene.y.max) - 8);
    for (const value of [scene.x.min, scene.x.max]) text(value, x(value) - 6, height - 12);
    for (const value of [scene.y.min, scene.y.max]) text(value, 8, y(value) + 5);
    if (frame.shade) {
      const { curve, from, to, tone } = frame.shade;
      const points = scene.curves[curve]?.points.filter(([px]) => px >= from && px <= to) ?? [];
      fill([[from, 0], ...points, [to, 0]].map(point), color(tone));
    }
    for (const bar of frame.bars ?? []) {
      const points = [
        [bar.x, 0],
        [bar.x, bar.height],
        [bar.x + bar.width, bar.height],
        [bar.x + bar.width, 0],
      ];
      fill(points.map(point), color(bar.tone));
      line([...points, points[0]].map(point), color(bar.tone));
    }
    for (const index of frame.show ?? scene.curves.map((_, i) => i)) {
      const curve = scene.curves[index];
      if (!curve) continue;
      line(curve.points.map(point), color(curve.tone), curve.dashed, 2.5);
      if (curve.label && curve.points.length) {
        const [px, py] = point(curve.points.at(-1));
        text(
          curve.label,
          Math.min(px + 6, width - context.measureText(curve.label).width - 9),
          py - 10,
          color(curve.tone),
        );
      }
    }
    for (const segment of frame.segments ?? []) {
      line([segment.from, segment.to].map(point), color(segment.tone), segment.dashed);
      if (segment.label)
        text(segment.label, x(segment.to[0]) + 6, y(segment.to[1]) - 8, color(segment.tone));
    }
    for (const mark of frame.points ?? []) {
      dot([x(mark.x), y(mark.y)], color(mark.tone), mark.open, 5);
      if (mark.label) text(mark.label, x(mark.x) + 7, y(mark.y) - 8, color(mark.tone));
    }
  }

  function drawGraphScene(scene, frame, ctx) {
    const { width, height, color, text, line, arrowHead, dot } = ctx;
    const nodes = scene.nodes.map(({ id, x, y, label }) => [id, [x, y], label ?? id]);
    const px = nodes.map(([, [x]]) => x);
    const py = nodes.map(([, [, y]]) => y);
    const minX = Math.min(...px);
    const minY = Math.min(...py);
    const spreadX = Math.max(...px) - minX || 1;
    const spreadY = Math.max(...py) - minY || 1;
    const points = new Map(
      nodes.map(([id, [x, y]]) => [
        id,
        [58 + ((x - minX) / spreadX) * (width - 120), 46 + ((y - minY) / spreadY) * (height - 92)],
      ]),
    );
    const nodeMarks = new Map((frame.nodes ?? []).map((n) => [n.id, n]));
    const edgeMarks = frame.edges ?? [];

    for (const edge of scene.edges ?? []) {
      if (edge.hidden || !points.has(edge.from) || !points.has(edge.to)) continue;
      const active = edgeMarks.find((e) => e.from === edge.from && e.to === edge.to);
      const strokeTone = color(active?.tone ?? edge.tone);
      const p1 = points.get(edge.from);
      const p2 = points.get(edge.to);
      line([p1, p2], strokeTone, edge.dashed, active ? 3 : 2);
      if (scene.directed) arrowHead(p1, p2, strokeTone);
      if (edge.label) {
        text(edge.label, (p1[0] + p2[0]) / 2 + 4, (p1[1] + p2[1]) / 2 - 4, strokeTone);
      }
    }
    for (const [id, [x, y], label] of nodes) {
      const pos = points.get(id) ?? [x, y];
      const mark = nodeMarks.get(id);
      const nodeTone = color(mark?.tone ?? 'blue');
      dot(pos, nodeTone, !mark, 12);
      text(label, pos[0] + 15, pos[1] - 8, nodeTone);
      if (mark?.badge) text(`[${mark.badge}]`, pos[0] + 15, pos[1] + 10, nodeTone);
    }
  }

  function drawGridScene(scene, frame, ctx) {
    const { width, height, context, color, text } = ctx;
    const rows =
      scene.rows ??
      (scene.cells
        ? scene.cells.map((values, i) => ({ label: scene.rowLabels?.[i], values }))
        : [{ values: scene.values ?? [] }]);
    const grid = frame.values
      ? Array.isArray(frame.values[0])
        ? frame.values
        : [frame.values]
      : rows.map(({ values }) => values);
    const size = Math.min(
      58,
      (width - 128) / Math.max(...grid.map((row) => row.length), 1),
      (height - 36) / Math.max(grid.length, 1),
    );
    for (const [r, row] of grid.entries()) {
      const y = (height - size * grid.length) / 2 + r * size;
      if (rows[r]?.label) text(rows[r].label, 12, y + size / 2 + 5);
      for (const [c, cell] of row.entries()) {
        const x = 112 + c * size;
        const mark = (frame.marks ?? []).find(
          (entry) => (entry.row ?? entry.r ?? 0) === r && (entry.i ?? entry.c) === c,
        );
        if (mark?.tone) {
          context.globalAlpha = 0.16;
          context.fillStyle = color(mark.tone);
          context.fillRect(x + 2, y + 2, size - 5, size - 5);
          context.globalAlpha = 1;
        }
        context.strokeStyle = color(mark?.tone ?? 'blue');
        context.lineWidth = mark ? 2.5 : 1.5;
        context.strokeRect(x + 2, y + 2, size - 5, size - 5);
        context.lineWidth = 2;
        text(
          cell,
          x + Math.max(4, (size - context.measureText(String(cell)).width) / 2),
          y + size / 2 + 5,
        );
      }
    }
    for (const ptr of frame.pointers ?? []) {
      const r = ptr.row ?? 0;
      const c = ptr.i ?? ptr.index ?? 0;
      const x = 112 + c * size + size / 2 - 8;
      const y = (height - size * grid.length) / 2 + (r + 1) * size + 14;
      text(`↑${ptr.label ?? ''}`, x, Math.min(height - 6, y), color(ptr.tone ?? 'pink'));
    }
  }

  // === 20-media-widgets.js ===
  // --- 1. Interactive Animation Transport Player ---
  for (const group of document.querySelectorAll('.frames')) {
    const frames = [...group.querySelectorAll(':scope > [data-frame]')];
    if (frames.length < 2) continue;
    const control = document.createElement('div');
    control.className = 'frame-controls';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.textContent = '◀';
    prevBtn.title = 'Previous frame';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.textContent = '▶ Play';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.textContent = '▶';
    nextBtn.title = 'Next frame';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = String(frames.length - 1);
    slider.value = '0';
    slider.setAttribute('aria-label', 'Scrub animation frame');

    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Animation frame');
    for (const [index, frame] of frames.entries()) {
      const label = frame.querySelector('figcaption')?.textContent;
      select.append(
        new Option(
          label ? `${index + 1}/${frames.length}: ${label}` : `Frame ${index + 1}/${frames.length}`,
          String(index),
        ),
      );
    }

    const speed = document.createElement('select');
    speed.setAttribute('aria-label', 'Playback speed');
    speed.innerHTML =
      '<option value="1600">0.5x</option><option value="950" selected>1x</option><option value="500">2x</option>';

    let timer = null;
    const setIndex = (idx) => {
      const clamped = ((idx % frames.length) + frames.length) % frames.length;
      select.value = String(clamped);
      slider.value = String(clamped);
      frames.forEach((frame, i) => {
        frame.hidden = i !== clamped;
      });
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
      playBtn.textContent = '▶ Play';
    };
    const togglePlay = () => {
      if (timer) {
        stop();
        return;
      }
      playBtn.textContent = '⏸ Pause';
      timer = setInterval(() => {
        const next = Number(select.value) + 1;
        setIndex(next >= frames.length ? 0 : next);
      }, Number(speed.value));
    };

    prevBtn.addEventListener('click', () => {
      stop();
      setIndex(Number(select.value) - 1);
    });
    nextBtn.addEventListener('click', () => {
      stop();
      setIndex(Number(select.value) + 1);
    });
    playBtn.addEventListener('click', togglePlay);
    select.addEventListener('change', () => {
      stop();
      setIndex(Number(select.value));
    });
    slider.addEventListener('input', () => {
      stop();
      setIndex(Number(slider.value));
    });
    speed.addEventListener('change', () => {
      if (timer) {
        stop();
        togglePlay();
      }
    });

    control.append(prevBtn, playBtn, nextBtn, slider, select, speed);
    group.prepend(control);
    setIndex(0);
  }

  // --- 2. Interactive Doodle Guided Deck Mode ---
  for (const sec of document.querySelectorAll('section')) {
    const detailsList = [...sec.querySelectorAll(':scope > details')];
    if (detailsList.length < 4) continue;
    const bar = document.createElement('div');
    bar.className = 'item-study-row no-print';
    const deckBtn = document.createElement('button');
    deckBtn.type = 'button';
    deckBtn.className = 'suite-btn';
    deckBtn.textContent = 'Guided step-by-step mode';
    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'suite-btn';
    expandBtn.textContent = 'Expand all steps';
    const prevStep = document.createElement('button');
    prevStep.type = 'button';
    prevStep.className = 'suite-btn';
    prevStep.textContent = '← Step';
    prevStep.hidden = true;
    const nextStep = document.createElement('button');
    nextStep.type = 'button';
    nextStep.className = 'suite-btn';
    nextStep.textContent = 'Step →';
    nextStep.hidden = true;
    const stepCounter = document.createElement('small');

    let guided = false;
    let activeIdx = 0;
    const syncGuided = () => {
      detailsList.forEach((d, i) => {
        d.hidden = guided && i !== activeIdx;
        if (guided) d.open = i === activeIdx;
      });
      prevStep.hidden = !guided;
      nextStep.hidden = !guided;
      stepCounter.textContent = guided ? `Step ${activeIdx + 1} of ${detailsList.length}` : '';
    };

    deckBtn.addEventListener('click', () => {
      guided = !guided;
      deckBtn.textContent = guided ? 'Exit guided mode' : 'Guided step-by-step mode';
      syncGuided();
    });
    expandBtn.addEventListener('click', () => {
      guided = false;
      deckBtn.textContent = 'Guided step-by-step mode';
      detailsList.forEach((d) => {
        d.hidden = false;
        d.open = true;
      });
      syncGuided();
    });
    prevStep.addEventListener('click', () => {
      activeIdx = Math.max(0, activeIdx - 1);
      syncGuided();
    });
    nextStep.addEventListener('click', () => {
      activeIdx = Math.min(detailsList.length - 1, activeIdx + 1);
      syncGuided();
    });
    bar.append(deckBtn, expandBtn, prevStep, nextStep, stepCounter);
    sec.querySelector('h2')?.after(bar);
  }

  // --- 3. Code Block Copy, Line Numbers, & Type-Along Trainer ---
  for (const pre of document.querySelectorAll('pre')) {
    if (pre.closest('[data-predict-box]')) continue;
    const codeEl = pre.querySelector('code');
    const raw = codeEl?.textContent ?? '';
    if (raw.trim().length < 18) continue;

    const bar = document.createElement('div');
    bar.className = 'code-toolbar no-print';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'suite-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(raw);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy';
        }, 1300);
      } catch {
        copyBtn.textContent = 'Copy';
      }
    });

    const linesBtn = document.createElement('button');
    linesBtn.type = 'button';
    linesBtn.className = 'suite-btn';
    linesBtn.textContent = 'Line #';
    let numbered = false;
    linesBtn.addEventListener('click', () => {
      numbered = !numbered;
      codeEl.textContent = numbered
        ? raw
            .replace(/\n$/, '')
            .split('\n')
            .map((l, i) => `${String(i + 1).padStart(2, ' ')} | ${l}`)
            .join('\n')
        : raw;
    });

    const typeBtn = document.createElement('button');
    typeBtn.type = 'button';
    typeBtn.className = 'suite-btn';
    typeBtn.textContent = 'Type-Along';

    let trainer = null;
    typeBtn.addEventListener('click', () => {
      if (trainer) {
        trainer.hidden = !trainer.hidden;
        return;
      }
      const target = raw.replace(/\r\n/g, '\n').trim();
      trainer = document.createElement('div');
      trainer.className = 'typealong-box no-print';
      trainer.innerHTML = `<div class="roadmap-head"><strong>Type-Along Memory Trainer</strong><small data-ta-stats>0% · 0 WPM · 100% accuracy</small></div>
        <textarea rows="5" data-ta-input spellcheck="false" placeholder="Retype the snippet from top to bottom to build muscle memory…"></textarea>`;
      const taInput = trainer.querySelector('[data-ta-input]');
      const taStats = trainer.querySelector('[data-ta-stats]');
      let startedAt = 0;
      taInput.addEventListener('input', () => {
        if (!startedAt && taInput.value.length > 0) startedAt = Date.now();
        const typed = taInput.value;
        let matched = 0;
        for (let i = 0; i < typed.length; i++) {
          if (typed[i] === target[i]) matched++;
        }
        const pct = Math.min(100, Math.round((matched / Math.max(1, target.length)) * 100));
        const acc = typed.length ? Math.round((matched / typed.length) * 100) : 100;
        const mins = startedAt ? Math.max(0.05, (Date.now() - startedAt) / 60000) : 0.05;
        const wpm = Math.round(matched / 5 / mins);
        taStats.textContent = `${pct}% complete · ${wpm} WPM · ${acc}% accuracy`;
      });
      pre.after(trainer);
      taInput.focus();
    });

    bar.append(copyBtn, linesBtn, typeBtn);
    pre.before(bar);
  }

  // --- 4. Predict-the-Output Boxes ---
  function normalizeStdout(value) {
    return value.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  }

  function wirePredictBoxes(root = document) {
    for (const box of root.querySelectorAll('[data-predict-box]')) {
      const expected = normalizeStdout(box.dataset.expected || '');
      const input = box.querySelector('[data-predict-input]');
      const checkBtn = box.querySelector('[data-predict-check]');
      const revealBtn = box.querySelector('[data-predict-reveal]');
      const status = box.querySelector('[data-predict-status]');
      const outPre = box.querySelector('[data-predict-expected]');

      checkBtn?.addEventListener('click', () => {
        const actual = normalizeStdout(input?.value || '');
        if (actual === expected) {
          status.textContent = 'Exact stdout match!';
          status.className = 'tone-green';
          if (outPre) outPre.hidden = false;
        } else {
          const expLines = expected.split('\n');
          const actLines = actual.split('\n');
          const firstDiff = expLines.findIndex((line, i) => line !== actLines[i]);
          const line = (firstDiff >= 0 ? firstDiff : expLines.length) + 1;
          status.textContent = `Output differs on line ${line} (expected ${expLines.length} line${expLines.length === 1 ? '' : 's'}).`;
          status.className = 'tone-orange';
        }
      });
      revealBtn?.addEventListener('click', () => {
        if (outPre) outPre.hidden = !outPre.hidden;
      });
    }
  }
  wirePredictBoxes();

  for (const fig of document.querySelectorAll('figure')) {
    const detailsEl = fig.querySelector('details');
    const outCodes = detailsEl ? [...detailsEl.querySelectorAll('pre code')] : [];
    if (outCodes.length < 2) continue;
    const expected = outCodes[1].textContent || '';
    if (!expected || expected === 'No output') continue;
    const box = document.createElement('div');
    box.className = 'predict-box no-print';
    box.dataset.predictBox = '1';
    box.dataset.expected = expected;
    box.innerHTML = `<label>Predict program stdout before peeking:
      <textarea rows="2" data-predict-input placeholder="Type expected output…"></textarea></label>
      <div class="item-study-row">
        <button type="button" class="suite-btn primary" data-predict-check>Verify prediction</button>
        <button type="button" class="suite-btn" data-predict-reveal>Peek expected</button>
      </div>
      <p role="status" data-predict-status></p>
      <pre data-predict-expected hidden><code>${esc(expected)}</code></pre>`;
    detailsEl.before(box);
    wirePredictBoxes(fig);
  }

  // === 30-study-controls.js ===
  // --- 5. Search & Glossary Filtering ---
  const search = document.querySelector('#search');
  if (search) {
    const chapters = [...document.querySelectorAll('[data-chapter]')];
    search.addEventListener('input', () => {
      const query = search.value.trim().toLowerCase();
      for (const chapter of chapters) {
        const match = !query || chapter.textContent.toLowerCase().includes(query);
        chapter.hidden = !match;
        if (query && match) chapter.open = true;
      }
      const empty = document.querySelector('#empty');
      if (empty) empty.hidden = chapters.some((chapter) => !chapter.hidden);
    });
  }

  const glossaryFilter = document.querySelector('[data-glossary-filter]');
  if (glossaryFilter) {
    const terms = [...document.querySelectorAll('[data-glossary-term]')];
    glossaryFilter.addEventListener('input', () => {
      const q = glossaryFilter.value.trim().toLowerCase();
      for (const item of terms) {
        item.hidden = Boolean(q) && !(item.dataset.glossaryTerm || '').includes(q);
      }
    });
  }

  // --- 6. Quiz Form Grading + Retry Wrong ---
  for (const quiz of document.querySelectorAll('form[data-quiz]')) {
    quiz.addEventListener('submit', (event) => {
      event.preventDefault();
      const fields = [...quiz.querySelectorAll('fieldset')];
      let correct = 0;
      for (const field of fields) {
        const ok = field.querySelector('input:checked')?.dataset.correct === 'true';
        field.dataset.graded = ok ? 'right' : 'wrong';
        if (ok) correct += 1;
      }
      const pass = quiz.dataset.pass;
      const passed = pass === undefined || (correct / fields.length) * 100 >= Number(pass);
      quiz.querySelector('.quiz-result').textContent =
        `${correct} of ${fields.length} correct` +
        (pass === undefined ? '' : passed ? ' · Passed' : ' · Try again');
      for (const note of quiz.querySelectorAll('.answer-note')) note.hidden = false;

      const itemCtrl = document.querySelector('[data-item-controls]');
      if (passed && itemCtrl?.dataset.itemKind === 'checkpoint') {
        store.completed[itemCtrl.dataset.itemControls] = Date.now();
        saveStore('completed', itemCtrl.dataset.itemControls);
      }
    });
  }

  // --- 7. Progress, Bookmarks, Notes & Roadmap Planner ---
  function refreshProgressUi() {
    const total = courseData?.orderedItems?.length || 0;
    const doneCount = courseData?.orderedItems
      ? courseData.orderedItems.filter((item) => store.completed[item.id]).length
      : Object.keys(store.completed).length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    for (const pill of document.querySelectorAll('[data-progress-pill]')) {
      pill.textContent =
        total > 0 ? `${pct}% mastered (${doneCount}/${total})` : `${doneCount} completed`;
    }
    for (const btn of document.querySelectorAll('[data-toggle-done]')) {
      const id = btn.dataset.toggleDone;
      const active = Boolean(store.completed[id]);
      btn.textContent = active ? '✓ Completed' : 'Mark completed';
      btn.classList.toggle('active', active);
    }
    for (const btn of document.querySelectorAll('[data-toggle-bookmark]')) {
      const id = btn.dataset.toggleBookmark;
      const active = Boolean(store.bookmarks[id]);
      btn.textContent = active ? '★ Bookmarked' : 'Bookmark';
      btn.classList.toggle('active', active);
    }
    if (courseData?.roadmap) {
      for (const unit of courseData.roadmap) {
        const bar = document.querySelector(`[data-topic-meter="${unit.id}"]`);
        if (!bar) continue;
        const doneInTopic = unit.itemIds.filter((id) => store.completed[id]).length;
        const unitPct = unit.itemIds.length
          ? Math.round((doneInTopic / unit.itemIds.length) * 100)
          : 0;
        bar.style.width = `${unitPct}%`;
      }
    }
  }
  refreshProgressUi();

  for (const btn of document.querySelectorAll('[data-toggle-done]')) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleDone;
      if (store.completed[id]) delete store.completed[id];
      else store.completed[id] = Date.now();
      saveStore('completed', id);
    });
  }
  for (const btn of document.querySelectorAll('[data-toggle-bookmark]')) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleBookmark;
      if (store.bookmarks[id]) delete store.bookmarks[id];
      else store.bookmarks[id] = Date.now();
      saveStore('bookmarks', id);
    });
  }
  for (const btn of document.querySelectorAll('[data-toggle-notes]')) {
    const id = btn.dataset.toggleNotes;
    const drawer = document.querySelector(`[data-notes-drawer="${id}"]`);
    const input = document.querySelector(`[data-note-input="${id}"]`);
    if (input && store.notes[id]) input.value = store.notes[id];
    btn.addEventListener('click', () => {
      if (drawer) drawer.hidden = !drawer.hidden;
    });
    input?.addEventListener('input', () => {
      store.notes[id] = input.value;
      saveStore('notes', id);
    });
  }

  const pacePanel = document.querySelector('[data-pace-planner]');
  if (pacePanel) {
    const totalMin = Number(pacePanel.dataset.totalMinutes || '120');
    const minSlider = pacePanel.querySelector('[data-pace-minutes]');
    const minLabel = pacePanel.querySelector('[data-pace-minutes-label]');
    const daysSelect = pacePanel.querySelector('[data-pace-days]');
    const out = pacePanel.querySelector('[data-pace-output]');
    const updatePace = () => {
      const perDay = Number(minSlider.value);
      const days = Number(daysSelect.value);
      minLabel.textContent = `${perDay} min/day`;
      const sessions = Math.max(1, Math.ceil(totalMin / perDay));
      const weeks = Math.max(1, (sessions / days).toFixed(1));
      out.textContent = `At ${perDay} min/day (${days} days/week), you finish in ${sessions} study sessions (~${weeks} weeks).`;
    };
    minSlider?.addEventListener('input', updatePace);
    daysSelect?.addEventListener('change', updatePace);

    document.querySelector('[data-export-progress]')?.addEventListener('click', () => {
      const blob = new Blob(
        [JSON.stringify({ courseId, exportedAt: new Date().toISOString(), ...store }, null, 2)],
        {
          type: 'application/json',
        },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${courseId}-progress.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
    document.querySelector('[data-reset-progress]')?.addEventListener('click', resetProgress);
  }

  // --- 8. Cheat Sheet Print & Markdown Download + Bug Clinic ---
  document.querySelector('[data-print-page]')?.addEventListener('click', () => window.print());
  for (const btn of document.querySelectorAll('[data-download-md]')) {
    btn.addEventListener('click', () => {
      const payload = document.querySelector('[data-md-payload]')?.value || '';
      const blob = new Blob([payload], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = btn.dataset.downloadMd || 'cheatsheet.md';
      a.click();
      URL.revokeObjectURL(url);
    });
  }
  for (const card of document.querySelectorAll('[data-bug-card]')) {
    const btn = card.querySelector('[data-bug-reveal]');
    const sol = card.querySelector('[data-bug-solution]');
    btn?.addEventListener('click', () => {
      if (sol) sol.hidden = !sol.hidden;
    });
  }

  // === 40-flashcards.js ===
  // --- 9. Spaced-Repetition Flashcards App ---
  const fcApp = document.querySelector('[data-flashcard-app]');
  if (fcApp && courseData?.flashcards?.length) {
    const topicSel = fcApp.querySelector('[data-fc-topic]');
    const catSel = fcApp.querySelector('[data-fc-category]');
    const queueSel = fcApp.querySelector('[data-fc-queue]');
    const metaEl = fcApp.querySelector('[data-fc-meta]');
    const frontEl = fcApp.querySelector('[data-fc-front]');
    const backEl = fcApp.querySelector('[data-fc-back]');
    const hintEl = fcApp.querySelector('[data-fc-hint]');
    const statusEl = fcApp.querySelector('[data-fc-status]');
    const ratingsRow = fcApp.querySelector('[data-fc-ratings]');

    let deck = [...courseData.flashcards];
    let idx = 0;
    let flipped = false;

    const filterDeck = () => {
      const t = topicSel.value;
      const c = catSel.value;
      const q = queueSel.value;
      const now = Date.now();
      deck = courseData.flashcards.filter((card) => {
        if (t !== 'all' && card.topicId !== t) return false;
        if (c !== 'all' && card.category !== c) return false;
        const state = store.cards[card.id];
        if (q === 'due' && state && state.dueAt > now) return false;
        if (q === 'hard' && (!state || !['again', 'hard'].includes(state.lastRating))) return false;
        return true;
      });
      idx = 0;
      flipped = false;
      renderCard();
    };

    refreshCardQueue = filterDeck;

    const renderCard = () => {
      if (!deck.length) {
        metaEl.textContent = 'Queue clear';
        frontEl.textContent = 'No cards match this filter — switch to All cards or another topic!';
        backEl.hidden = true;
        hintEl.hidden = true;
        ratingsRow.hidden = true;
        statusEl.textContent = '0 cards';
        return;
      }
      const card = deck[idx];
      const state = store.cards[card.id];
      metaEl.textContent = `${card.category} · ${card.topicTitle}${state ? ` · Last: ${state.lastRating}` : ''}`;
      frontEl.textContent = card.front;
      backEl.textContent = card.back;
      backEl.hidden = !flipped;
      ratingsRow.hidden = !flipped;
      hintEl.textContent = card.hint ? `Hint: ${card.hint}` : '';
      hintEl.hidden = true;
      statusEl.textContent = `Card ${idx + 1} of ${deck.length}`;
    };

    const flip = () => {
      if (!deck.length) return;
      flipped = !flipped;
      backEl.hidden = !flipped;
      ratingsRow.hidden = !flipped;
    };

    const rate = (rating) => {
      if (!deck.length) return;
      const card = deck[idx];
      const intervals = { again: 60_000, hard: 600_000, good: 86_400_000, easy: 345_600_000 };
      store.cards[card.id] = {
        lastRating: rating,
        reps: (store.cards[card.id]?.reps || 0) + 1,
        dueAt: Date.now() + (intervals[rating] || 86_400_000),
      };
      saveStore('cards', card.id);
      if (
        queueSel.value === 'due' ||
        (queueSel.value === 'hard' && ['good', 'easy'].includes(rating))
      ) {
        deck.splice(idx, 1);
        idx = deck.length ? idx % deck.length : 0;
      } else {
        idx = (idx + 1) % deck.length;
      }
      flipped = false;
      renderCard();
    };

    topicSel?.addEventListener('change', filterDeck);
    catSel?.addEventListener('change', filterDeck);
    queueSel?.addEventListener('change', filterDeck);
    fcApp.querySelector('[data-fc-flip]')?.addEventListener('click', flip);
    fcApp.querySelector('[data-fc-card]')?.addEventListener('click', flip);
    fcApp.querySelector('[data-fc-prev]')?.addEventListener('click', () => {
      if (!deck.length) return;
      idx = (idx - 1 + deck.length) % deck.length;
      flipped = false;
      renderCard();
    });
    fcApp.querySelector('[data-fc-next]')?.addEventListener('click', () => {
      if (!deck.length) return;
      idx = (idx + 1) % deck.length;
      flipped = false;
      renderCard();
    });
    fcApp.querySelector('[data-fc-show-hint]')?.addEventListener('click', () => {
      hintEl.hidden = !hintEl.hidden;
    });
    fcApp.querySelector('[data-fc-shuffle]')?.addEventListener('click', () => {
      deck.sort(() => Math.random() - 0.5);
      idx = 0;
      flipped = false;
      renderCard();
    });
    fcApp.querySelector('[data-fc-download-anki]')?.addEventListener('click', () => {
      const lines = [
        '#separator:tab',
        '#html:true',
        `#deck:${courseData.courseTitle}`,
        ...courseData.flashcards.map(
          (c) =>
            `${esc(c.front)
              .replace(/\t/g, ' ')
              .replace(/\r\n?|\n/g, '<br>')}\t${esc(c.back)
              .replace(/\t/g, ' ')
              .replace(/\r\n?|\n/g, '<br>')}\t${courseId} ${c.topicId}`,
        ),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/tab-separated-values' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${courseId}-anki-deck.tsv`;
      a.click();
      URL.revokeObjectURL(url);
    });
    for (const btn of fcApp.querySelectorAll('[data-fc-rate]')) {
      btn.addEventListener('click', () => rate(btn.dataset.fcRate));
    }
    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        flip();
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        rate(['again', 'hard', 'good', 'easy'][Number(e.key) - 1]);
      }
    });
    renderCard();
  }

  // === 50-exam.js ===
  // --- 10. Timed Mock Assessment Simulator ---
  const examApp = document.querySelector('[data-exam-app]');
  if (examApp && courseData?.examBank?.length) {
    const topicSel = examApp.querySelector('[data-exam-topic]');
    const countSel = examApp.querySelector('[data-exam-count]');
    const timerSel = examApp.querySelector('[data-exam-timer]');
    const startBtn = examApp.querySelector('[data-exam-start]');
    const retryBtn = examApp.querySelector('[data-exam-retry-missed]');
    const submitBtn = examApp.querySelector('[data-exam-submit]');
    const actionsRow = examApp.querySelector('[data-exam-actions]');
    const questionsBox = examApp.querySelector('[data-exam-questions]');
    const summaryBox = examApp.querySelector('[data-exam-summary]');
    const clockEl = examApp.querySelector('[data-exam-clock]');

    let activeExam = [];
    let answers = new Map();
    let missedPool = [];
    let countdown = null;
    let deadline = null;
    let graded = true;

    const stopTimer = () => {
      if (countdown) clearInterval(countdown);
      countdown = null;
    };

    const renderExam = (pool) => {
      stopTimer();
      activeExam = pool;
      answers = new Map();
      graded = pool.length === 0;
      submitBtn.disabled = graded;
      summaryBox.hidden = true;
      retryBtn.hidden = true;
      actionsRow.hidden = pool.length === 0;
      questionsBox.innerHTML = pool
        .map(
          (q, qi) => `<article class="exam-q" data-eq-index="${qi}">
          <div class="roadmap-head"><strong>Q${qi + 1}. ${esc(q.prompt)}</strong><small class="badge">${esc(q.topicTitle)}</small></div>
          ${q.choices
            .map(
              (c, ci) =>
                `<label class="exam-choice"><input type="radio" name="eq-${qi}" value="${ci}"> <span>${esc(c.label)}</span></label>`,
            )
            .join('')}
          <p class="answer-note" data-eq-explain hidden>${esc(q.explanation)}</p>
        </article>`,
        )
        .join('');

      const mins = Number(timerSel.value);
      deadline = !graded && mins > 0 ? Date.now() + mins * 60_000 : null;
      if (deadline !== null) {
        countdown = setInterval(updateClock, 1000);
        updateClock();
      } else {
        clockEl.textContent = 'Untimed mode';
      }
    };

    const updateClock = () => {
      if (graded || deadline === null) return;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      clockEl.textContent = `⏱ ${m}:${s}`;
      if (!remaining) gradeExam();
    };

    const gradeExam = () => {
      if (graded) return;
      graded = true;
      stopTimer();
      submitBtn.disabled = true;
      let right = 0;
      missedPool = [];
      const byTopic = new Map();
      activeExam.forEach((q, qi) => {
        const card = questionsBox.querySelector(`[data-eq-index="${qi}"]`);
        const selected = answers.get(qi);
        const ok = selected !== undefined && q.choices[selected]?.correct === true;
        if (card) {
          card.dataset.graded = ok ? 'right' : 'wrong';
          for (const input of card.querySelectorAll('input[type="radio"]')) {
            input.checked = Number(input.value) === selected;
            input.disabled = true;
          }
          const note = card.querySelector('[data-eq-explain]');
          if (note) note.hidden = false;
        }
        const stat = byTopic.get(q.topicTitle) || { right: 0, total: 0 };
        stat.total += 1;
        if (ok) {
          right += 1;
          stat.right += 1;
        } else {
          missedPool.push(q);
        }
        byTopic.set(q.topicTitle, stat);
      });
      const pct = activeExam.length ? Math.round((right / activeExam.length) * 100) : 0;
      const breakdown = [...byTopic.entries()]
        .map(([t, s]) => `<li><strong>${esc(t)}:</strong> ${s.right}/${s.total}</li>`)
        .join('');
      summaryBox.innerHTML = `<aside class="stat-callout"><strong>Score: ${right} / ${activeExam.length} (${pct}%) — ${pct >= 80 ? 'Passed!' : 'Keep practicing'}</strong><ul>${breakdown}</ul></aside>`;
      summaryBox.hidden = false;
      retryBtn.hidden = missedPool.length === 0;
    };

    startBtn?.addEventListener('click', () => {
      const scope = topicSel.value;
      const count = Number(countSel.value);
      const candidates = [
        ...(scope === 'all'
          ? courseData.examBank
          : courseData.examBank.filter((q) => q.topicId === scope)),
      ];
      const limit = Math.min(count, candidates.length);
      for (let index = 0; index < limit; index++) {
        const selected = index + Math.floor(Math.random() * (candidates.length - index));
        [candidates[index], candidates[selected]] = [candidates[selected], candidates[index]];
      }
      renderExam(candidates.slice(0, limit));
    });
    document.addEventListener('visibilitychange', updateClock);
    questionsBox.addEventListener('change', (event) => {
      updateClock();
      const input = event.target;
      if (graded || !input?.checked) return;
      const card = input.closest('[data-eq-index]');
      if (card) answers.set(Number(card.dataset.eqIndex), Number(input.value));
    });
    retryBtn?.addEventListener('click', () => renderExam([...missedPool]));
    submitBtn?.addEventListener('click', () => {
      updateClock();
      gradeExam();
    });
  }

  // === 60-workbench-calculators.js ===
  const CALCULATOR_EVALUATORS = {
    'complexity-budget'(num) {
      const logN = num('logN', 5);
      const n = Math.round(10 ** logN);
      const opsLimit = num('opsPerSec', 1e8);
      const classes = [
        ['O(1)', 1],
        ['O(log N)', Math.max(1, Math.log2(n))],
        ['O(sqrt N)', Math.sqrt(n)],
        ['O(N)', n],
        ['O(N log N)', n * Math.max(1, Math.log2(n))],
        ['O(N^2)', n * n],
        ['O(2^N)', n <= 40 ? 2 ** n : Infinity],
      ];
      return {
        metrics: classes.map(([label, ops]) => ({
          label,
          value: ops <= opsLimit ? '✓ Fits (<1s)' : ops <= opsLimit * 5 ? '⚠ Borderline' : '✗ TLE',
          sub: Number.isFinite(ops) ? `${ops.toExponential(2)} ops` : ' astronomical',
        })),
        bars: classes.slice(0, 6).map(([label, ops]) => ({
          label,
          ratio: Math.min(1, Math.log10(Math.max(1, ops)) / Math.log10(opsLimit * 10)),
          ok: ops <= opsLimit,
        })),
      };
    },
    'ds-operations'(num) {
      const count = num('elements', 1024);
      const loadPct = num('loadFactor', 75);
      const buckets = Math.max(16, Math.pow(2, Math.ceil(Math.log2(count / (loadPct / 100)))));
      const alpha = count / buckets;
      const probeExpected = (0.5 * (1 + 1 / Math.max(0.05, 1 - alpha))).toFixed(2);
      const heapIdx = Math.min(count - 1, num('heapNode', 3));
      return {
        metrics: [
          {
            label: 'Hash Buckets (pow2)',
            value: String(buckets),
            sub: `Load α = ${alpha.toFixed(2)}`,
          },
          {
            label: 'Linear-Probe Avg Lookups',
            value: `${probeExpected} probes`,
            sub: alpha > 0.8 ? 'High clustering risk' : 'Healthy cache line probe',
          },
          {
            label: `Heap Node [${heapIdx}] Family`,
            value: `L=${2 * heapIdx + 1}, R=${2 * heapIdx + 2}`,
            sub: heapIdx > 0 ? `Parent=${Math.floor((heapIdx - 1) / 2)}` : 'Root node (no parent)',
          },
          {
            label: 'Balanced BST Height',
            value: `${Math.ceil(Math.log2(count + 1))} levels`,
            sub: `Worst skewed list: ${count}`,
          },
        ],
        bars: [
          { label: 'Array idx O(1)', ratio: 0.08, ok: true },
          {
            label: 'Hash lookup',
            ratio: Math.min(1, Number(probeExpected) / 10),
            ok: alpha <= 0.78,
          },
          { label: 'BST / Heap O(log N)', ratio: Math.min(1, Math.log2(count + 1) / 24), ok: true },
          { label: 'Linked scan O(N)', ratio: 0.95, ok: false },
        ],
      };
    },
    'system-capacity'(num) {
      const dau = num('dauMillions', 10) * 1_000_000;
      const readsPerUser = num('readsPerDay', 20);
      const writesPerUser = num('writesPerDay', 3);
      const payloadKb = num('payloadKb', 4);
      const readQps = Math.round((dau * readsPerUser) / 86400);
      const peakReadQps = readQps * 3;
      const writeQps = Math.round((dau * writesPerUser) / 86400);
      const dailyTb = (dau * writesPerUser * payloadKb) / (1024 * 1024 * 1024);
      const yearlyTb = dailyTb * 365;
      return {
        metrics: [
          {
            label: 'Avg / Peak Read QPS',
            value: `${readQps.toLocaleString()} / ${peakReadQps.toLocaleString()}`,
            sub: 'Read:Write = ' + Math.round(readsPerUser / Math.max(1, writesPerUser)) + ':1',
          },
          {
            label: 'Avg Write QPS',
            value: `${writeQps.toLocaleString()} writes/s`,
            sub: writeQps > 5000 ? 'Partition/shard writes' : 'Single primary viable',
          },
          {
            label: 'New Storage / Year',
            value: `${yearlyTb.toFixed(1)} TB/yr`,
            sub: `${dailyTb > 0 && dailyTb < 0.01 ? dailyTb.toPrecision(2) : dailyTb.toFixed(2)} TB/day raw`,
          },
          {
            label: '20% Hot Cache RAM',
            value: `${Math.max(1, Math.round(dailyTb * 1024 * 0.2))} GB`,
            sub: '80/20 Pareto working set',
          },
        ],
        bars: [
          {
            label: 'Read QPS load',
            ratio: Math.min(1, peakReadQps / 200000),
            ok: peakReadQps < 80000,
          },
          { label: 'Write QPS load', ratio: Math.min(1, writeQps / 30000), ok: writeQps < 10000 },
          { label: 'Annual storage', ratio: Math.min(1, yearlyTb / 500), ok: yearlyTb < 200 },
        ],
      };
    },
    'sla-availability'(num, str) {
      const hopCount = num('syncHops', 4);
      const perServiceSla = num('serviceNines', 99.9) / 100;
      const parallelRedundancy = str('redundancy', 'none');
      const effectiveHop =
        parallelRedundancy === 'active-active' ? 1 - (1 - perServiceSla) ** 2 : perServiceSla;
      const composite = effectiveHop ** hopCount;
      const downMinutesYear = ((1 - composite) * 525600).toFixed(1);
      return {
        metrics: [
          {
            label: 'Composite SLA',
            value: `${(composite * 100).toFixed(4)}%`,
            sub: `${hopCount} serial critical dependencies`,
          },
          {
            label: 'Allowed Downtime / Year',
            value: `${downMinutesYear} min/yr`,
            sub: `${(Number(downMinutesYear) / 12).toFixed(1)} min/month`,
          },
          {
            label: 'Topology Mode',
            value: parallelRedundancy,
            sub:
              parallelRedundancy === 'active-active'
                ? 'Quadratic failure reduction'
                : 'Every hop multiplies risk',
          },
        ],
        bars: [
          {
            label: 'Availability',
            ratio: Math.max(0.05, (composite - 0.98) / 0.02),
            ok: composite >= 0.999,
          },
          {
            label: 'Error budget burn',
            ratio: Math.min(1, Number(downMinutesYear) / 600),
            ok: Number(downMinutesYear) <= 52.6,
          },
        ],
      };
    },
    'go-slice-growth'(num) {
      const appends = num('appends', 20);
      let cap = num('initialCap', 0);
      let len = 0;
      let allocs = 0;
      let copied = 0;
      for (let i = 0; i < appends; i++) {
        if (len + 1 > cap) {
          const nextCap = cap === 0 ? 1 : cap < 1024 ? cap * 2 : Math.floor(cap * 1.25);
          copied += len;
          cap = nextCap;
          allocs += 1;
        }
        len += 1;
      }
      return {
        metrics: [
          {
            label: 'Final Slice Header',
            value: `len=${len}, cap=${cap}`,
            sub: `Slack slots: ${cap - len}`,
          },
          {
            label: 'Backing Reallocations',
            value: `${allocs} allocs`,
            sub:
              copied === 0
                ? 'No elements copied'
                : `${copied} ${copied === 1 ? 'element' : 'elements'} copied`,
          },
          {
            label: 'Slice Aliasing Risk',
            value: cap > len ? 'High (shared spare cap)' : 'Safe (next append allocates)',
            sub: 'Use s[:len:len] full-slice expr to isolate',
          },
        ],
        bars: [
          { label: 'Capacity utilization', ratio: cap ? len / cap : 0, ok: true },
          { label: 'Realloc overhead', ratio: Math.min(1, allocs / 8), ok: allocs <= 2 },
        ],
      };
    },
    'java-memory-layout'(num, str) {
      const count = num('count', 10000);
      const kind = str('container', 'int-array');
      const bytesMap = {
        'int-array': 16 + count * 4,
        'integer-list': 24 + count * (4 + 16),
        'linked-list': 24 + count * (24 + 16),
        'array-deque': 24 + Math.pow(2, Math.ceil(Math.log2(Math.max(16, count)))) * 4 + count * 16,
      };
      const bytes = bytesMap[kind] || bytesMap['int-array'];
      const ratio = (bytes / bytesMap['int-array']).toFixed(1);
      return {
        metrics: [
          {
            label: 'Total Heap Footprint',
            value: `${(bytes / 1024).toFixed(1)} KB`,
            sub: `${bytes.toLocaleString()} bytes for ${count.toLocaleString()} ints`,
          },
          {
            label: 'Overhead vs int[]',
            value: `${ratio}x memory`,
            sub:
              kind === 'int-array'
                ? 'Contiguous unboxed primitives'
                : 'Includes 12–16B object headers + refs',
          },
          {
            label: 'Integer Cache [-128..127]',
            value: kind === 'int-array' ? 'N/A (unboxed)' : 'Active only via valueOf',
            sub: 'Always compare boxed values with .equals()',
          },
        ],
        bars: Object.entries(bytesMap).map(([label, b]) => ({
          label,
          ratio: Math.min(1, b / bytesMap['linked-list']),
          ok: b <= bytesMap['integer-list'],
        })),
      };
    },
    'math-calculus-plotter'(num, str) {
      const fnName = str('fn', 'x2');
      const x0 = num('x0', 1);
      const h = num('h', 0.5);
      const rects = Math.max(2, num('riemannN', 8));
      const fns = {
        x2: { f: (x) => x * x, df: (x) => 2 * x, label: 'f(x) = x²' },
        sin: { f: (x) => Math.sin(x) * 2, df: (x) => Math.cos(x) * 2, label: 'f(x) = 2 sin(x)' },
        cubic: {
          f: (x) => 0.25 * x ** 3 - x,
          df: (x) => 0.75 * x * x - 1,
          label: 'f(x) = 0.25x³ - x',
        },
      };
      const chosen = fns[fnName] || fns.x2;
      const secant = (chosen.f(x0 + h) - chosen.f(x0)) / (h || 0.0001);
      const exact = chosen.df(x0);
      let riemann = 0;
      const a = 0;
      const b = 2;
      const dx = (b - a) / rects;
      for (let i = 0; i < rects; i++) riemann += chosen.f(a + (i + 0.5) * dx) * dx;
      return {
        plot: { fn: chosen.f, x0, h, secant, exact, rects, a, b, label: chosen.label },
        metrics: [
          { label: 'Secant Slope Δy/Δx', value: secant.toFixed(4), sub: `h = ${h}` },
          {
            label: "Exact Derivative f'(x₀)",
            value: exact.toFixed(4),
            sub: `|error| = ${Math.abs(secant - exact).toFixed(4)}`,
          },
          {
            label: `Midpoint Riemann [0,2] (${rects} bars)`,
            value: riemann.toFixed(4),
            sub: `Δx = ${dx.toFixed(3)}`,
          },
        ],
        bars: [],
      };
    },
    'python-container-cost'(num) {
      const n = num('items', 5000);
      const frontOps = num('frontPops', 1000);
      const lookups = num('lookups', 2000);
      const listSteps = frontOps * (n / 2) + lookups * (n / 2);
      const dequeSetSteps = frontOps + lookups;
      const speedup = Math.max(1, Math.round(listSteps / Math.max(1, dequeSetSteps)));
      return {
        metrics: [
          {
            label: 'list.pop(0) + `x in list`',
            value: `${Math.round(listSteps).toLocaleString()} ops`,
            sub: 'O(N) pointer memmove + linear scan',
          },
          {
            label: 'deque.popleft() + `x in set`',
            value: `${dequeSetSteps.toLocaleString()} ops`,
            sub: 'O(1) doubly-linked block + hash table',
          },
          {
            label: 'Algorithmic Speedup',
            value: `${speedup.toLocaleString()}x faster`,
            sub: speedup > 50 ? 'Critical bottleneck eliminated' : 'Small-N regime',
          },
        ],
        bars: [
          { label: 'deque + set O(1)', ratio: 0.08, ok: true },
          {
            label: 'list O(N) shifts/scans',
            ratio: Math.min(1, Math.log10(listSteps + 1) / 8),
            ok: speedup < 20,
          },
        ],
      };
    },
  };

  function evaluateCalculator(spec, values) {
    const num = (k, fb = 0) => Number(values[k] ?? fb);
    const str = (k, fb = '') => String(values[k] ?? fb);
    const evaluator = CALCULATOR_EVALUATORS[spec.preset];
    return evaluator ? evaluator(num, str) : { metrics: [], bars: [] };
  }

  // === 70-workbench.js ===
  // --- 11. Bespoke Subject Workbench Renderer ---
  const wbMount = document.querySelector('[data-workbench-mount]');
  if (wbMount && courseData?.toolkit) {
    const tk = courseData.toolkit;
    let activeTab = location.hash.replace('#', '') || 'decision';

    const WORKBENCH_TABS = {
      decision() {
        const tree = tk.decisionTree;
        let path = [tree.rootId];
        const paintTree = () => {
          const currentId = path[path.length - 1];
          const node = tree.nodes[currentId];
          wbMount.innerHTML = `<section class="tool-panel">
            <div class="roadmap-head"><h2>${esc(tree.title)}</h2>
              ${path.length > 1 ? '<button type="button" class="suite-btn" data-dt-reset>↺ Start over</button>' : ''}
            </div>
            <p>${esc(tree.summary)}</p>
            <div class="dt-card">
              <h3>${esc(node.prompt)}</h3>
              ${node.context ? `<p class="muted">${esc(node.context)}</p>` : ''}
              <div class="stack-list">
                ${node.options
                  .map(
                    (opt, idx) =>
                      `<button type="button" class="dt-option" data-dt-opt="${idx}">${esc(opt.label)}</button>`,
                  )
                  .join('')}
              </div>
            </div>
            <div data-dt-result></div>
          </section>`;
          wbMount.querySelector('[data-dt-reset]')?.addEventListener('click', () => {
            path = [tree.rootId];
            paintTree();
          });
          for (const btn of wbMount.querySelectorAll('[data-dt-opt]')) {
            btn.addEventListener('click', () => {
              const opt = node.options[Number(btn.dataset.dtOpt)];
              if (opt.nextId && tree.nodes[opt.nextId]) {
                path.push(opt.nextId);
                paintTree();
              } else if (opt.result) {
                const res = opt.result;
                wbMount.querySelector('[data-dt-result]').innerHTML = `<aside class="stat-callout">
                  <strong>Recommended: ${esc(res.title)}</strong>
                  ${res.complexity ? ` <small class="badge">${esc(res.complexity)}</small>` : ''}
                  <p>${esc(res.recommendation)}</p>
                  ${res.snippet ? `<pre><code>${esc(res.snippet)}</code></pre>` : ''}
                  ${
                    res.itemIds?.length
                      ? `<p>${res.itemIds.map((id) => `<a href="items/${esc(id)}.html">Study ${esc(id)} →</a>`).join(' · ')}</p>`
                      : ''
                  }
                </aside>`;
              }
            });
          }
        };
        paintTree();
      },

      calculators() {
        wbMount.innerHTML = tk.calculators
          .map(
            (calc, ci) => `<section class="tool-panel" data-calc-idx="${ci}">
            <h2>${esc(calc.title)}</h2>
            <p>${esc(calc.summary)}</p>
            <div class="control-grid">
              ${calc.inputs
                .map((inp) => {
                  if (inp.kind === 'select') {
                    return `<label>${esc(inp.label)}<select data-calc-input="${esc(inp.id)}">${(
                      inp.options ?? []
                    )
                      .map(
                        (o) =>
                          `<option value="${esc(o.value)}"${String(o.value) === String(inp.defaultValue) ? ' selected' : ''}>${esc(o.label)}</option>`,
                      )
                      .join('')}</select></label>`;
                  }
                  const safeKind =
                    inp.kind === 'range' || inp.kind === 'number' ? inp.kind : 'range';
                  const safeMin = Number.isFinite(Number(inp.min)) ? Number(inp.min) : 0;
                  const safeMax = Number.isFinite(Number(inp.max)) ? Number(inp.max) : 100;
                  const safeStep = Number.isFinite(Number(inp.step)) ? Number(inp.step) : 1;
                  return `<label>${esc(inp.label)} <strong data-calc-val="${esc(inp.id)}">${esc(inp.defaultValue)}${esc(inp.unit ?? '')}</strong>
                    <input type="${safeKind}" data-calc-input="${esc(inp.id)}" min="${safeMin}" max="${safeMax}" step="${safeStep}" value="${esc(inp.defaultValue)}"></label>`;
                })
                .join('')}
            </div>
            <div class="cards" data-calc-metrics></div>
            <div class="stack-list" data-calc-bars></div>
            ${calc.preset === 'math-calculus-plotter' ? '<canvas width="660" height="300" class="calc-canvas" data-calc-canvas></canvas>' : ''}
            ${calc.notes?.length ? `<ul>${calc.notes.map((n) => `<li><small>${esc(n)}</small></li>`).join('')}</ul>` : ''}
          </section>`,
          )
          .join('');

        tk.calculators.forEach((calc, ci) => {
          const panel = wbMount.querySelector(`[data-calc-idx="${ci}"]`);
          const update = () => {
            const vals = {};
            for (const el of panel.querySelectorAll('[data-calc-input]')) {
              const key = el.dataset.calcInput;
              vals[key] = el.value;
              const badge = panel.querySelector(`[data-calc-val="${key}"]`);
              const specInput = calc.inputs.find((i) => i.id === key);
              if (badge) badge.textContent = `${el.value}${specInput?.unit ?? ''}`;
            }
            const result = evaluateCalculator(calc, vals);
            panel.querySelector('[data-calc-metrics]').innerHTML = result.metrics
              .map(
                (m) =>
                  `<article><strong>${esc(m.label)}</strong><p class="metric-big">${esc(m.value)}</p><small class="muted">${esc(m.sub)}</small></article>`,
              )
              .join('');
            panel.querySelector('[data-calc-bars]').innerHTML = result.bars
              .map(
                (b) =>
                  `<div class="bar-row"><small>${esc(b.label)}</small><div class="meter-track"><div class="meter-fill ${b.ok ? '' : 'warn'}" style="width:${Math.round(b.ratio * 100)}%"></div></div></div>`,
              )
              .join('');
            const plotCanvas = panel.querySelector('[data-calc-canvas]');
            if (plotCanvas && result.plot) drawCalculusPlotCanvas(plotCanvas, result.plot);
          };
          panel.querySelector('[data-calc-canvas]')?.addEventListener('redraw', update);
          for (const el of panel.querySelectorAll('[data-calc-input]')) {
            el.addEventListener('input', update);
            el.addEventListener('change', update);
          }
          update();
        });
      },

      matrices() {
        wbMount.innerHTML = tk.comparisonMatrices
          .map(
            (mat, mi) => `<section class="tool-panel" data-mat-idx="${mi}">
            <h2>${esc(mat.title)}</h2>
            <p>${esc(mat.summary)}</p>
            <input type="search" data-mat-filter placeholder="Filter rows by structure, complexity, or use case…">
            <table><thead><tr><th>Option</th><th>Category</th>${mat.columns.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Engineering Takeaway</th></tr></thead>
            <tbody>${mat.rows
              .map(
                (
                  r,
                ) => `<tr data-mat-row="${esc(`${r.name} ${r.category} ${r.values.join(' ')} ${r.takeaway}`.toLowerCase())}">
                <td><strong>${esc(r.name)}</strong></td>
                <td><small class="badge">${esc(r.category)}</small></td>
                ${r.values.map((v) => `<td><code>${esc(v)}</code></td>`).join('')}
                <td>${esc(r.takeaway)}</td>
              </tr>`,
              )
              .join('')}</tbody></table>
          </section>`,
          )
          .join('');
        for (const panel of wbMount.querySelectorAll('[data-mat-idx]')) {
          const inp = panel.querySelector('[data-mat-filter]');
          const rows = [...panel.querySelectorAll('[data-mat-row]')];
          inp?.addEventListener('input', () => {
            const q = inp.value.trim().toLowerCase();
            rows.forEach((r) => {
              r.hidden = Boolean(q) && !r.dataset.matRow.includes(q);
            });
          });
        }
      },

      idioms() {
        wbMount.innerHTML = tk.idiomTranslators
          .map(
            (tr) => `<section class="tool-panel">
            <h2>${esc(tr.title)}</h2>
            <p>${esc(tr.summary)}</p>
            <div class="stack-list">${tr.pairs
              .map(
                (pair) => `<article class="idiom-card">
                <div class="roadmap-head"><strong>${esc(pair.title)}</strong><small class="badge">${esc(pair.category)}${pair.metric ? ` · ${esc(pair.metric)}` : ''}</small></div>
                <div class="example">
                  <div><h3>${esc(tr.beforeLabel)}</h3><pre><code>${esc(pair.beforeCode)}</code></pre></div>
                  <div><h3>${esc(tr.afterLabel)}</h3><pre><code>${esc(pair.afterCode)}</code></pre></div>
                </div>
                <p>${esc(pair.whyItMatters)}</p>
              </article>`,
              )
              .join('')}</div>
          </section>`,
          )
          .join('');
      },

      memory() {
        wbMount.innerHTML = tk.memoryInspectors
          .map(
            (ins, ii) => `<section class="tool-panel" data-mem-idx="${ii}">
            <h2>${esc(ins.title)}</h2>
            <p>${esc(ins.summary)}</p>
            <div class="control-grid">
              <label>Scenario
                <select data-mem-scenario>${ins.scenarios.map((s, si) => `<option value="${si}">${esc(s.title)}</option>`).join('')}</select>
              </label>
            </div>
            <pre><code data-mem-code></code></pre>
            <div class="item-study-row">
              <button type="button" class="suite-btn" data-mem-prev>← Prev step</button>
              <button type="button" class="suite-btn primary" data-mem-next>Next step →</button>
              <strong data-mem-step-label></strong>
            </div>
            <p data-mem-explain></p>
            <div class="example">
              <div><h3>Stack / Pointers</h3><div data-mem-stack class="stack-list"></div></div>
              <div><h3>Heap / Backing State</h3><div data-mem-heap class="stack-list"></div></div>
            </div>
          </section>`,
          )
          .join('');

        tk.memoryInspectors.forEach((ins, ii) => {
          const panel = wbMount.querySelector(`[data-mem-idx="${ii}"]`);
          const sel = panel.querySelector('[data-mem-scenario]');
          let stepIdx = 0;
          const paint = () => {
            const sc = ins.scenarios[Number(sel.value)] || ins.scenarios[0];
            stepIdx = Math.max(0, Math.min(sc.steps.length - 1, stepIdx));
            const st = sc.steps[stepIdx];
            panel.querySelector('[data-mem-code]').textContent = sc.code;
            panel.querySelector('[data-mem-step-label]').textContent =
              `Step ${stepIdx + 1}/${sc.steps.length}: ${st.label}`;
            panel.querySelector('[data-mem-explain]').textContent = st.explanation;
            panel.querySelector('[data-mem-stack]').innerHTML = st.stack
              .map(
                (v) =>
                  `<article><code>${esc(v.name)} = ${esc(v.value)}</code>${v.targetId ? ` <small class="badge">→ ${esc(v.targetId)}</small>` : ''}</article>`,
              )
              .join('');
            panel.querySelector('[data-mem-heap]').innerHTML = st.heap
              .map(
                (h) =>
                  `<article><strong>${esc(h.id)} (${esc(h.kind)})</strong>${h.header ? ` <small>${esc(h.header)}</small>` : ''}<ul>${h.fields
                    .map(
                      (f) =>
                        `<li><code>${esc(f.label)}: ${esc(f.value)}</code>${f.highlight ? ' ★' : ''}</li>`,
                    )
                    .join('')}</ul></article>`,
              )
              .join('');
          };
          sel?.addEventListener('change', () => {
            stepIdx = 0;
            paint();
          });
          panel.querySelector('[data-mem-prev]')?.addEventListener('click', () => {
            stepIdx -= 1;
            paint();
          });
          panel.querySelector('[data-mem-next]')?.addEventListener('click', () => {
            stepIdx += 1;
            paint();
          });
          paint();
        });
      },

      clinic() {
        wbMount.innerHTML = tk.refactorClinics
          .map(
            (cl) => `<section class="tool-panel">
            <h2>${esc(cl.title)}</h2>
            <p>${esc(cl.summary)}</p>
            <div class="stack-list">${cl.drills
              .map(
                (d, di) => `<article class="exam-q" data-drill-id="${esc(d.id)}">
                <div class="roadmap-head"><strong>${di + 1}. ${esc(d.title)}</strong><small class="badge">${esc(d.category)}</small></div>
                <p><strong>Symptom:</strong> ${esc(d.symptom)}</p>
                <pre><code>${esc(d.buggyCode)}</code></pre>
                <p><strong>${esc(d.prompt)}</strong></p>
                ${d.choices
                  .map(
                    (c, ci) =>
                      `<button type="button" class="dt-option" data-drill-choice="${ci}" data-correct="${Boolean(c.correct)}" data-feedback="${esc(c.feedback)}" data-fixed="${esc(c.fixedCode ?? '')}">${esc(c.label)}</button>`,
                  )
                  .join('')}
                <div data-drill-feedback hidden></div>
              </article>`,
              )
              .join('')}</div>
          </section>`,
          )
          .join('');

        for (const card of wbMount.querySelectorAll('[data-drill-id]')) {
          const fb = card.querySelector('[data-drill-feedback]');
          for (const btn of card.querySelectorAll('[data-drill-choice]')) {
            btn.addEventListener('click', () => {
              const ok = btn.dataset.correct === 'true';
              card.dataset.graded = ok ? 'right' : 'wrong';
              fb.hidden = false;
              fb.innerHTML = `<p><strong>${ok ? '✓ Correct:' : '✗ Not quite:'}</strong> ${esc(btn.dataset.feedback)}</p>${
                btn.dataset.fixed ? `<pre><code>${esc(btn.dataset.fixed)}</code></pre>` : ''
              }`;
            });
          }
        }
      },

      reference() {
        wbMount.innerHTML = tk.referenceDecks
          .map(
            (deck) => `<section class="tool-panel">
            <h2>${esc(deck.title)}</h2>
            <p>${esc(deck.summary)}</p>
            <div class="cards">${deck.cards
              .map(
                (c) => `<article>
                <div class="roadmap-head"><strong>${esc(c.title)}</strong>${c.complexity ? `<small class="badge">${esc(c.complexity)}</small>` : ''}</div>
                ${c.signature ? `<pre><code>${esc(c.signature)}</code></pre>` : ''}
                <ul>${c.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
                ${c.gotcha ? `<p><small><strong>Gotcha:</strong> ${esc(c.gotcha)}</small></p>` : ''}
              </article>`,
              )
              .join('')}</div>
          </section>`,
          )
          .join('');
      },

      scenarios() {
        wbMount.innerHTML = `<section class="tool-panel">
          <h2>Production Architecture & Engineering Case Studies</h2>
          <div class="stack-list">${tk.realWorldScenarios
            .map(
              (sc) => `<article>
              <div class="roadmap-head"><strong>${esc(sc.title)}</strong><small class="badge">${esc(sc.system)} · ${esc(sc.domain)}</small></div>
              <p><strong>Production constraint:</strong> ${esc(sc.problem)}</p>
              <p><strong>Course concept applied (${esc(sc.courseConcept)}):</strong> ${esc(sc.architectureMove)}</p>
              <p><small>Impact metrics: ${sc.metrics.map((m) => `<code>${esc(m)}</code>`).join(' · ')}</small></p>
            </article>`,
            )
            .join('')}</div>
        </section>`;
      },
    };

    function drawCalculusPlotCanvas(plotCanvas, plot) {
      const ctx = plotCanvas.getContext('2d');
      const { width, height } = plotCanvas;
      ctx.clearRect(0, 0, width, height);
      const xMap = (v) => 45 + ((v + 3) / 6) * (width - 70);
      const yMap = (v) => height - 35 - ((v + 4) / 10) * (height - 60);
      ctx.strokeStyle = getComputedStyle(plotCanvas).color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xMap(-3), yMap(0));
      ctx.lineTo(xMap(3), yMap(0));
      ctx.moveTo(xMap(0), yMap(-4));
      ctx.lineTo(xMap(0), yMap(6));
      ctx.stroke();

      const { fn, x0, secant, rects, a, b } = plot;
      const dx = (b - a) / rects;
      ctx.fillStyle = 'rgba(54, 131, 94, 0.22)';
      for (let i = 0; i < rects; i++) {
        const xm = a + (i + 0.5) * dx;
        const yv = fn(xm);
        const rx = xMap(a + i * dx);
        const rw = xMap(a + (i + 1) * dx) - rx;
        const ry = Math.min(yMap(0), yMap(yv));
        const rh = Math.abs(yMap(0) - yMap(yv));
        ctx.fillRect(rx, ry, rw, rh);
      }

      const palette = scenePalette();
      ctx.strokeStyle = palette.blue;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let xv = -3; xv <= 3; xv += 0.05) {
        if (xv === -3) ctx.moveTo(xMap(xv), yMap(fn(xv)));
        else ctx.lineTo(xMap(xv), yMap(fn(xv)));
      }
      ctx.stroke();

      const y0 = fn(x0);
      ctx.strokeStyle = palette.pink;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(xMap(x0 - 1.2), yMap(y0 - secant * 1.2));
      ctx.lineTo(xMap(x0 + 1.2), yMap(y0 + secant * 1.2));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function renderWorkbench() {
      const tab = Object.hasOwn(WORKBENCH_TABS, activeTab) ? activeTab : 'decision';
      activeTab = tab;
      for (const btn of document.querySelectorAll('[data-wb-tab]')) {
        const selected = btn.dataset.wbTab === tab;
        btn.classList.toggle('active', selected);
        btn.setAttribute('aria-pressed', String(selected));
      }
      WORKBENCH_TABS[tab]();
    }

    for (const btn of document.querySelectorAll('[data-wb-tab]')) {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.wbTab;
        history.replaceState(null, '', `#${activeTab}`);
        renderWorkbench();
      });
    }
    renderWorkbench();
  }

  // === 80-palette-shortcuts.js ===
  // --- 12. Global Command Palette (⌘K / /) & Shortcuts Help (?) ---
  function resolveFromRoot(targetHref) {
    const assetLink =
      document.querySelector('link[href*="course.css"]')?.getAttribute('href') ||
      'assets/course.css';
    const rootPrefix = assetLink.replace(/assets\/course\.css$/, '');
    return `${rootPrefix}${targetHref}`;
  }

  let paletteDialog = null;
  function openPalette() {
    if (!courseData?.searchIndex?.length) {
      document.querySelector('#search')?.focus();
      return;
    }
    if (!paletteDialog) {
      paletteDialog = document.createElement('dialog');
      paletteDialog.className = 'suite-dialog';
      paletteDialog.innerHTML = `<div class="roadmap-head"><strong>Quick Jump across ${esc(courseData.courseTitle)}</strong><button type="button" class="suite-btn" data-close-dialog>Esc</button></div>
        <input type="search" data-palette-input placeholder="Search topics, lessons, problems, glossary, workbench…">
        <ul class="palette-results" data-palette-list></ul>`;
      document.body.append(paletteDialog);
      paletteDialog
        .querySelector('[data-close-dialog]')
        ?.addEventListener('click', () => paletteDialog.close());
      const inp = paletteDialog.querySelector('[data-palette-input]');
      const listEl = paletteDialog.querySelector('[data-palette-list]');
      const paintResults = () => {
        const q = inp.value.trim().toLowerCase();
        const matches = courseData.searchIndex
          .filter(
            (entry) =>
              !q ||
              `${entry.title} ${entry.summary ?? ''} ${entry.keywords ?? ''} ${entry.topicTitle ?? ''}`
                .toLowerCase()
                .includes(q),
          )
          .slice(0, 20);
        listEl.innerHTML = matches
          .map(
            (m) =>
              `<li><a href="${esc(resolveFromRoot(m.href))}"><strong>${esc(m.title)}</strong> <small class="badge">${esc(m.kind)} · ${esc(m.topicTitle)}</small></a></li>`,
          )
          .join('');
      };
      inp.addEventListener('input', paintResults);
      paintResults();
    }
    paletteDialog.showModal();
    paletteDialog.querySelector('[data-palette-input]')?.focus();
  }

  let shortcutsDialog = null;
  function openShortcuts() {
    if (!shortcutsDialog) {
      shortcutsDialog = document.createElement('dialog');
      shortcutsDialog.className = 'suite-dialog';
      shortcutsDialog.innerHTML = `<div class="roadmap-head"><strong>Keyboard Shortcuts</strong><button type="button" class="suite-btn" data-close-sc>Close</button></div>
        <ul>
          <li><code>⌘K</code> / <code>Ctrl+K</code> or <code>/</code> — Open quick jump search</li>
          <li><code>[</code> / <code>]</code> — Previous / Next course item</li>
          <li><code>Space</code> — Flip active flashcard</li>
          <li><code>1</code>–<code>4</code> — Rate flashcard recall (Again / Hard / Good / Easy)</li>
          <li><code>?</code> — Show this shortcut guide</li>
        </ul>`;
      document.body.append(shortcutsDialog);
      shortcutsDialog
        .querySelector('[data-close-sc]')
        ?.addEventListener('click', () => shortcutsDialog.close());
    }
    shortcutsDialog.showModal();
  }

  for (const btn of document.querySelectorAll('[data-open-palette]'))
    btn.addEventListener('click', openPalette);
  for (const btn of document.querySelectorAll('[data-open-shortcuts]'))
    btn.addEventListener('click', openShortcuts);

  for (const navigation of document.querySelectorAll('.suite-bar > .suite-nav')) {
    const current = navigation.querySelector('[aria-current="page"]');
    if (!current || !navigation.clientWidth) continue;
    const area = navigation.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.left < area.left) navigation.scrollLeft += item.left - area.left;
    else if (item.right > area.right) navigation.scrollLeft += item.right - area.right;
  }

  for (const menu of document.querySelectorAll('.suite-menu')) {
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector('summary')?.focus();
    });
  }

  document.addEventListener('keydown', (e) => {
    const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPalette();
      return;
    }
    if (inField) return;
    if (e.key === '/') {
      e.preventDefault();
      openPalette();
    } else if (e.key === '?') {
      e.preventDefault();
      openShortcuts();
    } else if (e.key === '[') {
      document.querySelector('[data-prev-item]')?.click();
    } else if (e.key === ']') {
      document.querySelector('[data-next-item]')?.click();
    }
  });
})();
