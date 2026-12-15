import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const learnRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const padRoot = dirname(learnRoot);
const packageRoot = [learnRoot, padRoot]
  .map((root) => join(root, 'node_modules/@linear-anim/animations/src'))
  .find((path) => existsSync(join(path, 'imported/manifest.ts')));
if (!packageRoot) throw new Error('The installed animation source package is required.');
const assetRoot = join(padRoot, 'linear-memory/src/assets');
const outputPath = join(learnRoot, 'tmp/pdfs/problem-review/book-data.json');
const sourceHashes = new Map<string, string>();
const sourceParsingDiagnostics: { path: string; line: number; message: string }[] = [];
const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

function source(path: string): Buffer {
  const data = readFileSync(path);
  sourceHashes.set(path, digest(data));
  return data;
}

function sourceTree(path: string) {
  const tree = ts.createSourceFile(
    path,
    source(path).toString('utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  for (const diagnostic of (tree as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] })
    .parseDiagnostics) {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
    if (diagnostic.code !== 1005 || message !== "',' expected.")
      throw new Error(`${path}: ${message}`);
    sourceParsingDiagnostics.push({
      path,
      line: tree.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line + 1,
      message,
    });
  }
  return tree;
}

function constant(tree: ts.SourceFile, name: string): ts.Expression {
  let value: ts.Expression | undefined;
  for (const statement of tree.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name) {
        value = declaration.initializer;
      }
    }
  }
  if (!value) throw new Error(`Missing ${name} in ${tree.fileName}`);
  while (ts.isAsExpression(value) || ts.isSatisfiesExpression(value)) value = value.expression;
  return value;
}

function jsonConstant<T>(path: string, name: string): T {
  const tree = sourceTree(path);
  function literal(node: ts.Expression): unknown {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map((item) => literal(item));
    if (ts.isObjectLiteralExpression(node)) {
      const result: Record<string, unknown> = {};
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) || ts.isComputedPropertyName(property.name))
          throw new Error(`Nonliteral property in ${path}`);
        const key = property.name.text;
        if (Object.hasOwn(result, key)) throw new Error(`Duplicate property ${key} in ${path}`);
        result[key] = literal(property.initializer);
      }
      return result;
    }
    if (
      ts.isPrefixUnaryExpression(node) &&
      node.operator === ts.SyntaxKind.MinusToken &&
      ts.isNumericLiteral(node.operand)
    )
      return -Number(node.operand.text);
    throw new Error(`Nonliteral data in ${path}: ${ts.SyntaxKind[node.kind]}`);
  }
  return literal(constant(tree, name)) as T;
}

type Meta = {
  id: string;
  title: string;
  number?: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  summary: string;
  group: 'curated' | 'imported' | 'prep';
  timeComplexity: string;
  spaceComplexity: string;
};
type Brief = {
  statements: string[];
  pattern: string;
  recipe: string;
  equation?: string;
  cases: { label: string; input: string; output?: string; note?: string }[];
  runnerCases: { comparator: { kind: string } }[];
};
type ManifestProblem = {
  id: string;
  category?: string;
  categoryTitle?: string;
  topic?: string;
  topicTitle?: string;
  code: string;
};
type Training = {
  family: string;
  invariant: string;
  nextMove: string;
  guardrail: string;
  proof: string;
};
type Seed = { id: string; title: string; training: Training };
type Room = {
  roomId: string;
  logicalPath: string;
  sha256: string;
  dimensions: { width: number; height: number };
  metadata: {
    mnemonic: string;
    solutionCue: string;
    setting: { id: string; structure: string };
    props: { id: string; meaning: string }[];
    channels?: { trap?: string };
  };
};
type Selection = {
  itemId: string;
  canonicalLogicalPath: string;
  selectedRoomId: string;
  selectedVariant: string;
  selectedLogicalPath: string;
  selectedCatalogEntry: { sha256: string; bytes: number; width: number; height: number };
  publishedRooms: Room[];
};

const metas = jsonConstant<Meta[]>(
  join(learnRoot, 'src/plugins/_generated/pluginMeta.ts'),
  'PLUGIN_META',
);
const briefs = jsonConstant<Record<string, Brief>>(
  join(learnRoot, 'src/content/_generated/problemBriefs.ts'),
  'GENERATED_PROBLEM_BRIEFS',
);
const roomIndex = jsonConstant<Record<string, { hero?: string }>>(
  join(learnRoot, 'src/content/_generated/problemMemoryRoomIndex.ts'),
  'GENERATED_PROBLEM_MEMORY_ROOMS',
);
const manifestPaths = {
  imported: join(packageRoot, 'imported/manifest.ts'),
  prep: join(packageRoot, 'imported/prepManifest.ts'),
};
const imported = jsonConstant<ManifestProblem[]>(manifestPaths.imported, 'IMPORTED_DATA');
const prep = jsonConstant<ManifestProblem[]>(manifestPaths.prep, 'PREP_DATA');
const manifestById = new Map([...imported, ...prep].map((problem) => [problem.id, problem]));
const selections = (
  JSON.parse(
    source(
      existsSync(join(padRoot, 'packages/shared/src/assets/problem-room-selections.json'))
        ? join(padRoot, 'packages/shared/src/assets/problem-room-selections.json')
        : join(padRoot, 'node_modules/@linearbits/shared/dist/assets/problem-room-selections.json'),
    ).toString('utf8'),
  ) as { selections: Selection[] }
).selections;
const selectionByHero = new Map(
  selections.map((selection) => [selection.canonicalLogicalPath, selection]),
);
if (selectionByHero.size !== selections.length)
  throw new Error('Duplicate canonical room selection.');
const seedDir = join(learnRoot, 'src/content/dojo/problem');
const shardCount = Number(
  constant(
    sourceTree(join(seedDir, 'problemDojoSeedHash.ts')),
    'PROBLEM_DOJO_SEED_SHARD_COUNT',
  ).getText(),
);
if (!Number.isInteger(shardCount) || shardCount < 1) throw new Error('Invalid Dojo shard count.');
const seeds = new Map<string, Seed>();
for (let index = 0; index < shardCount; index += 1) {
  const path = join(seedDir, `_generated/problemDojoSeedShard${String(index).padStart(2, '0')}.ts`);
  for (const [id, seed] of Object.entries(
    jsonConstant<Record<string, Seed>>(path, 'PROBLEM_DOJO_SEEDS'),
  )) {
    if (seeds.has(id) || seed.id !== id)
      throw new Error(`Duplicate or mismatched Dojo seed: ${id}`);
    seeds.set(id, seed);
  }
}

function assertSameIds(label: string, ids: string[], expected: Set<string>) {
  const actual = new Set(ids);
  const missing = [...expected].filter((id) => !actual.has(id));
  const extra = ids.filter((id) => !expected.has(id));
  if (actual.size !== ids.length || missing.length || extra.length) {
    throw new Error(
      `${label} coverage differs: missing=${missing.join(', ')}; extra=${extra.join(', ')}`,
    );
  }
}

const catalogIds = new Set(metas.map((meta) => meta.id));
if (metas.length !== 381 || catalogIds.size !== 381)
  throw new Error('Expected all 381 unique catalog problems.');
assertSameIds('Brief', Object.keys(briefs), catalogIds);
assertSameIds('Dojo', [...seeds.keys()], catalogIds);
assertSameIds(
  'Imported/prep code',
  [...manifestById.keys()],
  new Set(metas.filter((meta) => meta.group !== 'curated').map((meta) => meta.id)),
);

const curatedGroups: Record<string, string> = {
  'union-find': 'graphs',
  'tree-traversals': 'trees',
  trie: 'tries',
  'binary-search': 'binary-search',
  'binary-search-recursive': 'binary-search',
  'two-sum-sorted': 'arrays',
  'max-subarray-sum-k': 'sliding-window',
  'longest-substring': 'sliding-window',
  'reverse-linked-list': 'linked-lists',
  'linked-list-cycle': 'linked-lists',
  'bubble-sort': 'sorting',
  'selection-sort': 'sorting',
  'insertion-sort': 'sorting',
  'quick-sort': 'sorting',
  'merge-sort': 'sorting',
  'heap-sort': 'sorting',
  'heap-operations': 'heaps',
  'n-queens': 'backtracking',
  'interval-scheduling': 'intervals',
};
const groupTitles = new Map<string, string>([
  ['graphs', 'Graphs'],
  ['dynamic-programming', 'Dynamic Programming'],
  ['heaps', 'Heaps'],
]);
for (const problem of [...imported, ...prep]) {
  const id = problem.category === 'graph' ? 'graphs' : (problem.category ?? problem.topic!);
  if (!groupTitles.has(id)) groupTitles.set(id, problem.categoryTitle ?? problem.topicTitle!);
}

function required(value: string | undefined, label: string): string {
  if (!value?.trim()) throw new Error(`Missing ${label}`);
  return value;
}

function curatedCode(path: string): string {
  const tree = sourceTree(path);
  const value = constant(tree, 'goSolution');
  if (!ts.isStringLiteral(value) && !ts.isNoSubstitutionTemplateLiteral(value)) {
    throw new Error(`Canonical Go code must be a literal: ${path}`);
  }
  let linked = false;
  function visit(node: ts.Node) {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(tree) === 'code' &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      const fields = new Map(
        node.initializer.properties
          .filter(ts.isPropertyAssignment)
          .map((field) => [field.name.getText(tree), field.initializer]),
      );
      const text = fields.get('text');
      const lang = fields.get('lang');
      if (
        text &&
        ts.isIdentifier(text) &&
        text.text === 'goSolution' &&
        lang &&
        ts.isStringLiteral(lang) &&
        lang.text === 'go'
      )
        linked = true;
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (!linked) throw new Error(`goSolution is not the plugin's canonical Go code: ${path}`);
  return value.text;
}

function webpDimensions(data: Buffer, path: string) {
  if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP')
    throw new Error(`Invalid WebP: ${path}`);
  for (let offset = 12; offset + 8 <= data.length;) {
    const chunk = data.toString('ascii', offset, offset + 4);
    const length = data.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + length > data.length) throw new Error(`Truncated WebP: ${path}`);
    if (chunk === 'VP8X')
      return {
        width: data.readUIntLE(start + 4, 3) + 1,
        height: data.readUIntLE(start + 7, 3) + 1,
      };
    if (chunk === 'VP8 ')
      return {
        width: data.readUInt16LE(start + 6) & 0x3fff,
        height: data.readUInt16LE(start + 8) & 0x3fff,
      };
    if (chunk === 'VP8L') {
      const bits = data.readUInt32LE(start + 1);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    offset = start + length + (length % 2);
  }
  throw new Error(`Missing WebP dimensions: ${path}`);
}

const usedSelectionIds = new Set<string>();
const problems = metas.map((meta) => {
  const brief = briefs[meta.id];
  const seed = seeds.get(meta.id)!;
  if (seed.title !== meta.title) throw new Error(`Stale Dojo title: ${meta.id}`);
  const manifest = manifestById.get(meta.id);
  const groupId =
    meta.group === 'curated'
      ? curatedGroups[meta.id]
      : manifest!.category === 'graph'
        ? 'graphs'
        : (manifest!.category ?? manifest!.topic!);
  const groupTitle = required(groupTitles.get(groupId), `${meta.id} group`);
  const sourcePath =
    meta.group === 'curated' ? join(packageRoot, meta.id, 'index.tsx') : manifestPaths[meta.group];
  const code = required(
    meta.group === 'curated' ? curatedCode(sourcePath) : manifest!.code,
    `${meta.id} code`,
  );
  const hero = roomIndex[meta.id]?.hero;
  const selection = selectionByHero.get(`memory-scenes/problems/${hero}.webp`);
  if (!selection || selection.selectedVariant !== 'extended')
    throw new Error(`Missing selected extended room: ${meta.id}`);
  if (usedSelectionIds.has(selection.itemId))
    throw new Error(`Room reused across problems: ${selection.itemId}`);
  usedSelectionIds.add(selection.itemId);
  const room = selection.publishedRooms.find(
    (item) =>
      item.roomId === selection.selectedRoomId &&
      item.logicalPath === selection.selectedLogicalPath,
  );
  if (!room) throw new Error(`Selected room metadata is missing: ${meta.id}`);
  const path = resolve(assetRoot, room.logicalPath);
  if (!path.startsWith(`${assetRoot}/`)) throw new Error(`Room path escapes assets: ${meta.id}`);
  const bytes = source(path);
  const sha256 = sourceHashes.get(path)!;
  const dimensions = webpDimensions(bytes, path);
  const catalog = selection.selectedCatalogEntry;
  if (
    sha256 !== room.sha256 ||
    sha256 !== catalog.sha256 ||
    bytes.length !== catalog.bytes ||
    dimensions.width !== room.dimensions.width ||
    dimensions.height !== room.dimensions.height ||
    dimensions.width !== catalog.width ||
    dimensions.height !== catalog.height
  ) {
    throw new Error(`Selected room hash, size, or dimension mismatch: ${meta.id}`);
  }
  if (brief.statements.length !== 2 || !brief.cases.length || !brief.runnerCases.length)
    throw new Error(`Incomplete brief: ${meta.id}`);
  const training = Object.fromEntries(
    ['family', 'invariant', 'nextMove', 'guardrail', 'proof'].map((key) => [
      key,
      required(seed.training[key as keyof Training], `${meta.id} training.${key}`),
    ]),
  ) as Training;
  return {
    id: meta.id,
    title: meta.title,
    ...(meta.number ? { number: meta.number } : {}),
    difficulty: meta.difficulty,
    groupId,
    groupTitle,
    summary: required(meta.summary, `${meta.id} summary`),
    statements: brief.statements.map((statement) => required(statement, `${meta.id} statement`)),
    pattern: required(brief.pattern, `${meta.id} pattern`),
    recipe: required(brief.recipe, `${meta.id} recipe`),
    time: required(meta.timeComplexity, `${meta.id} time`),
    space: required(meta.spaceComplexity, `${meta.id} space`),
    cases: brief.cases.map((example) => ({
      ...example,
      outputKind: 'visual-verdict',
      outputLabel: 'Illustrated outcome',
    })),
    equations: brief.equation ? [brief.equation] : [],
    code,
    codeLanguage: 'go',
    sourcePath,
    codeSha256: digest(code),
    training,
    room: {
      path,
      logicalPath: room.logicalPath,
      sha256,
      dimensions,
      mnemonic: required(room.metadata.mnemonic, `${meta.id} room mnemonic`),
      solutionCue: required(room.metadata.solutionCue, `${meta.id} room solution cue`),
      setting: room.metadata.setting,
      props: room.metadata.props ?? [],
      trap: room.metadata.channels?.trap ?? '',
    },
  };
});

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const groupOrder = [
  'graphs',
  'dynamic-programming',
  ...[...new Set(problems.map((problem) => problem.groupId))]
    .filter((id) => id !== 'graphs' && id !== 'dynamic-programming')
    .sort((left, right) => collator.compare(groupTitles.get(left)!, groupTitles.get(right)!)),
];
const difficultyRank = { Easy: 0, Medium: 1, Hard: 2 };
problems.sort(
  (left, right) =>
    groupOrder.indexOf(left.groupId) - groupOrder.indexOf(right.groupId) ||
    difficultyRank[left.difficulty] - difficultyRank[right.difficulty] ||
    collator.compare(left.title, right.title) ||
    collator.compare(left.id, right.id),
);
const groups = groupOrder.map((id) => ({
  id,
  title: groupTitles.get(id)!,
  count: problems.filter((problem) => problem.groupId === id).length,
}));
if (groups[0].count !== 33 || groups[1].count !== 29 || usedSelectionIds.size !== 381)
  throw new Error('Problem/room/group coverage failed.');
assertSameIds(
  'Export',
  problems.map((problem) => problem.id),
  catalogIds,
);

const maxText: Record<string, { id: string; length: number }> = {};
function recordText(value: unknown, field: string, id: string) {
  if (typeof value === 'string') {
    if (!maxText[field] || value.length > maxText[field].length)
      maxText[field] = { id, length: value.length };
  } else if (Array.isArray(value)) value.forEach((item) => recordText(item, `${field}[]`, id));
  else if (value && typeof value === 'object')
    Object.entries(value).forEach(([key, item]) =>
      recordText(item, field ? `${field}.${key}` : key, id),
    );
}
problems.forEach((problem) => recordText(problem, '', problem.id));
source(fileURLToPath(import.meta.url));
const stats = {
  sourceParsingDiagnostics,
  sourceGroups: Object.fromEntries(
    ['curated', 'imported', 'prep'].map((group) => [
      group,
      metas.filter((meta) => meta.group === group).length,
    ]),
  ),
  difficulty: Object.fromEntries(
    Object.keys(difficultyRank).map((difficulty) => [
      difficulty,
      metas.filter((meta) => meta.difficulty === difficulty).length,
    ]),
  ),
  codeCount: problems.length,
  roomCount: usedSelectionIds.size,
  trainingCount: seeds.size,
  caseCount: problems.reduce((sum, problem) => sum + problem.cases.length, 0),
  equationCount: problems.reduce((sum, problem) => sum + problem.equations.length, 0),
  caseOutputKind: 'visual-verdict',
  runnerVerification:
    'Not executed by this local export; illustrated outcomes are source visual verdicts.',
  weakOnlyRunnerIds: metas
    .filter((meta) =>
      briefs[meta.id].runnerCases.every((item) => item.comparator.kind === 'predicate'),
    )
    .map((meta) => meta.id),
  missingRoomTrapIds: problems.filter((problem) => !problem.room.trap).map((problem) => problem.id),
  assetDimensions: [
    ...new Set(
      problems.map(
        (problem) => `${problem.room.dimensions.width}x${problem.room.dimensions.height}`,
      ),
    ),
  ].sort(),
  maxCodeLines: Math.max(...problems.map((problem) => problem.code.split('\n').length)),
  maxCodeLineCharacters: Math.max(
    ...problems.flatMap((problem) => problem.code.split('\n').map((line) => line.length)),
  ),
  maxText,
};
const output = {
  title: 'The Problem Solving Notebook',
  catalogCount: metas.length,
  groupOrder,
  groups,
  problems,
  sources: [...sourceHashes]
    .sort(([left], [right]) => collator.compare(left, right))
    .map(([path, sha256]) => ({ path, sha256 })),
  stats,
};
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      outputPath,
      catalogCount: output.catalogCount,
      groups,
      sourceCount: output.sources.length,
      roomCount: stats.roomCount,
      assetDimensions: stats.assetDimensions,
      maxCodeLines: stats.maxCodeLines,
      maxCodeLineCharacters: stats.maxCodeLineCharacters,
      missingRoomTraps: stats.missingRoomTrapIds.length,
      maxText,
    },
    null,
    2,
  ),
);
