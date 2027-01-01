import {
  BinaryIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Code2Icon,
  ImagesIcon,
  type LucideIcon,
} from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { Item } from '@/content';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { LockedCodePreview } from '@/surfaces/learning/learn/premium/lockedCodePreview';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestStudioStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import { IllustrationPhotoGallery } from '../IllustrationPhotoGallery';
import { LowestSetBitIoCanvas } from '../LowestSetBitIoCanvas';
import type { ProblemStudioMemory } from '../problemStudioMemory';
import { buildProblemMemoryWidgets } from './ProblemMemoryWidgets';
import type { AsideWidget } from './types';
import { MEMORY_SCENE_WIDGET_ID, SAMPLE_CODE_WIDGET_ID } from './widgetIds';

function AsideWidgetPreviewShell({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="aside-widget-preview">
      <div className="aside-widget-preview__thumb" aria-hidden>
        <Icon className="aside-widget-preview__icon" />
      </div>
      <div className="aside-widget-preview__copy">
        <span className="aside-widget-preview__title">{title}</span>
        <span className="aside-widget-preview__desc">{description}</span>
      </div>
    </div>
  );
}

type AsideSampleCodeSibling = {
  /** Index in the studio variants list (for setActive). */
  variantIndex: number;
  approachLabel?: string;
};

export type AsideSampleCode = {
  text: string;
  lang?: string;
  approachLabel?: string;
  isAlternative?: boolean;
  /** Same-language alternatives including the active one. Shown as a pager when length > 1. */
  siblings?: readonly AsideSampleCodeSibling[];
  /** Index within `siblings` for the currently displayed solution. */
  siblingIndex?: number;
  onSelectSibling?: (variantIndex: number) => void;
};

export function languageKeyForSampleCode(lang?: string): string {
  return normalizeProgrammingLanguage(lang) ?? lang?.trim().toLowerCase() ?? '';
}

function SampleCodeSiblingPager({
  siblings,
  siblingIndex,
  onSelectSibling,
}: {
  siblings: readonly AsideSampleCodeSibling[];
  siblingIndex: number;
  onSelectSibling: (variantIndex: number) => void;
}) {
  const total = siblings.length;
  const index = Math.min(Math.max(0, siblingIndex), Math.max(0, total - 1));
  const methodLabel = siblings[index]?.approachLabel || `Method ${index + 1}`;
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<{ index: number; target: 'previous' | 'next' } | null>(null);

  useLayoutEffect(() => {
    if (pendingFocus.current?.index !== index) return;
    const target = pendingFocus.current.target === 'previous' ? previousRef : nextRef;
    target.current?.focus({ preventScroll: true });
    pendingFocus.current = null;
  }, [index]);

  if (total < 2) return null;

  return (
    <div
      className="problem-aside-sample-code__pager nowheel nodrag nopan"
      role="group"
      aria-label="Solution methods"
    >
      <button
        tabIndex={0}
        type="button"
        className="problem-aside-sample-code__nav"
        aria-label="Previous solution"
        disabled={index <= 0}
        ref={previousRef}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => {
          const prev = siblings[index - 1];
          if (prev) {
            if (index === 1) pendingFocus.current = { index: index - 1, target: 'next' };
            onSelectSibling(prev.variantIndex);
          }
        }}
      >
        <ChevronLeftIcon className="problem-aside-sample-code__nav-icon" aria-hidden />
      </button>
      <span className="problem-aside-sample-code__pager-meta" aria-live="polite">
        <span className="problem-aside-sample-code__pager-label" title={methodLabel}>
          {methodLabel}
        </span>
        <span className="problem-aside-sample-code__pager-count">
          {index + 1}
          <span aria-hidden>/</span>
          {total}
        </span>
      </span>
      <button
        tabIndex={0}
        type="button"
        className="problem-aside-sample-code__nav"
        aria-label="Next solution"
        disabled={index >= total - 1}
        ref={nextRef}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => {
          const next = siblings[index + 1];
          if (next) {
            if (index === total - 2)
              pendingFocus.current = { index: index + 1, target: 'previous' };
            onSelectSibling(next.variantIndex);
          }
        }}
      >
        <ChevronRightIcon className="problem-aside-sample-code__nav-icon" aria-hidden />
      </button>
    </div>
  );
}

function SampleCodeBody({
  itemId,
  code,
  lang,
  siblings,
  siblingIndex = 0,
  onSelectSibling,
  isAlternative = false,
  fill = false,
  languageSelect = false,
}: {
  itemId: string;
  code: string;
  lang: string;
  siblings?: readonly AsideSampleCodeSibling[];
  siblingIndex?: number;
  onSelectSibling?: (variantIndex: number) => void;
  isAlternative?: boolean;
  /** Fill the leaf only when this widget is the sole aside column. */
  fill?: boolean;
  languageSelect?: boolean;
}) {
  const runtime = useAppRuntime();
  const pagerDock =
    siblings && siblings.length > 1 && onSelectSibling ? (
      <SampleCodeSiblingPager
        siblings={siblings}
        siblingIndex={siblingIndex}
        onSelectSibling={onSelectSibling}
      />
    ) : undefined;

  return (
    <div className="problem-aside-sample-code source-code-frame">
      {isAlternative ? (
        <p className="problem-aside-sample-code__scope">
          The walkthrough and Scene Book describe the reference method.
        </p>
      ) : null}
      <TypeAlongSnippet
        code={code}
        lang={lang}
        fill={fill}
        itemId={`aside-${itemId}`}
        curriculumItemId={itemId}
        langIdx={siblingIndex}
        languageSelect={languageSelect}
        codeShape
        className="problem-aside-sample-code__snippet"
        dock={pagerDock}
        onOpenRunPage={() => requestStudioStage(runtime, 'run')}
      />
    </div>
  );
}

export function buildAsideWidgets(opts: {
  item: Item;
  illustrationInput: unknown;
  showLowestBit: boolean;
  memory?: ProblemStudioMemory;
  memoryLoading?: boolean;
  /** Active solution variant for the type-along sample under the memory scene. */
  sampleCode?: AsideSampleCode | null;
  /**
   * Practice is withheld (read tier). Mount a named Solution code lock when the
   * server sent no solution text, so the leaf does not vanish.
   */
  sampleCodeLocked?: boolean;
}): AsideWidget[] {
  const {
    item,
    illustrationInput,
    showLowestBit,
    memory,
    memoryLoading = false,
    sampleCode,
    sampleCodeLocked = false,
  } = opts;
  const memoryWidgets = buildProblemMemoryWidgets(item, memory, memoryLoading, illustrationInput);
  /** Scene Book keeps one identity while its front scene upgrades when Hub memory arrives. */
  const widgets: AsideWidget[] = [...memoryWidgets];

  if (!memory && memoryWidgets.length === 0) {
    widgets.push({
      id: MEMORY_SCENE_WIDGET_ID,
      title: 'Scene Book',
      icon: ImagesIcon,
      order: -40,
      description: 'Front scene followed by Scene Book illustrations.',
      body: (
        <div className="problem-brief-content">
          <IllustrationPhotoGallery item={item} input={illustrationInput} />
        </div>
      ),
      Preview: function SceneBookPreview() {
        return (
          <AsideWidgetPreviewShell
            icon={ImagesIcon}
            title="Scene Book"
            description="Front scene followed by Scene Book illustrations."
          />
        );
      },
    });
  }

  const codeText = sampleCode?.text.trim() ?? '';
  if (codeText) {
    const lang = sampleCode?.lang?.trim() || 'go';
    const methodLabel = sampleCode?.approachLabel?.trim();
    const description = methodLabel
      ? `${methodLabel} solution with type-along practice.`
      : 'Type along with the selected solution.';
    widgets.push({
      id: SAMPLE_CODE_WIDGET_ID,
      title: 'Solution code',
      icon: Code2Icon,
      order: -20,
      description,
      body: (
        <SampleCodeBody
          itemId={item.id}
          code={codeText}
          lang={lang}
          fill
          languageSelect={!item.tags.includes('database')}
          siblingIndex={sampleCode?.siblingIndex ?? 0}
          isAlternative={sampleCode?.isAlternative ?? false}
          {...(sampleCode?.siblings ? { siblings: sampleCode.siblings } : {})}
          {...(sampleCode?.onSelectSibling ? { onSelectSibling: sampleCode.onSelectSibling } : {})}
        />
      ),
      Preview: function SampleCodePreview() {
        return (
          <AsideWidgetPreviewShell
            icon={Code2Icon}
            title="Solution code"
            description={description}
          />
        );
      },
    });
  } else if (sampleCodeLocked) {
    widgets.push({
      id: SAMPLE_CODE_WIDGET_ID,
      title: 'Solution code',
      icon: Code2Icon,
      order: -20,
      description: 'The reference solution and type-along.',
      body: (
        <LockedCodePreview
          title="Solution code"
          description="The reference solution and type-along."
          source="locked-sample-code"
        />
      ),
      Preview: function SampleCodeLockedPreview() {
        return (
          <AsideWidgetPreviewShell
            icon={Code2Icon}
            title="Solution code"
            description="The reference solution and type-along."
          />
        );
      },
    });
  }

  if (showLowestBit) {
    widgets.push({
      id: 'lowest-bit',
      title: 'Lowest set bit',
      icon: BinaryIcon,
      order: 2,
      description: 'Interactive x & −x bit isolation guide.',
      body: <LowestSetBitIoCanvas />,
      Preview: function LowestBitPreview() {
        return (
          <AsideWidgetPreviewShell
            icon={BinaryIcon}
            title="Lowest set bit"
            description="Interactive x & −x bit isolation guide."
          />
        );
      },
    });
  }

  return widgets;
}
