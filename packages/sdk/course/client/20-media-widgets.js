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
