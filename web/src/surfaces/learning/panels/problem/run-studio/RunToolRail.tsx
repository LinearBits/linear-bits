import type { EditorPrefs } from '@/store/user-prefs';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import { RunEditorTools } from '../RunEditorTools';
import { RunQuickActionsDock } from './RunQuickActionsDock';
import { RunStudyRail } from './RunStudyRail';
import { isShapeOnlyCase, type RunTestCase } from './runStudioShared';
import type { useRunStudioActions } from './useRunStudioActions';

/** The editor's tool rail with this stage's data behind it. */
export function RunToolRail({
  itemId,
  draft,
  draftLineCount,
  lang,
  history,
  canonicalCases,
  onClearHistory,
  onCodeChange,
  actions,
  editorPrefs,
  setEditorPrefs,
  reference,
  referenceLocked,
  alternativeMethodSelected,
  onToggleReference,
  setReferenceOpen,
  onReset,
  onStartFresh,
}: {
  itemId: string;
  draft: string;
  draftLineCount: number;
  lang: string;
  history: RunHistoryEntry[];
  canonicalCases: readonly RunTestCase[];
  onClearHistory: () => void;
  onCodeChange: (next: string) => void;
  actions: ReturnType<typeof useRunStudioActions>;
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  reference: string;
  referenceLocked: boolean;
  alternativeMethodSelected: boolean;
  onToggleReference: () => void;
  setReferenceOpen: (open: boolean) => void;
  onReset: () => void;
  onStartFresh?: (() => void) | undefined;
}) {
  return (
    <RunQuickActionsDock
      puzzleMode={actions.puzzleMode}
      reference={reference}
      referenceLocked={referenceLocked}
      referenceOpen={actions.referenceOpen}
      onToggleReference={onToggleReference}
      studyTools={
        <RunStudyRail
          draft={draft}
          lang={lang}
          onJump={actions.jumpToLine}
          history={history}
          shapeOnlyCases={canonicalCases.length > 0 && canonicalCases.every(isShapeOnlyCase)}
          onClearHistory={onClearHistory}
          itemId={itemId}
          onRestoreSubmission={onCodeChange}
        />
      }
      editorTools={
        // The puzzles replace the editor, so its settings would act on nothing there.
        actions.puzzleMode ? null : (
          <RunEditorTools
            editorViewRef={actions.editorViewRef}
            editorPrefs={editorPrefs}
            setEditorPrefs={setEditorPrefs}
            vimEnabled={actions.vimEnabled}
            setVimEnabled={actions.setVim}
            lang={lang}
            lineCount={draftLineCount}
            autocompleteEnabled={actions.languageAutocompleteEnabled}
            setAutocompleteEnabled={actions.setAutocomplete}
            ghostEnabled={actions.ghostEnabled}
            setGhostEnabled={actions.setGhost}
            referenceOpen={actions.referenceOpen}
            setReferenceOpen={setReferenceOpen}
            referenceLocked={referenceLocked}
            alternativeMethodSelected={alternativeMethodSelected}
            harnessOpen={actions.showHarness}
            setHarnessOpen={actions.setShowHarness}
            onReset={onReset}
            {...(onStartFresh ? { onStartFresh } : {})}
            onCopy={() => void actions.copyCode()}
            copied={actions.copied}
          />
        )
      }
    />
  );
}
