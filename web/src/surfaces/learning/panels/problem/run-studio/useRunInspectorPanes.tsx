import { useMemo, type ReactNode } from 'react';
import { AiCoachPanel, type AiCoachTestEvidence } from '@/surfaces/learning/learn/ai/AiCoachPanel';
import type { Item } from '@/content/types';
import type { RunConsoleTab } from './RunInspectorTabs';
import { RunDebugPanel } from './RunDebugPanel';
import type { RunTestCase } from './runStudioShared';
import type { DebugSessionState } from './useDebugSession';

/** The console's Debug and Coach panes, as stable elements for its memo to hold on to. */
export function useRunInspectorPanes({
  consoleTab,
  debug,
  debugLocked,
  draftLines,
  testCases,
  caseId,
  selectCase,
  exitDebugMode,
  item,
  testEvidence,
}: {
  consoleTab: RunConsoleTab;
  debug: DebugSessionState;
  debugLocked: boolean;
  draftLines: string[];
  testCases: RunTestCase[];
  caseId: string;
  selectCase: (id: string) => void;
  exitDebugMode: () => void;
  item: Item;
  testEvidence: AiCoachTestEvidence;
}): { debugPane: ReactNode; coachPane: ReactNode } {
  // Only the Debug tab ever shows this pane. Handing it over on other tabs let
  // each keystroke's new draftLines re-render the whole console.
  const debugPane = useMemo(
    () =>
      consoleTab === 'debug' ? (
        <RunDebugPanel
          session={debug}
          draftLines={draftLines}
          testCases={testCases}
          caseId={caseId}
          onSelectCase={selectCase}
          onExit={exitDebugMode}
          recordLocked={debugLocked}
          embedded
        />
      ) : null,
    [caseId, consoleTab, debug, debugLocked, draftLines, exitDebugMode, selectCase, testCases],
  );
  const coachPane = useMemo(
    () => (
      <div className="tal-run__coach-pane ws-scroll">
        <AiCoachPanel item={item} context="problem" testEvidence={testEvidence} compact />
      </div>
    ),
    [item, testEvidence],
  );
  return { debugPane, coachPane };
}
