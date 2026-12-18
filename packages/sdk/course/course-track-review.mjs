import { readFileSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { runCourseCli } from './course-cli.mjs';
import {
  isMainModule,
  servePreviewPages,
  validateHtmlLinks,
  writePreviewPages,
} from './course-preview-server.mjs';
import { checkpointContent, escapeHtml, inline, lessonContent } from './course-review-content.mjs';
import { chapterLink } from './course-review-site.mjs';
import { compileNormalizedStudyData } from './course-study-compiler.mjs';
import {
  buildCourseDataAsset,
  buildStudySuitePages,
  itemStudyWidget,
  studySuiteBar,
  studyThemeHead,
} from './course-study-pages.mjs';

const assetFiles = {
  'assets/course.css': 'course-review.css',
  'assets/course.js': 'course-review-client.js',
};

const kindLabels = { reading: 'Lesson', problem: 'Practice', quiz: 'Checkpoint' };

function pathId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/i.test(id)) {
    throw new Error(`Invalid course page ID: ${id}`);
  }
  return id;
}

function lessonHref(id) {
  return `items/${pathId(id)}.html`;
}

function pageLink(from, to) {
  return posix.relative(posix.dirname(from), to);
}

function safeJsonLd(value) {
  return JSON.stringify(value).replace(/</g, '\\u003C');
}

function stripMarkup(value) {
  return String(value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function clipText(value, limit = 160) {
  const clean = stripMarkup(value);
  if (clean.length <= limit) return clean;
  const head = clean.slice(0, limit - 1);
  const cut = head.lastIndexOf(' ');
  return `${(cut > 40 ? head.slice(0, cut) : head).replace(/[\s,;:—–-]+$/, '')}…`;
}

function htmlPage(path, title, body, math, courseId, seo = {}) {
  const asset = (name) => escapeHtml(pageLink(path, `assets/${name}`));
  const headTitle = /LinearBits/i.test(title) ? title : `${title} · LinearBits Courses`;
  const desc = clipText(seo.description || title);
  const canonicalUrl = seo.canonicalUrl || '';
  const canonical = canonicalUrl
    ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">\n<meta property="og:url" content="${escapeHtml(canonicalUrl)}">\n`
    : '';
  const ldTag = seo.jsonLd
    ? `<script type="application/ld+json">${safeJsonLd(seo.jsonLd)}</script>\n`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(headTitle)}</title>
<meta name="description" content="${escapeHtml(desc)}">
${canonical}<meta property="og:type" content="website">
<meta property="og:site_name" content="LinearBits Courses">
<meta property="og:title" content="${escapeHtml(headTitle)}">
<meta property="og:description" content="${escapeHtml(desc)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${escapeHtml(headTitle)}">
<meta name="twitter:description" content="${escapeHtml(desc)}">
<link rel="icon" type="image/svg+xml" href="https://linearbits.com/favicon.svg">
${studyThemeHead(courseId)}
<link rel="stylesheet" href="${asset('course.css')}">
${math ? `<link rel="stylesheet" href="${asset('katex.min.css')}">` : ''}
${ldTag}<script src="${asset('course-data.js')}" defer></script>
<script src="${asset('course.js')}" defer></script>
</head>
<body>
<main>${body}</main>
</body>
</html>`;
}

function courseTopics({ track, categories, courses, previewCourses, quests }) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const allCourses = new Map(courses.map((course) => [course.id, course]));
  for (const projection of previewCourses) {
    const original = allCourses.get(projection.id);
    const sections = new Map(original?.topics.map((topic) => [topic.id, topic]));
    for (const topic of projection.topics) {
      const owned = sections.get(topic.id);
      const ids = new Set(owned?.items.map(({ id }) => id));
      sections.set(
        topic.id,
        owned
          ? {
              ...owned,
              items: [...owned.items, ...topic.items.filter(({ id }) => !ids.has(id))],
            }
          : topic,
      );
    }
    allCourses.set(projection.id, { ...original, ...projection, topics: [...sections.values()] });
  }
  const assigned = new Set();
  const sectionKey = (courseId, topicId) => `${pathId(courseId)}--${pathId(topicId)}`;
  const section = (courseId, topic) => {
    const id = sectionKey(courseId, topic.id);
    assigned.add(id);
    return { ...topic, key: id };
  };
  const topics = track.categoryIds.map((id) => {
    const category = byId.get(id);
    if (!category) throw new Error(`Missing category ${id} in ${track.id}`);
    const sections = category.sources.flatMap((source) =>
      (allCourses.get(source.courseId)?.topics ?? [])
        .filter((topic) => !source.topicIds || source.topicIds.includes(topic.id))
        .map((topic) => section(source.courseId, topic)),
    );
    return { ...category, sections };
  });
  for (const course of courses) {
    const fallback =
      topics.find((topic) => topic.id === course.id) ??
      topics.findLast((topic) => topic.sources.some(({ courseId }) => courseId === course.id));
    if (!fallback) throw new Error(`Missing taxonomy category for ${course.id} in ${track.id}`);
    for (const topic of course.topics) {
      if (!assigned.has(sectionKey(course.id, topic.id))) {
        fallback.sections.push(section(course.id, topic));
      }
    }
  }
  for (const quest of quests) {
    const topic = topics.find(({ id }) => id === quest.topicId);
    if (!topic) throw new Error(`Missing category for Pattern Quest ${quest.id}`);
    if (topic.sections.some(({ items }) => items.some(({ id }) => id === quest.id))) continue;
    topic.sections.push({
      key: pathId(quest.id),
      title: 'Pattern Quest',
      items: [{ id: quest.id, kind: 'quiz', title: quest.title }],
    });
  }
  return topics;
}

export function compileTrackStudySuite({
  track,
  categories,
  courses,
  lessons,
  checkpoints,
  quests = [],
  notebooks = {},
  problems = {},
  memoryCards = {},
  lessonStudy = {},
  previewCourses = [],
  toolkit = null,
}) {
  const topics = courseTopics({ track, categories, courses, previewCourses, quests });
  const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const quizzesById = new Map(
    [...quests, ...checkpoints].map((checkpoint) => [checkpoint.id, checkpoint]),
  );
  const seen = new Set();

  const units = topics.map((topic) => {
    const unitLessons = [];
    const unitProblems = [];
    const unitCheckpoints = [];

    for (const sec of topic.sections) {
      for (const item of sec.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        if (item.kind === 'reading') {
          const data = lessonsById.get(item.lessonId ?? item.id);
          if (!data) continue;
          const study = lessonStudy[data.id] ?? lessonStudy[item.id];
          unitLessons.push({
            ...data,
            id: pathId(item.id),
            title: item.title ?? data.title ?? item.id,
            prereqs: item.prereqs ?? data.prereqs ?? [],
            notebookContent: notebooks[data.id],
            book: {
              ...(data.book ?? {}),
              ...(study ? { animation: study.animation, doodles: study.doodles } : {}),
            },
          });
        } else if (item.kind === 'quiz') {
          const data = quizzesById.get(item.lessonId ?? item.id);
          if (!data) continue;
          unitCheckpoints.push({
            ...data,
            id: pathId(item.id),
            title: item.title ?? data.title ?? item.id,
            prereqs: item.prereqs ?? data.prereqs ?? [],
          });
        } else if (item.kind === 'problem') {
          const data = problems[item.id] ?? problems[item.pluginId] ?? {};
          unitProblems.push({
            id: pathId(item.id),
            title: item.title ?? data.title ?? item.id,
            gist: data.gist ?? item.summary ?? '',
            memoryCardId: data.memoryCardId,
            prereqs: item.prereqs ?? [],
          });
        }
      }
    }

    return {
      id: pathId(topic.id),
      title: topic.title,
      summary: topic.summary ?? '',
      description: topic.description ?? '',
      href: `topics/${pathId(topic.id)}.html`,
      lessons: unitLessons,
      problems: unitProblems,
      checkpoints: unitCheckpoints,
    };
  });

  return compileNormalizedStudyData({
    courseId: track.id,
    courseTitle: track.title,
    courseSummary: track.summary ?? '',
    units,
    memoryCards,
    toolkit,
  });
}

function renderCardSection(card, text, math) {
  if (!card) return '';
  const moves = card.moves.map((move) => `<li>${inline(move, math)}</li>`).join('');
  const checks = card.edgeChecks.map((check) => `<li>${inline(check, math)}</li>`).join('');
  return (
    `<section><h2>Memory card</h2>${text(card.recognitionCue)}${text(card.invariant)}` +
    `<h3>Anchor</h3>${text(card.anchor)}<ol>${moves}</ol>` +
    `<h3>Pitfall</h3>${text(card.pitfall)}<h3>Edge checks</h3><ul>${checks}</ul>` +
    `${text(card.complexity)}${text(card.applications)}${text(card.story)}</section>`
  );
}

export function courseTrackPages({
  track,
  lessonLeafCategoryIds = [],
  categories,
  courses,
  lessons,
  checkpoints,
  quests = [],
  notebooks = {},
  problems = {},
  review,
  memoryCards = {},
  lessonGames = {},
  lessonStudy = {},
  previewCourses = [],
  toolkit = null,
  renderPractice,
  math,
  mathAssets = {},
  appOrigin = process.env.LINEAR_COURSE_APP_ORIGIN || 'https://linearbits.com',
}) {
  const topics = courseTopics({ track, categories, courses, previewCourses, quests });
  const studyData = compileTrackStudySuite({
    track,
    categories,
    courses,
    lessons,
    checkpoints,
    quests,
    notebooks,
    problems,
    memoryCards,
    lessonStudy,
    previewCourses,
    toolkit,
  });

  const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const quizzesById = new Map(
    [...quests, ...checkpoints].map((checkpoint) => [checkpoint.id, checkpoint]),
  );
  const items = new Map();
  const pages = new Map([
    ...Object.entries(assetFiles).map(([path, file]) => [
      path,
      readFileSync(new URL(file, import.meta.url)),
    ]),
    ['assets/course-data.js', buildCourseDataAsset(studyData)],
    ...Object.entries(mathAssets),
  ]);
  const topicPage = (topic) => `topics/${pathId(topic.id)}.html`;
  const sectionPage = (topic, section) => `topics/${pathId(topic.id)}/${section.key}.html`;
  const studio = (id) => new URL(`/learn/studio?item=${encodeURIComponent(id)}`, appOrigin);
  const reviewedProblems = new Map(review?.problems.map((entry) => [entry.id, entry]));
  const reviewedLessons = new Map(review?.lessons.map((entry) => [entry.id, entry]));
  const link = (href, label) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
  const text = (value) => (value ? `<p>${inline(value, math)}</p>` : '');
  const siteOrigin = (process.env.LINEAR_COURSES_PUBLIC_URL || 'https://courses.linearbits.com').replace(/\/+$/, '');
  const trackCanonical = (path) => `${siteOrigin}/${encodeURIComponent(track.id)}/${path}`;
  const add = (path, title, body, seo = {}) => {
    if (pages.has(path)) throw new Error(`Duplicate course page: ${path}`);
    pages.set(
      path,
      htmlPage(path, title, body, math, studyData.courseId, {
        canonicalUrl: trackCanonical(path),
        ...seo,
      }),
    );
  };
  const header = (path, title, description, links = [], active = '') =>
    `<header>${studySuiteBar(path, studyData, active)}${links.length ? `<nav>${links.join('')}</nav>` : ''}<h1>${escapeHtml(title)}</h1>${text(description)}</header>`;

  for (const topic of topics) {
    for (const section of topic.sections) {
      for (const item of section.items) {
        if (items.has(item.id)) continue;
        const data = {
          reading: lessonsById.get(item.lessonId ?? item.id),
          quiz: quizzesById.get(item.lessonId ?? item.id),
          problem: problems[item.id] ?? problems[item.pluginId],
        }[item.kind];
        if (!kindLabels[item.kind] || (!data && item.kind !== 'problem')) {
          throw new Error(`Missing ${item.kind} content: ${item.id}`);
        }
        items.set(item.id, { item, data, title: item.title ?? data?.title ?? item.id, topic, section });
      }
    }
  }

  const itemLink = (from, id) => {
    const owned = items.get(id);
    const source = problems[id];
    const href = owned ? pageLink(from, lessonHref(id)) : studio(source?.canonicalId ?? id);
    return link(href, owned?.title ?? source?.title ?? id);
  };
  const itemList = (from, ids) =>
    `<ul>${ids.map((id) => `<li>${itemLink(from, id)}</li>`).join('')}</ul>`;
  const similar = (from, entry) =>
    entry?.similarIds.length
      ? `<section><h2>Related practice</h2>${itemList(from, entry.similarIds)}</section>`
      : '';
  const replays = (itemId, animations) =>
    animations?.length
      ? `<section><h2>Animations</h2><ul>${animations
          .map(({ id, label }) => {
            const href = studio(itemId);
            href.searchParams.set('anim', itemId);
            href.searchParams.set('animv', id);
            return `<li>${link(href, label)}</li>`;
          })
          .join('')}</ul></section>`
      : '';
  const itemOutline = (from, section) =>
    `<ul>${section.items
      .map(
        ({ id, kind }) =>
          `<li>${itemLink(from, id)} <small>${escapeHtml(kindLabels[kind])}</small></li>`,
      )
      .join('')}</ul>`;
  const home = (from) => link(pageLink(from, 'index.html'), track.title);
  const learnTopic = (topic) => {
    const source = lessonLeafCategoryIds.includes(topic.id) ? topic.sources[0] : undefined;
    return link(
      chapterLink(appOrigin, source?.courseId ?? track.id, source?.topicIds?.[0] ?? topic.id),
      'Open topic in Learn',
    );
  };

  const homeOutline = topics
    .map(
      (topic) =>
        `<details data-chapter><summary>${escapeHtml(topic.title)}</summary><div>${text(topic.summary)}
    <p>${link(topicPage(topic), 'Read the topic')} · ${learnTopic(topic)}</p>
    ${topic.sections.map((section) => `<h3>${link(sectionPage(topic, section), section.title)}</h3>${itemOutline('index.html', section)}`).join('')}</div></details>`,
    )
    .join('');

  add(
    'index.html',
    track.title,
    header(
      'index.html',
      track.title,
      track.summary,
      [
        link(
          new URL(`/learn/map/${encodeURIComponent(track.id)}`, appOrigin),
          'Open course in Learn',
        ),
      ],
      'syllabus',
    ) +
      '<label for="search">Find a topic, lesson, or problem</label><input type="search" id="search" autocomplete="off"><p id="empty" hidden role="status">No topics match your search.</p>' +
      homeOutline,
    {
      description: track.summary,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Course',
        name: track.title,
        description: stripMarkup(track.summary),
        url: trackCanonical('index.html'),
        isBasedOn: `${appOrigin.replace(/\/+$/, '')}/learn/map/${encodeURIComponent(track.id)}`,
        provider: { '@type': 'Organization', name: 'LinearBits', url: appOrigin },
        inLanguage: 'en',
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' },
      },
    },
  );

  for (const [studyPath, body] of buildStudySuitePages(studyData, { math })) {
    add(studyPath, `${track.title} · ${studyPath.replace('.html', '')}`, body, {
      description: `${track.title} ${studyPath.replace('.html', '')} study tool on LinearBits Courses.`,
    });
  }

  for (const topic of topics) {
    const path = topicPage(topic);
    add(
      path,
      topic.title,
      header(path, topic.title, topic.description ?? topic.summary, [home(path), learnTopic(topic)]) +
        topic.sections
          .map(
            (section) =>
              `<section><h2>${link(pageLink(path, sectionPage(topic, section)), section.title)}</h2>${text(section.summary)}${itemOutline(path, section)}</section>`,
          )
          .join(''),
      { description: topic.description ?? topic.summary ?? `${topic.title} in ${track.title}.` },
    );
    for (const section of topic.sections) {
      const sectionPath = sectionPage(topic, section);
      add(
        sectionPath,
        section.title,
        header(sectionPath, section.title, section.summary, [
          home(sectionPath),
          link(pageLink(sectionPath, path), topic.title),
          learnTopic(topic),
        ]) + itemOutline(sectionPath, section),
        { description: section.summary ?? `${section.title} in ${topic.title}, ${track.title}.` },
      );
    }
  }

  for (const { item, data, title, topic, section } of items.values()) {
    const path = lessonHref(item.id);
    const appHref = studio(data?.canonicalId ?? item.id);
    const studyKind = item.kind === 'reading' ? 'lesson' : item.kind === 'quiz' ? 'checkpoint' : 'problem';
    let content;
    if (item.kind === 'reading') {
      const study = lessonStudy[data.id] ?? lessonStudy[item.id];
      const { game, similar: ownSimilar, ...ownBook } = data.book ?? {};
      const book = {
        ...ownBook,
        ...(game && !lessonGames[item.id] ? { game } : {}),
        ...(ownSimilar?.length && !reviewedLessons.get(item.id)?.similarIds.length
          ? { similar: ownSimilar }
          : {}),
        ...(study ? { animation: study.animation, doodles: study.doodles } : {}),
      };
      content = lessonContent(
        {
          ...data,
          learningObjectives: item.learningObjectives,
          notebookContent: notebooks[data.id],
          book: Object.keys(book).length ? book : undefined,
        },
        {
          math,
          links: (ids) => itemList(path, ids),
          studioHref: escapeHtml(appHref),
          renderBlock: (block) => {
            if (block.kind === 'problemRef') {
              return `<aside>${itemLink(path, block.itemId)}${text(block.note)}</aside>`;
            }
          },
        },
      );
      if (lessonGames[item.id]) {
        content += `<section><h2>Game</h2><p>${link(
          new URL(`/learn/dojo#g/${encodeURIComponent(lessonGames[item.id])}`, appOrigin),
          'Open in Game Dojo',
        )}</p></section>`;
      }
      content += similar(path, reviewedLessons.get(item.id));
    } else if (item.kind === 'quiz') {
      const questionCount = data.questions.length;
      const draw =
        data.drawCount && data.drawCount < questionCount
          ? ` Learn draws ${data.drawCount} of ${questionCount} questions.`
          : '';
      content =
        text(`Score ${data.passPct}% or higher to pass.${draw}`) + checkpointContent(data, math);
    } else if (renderPractice) {
      content =
        text(data?.gist) +
        (item.learningObjectives?.length
          ? `<h2>Learning objectives</h2><ul>${item.learningObjectives.map((value) => `<li>${inline(value, math)}</li>`).join('')}</ul>`
          : '') +
        `<p>${link(appHref, 'Open the shared problem in Learn')}</p>` +
        renderPractice({ item, itemLink: (id) => itemLink(path, id), studio, appHref });
    } else {
      content =
        text(data?.gist) +
        (item.learningObjectives?.length
          ? `<h2>Learning objectives</h2><ul>${item.learningObjectives.map((value) => `<li>${inline(value, math)}</li>`).join('')}</ul>`
          : '') +
        replays(data?.canonicalId ?? item.id, data?.animations) +
        similar(path, reviewedProblems.get(item.id)) +
        renderCardSection(memoryCards[data?.memoryCardId], text, math) +
        `<p>${link(appHref, 'Open the shared problem in Learn')}</p>`;
    }
    add(
      path,
      title,
      header(path, title, item.summary ?? data?.summary, [
        home(path),
        link(pageLink(path, topicPage(topic)), topic.title),
        link(pageLink(path, sectionPage(topic, section)), section.title),
        link(appHref, 'Open in Learn'),
      ]) +
        (item.prereqs?.length
          ? `<aside><strong>Do first</strong>${itemList(path, item.prereqs)}</aside>`
          : '') +
        content +
        itemStudyWidget(path, pathId(item.id), studyKind, studyData),
      {
        description:
          item.summary ?? data?.summary ?? `${title} (${studyKind}) in ${topic.title}, ${track.title}.`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: title,
          description: clipText(
            item.summary ?? data?.summary ?? `${title} in ${topic.title}, ${track.title}.`,
          ),
          url: trackCanonical(path),
          learningResourceType: studyKind,
          inLanguage: 'en',
          provider: { '@type': 'Organization', name: 'LinearBits', url: appOrigin },
        },
      },
    );
  }

  validateHtmlLinks(pages);
  return pages;
}

export function prepareCourseTrackPages({ root, mode = 'site', ...input }) {
  if (!['check', 'site', 'preview'].includes(mode))
    throw new Error(`Invalid course review mode: ${mode}`);
  const pages = courseTrackPages(input);
  const htmlCount = [...pages.keys()].filter((path) => path.endsWith('.html')).length;
  if (mode === 'check') return { pages: htmlCount };
  const directory = writePreviewPages(root, pages);
  if (mode === 'site') {
    console.log(`${htmlCount} review pages: ${join(directory, 'index.html')}`);
    return { pages: htmlCount };
  }
  return servePreviewPages(pages, { label: 'Course preview' });
}

/** Compiles and writes src/cheatsheet.json, src/flashcards.json, and src/glossary.json for a JSON track repo. */
export function prepareJsonTrackExports({ root, loadTrack }) {
  const studyData = compileTrackStudySuite(loadTrack());
  const writeJson = (relPath, data) =>
    writeFileSync(join(root, relPath), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  writeJson('src/cheatsheet.json', studyData.cheatsheet);
  writeJson('src/flashcards.json', studyData.flashcards);
  writeJson('src/glossary.json', studyData.glossary);
  return studyData;
}

function loadTrackMemoryCards(read) {
  const readObject = (file) => {
    const value = read(file);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${file} must contain a JSON object`);
    }
    return value;
  };
  const index = readObject('src/practice/memory-card-index.json');
  const ownersById = new Map();
  const cards = [];
  for (const [family, ids] of Object.entries(index)) {
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
      throw new Error(`Memory card family "${family}" must list card IDs`);
    }
    const familyCards = readObject(`src/practice/memory-cards/${pathId(family)}.json`);
    const listedIds = new Set(ids);
    for (const id of ids) {
      const owner = ownersById.get(id);
      if (owner === family) throw new Error(`Memory card "${id}" is listed twice in "${family}"`);
      if (owner !== undefined) {
        throw new Error(`Memory card "${id}" is listed in both "${owner}" and "${family}"`);
      }
      if (!Object.hasOwn(familyCards, id)) {
        throw new Error(`Memory card "${id}" is listed in "${family}" but missing from its file`);
      }
      ownersById.set(id, family);
    }
    for (const entry of Object.entries(familyCards)) {
      const [id] = entry;
      if (!listedIds.has(id)) {
        throw new Error(`Memory card "${id}" is not listed in "${family}"`);
      }
      cards.push(entry);
    }
  }
  return Object.fromEntries(cards);
}

/** Loads the standard JSON course-track review input layout used by Algorithms and Data Structures. */
export function loadJsonTrackSuite(root) {
  const read = (relPath) => JSON.parse(readFileSync(join(root, relPath), 'utf8'));
  const navigation = read('src/navigation.json');
  const references = read('preview-references.json');
  return {
    ...navigation,
    previewCourses: references.courses,
    lessons: [...read('src/lessons.json').entries, ...references.lessons],
    checkpoints: read('src/checkpoints.json').entries,
    quests: read('src/quests.json').entries,
    notebooks: read('src/notebooks.json'),
    problems: read('src/practice/library-references.json'),
    review: read('src/review.json'),
    lessonGames: read('src/practice/lesson-games.json'),
    lessonStudy: read('src/practice/lesson-study.json'),
    toolkit: read('src/toolkit.json'),
    memoryCards: loadTrackMemoryCards(read),
  };
}

/** Runs the study-suite CLI for a JSON-authored track repo. */
export function runJsonTrackCli(loadTrack, argv = process.argv.slice(2)) {
  return runCourseCli(compileTrackStudySuite(loadTrack()), argv);
}

export { isMainModule };
