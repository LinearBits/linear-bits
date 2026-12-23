import { useState } from 'react';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { inviteCompanyOwner, type StaffCompany } from './companiesApi';

/** For a company nobody runs: the owner's invitation ran out or went to a wrong address. */
export function CompanyOwnerForm({
  company,
  onSaved,
}: {
  company: StaffCompany;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [owner, setOwner] = useState('');
  const [confirming, setConfirming] = useState(false);
  const email = owner.trim();
  const ready = /^\S+@\S+\.\S+$/.test(email);

  return (
    <form
      className="space-y-2.5 rounded-lg border border-edge p-3"
      aria-label={`Owner for ${company.name}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) setConfirming(true);
      }}
    >
      <p className="text-[11px] text-ink3">
        Nobody runs this company yet. Someone already in it becomes the owner at once; anyone else
        gets an invitation, which replaces the one sent before.
      </p>
      <Field label="Owner email">
        <input
          className={inputCls}
          type="email"
          autoComplete="off"
          value={owner}
          onChange={(event) => setOwner(event.target.value)}
        />
      </Field>
      <button tabIndex={!ready ? -1 : 0} type="submit" className={primaryBtnCls} disabled={!ready}>
        Make owner
      </button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Make ${email} the owner of ${company.name}?`}
        description="They can then manage seats, people and payment for the company."
        confirmLabel="Make owner"
        onConfirm={async () => {
          const res = await inviteCompanyOwner(company.id, email);
          if (!res.ok) throw new Error(res.error || 'Could not invite the owner');
          toast(
            res.data.invited ? `Invitation sent to ${email}` : `${email} now owns ${company.name}`,
            'good',
          );
          setOwner('');
          setConfirming(false);
          onSaved();
        }}
      />
    </form>
  );
}
