import { useState } from 'react';
import { EyeIcon, EyeOffIcon, LayoutGridIcon, PuzzleIcon } from 'lucide-react';
import { ReassemblePane } from '@linearbits/code-puzzle/ReassemblePane';
import { setCodePuzzleHighlighter } from '@linearbits/code-puzzle/codeRenderer';
import { HighlightedCode } from '@/components/code/HighlightedCode';

setCodePuzzleHighlighter(HighlightedCode);
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { MIN_REASSEMBLE_PIECES, resolveCodePieces } from '@/lib/code';
import { cn } from '@/lib/utils/cn';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { SolutionViewConsent } from '@/surfaces/learning/learn/premium/SolutionViewConsent';
import { useSolutionViewGate } from '@/surfaces/learning/learn/premium/solutionViewGate';
import { PatternChip } from './deckCardChrome';
import {
  resolveDeckSolutionCode,
  type ProblemBlock,
  type ReassembleCard as ReassembleCardData,
} from './deckModel';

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
  const needsDeferredPieces = card.pieces.length === 0;
  const solutionView = useSolutionViewGate(needsDeferredPieces ? item : null);
  const preferredLang =
    normalizeProgrammingLanguage(block.code?.lang) ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const resolvedVariant = needsDeferredPieces
    ? resolveDeckSolutionCode(solutionView.data, item.id, preferredLang, block.code?.file)
    : undefined;
  const resolvedPieces = resolvedVariant?.text ? resolveCodePieces(resolvedVariant.text) : null;
  const pieces =
    card.pieces.length > 0
      ? card.pieces
      : resolvedPieces && resolvedPieces.length >= MIN_REASSEMBLE_PIECES
        ? resolvedPieces
        : [];
  const lang = resolvedVariant?.lang ?? block.code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const [showHint, setShowHint] = useState(false);
  const hintPiece = pieces[0];

  return (
    <div className="mobile-card-shell mobile-reassemble-card flex min-h-0 flex-1 flex-col px-2 pt-3">
      <div className="px-1">
        {/* flex-wrap: at 320px the pill + a long pattern chip must push the
            action cluster to a second row rather than clip it off-screen. */}
        <div className="flex flex-wrap items-center gap-1.5">
          {assemblyIndex != null && assemblyCount != null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-panel2 px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wide text-ink2">
              <PuzzleIcon className="h-3 w-3" />
              Rebuild {assemblyIndex + 1}/{assemblyCount}
            </span>
          )}
          {block.pattern && <PatternChip pattern={block.pattern} />}
          <div className="flex min-w-0 flex-1 items-center gap-0.5">
            {onOpenStudio && (
              <button
                tabIndex={0}
                type="button"
                onClick={onOpenStudio}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-panel2 px-2 text-[length:var(--fs-2xs)] font-medium text-ink3 hover:text-ink"
              >
                <LayoutGridIcon className="h-3 w-3" />
                Studio
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              tabIndex={0}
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
              {showHint ? (
                <EyeOffIcon className="h-3.5 w-3.5" />
              ) : (
                <EyeIcon className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              tabIndex={0}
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
        {pieces.length > 0 ? (
          <ReassemblePane
            key={card.key}
            pieces={pieces}
            lang={lang}
            variant="mobile"
            initialBlueprint
            resetOnWrong
            onComplete={onComplete}
          />
        ) : solutionView.recording ? (
          <div className="grid min-h-0 flex-1 place-items-center p-4 text-center text-[length:var(--fs-sm)] text-ink3">
            Loading puzzle…
          </div>
        ) : solutionView.needsConsent ? (
          <div className="grid min-h-0 flex-1 place-items-center p-4">
            <SolutionViewConsent gate={solutionView} title="Reference solution" />
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 place-items-center p-4 text-center text-[length:var(--fs-sm)] text-ink3">
            No reassemble puzzle is available for this card.
          </div>
        )}
      </div>
    </div>
  );
}
