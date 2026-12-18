import { readFileSync } from 'node:fs';
import { validateHtmlLinks } from './course-preview-server.mjs';
import {
  checkpointContent,
  escapeHtml,
  inline,
  lessonContent,
  practiceContent,
} from './course-review-content.mjs';
import { compilePackStudySuite } from './course-study-compiler.mjs';
import {
  buildCourseDataAsset,
  buildStudySuitePages,
  itemStudyWidget,
  studySuiteBar,
  studyThemeHead,
} from './course-study-pages.mjs';

export function chapterLink(origin, courseId, chapterId) {
  const url = new URL(`/learn/map/${encodeURIComponent(courseId)}`, origin);
  url.searchParams.set('chapter', chapterId);
  return url.href;
}

function pageId(id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error(`Invalid course page ID: ${id}`);
  return id;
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

function htmlPage({
  title,
  description = '',
  canonicalUrl = '',
  jsonLd = null,
  header,
  content,
  depth = 0,
  accent,
  math,
  courseId,
}) {
  const prefix = '../'.repeat(depth);
  const color = /^#[a-f\d]{6}$/i.test(accent ?? '') ? accent : '#526c83';
  const desc = clipText(description || title);
  const headTitle = /LinearBits/i.test(title) ? title : `${title} · LinearBits Courses`;
  const canonical = canonicalUrl
    ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">\n<meta property="og:url" content="${escapeHtml(canonicalUrl)}">\n`
    : '';
  const ldTag = jsonLd
    ? `<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>\n`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(headTitle)}</title>
<meta name="description" content="${escapeHtml(desc)}">
<meta name="theme-color" content="${escapeHtml(color)}">
${canonical}<meta property="og:type" content="website">
<meta property="og:site_name" content="LinearBits Courses">
<meta property="og:title" content="${escapeHtml(headTitle)}">
<meta property="og:description" content="${escapeHtml(desc)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${escapeHtml(headTitle)}">
<meta name="twitter:description" content="${escapeHtml(desc)}">
<link rel="icon" type="image/svg+xml" href="https://linearbits.com/favicon.svg">
${studyThemeHead(courseId)}
<link rel="stylesheet" href="${prefix}assets/course.css">
${math ? `<link rel="stylesheet" href="${prefix}assets/katex.min.css">` : ''}
${ldTag}<script src="${prefix}assets/course-data.js" defer></script>
<script src="${prefix}assets/course.js" defer></script>
</head>
<body>
<main style="--accent:${color}">${header}${content}</main>
</body>
</html>`;
}

export function reviewPages({
  course,
  chapters,
  navigation,
  appOrigin,
  pack,
  practice,
  references,
  toolkit = null,
  stats,
  math,
  mathAssets,
}) {
  const byId = new Map();
  const groups = (chapter) => [chapter.lessons, chapter.problems, chapter.checkpoints];
  for (const chapter of chapters) {
    pageId(chapter.id);
    for (const item of groups(chapter).flat()) {
      if (byId.has(item.id)) throw new Error(`Duplicate course item ${item.id}`);
      byId.set(pageId(item.id), item.title);
    }
  }

  const studyData = compilePackStudySuite({
    course,
    chapters,
    pack,
    practice,
    toolkit,
  });

  const problemsById = new Map((pack.problems ?? []).map((problem) => [problem.meta.id, problem]));
  const practicesById = new Map(practice.map((exercise) => [exercise.meta.id, exercise]));
  const pages = new Map([
    ['assets/course.css', readFileSync(new URL('./course-review.css', import.meta.url))],
    ['assets/course-data.js', buildCourseDataAsset(studyData)],
    ['assets/course.js', readFileSync(new URL('./course-review-client.js', import.meta.url))],
    ...Object.entries(mathAssets),
  ]);
  const add = (path, options) => {
    if (pages.has(path)) throw new Error(`Duplicate course page ${path}`);
    pages.set(path, htmlPage({ ...options, courseId: studyData.courseId, accent: navigation.accent?.c1, math }));
  };
  const courseOrigin = (process.env.LINEAR_COURSES_PUBLIC_URL || 'https://courses.linearbits.com').replace(/\/+$/, '');
  const courseCanonical = (path) => `${courseOrigin}/${encodeURIComponent(course.id)}/${path}`;
  const studio = (id) =>
    escapeHtml(new URL(`/learn/studio?item=${encodeURIComponent(id)}`, appOrigin));
  const itemList = (ids, prefix) =>
    `<ul>${ids
      .map((id) => {
        const publishedTitle = byId.get(id);
        const url = publishedTitle ? `${prefix}items/${id}.html` : studio(id);
        return `<li><a href="${url}">${escapeHtml(publishedTitle ?? id)}</a></li>`;
      })
      .join('')}</ul>`;
  const outline = chapters
    .map(
      (chapter) =>
        `<details data-chapter><summary>${escapeHtml(chapter.title)}</summary><div>
      <p>${inline(chapter.summary, math)}</p>
      ${itemList(
        groups(chapter)
          .flat()
          .map(({ id }) => id),
        '',
      )}
      <p><a href="chapters/${chapter.id}.html">Read the chapter</a> ·
      <a href="${escapeHtml(chapterLink(appOrigin, course.id, chapter.id))}">Open chapter in Learn</a></p>
    </div></details>`,
    )
    .join('');
  add('index.html', {
    title: course.title,
    description: navigation.summary ?? course.summary ?? stats,
    canonicalUrl: courseCanonical('index.html'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: course.title,
      description: stripMarkup(navigation.summary ?? course.summary ?? stats),
      url: courseCanonical('index.html'),
      isBasedOn: `${appOrigin.replace(/\/+$/, '')}/learn/map/${encodeURIComponent(course.id)}`,
      provider: { '@type': 'Organization', name: 'LinearBits', url: appOrigin },
      inLanguage: 'en',
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' },
    },
    header: `<header>${studySuiteBar('index.html', studyData, 'syllabus')}<h1>${escapeHtml(course.title)}</h1><p>${inline(navigation.summary ?? course.summary, math)}</p>
      <p class="meta">${escapeHtml(stats)}</p></header>`,
    content: `<label for="search">Find a chapter, lesson, or problem</label>
      <input type="search" id="search" autocomplete="off">
      <p id="empty" hidden role="status">No chapters match your search.</p>${outline}`,
  });

  for (const [studyPath, body] of buildStudySuitePages(studyData, { math })) {
    add(studyPath, {
      title: `${course.title} · ${studyPath.replace('.html', '')}`,
      description: `${course.title} ${studyPath.replace('.html', '')} study tool on LinearBits Courses.`,
      canonicalUrl: courseCanonical(studyPath),
      header: '',
      content: body,
    });
  }

  for (const chapter of chapters) {
    const chapterPath = `chapters/${chapter.id}.html`;
    add(chapterPath, {
      title: chapter.title,
      description: chapter.description || chapter.summary || `${chapter.title} in ${course.title}.`,
      canonicalUrl: courseCanonical(chapterPath),
      depth: 1,
      header: `<header>${studySuiteBar(chapterPath, studyData)}<nav><a href="../index.html">${escapeHtml(course.title)}</a></nav>
        <h1>${escapeHtml(chapter.title)}</h1><p>${inline(chapter.description || chapter.summary, math)}</p></header>`,
      content:
        ['Lessons', 'Practice problems', 'Checkpoints']
          .map((label, index) => {
            const items = groups(chapter)[index];
            return items.length
              ? `<h2>${label}</h2>${itemList(
                  items.map(({ id }) => id),
                  '../',
                )}`
              : '';
          })
          .join('') +
        `<p><a href="${escapeHtml(chapterLink(appOrigin, course.id, chapter.id))}">Open chapter in Learn</a></p>`,
    });
    const writeItemPage = (item, kind, content) => {
      const itemPath = `items/${item.id}.html`;
      add(itemPath, {
        title: item.title,
        description: item.summary || `${item.title} (${kind}) in ${chapter.title}, ${course.title}.`,
        canonicalUrl: courseCanonical(itemPath),
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: item.title,
          description: clipText(item.summary || `${item.title} in ${course.title}.`),
          url: courseCanonical(itemPath),
          learningResourceType: kind,
          inLanguage: 'en',
          provider: { '@type': 'Organization', name: 'LinearBits', url: appOrigin },
        },
        depth: 1,
        header: `<header>${studySuiteBar(itemPath, studyData)}<nav><a href="../index.html">${escapeHtml(course.title)}</a>
          <a href="../chapters/${chapter.id}.html">${escapeHtml(chapter.title)}</a>
          <a href="${studio(item.id)}">Open in Learn</a></nav><h1>${escapeHtml(item.title)}</h1>
          ${item.summary ? `<p>${inline(item.summary, math)}</p>` : ''}</header>`,
        content:
          (item.prereqs?.length
            ? `<aside><strong>Do first</strong>${itemList(item.prereqs, '../')}</aside>`
            : '') +
          content +
          itemStudyWidget(itemPath, item.id, kind, studyData),
      });
    };
    const context = { math, links: (ids) => itemList(ids, '../') };
    for (const lesson of chapter.lessons) {
      writeItemPage(
        lesson,
        'lesson',
        lessonContent(lesson, { ...context, studioHref: studio(lesson.id) }),
      );
    }
    for (const problem of chapter.problems) {
      writeItemPage(
        problem,
        'problem',
        practiceContent(
          problem,
          practicesById.get(problem.id),
          problemsById.get(problem.id)?.study,
          references[problem.id],
          context,
        ),
      );
    }
    for (const checkpoint of chapter.checkpoints) {
      writeItemPage(checkpoint, 'checkpoint', checkpointContent(checkpoint, math));
    }
  }
  validateHtmlLinks(pages);
  return pages;
}
