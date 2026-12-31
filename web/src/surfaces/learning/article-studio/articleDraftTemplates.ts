import { articleBlocksToDoc } from './articleDocFormat';
import {
  type ArticleSceneBlock,
  articleScenes,
  estimateReadingMinutes,
  slugifyArticleSlug,
  slugifyArticleText,
} from './articleSerialization';
import type { Article, ArticleBlock } from './types';

const DEFAULT_COVER_SRC = '/articles/covers/why-you-remember-the-road.webp';
const DEFAULT_SCENE_SRC = '/articles/scenes/spatial-mind/why-you-remember-the-road-01.webp';

export function createDefaultSceneStop(
  stop: number,
  sectionTitle = 'The puzzle',
): ArticleSceneBlock {
  const sectionId = slugifyArticleText(sectionTitle);
  return {
    kind: 'scene',
    sectionId,
    stop,
    locus: `custom-stop-${String(stop).padStart(2, '0')}`,
    room: stop === 1 ? 'Turnstile hall' : `Workshop stop ${stop}`,
    setting: stop === 1 ? 'hall' : 'workshop',
    cast: 'tya',
    supportCast: 'leo',
    interaction: 'Tya and Leo test the mechanism on a physical brass model.',
    art: DEFAULT_SCENE_SRC,
    action: 'traces the route on the workbench while Leo checks the counterweight.',
    meaning: 'A concrete spatial anchor turns an abstract rule into a retrievable cue.',
    probe: 'What physical cue makes this step impossible to confuse with the last one?',
    beat: sectionTitle,
    connection: 'This room anchors the section claim so the next stop can build on it.',
  };
}

export function formatLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createStarterArticleDraft(partial?: Partial<Article>): Article {
  const seriesId = partial?.seriesId ?? 'spatial-mind';
  const category = partial?.category ?? 'Memory science';
  const title = partial?.title ?? 'Untitled Studio Article';
  const slug = partial?.slug ?? slugifyArticleSlug(title, 'untitled-studio-article');
  const today = formatLocalIsoDate();
  const firstScene = createDefaultSceneStop(1, 'The core mechanism');

  const defaultBlocks: ArticleBlock[] = [
    {
      kind: 'callout',
      tone: 'key',
      title: 'The short answer',
      id: 'callout-key-1',
      paragraphs: [
        [
          {
            kind: 'text',
            text: 'State the direct answer in one crisp paragraph before unpacking the mechanism.',
          },
        ],
      ],
      items: [],
    },
    {
      kind: 'heading',
      level: 2,
      text: 'The core mechanism',
      id: 'the-core-mechanism',
    },
    firstScene,
    {
      kind: 'paragraph',
      spans: [
        {
          kind: 'text',
          text: 'Open with a concrete scene or everyday paradox, then connect it to the underlying evidence.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'summary',
      title: 'What to remember',
      id: 'what-to-remember',
      paragraphs: [],
      items: [
        [
          {
            kind: 'text',
            text: 'Anchor each section in a distinct physical room and action.',
          },
        ],
      ],
    },
    {
      kind: 'callout',
      tone: 'try',
      title: 'Try this today',
      id: 'callout-try-1',
      paragraphs: [
        [
          {
            kind: 'text',
            text: 'Walk back through the rooms once from memory without looking at the headings.',
          },
        ],
      ],
      items: [],
    },
  ];

  const doc =
    partial?.doc ??
    articleBlocksToDoc(defaultBlocks, [
      'Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science, 17(3), 249-255.',
    ]);
  const scenes = articleScenes({ doc });
  const leadScene = scenes[0] ?? firstScene;

  return {
    slug,
    seriesId,
    part: partial?.part ?? 1,
    title,
    dek:
      partial?.dek ??
      'A research-backed exploration of how spatial cues and active retrieval shape durable understanding.',
    question:
      partial?.question ??
      'Why does a concrete spatial cue outperform passive rereading when you need the idea later?',
    bigIdea:
      partial?.bigIdea ??
      'Durable memory comes from distinct retrieval cues tied to a structured causal route, not repeated exposure.',
    cover: partial?.cover ?? {
      src: DEFAULT_COVER_SRC,
      alt: `${leadScene.room}: Tya and Leo inspect the main memory locus.`,
      room: leadScene.room,
      probe: leadScene.probe,
      lead: leadScene.cast,
      support: ['leo', 'ness'],
      glimpses: [1],
    },
    highlight: partial?.highlight ?? {
      src: leadScene.art,
      alt: `${leadScene.room}: Tya ${leadScene.action}`,
      room: leadScene.room,
    },
    readingMinutes: partial?.readingMinutes ?? estimateReadingMinutes(doc),
    sceneCount: scenes.length,
    category,
    date: partial?.date ?? today,
    tags: partial?.tags ?? ['retrieval', 'memory-palace'],
    hero: partial?.hero ?? {
      src: DEFAULT_COVER_SRC,
      alt: `${title} hero illustration`,
    },
    video: partial?.video ?? null,
    doc,
  };
}
