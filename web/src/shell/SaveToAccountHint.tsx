import { SaveToAccountNotice } from '@/components/shared/SaveToAccountNotice';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';

/**
 * Connected save-to-account hint for shell surfaces.
 */
export function SaveToAccountHint({
  source,
  what = 'your work',
  className,
  title,
  lede,
}: {
  source: string;
  what?: string;
  className?: string;
  title?: string;
  lede?: string;
}) {
  const access = usePersonalizationAccess({
    source,
    title: title ?? 'Save your learning to your account',
    lede:
      lede ??
      'Pro saves your progress, notes, drafts, and plans to your account and syncs them on every device.',
  });
  return <SaveToAccountNotice access={access} what={what} className={className} />;
}
