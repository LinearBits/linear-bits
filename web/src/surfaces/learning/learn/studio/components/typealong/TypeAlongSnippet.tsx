/**
 * Compact Type-along embed for learning code snippets — see the code and type
 * through it in place. Tiny header with only the essential toggles (notes,
 * line numbers, next-key hint), restart, and enlarge; a footer dock carries
 * the run launcher and any caller controls. No guide sidebar / panel chrome.
 */
import { Suspense, lazy, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import type { LessonCodeRun } from '@/content/lessons/types';
import { cn } from '@/lib/utils/cn';
import { hasTypeAlongCode } from '@/domain/learn/typeAlongGate';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import { Enlargeable } from '@/components/shared/Enlargeable';

void ensureTypeAlongCssLoaded();

import { useTypeAlongPrefs, type TaSessionInputs } from '@/store/typealong/typeAlongSession';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PracticeLockedNotice } from '@/surfaces/learning/learn/premium/PracticeLockedNotice';
import { isQuickScratchOpen, subscribeQuickScratch } from '@/store/learn/quickScratchStore';
import { SnippetRunLauncher } from '../runner/SnippetRunLauncher';
import { PROGRAMMING_LANGUAGES } from '@/lib/programmingLanguage';
import { DEFAULT_FREE_SOLUTION_LANGUAGES } from '@/lib/siteConfig';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { useProSolutionLanguageAccess } from '@/surfaces/learning/panels/shared/ProSolutionLanguageGate';
import { CodeShapeTrigger } from '@/surfaces/learning/panels/problem/CodeShapeTrigger';
import { SnippetAnalyzePopover } from '@/surfaces/learning/panels/problem/run-studio/CodeInsightPopover';
import { TypeAlongSurface } from './TypeAlongSurface';
import { SnippetHeader } from './SnippetHeader';
import { OwnedTypeAlongSession } from './useOwnedTypeAlongSession';

const CodeShapeExperiment = lazy(() =>
  import('@/surfaces/learning/panels/problem/CodeShapeExperiment').then((module) => ({
    default: module.CodeShapeExperiment,
  })),
);

export interface TypeAlongSnippetProps {
  code: string;
  lang?: string;
  /** Stable persistence key for best/history (defaults to a hash of the code). */
  itemId?: string;
  /** Curriculum item id for course-completion gates (defaults from itemId). */
  curriculumItemId?: string;
  /** Language variant index for the persistence key. */
  langIdx?: number;
  /** Show the completion card under the snippet (default false). */
  showSummary?: boolean;
  /** Fill a flex parent instead of content-capped height (source panels). */
  fill?: boolean;
  /** Float the "Edit & Run" launcher over the code (default true when a lang is known). */
  runLauncher?: boolean;
  /** Authored stdin / expected output handed to the runner dialog. */
  run?: LessonCodeRun;
  /** Opens the active problem's full Run workspace. Omit outside problem Studio. */
  onOpenRunPage?: () => void;
  /** Extra controls that lead the footer dock (e.g. solution pager). */
  dock?: ReactNode;
  /**
   * Replace the static language chip with the logo language dock (Java /
   * Python / Go). Use on problem sample-code embeds — lesson snippets stay a
   * fixed label.
   */
  languageSelect?: boolean;
  /** Open the 3D control-flow lens from this header (problem sample-code embeds). */
  codeShape?: boolean;
  /** Offer the header's Enlarge control, lifting the snippet into a large dialog (default true). */
  enlargeable?: boolean;
  /** Keep ad-hoc embeds from recording curriculum or personal typing progress. */
  saveProgress?: boolean;
  /** Optional per-embed gutter state; defaults to the learner's Type-along preference. */
  lineNumbers?: boolean | undefined;
  onLineNumbersChange?: ((enabled: boolean) => void) | undefined;
  className?: string;
}

/** Short stable id from code content when the caller doesn't supply itemId. */
function hashCode(code: string): string {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (Math.imul(31, h) + code.charCodeAt(i)) | 0;
  return `snip-${(h >>> 0).toString(36)}`;
}

export function TypeAlongSnippet({
  code,
  lang,
  itemId,
  curriculumItemId,
  langIdx: langIdxProp,
  showSummary = false,
  fill = false,
  runLauncher = true,
  run,
  onOpenRunPage,
  dock,
  languageSelect = false,
  codeShape = false,
  enlargeable = true,
  saveProgress = true,
  lineNumbers,
  onLineNumbersChange,
  className,
}: TypeAlongSnippetProps) {
  const { canSave: canSavePersonalization } = usePersonalizationAccess();
  const reactId = useId();
  const sessionId = `tal-snip-${reactId}`;
  const stableItemId = itemId?.trim() || hashCode(code);
  const gateItemId = curriculumItemIdForTypeAlong(stableItemId, curriculumItemId);
  const langIdx = langIdxProp ?? 0;
  // Without an index from the caller every language would share slot 0, so a
  // language switch overwrote the other's line record and merged their bests.
  const variantKey = langIdxProp === undefined && lang ? lang : undefined;

  const inputs = useMemo<TaSessionInputs>(
    () => ({
      reference: code,
      lang,
      itemId: stableItemId,
      curriculumItemId: gateItemId,
      langIdx,
      variantKey,
      tags: undefined,
      timeLabel: undefined,
      spaceLabel: undefined,
      difficulty: undefined,
      savePersonalization: canSavePersonalization && saveProgress,
    }),
    [
      code,
      lang,
      stableItemId,
      gateItemId,
      langIdx,
      variantKey,
      canSavePersonalization,
      saveProgress,
    ],
  );

  const empty = !hasTypeAlongCode(code, lang);
  // Same drill as TypeAlongPane, embedded on reading surfaces — so it needs the
  // same gate. Without it a locked viewer types along on the problem's own
  // book AND banks recordTypeAlongProgress against the real catalog item, which
  // feeds the course-completion gates. Snippets whose id resolves to no catalog
  // item (ad-hoc code, lesson prose) verdict open, which is intended.
  const access = useCatalogItemAccess(gateItemId);
  const withheld = access.state !== 'open';
  // Off, the snippet reads like a plain code block: no session, no typing.
  const typeAlong = useFeatureFlag('typealong');
  const drill = typeAlong && !empty && !withheld;

  // `.highlighted-code` lives in the deferred studio stylesheet.
  useEffect(() => {
    if (!typeAlong) void ensureThemeShellCssLoaded();
  }, [typeAlong]);

  if (withheld) {
    return <SnippetLocked access={access} fill={fill} className={className} />;
  }

  if (empty) {
    return (
      <pre
        className={cn(
          'tal-snippet tal-snippet--empty overflow-x-auto rounded-lg border border-edge bg-panel2 p-3 font-mono text-[length:var(--fs-xs)] text-ink3',
          className,
        )}
      >
        {code || '// empty'}
      </pre>
    );
  }

  const body = (
    <Enlargeable
      label={typeAlong ? 'Type-along' : 'Code snippet'}
      enabled={enlargeable}
      initialFocusSelector={typeAlong ? '.tal-surface' : '.enlarge-toggle'}
    >
      {({ enlarged, restore }) => (
        <SnippetFrame
          sessionId={sessionId}
          gateItemId={gateItemId}
          stableItemId={stableItemId}
          code={code}
          lang={lang}
          typeAlong={typeAlong}
          fill={fill}
          enlarged={enlarged}
          onRestore={restore}
          showSummary={showSummary}
          runLauncher={runLauncher}
          run={run}
          onOpenRunPage={onOpenRunPage}
          dock={dock}
          languageSelect={languageSelect}
          codeShape={codeShape}
          lineNumbers={lineNumbers}
          onLineNumbersChange={onLineNumbersChange}
          className={className}
        />
      )}
    </Enlargeable>
  );
  return drill ? (
    <OwnedTypeAlongSession sessionId={sessionId} inputs={inputs}>
      {body}
    </OwnedTypeAlongSession>
  ) : (
    body
  );
}

/**
 * Header, code, and footer dock. Remounts when it moves between the page and
 * the enlarged dialog; the typing session lives above it, so progress carries.
 */
function SnippetFrame({
  sessionId,
  gateItemId,
  stableItemId,
  code,
  lang,
  typeAlong,
  fill,
  enlarged,
  onRestore,
  showSummary,
  runLauncher,
  run,
  onOpenRunPage,
  dock,
  languageSelect,
  codeShape,
  lineNumbers,
  onLineNumbersChange,
  className,
}: {
  sessionId: string;
  gateItemId: string;
  stableItemId: string;
  code: string;
  lang: string | undefined;
  typeAlong: boolean;
  fill: boolean;
  enlarged: boolean;
  onRestore: () => void;
  showSummary: boolean;
  runLauncher: boolean;
  run: LessonCodeRun | undefined;
  onOpenRunPage: (() => void) | undefined;
  dock: ReactNode;
  languageSelect: boolean;
  codeShape: boolean;
  lineNumbers: boolean | undefined;
  onLineNumbersChange: ((enabled: boolean) => void) | undefined;
  className: string | undefined;
}) {
  const runtime = useAppRuntime();
  // The dialog fills its room; inline keeps the caller's sizing.
  const filled = fill || enlarged;
  const [codeShapeRequested, setCodeShapeRequested] = useState(false);
  const codeInsights = useProCodeInsights();
  const solutionLanguages = useProSolutionLanguageAccess();
  const configured = useSiteConfig().config.freeSolutionLanguages;
  const lockedLanguages = useMemo<string[]>(() => {
    if (!solutionLanguages.resolved || solutionLanguages.allowed) return [];
    const free = new Set(
      (configured?.length ? configured : DEFAULT_FREE_SOLUTION_LANGUAGES).map((language) =>
        language.trim().toLowerCase(),
      ),
    );
    return PROGRAMMING_LANGUAGES.filter((language) => !free.has(language));
  }, [configured, solutionLanguages.allowed, solutionLanguages.resolved]);
  const codeShapeSlot =
    codeShape && lang ? (
      codeShapeRequested && codeInsights.allowed ? (
        <Suspense fallback={<span role="status">Opening 3D shape…</span>}>
          <CodeShapeExperiment code={code} language={lang} initialOpen />
        </Suspense>
      ) : (
        <CodeShapeTrigger
          expanded={false}
          locked={!codeInsights.allowed}
          planName={codeInsights.planName}
          onOpen={() => {
            if (codeInsights.requestAccess()) setCodeShapeRequested(true);
          }}
        />
      )
    ) : null;
  // A footer bar when its controls are known at first paint (a caller dock, a
  // Run page target, the dialog). A launcher alone waits on an async support
  // check, so it floats over the code instead of pushing the page down later.
  const dockBar = Boolean(dock) || Boolean(onOpenRunPage) || enlarged;

  // Edit & Run opens Quick Scratch, which sits under modals and inside the
  // page the dialog makes inert — step aside so the drawer is reachable.
  useEffect(() => {
    if (!enlarged) return;
    return subscribeQuickScratch(runtime, () => {
      if (isQuickScratchOpen(runtime)) onRestore();
    });
  }, [enlarged, onRestore, runtime]);

  const openRunPage = useMemo(
    () =>
      onOpenRunPage
        ? () => {
            onRestore();
            onOpenRunPage();
          }
        : undefined,
    [onOpenRunPage, onRestore],
  );

  return (
    <div
      className={cn(
        'tal-snippet',
        filled && 'tal-snippet--fill',
        enlarged && 'tal-snippet--enlarged',
        // Caller layout classes size the inline slot, not the dialog.
        !enlarged && className,
      )}
    >
      <SnippetHeader
        sessionId={sessionId}
        itemId={gateItemId}
        lang={lang}
        languageSelect={languageSelect}
        lockedLanguages={lockedLanguages}
        requestSolutionLanguageAccess={solutionLanguages.requestAccess}
        codeShapeSlot={codeShapeSlot}
        typeAlong={typeAlong}
        lineNumbers={lineNumbers}
        onLineNumbersChange={onLineNumbersChange}
      />
      <div className={cn('tal-snippet__body', filled && 'min-h-0 flex-1')}>
        {typeAlong ? (
          <TypeAlongSurface
            sessionId={sessionId}
            fitContent={!filled}
            embed
            showSummary={showSummary}
            lineNumbers={lineNumbers}
            {...(filled ? { className: 'min-h-0 flex-1' } : {})}
          />
        ) : (
          <PlainSnippetCode code={code} lang={lang} fill={filled} lineNumbers={lineNumbers} />
        )}
      </div>
      {dock || (runLauncher && lang) ? (
        // Sticky to the nearest scrollport: the code scrolls under the bar
        // instead of the controls floating over the code.
        <div className={cn('tal-snippet__run-dock', !dockBar && 'tal-snippet__run-dock--float')}>
          {dock}
          {runLauncher && lang ? (
            <>
              <SnippetAnalyzePopover code={code} lang={lang} itemId={stableItemId} />
              <SnippetRunLauncher
                code={code}
                lang={lang}
                itemId={stableItemId}
                gateItemId={gateItemId}
                {...(run ? { run } : {})}
                {...(openRunPage ? { onOpenRunPage: openRunPage } : {})}
              />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The snippet's code, read-only, while the `typealong` flag is off. */
function PlainSnippetCode({
  code,
  lang,
  fill,
  lineNumbers,
}: {
  code: string;
  lang: string | undefined;
  fill: boolean;
  lineNumbers: boolean | undefined;
}) {
  const prefs = useTypeAlongPrefs();
  return (
    <HighlightedCode
      code={code}
      {...(lang ? { lang } : {})}
      gutter={lineNumbers ?? prefs.lineNumbers}
      className={cn('ws-scroll overflow-auto rounded-none border-0 p-3', fill && 'min-h-0 flex-1')}
    />
  );
}

/** Full item wall for an embed mounted outside the route-level gate. */
function SnippetLocked({
  access,
  fill,
  className,
}: {
  access: CatalogItemAccessState;
  fill: boolean;
  className: string | undefined;
}) {
  return (
    <PracticeAccessContext.Provider value={access}>
      <div
        className={cn(
          'tal-snippet grid place-items-center p-4',
          fill && 'tal-snippet--fill',
          className,
        )}
        data-testid="typealong-snippet-locked"
      >
        <PracticeLockedNotice drill="Type-along" compact className="max-w-sm" />
      </div>
    </PracticeAccessContext.Provider>
  );
}
