const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);

function safeLink(href) {
  try {
    return new URL(href).protocol === 'https:' ? escapeHtml(href) : '';
  } catch {
    return '';
  }
}

export function inline(text, renderMath) {
  const tokens =
    /(`[^`]+?`|\*\*[^*]+?\*\*|_[^_\n]+?_|==[^=]+?==|\[\[[a-z]+\|[^\]]+\]\]|\[[^\]]+\]\(https:\/\/[^)]+\)|\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  return String(text ?? '')
    .split(tokens)
    .map((part, index) => {
      if (index % 2 === 0) return escapeHtml(part);
      if (part.startsWith('$') && renderMath) {
        const delimiters = part.startsWith('$$') ? 2 : 1;
        return renderMath(part.slice(delimiters, -delimiters), delimiters === 2);
      }
      if (part.startsWith('`')) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      if (part.startsWith('**')) return `<strong>${inline(part.slice(2, -2), renderMath)}</strong>`;
      if (part.startsWith('_')) return `<em>${inline(part.slice(1, -1), renderMath)}</em>`;
      if (part.startsWith('==')) return `<mark>${inline(part.slice(2, -2), renderMath)}</mark>`;
      if (part.startsWith('[[')) {
        return `<mark>${inline(part.slice(part.indexOf('|') + 1, -2), renderMath)}</mark>`;
      }
      const link = /^\[([^\]]+)\]\((.+)\)$/.exec(part);
      const href = link && safeLink(link[2]);
      return href ? `<a href="${href}">${escapeHtml(link[1])}</a>` : escapeHtml(part);
    })
    .join('');
}

const code = (source) => `<pre><code>${escapeHtml(source)}</code></pre>`;
const paragraph = (body, math) => `<p>${inline(body, math)}</p>`;
const section = (title, content) => `<section><h2>${escapeHtml(title)}</h2>${content}</section>`;
const details = (title, content) =>
  `<details><summary>${escapeHtml(title)}</summary><div>${content}</div></details>`;

function list(items, math, ordered = false) {
  const tag = ordered ? 'ol' : 'ul';
  return `<${tag}>${items.map((item) => `<li>${inline(item, math)}</li>`).join('')}</${tag}>`;
}

function table(rows, { headings = false, math } = {}) {
  return `<table><tbody>${rows
    .map((row, index) => {
      const cell = headings && index === 0 ? 'th' : 'td';
      return `<tr>${row.map((value) => `<${cell}>${inline(value, math)}</${cell}>`).join('')}</tr>`;
    })
    .join('')}</tbody></table>`;
}

function example({ stdin, stdout }) {
  return `<div class="example">
    <div><h3>Input</h3>${code(stdin || 'No input')}</div>
    <div><h3>Output</h3>${code(stdout || 'No output')}</div>
  </div>`;
}

function lessonBlock(block, math) {
  switch (block.kind) {
    case 'heading': {
      const tag = block.level === 3 ? 'h3' : 'h2';
      return `<${tag}>${inline(block.text, math)}</${tag}>`;
    }
    case 'prose':
      return paragraph(block.text, math);
    case 'callout':
      return `<aside>${block.title ? `<strong>${escapeHtml(block.title)}</strong>` : ''}${paragraph(block.text, math)}</aside>`;
    case 'code':
      return `<figure>${block.caption ? `<figcaption>${inline(block.caption, math)}</figcaption>` : ''}
        ${code(block.code)}
        ${block.run ? details('Lab input and expected output', example({ stdin: block.run.stdin, stdout: block.run.expectedStdout })) : ''}
        ${block.run?.challenge ? paragraph(block.run.challenge, math) : ''}</figure>`;
    case 'list':
      return list(block.items, math, block.ordered);
    case 'steps':
      return `<ol>${block.steps.map((step) => `<li>${step.title ? `<strong>${inline(step.title, math)}</strong> ` : ''}${inline(step.caption, math)}</li>`).join('')}</ol>`;
    case 'keyPoints':
      return section('Key points', list(block.points, math));
    case 'divider':
      return '<hr>';
    case 'image':
      return `<figure><img src="${safeLink(block.src)}" alt="${escapeHtml(block.alt)}">${block.caption ? `<figcaption>${inline(block.caption, math)}</figcaption>` : ''}</figure>`;
    case 'table':
      return table(block.rows, { headings: block.withHeadings, math });
    default:
      throw new Error(`Unknown course lesson block ${block.kind}`);
  }
}

function drawableScene(scene, frames = [{}]) {
  return frames
    .map((frame, index) => {
      const notes = [
        ...(frame.board ?? []).map(({ label, value }) => `${label}: ${value}`),
        ...(frame.say ? [frame.say.text] : []),
      ];
      return `<figure class="scene" data-frame="${index}">
      <canvas width="660" height="320" role="img" aria-label="${escapeHtml(frame.hint || scene.headline || 'Doodle')}"
        data-scene="${escapeHtml(JSON.stringify({ ...scene, frames: [frame] }))}"></canvas>
      ${frame.hint ? `<figcaption>${inline(frame.hint)}</figcaption>` : ''}
      ${notes.length ? list(notes) : ''}
    </figure>`;
    })
    .join('');
}

function renderScene(scene, math) {
  switch (scene.kind) {
    case 'array':
    case 'grid':
    case 'graph':
    case 'plot':
      return `<div class="frames">${drawableScene(scene, scene.frames)}</div>`;
    case 'story':
      return `<div class="cards">${scene.props
        .map(
          ({ label, sub, badge }) =>
            `<article><strong>${escapeHtml(label)}</strong>${paragraph(sub || badge, math)}</article>`,
        )
        .join('')}</div>${scene.footer ? paragraph(scene.footer, math) : ''}`;
    case 'cards':
      return `<div class="cards">${scene.cards
        .map(
          ({ title, lines, value }) =>
            `<article><strong>${escapeHtml(title)}</strong>${list(lines ?? [], math)}${value ? paragraph(value, math) : ''}</article>`,
        )
        .join('')}</div>`;
    case 'growth':
      return (
        table(
          scene.rows.map(({ left, right }) => [left, right]),
          { math },
        ) + (scene.footer ? paragraph(scene.footer, math) : '')
      );
    case 'code':
      return (
        code(scene.code) +
        (scene.notes.length
          ? list(
              scene.notes.map(({ match, note }) => `${match} — ${note}`),
              math,
            )
          : '')
      );
    default:
      throw new Error(`Unknown course doodle scene ${scene.kind}`);
  }
}

function renderDoodle(step, math) {
  return (
    step.body.map((text) => paragraph(text, math)).join('') +
    renderScene(step.scene, math) +
    (step.note ? paragraph(step.note, math) : '')
  );
}

function doodles({ title, kicker, steps }, math) {
  return section(
    title,
    (kicker ? paragraph(kicker, math) : '') +
      steps.map((step) => details(step.title, renderDoodle(step, math))).join(''),
  );
}

/**
 * A stable shuffle of choice positions keyed by the question, with the same
 * Fisher–Yates and LCG as Learn's `shuffleSeeded`, so the authored first choice
 * is not always the answer in review pages.
 */
export function choiceOrder(length, key) {
  let seed = 1337;
  for (const character of String(key)) seed = (Math.imul(seed, 31) + character.charCodeAt(0)) >>> 0;
  let state = (Math.imul(seed, 2654435761) + 1) >>> 0 || 1;
  const order = Array.from({ length }, (_, position) => position);
  for (let index = length - 1; index > 0; index--) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    const swap = Math.floor((state / 0x1_0000_0000) * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

function quiz(questions, math, passPct) {
  const fields = questions.map((question, index) => {
    const order = choiceOrder(
      question.choices.length,
      question.id ?? `${index}:${question.prompt}`,
    );
    const choices = order.map((position) => {
      const choice = question.choices[position];
      const right = position === question.answerIndex || choice.correct === true;
      return `<label>
        <input type="radio" required name="question-${index}" value="${position}" data-correct="${right}">
        <span>${inline(choice.label ?? choice, math)}</span>
      </label>`;
    });
    const explanation = question.explain ?? question.explanation;
    return `<fieldset><legend>${inline(question.prompt, math)}</legend>${choices.join('')}
      ${explanation ? `<p class="answer-note" hidden>${inline(explanation, math)}</p>` : ''}</fieldset>`;
  });
  return `<form data-quiz${Number.isFinite(passPct) ? ` data-pass="${passPct}"` : ''}>
    ${fields.join('')}<button type="submit">Check answers</button>
    <p role="status" class="quiz-result"></p>
  </form>`;
}

function comic({ title, panels }, math) {
  return details(
    title,
    `<div class="cards">${panels
      .map(
        (panel) =>
          `<article>${paragraph(panel.bubble, math)}${code(panel.code)}${code(panel.output)}</article>`,
      )
      .join('')}</div>`,
  );
}

function notebookFigures(notebook, math) {
  const { definition, anatomy, nestedCircles, verbFlow } = notebook;
  return [
    definition && section(definition.keyword, list(definition.examples, math)),
    anatomy &&
      details(
        anatomy.title,
        table(anatomy.lines.map(({ code, note }) => [code, note])) +
          paragraph(anatomy.caption, math),
      ),
    nestedCircles &&
      details(
        nestedCircles.title,
        list([nestedCircles.outer, ...nestedCircles.chain, nestedCircles.aside], math, true) +
          paragraph(nestedCircles.caption, math),
      ),
    verbFlow &&
      details(
        verbFlow.title,
        code(verbFlow.format) +
          table(verbFlow.verbs.map(({ verb, value, render }) => [verb, value, render])) +
          code(verbFlow.output) +
          paragraph(verbFlow.caption, math),
      ),
  ]
    .filter(Boolean)
    .join('');
}

function dojoGameLink(gameId, studioHref) {
  const href = new URL('/learn/dojo', studioHref);
  href.hash = `g/${encodeURIComponent(gameId)}`;
  return `<a href="${escapeHtml(href.href)}">Open the game in Learn</a>`;
}

export function lessonContent(lesson, { math, links, studioHref, renderBlock }) {
  const book = lesson.book ?? {};
  const notebook = lesson.notebookContent ?? {};
  const questions = book.quiz ?? notebook.quiz?.questions;
  const comicStrip = book.comic ?? lesson.notebookComic ?? notebook.comic;
  const figures = {
    ...notebook,
    definition: book.definition ?? notebook.definition,
    anatomy: book.anatomy ?? notebook.anatomy,
    nestedCircles: book.nestedCircles ?? notebook.nestedCircles,
    verbFlow: book.verbFlow ?? notebook.verbFlow,
  };
  return [
    lesson.learningObjectives?.length &&
      section('Learning objectives', list(lesson.learningObjectives, math)),
    lesson.blocks.map((block) => renderBlock?.(block) ?? lessonBlock(block, math)).join(''),
    notebookFigures(figures, math),
    comicStrip && comic(comicStrip, math),
    book.animation && section('Animation', renderDoodle(book.animation, math)),
    book.doodles && doodles(book.doodles, math),
    questions?.length && section('Check your knowledge', quiz(questions, math)),
    book.similar?.length && section('Similar', links(book.similar)),
    book.game && section('Practice game', dojoGameLink(book.game, studioHref)),
  ]
    .filter(Boolean)
    .join('');
}

export function practiceContent(problem, practice, study, reference, { math, links }) {
  const statement = practice?.statement ?? study?.brief?.statement ?? problem.narrative;
  const sample = practice?.sample ?? study?.brief?.example;
  return [
    paragraph(statement, math),
    sample && section('Example', example(sample)),
    practice?.trace?.length &&
      section(
        'Replay',
        practice.trace
          .map((frame) =>
            details(
              frame.label,
              paragraph(frame.explanation, math) +
                table(frame.rows.map(([label, values]) => [label, ...values])),
            ),
          )
          .join(''),
      ),
    problem.doodles && doodles(problem.doodles, math),
    problem.solutions?.length &&
      section(
        'Reference solutions',
        problem.solutions.map((solution) => details(solution.file, code(solution.code))).join(''),
      ),
    reference?.cases.length &&
      details('Reference test cases', reference.cases.map(example).join('')),
    study?.similar?.length && section('Similar', links(study.similar)),
  ]
    .filter(Boolean)
    .join('');
}

export function checkpointContent(checkpoint, math) {
  return quiz(checkpoint.questions, math, checkpoint.passPct ?? 100);
}
