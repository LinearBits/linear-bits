import { isMainModule } from './course-preview-server.mjs';
import {
  compileCoursePackStudySuite,
  formatAnkiTsv,
  formatCheatSheetMarkdown,
  formatGlossaryMarkdown,
} from './course-study-compiler.mjs';

export { isMainModule };

function parseFlag(args, name, fallback = '') {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

function handleStats(studyData, rest) {
  const s = studyData.stats;
  const summary = {
    courseId: studyData.courseId,
    title: studyData.courseTitle,
    ...s,
    estimatedHours: Number((s.estimatedMinutes / 60).toFixed(1)),
  };
  if (rest.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
    return 0;
  }
  console.log(`${studyData.courseTitle} (${studyData.courseId})`);
  console.log(`  Topics / Chapters : ${s.topics}`);
  console.log(`  Lessons           : ${s.lessons}`);
  console.log(`  Runnable Labs     : ${s.labs}`);
  console.log(`  Practice Problems : ${s.problems}`);
  console.log(`  Checkpoints       : ${s.checkpoints}`);
  console.log(`  Exam Bank Items   : ${s.examQuestions}`);
  console.log(`  Flashcards        : ${s.flashcards}`);
  console.log(`  Glossary Terms    : ${s.glossaryTerms}`);
  console.log(`  Bug Drills        : ${s.bugDrills}`);
  console.log(`  Workbench Tools   : ${s.toolkitTools}`);
  console.log(`  Est. Study Time   : ${s.estimatedMinutes} min (~${summary.estimatedHours} hrs)`);
  return 0;
}

function handleSearch(studyData, rest) {
  const query = rest
    .filter((arg) => !arg.startsWith('--'))
    .join(' ')
    .trim()
    .toLowerCase();
  if (!query) {
    console.error('Usage: npm run cli -- search <query> [--json]');
    return 1;
  }
  const hits = studyData.searchIndex.filter((entry) => {
    const hay =
      `${entry.title} ${entry.summary ?? ''} ${entry.keywords ?? ''} ${entry.topicTitle ?? ''}`.toLowerCase();
    return hay.includes(query);
  });
  if (rest.includes('--json')) {
    console.log(JSON.stringify(hits, null, 2));
    return 0;
  }
  console.log(`Found ${hits.length} matches for "${query}":`);
  for (const hit of hits.slice(0, 25)) {
    console.log(`  [${hit.kind}] ${hit.title} (${hit.topicTitle}) -> preview/${hit.href}`);
    if (hit.summary) console.log(`    ${hit.summary}`);
  }
  return 0;
}

function handleFlashcards(studyData, rest, command) {
  const format = command === 'anki' ? 'tsv' : parseFlag(rest, 'format', 'tsv');
  if (format === 'json') {
    console.log(JSON.stringify(studyData.flashcards, null, 2));
  } else {
    process.stdout.write(formatAnkiTsv(studyData));
  }
  return 0;
}

function handleMarkdownOrJson(studyData, rest, formatFn, jsonKey) {
  const format = parseFlag(rest, 'format', 'md');
  if (format === 'json') {
    console.log(JSON.stringify(studyData[jsonKey], null, 2));
  } else {
    process.stdout.write(formatFn(studyData));
  }
  return 0;
}

function handleQuiz(studyData, rest) {
  const count = Math.max(1, Math.min(50, Number(parseFlag(rest, 'count', '10')) || 10));
  const topic = parseFlag(rest, 'topic', '');
  const pool = topic
    ? studyData.examBank.filter((q) => q.topicId === topic)
    : [...studyData.examBank];
  const limit = Math.min(Math.floor(count), pool.length);
  for (let index = 0; index < limit; index++) {
    const selectedIndex = index + Math.floor(Math.random() * (pool.length - index));
    [pool[index], pool[selectedIndex]] = [pool[selectedIndex], pool[index]];
  }
  const selected = pool.slice(0, limit);
  if (rest.includes('--json')) {
    console.log(JSON.stringify(selected, null, 2));
    return 0;
  }
  console.log(`# ${studyData.courseTitle} — Practice Quiz (${selected.length} questions)\n`);
  selected.forEach((q, idx) => {
    console.log(`${idx + 1}. [${q.topicTitle}] ${q.prompt}`);
    q.choices.forEach((c, ci) => {
      console.log(`   ${String.fromCharCode(65 + ci)}) ${c.label}`);
    });
    console.log('');
  });
  console.log('--- Answer Key ---');
  selected.forEach((q, idx) => {
    const rightIdx = q.choices.findIndex((c) => c.correct);
    const letter = rightIdx >= 0 ? String.fromCharCode(65 + rightIdx) : '?';
    console.log(`${idx + 1}: ${letter}${q.explanation ? ` — ${q.explanation}` : ''}`);
  });
  return 0;
}

function handleAudit(studyData) {
  const issues = [];
  if (studyData.stats.lessons === 0) issues.push('Course has 0 lessons');
  if (studyData.stats.flashcards === 0) issues.push('Course generated 0 flashcards');
  if (studyData.stats.glossaryTerms === 0) issues.push('Course generated 0 glossary terms');
  if (studyData.stats.examQuestions === 0) issues.push('Course generated 0 exam questions');
  if (!studyData.toolkit) issues.push('Course has no bespoke workbench toolkit attached');
  if (issues.length > 0) {
    console.error(`Audit found ${issues.length} issue(s):\n  - ${issues.join('\n  - ')}`);
    return 1;
  }
  console.log(
    `✓ Audit passed for ${studyData.courseTitle}: ${studyData.stats.lessons} lessons, ${studyData.stats.flashcards} flashcards, ${studyData.stats.glossaryTerms} glossary terms, ${studyData.stats.toolkitTools} workbench tools.`,
  );
  return 0;
}

const CLI_COMMANDS = {
  stats: handleStats,
  search: handleSearch,
  flashcards: (studyData, rest) => handleFlashcards(studyData, rest, 'flashcards'),
  anki: (studyData, rest) => handleFlashcards(studyData, rest, 'anki'),
  cheatsheet: (studyData, rest) =>
    handleMarkdownOrJson(studyData, rest, formatCheatSheetMarkdown, 'cheatsheet'),
  glossary: (studyData, rest) =>
    handleMarkdownOrJson(studyData, rest, formatGlossaryMarkdown, 'glossary'),
  quiz: handleQuiz,
  audit: handleAudit,
};

export function runCourseCli(studyData, argv = process.argv.slice(2)) {
  const [command = 'stats', ...rest] = argv;
  if (Object.hasOwn(CLI_COMMANDS, command)) return CLI_COMMANDS[command](studyData, rest);
  console.log(
    'Usage: npm run cli -- <stats|search|flashcards|anki|cheatsheet|glossary|quiz|audit> [--json|--format md|json|tsv]',
  );
  return command === 'help' || command === '--help' ? 0 : 1;
}

/** Compiles study-suite data from a TypeScript course pack and executes the CLI. */
export function runCoursePackCli(packInput, argv = process.argv.slice(2)) {
  return runCourseCli(compileCoursePackStudySuite(packInput), argv);
}
