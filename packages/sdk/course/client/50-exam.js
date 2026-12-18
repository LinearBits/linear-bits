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
