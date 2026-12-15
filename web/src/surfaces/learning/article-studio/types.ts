/**
 * The shape an article has by the time the app sees it.
 *
 * An article body is a block-editor document (`ArticleDoc`, see articleDocFormat.ts):
 * bundled articles arrive as one from the Markdown importer, and the Studio
 * edits and saves the same document. `ArticleBlock` is that document read back
 * as typed blocks, for the house checks, the outline and the Markdown export.
 */

/** One block of an article document, in the block editor's own shape. */
export type ArticleDocBlock = Readonly<{
  id: string;
  type: string;
  /** Inline HTML (strong, em, code, a, br) for text blocks; plain caption text for images. */
  content: string;
  props?: Readonly<Record<string, unknown>>;
}>;

export type ArticleDoc = Readonly<{
  format: 'linear-blocks';
  version: 1;
  blocks: readonly ArticleDocBlock[];
}>;

export type InlineSpan =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'strong'; text: string }>
  | Readonly<{ kind: 'em'; text: string }>
  | Readonly<{ kind: 'code'; text: string }>
  | Readonly<{ kind: 'link'; text: string; href: string }>;

export type ArticleBlock =
  | Readonly<{ kind: 'heading'; level: 2 | 3; text: string; id: string }>
  | Readonly<{
      kind: 'scene';
      sectionId: string;
      stop: number;
      locus: string;
      room: string;
      setting: 'hall' | 'study' | 'workshop' | 'archive' | 'observatory' | 'gallery';
      cast: 'tya' | 'leo' | 'ness' | 'link' | 'bruno';
      supportCast?: 'tya' | 'leo' | 'ness' | 'link' | 'bruno';
      interaction?: string;
      art: string;
      action: string;
      meaning: string;
      probe: string;
      beat: string;
      connection: string;
    }>
  | Readonly<{ kind: 'paragraph'; spans: readonly InlineSpan[] }>
  | Readonly<{
      kind: 'figure';
      src: string;
      alt: string;
      caption?: string;
      /** Intrinsic size, so the lazy image holds its place before it loads. */
      width?: number;
      height?: number;
    }>
  | Readonly<{
      kind: 'simulator';
      /** Identifier from the Simulator Stack registry (`z-score-univariate`, `mahalanobis-distance`, etc.). */
      simulatorId: string;
      title?: string;
      caption?: string;
    }>
  | Readonly<{ kind: 'list'; ordered: boolean; items: readonly (readonly InlineSpan[])[] }>
  | Readonly<{ kind: 'quote'; spans: readonly InlineSpan[] }>
  | Readonly<{
      kind: 'callout';
      tone: CalloutTone;
      title: string;
      /** Anchor id; a summary callout is linked from the contents list. */
      id: string;
      paragraphs: readonly (readonly InlineSpan[])[];
      items: readonly (readonly InlineSpan[])[];
    }>
  | Readonly<{ kind: 'divider' }>;

/**
 * The house callouts. Every article carries a `key` and ends with `summary`
 * then `try`; `myth`, `evidence` and `note` appear where the argument needs them.
 */
type CalloutTone = 'key' | 'summary' | 'try' | 'myth' | 'evidence' | 'note';

/** The icon a series wears on its shelf and at the top of its articles. */
export type SeriesEmblem = 'brain' | 'castle' | 'cpu' | 'map' | 'book';

/**
 * The big illustrated header every article opens on, reused as its card art.
 * The importer refuses an article without one.
 */
type ArticleHero = Readonly<{ src: string; alt: string }>;

type ArticleCover = Readonly<{
  src: string;
  alt: string;
  room: string;
  probe: string;
  lead: 'tya' | 'leo' | 'ness' | 'link' | 'bruno';
  support: readonly ('tya' | 'leo' | 'ness' | 'link' | 'bruno')[];
  glimpses: readonly number[];
}>;

/** Everything a library card, a pager and a page title need — no prose. */
export type ArticleSummary = Readonly<{
  slug: string;
  seriesId: string;
  /** Position in its series, and the number printed on the card. */
  part: number;
  title: string;
  dek: string;
  question: string;
  bigIdea: string;
  cover: ArticleCover;
  highlight: Readonly<{ src: string; alt: string; room: string }>;
  readingMinutes: number;
  sceneCount: number;
  /**
   * The one filter facet on the shelf. A series names a default and an article
   * may override it, because a series about spatial learning can still contain
   * a part that is really about study method — and a reader filtering for
   * method should find it.
   */
  category: string;
  /** ISO date, so "newest first" is a sort rather than a guess at folder order. */
  date: string;
  tags: readonly string[];
  hero: ArticleHero;
  /**
   * The companion YouTube video, as a bare id — the importer normalises every
   * link shape to one. Null for an article that has no video yet.
   */
  video: string | null;
}>;

export type Article = ArticleSummary &
  Readonly<{
    /** The body as the block editor holds it: prose, memory rooms, callouts and sources. */
    doc: ArticleDoc;
  }>;

/**
 * `plannedParts` is how many the series will have when it is finished, which
 * is not always how many exist. A series that says 8 and ships 3 renders three
 * cards and an honest "five more coming" rather than pretending to be done.
 */
type ArticleSeriesMeta = Readonly<{
  id: string;
  title: string;
  tagline: string;
  description: string;
  accent: 'mint' | 'gold' | 'violet';
  status: 'complete' | 'in-progress';
  plannedParts: number;
  /** The default category for this series' articles. */
  category: string;
  emblem: SeriesEmblem;
}>;

/** A series as the shelf lists it: every card, no article bodies. */
export type ArticleShelfSeries = ArticleSeriesMeta &
  Readonly<{ articles: readonly ArticleSummary[] }>;

export type ArticleSeries = ArticleSeriesMeta & Readonly<{ articles: readonly Article[] }>;
