import type {
  AuthoredCourse as CourseDef,
  AuthoredCourseItem as ItemDef,
  AuthoredLessonBlock as LessonBlock,
  AuthoredLesson as LessonDef,
} from './courseAuthoring.js';

export type MicroCodingConceptSources = Readonly<
  Record<string, Partial<Record<MicroCodingLanguage, string[]>>>
>;
export type MicroCodingLanguage = 'java' | 'python';

type MicroCodingFacet =
  | 'backtracking'
  | 'bfs'
  | 'binary-search'
  | 'bits'
  | 'dp'
  | 'grid'
  | 'heap'
  | 'linked-list'
  | 'maps'
  | 'monotonic'
  | 'prefix'
  | 'queue'
  | 'recursion'
  | 'sorting'
  | 'tree'
  | 'trie'
  | 'two-pointers'
  | 'union-find';

export interface MicroCodingTopicSpec {
  id: string;
  title: string;
  summary: string;
}

export interface MicroCodingLessonSpec {
  id: string;
  topicId: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  tags?: string[];
  facet?: MicroCodingFacet;
  intro: string;
  syntax: Array<[string, string]>;
  code: string;
  expectedStdout: string;
  challenge: string;
  seenIn: string;
  variations: string[];
  warning?: string;
  keyPoints: string[];
}

const MICRO_CODING_CONCEPT_FACETS = {
  'concept:backtrack-undo': 'backtracking',
  'concept:binary-search-bound': 'binary-search',
  'concept:binary-search-init': 'binary-search',
  'concept:binary-search-mid': 'binary-search',
  'concept:carry-digit': 'bits',
  'concept:dequeue': 'queue',
  'concept:dp-transition': 'dp',
  'concept:dummy-node': 'linked-list',
  'concept:enqueue': 'queue',
  'concept:fast-slow-pointer': 'linked-list',
  'concept:flood-mark': 'grid',
  'concept:grid-dims': 'grid',
  'concept:grid-dirs': 'grid',
  'concept:guard-empty': 'recursion',
  'concept:hashmap-count': 'maps',
  'concept:in-bounds': 'grid',
  'concept:list-advance': 'linked-list',
  'concept:memo-hit': 'dp',
  'concept:mono-stack': 'monotonic',
  'concept:neighbor-relax': 'bfs',
  'concept:node-struct': 'tree',
  'concept:path-snapshot': 'backtracking',
  'concept:prefix-sum': 'prefix',
  'concept:reverse-links': 'linked-list',
  'concept:running-best': 'dp',
  'concept:sort-call': 'sorting',
  'concept:swap': 'heap',
  'concept:trie-descend': 'trie',
  'concept:two-pointer-move': 'two-pointers',
  'concept:union-find': 'union-find',
  'concept:visited-mark': 'grid',
  'concept:window-slide': 'two-pointers',
  'concept:xor-fold': 'bits',
} as const satisfies Record<string, MicroCodingFacet>;

export interface MicroCodingConceptCoverage {
  conceptKey: string;
  facet: MicroCodingFacet;
  sourceProblemIds: string[];
}

function conceptLabel(conceptKey: string): string {
  return conceptKey
    .replace(/^concept:/, '')
    .split('-')
    .map((word) => `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`)
    .join(' ');
}

export function microCodingConceptCoverage(
  language: MicroCodingLanguage,
  sources: MicroCodingConceptSources,
): MicroCodingConceptCoverage[] {
  return Object.entries(sources).flatMap(([conceptKey, byLanguage]) => {
    const facet =
      MICRO_CODING_CONCEPT_FACETS[conceptKey as keyof typeof MICRO_CODING_CONCEPT_FACETS];
    const sourceProblemIds = byLanguage[language] ?? [];
    if (!facet || sourceProblemIds.length === 0) return [];
    return [{ conceptKey, facet, sourceProblemIds }];
  });
}

function blocksFor(
  language: MicroCodingLanguage,
  displayLanguage: string,
  spec: MicroCodingLessonSpec,
  corpusEvidence: string[],
): LessonBlock[] {
  return [
    { kind: 'prose', text: spec.intro },
    { kind: 'heading', level: 2, text: 'Syntax you will recognize' },
    {
      kind: 'table',
      withHeadings: true,
      rows: [[`${displayLanguage} shape`, 'Meaning'], ...spec.syntax],
    },
    { kind: 'heading', level: 2, text: 'Run the smallest complete version' },
    {
      kind: 'code',
      id: `${spec.id}-lab`,
      lang: language,
      code: spec.code,
      caption: `${spec.title} · runnable ${displayLanguage}`,
      run: {
        expectedStdout: spec.expectedStdout,
        challenge: spec.challenge,
      },
    },
    {
      kind: 'callout',
      tone: 'note',
      title: 'Where this appears',
      text: `This exact family of lines recurs in ${spec.seenIn}.`,
    },
    ...(corpusEvidence.length
      ? ([
          {
            kind: 'heading',
            level: 2,
            text: `Verified in the ${displayLanguage} solution corpus`,
          },
          { kind: 'list', items: corpusEvidence },
        ] satisfies LessonBlock[])
      : []),
    { kind: 'heading', level: 2, text: 'Variations in the solution bank' },
    { kind: 'list', items: spec.variations },
    ...(spec.warning
      ? ([
          {
            kind: 'callout',
            tone: 'warn',
            title: 'Semantic trap',
            text: spec.warning,
          },
        ] satisfies LessonBlock[])
      : []),
    { kind: 'keyPoints', points: spec.keyPoints },
  ];
}

export function buildMicroCodingLessons(
  language: MicroCodingLanguage,
  displayLanguage: string,
  specs: readonly MicroCodingLessonSpec[],
  sources: MicroCodingConceptSources,
): LessonDef[] {
  const byFacet = new Map<MicroCodingFacet, string[]>();
  for (const { conceptKey, facet, sourceProblemIds } of microCodingConceptCoverage(
    language,
    sources,
  )) {
    const evidence = byFacet.get(facet) ?? [];
    evidence.push(
      `**${conceptLabel(conceptKey)}:** ${sourceProblemIds.map((id) => `\`${id}\``).join(', ')}`,
    );
    byFacet.set(facet, evidence);
  }
  return specs.map((spec) => ({
    id: spec.id,
    title: spec.title,
    summary: spec.summary,
    estimatedMinutes: spec.estimatedMinutes,
    tags: [language, 'micro-coding', ...(spec.tags ?? [])],
    blocks: blocksFor(
      language,
      displayLanguage,
      spec,
      spec.facet ? (byFacet.get(spec.facet) ?? []) : [],
    ),
  }));
}

export function buildMicroCodingTopics(
  topicSpecs: readonly MicroCodingTopicSpec[],
  lessonSpecs: readonly MicroCodingLessonSpec[],
): Array<MicroCodingTopicSpec & { lessonIds: string[] }> {
  const lessonIds = new Map(topicSpecs.map((topic) => [topic.id, new Array<string>()]));
  for (const lesson of lessonSpecs) {
    const ids = lessonIds.get(lesson.topicId);
    if (!ids) throw new Error(`Unknown chapter for lesson ${lesson.id}: ${lesson.topicId}`);
    ids.push(lesson.id);
  }
  return topicSpecs.map((topic) => ({ ...topic, lessonIds: lessonIds.get(topic.id) ?? [] }));
}

export function buildMicroCodingCourse({
  id,
  title,
  summary,
  icon,
  language,
  contentVersion,
  topics,
  lessons,
}: {
  id: string;
  title: string;
  summary: string;
  icon: string;
  language: MicroCodingLanguage;
  contentVersion: string;
  topics: ReadonlyArray<MicroCodingTopicSpec & { lessonIds: string[] }>;
  lessons: readonly LessonDef[];
}): CourseDef {
  const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson]));

  return {
    id,
    title,
    summary,
    icon,
    topics: topics.map((topic) => ({
      id: topic.id,
      title: topic.title,
      summary: topic.summary,
      items: topic.lessonIds.map((lessonId, index) => {
        const lesson = lessonsById.get(lessonId);
        const keyPoints = (lesson?.blocks ?? []).flatMap((block) =>
          block.kind === 'keyPoints' ? block.points : [],
        );
        const item: ItemDef = {
          id: lessonId,
          kind: 'reading',
          prereqs: index > 0 ? [topic.lessonIds[index - 1]!] : [],
          curriculumRole: 'core',
          requiredForCompletion: true,
          skillIds: [topic.id, id, language, ...(lesson?.tags ?? [])],
          learningObjectives: [
            `Predict and verify the output of the runnable ${lesson?.title ?? lessonId} example.`,
            ...keyPoints.slice(0, 2),
          ],
          contentVersion,
        };
        return item;
      }),
    })),
  };
}
