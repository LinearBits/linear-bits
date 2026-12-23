import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2Icon, Loader2Icon, SendIcon } from 'lucide-react';
import { submitCompanyContact } from '@linearbits/shared/api/companyApi';
import { contactErrors, readContactForm, type ContactField } from '../lib/contact';

type Status = 'idle' | 'sending' | 'sent' | 'error';

const FIELD =
  'w-full rounded-md border border-border-default bg-surface-75 px-3 py-2 text-sm text-foreground placeholder:text-foreground-lighter outline-none transition-colors focus:border-border-brand focus:ring-2 focus:ring-brand/20';

export function Contact() {
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const successRef = useRef<HTMLHeadingElement>(null);
  const aliveRef = useRef(true);
  const sendingRef = useRef(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (status === 'sent') successRef.current?.focus();
  }, [status]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sendingRef.current) return;
    const form = e.currentTarget;
    const { name, email, message } = readContactForm(form);
    const errors = contactErrors({ name, email, message });
    const bad = Object.keys(errors) as ContactField[];
    if (bad.length > 0) {
      setInvalid(new Set(bad));
      setStatus('error');
      setError(bad.map((field) => errors[field]).join(' '));
      (form.querySelector(`[name="${bad[0]}"]`) as HTMLElement | null)?.focus();
      return;
    }

    sendingRef.current = true;
    setInvalid(new Set());
    setStatus('sending');
    setError('');
    try {
      const res = await submitCompanyContact({ name, email, message });
      if (!aliveRef.current) return;
      if (res.ok) {
        setStatus('sent');
        form.reset();
      } else {
        setStatus('error');
        setError(res.error || 'Something went wrong — please try again.');
      }
    } catch {
      if (!aliveRef.current) return;
      setStatus('error');
      setError('Could not reach our servers — please try again.');
    } finally {
      sendingRef.current = false;
    }
  }

  const describedBy = status === 'error' ? 'contact-error' : undefined;

  if (status === 'sent') {
    return (
      <div role="status" className="flex flex-col items-start gap-2 py-2">
        <div className="flex items-center gap-2 text-accent">
          <CheckCircle2Icon className="size-5 shrink-0" aria-hidden="true" />
          <h3
            ref={successRef}
            tabIndex={-1}
            className="text-sm font-semibold text-foreground outline-none"
          >
            Thanks for your message.
          </h3>
        </div>
        <p className="text-xs text-foreground-light">
          We’ll reply to the email address you provided.
        </p>
        <button
          tabIndex={0}
          type="button"
          className="lb-btn lb-btn--ghost lb-btn--sm mt-1"
          onClick={() => setStatus('idle')}
        >
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground-light">Name</span>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            className={FIELD}
            placeholder="Ada Lovelace"
            aria-invalid={invalid.has('name') || undefined}
            aria-describedby={describedBy}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground-light">Email</span>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            className={FIELD}
            placeholder="ada@example.com"
            aria-invalid={invalid.has('email') || undefined}
            aria-describedby={describedBy}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-foreground-light">Message</span>
        <textarea
          id="contact-message"
          name="message"
          rows={3}
          className={FIELD}
          placeholder="Ask a question about courses, university cohorts, or team plans."
          aria-invalid={invalid.has('message') || undefined}
          aria-describedby={describedBy}
        />
      </label>

      {status === 'error' && (
        <p
          id="contact-error"
          role="alert"
          className="rounded-md border border-border-warning bg-surface-75 px-3 py-2 text-xs text-foreground"
        >
          {error}
        </p>
      )}

      <button
        tabIndex={0}
        type="submit"
        className="lb-btn lb-btn--primary lb-btn--sm self-start"
        disabled={status === 'sending'}
      >
        {status === 'sending' ? (
          <>
            <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
            Sending…
          </>
        ) : (
          <>
            <SendIcon className="size-3.5" aria-hidden="true" />
            Send message
          </>
        )}
      </button>
    </form>
  );
}
