import { useState, type FormEvent } from 'react';
import { Admonition, Button, Field, TextArea } from '@linearbits/design';
import { PillChoiceGroup, SyntaxClauseChip } from '@linearbits/design/ui/DialogStudio';
import {
  inviteToCompany,
  type Company,
  type CompanyInviteRole,
} from '@/platform/api/enterpriseApi';
import { freeSeats } from './companyPlan';
import { INVITE_BATCH, parseInviteEmails } from './parseInviteEmails';
import { useCompanyAction } from './useCompanyAction';

function inviteProblem(text: string): string | null {
  const { emails, invalid } = parseInviteEmails(text);
  if (invalid.length > 0) return `Check this address: ${invalid[0]}`;
  if (emails.length === 0) return 'Enter at least one email address.';
  if (emails.length > INVITE_BATCH) {
    return `Invite up to ${INVITE_BATCH} people at a time. You entered ${emails.length}.`;
  }
  return null;
}

export function CompanyInviteForm({ company }: { company: Company }) {
  const { run, busy, error, clearError } = useCompanyAction();
  const [text, setText] = useState('');
  const [role, setRole] = useState<CompanyInviteRole>('member');
  const [problem, setProblem] = useState<string | null>(null);
  const free = freeSeats(company);
  let hint = 'One per line, or separated by commas.';
  if (free === 0) hint = 'Every seat is taken. Add seats before you invite more people.';
  else if (free !== Infinity)
    hint += ` ${free.toLocaleString()} ${free === 1 ? 'seat is' : 'seats are'} free.`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const issue = inviteProblem(text);
    setProblem(issue);
    if (issue) return;
    const { emails } = parseInviteEmails(text);
    const sent = await run('invite', () => inviteToCompany(emails, role), {
      failure: 'Could not send the invitations',
      success: (data) => {
        const count = data?.invited.length ?? 0;
        const known = emails.length - count;
        if (count === 0) return 'Everyone on that list is already in your company';
        const invited = `Invited ${count.toLocaleString()} ${count === 1 ? 'person' : 'people'}`;
        return known > 0 ? `${invited}. ${known.toLocaleString()} already belong.` : invited;
      },
    });
    if (sent) setText('');
  };

  return (
    <form className="grid gap-3" onSubmit={(event) => void submit(event)} noValidate>
      <Field
        label="Email addresses"
        afterLabel={<SyntaxClauseChip>{`max ${INVITE_BATCH}`}</SyntaxClauseChip>}
        error={problem ?? undefined}
        hint={hint}
      >
        <TextArea
          value={text}
          rows={3}
          spellCheck={false}
          autoCapitalize="none"
          placeholder="sam@company.com"
          onChange={(event) => {
            setText(event.target.value);
            setProblem(null);
            clearError();
          }}
        />
      </Field>
      {error ? <Admonition type="destructive" title={error} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <span id="company-invite-role-label" className="text-[12px] font-medium text-ink2">
            Role
          </span>
          <PillChoiceGroup<CompanyInviteRole>
            aria-labelledby="company-invite-role-label"
            value={role}
            onChange={setRole}
            showIndicator={false}
            options={[
              { value: 'member', label: 'Member' },
              { value: 'admin', label: 'Admin' },
            ]}
          />
        </div>
        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={busy === 'invite'}
          className="pointer-coarse:min-h-11"
        >
          Send invitations
        </Button>
      </div>
    </form>
  );
}
