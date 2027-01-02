import { useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { normalizeLearningProfile } from '@/surfaces/learning/learn/dashboard/learningInsights';
import { learnFirstRunTourActive, learnFirstRunTourPending } from '@/store/learn/firstVisitDialogs';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  useDeviceLearnProfile,
  useLearnProfileFirstSyncSettled,
} from '@/store/persistence/learnProfile';
import { interviewSetupNeeded, isInterviewSetupSkipped } from './interviewSetup';
import {
  closeInterviewSetup,
  openInterviewSetup,
  useInterviewSetupRequest,
} from '@/store/learn/interviewSetupStore';
import { InterviewSetupDialog } from './InterviewSetupDialog';

function shouldAutoPrompt(route: string | null | undefined): boolean {
  return route === 'subscribed' || route === 'learn';
}

export function InterviewSetupHost() {
  const runtime = useAppRuntime();
  const request = useInterviewSetupRequest();
  const firstRunTourActive = learnFirstRunTourActive.use();
  const firstRunTourPending = learnFirstRunTourPending.use();
  const auth = useAuthOptional();
  const { route } = useWorkspaceNavigation();
  const { canMark, pending, planUnresolved } = usePersonalizationAccess();
  const stored = useDeviceLearnProfile();
  // A new device's profile is empty until the account's copy syncs: asking then
  // would prompt someone who already set an interview elsewhere.
  const profileSynced = useLearnProfileFirstSyncSettled();
  const profile = normalizeLearningProfile(stored.profile);
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const userId = auth?.userId ?? auth?.profile?.id ?? '';
  const setupNeeded = interviewSetupNeeded(profile);
  const openedFor = useRef<string | null>(null);

  useEffect(() => {
    if (
      request ||
      firstRunTourActive ||
      learnFirstRunTourActive.get() ||
      firstRunTourPending ||
      learnFirstRunTourPending.get()
    ) {
      return;
    }
    if (!signedIn || pending || planUnresolved || !canMark || !profileSynced) return;
    if (!shouldAutoPrompt(route)) return;
    if (!setupNeeded) return;
    if (isInterviewSetupSkipped(userId)) return;
    const key = `${userId}:${route}`;
    if (openedFor.current === key) return;
    openedFor.current = key;
    openInterviewSetup(runtime, { source: route === 'subscribed' ? 'subscribed' : 'auto' });
  }, [
    runtime,
    request,
    firstRunTourActive,
    firstRunTourPending,
    signedIn,
    pending,
    planUnresolved,
    canMark,
    profileSynced,
    route,
    setupNeeded,
    userId,
  ]);

  if (!request || firstRunTourActive) return null;
  return (
    <InterviewSetupDialog
      request={request}
      onClose={() => closeInterviewSetup(runtime, request.id)}
    />
  );
}
