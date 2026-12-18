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
