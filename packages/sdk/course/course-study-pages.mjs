import { posix } from 'node:path';
import { escapeHtml, inline } from './course-review-content.mjs';
import { formatCheatSheetMarkdown } from './course-study-formatters.mjs';

function rel(fromPath, toPath) {
  return escapeHtml(posix.relative(posix.dirname(fromPath), toPath));
}

export function safeJsonScript(data) {
  return JSON.stringify(data).replaceAll('</', '<\\/').replaceAll('<!--', '<\\!--');
}

export function studyThemeHead(courseId) {
  return `<meta name="color-scheme" content="light dark">
<script data-course-theme-id="${escapeHtml(courseId)}">
  try {
    const key = 'linearbits:course-study:' + document.currentScript.dataset.courseThemeId;
    const base = JSON.parse(localStorage.getItem(key)) || {};
    const entry = key + ':entry:' + (base.revision || '') + ':' + JSON.stringify(['theme', '']);
    const theme = JSON.parse(localStorage.getItem(entry)) ?? base.theme;
    if (['light', 'dark', 'calm'].includes(theme)) document.documentElement.dataset.theme = theme;
  } catch {}
</script>`;
}

export function buildCourseDataAsset(studyData) {
  return `window.__LINEAR_COURSE_DATA__ = ${safeJsonScript(studyData)};\n`;
}

const STUDY_LINK_ICONS = {
  syllabus: 'M3 5h1m5 0h12M3 12h1m5 0h12M3 19h1m5 0h12',
  roadmap: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M7 17l3-7 7-3-3 7z',
  flashcards: 'M3 8h16v13H3zM6 4h16v14M7 13h8M7 17h4',
  exam: 'M5 3h14v18H5zM8 12l3 3 5-6',
  cheatsheet: 'M5 2h10l4 4v16H5zM14 2v5h5M9 11h6M9 15h6M9 19h3',
  glossary: 'M3 4q5-2 9 1 4-3 9-1v16q-5-2-9 1-4-3-9-1zM12 5v16',
  bugs: 'M6 10h12v5a6 6 0 0 1-12 0zM8 10V8a4 4 0 0 1 8 0v2M8 5 6 3m10 2 2-2M2 14h4m12 0h4M3 7l3 3m12 0 3-3M3 21l4-4m10 0 4 4M12 14v7',
  labs: 'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
  workbench: 'M2 4h20v16H2zM2 9h20M9 9v11',
};

export function studySuiteBar(fromPath, studyData, active = '') {
  const navPages = [
    ['index.html', 'Syllabus', 'syllabus'],
    ['roadmap.html', 'Roadmap', 'roadmap'],
    ['flashcards.html', `Flashcards (${studyData.stats.flashcards})`, 'flashcards'],
    ['exam.html', `Mock Exam (${studyData.stats.examQuestions})`, 'exam'],
    ['cheatsheet.html', 'Cheat Sheet', 'cheatsheet'],
    ['glossary.html', `Glossary (${studyData.stats.glossaryTerms})`, 'glossary'],
    ...(studyData.stats.bugDrills > 0
      ? [['bugs.html', `Bug Clinic (${studyData.stats.bugDrills})`, 'bugs']]
      : []),
    ...(studyData.stats.labs > 0
      ? [['labs.html', `Code Labs (${studyData.stats.labs})`, 'labs']]
      : []),
    ...(studyData.toolkit ? [['workbench.html', 'Workbench', 'workbench']] : []),
  ];

  const links = navPages
    .map(([target, label, key]) => {
      const current =
        key === active ? ' aria-current="page" class="suite-link active"' : ' class="suite-link"';
      const icon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STUDY_LINK_ICONS[key]}"></path></svg>`;
      return `<a href="${rel(fromPath, target)}"${current}>${icon}${escapeHtml(label)}</a>`;
    })
    .join('');
  const navigation = `<nav class="suite-nav" aria-label="Course study tools">${links}</nav>`;

  return `<div class="suite-bar" data-course-id="${escapeHtml(studyData.courseId)}">
    ${navigation}
    <details class="suite-menu">
      <summary>Study tools</summary>
      ${navigation}
    </details>
    <div class="suite-actions">
      <button type="button" class="suite-btn" data-open-palette title="Quick jump (Cmd/Ctrl+K)">Search<span class="suite-shortcut-key" aria-hidden="true"> ⌘K</span></button>
      <button type="button" class="suite-btn" data-cycle-theme title="Switch theme" aria-label="Switch theme, Auto"><span data-theme-label>Theme</span><span class="suite-theme-icon" aria-hidden="true">◐</span></button>
      <button type="button" class="suite-btn" data-open-shortcuts title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
    </div>
    <small class="suite-progress" data-progress-pill>0% mastered</small>
  </div>`;
}

export function itemStudyWidget(fromPath, itemId, itemKind, studyData) {
  const idx = studyData.orderedItems.findIndex((entry) => entry.id === itemId);
  const prev = idx > 0 ? studyData.orderedItems[idx - 1] : null;
  const next =
    idx >= 0 && idx < studyData.orderedItems.length - 1 ? studyData.orderedItems[idx + 1] : null;
  return `<div class="item-study-controls" data-item-controls="${escapeHtml(itemId)}" data-item-kind="${escapeHtml(itemKind)}">
    <div class="item-study-row">
      <button type="button" class="suite-btn" data-toggle-done="${escapeHtml(itemId)}">Mark completed</button>
      <button type="button" class="suite-btn" data-toggle-bookmark="${escapeHtml(itemId)}">Bookmark</button>
      <button type="button" class="suite-btn" data-toggle-notes="${escapeHtml(itemId)}">Personal notes</button>
    </div>
    <div class="item-notes-drawer" data-notes-drawer="${escapeHtml(itemId)}" hidden>
      <label for="note-${escapeHtml(itemId)}">Saved locally in this browser for ${escapeHtml(studyData.courseTitle)}</label>
      <textarea id="note-${escapeHtml(itemId)}" rows="4" data-note-input="${escapeHtml(itemId)}" placeholder="Write key invariants, edge cases, or reminders…"></textarea>
    </div>
    ${
      prev || next
        ? `<nav class="item-seq-nav" aria-label="Course sequence">
      ${prev ? `<a data-prev-item href="${rel(fromPath, prev.href)}">← ${escapeHtml(prev.title)}</a>` : '<small></small>'}
      ${next ? `<a data-next-item href="${rel(fromPath, next.href)}">${escapeHtml(next.title)} →</a>` : '<small></small>'}
    </nav>`
        : ''
    }
  </div>`;
}

function renderRoadmapPage(studyData, math) {
  const roadmapRows = studyData.roadmap
    .map(
      (unit, index) => `<article class="roadmap-card" data-roadmap-topic="${escapeHtml(unit.id)}">
      <div class="roadmap-head">
        <strong>${index + 1}. <a href="${rel('roadmap.html', unit.href)}">${escapeHtml(unit.title)}</a></strong>
        <small>${unit.estimatedMinutes} min · ${unit.lessonCount} lessons · ${unit.problemCount} practice · ${unit.checkpointCount} checks</small>
      </div>
      ${unit.summary ? `<p>${inline(unit.summary, math)}</p>` : ''}
      <div class="meter-track"><div class="meter-fill" data-topic-meter="${escapeHtml(unit.id)}" style="width:0%"></div></div>
    </article>`,
    )
    .join('');

  return `<header>${studySuiteBar('roadmap.html', studyData, 'roadmap')}
      <h1>${escapeHtml(studyData.courseTitle)} · Study Roadmap</h1>
      <p>Plan your daily pace, track completion across ${studyData.stats.topics} topics (${studyData.stats.estimatedMinutes} total minutes), and export or restore local progress.</p>
    </header>
    <section class="tool-panel" data-pace-planner data-total-minutes="${studyData.stats.estimatedMinutes}">
      <h2>Daily Study-Pace Calculator</h2>
      <div class="control-grid">
        <label>Minutes per day
          <input type="range" min="15" max="180" step="15" value="45" data-pace-minutes>
          <strong data-pace-minutes-label>45 min/day</strong>
        </label>
        <label>Days per week
          <select data-pace-days>
            <option value="3">3 days / week</option>
            <option value="5" selected>5 days / week</option>
            <option value="7">7 days / week</option>
          </select>
        </label>
      </div>
      <p class="stat-callout" data-pace-output>At 45 min/day (5 days/week), you finish in ${Math.max(1, Math.ceil(studyData.stats.estimatedMinutes / 45))} study sessions (~${Math.max(1, Math.ceil(studyData.stats.estimatedMinutes / (45 * 5)))} weeks).</p>
      <div class="item-study-row">
        <button type="button" class="suite-btn" data-export-progress>Export progress JSON</button>
        <button type="button" class="suite-btn" data-reset-progress>Reset local progress</button>
      </div>
    </section>
    <section><h2>Topic Sequence & Mastery</h2><div class="stack-list">${roadmapRows}</div></section>`;
}

function renderFlashcardsPage(studyData, topicOptions) {
  const categoryOptions = [...new Set(studyData.flashcards.map((c) => c.category))]
    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
    .join('');

  return `<header>${studySuiteBar('flashcards.html', studyData, 'flashcards')}
      <h1>Active-Recall Flashcards</h1>
      <p>${studyData.stats.flashcards} cards synthesized from definitions, code anatomy, mistake-and-fix comics, and pattern cues. Press <code>Space</code> to flip and <code>1</code>–<code>4</code> to schedule recall.</p>
    </header>
    <section class="tool-panel" data-flashcard-app>
      <div class="control-grid">
        <label>Topic
          <select data-fc-topic><option value="all">All topics</option>${topicOptions}</select>
        </label>
        <label>Card type
          <select data-fc-category><option value="all">All card types</option>${categoryOptions}</select>
        </label>
        <label>Queue filter
          <select data-fc-queue>
            <option value="all">All cards</option>
            <option value="due">Due or unreviewed</option>
            <option value="hard">Needs review (Again/Hard)</option>
          </select>
        </label>
      </div>
      <div class="item-study-row">
        <button type="button" class="suite-btn" data-fc-shuffle>Shuffle deck</button>
        <button type="button" class="suite-btn" data-fc-download-anki>Download Anki TSV</button>
        <small data-fc-status>Card 1 of ${studyData.stats.flashcards}</small>
      </div>
      <article class="flashcard-stage" data-fc-card tabindex="0">
        <small class="badge" data-fc-meta></small>
        <div class="fc-face" data-fc-front></div>
        <div class="fc-face fc-back" data-fc-back hidden></div>
        <p class="muted" data-fc-hint hidden></p>
      </article>
      <div class="item-study-row">
        <button type="button" class="suite-btn" data-fc-prev>← Prev</button>
        <button type="button" class="suite-btn primary" data-fc-flip>Flip card (Space)</button>
        <button type="button" class="suite-btn" data-fc-show-hint>Hint</button>
        <button type="button" class="suite-btn" data-fc-next>Next →</button>
      </div>
      <div class="item-study-row" data-fc-ratings hidden>
        <button type="button" class="suite-btn tone-red" data-fc-rate="again">1 · Again</button>
        <button type="button" class="suite-btn tone-orange" data-fc-rate="hard">2 · Hard</button>
        <button type="button" class="suite-btn tone-blue" data-fc-rate="good">3 · Good</button>
        <button type="button" class="suite-btn tone-green" data-fc-rate="easy">4 · Easy</button>
      </div>
    </section>`;
}

function renderExamPage(studyData, topicOptions) {
  return `<header>${studySuiteBar('exam.html', studyData, 'exam')}
      <h1>Mock Assessment Simulator</h1>
      <p>Draw a randomized exam from ${studyData.stats.examQuestions} checkpoint, quest, and lesson questions with optional countdown timing and per-topic diagnostics.</p>
    </header>
    <section class="tool-panel" data-exam-app>
      <div class="control-grid">
        <label>Topic scope
          <select data-exam-topic><option value="all">All topics (comprehensive)</option>${topicOptions}</select>
        </label>
        <label>Question count
          <select data-exam-count>
            <option value="10" selected>10 questions</option>
            <option value="20">20 questions</option>
            <option value="30">30 questions</option>
          </select>
        </label>
        <label>Timer
          <select data-exam-timer>
            <option value="0">Untimed</option>
            <option value="10">10 minutes</option>
            <option value="20" selected>20 minutes</option>
            <option value="30">30 minutes</option>
          </select>
        </label>
      </div>
      <div class="item-study-row">
        <button type="button" class="suite-btn primary" data-exam-start>Start new mock exam</button>
        <button type="button" class="suite-btn" data-exam-retry-missed hidden>Retry missed questions</button>
        <strong data-exam-clock></strong>
      </div>
      <div data-exam-summary hidden></div>
      <div data-exam-questions class="stack-list"></div>
      <div class="item-study-row" data-exam-actions hidden>
        <button type="button" class="suite-btn primary" data-exam-submit>Grade mock exam</button>
      </div>
    </section>`;
}

function renderCheatsheetPage(studyData, math) {
  const cheatMarkdown = formatCheatSheetMarkdown(studyData);
  const cheatHtml = studyData.cheatsheet.sections
    .map(
      (sec) => `<section class="cheat-section">
      <h2><a href="${rel('cheatsheet.html', sec.topicHref)}">${escapeHtml(sec.topicTitle)}</a></h2>
      ${sec.summary ? `<p>${inline(sec.summary, math)}</p>` : ''}
      ${
        sec.definitions.length
          ? `<div class="cards">${sec.definitions
              .map(
                (d) => `<article>
              <strong><a href="${rel('cheatsheet.html', d.href)}">${escapeHtml(d.term)}</a></strong>
              <p>${inline(d.summary, math)}</p>
              ${d.examples.length ? `<p><small>${d.examples.map((e) => `<code>${escapeHtml(e)}</code>`).join(' · ')}</small></p>` : ''}
            </article>`,
              )
              .join('')}</div>`
          : ''
      }
      ${
        sec.rules.length
          ? `<h3>Key Invariants</h3><ul>${sec.rules
              .map(
                (r) =>
                  `<li>${inline(r.text, math)} <small>(<a href="${rel('cheatsheet.html', r.href)}">${escapeHtml(r.lessonTitle)}</a>)</small></li>`,
              )
              .join('')}</ul>`
          : ''
      }
    </section>`,
    )
    .join('');

  const refDecksHtml = (studyData.cheatsheet.referenceDecks ?? [])
    .map(
      (deck) => `<section class="cheat-section">
      <h2>${escapeHtml(deck.title)}</h2>
      <p>${escapeHtml(deck.summary)}</p>
      <div class="cards">${(deck.cards ?? [])
        .map(
          (card) => `<article>
          <strong>${escapeHtml(card.title)}</strong>
          ${card.complexity ? ` <small class="badge">${escapeHtml(card.complexity)}</small>` : ''}
          ${card.signature ? `<pre><code>${escapeHtml(card.signature)}</code></pre>` : ''}
          <ul>${(card.rules ?? []).map((r) => `<li>${inline(r, math)}</li>`).join('')}</ul>
          ${card.gotcha ? `<p><small><strong>Gotcha:</strong> ${inline(card.gotcha, math)}</small></p>` : ''}
        </article>`,
        )
        .join('')}</div>
    </section>`,
    )
    .join('');

  return `<header>${studySuiteBar('cheatsheet.html', studyData, 'cheatsheet')}
      <h1>${escapeHtml(studyData.courseTitle)} · Master Cheat Sheet</h1>
      <p>Print-ready quick reference covering definitions, invariants, and domain rules across every chapter.</p>
      <div class="item-study-row no-print">
        <button type="button" class="suite-btn primary" data-print-page>Print / Save PDF</button>
        <button type="button" class="suite-btn" data-download-md="${escapeHtml(`${studyData.courseId}-cheatsheet.md`)}">Download Markdown (.md)</button>
      </div>
      <textarea hidden data-md-payload>${escapeHtml(cheatMarkdown)}</textarea>
    </header>
    ${refDecksHtml}
    ${cheatHtml}`;
}

function renderGlossaryPage(studyData, math) {
  const glossaryItems = studyData.glossary
    .map(
      (
        entry,
      ) => `<article class="glossary-item" id="term-${escapeHtml(entry.id)}" data-glossary-term="${escapeHtml(`${entry.term} ${entry.summary} ${entry.topicTitle}`.toLowerCase())}">
      <div class="roadmap-head">
        <strong><a href="${rel('glossary.html', entry.href)}">${escapeHtml(entry.term)}</a></strong>
        <small class="badge">${escapeHtml(entry.topicTitle)}</small>
      </div>
      <p>${inline(entry.summary, math)}</p>
      ${entry.examples.length ? `<p><small>Examples: ${entry.examples.map((ex) => `<code>${escapeHtml(ex)}</code>`).join(' · ')}</small></p>` : ''}
    </article>`,
    )
    .join('');

  return `<header>${studySuiteBar('glossary.html', studyData, 'glossary')}
      <h1>A–Z Concept Glossary</h1>
      <p>${studyData.glossary.length} indexed terms, keywords, and concrete code forms across ${escapeHtml(studyData.courseTitle)}.</p>
    </header>
    <label for="glossary-search">Filter glossary terms</label>
    <input type="search" id="glossary-search" data-glossary-filter autocomplete="off" placeholder="Type a keyword, concept, or topic…">
    <div class="stack-list">${glossaryItems}</div>`;
}

function renderBugClinicPage(studyData) {
  const bugHtml = studyData.bugDrills
    .map(
      (bug, index) => `<article class="bug-card" data-bug-card>
        <div class="roadmap-head">
          <strong>${index + 1}. ${escapeHtml(bug.title)}</strong>
          <small><a href="${rel('bugs.html', bug.href)}">${escapeHtml(bug.lessonTitle)}</a> · ${escapeHtml(bug.topicTitle)}</small>
        </div>
        <p>${escapeHtml(bug.buggyBubble)}</p>
        <pre><code>${escapeHtml(bug.buggyCode)}</code></pre>
        <p><small>Observed output: <code>${escapeHtml(bug.buggyOutput)}</code></small></p>
        <label>Diagnose the bug or write the fix before revealing:
          <input type="text" data-bug-guess placeholder="What went wrong and how do you fix it?">
        </label>
        <button type="button" class="suite-btn" data-bug-reveal>Reveal fix & invariant</button>
        <div class="bug-solution" data-bug-solution hidden>
          <p><strong>Fix:</strong> ${escapeHtml(bug.fixedBubble)}</p>
          <pre><code>${escapeHtml(bug.fixedCode)}</code></pre>
          <p><small>Verified output: <code>${escapeHtml(bug.fixedOutput)}</code></small></p>
        </div>
      </article>`,
    )
    .join('');

  return `<header>${studySuiteBar('bugs.html', studyData, 'bugs')}
        <h1>Mistake Clinic & Bug Hunt</h1>
        <p>Diagnose ${studyData.stats.bugDrills} real-world pitfalls and off-by-one/invariant traps before revealing the corrected implementation.</p>
      </header>
      <div class="stack-list">${bugHtml}</div>`;
}

function renderLabsPage(studyData) {
  const labsHtml = studyData.labsCatalog
    .map(
      (lab, idx) => `<article class="lab-card" data-lab-workbench>
        <div class="roadmap-head">
          <strong>${idx + 1}. <a href="${rel('labs.html', lab.href)}">${escapeHtml(lab.lessonTitle)}</a></strong>
          <small class="badge">${escapeHtml(lab.lang)} · ${escapeHtml(lab.topicTitle)}</small>
        </div>
        <p>${escapeHtml(lab.caption)}</p>
        <pre><code>${escapeHtml(lab.code)}</code></pre>
        ${lab.stdin ? `<p><small>Stdin: <code>${escapeHtml(lab.stdin)}</code></small></p>` : ''}
        ${lab.challenge ? `<p><strong>Challenge:</strong> ${escapeHtml(lab.challenge)}</p>` : ''}
        <div class="predict-box" data-predict-box data-expected="${escapeHtml(lab.expectedStdout)}">
          <label>Predict exact stdout before checking:
            <textarea rows="3" data-predict-input placeholder="Type expected program output…"></textarea>
          </label>
          <div class="item-study-row">
            <button type="button" class="suite-btn primary" data-predict-check>Check stdout</button>
            <button type="button" class="suite-btn" data-predict-reveal>Reveal expected output</button>
          </div>
          <p role="status" data-predict-status></p>
          <pre data-predict-expected hidden><code>${escapeHtml(lab.expectedStdout)}</code></pre>
        </div>
      </article>`,
    )
    .join('');

  return `<header>${studySuiteBar('labs.html', studyData, 'labs')}
        <h1>Predict-the-Output Lab Workbench</h1>
        <p>Trace ${studyData.stats.labs} runnable programs by hand, verify your exact stdout line-by-line, and practice deliberate code reading.</p>
      </header>
      <div class="stack-list">${labsHtml}</div>`;
}

function renderWorkbenchPage(studyData) {
  const tk = studyData.toolkit;
  return `<header>${studySuiteBar('workbench.html', studyData, 'workbench')}
        <h1>${escapeHtml(tk.title)}</h1>
        <p>${escapeHtml(tk.subtitle)}</p>
      </header>
      <nav class="suite-nav workbench-tabs" aria-label="Workbench tools">
        <button type="button" class="suite-btn active" data-wb-tab="decision">1. Decision Wizard</button>
        <button type="button" class="suite-btn" data-wb-tab="calculators">2. Interactive Simulators</button>
        <button type="button" class="suite-btn" data-wb-tab="matrices">3. Tradeoff Matrices</button>
        <button type="button" class="suite-btn" data-wb-tab="idioms">4. Idiom Comparator</button>
        <button type="button" class="suite-btn" data-wb-tab="memory">5. State & Memory Tracer</button>
        <button type="button" class="suite-btn" data-wb-tab="clinic">6. Refactoring Drills</button>
        <button type="button" class="suite-btn" data-wb-tab="reference">7. Quick-Reference Deck</button>
        <button type="button" class="suite-btn" data-wb-tab="scenarios">8. Production Case Studies</button>
      </nav>
      <div id="workbench-root" data-workbench-mount>
        <noscript><p>Enable JavaScript to interact with the ${escapeHtml(tk.title)} simulators.</p></noscript>
      </div>`;
}

export function buildStudySuitePages(studyData, { math } = {}) {
  const topicOptions = studyData.roadmap
    .map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`)
    .join('');

  const pages = new Map([
    ['roadmap.html', renderRoadmapPage(studyData, math)],
    ['flashcards.html', renderFlashcardsPage(studyData, topicOptions)],
    ['exam.html', renderExamPage(studyData, topicOptions)],
    ['cheatsheet.html', renderCheatsheetPage(studyData, math)],
    ['glossary.html', renderGlossaryPage(studyData, math)],
  ]);

  if (studyData.stats.bugDrills > 0) pages.set('bugs.html', renderBugClinicPage(studyData));
  if (studyData.stats.labs > 0) pages.set('labs.html', renderLabsPage(studyData));
  if (studyData.toolkit) pages.set('workbench.html', renderWorkbenchPage(studyData));

  return pages;
}
