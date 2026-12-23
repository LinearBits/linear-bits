/**
 * Compact Type-along embed for learning code snippets — see the code and type
 * through it in place. Tiny header with only the essential toggles (notes,
 * line numbers, next-key hint), restart, and enlarge; a footer dock carries
 * the run launcher and any caller controls. No guide sidebar / panel chrome.
 */
import { Suspense, lazy, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import {
  KeyboardIcon,
  LightbulbIcon,
  ListOrderedIcon,
  LockIcon,
  RotateCcwIcon,
  TextQuoteIcon,
} from 'lucide-react';
import type { LessonCodeRun } from '@/content/lessons/types';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { PROGRAMMING_LANGUAGES } from '@/lib/programmingLanguage';
import { resolveLanguageMeta } from '@/lib/editor/languageCatalog';
import { DEFAULT_FREE_SOLUTION_LANGUAGES } from '@/lib/siteConfig';
import { hasTypeAlongCode } from '@/domain/learn/typeAlongGate';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import { EnlargeToggle, Enlargeable, useEnlargeable } from '@/components/shared/Enlargeable';

void ensureTypeAlongCssLoaded();

import {
  patchPrefs,
  restartSession,
  useTypeAlongPrefs,
  useTypeAlongSessionSelector,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import { CodeLanguageDock } from '@/shell/chrome/CodeLanguageDock';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PracticeLockedNotice } from '@/surfaces/learning/learn/premium/PracticeLockedNotice';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { isQuickScratchOpen, subscribeQuickScratch } from '@/store/learn/quickScratchStore';
import { SnippetRunLauncher } from '../runner/SnippetRunLauncher';
import { CodeShapeTrigger } from '@/surfaces/learning/panels/problem/CodeShapeTrigger';
import { SnippetAnalyzePopover } from '@/surfaces/learning/panels/problem/run-studio/CodeInsightPopover';
import { useProSolutionLanguageAccess } from '@/surfaces/learning/panels/shared/ProSolutionLanguageGate';
import { TypeAlongSurface } from './TypeAlongSurface';
import { TypeAlongPracticeChip } from './TypeAlongPractice';
import { useMemoryRoomNotes } from './useMemoryRoomNotes';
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

function SnipToggle({
  pressed,
  onClick,
  title,
  label,
  children,
  locked = false,
  planName,
}: {
  pressed?: boolean;
  onClick: () => void;
  title: string;
  label: string;
  children: ReactNode;
  locked?: boolean;
  /** The plan that opens a locked toggle, named in its label. */
  planName?: string;
}) {
  return (
    <Tooltip label={title}>
      <button
        tabIndex={0}
        type="button"
        role="switch"
        aria-checked={pressed ?? false}
        aria-label={locked && planName ? `${label} — ${planName}` : label}
        className={cn('tal-snippet__tog', pressed && 'tal-snippet__tog--on')}
        onClick={onClick}
      >
        {children}
        {locked ? <LockIcon aria-hidden="true" /> : null}
      </button>
    </Tooltip>
  );
}

function SnippetLanguageDock({ lang }: { lang: string | undefined }) {
  const [, setProgrammingLanguage] = useProgrammingLanguage();
  const solutionLanguages = useProSolutionLanguageAccess();
  const configured = useSiteConfig().config.freeSolutionLanguages;
  // The languages Site Config → Solution languages does not keep free; an
  // empty stored list reads as Python on the server.
  const lockedLanguages = useMemo<string[]>(() => {
    if (!solutionLanguages.resolved || solutionLanguages.allowed) return [];
    const free = new Set(
      (configured?.length ? configured : DEFAULT_FREE_SOLUTION_LANGUAGES).map((language) =>
        language.trim().toLowerCase(),
      ),
    );
    return PROGRAMMING_LANGUAGES.filter((language) => !free.has(language));
  }, [configured, solutionLanguages.allowed, solutionLanguages.resolved]);

  return (
    <CodeLanguageDock
      className="tal-snippet__lang-dock"
      languages={PROGRAMMING_LANGUAGES}
      lang={lang}
      lockedLanguages={lockedLanguages}
      onSelect={(next) => {
        if (
          lockedLanguages.includes(next) &&
          !solutionLanguages.requestAccess(resolveLanguageMeta(next).title)
        ) {
          return;
        }
        setProgrammingLanguage(next);
      }}
    />
  );
}

function SnippetHeader({
  sessionId,
  itemId,
  code,
  lang,
  languageSelect,
  codeShape,
  typeAlong,
  lineNumbers,
  onLineNumbersChange,
}: {
  sessionId: string;
  itemId: string;
  code: string;
  lang: string | undefined;
  languageSelect?: boolean;
  codeShape?: boolean;
  /** False when the `typealong` flag is off: the drill's own toggles go. */
  typeAlong: boolean;
  lineNumbers?: boolean | undefined;
  onLineNumbersChange?: ((enabled: boolean) => void) | undefined;
}) {
  const prefs = useTypeAlongPrefs();
  const showLineNumbers = lineNumbers ?? prefs.lineNumbers;
  const [codeShapeRequested, setCodeShapeRequested] = useState(false);
  const codeInsights = useProCodeInsights();
  // Line notes (doodle notes or memory room cues) show while they are on and
  // this source yields some; otherwise the pane shows section notes. Line
  // notes stay open to everyone, so a viewer without code insights loads the
  // notes to know whether the toggle still has something to show.
  const source = useTypeAlongSessionSelector(sessionId, (session) => session?.state.source);
  const memoryNotes = useMemoryRoomNotes(
    itemId,
    source,
    prefs.sectionNotes || !codeInsights.allowed,
  );
  const hasMemoryCues = prefs.sectionNotes && !!memoryNotes?.size;
  const notesLocked = !codeInsights.allowed && memoryNotes?.size === 0;
  const canEnlarge = useEnlargeable() !== null;

  return (
    <header
      className="tal-snippet__head"
      aria-label={typeAlong ? 'Type-along options' : 'Snippet options'}
    >
      <span className="tal-snippet__brand">
        {typeAlong ? (
          <>
            <KeyboardIcon className="h-3 w-3" aria-hidden />
            <span>Type-along</span>
          </>
        ) : null}
        {languageSelect ? (
          <SnippetLanguageDock lang={lang} />
        ) : lang ? (
          <span className="tal-snippet__lang">{lang}</span>
        ) : null}
      </span>
      <div className="tal-snippet__togs" role="toolbar" aria-label="Snippet toggles">
        {codeShape && lang ? (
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
        ) : null}
        {typeAlong ? (
          <>
            <SnipToggle
              pressed={!notesLocked && prefs.sectionNotes}
              onClick={() => {
                if (notesLocked) codeInsights.requestAccess();
                else patchPrefs({ sectionNotes: !prefs.sectionNotes });
              }}
              title={
                hasMemoryCues
                  ? 'Line notes: on'
                  : notesLocked
                    ? `In-code notes are a ${codeInsights.planName} feature`
                    : `In-code notes: ${prefs.sectionNotes ? 'on' : 'off'}`
              }
              label={
                hasMemoryCues
                  ? 'Hide line notes'
                  : `${prefs.sectionNotes ? 'Hide' : 'Show'} in-code notes`
              }
              locked={notesLocked}
              planName={codeInsights.planName}
            >
              <TextQuoteIcon className="h-3 w-3" aria-hidden />
              <span>Notes</span>
            </SnipToggle>
            <SnipToggle
              pressed={codeInsights.allowed && prefs.explain}
              onClick={() => {
                if (codeInsights.requestAccess()) patchPrefs({ explain: !prefs.explain });
              }}
              title={
                !codeInsights.allowed
                  ? `Line explanations are a ${codeInsights.planName} feature`
                  : prefs.explain
                    ? 'Line explain: on'
                    : 'Line explain: off'
              }
              label={prefs.explain ? 'Disable line explanations' : 'Enable line explanations'}
              locked={!codeInsights.allowed}
              planName={codeInsights.planName}
            >
              <LightbulbIcon className="h-3 w-3" aria-hidden />
              <span>Explain</span>
            </SnipToggle>
          </>
        ) : null}
        <SnipToggle
          pressed={showLineNumbers}
          onClick={() =>
            onLineNumbersChange
              ? onLineNumbersChange(!showLineNumbers)
              : patchPrefs({ lineNumbers: !showLineNumbers })
          }
          title={showLineNumbers ? 'Line numbers: on' : 'Line numbers: off'}
          label={showLineNumbers ? 'Hide line numbers' : 'Show line numbers'}
        >
          <ListOrderedIcon className="h-3 w-3" aria-hidden />
        </SnipToggle>
        {typeAlong ? <TypeAlongPracticeChip sessionId={sessionId} /> : null}
        {typeAlong ? (
          <Tooltip label="Restart this snippet">
            <button
              tabIndex={0}
              type="button"
              className="tal-snippet__tog"
              aria-label="Restart type-along"
              onClick={() => restartSession(sessionId)}
            >
              <RotateCcwIcon className="h-3 w-3" aria-hidden />
            </button>
          </Tooltip>
        ) : null}
        {canEnlarge ? (
          <>
            <span className="tal-snippet__sep" aria-hidden />
            <EnlargeToggle
              className="tal-snippet__tog tal-snippet__enlarge"
              enlargeLabel={typeAlong ? 'Enlarge type-along' : 'Enlarge code'}
            />
          </>
        ) : null}
      </div>
    </header>
  );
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

  // The session is owned from commit (OwnedTypeAlongSession below), so a
  // render that never commits leaves none behind. Rendering a snippet is not
  // evidence that the item requires type-along; the gate latches on the first
  // keystroke instead, so reading the reference code cannot revoke a completion
  // the learner already earned. Language changes sync in place.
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
  // The dialog fills its room; inline keeps the caller's sizing.
  const filled = fill || enlarged;
  // A footer bar when its controls are known at first paint (a caller dock, a
  // Run page target, the dialog). A launcher alone waits on an async support
  // check, so it floats over the code instead of pushing the page down later.
  const dockBar = Boolean(dock) || Boolean(onOpenRunPage) || enlarged;

  // Edit & Run opens Quick Scratch, which sits under modals and inside the
  // page the dialog makes inert — step aside so the drawer is reachable.
  useEffect(() => {
    if (!enlarged) return;
    return subscribeQuickScratch(() => {
      if (isQuickScratchOpen()) onRestore();
    });
  }, [enlarged, onRestore]);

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
        code={code}
        lang={lang}
        languageSelect={languageSelect}
        codeShape={codeShape}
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
