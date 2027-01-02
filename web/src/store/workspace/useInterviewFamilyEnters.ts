import { useCallback } from 'react';
import { writeAppUrl } from '@/lib/navigation/appRoute';
import type { TrackId } from '@/content/browse';
import type { CanvasMode } from '@/core/types';
import type { AppRoute } from './workspace';

type InterviewFamilySetters = {
  setActiveTrackId: (id: TrackId | null) => void;
  setActiveCategoryId: (id: string | null) => void;
  setActiveTopicId: (id: string | null) => void;
  setMode: (mode: CanvasMode) => void;
  setProblemFocused: (focused: boolean) => void;
  setCanvasVariant: (variant: 'plain' | 'interview') => void;
  setRoute: (route: AppRoute) => void;
};

/** Opens the interview console. Unguarded: a recording-active warning would be backwards. */
export function useInterviewFamilyEnters({
  setActiveTrackId,
  setActiveCategoryId,
  setActiveTopicId,
  setMode,
  setProblemFocused,
  setCanvasVariant,
  setRoute,
}: InterviewFamilySetters) {
  const enterCanvas = useCallback(
    (opts?: { view?: 'ideas' | 'design' | 'tools'; canvas?: string }) => {
      setActiveTrackId(null);
      setActiveCategoryId(null);
      setActiveTopicId(null);
      setMode('visualize');
      setProblemFocused(false);
      setCanvasVariant('interview');
      setRoute('interview');
      // The console owns /interview — a clean path, no share params. Live-session
      // params (room/guest) are written later by the collab layer in place.
      const params = new URLSearchParams();
      if (opts?.view) params.set('view', opts.view);
      if (opts?.canvas) params.set('canvas', opts.canvas);
      const search = params.toString();
      writeAppUrl('interview', '', { replace: false, search });
    },
    [
      setActiveTrackId,
      setActiveCategoryId,
      setActiveTopicId,
      setMode,
      setProblemFocused,
      setCanvasVariant,
      setRoute,
    ],
  );

  return { enterCanvas };
}
