import { useCallback } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { InterviewTool } from './interviewToolkit';
import { openInterviewCanvasTab } from '@/lib/navigation/openInterviewCanvas';

/** Navigate to an interview toolkit destination from profile or account menu. */
export function useInterviewToolkitNavigation() {
  const { enterPlans, enterInterviews } = useWorkspaceNavigation();

  return useCallback(
    (id: InterviewTool['id']) => {
      // The canvas is its own surface — open beside the current work, not over it.
      if (id === 'interview-canvas') openInterviewCanvasTab();
      else if (id === 'my-interviews') enterInterviews();
      else if (id === 'plans') enterPlans();
    },
    [enterInterviews, enterPlans],
  );
}
