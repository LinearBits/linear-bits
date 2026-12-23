import { useState } from 'react';
import { ArrowRightIcon, Code2Icon, FileTextIcon } from 'lucide-react';
import { ConceptText, type ReadConcept } from '@/components/shared/ConceptText';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { DeckCardHeader, DeckCta, OpenStudioLink } from './deckCardChrome';
import { resolveDeckSolutionCode, type ProblemBlock } from './deckModel';
import { tintFor } from './mobileCardTints';
import { SolutionViewConsent } from '@/surfaces/learning/learn/premium/SolutionViewConsent';
import { useSolutionViewGate } from '@/surfaces/learning/learn/premium/solutionViewGate';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';

/**
 * Text-only concept card for the recall-first Go Course: no animation. The
 * concept (walkthrough prose + memory hook + key points) and a syntax-colored
 * code snippet sit in two columns when the card is wide enough, and collapse to
 * a Concept / Code tab toggle on a narrow phone. The learner then rebuilds the
 * snippet on the next (reassemble) card.
 */
export function ReadCardView({
  block,
  problemIndex,
  problemCount,
  onContinue,
  onOpenStudio,
}: {
  block: ProblemBlock;
  problemIndex: number;
  problemCount: number;
  onContinue: () => void;
  onOpenStudio?: () => void;
}) {
  const { item, plugin } = block;
  const tint = tintFor(item);
  // Lesson blocks carry a mapped concept; text-only plugin courses carry it as
  // the plugin's first input value.
  const concept = block.concept ?? ((plugin?.inputs[0]?.value ?? {}) as ReadConcept);
  const solutionView = useSolutionViewGate(block.code && !block.code.text.trim() ? item : null);
  const preferredLang =
    normalizeProgrammingLanguage(block.code?.lang) ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const resolvedVariant = resolveDeckSolutionCode(
    solutionView.data,
    item.id,
    preferredLang,
    block.code?.file,
  );
  const code = block.code?.text?.trim() || resolvedVariant?.text?.trim() || '';
  const lang = resolvedVariant?.lang ?? block.code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const needsCodeReveal =
    !code && Boolean(block.code) && (solutionView.needsConsent || solutionView.recording);
  const hasCodeTab = Boolean(code || needsCodeReveal);
  const pattern = block.pattern ?? concept.pattern;
  const [tab, setTab] = useState<'concept' | 'code'>('concept');

  return (
    <div className="mobile-card-shell mobile-read-card ws-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3">
      <DeckCardHeader
        block={block}
        problemIndex={problemIndex}
        problemCount={problemCount}
        pattern={pattern}
        titleClassName="leading-snug"
      />

      <div className="mobile-read-split mt-2 flex min-h-0 flex-1 flex-col">
        {hasCodeTab && (
          <div
            className="mobile-read-tabs shrink-0"
            role="tablist"
            aria-label="Concept or code"
            data-noswipe
          >
            <button
              tabIndex={0}
              type="button"
              role="tab"
              id="mobile-read-tab-concept"
              aria-selected={tab === 'concept'}
              aria-controls="mobile-read-panel-concept"
              data-on={tab === 'concept'}
              onClick={() => setTab('concept')}
              className="mobile-read-tab"
            >
              <FileTextIcon className="h-3.5 w-3.5" />
              Concept
            </button>
            <button
              tabIndex={0}
              type="button"
              role="tab"
              id="mobile-read-tab-code"
              aria-selected={tab === 'code'}
              aria-controls="mobile-read-panel-code"
              data-on={tab === 'code'}
              onClick={() => setTab('code')}
              className="mobile-read-tab"
            >
              <Code2Icon className="h-3.5 w-3.5" />
              Code
            </button>
          </div>
        )}

        <div className="mobile-read-cols mt-2 min-h-0 flex-1">
          <div
            className="mobile-read-pane"
            data-active={!hasCodeTab || tab === 'concept'}
            data-noswipe
            {...(hasCodeTab
              ? {
                  role: 'tabpanel',
                  id: 'mobile-read-panel-concept',
                  'aria-labelledby': 'mobile-read-tab-concept',
                }
              : {})}
          >
            <ConceptText concept={concept} />
          </div>
          {hasCodeTab && (
            <div
              className="mobile-read-pane mobile-read-codepane"
              data-active={tab === 'code'}
              data-noswipe
              role="tabpanel"
              id="mobile-read-panel-code"
              aria-labelledby="mobile-read-tab-code"
            >
              <div className="mobile-read-codeframe flex min-h-0 flex-1 overflow-hidden rounded-xl border border-edge bg-panel">
                {code ? (
                  <TypeAlongSnippet
                    code={code}
                    lang={lang}
                    itemId={`mobile-read-${item.id}`}
                    curriculumItemId={item.id}
                    fill
                    className="min-h-0 flex-1"
                  />
                ) : solutionView.recording ? (
                  <div className="grid min-h-0 flex-1 place-items-center p-4 text-[length:var(--fs-sm)] text-ink3">
                    Loading reference solution…
                  </div>
                ) : (
                  <div className="grid min-h-0 flex-1 place-items-center p-4">
                    <SolutionViewConsent gate={solutionView} title="Reference solution" />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 flex shrink-0 flex-col gap-1.5 pb-1" data-noswipe>
        <DeckCta onClick={onContinue} background={tint} className="py-2.5">
          Continue
          <ArrowRightIcon className="h-4 w-4" />
        </DeckCta>
        {onOpenStudio && <OpenStudioLink onClick={onOpenStudio} className="py-1" />}
      </div>
    </div>
  );
}
