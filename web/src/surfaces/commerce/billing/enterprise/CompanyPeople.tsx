import { useState } from 'react';
import {
  Admonition,
  Button,
  ConfirmationModal,
  Field,
  INPUT_CLS,
  TextInput,
} from '@linearbits/design';
import {
  removeCompanyMember,
  resendCompanyInvitation,
  revokeCompanyInvitation,
  updateCompanyMember,
  type CompanyInvitation,
  type CompanyMember,
  type CompanyPage,
} from '@/platform/api/enterpriseApi';
import { cn } from '@/lib/utils/cn';
import { companyStanding, longDate } from './companyPlan';
import { useCompanyAction } from './useCompanyAction';

const PAGE = 50;
const ROW = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3';

function personName(member: CompanyMember): string {
  return member.name.trim() || member.email;
}

type Pending = { kind: 'remove' | 'owner'; member: CompanyMember };

export function CompanyPeople({ page, myId }: { page: CompanyPage; myId: string }) {
  const { run, busy, error, clearError } = useCompanyAction();
  const [filter, setFilter] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [pending, setPending] = useState<Pending | null>(null);
  const query = filter.trim().toLowerCase();
  const matches = page.members.filter(
    (member) =>
      !query ||
      member.email.toLowerCase().includes(query) ||
      member.name.toLowerCase().includes(query),
  );
  const visible = matches.slice(0, shown);
  // The owner can go once nothing is left to run; an admin, if any, takes over.
  const ownerMayLeave = page.company !== null && companyStanding(page.company) === 'ended';

  const update = (
    member: CompanyMember,
    patch: Parameters<typeof updateCompanyMember>[1],
    success: string,
  ) =>
    run(member.profile_id, () => updateCompanyMember(member.profile_id, patch), {
      failure: 'Could not change this person',
      success,
      ownAccess: member.profile_id === myId,
    });

  return (
    <div className="grid gap-3">
      {page.members.length > 10 ? (
        <Field label="Find someone">
          <TextInput
            type="search"
            value={filter}
            className="max-w-sm pointer-coarse:min-h-11"
            onChange={(event) => {
              setFilter(event.target.value);
              setShown(PAGE);
            }}
          />
        </Field>
      ) : null}
      {error && !pending ? <Admonition type="destructive" title={error} /> : null}
      <ul className="divide-y divide-border-muted overflow-hidden rounded-lg border border-border-default bg-surface-100">
        {visible.map((member) => {
          const name = personName(member);
          const mine = member.profile_id === myId;
          const saving = busy === member.profile_id;
          return (
            <li key={member.profile_id} className={ROW}>
              <div className="min-w-0 flex-1 basis-52">
                <p className="truncate text-sm font-medium text-ink">
                  {name}
                  {mine ? <span className="font-normal text-ink3"> (you)</span> : null}
                </p>
                <p className="truncate text-xs text-ink3">
                  {member.name.trim() ? `${member.email} · ` : ''}
                  {member.has_seat ? 'Has Pro' : 'No seat'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {member.role === 'owner' ? (
                  <span className="px-2 text-sm text-ink2">Owner</span>
                ) : (
                  <select
                    aria-label={`Role for ${name}`}
                    className={cn(INPUT_CLS, 'w-auto pointer-coarse:min-h-11')}
                    value={member.role}
                    disabled={saving}
                    onChange={(event) => {
                      const role = event.target.value;
                      if (role === 'owner') {
                        clearError();
                        setPending({ kind: 'owner', member });
                      } else if (role === 'admin' || role === 'member') {
                        void update(
                          member,
                          { role },
                          `${name} is now ${role === 'admin' ? 'an admin' : 'a member'}`,
                        );
                      }
                    }}
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                    {page.role === 'owner' ? <option value="owner">Owner</option> : null}
                  </select>
                )}
                <Button
                  variant="default"
                  size="sm"
                  loading={saving}
                  className="pointer-coarse:min-h-11"
                  aria-label={member.has_seat ? `Take back ${name}’s seat` : `Give ${name} a seat`}
                  onClick={() =>
                    void update(
                      member,
                      { has_seat: !member.has_seat },
                      member.has_seat ? `${name} no longer has a seat` : `${name} has a seat`,
                    )
                  }
                >
                  {member.has_seat ? 'Take back seat' : 'Give seat'}
                </Button>
                {member.role === 'owner' && !(mine && ownerMayLeave) ? null : (
                  <Button
                    variant="quiet"
                    size="sm"
                    disabled={saving}
                    className="pointer-coarse:min-h-11"
                    aria-label={mine ? 'Leave the company' : `Remove ${name}`}
                    onClick={() => {
                      clearError();
                      setPending({ kind: 'remove', member });
                    }}
                  >
                    {mine ? 'Leave' : 'Remove'}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
        {visible.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-ink3">Nobody matches “{filter}”.</li>
        ) : null}
      </ul>
      {matches.length > shown ? (
        <Button
          variant="default"
          size="sm"
          className="justify-self-center pointer-coarse:min-h-11"
          onClick={() => setShown((count) => count + PAGE)}
        >
          Show more ({(matches.length - shown).toLocaleString()} left)
        </Button>
      ) : null}

      <ConfirmationModal
        open={pending !== null}
        variant={pending?.kind === 'owner' ? 'warning' : 'destructive'}
        title={
          pending?.kind === 'owner'
            ? `Make ${personName(pending.member)} the owner?`
            : pending?.member.profile_id === myId
              ? `Leave ${page.company_name}?`
              : `Remove ${pending ? personName(pending.member) : ''}?`
        }
        description={
          pending?.kind === 'owner'
            ? 'There is one owner. You become an admin, and only they can hand the company on or delete it.'
            : pending?.member.profile_id === myId
              ? pending.member.role === 'owner'
                ? 'The plan has ended. The longest-standing admin, if there is one, becomes the owner. Your account and everything you learned stay yours.'
                : 'You lose Pro from this company. Your account and everything you learned stay yours.'
              : 'They lose Pro from this company. Their account and everything they learned stay theirs.'
        }
        confirmLabel={
          pending?.kind === 'owner'
            ? 'Make owner'
            : pending?.member.profile_id === myId
              ? 'Leave company'
              : 'Remove'
        }
        loading={busy !== null && pending !== null}
        {...(error && pending ? { alert: { type: 'destructive' as const, title: error } } : {})}
        onCancel={() => {
          clearError();
          setPending(null);
        }}
        onConfirm={async () => {
          if (!pending) return;
          const { kind, member } = pending;
          const name = personName(member);
          const done =
            kind === 'owner'
              ? await update(member, { role: 'owner' }, `${name} is now the owner`)
              : await run(member.profile_id, () => removeCompanyMember(member.profile_id), {
                  failure: 'Could not remove this person',
                  success:
                    member.profile_id === myId
                      ? `You left ${page.company_name}`
                      : `Removed ${name}`,
                  ownAccess: member.profile_id === myId,
                });
          if (done) setPending(null);
        }}
      />
    </div>
  );
}

export function CompanyInvitations({ invitations }: { invitations: readonly CompanyInvitation[] }) {
  const { run, busy, error } = useCompanyAction();
  if (invitations.length === 0) return null;
  return (
    <section aria-labelledby="company-invitations-title" className="grid gap-3">
      <h3 id="company-invitations-title" className="text-sm font-medium text-ink">
        Waiting to join ({invitations.length.toLocaleString()})
      </h3>
      {error ? <Admonition type="destructive" title={error} /> : null}
      <ul className="max-h-96 divide-y divide-border-muted overflow-y-auto rounded-lg border border-border-default bg-surface-100">
        {invitations.map((invitation) => (
          <li key={invitation.id} className={ROW}>
            <div className="min-w-0 flex-1 basis-52">
              <p className="truncate text-sm text-ink">{invitation.email}</p>
              <p className="text-xs text-ink3">
                {invitation.role === 'admin' ? 'Admin · ' : ''}
                {invitation.expired
                  ? 'Invitation expired'
                  : `Invitation works until ${longDate(invitation.expires_at)}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="default"
                size="sm"
                loading={busy === `resend:${invitation.id}`}
                className="pointer-coarse:min-h-11"
                aria-label={`Send the invitation to ${invitation.email} again`}
                onClick={() =>
                  void run(
                    `resend:${invitation.id}`,
                    () => resendCompanyInvitation(invitation.id),
                    {
                      failure: 'Could not send the invitation',
                      success: `Sent again to ${invitation.email}`,
                    },
                  )
                }
              >
                Send again
              </Button>
              <Button
                variant="quiet"
                size="sm"
                loading={busy === `revoke:${invitation.id}`}
                className="pointer-coarse:min-h-11"
                aria-label={`Cancel the invitation to ${invitation.email}`}
                onClick={() =>
                  void run(
                    `revoke:${invitation.id}`,
                    () => revokeCompanyInvitation(invitation.id),
                    {
                      failure: 'Could not cancel the invitation',
                      success: `Canceled the invitation to ${invitation.email}`,
                    },
                  )
                }
              >
                Cancel
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
