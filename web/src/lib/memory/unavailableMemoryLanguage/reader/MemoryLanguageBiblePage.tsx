import type { ReactNode } from 'react';
import type { MemoryReaderSection } from '@/lib/memory/memoryHubHosts';

/** Fallback when sibling `linear-memory-language` checkout is absent. */
export interface MemoryLanguageBiblePageProps {
  readonly embedded?: boolean | undefined;
  readonly canvas?: ReactNode;
  readonly section?: MemoryReaderSection | undefined;
  readonly onCloseSection?: (() => void) | undefined;
  readonly activeChapterId?: string | null | undefined;
  readonly onOpenChapter?: ((chapterId: string) => void) | undefined;
  readonly onCloseChapter?: (() => void) | undefined;
  readonly onOpenGrammarSpec?: (() => void) | undefined;
  readonly onExploreRooms?: (() => void) | undefined;
  readonly mark?: unknown;
}

export function MemoryLanguageBiblePage(_props: MemoryLanguageBiblePageProps = {}) {
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <h1 className="text-xl font-semibold text-ink">Memory Language unavailable</h1>
      <p className="text-sm text-ink-2">
        The optional Memory Language suite is not installed in this standalone build.
      </p>
    </main>
  );
}
