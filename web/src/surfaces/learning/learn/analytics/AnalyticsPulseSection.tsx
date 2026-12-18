import { EcosystemPulseRow } from '../dashboard/pulse/EcosystemPulseRow';
import { useInterviewSessions } from '@/surfaces/career/interview/sessions';
import { useStudyBoardCreator } from '@/surfaces/career/interview/study/useStudyBoardCreator';
import type { LearnTabId } from '../dashboard/tabs/useLearnTab';

export function AnalyticsPulseSection({ onSelectTab }: { onSelectTab: (tab: LearnTabId) => void }) {
  const sessions = useInterviewSessions();
  const { createStudyBoard, quotaError } = useStudyBoardCreator(sessions.activeBoardCount);
  return (
    <EcosystemPulseRow
      onSelectTab={onSelectTab}
      onCreateStudyBoard={createStudyBoard}
      liveRoomCount={sessions.counts.live}
      roomCount={sessions.roomCount}
      createError={quotaError}
    />
  );
}
