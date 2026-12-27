import { LockIcon } from 'lucide-react';
import { resolveLanguageMeta } from '@/lib/editor/languageCatalog';
import { planDisplayName } from '@/platform';
import {
  usePremiumFeature,
  EXTRA_SOLUTIONS,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';

/**
 * Python solutions are free; the Go, Java and TypeScript ports need
 * `extra_solutions` (Pro since 20261220033129_pro_gate_six_features.sql). The ask
 * names whichever plan the catalog says holds the ports, never a hard-coded Pro.
 */
export function useProSolutionLanguageAccess() {
  const { allowed, resolved, minPlan, sessionExpired } = usePremiumFeature(EXTRA_SOLUTIONS);
  const { offer, promptLockedAccess } = useLockedAccessPrompt();
  const planName = planDisplayName(minPlan);

  const requestAccess = (label: string): boolean => {
    if (allowed) return true;
    if (!resolved) return false;
    const signIn = offer.ask === 'sign-in' && (minPlan === 'free' || sessionExpired);
    promptLockedAccess({
      reason: signIn ? 'sign-in' : 'plan',
      feature: `${label} solutions and animation`,
      source: 'pro-solution-languages',
      title: signIn
        ? `Sign in free for ${label} solutions`
        : `${label} solutions come with ${planName}`,
      lede: signIn
        ? `A free account opens the ${label} reference solutions and their animation replay.`
        : `${planName} opens the ${label} reference solutions and their animation replay.`,
    });
    return false;
  };

  return { allowed, resolved, requestAccess };
}

export function ProSolutionLanguageGate({
  languages,
  className,
}: {
  languages: readonly string[];
  className?: string;
}) {
  const { resolved, requestAccess } = useProSolutionLanguageAccess();
  const names = [...new Set(languages)].map((language) => resolveLanguageMeta(language).title);
  if (names.length === 0) return null;
  const label = names.join(' / ');

  return (
    <button
      tabIndex={!resolved ? -1 : 0}
      type="button"
      className={[
        'inline-flex shrink-0 items-center gap-1 rounded-md border border-edge bg-panel2 px-2 py-1 text-[length:var(--fs-xs)] font-semibold text-accent',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={`${label} solutions and animation — locked`}
      disabled={!resolved}
      onClick={() => requestAccess(label)}
    >
      <LockIcon className="h-3 w-3" aria-hidden />
      {resolved ? label : 'Checking plan…'}
    </button>
  );
}
