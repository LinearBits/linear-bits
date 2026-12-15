import { useState } from 'react';
import { Eye, EyeOff, LayoutGrid, Puzzle } from 'lucide-react';
import { ReassemblePane } from '@linearbits/code-puzzle/ReassemblePane';
import { setCodePuzzleHighlighter } from '@linearbits/code-puzzle/codeRenderer';
import { HighlightedCode } from '@/components/code/HighlightedCode';

setCodePuzzleHighlighter(HighlightedCode);
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { cn } from '@/lib/utils/cn';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { PatternChip } from './deckCardChrome';
import type { ProblemBlock, ReassembleCard as ReassembleCardData } from './deckModel';

/** Classic tray rebuild — dealt as the deck's final assembly phase. */
export function ReassembleCardView({
  card,
  block,
  assemblyIndex,
  assemblyCount,
  onComplete,
  onSkip,
  onOpenStudio,
}: {
  card: ReassembleCardData;
  block: ProblemBlock;
  /** 0-based position within the final assembly phase, when dealt there. */
  assemblyIndex?: number;
  assemblyCount?: number;
  onComplete: () => void;
  onSkip: () => void;
  onOpenStudio?: () => void;
}) {
  const { item } = block;
  const lang = block.code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const [showHint, setShowHint] = useState(false);
  const hintPiece = card.pieces[0];

  return (
    <div className="mobile-card-shell mobile-reassemble-card flex min-h-0 flex-1 flex-col px-2 pt-3">
      <div className="px-1">
        {/* flex-wrap: at 320px the pill + a long pattern chip must push the
            action cluster to a second row rather than clip it off-screen. */}
        <div className="flex flex-wrap items-center gap-1.5">
          {assemblyIndex != null && assemblyCount != null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-panel2 px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wide text-ink2">
              <Puzzle className="h-3 w-3" />
              Rebuild {assemblyIndex + 1}/{assemblyCount}
            </span>
          )}
          {block.pattern && <PatternChip pattern={block.pattern} />}
          <div className="flex min-w-0 flex-1 items-center gap-0.5">
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-panel2 px-2 text-[length:var(--fs-2xs)] font-medium text-ink3 hover:text-ink"
              >
                <LayoutGrid className="h-3 w-3" />
                Studio
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              data-noswipe
              onClick={() => setShowHint((h) => !h)}
              aria-label={showHint ? 'Hide hint' : 'Show first line'}
              aria-pressed={showHint}
              className={cn(
                "relative grid h-7 w-7 place-items-center rounded-full transition-colors before:absolute before:-inset-1.5 before:content-['']",
                showHint ? 'bg-accentbg text-accent' : 'text-ink3 hover:bg-panel2 hover:text-ink',
              )}
            >
              {showHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="relative rounded-full px-2 py-1 text-[length:var(--fs-tight)] font-medium text-ink3 before:absolute before:-inset-1.5 before:content-[''] hover:bg-panel2 hover:text-ink"
            >
              Skip
            </button>
          </div>
        </div>
        <div className="mt-0.5 truncate text-[length:var(--fs-title)] font-semibold text-ink">
          {item.title}
        </div>
        <CompanyInterviewTags problem={item} compact maxVisible={2} className="mt-1" />
      </div>

      {showHint && hintPiece && (
        <div
          className="mt-2 shrink-0 rounded-xl border border-accentbg bg-accentbg/30 px-3 py-2"
          data-noswipe
        >
          <p className="mb-1 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wide text-accent">
            Hint — first block:
          </p>
          <code className="block whitespace-pre-wrap font-mono text-[length:var(--fs-tight)] leading-relaxed text-ink2 opacity-80">
            {hintPiece.code.trim()}
          </code>
        </div>
      )}

      <div className="practice mobile-reassemble mt-2 flex min-h-0 flex-1 flex-col" data-noswipe>
        <ReassemblePane
          key={card.key}
          pieces={card.pieces}
          lang={lang}
          variant="mobile"
          initialBlueprint
          resetOnWrong
          onComplete={onComplete}
        />
      </div>
    </div>
  );
}
