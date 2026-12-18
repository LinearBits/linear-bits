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
