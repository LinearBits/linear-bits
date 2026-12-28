import { useEffect, useMemo, useRef, useState } from 'react';
import { EyeIcon, LogOutIcon, MonitorSmartphoneIcon, XIcon } from 'lucide-react';
import {
  accountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { stampedTime } from '@admin/lib/format';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { fetchUserSessions, revokeUserSession, type UserSession } from './usersApi';

/**
 * The account's live sessions with a per-session revoke, beside the existing
 * "sign out everywhere" (force logout). Listing is a users view read; revoking
 * follows force logout's gate and rank rule.
 */
const EMPTY_SESSIONS: UserSession[] = [];

export function UserSessionsPanel({
  userId,
  identity,
  canRevoke,
  blockedReason,
  revision,
  onSignOutEverywhere,
  onRevoked,
}: {
  userId: string;
  identity: string;
  /** users:manage and the target does not outrank the operator. */
  canRevoke: boolean;
  /** Why revoking is unavailable, shown as the buttons' title. */
  blockedReason?: string | undefined;
  /** Bumped by the parent after force logout so the list re-reads. */
  revision: number;
  onSignOutEverywhere?: (() => void) | undefined;
  onRevoked?: ((session: UserSession) => void) | undefined;
}) {
  const accountIdentity = useAccountIdentity();
  const { toast } = useToast();
  const [pending, setPending] = useState<UserSession | null>(null);

  const sessionsQuery = useMemo(
    () =>
      accountQuery(
        ['admin', 'users', 'sessions', userId],
        async () => {
          const res = await fetchUserSessions(userId);
          if (!res.ok) {
            // A 403 carries the reason: no users grant, or the account outranks yours.
            throw new Error(
              res.status === 403 && !res.error ? 'Your role may not read sessions.' : res.error,
            );
          }
          return res.data;
        },
        { staleTime: 0 },
      ),
    [userId],
  );
  const query = useAccountQuery(sessionsQuery);
  const { refetch } = query;
  const prevRevisionRef = useRef(revision);
  useEffect(() => {
    if (prevRevisionRef.current !== revision) {
      prevRevisionRef.current = revision;
      void refetch();
    }
  }, [revision, refetch]);
  const sessions = query.data ?? EMPTY_SESSIONS;
  const loading = query.isFetching;
  const error = query.error ? query.error.message || 'Could not load sessions' : '';

  return (
    <section aria-labelledby={`sessions-${userId}`} className="space-y-2 border-t border-edge pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={`sessions-${userId}`} className={consoleChrome.metaLabel}>
          Sessions{!loading && !error ? ` · ${sessions.length}` : ''}
        </p>
        {onSignOutEverywhere ? (
          <button
            type="button"
            className={btnCls}
            disabled={!canRevoke}
            tabIndex={!canRevoke ? -1 : 0}
            {...(blockedReason ? { title: blockedReason } : {})}
            onClick={onSignOutEverywhere}
          >
            <LogOutIcon className="h-3.5 w-3.5" /> Force logout
          </button>
        ) : null}
      </div>
      {loading && sessions.length === 0 ? (
        <LoadingLine>Loading sessions…</LoadingLine>
      ) : error ? (
        <ErrorRetry layout="banner" message={error} onRetry={() => void refetch()} />
      ) : sessions.length === 0 ? (
        <p className={consoleChrome.empty}>No active sessions.</p>
      ) : (
        <ul className="space-y-1" aria-label="Active sessions">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex items-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-2 py-1.5 text-[11px]"
            >
              <MonitorSmartphoneIcon
                className="h-3.5 w-3.5 shrink-0 text-ink3"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1 font-semibold text-ink2">
                  <span className="font-mono">{session.id.slice(0, 8)}</span>
                  {session.current ? (
                    <span
                      className={cn(
                        consoleChrome.badge,
                        'border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] text-accent',
                      )}
                    >
                      this browser
                    </span>
                  ) : null}
                  {session.impersonated ? (
                    <span
                      className={cn(
                        consoleChrome.badge,
                        'border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] text-warn',
                      )}
                    >
                      <EyeIcon className="h-3 w-3" aria-hidden="true" /> view-as
                    </span>
                  ) : null}
                </p>
                <p className="truncate text-ink3">
                  Signed in {stampedTime(session.issued_at)} · expires{' '}
                  {stampedTime(session.expires_at)}
                </p>
              </div>
              {canRevoke || blockedReason ? (
                <button
                  type="button"
                  className={cn(btnCls, 'min-h-7 px-2')}
                  disabled={!canRevoke}
                  aria-label={`Revoke session ${session.id.slice(0, 8)}`}
                  tabIndex={!canRevoke ? -1 : 0}
                  {...(blockedReason ? { title: blockedReason } : {})}
                  onClick={() => setPending(session)}
                >
                  <XIcon className="h-3 w-3" /> Revoke
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] text-ink3">Sign-in IP and device are not recorded for sessions.</p>
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={`Revoke session ${pending?.id.slice(0, 8) ?? ''}?`}
        description={
          pending?.current
            ? 'This is the session you are using now: the console signs you out immediately.'
            : `Signs ${identity} out of this one session. Their other sessions keep working.`
        }
        confirmLabel="Revoke session"
        destructive
        onConfirm={async () => {
          const target = pending;
          if (!target) return;
          const res = await revokeUserSession(userId, target.id);
          if (!res.ok) throw new Error(res.error);
          setAccountQueryData(accountIdentity, sessionsQuery, (current) =>
            (current ?? []).filter((s) => s.id !== target.id),
          );
          setPending(null);
          toast('Session revoked', 'good');
          onRevoked?.(target);
        }}
      />
    </section>
  );
}
