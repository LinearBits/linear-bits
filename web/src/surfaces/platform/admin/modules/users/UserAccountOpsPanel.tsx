import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  BanIcon,
  CreditCardIcon,
  EyeIcon,
  KeyRoundIcon,
  RotateCcwIcon,
  ServerCogIcon,
  ShieldOffIcon,
  SparklesIcon,
} from 'lucide-react';
import { readableText } from '@linearbits/design/ui/confirmPhrase';
import { type AdminUserDetail } from '@linearbits/shared/api/adminUsersApi';
import { resolveAdminRole, type AdminRole } from '@linearbits/shared/permissions';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, dangerCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAuth } from '@admin/shell/adminAuth';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { publishAuthChanged } from '@/shell/auth/authBroadcast';
import {
  useAdminPermission,
  useAdminRole,
  useIsPlatformOwner,
} from '@admin/shell/useAdminPermission';
import { cn } from '@linearbits/shared/ui/cn';
import { createOperatorIntentKey } from '@admin/modules/billing/operatorIntentKey';
import {
  adjustUserXp,
  anonymizeUser,
  forceLogoutUser,
  impersonateUser,
  reactivateUser,
  sendUserPasswordReset,
  suspendUser,
} from './usersApi';
import { UserActivityFeed } from './UserActivityFeed';
import { UserSessionsPanel } from './UserSessionsPanel';

const UserErpWorkspacesCard = lazy(() =>
  import('./UserErpWorkspacesCard').then((m) => ({ default: m.UserErpWorkspacesCard })),
);

type UserAccountOpsProps = {
  user: AdminUserDetail;
  onUpdated?: () => void;
};

const MAX_XP_ADJUSTMENT = 2_147_483_647;

function adminRank(role: AdminRole | null): number {
  if (role === 'owner') return 3;
  if (role === 'admin') return 2;
  if (role === 'support' || role === 'editor') return 1;
  return 0;
}

export function UserAccountOpsPanel(props: UserAccountOpsProps) {
  return <AccountOpsForUser key={props.user.id} {...props} />;
}

function AccountOpsForUser({ user, onUpdated }: UserAccountOpsProps) {
  const runtime = useAppRuntime();
  const canEditUsers = useAdminPermission('users', 'edit');
  const actorRole = useAdminRole();
  const canAccountOps = useIsPlatformOwner();
  // Mirrors the server's CanManageUserCredentials: users:manage minus legacy support.
  const canManageCredentials = canEditUsers && actorRole !== 'support';
  // The deep link follows its destination's own gate: gating the handoff harder
  // than Revenue would hide the only path, and Revenue is owner-only.
  const canOpenBilling = useAdminPermission('billing', 'list');
  const canOpenErpPlatform = useAdminPermission('erp-platform', 'list') || canAccountOps;
  const { profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  // Force logout has no server-side self guard (unlike impersonate and
  // anonymize), so this is the only thing between an operator and their own
  // session.
  const isSelf = Boolean(profile) && profile?.id === user.id;
  const targetRole = resolveAdminRole(user);
  const higherRole = adminRank(targetRole) > adminRank(actorRole);
  const blockedReason = higherRole
    ? 'Target outranks your role'
    : user.is_anonymous
      ? 'Account is anonymized'
      : undefined;
  const identity = readableText(user.email) || readableText(user.display_name) || user.id;
  const [xp, setXp] = useState('100');
  const [xpBusy, setXpBusy] = useState(false);
  // One key per adjustment: a retry after a lost response reuses it, so the
  // delta lands once. Bound to account and signed amount.
  const xpIntentKey = useRef(createOperatorIntentKey());
  // Deducting is the only XP action that takes progress away from a learner, so
  // it is confirmed like every other value-removing action in the console.
  const [pendingDeduction, setPendingDeduction] = useState<number | null>(null);
  const [anonOpen, setAnonOpen] = useState(false);
  const [forceOpen, setForceOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  // Every operation below writes an audit row about this account; bumping this
  // re-reads the trail so "Recent activity" shows the change just made.
  const [activityRevision, setActivityRevision] = useState(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** After a successful operation: re-read the audit trail and the account. */
  const changed = () => {
    setActivityRevision((revision) => revision + 1);
    onUpdated?.();
  };

  const parsedXp = () => {
    const n = Number(xp);
    if (!/^\d+$/.test(xp) || n <= 0 || n > MAX_XP_ADJUSTMENT) {
      toast(
        `Enter a positive whole XP amount up to ${MAX_XP_ADJUSTMENT.toLocaleString('en-US')}`,
        'bad',
      );
      return null;
    }
    return n;
  };

  const suspended = user.account_status === 'suspended';
  const resetBlockedReason = higherRole
    ? 'Target outranks your role'
    : user.is_anonymous
      ? 'Account is anonymized'
      : suspended
        ? 'Reactivate the account before sending a reset'
        : !user.email
          ? 'Account has no email address'
          : undefined;

  const applyXp = async (delta: number) => {
    const targetUserId = user.id;
    setXpBusy(true);
    try {
      const res = await adjustUserXp(
        targetUserId,
        delta,
        xpIntentKey.current.for(`${targetUserId}:${delta}`),
      );
      if (!res.ok) throw new Error(res.error);
      xpIntentKey.current.settle();
      if (!mountedRef.current) return;
      toast(`XP updated → ${res.data.xp}`, 'good');
      changed();
    } finally {
      if (mountedRef.current) setXpBusy(false);
    }
  };

  return (
    <div className="space-y-3" aria-busy={xpBusy}>
      {isSelf ? (
        <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-xs text-ink2">
          This is your own account.
        </p>
      ) : null}
      {suspended ? (
        <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_8%,transparent)] px-2.5 py-1.5 text-xs text-ink2">
          <p className="font-semibold text-bad">Account suspended</p>
          <p className="mt-0.5">
            {user.suspension_reason || 'No reason was returned.'}
            {user.suspended_at ? ` · ${stampedTime(user.suspended_at)}` : ''}
          </p>
        </div>
      ) : null}
      {canOpenBilling ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2">
          <p className="min-w-0 flex-1 text-xs text-ink2">
            Plans, credits, and Stripe operations live in Revenue.
          </p>
          <GuardedLink className={btnCls} to={`/admin/billing?open=${encodeURIComponent(user.id)}`}>
            <CreditCardIcon className="h-3.5 w-3.5" /> Open billing
          </GuardedLink>
        </div>
      ) : null}
      {canOpenErpPlatform && user.email ? (
        <div className="space-y-2 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 flex-1 text-xs text-ink2">
              Tenant memberships, company roles, and ERP MFA live in ERP Platform Ops.
            </p>
            <GuardedLink
              className={btnCls}
              to={`/admin/erp?tab=users&q=${encodeURIComponent(user.email)}`}
            >
              <ServerCogIcon className="h-3.5 w-3.5" /> Open in ERP Ops
            </GuardedLink>
          </div>
          <Suspense fallback={null}>
            <UserErpWorkspacesCard profileId={user.id} email={user.email} />
          </Suspense>
        </div>
      ) : null}

      {canEditUsers ? (
        <div className="space-y-2 border-t border-edge pt-3">
          <p className={consoleChrome.metaLabel}>Account security</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              className={cn(inputCls, 'w-20')}
              type="number"
              min={1}
              max={MAX_XP_ADJUSTMENT}
              value={xp}
              onChange={(e) => setXp(e.target.value)}
              aria-label="XP amount"
            />
            <button
              type="button"
              className={btnCls}
              disabled={xpBusy || higherRole}
              tabIndex={xpBusy || higherRole ? -1 : 0}
              {...(higherRole ? { title: 'Target outranks your role' } : {})}
              onClick={() => {
                const n = parsedXp();
                if (n !== null) {
                  void applyXp(n).catch((err: unknown) => {
                    if (mountedRef.current) {
                      toast(err instanceof Error ? err.message : 'Could not update XP', 'bad');
                    }
                  });
                }
              }}
            >
              <SparklesIcon className="h-3.5 w-3.5" /> +XP
            </button>
            <button
              type="button"
              className={btnCls}
              disabled={xpBusy || higherRole}
              tabIndex={xpBusy || higherRole ? -1 : 0}
              {...(higherRole ? { title: 'Target outranks your role' } : {})}
              onClick={() => {
                const n = parsedXp();
                if (n !== null) setPendingDeduction(n);
              }}
            >
              −XP
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManageCredentials ? (
              <button
                type="button"
                className={btnCls}
                disabled={Boolean(resetBlockedReason)}
                tabIndex={0}
                {...(resetBlockedReason ? { title: resetBlockedReason } : {})}
                onClick={() => setResetOpen(true)}
              >
                <KeyRoundIcon className="h-3.5 w-3.5" /> Send password reset
              </button>
            ) : null}
            {canAccountOps && !isSelf && !targetRole && !suspended ? (
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => setImpOpen(true)}
              >
                <EyeIcon className="h-3.5 w-3.5" /> View as user
              </button>
            ) : null}
          </div>
          <div className="space-y-2">
            <Field label="Account status reason" required>
              <textarea
                className={cn(inputCls, 'min-h-14 resize-y')}
                maxLength={500}
                value={statusReason}
                onChange={(event) => setStatusReason(event.target.value)}
                placeholder={
                  suspended ? 'Why is access being restored?' : 'Why is access being suspended?'
                }
              />
            </Field>
            <button
              type="button"
              className={
                suspended
                  ? cn(btnCls, 'w-full justify-center')
                  : cn(dangerCls, 'w-full justify-center')
              }
              disabled={isSelf || higherRole || user.is_anonymous || !statusReason.trim()}
              tabIndex={0}
              {...(blockedReason ? { title: blockedReason } : {})}
              onClick={() => setStatusOpen(true)}
            >
              {suspended ? (
                <RotateCcwIcon className="h-3.5 w-3.5" />
              ) : (
                <BanIcon className="h-3.5 w-3.5" />
              )}
              {suspended ? 'Reactivate account' : 'Suspend account'}
            </button>
            <p className="text-[10px] text-ink3">
              Suspension blocks every login and active session. An active Stripe subscription is
              cancelled so billing stops.
            </p>
            {canAccountOps ? (
              <button
                type="button"
                className={cn(dangerCls, 'w-full justify-center')}
                disabled={isSelf || user.is_anonymous}
                tabIndex={isSelf || user.is_anonymous ? -1 : 0}
                {...(user.is_anonymous ? { title: 'Account is anonymized' } : {})}
                onClick={() => setAnonOpen(true)}
              >
                <ShieldOffIcon className="h-3.5 w-3.5" /> Anonymize (GDPR)
              </button>
            ) : null}
            {isSelf ? (
              <p className="text-[10px] text-ink3">
                Another administrator must change your account status.
              </p>
            ) : null}
            {higherRole ? (
              <p className="text-[10px] text-ink3">
                Target outranks your role: XP, force logout and status changes are unavailable.
              </p>
            ) : null}
            {user.is_anonymous ? (
              <p className="text-[10px] text-ink3">
                Account is anonymized: it cannot be suspended or anonymized again.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {!canAccountOps ? (
        <p className="border-t border-edge pt-3 text-xs text-ink3">
          {canEditUsers
            ? 'View-as and GDPR anonymization are restricted to platform owners.'
            : 'Your role cannot run account security operations.'}
        </p>
      ) : null}

      <UserSessionsPanel
        userId={user.id}
        identity={identity}
        canRevoke={canEditUsers && !higherRole}
        blockedReason={canEditUsers && higherRole ? 'Target outranks your role' : undefined}
        revision={activityRevision}
        onSignOutEverywhere={canEditUsers ? () => setForceOpen(true) : undefined}
        onRevoked={(session) => {
          setActivityRevision((revision) => revision + 1);
          if (session.current) void refreshProfile();
        }}
      />

      <UserActivityFeed userId={user.id} revision={activityRevision} canWriteNotes={canEditUsers} />

      <ConfirmDialog
        open={resetOpen && canManageCredentials && !resetBlockedReason}
        onClose={() => setResetOpen(false)}
        title={`Send a password reset to ${identity}?`}
        description={`Emails ${user.email ?? identity} a one-hour link to choose a new password. Their current password keeps working until the link is used; using it signs out every session.`}
        confirmLabel="Send reset link"
        onConfirm={async () => {
          const res = await sendUserPasswordReset(user.id);
          if (!res.ok) throw new Error(res.error);
          if (!mountedRef.current) return;
          toast('Password reset link sent', 'good');
          setResetOpen(false);
          setActivityRevision((revision) => revision + 1);
        }}
      />

      <ConfirmDialog
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title={`${suspended ? 'Reactivate' : 'Suspend'} ${identity}?`}
        description={
          suspended
            ? `Restores login access for ${identity}, but old sessions stay revoked. Reason: ${statusReason.trim()}`
            : `Immediately blocks every login and session for ${identity}. An active Stripe subscription is cancelled so billing stops. Reason: ${statusReason.trim()}`
        }
        confirmLabel={suspended ? 'Reactivate account' : 'Suspend account'}
        destructive={!suspended}
        onConfirm={async () => {
          const targetUserId = user.id;
          const reason = statusReason.trim();
          if (!reason) throw new Error('Reason is required');
          const res = suspended
            ? await reactivateUser(targetUserId, reason)
            : await suspendUser(targetUserId, reason);
          if (!res.ok) throw new Error(res.error);
          if (!mountedRef.current) return;
          toast(
            suspended
              ? 'Account reactivated'
              : res.data.subscription_ended
                ? 'Account suspended — the active subscription was ended'
                : 'Account suspended — no active subscription to end',
            'good',
          );
          setStatusReason('');
          setStatusOpen(false);
          changed();
        }}
      />

      <ConfirmDialog
        open={forceOpen}
        onClose={() => setForceOpen(false)}
        title={isSelf ? 'Force logout your own account?' : `Force logout ${identity}?`}
        description={
          isSelf
            ? 'This ends YOUR OWN session — the console signs you out immediately and you have to sign in again to finish what you were doing.'
            : `Immediately revokes every active session for ${identity} and disconnects every app they connected to Jobs (MCP and other OAuth clients). They must sign in again on their next request and reconnect those apps. This is safe and reversible — they can log back in normally.`
        }
        confirmLabel={isSelf ? 'Sign myself out' : 'Force logout'}
        destructive={isSelf}
        onConfirm={async () => {
          const targetUserId = user.id;
          const res = await forceLogoutUser(targetUserId);
          // The failure is read before the staleness guard: a request that
          // already ran must not resolve the dialog as if it had succeeded.
          if (!res.ok) throw new Error(res.error);
          if (isSelf) await refreshProfile();
          if (!mountedRef.current) return;
          toast('All sessions revoked', 'good');
          setForceOpen(false);
          setActivityRevision((revision) => revision + 1);
        }}
      />

      <ConfirmDialog
        open={impOpen && !isSelf && !targetRole && !suspended}
        onClose={() => setImpOpen(false)}
        title={`View the app as ${identity}?`}
        description={`Swaps your whole session to view the product as ${identity}, read-only — no writes are allowed. Admin tools lock until you press “Stop viewing as user” on the screen that follows.`}
        confirmLabel="Start view-as"
        onConfirm={async () => {
          const targetUserId = user.id;
          const res = await impersonateUser(targetUserId);
          if (!res.ok) throw new Error(res.error);
          // The session cookie now points at the impersonated user; re-read it
          // so the gate swaps to the screen that owns the exit action instead
          // of leaving a stale admin console that 403s on every request.
          publishAuthChanged(runtime);
          await refreshProfile();
          if (!mountedRef.current) return;
          toast('Now viewing as this user', 'good');
          setImpOpen(false);
        }}
      />

      <ConfirmDialog
        open={pendingDeduction !== null}
        onClose={() => setPendingDeduction(null)}
        title={`Remove ${pendingDeduction ?? 0} XP from ${identity}?`}
        description={`XP feeds level, streaks, and the learner dashboard. ${identity} drops from ${user.xp} to ${Math.max(0, user.xp - (pendingDeduction ?? 0))} XP.`}
        confirmLabel="Remove XP"
        destructive
        onConfirm={async () => {
          const amount = pendingDeduction;
          if (amount === null) return;
          await applyXp(-amount);
        }}
      />

      <ConfirmDialog
        open={anonOpen}
        onClose={() => setAnonOpen(false)}
        title={`Anonymize ${identity}?`}
        description={`This cannot be undone. Scrubs the email, name, password, API key, and applicant PII of ${identity} (GDPR erasure). Aggregate data is kept.`}
        confirmLabel="Anonymize"
        confirmText={identity}
        destructive
        onConfirm={async () => {
          const targetUserId = user.id;
          const res = await anonymizeUser(targetUserId);
          if (!res.ok) throw new Error(res.error);
          if (!mountedRef.current) return;
          toast(
            res.data.subscription_ended
              ? 'Account anonymized — the active subscription was ended'
              : 'Account anonymized — no active subscription to end',
            'good',
          );
          setAnonOpen(false);
          changed();
        }}
      />
    </div>
  );
}
