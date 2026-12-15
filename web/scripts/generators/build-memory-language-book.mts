import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { parseGrammarMarkdown } from '@/content/memoryRoomGrammar/parseGrammarMarkdown';
import type { GrammarBlock } from '@/content/memoryRoomGrammar/types';
import {
  buildCipherEntries,
  CIPHER_CATEGORIES,
  CIPHER_CATEGORY_RULES,
} from '@/content/cipherEntries';
import {
  resolvePrivateBitsPath,
  writablePrivateBitsPath,
} from '../../../scripts/lib/private-repo.mjs';
import { memoryLanguageGrammarSource } from './publicMemoryLanguageSource.mts';
import {
  memoryLanguagePath,
  requireMemoryLanguage,
  skipWithoutMemoryLanguage,
} from '../lib/memoryLanguage.mjs';

if (process.argv.includes('--check') && skipWithoutMemoryLanguage('check-memory-language-book')) {
  process.exit(0);
}
requireMemoryLanguage('build-memory-language-book');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const monorepoRoot = resolve(root, '..');
const manuscriptPath = 'docs/memory-language-book.md';
const manuscript = parseGrammarMarkdown(readFileSync(memoryLanguagePath(manuscriptPath), 'utf8'), {
  path: manuscriptPath,
});
const entries = buildCipherEntries();
const chapters = manuscript.sections.filter((section) => section.level === 2);
if (chapters.length < 16) throw new Error('The book needs its complete 16-chapter manuscript.');
const grammarSource = memoryLanguageGrammarSource(root).markdown;
const grammar = parseGrammarMarkdown(grammarSource);
const ruleSummaries = JSON.parse(
  readFileSync(memoryLanguagePath('docs/memory-language-rule-summaries.json'), 'utf8'),
) as { version: string; sections: { id: string; summary: string }[] };
if (
  ruleSummaries.version !== grammar.version ||
  grammar.version !== MEMORY_LANGUAGE_SHOWCASE.version ||
  ruleSummaries.sections.length !== grammar.sections.length ||
  ruleSummaries.sections.some(
    (section, index) => section.id !== grammar.sections[index]?.id || !section.summary.trim(),
  )
)
  throw new Error('The rule summaries must cover every canonical grammar section in source order.');
let grammarLeafCount = 1 + grammar.sections.length;
let grammarChecklistCount = 0;
function countGrammarLeaves(blocks: GrammarBlock[]): void {
  for (const block of blocks) {
    if (block.kind === 'list') {
      for (const item of block.items) {
        grammarLeafCount += 1;
        if (item.checked !== undefined) grammarChecklistCount += 1;
        countGrammarLeaves(item.children ?? []);
      }
    } else if (block.kind === 'table') {
      grammarLeafCount +=
        block.header.length + block.rows.reduce((sum, row) => sum + row.length, 0);
    } else if (block.kind !== 'rule') grammarLeafCount += 1;
  }
}
countGrammarLeaves(grammar.intro);
for (const section of grammar.sections) countGrammarLeaves(section.blocks);
const grammarCoverage = {
  version: grammar.version,
  sourceDigest: createHash('sha256').update(grammarSource).digest('hex'),
  sectionCount: grammar.sections.length,
  leafCount: grammarLeafCount,
  checklistCount: grammarChecklistCount,
};
for (const entry of entries) {
  if (!entry.art || !existsSync(join(root, 'public', entry.art.thumb))) {
    throw new Error(`Missing book illustration: ${entry.key}`);
  }
}
const cast = [...MEMORY_LANGUAGE_SHOWCASE.owners, ...MEMORY_LANGUAGE_SHOWCASE.humans].map(
  (person) => ({
    ...person,
    art: `/assets/memory-language/book-cast/${person.key}.webp`,
    owner: MEMORY_LANGUAGE_SHOWCASE.owners.some((owner) => owner.key === person.key),
  }),
);

interface BookExample {
  id: string;
  topic: string;
  title: string;
  task: string;
  example: { input: string; output: string };
  steps: string[];
  remember: string;
  guard: string;
  time: string;
  space: string;
  sceneKey: string;
  codeMarker: string;
  sharedMarkers: string[];
  diagram: { kind: string; labels: string[]; trace: string[] };
}
interface BookScene {
  id: string;
  path: string;
  source: string;
  sourceDigest: string;
  alt: string;
  sceneNote: string;
}
const exampleMetadata = JSON.parse(
  readFileSync(memoryLanguagePath('docs/memory-language-book-examples.json'), 'utf8'),
) as { examples: BookExample[] };
const goSource = readFileSync(join(root, 'scripts/book/examples.go'), 'utf8');
const pdfRel = 'web/public/downloads/memory-language-book.pdf';
const coverRel = 'web/public/downloads/memory-language-book-cover.webp';
const manifestRel = 'web/public/downloads/memory-language-book.json';
const pdfFile = resolvePrivateBitsPath(monorepoRoot, pdfRel);
const coverFile = resolvePrivateBitsPath(monorepoRoot, coverRel);
const manifestFile = resolvePrivateBitsPath(monorepoRoot, manifestRel);
const sceneDirectory = join(root, 'public/assets/memory-language/book-problems');
const sceneManifestPath = join(sceneDirectory, 'sources.json');
const checking = process.argv.includes('--check');
const downloads = [manifestFile, pdfFile, coverFile].filter(Boolean).length;
if (checking && downloads > 0 && downloads < 3) {
  throw new Error(
    'Incomplete Memory Language book download bundle. Supply its PDF, cover and manifest together.',
  );
}
const sourceOnly = checking && !existsSync(sceneManifestPath);
const sceneManifest = sourceOnly
  ? null
  : (JSON.parse(readFileSync(sceneManifestPath, 'utf8')) as {
      scenes: BookScene[];
    });
for (const scene of sceneManifest?.scenes ?? []) {
  const sourcePath = scene.source.startsWith('web/assets/')
    ? memoryLanguagePath(scene.source.slice('web/'.length))
    : scene.source.startsWith('web/')
      ? resolve(root, '..', scene.source)
      : scene.source.startsWith('Designed-Asset/')
        ? memoryLanguagePath('catalog', 'designed', scene.source.slice('Designed-Asset/'.length))
        : null;
  if (!sourcePath) continue;
  if (!existsSync(sourcePath)) {
    if (scene.source.startsWith('web/')) {
      throw new Error(`Missing book scene source: ${scene.id}`);
    }
    continue;
  }
  const actualDigest = createHash('sha256').update(readFileSync(sourcePath)).digest('hex');
  if (actualDigest !== scene.sourceDigest) {
    throw new Error(`Book scene source digest changed: ${scene.id}`);
  }
}
const excerpts = new Map(
  Array.from(
    goSource.matchAll(/\/\/book:begin ([a-z0-9-]+)\n([\s\S]*?)\/\/book:end \1/g),
    (match) => [match[1], match[2].trim().replace(/\t/g, '    ')],
  ),
);
const conceptDiagramIds = [
  'room-sentence',
  'evidence-inference-code',
  'independent-signals',
  'algorithm-to-scene',
  'recall-loop',
  'alias-vs-copy',
  'dp-directions',
  'window-vs-pointers',
  'rollback',
];
const expectedDiagramPaths = [
  ...conceptDiagramIds,
  ...exampleMetadata.examples.map((example) => example.id),
].map((id) => `/downloads/memory-language-diagrams/${id}.svg`);
const topics = ['arrays', 'linked-lists', 'graphs', 'dp'];
if (
  exampleMetadata.examples.length !== 12 ||
  new Set(exampleMetadata.examples.map((example) => example.id)).size !== 12 ||
  topics.some(
    (topic) => exampleMetadata.examples.filter((example) => example.topic === topic).length !== 3,
  )
) {
  throw new Error(
    'The visual book requires exactly three unique Go examples for each of four topics.',
  );
}
if (
  sceneManifest &&
  (sceneManifest.scenes.length !== 12 ||
    new Set(sceneManifest.scenes.map((scene) => scene.id)).size !== 12 ||
    sceneManifest.scenes.some((scene) => !scene.alt.trim()))
)
  throw new Error(
    'The visual book requires twelve unique scenes with descriptive alternative text.',
  );
const examples = exampleMetadata.examples.map((example) => {
  const code = excerpts.get(example.codeMarker);
  const scene = sceneManifest?.scenes.find((scene) => scene.id === example.id);
  if (!code || (sceneManifest && (!scene || !existsSync(join(root, 'public', scene.path)))))
    throw new Error(`Missing Go excerpt or memory scene: ${example.id}`);
  const sharedCode = example.sharedMarkers
    .map((marker) => {
      const shared = excerpts.get(marker);
      if (!shared) throw new Error(`Missing shared Go excerpt: ${marker}`);
      return shared;
    })
    .join('\n\n');
  if (code.split('\n').some((line) => line.length > 80))
    throw new Error(`Go excerpt too wide: ${example.id}`);
  return { ...example, code, sharedCode, scene };
});
const payload = {
  cast,
  examples,
  title: 'Memory Language',
  author: 'Ahmed Abdelmaaboud',
  subtitle: 'Concise lessons, complete rules, and twelve Go labs',
  version: MEMORY_LANGUAGE_SHOWCASE.version,
  manuscript,
  grammar,
  ruleSummaries: ruleSummaries.sections,
  grammarCoverage,
  entries,
  categories: CIPHER_CATEGORIES,
  categoryRules: CIPHER_CATEGORY_RULES,
  showcase: MEMORY_LANGUAGE_SHOWCASE,
};
const digest = createHash('sha256');
digest.update(JSON.stringify(payload));
for (const source of [
  'scripts/generators/build-memory-language-book.mts',
  'scripts/book/render-memory-language-book.py',
  'scripts/book/create-author-editions.py',
  'scripts/book/requirements.txt',
  'scripts/book/book_diagrams.py',
  'scripts/book/book_rules.py',
  'scripts/book/examples.go',
  'scripts/book/fonts/Excalifont-Regular.ttf',
  'public/assets/fonts/excalifont/excalifont-latin.woff2',
  'scripts/book/art-viewports.json',
])
  digest.update(readFileSync(join(root, source)));
for (const entry of entries) digest.update(readFileSync(join(root, 'public', entry.art!.thumb)));
const artViewports = JSON.parse(
  readFileSync(join(root, 'scripts/book/art-viewports.json'), 'utf8'),
) as Record<string, [number, number, number, number]>;
for (const key of Object.keys(artViewports).sort()) {
  const entry = entries.find((candidate) => candidate.key === key);
  if (!entry?.art?.sheet) throw new Error(`Missing book illustration sheet: ${key}`);
  digest.update(readFileSync(join(root, 'public', entry.art.sheet)));
}
for (const person of cast) digest.update(readFileSync(join(root, 'public', person.art)));
for (const example of examples)
  if (example.scene) digest.update(readFileSync(join(root, 'public', example.scene.path)));
const sourceDigest = digest.digest('hex');
const outputDirectory = writablePrivateBitsPath(monorepoRoot, 'web/public/downloads');
const writablePublicRoot = writablePrivateBitsPath(monorepoRoot, 'web/public');
const pdfPath = '/downloads/memory-language-book.pdf';
const coverPath = '/downloads/memory-language-book-cover.webp';
const writePdfFile = writablePrivateBitsPath(monorepoRoot, pdfRel);
const writeCoverFile = writablePrivateBitsPath(monorepoRoot, coverRel);
const writeManifestFile = writablePrivateBitsPath(monorepoRoot, manifestRel);
const metadataFile = join(root, 'src/content/_generated/memoryLanguageBook.ts');
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

async function metadataSource(metadata: object): Promise<string> {
  return format(
    `// Generated by build-memory-language-book.mts. Do not edit.\nexport const MEMORY_LANGUAGE_BOOK = ${JSON.stringify(metadata)} as const;\n`,
    { parser: 'typescript', singleQuote: true },
  );
}

if (process.argv.includes('--check')) {
  if (sourceOnly || !manifestFile || !pdfFile || !coverFile) {
    if (sourceOnly)
      console.log('The book scene manifest is absent. Checking public examples and metadata.');
    const metadataText = readFileSync(metadataFile, 'utf8');
    if (
      !metadataText.includes(`pdfPath: '${pdfPath}?v=`) ||
      !metadataText.includes(`coverPath: '${coverPath}?v=`) ||
      !metadataText.includes(`version: '${payload.version}'`)
    ) {
      throw new Error(
        'Committed Memory Language book metadata does not match the source version or download contract.',
      );
    }
    console.log(
      `Memory Language book source inputs and metadata verified (${entries.length} illustrated entries).`,
    );
    process.exit(0);
  }
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as {
    sourceDigest: string;
    pdfDigest: string;
    coverDigest: string;
    diagrams: { path: string; digest: string }[];
    grammarCoverage: typeof grammarCoverage;
    ruleReference: {
      firstPage: number;
      lastPage: number;
      sectionCount: number;
      verifiedLeaves: number;
    };
    metadata: { fileBytes: number; pageCount: number; author: string };
  };
  const resolveDiagramFile = (relPath: string) => {
    const resolved = resolvePrivateBitsPath(
      monorepoRoot,
      `web/public/${relPath.replace(/^\/+/, '')}`,
    );
    if (!resolved) throw new Error(`Missing book diagram: ${relPath}`);
    return resolved;
  };
  if (
    manifest.sourceDigest !== sourceDigest ||
    manifest.metadata.author !== payload.author ||
    JSON.stringify(manifest.grammarCoverage) !== JSON.stringify(grammarCoverage) ||
    manifest.ruleReference?.sectionCount !== grammarCoverage.sectionCount ||
    manifest.ruleReference?.verifiedLeaves !== grammarCoverage.leafCount ||
    !Number.isInteger(manifest.ruleReference?.firstPage) ||
    manifest.ruleReference.firstPage < 1 ||
    !Number.isInteger(manifest.ruleReference?.lastPage) ||
    manifest.ruleReference.lastPage < manifest.ruleReference.firstPage ||
    manifest.ruleReference.lastPage >= manifest.metadata.pageCount ||
    manifest.pdfDigest !== sha(pdfFile) ||
    manifest.coverDigest !== sha(coverFile) ||
    !Array.isArray(manifest.diagrams) ||
    manifest.diagrams.length !== expectedDiagramPaths.length ||
    expectedDiagramPaths.some(
      (path) => manifest.diagrams.filter((diagram) => diagram.path === path).length !== 1,
    ) ||
    manifest.diagrams.some((diagram) => sha(resolveDiagramFile(diagram.path)) !== diagram.digest) ||
    manifest.metadata.fileBytes !== readFileSync(pdfFile).length ||
    !Number.isInteger(manifest.metadata.pageCount) ||
    manifest.metadata.pageCount < chapters.length ||
    (await metadataSource(manifest.metadata)) !== readFileSync(metadataFile, 'utf8') ||
    readFileSync(pdfFile).subarray(0, 5).toString() !== '%PDF-'
  )
    throw new Error('Memory Language book is stale. Run npm run build-memory-language-book.');
  if (process.argv.includes('--dist')) {
    const distPdf = join(root, 'dist', pdfPath);
    const distCover = join(root, 'dist', coverPath);
    if (
      sha(distPdf) !== manifest.pdfDigest ||
      sha(distCover) !== manifest.coverDigest ||
      manifest.diagrams.some(
        (diagram) => sha(join(root, 'dist', diagram.path)) !== diagram.digest,
      ) ||
      readFileSync(join(root, 'dist/downloads/memory-language-book.json'), 'utf8') !==
        readFileSync(manifestFile, 'utf8')
    ) {
      throw new Error(
        'Built Memory Language downloads differ from the validated public artifacts.',
      );
    }
  }
  console.log(
    `Memory Language book current: ${manifest.metadata.pageCount} pages, ${entries.length} illustrated entries.`,
  );
} else {
  mkdirSync(outputDirectory, { recursive: true });
  const temporary = mkdtempSync(join(tmpdir(), 'memory-language-book-'));
  try {
    const dataFile = join(temporary, 'book.json');
    const resultFile = join(temporary, 'result.json');
    const basePdf = join(temporary, 'memory-language-base.pdf');
    writeFileSync(dataFile, JSON.stringify(payload));
    function resolvePython(): string {
      if (process.env.MEMORY_LANGUAGE_BOOK_PYTHON) return process.env.MEMORY_LANGUAGE_BOOK_PYTHON;
      const repoVenv = resolve(root, '../.runtime/python-venv/bin/python3');
      if (existsSync(repoVenv)) return repoVenv;
      return 'python3';
    }

    const tempPublic = join(temporary, 'public');
    mkdirSync(tempPublic, { recursive: true });
    symlinkSync(join(root, 'public/assets'), join(tempPublic, 'assets'));

    const pythonBin = resolvePython();
    execFileSync(
      pythonBin,
      [
        join(root, 'scripts/book/render-memory-language-book.py'),
        '--data',
        dataFile,
        '--public',
        tempPublic,
        '--pdf',
        basePdf,
        '--cover',
        writeCoverFile,
        '--result',
        resultFile,
      ],
      { stdio: 'inherit' },
    );
    execFileSync(
      pythonBin,
      [
        join(root, 'scripts/book/create-author-editions.py'),
        '--source',
        basePdf,
        '--output',
        writePdfFile,
        '--kind',
        'guide',
        '--cover',
        writeCoverFile,
        '--report',
        join(temporary, 'authorship-qa.json'),
      ],
      { stdio: 'inherit' },
    );
    const result = JSON.parse(readFileSync(resultFile, 'utf8')) as {
      pageCount: number;
      diagrams: string[];
      ruleReference: {
        firstPage: number;
        lastPage: number;
        sectionCount: number;
        verifiedLeaves: number;
      };
    };
    if (
      result.ruleReference?.sectionCount !== grammarCoverage.sectionCount ||
      result.ruleReference?.verifiedLeaves !== grammarCoverage.leafCount
    )
      throw new Error(
        'The rendered reference must verify every canonical grammar section and text leaf.',
      );
    if (
      result.diagrams.length !== expectedDiagramPaths.length ||
      expectedDiagramPaths.some(
        (path) => result.diagrams.filter((item) => item === path).length !== 1,
      )
    )
      throw new Error('The book renderer omitted or duplicated an expected SVG diagram.');
    const targetDiagramsDir = join(outputDirectory, 'memory-language-diagrams');
    rmSync(targetDiagramsDir, { recursive: true, force: true });
    cpSync(join(tempPublic, 'downloads/memory-language-diagrams'), targetDiagramsDir, {
      recursive: true,
    });
    const diagrams = result.diagrams.map((path) => ({
      path,
      digest: sha(join(writablePublicRoot, path.replace(/^\/+/, ''))),
    }));
    const metadata = {
      title: payload.title,
      author: payload.author,
      subtitle: payload.subtitle,
      version: payload.version,
      pageCount: result.pageCount,
      fileBytes: readFileSync(writePdfFile).length,
      pdfPath: `${pdfPath}?v=${sha(writePdfFile).slice(0, 16)}`,
      coverPath: `${coverPath}?v=${sha(writeCoverFile).slice(0, 16)}`,
    };
    writeFileSync(metadataFile, await metadataSource(metadata));
    writeFileSync(
      writeManifestFile,
      `${JSON.stringify(
        {
          sourceDigest,
          pdfDigest: sha(writePdfFile),
          coverDigest: sha(writeCoverFile),
          chapterCount: chapters.length + topics.length,
          foundationChapterCount: chapters.length,
          illustratedEntryCount: entries.length,
          castCount: cast.length,
          goExampleCount: examples.length,
          problemTopicCount: topics.length,
          diagrams,
          inferenceCount: payload.showcase.inferences.length,
          grammarCoverage,
          ruleReference: result.ruleReference,
          metadata,
        },
        null,
        2,
      )}\n`,
    );
    console.log(
      `Built Memory Language book: ${result.pageCount} pages, ${entries.length} illustrated entries.`,
    );
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
