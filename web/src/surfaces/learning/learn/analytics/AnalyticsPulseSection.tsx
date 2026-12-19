import { EcosystemPulseRow } from '../dashboard/pulse/EcosystemPulseRow';
import { useCollabBridgeStore } from '@/store/collab';
import { useInterviewSessions } from '@/surfaces/career/interview/sessions';
import { useStudyBoardCreator } from '@/surfaces/career/interview/study/useStudyBoardCreator';
import type { LearnTabId } from '../dashboard/tabs/useLearnTab';

export function AnalyticsPulseSection({ onSelectTab }: { onSelectTab: (tab: LearnTabId) => void }) {
  const sessions = useInterviewSessions();
  const { createStudyBoard, quotaError } = useStudyBoardCreator(sessions.activeBoardCount);
  const handleSelectTab = (tab: LearnTabId) => {
    if (tab === 'collaboration') {
      useCollabBridgeStore.getState().openHub('boards');
      return;
    }
    if (tab === 'scheduling') {
      useCollabBridgeStore.getState().openHub('scheduling');
      return;
    }
    onSelectTab(tab);
  };
  return (
    <EcosystemPulseRow
      onSelectTab={handleSelectTab}
      onCreateStudyBoard={createStudyBoard}
      liveRoomCount={sessions.counts.live}
      roomCount={sessions.roomCount}
      createError={quotaError}
    />
  );
}
