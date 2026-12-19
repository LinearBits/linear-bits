import { useCallback } from 'react';
import { useCollabBridgeStore } from '@/store/collab';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { InterviewTool } from './interviewToolkit';
import { openInterviewCanvasTab } from '@/lib/navigation/openInterviewCanvas';

/** Navigate to an interview toolkit destination from profile or account menu. */
export function useInterviewToolkitNavigation() {
  const { enterPlans } = useWorkspaceNavigation();

  return useCallback(
    (id: InterviewTool['id']) => {
      // The canvas is its own surface — open beside the current work, not over it.
      if (id === 'interview-canvas') openInterviewCanvasTab();
      else if (id === 'my-interviews') useCollabBridgeStore.getState().openHub('boards');
      else if (id === 'plans') enterPlans();
    },
    [enterPlans],
  );
}
