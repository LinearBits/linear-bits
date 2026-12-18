import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildReviewChapters } from './course-chapters.mjs';
import { servePreviewPages, writePreviewPages } from './course-preview-server.mjs';
import { createCourseReviewManifest } from './course-review-manifest.mjs';
import { chapterLink, reviewPages } from './course-review-site.mjs';
import { buildCoursePackChapters, compilePackStudySuite } from './course-study-compiler.mjs';

const START = '<!-- generated-syllabus:start -->';
const END = '<!-- generated-syllabus:end -->';

function markdownCell(value) {
  return value.replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ');
}

function writeBuildArtifacts({
  root,
  manifest,
  pack,
  curriculum,
  chapters,
  navigation,
  practice,
  references,
  toolkit,
}) {
  const reviewFile = manifest.exports?.['./review'];
  writeFileSync(
    join(root, 'dist', 'navigation.js'),
    `export default ${JSON.stringify(navigation)};\n`,
  );
  writeFileSync(
    join(root, 'dist', 'navigation.d.ts'),
    "import type { CoursePackNavigation } from '@linearbits/sdk/course-authoring';\n" +
      'declare const navigation: CoursePackNavigation;\nexport default navigation;\n',
  );
  if (reviewFile === './dist/course-review.json') {
    writeFileSync(
      join(root, reviewFile),
      `${JSON.stringify(createCourseReviewManifest({ pack, curriculum, practice, references }), null, 2)}\n`,
    );
  }
  const [course] = curriculum.courses;
  const studyData = compilePackStudySuite({ course, chapters, pack, practice, toolkit });
  const optionalJsonExports = [
    ['./cheatsheet', studyData.cheatsheet],
    ['./flashcards', studyData.flashcards],
    ['./glossary', studyData.glossary],
    ...(toolkit ? [['./toolkit-manifest', toolkit]] : []),
  ];
  for (const [exportKey, payload] of optionalJsonExports) {
    const relOut = manifest.exports?.[exportKey];
    if (typeof relOut === 'string' && relOut.startsWith('./dist/') && relOut.endsWith('.json')) {
      writeFileSync(join(root, relOut), `${JSON.stringify(payload, null, 2)}\n`);
    }
  }
}

function syncReadmeSyllabus({
  root,
  manifest,
  pack,
  curriculum,
  chapters,
  practice,
  references,
  stats,
  mode,
}) {
  const file = join(root, 'README.md');
  const readme = readFileSync(file, 'utf8');
  const start = readme.indexOf(START);
  const end = readme.indexOf(END, start + START.length);
  if (start < 0 || end < 0) throw new Error('README syllabus markers are missing.');
  const [course] = curriculum.courses;
  const rows = chapters.map(
    (chapter) =>
      `| [${markdownCell(chapter.title)}](${chapterLink('https://linearbits.com', course.id, chapter.id)}) | ${chapter.lessons.length} | ${chapter.labs} | ${chapter.problems.length} | ${chapter.checkpoints.length} |`,
  );
  const generated = [
    START,
    '',
    '## Syllabus',
    '',
    `v${pack.version} · ${stats}`,
    '',
    '| Chapter | Lessons | Labs | Practice problems | Checkpoints |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...rows,
    '',
    END,
  ].join('\n');
  const next = readme.slice(0, start) + generated + readme.slice(end + END.length);
  if (mode === 'docs') {
    writeFileSync(file, next);
    return;
  }
  if (next !== readme) throw new Error('README syllabus is stale. Run npm run docs:build.');
  const reviewFile = manifest.exports?.['./review'];
  if (reviewFile === './dist/course-review.json') {
    const actual = JSON.parse(readFileSync(join(root, reviewFile), 'utf8'));
    const expected = createCourseReviewManifest({ pack, curriculum, practice, references });
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error('Course review is stale. Run npm run build.');
    }
  }
}

export function prepareCoursePages({
  root,
  pack,
  curriculum,
  navigation,
  practice = [],
  references = {},
  toolkit = null,
  math,
  mathAssets = {},
  appOrigin = process.env.LINEAR_COURSE_APP_ORIGIN || 'https://linearbits.com',
  mode = 'build',
}) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (
    pack.version !== manifest.version ||
    curriculum.version !== pack.version ||
    curriculum.packId !== pack.id ||
    curriculum.courses.length !== 1 ||
    curriculum.courses[0].id !== navigation.courseId
  ) {
    throw new Error('Package, course, and navigation must describe the same release.');
  }
  const [course] = curriculum.courses;
  const chapters = buildReviewChapters(course, navigation, pack);
  const totals = chapters.reduce(
    (sum, chapter) => ({
      lessons: sum.lessons + chapter.lessons.length,
      labs: sum.labs + chapter.labs,
      problems: sum.problems + chapter.problems.length,
      checkpoints: sum.checkpoints + chapter.checkpoints.length,
    }),
    { lessons: 0, labs: 0, problems: 0, checkpoints: 0 },
  );

  if (mode === 'build') {
    writeBuildArtifacts({
      root,
      manifest,
      pack,
      curriculum,
      chapters,
      navigation,
      practice,
      references,
      toolkit,
    });
    return;
  }

  const stats = `${totals.lessons} lessons · ${totals.labs} runnable labs · ${totals.problems} practice problems · ${totals.checkpoints} graded checkpoint${totals.checkpoints === 1 ? '' : 's'}`;
  if (mode === 'docs' || mode === 'check') {
    syncReadmeSyllabus({
      root,
      manifest,
      pack,
      curriculum,
      chapters,
      practice,
      references,
      stats,
      mode,
    });
    if (mode === 'docs') return;
  }

  if (!['preview', 'site', 'check'].includes(mode)) {
    throw new Error(`Unknown course page mode: ${mode}`);
  }
  const pages = reviewPages({
    course,
    chapters,
    navigation,
    appOrigin,
    pack,
    practice,
    references,
    toolkit,
    stats,
    math,
    mathAssets,
  });
  if (mode === 'check') return;

  const previewDir = writePreviewPages(root, pages);
  if (mode === 'site') {
    console.log(`Course pages: ${join(previewDir, 'index.html')}`);
    return;
  }
  servePreviewPages(pages, { label: 'Course syllabus' });
}

/** High-level entrypoint for TypeScript course packs to build exports, docs, and static study sites. */
export function prepareCoursePackPages({
  root,
  pack,
  curriculum,
  presentation,
  courseSource = null,
  chapterCheckpoints = [],
  practice = [],
  references = {},
  toolkit = null,
  icon = 'BookOpen',
  math,
  mathAssets = {},
  appOrigin,
  mode = process.argv[2] ?? 'build',
}) {
  const { navigation, reviewCurriculum } = buildCoursePackChapters({
    curriculum,
    pack,
    presentation,
    courseSource,
    chapterCheckpoints,
    icon,
  });
  return prepareCoursePages({
    root,
    pack,
    curriculum: reviewCurriculum,
    navigation,
    practice,
    references,
    toolkit,
    math,
    mathAssets,
    appOrigin,
    mode,
  });
}
