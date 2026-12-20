import { useState, type FormEvent } from 'react';
import { Admonition, Button, Field, TextInput } from '@linearbits/design';
import { updateCompany, type CompanyPage } from '@/platform/api/enterpriseApi';
import { useCompanyAction } from './useCompanyAction';

const PANEL = 'rounded-lg border border-border-default bg-surface-100 p-4 sm:p-5';

export function CompanyDomainCard({ page }: { page: CompanyPage }) {
  const { run, busy, error } = useCompanyAction();
  const company = page.company;
  if (!company) return null;
  const current = company.auto_join_domain;
  const offered = page.joinable_domain;

  const save = (domain: string) =>
    run('domain', () => updateCompany({ auto_join_domain: domain }), {
      failure: 'Could not save this',
      success: domain
        ? `Anyone with an @${domain} address now joins by signing in`
        : 'People now join by invitation only',
    });

  return (
    <section aria-labelledby="company-domain-title" className={PANEL}>
      <h2 id="company-domain-title" className="text-base font-medium text-ink">
        Join by work email
      </h2>
      <p className="mt-1 text-pretty text-sm text-ink3">
        {current
          ? `Anyone who signs in with a verified @${current} address takes a seat and gets Pro, while seats are free.`
          : offered
            ? `Let anyone who signs in with a verified @${offered} address take a seat, without an invitation.`
            : 'Sign in with a verified work email to let everyone on that email domain join without an invitation.'}
      </p>
      {error ? <Admonition className="mt-3" type="destructive" title={error} /> : null}
      {current || offered ? (
        <Button
          variant={current ? 'default' : 'primary'}
          size="sm"
          loading={busy === 'domain'}
          disabled={!current && !company.active}
          className="mt-3 pointer-coarse:min-h-11"
          onClick={() => void save(current ? '' : offered)}
        >
          {current ? 'Turn off' : `Let @${offered} join`}
        </Button>
      ) : null}
    </section>
  );
}

export function CompanyNameCard({ name }: { name: string }) {
  const { run, busy, error, clearError } = useCompanyAction();
  const [draft, setDraft] = useState(name);
  const next = draft.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!next || next === name) return;
    await run('name', () => updateCompany({ name: next }), {
      failure: 'Could not save the name',
      success: 'Name saved',
    });
  };

  return (
    <form className={PANEL} onSubmit={(event) => void submit(event)} noValidate>
      <Field
        label="Company name"
        error={error ?? undefined}
        hint="People you invite see this name."
      >
        <TextInput
          value={draft}
          maxLength={120}
          autoComplete="organization"
          className="pointer-coarse:min-h-11"
          onChange={(event) => {
            setDraft(event.target.value);
            clearError();
          }}
        />
      </Field>
      <Button
        type="submit"
        variant="default"
        size="sm"
        loading={busy === 'name'}
        disabled={!next || next === name}
        className="mt-3 pointer-coarse:min-h-11"
      >
        Save name
      </Button>
    </form>
  );
}
