import {
  useCallback,
  useContext,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { EditorView } from '@codemirror/view';
import { CodeRecallEditor } from '@/components/code/CodeRecallEditor';
import type { RecallRunLock } from '@/components/code/RecallRunBar';
import { CanvasStaticContext } from '@/lib/canvas/canvasContext';
import { runEngineFor, type RunResult } from '@/lib/run';
import {
  OutOfTokensNotice,
  RUN_PLAN_PENDING,
  RUN_PLAN_UNCONFIRMED,
  RunWalletPendingNotice,
  useRunMeter,
} from '@/surfaces/learning/learn/studio/components/runner/runMeter';
import type { EditorPrefs } from '@/store/user-prefs';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePracticeAllowed } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { CodeRunLockNotice } from '@/surfaces/learning/learn/premium/CodeRunLockNotice';
import { PracticeLockedNotice } from '@/surfaces/learning/learn/premium/PracticeLockedNotice';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { RecallToolbar } from './RecallToolbar';

const RECALL_RUN_LOCK: RecallRunLock = {
  wrapGlyph: (glyph) => <ProLockGlyph locked>{glyph}</ProLockGlyph>,
  srSuffix: PRO_LOCK_SR_SUFFIX,
};

/** Twin-pane Code Recall editor — shared by RecallPane and Code Studio body. */
export function RecallEditorShell({
  reference,
  draft,
  lang,
  dark,
  themeKey,
  editorPrefs,
  setEditorPrefs,
  blind,
  setBlind,
  peek,
  setPeek,
  persistDraft,
  timerRunning,
  setTimerRunning,
  scorePct,
  onDraftChange,
  compact,
  draftViewRef,
  formatBothRef,
  foldBothRef,
  autoFocusDraft,
  toolbarTrailing,
  showToolbarTitle,
}: {
  reference: string;
  draft: string;
  lang?: string;
  dark?: boolean;
  themeKey?: string;
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  blind: boolean;
  setBlind: Dispatch<SetStateAction<boolean>>;
  peek: boolean;
  setPeek: Dispatch<SetStateAction<boolean>>;
  persistDraft: (v: string) => void;
  timerRunning: boolean;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  scorePct: number;
  onDraftChange: (value: string) => string | void;
  compact?: boolean;
  draftViewRef?: MutableRefObject<EditorView | null>;
  formatBothRef?: MutableRefObject<(() => void) | null>;
  foldBothRef?: MutableRefObject<{ collapse: () => void; expand: () => void } | null>;
  /** Focus the draft pane once on mount (type-ready on entering Recall). */
  autoFocusDraft?: boolean;
  toolbarTrailing?: ReactNode;
  showToolbarTitle?: boolean;
}) {
  // Neither host passes an item id — the code studio's contexts carry content,
  // not identity — so this is one of the few surfaces that genuinely has to ask
  // the surrounding gate. Its hosts (Recall tab, Code Studio) always render
  // inside one.
  const practiceAllowed = usePracticeAllowed();
  // The client gate above is a preview; runs name the problem and account so the
  // server's problem lock and account-switch guard apply, as in Run Studio.
  const problemId = useContext(CanvasStaticContext)?.item.id;
  const auth = useAuthOptional();
  const expectedProfileId =
    auth && !auth.isAnonymous ? (auth.userId ?? auth.profile?.id ?? undefined) : undefined;
  // The run bar lives in `components` and cannot reach the wallet, so this shell
  // host answers for it: a refusal raises the sign-in dialog or the out-of-tokens
  // notice instead of printing in the output panel, and a charge repaints the
  // balance. The notice has to be RENDERED here too — the meter only holds the
  // denial, and for a while an empty wallet made Run close its own output pane
  // and say nothing at all.
  const runMeter = useRunMeter('hosted snippet runs', 'recall-editor', lang);
  const handleRunSettled = useCallback(
    (result: RunResult) => {
      if (result.denied) {
        runMeter.handleDenial(result.denied);
        return;
      }
      runMeter.noteCharged(result.charged?.balance, result.quota);
    },
    [runMeter],
  );
  const localDraftRef = useRef<EditorView | null>(null);
  const localFormatBothRef = useRef<(() => void) | null>(null);
  const localFoldBothRef = useRef<{ collapse: () => void; expand: () => void } | null>(null);
  const viewRef = draftViewRef ?? localDraftRef;
  const formatRef = formatBothRef ?? localFormatBothRef;
  const foldRef = foldBothRef ?? localFoldBothRef;

  const runBarControls = (
    <RecallToolbar
      blind={blind}
      setBlind={setBlind}
      peek={peek}
      setPeek={setPeek}
      persistDraft={persistDraft}
      timerRunning={timerRunning}
      setTimerRunning={setTimerRunning}
      editorPrefs={editorPrefs}
      setEditorPrefs={setEditorPrefs}
      draftViewRef={viewRef}
      formatBothRef={formatRef}
      foldBothRef={foldRef}
      embedded
      {...(compact !== undefined ? { compact } : {})}
      {...(showToolbarTitle !== undefined ? { showTitle: showToolbarTitle } : {})}
      {...(lang ? { lang } : {})}
      {...(toolbarTrailing !== undefined ? { trailing: toolbarTrailing } : {})}
    />
  );

  return (
    <CodeRecallEditor
      onRunSettled={handleRunSettled}
      beforeRun={() => runMeter.allowRun('code_run', lang)}
      {...(runMeter.runLocked ? { runLock: RECALL_RUN_LOCK } : {})}
      {...(problemId ? { runProblemId: problemId } : {})}
      {...(expectedProfileId ? { runExpectedProfileId: expectedProfileId } : {})}
      {...(runMeter.planUnconfirmed && runEngineFor(lang) === 'piston'
        ? { runHoldReason: RUN_PLAN_UNCONFIRMED }
        : runMeter.planPending && runEngineFor(lang) === 'piston'
          ? { runHoldReason: RUN_PLAN_PENDING }
          : runMeter.walletPending && runEngineFor(lang) === 'piston'
            ? { runHoldReason: 'Checking your tokens…' }
            : {})}
      className="recall-editor-shell"
      reference={reference}
      draft={draft}
      {...(lang ? { lang } : {})}
      {...(dark !== undefined ? { dark } : {})}
      {...(themeKey ? { themeKey } : {})}
      vim={editorPrefs.vim}
      wrap={editorPrefs.wrap}
      strictRecall={editorPrefs.strictRecall}
      hideLeft={blind}
      peekLeft={peek}
      splitPct={editorPrefs.splitPct}
      onSplitPctChange={(splitPct) => setEditorPrefs({ splitPct })}
      onDraftChange={onDraftChange}
      lineStatusGutter={editorPrefs.lineStatusGutter}
      highlightChanges={editorPrefs.highlightChanges}
      ignoreWhitespace={editorPrefs.recallIgnoreWhitespace}
      followTyping={editorPrefs.followTyping}
      syncScroll={editorPrefs.syncScroll}
      linkedCursor={editorPrefs.linkedCursor}
      showLineNumbers={editorPrefs.showLineNumbers}
      fontSize={editorPrefs.fontSize}
      lineHeight={editorPrefs.lineHeight}
      {...(compact !== undefined ? { compact } : {})}
      draftViewRef={viewRef}
      formatBothRef={formatRef}
      foldBothRef={foldRef}
      runBarControls={runBarControls}
      {...(practiceAllowed
        ? {}
        : { practiceLockedNotice: <PracticeLockedNotice drill="Run" compact /> })}
      {...(runMeter.runLocked
        ? { runNotice: <CodeRunLockNotice source="recall-editor" compact /> }
        : runMeter.denial
          ? {
              runNotice: (
                <OutOfTokensNotice
                  denial={runMeter.denial}
                  label="Running this snippet"
                  feature="this snippet"
                  source="recall-editor"
                  onDismiss={runMeter.dismiss}
                />
              ),
            }
          : runMeter.planUnconfirmed && runEngineFor(lang) === 'piston'
            ? { runNotice: <RunWalletPendingNotice message={RUN_PLAN_UNCONFIRMED} /> }
            : runMeter.planPending && runEngineFor(lang) === 'piston'
              ? { runNotice: <RunWalletPendingNotice message={RUN_PLAN_PENDING} /> }
              : runMeter.walletPending && runEngineFor(lang) === 'piston'
                ? { runNotice: <RunWalletPendingNotice /> }
                : {})}
      scorePct={scorePct}
      {...(autoFocusDraft !== undefined ? { autoFocusDraft } : {})}
    />
  );
}
