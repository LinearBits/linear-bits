import { useEffect, useRef, useState } from 'react';
import { Loader2Icon, SaveIcon, SparklesIcon, TrophyIcon } from 'lucide-react';
import { type Profile } from '@linearbits/shared/api/types';
import { patchAdminUser, type AdminUserDetail } from '@linearbits/shared/api/adminUsersApi';
import { resolveAdminRole, type AdminRole } from '@linearbits/shared/permissions';
import { consoleChrome } from '@admin/shell/console';
import {
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { profileInitials } from './UsersTable';

const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'Platform owner (everything)',
  admin: 'Admin (scoped by the access grid)',
  support: 'Support (users, feedback, community)',
  editor: 'Editor (content + pages)',
};

export function AccountIdentity({ user, isSelf }: { user: Profile; isSelf: boolean }) {
  const role = resolveAdminRole(user);
  return (
    <div className="flex items-start gap-3 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-xs font-extrabold uppercase text-accent">
        {profileInitials(user)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <h3 className="truncate text-sm font-bold text-ink" title={user.display_name}>
            {user.display_name}
          </h3>
          {isSelf ? (
            <span className="rounded border border-edge px-1 text-[9px] font-semibold uppercase tracking-wider text-ink3">
              you
            </span>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-ink3" title={user.email ?? undefined}>
          {user.email}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className={consoleChrome.badge}>{user.plan_id ?? 'free'}</span>
          {role ? (
            <span
              className={cn(
                consoleChrome.badge,
                'border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] text-warn',
              )}
            >
              {role}
            </span>
          ) : null}
          <span
            className={cn(
              consoleChrome.badge,
              user.account_status === 'suspended'
                ? 'border-[color:color-mix(in_srgb,var(--bad)_35%,transparent)] text-bad'
                : 'border-[color:color-mix(in_srgb,var(--good)_35%,transparent)] text-good',
            )}
          >
            {user.account_status === 'suspended' ? 'suspended' : 'active'}
          </span>
        </div>
      </div>
    </div>
  );
}

/** A count from the record; an older server that omits it reads as zero. */
function countText(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString() : '0';
}

export function ProfilePanel({
  detail,
  canEditAdminRole,
  canEditUsers,
  onChange,
}: {
  detail: AdminUserDetail;
  canEditAdminRole: boolean;
  canEditUsers: boolean;
  onChange: (p: Profile) => void;
}) {
  const { toast } = useToast();
  const roleValue = resolveAdminRole(detail);
  const [displayName, setDisplayName] = useState(detail.display_name);
  const [savingName, setSavingName] = useState(false);
  // `detail` is refetched in place after an account op — anonymizing rewrites the
  // name — so the field has to follow the record when it actually moves. Guarded
  // on the last synced value rather than run bare: a bare sync effect also fires
  // once on mount, and that redundant `setDisplayName` is queued behind the paint.
  // A keystroke landing in that window is enqueued first and then overwritten by
  // the effect, silently swallowing the edit and leaving the dirty guard clean.
  const syncedName = useRef(detail.display_name);
  useEffect(() => {
    if (syncedName.current === detail.display_name) return;
    syncedName.current = detail.display_name;
    setDisplayName(detail.display_name);
  }, [detail.display_name]);
  const nameDirty = displayName.trim() !== detail.display_name;
  // Registers with the console's dirty owners so hiding or maximizing the
  // Profile channel cannot drop a typed name without asking.
  useUnsavedChangesWarning(nameDirty);

  const commitDisplayName = async () => {
    const next = displayName.trim();
    if (next === detail.display_name) return;
    if (!next) {
      toast('Display name is required', 'bad');
      return;
    }
    setSavingName(true);
    try {
      const res = await patchAdminUser(detail.id, { display_name: next });
      // `res.data`, not a local merge: the server normalises the name and
      // returns the rest of the record along with it.
      if (res.ok) {
        onChange(res.data);
        toast('Display name saved', 'good');
      } else toast(res.error, 'bad');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update display name', 'bad');
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="space-y-3">
      <StatGrid className="md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="XP"
          value={countText(detail.xp)}
          icon={SparklesIcon}
          tone="accent"
          info={{
            summary: 'The account’s XP total. Adjust it on Security & activity (Accounts edit).',
          }}
        />
        <StatCard
          label="Level"
          value={countText(detail.level)}
          icon={TrophyIcon}
          tone="good"
          info={{ summary: 'The level the learner app derives from XP.' }}
        />
      </StatGrid>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2 text-[10px] text-ink3">
        <div className="col-span-full rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1.5">
          <p className="font-mono uppercase tracking-wider">Created</p>
          <p className="text-xs text-ink">{detail.created_at?.slice(0, 10) ?? '—'}</p>
        </div>
        <div className="col-span-full rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1.5">
          <p className="font-mono uppercase tracking-wider">Account status</p>
          <p
            className={cn(
              'text-xs font-semibold',
              detail.account_status === 'suspended' ? 'text-bad' : 'text-good',
            )}
          >
            {detail.account_status ?? 'active'}
          </p>
          {detail.suspension_reason ? (
            <p className="mt-1 text-[10px] text-ink3">{detail.suspension_reason}</p>
          ) : null}
        </div>
      </div>
      {/* Explicit save, not blur: a stray keystroke plus a click elsewhere used
          to write to production with no way to abandon the edit. */}
      <Field
        label="Display name"
        {...(!canEditUsers
          ? { hint: 'Requires Accounts edit access' }
          : nameDirty
            ? { hint: 'Unsaved — press Save name.' }
            : {})}
      >
        <input
          className={inputCls}
          value={displayName}
          disabled={savingName || !canEditUsers}
          onChange={(e) => setDisplayName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e)) {
              e.preventDefault();
              void commitDisplayName();
            }
          }}
        />
      </Field>
      <button
        type="button"
        className={primaryBtnCls}
        disabled={!nameDirty || savingName || !canEditUsers}
        tabIndex={!nameDirty || savingName || !canEditUsers ? -1 : 0}
        {...(canEditUsers ? {} : { title: 'Requires Accounts edit access' })}
        onClick={() => void commitDisplayName()}
      >
        {savingName ? (
          <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <SaveIcon className="h-3.5 w-3.5" />
        )}
        Save name
      </button>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
          Admin role
        </p>
        <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-2">
          <p className="text-xs font-semibold text-ink">
            {roleValue ? ADMIN_ROLE_LABELS[roleValue] : 'No admin access'}
          </p>
          {canEditAdminRole ? (
            <GuardedLink
              to="/admin/access"
              className="mt-0.5 inline-block text-xs font-medium text-accent hover:underline"
            >
              Manage roles and module grants in Admin Access
            </GuardedLink>
          ) : (
            <p className="mt-0.5 text-[10px] text-ink3">
              Only the platform owner can change roles.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
