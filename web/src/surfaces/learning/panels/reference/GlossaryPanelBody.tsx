import { useState } from 'react';
import { BookMarkedIcon, CheckIcon, CopyIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { GLOSSARY } from '../../../../content/glossary';
import { matchesSearchFields } from '@/lib/search/score';
import { copyCheatSheet } from './generateCheatSheet';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';

import {
  useCanvasStatic,
  ControlsAccordion,
  DefRow,
  EmptyState,
  SearchInput,
} from '@/surfaces/collaboration/canvas';
/** #65 Glossary with terms relevant to the current problem surfaced first. */
export function GlossaryPanelBody() {
  const { item } = useCanvasStatic();
  const [q, setQ] = useState('');
  const { copied, markCopied } = useCopyFeedback(1600);
  const tagSet = new Set(item.tags);
  const filtered = GLOSSARY.filter((t) => matchesSearchFields(q, t.term, t.def, ...(t.tags ?? [])));
  const relevant = filtered.filter((t) => t.tags?.some((tag) => tagSet.has(tag)));
  const rest = filtered.filter((t) => !t.tags?.some((tag) => tagSet.has(tag)));

  const onCopy = async () => {
    const ok = await copyCheatSheet({ title: item.title, tags: item.tags });
    if (ok) markCopied();
  };

  return (
    <div className="reference-panel reference-panel--glossary nodrag flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SearchInput value={q} onChange={setQ} placeholder="search terms…" />
        </div>
        <Tooltip label="Copy markdown cheat sheet for this problem" side="left">
          <button
            tabIndex={0}
            type="button"
            onClick={() => void onCopy()}
            aria-label="Copy markdown cheat sheet for this problem"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-edge px-2 py-1 text-[length:var(--fs-2xs)] font-medium text-ink2 transition hover:border-accent hover:text-ink"
          >
            {copied ? (
              <CheckIcon className="h-3 w-3 text-good" />
            ) : (
              <CopyIcon className="h-3 w-3" />
            )}
            {copied ? 'Copied' : 'Copy cheat sheet'}
          </button>
        </Tooltip>
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarkedIcon className="h-5 w-5" />}
          title="No matches"
          hint="Try another term."
        />
      ) : (
        <>
          {relevant.length > 0 && (
            <ControlsAccordion title="This problem" className="border-t-0">
              <div className="reference-panel__stack flex flex-col">
                {relevant.map((t) => (
                  <DefRow key={t.term} term={t.term}>
                    {t.def}
                  </DefRow>
                ))}
              </div>
            </ControlsAccordion>
          )}
          <ControlsAccordion title="All terms" defaultOpen={!q}>
            <div className="reference-panel__stack flex flex-col">
              {rest.map((t) => (
                <DefRow key={t.term} term={t.term}>
                  {t.def}
                </DefRow>
              ))}
            </div>
          </ControlsAccordion>
        </>
      )}
    </div>
  );
}
