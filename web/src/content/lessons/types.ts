/**
 * Lessons are the first-class `kind:'reading'` content type. They are authored as a
 * JSON-serializable discriminated block union — NOT MDX — so they round-trip cleanly
 * into the read-only Postgres seed (the repo's "TS is source of truth, SQL is a
 * derived artifact" contract) and can be shape-validated by the catalog integrity
 * check. A lesson renders on its own surface, never through the problem=plugin path.
 */

/** Inline prose supports: **bold**, _em_, `code`, ==highlight==, [label](url). */
export interface LessonCodeRun {
  stdin?: string;
  expectedStdout?: string;
  challenge?: string;
}

export type LessonBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'prose'; text: string }
  | { kind: 'callout'; tone: 'note' | 'remember' | 'warn'; title?: string; text: string }
  | {
      kind: 'code';
      id?: string;
      lang: string;
      code: string;
      caption?: string;
      run?: LessonCodeRun;
    }
  | { kind: 'list'; ordered?: boolean; items: string[] }
  | { kind: 'steps'; steps: Array<{ title?: string; caption: string }> }
  | { kind: 'keyPoints'; points: string[] }
  | { kind: 'problemRef'; itemId: string; note?: string }
  | { kind: 'divider' }
  | {
      kind: 'image';
      src: string;
      alt?: string;
      caption?: string;
      withBorder?: boolean;
      withBackground?: boolean;
      stretched?: boolean;
      /**
       * Intrinsic pixel dimensions, both optional but meant to travel together.
       * Passed straight to the rendered <img> so the browser reserves layout
       * space before the asset loads instead of shifting content under a
       * lazy-loaded image (unlike `embed`'s width/height, this never resizes
       * the displayed image — CSS still controls that; these only set the
       * aspect ratio the browser reserves for).
       */
      width?: number;
      height?: number;
    }
  | { kind: 'media'; mediaType: 'video' | 'audio'; src: string; caption?: string }
  | { kind: 'table'; withHeadings?: boolean; rows: string[][] }
  | {
      kind: 'embed';
      provider: string;
      source: string;
      embedUrl: string;
      caption?: string;
      width?: number;
      height?: number;
    }
  /** Sanitized HTML fragment — scripts / handlers are stripped on save and render. */
  | { kind: 'html'; html: string };

export interface LessonDef {
  /** Matches the `kind:'reading'` catalog item id (or its explicit `lessonId`). */
  id: string;
  title: string;
  summary?: string;
  estimatedMinutes?: number;
  tags?: string[];
  blocks: LessonBlock[];
}
