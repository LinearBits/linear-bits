import { useState } from 'react';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import {
  addInvoicedCompany,
  updateInvoicedCompany,
  type InvoicedTerms,
  type StaffCompany,
} from './companiesApi';

interface TermsDraft {
  seats: string;
  unlimited: boolean;
  endsOn: string;
}

const MAX_SEATS = 100_000;

function formatLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function nextYear(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return formatLocalDate(date);
}

function isValidCalendarDate(raw: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/** The last moment of the chosen day, so "until 31 March" includes that day. */
function readTerms(draft: TermsDraft): InvoicedTerms | null {
  const seats = /^\d+$/.test(draft.seats.trim()) ? Number(draft.seats) : 0;
  if (!draft.unlimited && (seats < 1 || seats > MAX_SEATS)) return null;
  if (!isValidCalendarDate(draft.endsOn)) return null;
  const ends = new Date(`${draft.endsOn}T23:59:59Z`);
  if (Number.isNaN(ends.getTime())) return null;
  return {
    seats: draft.unlimited ? 0 : seats,
    unlimited: draft.unlimited,
    ends_at: ends.toISOString(),
  };
}

function TermsFields({
  draft,
  onChange,
}: {
  draft: TermsDraft;
  onChange: (patch: Partial<TermsDraft>) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
        <Field label="Seats">
          <input
            className={inputCls}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SEATS}
            step={1}
            value={draft.unlimited ? '' : draft.seats}
            disabled={draft.unlimited}
            placeholder={draft.unlimited ? 'No limit' : ''}
            onChange={(event) => onChange({ seats: event.target.value })}
          />
        </Field>
        <Field label="Last day">
          <input
            className={inputCls}
            type="date"
            value={draft.endsOn}
            onChange={(event) => onChange({ endsOn: event.target.value })}
          />
        </Field>
      </div>
      <label className="flex min-h-8 items-center gap-2 text-xs text-ink">
        <input
          type="checkbox"
          checked={draft.unlimited}
          onChange={(event) => onChange({ unlimited: event.target.checked })}
        />
        No limit on people
      </label>
    </>
  );
}

export function AddInvoicedCompany({ onAdded }: { onAdded: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const [terms, setTerms] = useState<TermsDraft>(() => ({
    seats: '',
    unlimited: false,
    endsOn: nextYear(),
  }));
  const [confirming, setConfirming] = useState(false);
  const read = readTerms(terms);
  const email = owner.trim();
  const ready = Boolean(name.trim() && /^\S+@\S+\.\S+$/.test(email) && read);
  useUnsavedChangesWarning(name.trim().length > 0 || email.length > 0);

  return (
    <form
      className="space-y-2.5"
      aria-label="Add a company billed by invoice"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) setConfirming(true);
      }}
    >
      <p className="text-[11px] text-ink3">
        For a company that pays you outside Stripe. It gets Pro until the last day you set here.
      </p>
      <Field label="Company name">
        <input
          className={inputCls}
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Owner email" hint="They get an invitation and run the company plan.">
        <input
          className={inputCls}
          type="email"
          autoComplete="off"
          value={owner}
          onChange={(event) => setOwner(event.target.value)}
        />
      </Field>
      <TermsFields
        draft={terms}
        onChange={(patch) => setTerms((current) => ({ ...current, ...patch }))}
      />
      <button tabIndex={!ready ? -1 : 0} type="submit" className={primaryBtnCls} disabled={!ready}>
        Add company
      </button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Add ${name.trim()}?`}
        description={`${read?.unlimited ? 'Any number of people' : `${read?.seats.toLocaleString()} people`} get Pro until ${terms.endsOn}. ${email} is emailed an invitation to run it. Stripe charges nothing.`}
        confirmLabel="Add company"
        onConfirm={async () => {
          if (!read) return;
          const res = await addInvoicedCompany({ name: name.trim(), owner_email: email, ...read });
          if (!res.ok) throw new Error(res.error || 'Could not add the company');
          toast(`${name.trim()} added. Invitation sent to ${email}.`, 'good');
          setName('');
          setOwner('');
          setTerms({ seats: '', unlimited: false, endsOn: nextYear() });
          setConfirming(false);
          onAdded();
        }}
      />
    </form>
  );
}

export function EditInvoicedCompany({
  company,
  onSaved,
}: {
  company: StaffCompany;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [initialTerms] = useState<TermsDraft>(() => ({
    seats: company.unlimited ? '' : String(company.seats),
    unlimited: company.unlimited,
    endsOn: company.current_period_end?.slice(0, 10) ?? nextYear(),
  }));
  const [terms, setTerms] = useState<TermsDraft>(initialTerms);
  const [confirming, setConfirming] = useState(false);
  const read = readTerms(terms);
  const dirty =
    terms.unlimited !== initialTerms.unlimited ||
    terms.seats !== initialTerms.seats ||
    terms.endsOn !== initialTerms.endsOn;
  useUnsavedChangesWarning(dirty);

  return (
    <form
      className="space-y-2.5 rounded-lg border border-edge p-3"
      aria-label={`Terms for ${company.name}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (read) setConfirming(true);
      }}
    >
      <TermsFields
        draft={terms}
        onChange={(patch) => setTerms((current) => ({ ...current, ...patch }))}
      />
      <button tabIndex={!read ? -1 : 0} type="submit" className={primaryBtnCls} disabled={!read}>
        Save terms
      </button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Change the terms for ${company.name}?`}
        description={`${read?.unlimited ? 'Any number of people' : `${read?.seats.toLocaleString()} people`} keep Pro until ${terms.endsOn}. A day in the past ends it for everyone now.`}
        confirmLabel="Save terms"
        onConfirm={async () => {
          if (!read) return;
          const res = await updateInvoicedCompany(company.id, read);
          if (!res.ok) throw new Error(res.error || 'Could not change the company');
          toast(`Terms saved for ${company.name}`, 'good');
          setConfirming(false);
          onSaved();
        }}
      />
    </form>
  );
}
