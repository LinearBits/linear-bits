import { Notice } from '@linearbits/design/components';
import { LocalSaveNotice } from '@/shell/auth/LocalSaveNotice';
import { useAuthOptional } from '@/platform/session/authContext';

/**
 * One teaser for every dashboard slot the memorization product vacates when
 * locked (reviews dial, memory metric, review mission). Copy is honest: the
 * learner's grading history keeps accruing either way.
 */
export function MemorizationUpsell({ className }: { className?: string }) {
  const auth = useAuthOptional();
  const signedIn = Boolean(auth?.configured && auth.profile && !auth.isAnonymous);
  if (!signedIn) {
    return (
      <LocalSaveNotice
        feature="spaced review"
        dismissible={false}
        className={className ?? '!px-0 !py-0'}
      />
    );
  }
  return (
    <Notice
      badge="Temporarily paused"
      badgeTone="warning"
      title="Spaced review is unavailable right now"
      description="Your saved schedule is unchanged. Due queues and review sessions return when the review service is restored."
      {...(className ? { className } : {})}
    />
  );
}
