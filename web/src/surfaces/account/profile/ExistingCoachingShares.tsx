import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileLock2Icon, RefreshCwIcon, UserRoundIcon } from 'lucide-react';
import type { CoachingScope } from '@linearbits/shared';
import { Button } from '@linearbits/shared/ui/formControls';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useAuth } from '@/platform/session/authContext';
import { getCoachingShares, removeCoachingShare } from '@/platform/api/coachingApi';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { CardHeader } from '@/components/shared/profileUi';

export function ExistingCoachingShares({
  scopeLabelById,
}: {
  scopeLabelById: ReadonlyMap<CoachingScope, string>;
}) {
  const runtime = useAppRuntime();
  const { userId, identityEpoch } = useAuth();
  const [revokedIds, setRevokedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const sharesKey = ['account', 'coaching-shares', userId ?? null, identityEpoch] as const;
  const sharesQuery = useQuery(
    {
      queryKey: sharesKey,
      staleTime: 0,
      gcTime: 0,
      queryFn: async () => {
        const next = await getCoachingShares();
        if (next == null) throw new Error('coaching-shares-failed');
        return next;
      },
    },
    runtime.queryClient,
  );
  useEffect(() => {
    setRevokedIds([]);
    setError('');
  }, [userId, identityEpoch]);
  const readFailed = sharesQuery.isError;
  const shares = (sharesQuery.data ?? []).filter((share) => !revokedIds.includes(share.educatorId));

  if (readFailed) {
    return (
      <div
        role="alert"
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 rounded-[var(--pf-radius-ctl)] border border-bad/30 bg-bad/10 p-3.5 text-bad',
          chromeText.sm,
        )}
      >
        <span>
          Sharing settings could not be verified. Existing coach access may still be active. Retry
          to review or revoke it.
        </span>
        <Button variant="ghost" size="xs" onClick={() => void sharesQuery.refetch()}>
          <RefreshCwIcon className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  if (shares.length === 0) return null;

  const revoke = async (educatorId: string) => {
    setBusyId(educatorId);
    setError('');
    try {
      const result = await removeCoachingShare(educatorId);
      if (!result.ok) {
        setError(humanizeRequestError(result, 'Could not update sharing. Please try again.'));
        return;
      }
      setRevokedIds((current) => [...current, educatorId]);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pf-card">
      <CardHeader icon={UserRoundIcon} title="Coaches who can still see your learning" />
      {error ? (
        <p role="alert" className={cn('mt-1 text-bad', chromeText.xs)}>
          {error}
        </p>
      ) : null}
      <ul className="pf-card__body divide-y divide-edge">
        {shares.map((share) => (
          <li
            key={share.educatorId}
            className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
          >
            <span className="text-sm text-ink">
              {share.educatorName?.trim() || 'Former coach'}
              <span className={cn('ml-2 text-ink3', chromeText.xs)}>
                {share.scopes.map((scope) => scopeLabelById.get(scope) ?? scope).join(', ')}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={busyId !== null}
              onClick={() => void revoke(share.educatorId)}
            >
              <FileLock2Icon className="h-3.5 w-3.5" />
              Revoke all access
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
