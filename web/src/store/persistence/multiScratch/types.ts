import type { ScratchLang, ScratchType } from '@/store/persistence/scratchTemplates';

/** The lesson a scratch came from, so its chip can open that lesson again. */
export interface ScratchLessonBinding {
  readonly lessonId: string;
  readonly lessonTitle?: string;
  readonly blockId?: string;
}

/**
 * A lesson (or problem-aside) code snippet this scratch runs. `key` is the
 * scratch's identity — one scratch per snippet — and the rest is what the lesson
 * session needs: the certification key, the authored source Reset returns to,
 * the authored stdin and expected stdout, and the catalog item the practice gate
 * asks about.
 */
export interface ScratchSnippetBinding {
  readonly key: string;
  readonly itemId: string;
  readonly lang: string;
  readonly source: string;
  readonly stdin?: string;
  readonly expectedStdout?: string;
  readonly challenge?: string;
  readonly gateItemId?: string;
}

/** An example row in the scratch console — imported cases, never a judge's held-out case. */
export interface ScratchExample {
  readonly id: string;
  readonly label: string;
  /** JSON arguments for the solution function, as the Run studio's input field takes them. */
  readonly input: string;
  readonly expected?: string;
}

export interface ScratchItem {
  readonly id: string;
  readonly title: string;
  readonly type: ScratchType;
  readonly codeLang: ScratchLang;
  /**
   * Code, a whiteboard JSON payload, or — for a note tab with `noteFormat:
   * 'blocks'` — a block-editor document.
   */
  readonly content: string;
  readonly problemId?: string;
  readonly problemTitle?: string;
  readonly lesson?: ScratchLessonBinding;
  readonly snippet?: ScratchSnippetBinding;
  readonly examples?: readonly ScratchExample[];
  readonly noteFormat?: 'blocks';
  readonly tags: readonly string[];
  readonly pinned: boolean;
  /** Off the working list, still readable and restorable under Archived. */
  readonly archived?: boolean;
  /** ISO time the scratch was archived. */
  readonly archivedAt?: string;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface CreateScratchOptions {
  readonly id?: string | undefined;
  readonly title?: string | undefined;
  readonly type?: ScratchType | undefined;
  readonly codeLang?: ScratchLang | undefined;
  readonly content?: string | undefined;
  readonly problemId?: string | undefined;
  readonly problemTitle?: string | undefined;
  readonly lesson?: ScratchLessonBinding | undefined;
  readonly snippet?: ScratchSnippetBinding | undefined;
  readonly examples?: readonly ScratchExample[] | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly pinned?: boolean | undefined;
}

export interface MultiScratchState {
  scratches: ScratchItem[];
  activeId: string;
  splitId: string | null;
  columns: string[];
  columnWidths: number[];
  studioFocus: boolean;
}

/**
 * Where the pads in `state` came from when they last changed: this tab's own
 * edits (`local`) or storage it loaded — a scope switch, another tab, or an
 * account pull (`external`). Account sync pushes only the first kind.
 */
export type ScratchChangeOrigin = 'local' | 'external';

/** Where a new scratch opens: pane 1 unless a pane is named. */
export interface ScratchPlacement {
  readonly pane?: number | undefined;
}

export interface EnsureSnippetScratchOptions {
  readonly snippet: ScratchSnippetBinding;
  readonly title: string;
  /** The first draft — the authored source, or a legacy draft adopted once. */
  readonly seedDraft: string;
  readonly lesson?: ScratchLessonBinding | undefined;
  readonly problemId?: string | undefined;
  readonly problemTitle?: string | undefined;
}
