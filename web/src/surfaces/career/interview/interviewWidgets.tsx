/**
 * Interview host tooling — thin barrel. The feature bodies now live one-per-file
 * under console/panels/; this module only assembles the grouped tabbed nodes
 * (Session / Evaluation) and the sidebar widget registry.
 */
import { useState, type ComponentType } from 'react';
import { FileText, Send, SlidersHorizontal, Star } from 'lucide-react';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuthOptional } from '@/platform/session/authContext';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { CompactSegmentedTabs } from '@/shell/CompactSegmentedTabs';
import { TimelinePanelBody } from './console/TimelinePanelBody';
import { useStudioSessionData } from './console/StudioSessionProvider';
import {
  INTERVIEW_EVALUATION_TABS,
  INTERVIEW_SESSION_TABS,
  resolveInterviewTabMeta,
  useInterviewTabMetaContext,
  type InterviewConsoleTab,
} from './console/interviewNodeTabs';
import { RoomControlsBody, InterviewRoomPanelBody } from './console/panels/RoomControlsPanel';
import { BriefBody, InterviewBriefPanelBody } from './console/panels/BriefPanel';
import { QuestionsBody, InterviewQuestionsPanelBody } from './console/panels/QuestionsPanel';
import { NotesBody, InterviewNotesPanelBody } from './console/panels/NotesPanel';
import { RubricBody, InterviewScorecardPanelBody } from './console/panels/RubricPanel';
import { InterviewExportPanelBody } from './console/panels/ExportPanel';
import { InterviewRecapPanelBody } from './console/panels/RecapPanel';
import { InterviewResumePanelBody } from './console/panels/ResumeAnalysisPanel';
import { InterviewCoveragePanelBody } from './console/panels/CoveragePanel';

// Re-export the panel surface consumed by the panel router, node tabs, and tests.
export {
  BriefBody,
  InterviewRoomPanelBody,
  InterviewBriefPanelBody,
  InterviewQuestionsPanelBody,
  InterviewNotesPanelBody,
  InterviewScorecardPanelBody,
  InterviewExportPanelBody,
  InterviewRecapPanelBody,
  InterviewResumePanelBody,
  InterviewCoveragePanelBody,
};
export { TimelinePanelBody as InterviewTimelinePanelBody };

type InterviewNodeTab = InterviewConsoleTab & { Body: ComponentType };

function InterviewTabbedNode({ tabs }: { tabs: InterviewNodeTab[] }) {
  const collab = useCanvasCollab();
  const { questions } = useStudioSessionData();
  const metaContext = useInterviewTabMetaContext({
    isCollaborating: collab.isCollaborating,
    isHost: collab.isHost,
    questionCount: questions.length,
  });
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? '');
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  if (!active) return null;
  const Body = active.Body;
  return (
    <div className="interview-tabbed-node flex h-full min-h-0 flex-col">
      <CompactSegmentedTabs
        tabs={tabs}
        activeKey={active.id}
        keyFor={(tab) => tab.id}
        onSelect={(tab) => setActiveId(tab.id)}
        metaFor={(tab) => resolveInterviewTabMeta(tab, metaContext)}
        ariaLabel="Interview panel sections"
        grid
        className="interview-tabbed-node__tabs grid shrink-0 overflow-hidden border-b border-border bg-muted/30"
      />
      <div className="min-h-0 flex-1 overflow-hidden p-2">
        <Body />
      </div>
    </div>
  );
}

/** Every console tab's body. Exhaustive by type, so a new tab id cannot ship without one. */
const TAB_BODY: Record<InterviewConsoleTab['id'], ComponentType> = {
  room: InterviewRoomPanelBody,
  brief: InterviewBriefPanelBody,
  resume: InterviewResumePanelBody,
  questions: InterviewQuestionsPanelBody,
  notes: InterviewNotesPanelBody,
  export: InterviewExportPanelBody,
  timeline: TimelinePanelBody,
  scorecard: InterviewScorecardPanelBody,
  coverage: InterviewCoveragePanelBody,
  recap: InterviewRecapPanelBody,
};

const withBody = (tab: InterviewConsoleTab): InterviewNodeTab => ({
  ...tab,
  Body: TAB_BODY[tab.id],
});
const SESSION_TABS = INTERVIEW_SESSION_TABS.map(withBody);
const SESSION_TABS_WITHOUT_RESUME = SESSION_TABS.filter((tab) => tab.id !== 'resume');
const EVALUATION_TABS = INTERVIEW_EVALUATION_TABS.map(withBody);

export function InterviewSessionPanelBody() {
  const auth = useAuthOptional();
  const resumeAnalysisOn = useFeatureFlag('resume_studio');
  const canOpenResume =
    resumeAnalysisOn &&
    !auth?.loading &&
    !auth?.authUnavailable &&
    !auth?.isAnonymous &&
    !auth?.impersonating &&
    canOpenResumeStudio(auth?.profile ?? null);
  return <InterviewTabbedNode tabs={canOpenResume ? SESSION_TABS : SESSION_TABS_WITHOUT_RESUME} />;
}

export function InterviewEvaluationPanelBody() {
  return <InterviewTabbedNode tabs={EVALUATION_TABS} />;
}

function useInterviewGate() {
  const c = useCanvasCollab();
  const { canvasVariant } = useWorkspaceNavigation();
  // Host tools live as canvas panels on the Interview Studio — keep sidebar
  // widgets only for non-console (problem-canvas) interview sessions.
  if (canvasVariant === 'interview') return false;
  return c.isCollaborating && c.isHost && c.session.kind === 'interview';
}

export const INTERVIEW_WIDGETS: CanvasWidget[] = [
  {
    id: 'interview-room-controls',
    title: 'Room controls',
    icon: <SlidersHorizontal className="h-3 w-3" />,
    tab: 'collab',
    order: 21,
    useVisible: useInterviewGate,
    Body: RoomControlsBody,
  },
  {
    id: 'interview-questions',
    title: 'Questions',
    icon: <Send className="h-3 w-3" />,
    tab: 'collab',
    order: 26,
    useVisible: useInterviewGate,
    Body: QuestionsBody,
  },
  {
    id: 'interview-notes',
    title: 'Notes',
    icon: <FileText className="h-3 w-3" />,
    tab: 'collab',
    order: 27,
    useVisible: useInterviewGate,
    Body: NotesBody,
  },
  {
    id: 'interview-rubric',
    title: 'Rubric',
    icon: <Star className="h-3 w-3" />,
    tab: 'collab',
    order: 28,
    useVisible: useInterviewGate,
    Body: RubricBody,
  },
];
