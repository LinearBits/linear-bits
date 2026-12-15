import { accessSync, constants, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { javaLanguage } from '@codemirror/lang-java';
import type { PackLesson, PackLessonBlock } from '@linearbits/sdk/plugin';
import { packLessons } from '../../src/plugins/authoringCatalog.testSupport';
import {
  computeSnippetGateDigest,
  mapConcurrent,
  readSnippetGateCache,
  runCommandAsync,
  snippetGateConcurrency,
  writeSnippetGateCache,
} from './snippetGateRunner.mts';

type LessonCodeBlock = Extract<PackLessonBlock, { kind: 'code' }>;

const javaMicroCodingLessons = packLessons.filter((lesson) =>
  lesson.blocks.some(
    (block) => block.kind === 'code' && Boolean(block.run) && block.lang === 'java',
  ),
);
const pythonMicroCodingLessons = packLessons.filter((lesson) =>
  lesson.blocks.some(
    (block) => block.kind === 'code' && Boolean(block.run) && block.lang === 'python',
  ),
);

const normalize = (value: string) => value.replace(/\r\n?/g, '\n');

function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function commandAvailable(command: string): boolean {
  const result = spawnSync(command, ['-version'], { encoding: 'utf8', timeout: 10_000 });
  return !result.error;
}

function firstCommand(candidates: string[]): string | null {
  return (
    candidates.find((candidate) =>
      candidate.includes('/') ? executable(candidate) : commandAvailable(candidate),
    ) ?? null
  );
}

const isRunnableCodeBlock = (block: PackLessonBlock): block is LessonCodeBlock =>
  block.kind === 'code' && Boolean(block.run);

function runnableBlocks(
  lessons: readonly PackLesson[],
  language: 'java' | 'python',
  failures: string[],
) {
  return lessons.flatMap((lesson) => {
    const blocks = lesson.blocks.filter(isRunnableCodeBlock);
    if (blocks.length === 0) failures.push(`${lesson.id}: no runnable ${language} block`);
    return blocks.map((block, index) => ({ lesson, block, index }));
  });
}

function javaHasSyntaxError(code: string): boolean {
  const cursor = javaLanguage.parser.parse(code).cursor();
  do {
    if (cursor.type.isError) return true;
  } while (cursor.next());
  return false;
}

const python = firstCommand(['python3', 'python']);
const javaHome = process.env['JAVA_HOME'];
const javac = firstCommand([
  ...(javaHome ? [join(javaHome, 'bin', 'javac')] : []),
  '/opt/homebrew/opt/openjdk/bin/javac',
  'javac',
]);
const java = firstCommand([
  ...(javaHome ? [join(javaHome, 'bin', 'java')] : []),
  '/opt/homebrew/opt/openjdk/bin/java',
  'java',
]);

const gateDigest = computeSnippetGateDigest(
  'micro-coding-snippets',
  {
    python: Boolean(python),
    javaMode: Boolean(javac && java),
    pythonLessons: pythonMicroCodingLessons.map((lesson) => ({
      id: lesson.id,
      blocks: lesson.blocks.filter(isRunnableCodeBlock).map((b) => ({
        id: b.id,
        lang: b.lang,
        code: b.code,
        run: b.run,
      })),
    })),
    javaLessons: javaMicroCodingLessons.map((lesson) => ({
      id: lesson.id,
      blocks: lesson.blocks.filter(isRunnableCodeBlock).map((b) => ({
        id: b.id,
        lang: b.lang,
        code: b.code,
        run: b.run,
      })),
    })),
  },
  import.meta.url,
);

const cachedSummary = readSnippetGateCache('micro-coding-snippets', gateDigest);
if (cachedSummary) {
  console.log(cachedSummary);
  process.exit(0);
}

const workdir = mkdtempSync(join(tmpdir(), 'micro-coding-check-'));
const failures: string[] = [];
let pythonCount = 0;
let javaCount = 0;

try {
  const pythonTasks: Array<{
    label: string;
    file: string;
    directory: string;
    expectedStdout?: string;
  }> = [];

  for (const { lesson, block, index } of runnableBlocks(
    pythonMicroCodingLessons,
    'python',
    failures,
  )) {
    const label = `${lesson.id}:${block.id ?? index}`;
    if (block.lang !== 'python') {
      failures.push(`${label}: expected lang "python", received ${JSON.stringify(block.lang)}`);
      continue;
    }
    if (!python) {
      failures.push(`${label}: python3 or python is required`);
      continue;
    }

    pythonCount += 1;
    const directory = join(workdir, `python-${String(pythonCount).padStart(3, '0')}`);
    mkdirSync(directory);
    const file = join(directory, 'main.py');
    writeFileSync(file, block.code);
    pythonTasks.push({
      label,
      file,
      directory,
      expectedStdout: block.run?.expectedStdout,
    });
  }

  const javaTasks: Array<{
    label: string;
    directory: string;
    expectedStdout?: string;
  }> = [];

  for (const { lesson, block, index } of runnableBlocks(javaMicroCodingLessons, 'java', failures)) {
    const label = `${lesson.id}:${block.id ?? index}`;
    if (block.lang !== 'java') {
      failures.push(`${label}: expected lang "java", received ${JSON.stringify(block.lang)}`);
      continue;
    }
    if ((!javac || !java) && javaHasSyntaxError(block.code)) {
      failures.push(`${label}: Java parser found a syntax error`);
      continue;
    }
    if (
      !/\bpublic\s+class\s+Main\b/.test(block.code) ||
      !/\bstatic\s+void\s+main\s*\(/.test(block.code)
    ) {
      failures.push(`${label}: runnable Java must declare public class Main and static void main`);
      continue;
    }

    javaCount += 1;
    if (!javac || !java) continue;
    const directory = join(workdir, `java-${String(javaCount).padStart(3, '0')}`);
    mkdirSync(directory);
    writeFileSync(join(directory, 'Main.java'), block.code);
    javaTasks.push({
      label,
      directory,
      expectedStdout: block.run?.expectedStdout,
    });
  }

  const concurrency = snippetGateConcurrency();

  if (python && pythonTasks.length > 0) {
    const pyResults = await mapConcurrent(pythonTasks, concurrency, async (task) => {
      const compiled = await runCommandAsync(python, ['-m', 'py_compile', task.file], {
        cwd: task.directory,
      });
      if (compiled.error || compiled.status !== 0) {
        const detail =
          compiled.error?.message ||
          compiled.stderr.trim() ||
          compiled.stdout.trim() ||
          `exit ${compiled.status}`;
        return `${task.label}: ${python} -m py_compile ${task.file} failed: ${detail}`;
      }
      const result = await runCommandAsync(python, ['-I', task.file], { cwd: task.directory });
      if (result.error || result.status !== 0) {
        const detail =
          result.error?.message ||
          result.stderr.trim() ||
          result.stdout.trim() ||
          `exit ${result.status}`;
        return `${task.label}: ${python} -I ${task.file} failed: ${detail}`;
      }
      if (
        task.expectedStdout !== undefined &&
        normalize(result.stdout) !== normalize(task.expectedStdout)
      ) {
        return `${task.label}: stdout mismatch\nexpected ${JSON.stringify(task.expectedStdout)}\nreceived ${JSON.stringify(result.stdout)}`;
      }
      return null;
    });
    for (const failure of pyResults) {
      if (failure) failures.push(failure);
    }
  }

  if (javac && java && javaTasks.length > 0) {
    const javaResults = await mapConcurrent(javaTasks, concurrency, async (task) => {
      const compiled = await runCommandAsync(javac, ['Main.java'], { cwd: task.directory });
      if (compiled.error || compiled.status !== 0) {
        const detail =
          compiled.error?.message ||
          compiled.stderr.trim() ||
          compiled.stdout.trim() ||
          `exit ${compiled.status}`;
        return `${task.label}: ${javac} Main.java failed: ${detail}`;
      }
      const result = await runCommandAsync(java, ['-cp', task.directory, 'Main'], {
        cwd: task.directory,
      });
      if (result.error || result.status !== 0) {
        const detail =
          result.error?.message ||
          result.stderr.trim() ||
          result.stdout.trim() ||
          `exit ${result.status}`;
        return `${task.label}: ${java} -cp ${task.directory} Main failed: ${detail}`;
      }
      if (
        task.expectedStdout !== undefined &&
        normalize(result.stdout) !== normalize(task.expectedStdout)
      ) {
        return `${task.label}: stdout mismatch\nexpected ${JSON.stringify(task.expectedStdout)}\nreceived ${JSON.stringify(result.stdout)}`;
      }
      return null;
    });
    for (const failure of javaResults) {
      if (failure) failures.push(failure);
    }
  }
} finally {
  rmSync(workdir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(failures.join('\n\n'));
  process.exit(1);
}

const javaMode = javac && java ? 'compiled and ran' : 'parsed';
const summary = `✓ ${pythonCount} Python labs compiled and ran; ${javaCount} Java labs ${javaMode}; all expected stdout matched where executed.`;
writeSnippetGateCache('micro-coding-snippets', gateDigest, summary);
console.log(summary);
